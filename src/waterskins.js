'use strict'

const Waterskins = (() => {
  const isSkin = item => item?.kind === 'waterskin'
  const rules = () => itemDefinition('waterskin').effect
  const capacity = () => rules().capacity
  const barrelCapacity = () => rules().barrelPortions
  const isBarrel = prop => prop?.kind === 'alcohol-barrel'
  const drunk = () => player.drunkTurns > 0
  const courageous = () => drunk() && player.drunkMode === 'courage'
  const unsteady = () => drunk() && !courageous()
  const attackBonus = () => courageous() ? artifactRule('drunken_courage','atkBonus') : 0
  const adjustMiss = probability => Math.max(0,Math.min(1,probability+
    (courageous()?artifactRule('drunken_courage','missPenalty'):0)))
  function clearDrunk(announce=false) {
    if (drunk() && announce) log('You sober up.','good')
    player.drunkTurns=0;player.drunkMode=null
  }
  function tickDrunk() {
    if (drunk() && --player.drunkTurns===0) {
      clearDrunk()
      log('You sober up.','good')
    }
  }
  function drinkAle() {
    playLootSound('drink')
    const courage=playerHasArtifactAbility('drunken_courage')
    player.drunkTurns+=rules().aleDurationTurns
    player.drunkMode=courage?'courage':'unsteady'
    if (courage) {
      log('The ale fills you with reckless courage.','good')
      spawnDamageNumber(player.x,player.y,'Courage!','#e3b46f')
    } else {
      clearAutoPath()
      log('You drink the dwarven ale. Your steps grow unsteady.','bad')
      spawnDamageNumber(player.x,player.y,'Drunk!','#e3b46f')
    }
  }
  function nearbyBarrel() {
    if (currentLevelKind()!=='chain' || !['dwarvenFort','dwarvenRuins'].includes(deepLevels[-currentZ-2]?.kind))
      return null
    const distance = p => Math.max(Math.abs(p.x-player.x),Math.abs(p.y-player.y))
    return caveDecorations.filter(p=>isBarrel(p) && p.alePortions>0 && onCurrentLevel(p) &&
      distance(p)<=1 && Mining.lightCanReach(map,p.x,p.y,player.x,player.y,player.x,player.y))
      .sort((a,b)=>distance(a)-distance(b)||a.y-b.y||a.x-b.x)[0] || null
  }
  const icons = {empty:'img/icons/waterskin.svg', water:'img/icons/waterskinWater.svg', ale:'img/icons/waterskinAle.svg'}
  const icon = item => icons[item.liquid]
  const name = item => item.liquid === 'ale' ? 'Dwarven Ale' :
    item.liquid === 'water' ? 'Waterskin (Water)' : 'Waterskin'
  const statLine = item => `${item.portions}/${capacity()} portions`
  const initial = () => ({liquid:'empty',portions:0})
  const dry = item => item.liquid === 'empty'
  const nearbyRiver = () => [[0,0],...DIRS8].some(([dx,dy]) => {
    const x=player.x+dx,y=player.y+dy
    return map[y]?.[x]==='river' && Mining.lightCanReach(map,x,y,player.x,player.y,player.x,player.y)
  })
  const usable = item => isSkin(item) && player.hp>0 && !deathTransition &&
    !ArtifactProfanum.prone(player) && (!isActuallySwimming() || raceHas('swims'))
  // A partial skin keeps its liquid. An empty skin uses an adjacent barrel
  // before a nearby river, unless the player is actually standing in a river.
  const fillSource = item => {
    if (!isSkin(item) || !usable(item) || item.portions >= capacity()) return null
    if (item.liquid === 'water') return nearbyRiver() ? 'water' : null
    if (item.liquid === 'ale') return nearbyBarrel() ? 'ale' : null
    return map[player.y]?.[player.x] === 'river' && nearbyRiver() ? 'water' :
      nearbyBarrel() ? 'ale' : nearbyRiver() ? 'water' : null
  }
  const canFill = item => fillSource(item) !== null
  const canDrink = item => usable(item) && item.portions>0 &&
    (item.liquid==='ale' || (item.liquid==='water' && canConsumeBerryRecovery()))
  const canEmpty = item => usable(item) && item.portions>0
  function perform(idx,action,mutate) {
    const item=player.inventory[idx]
    if (!canUseItemsWhileSwimming()) return false
    ensureReplayItemIds()
    const scope=recordReplayAction({type:'useItem',action,idx,replayId:item.replayId})
    try {mutate(item);consumeItemTurn();return true}
    finally {finishRecordedReplayAction(scope)}
  }
  function fill(idx) {
    const source = fillSource(player.inventory[idx])
    if (!source) return false
    const barrel = source === 'ale' ? nearbyBarrel() : null
    return perform(idx,'fillWaterskin',item=>{
      const take = source === 'ale' ? Math.min(capacity()-item.portions,barrel.alePortions) : capacity()-item.portions
      if (barrel) barrel.alePortions -= take
      item.liquid = source
      item.portions += take
      if (source === 'water') playLootSound('waterFill')
      log(source === 'water' ? 'You fill your waterskin with water.' :
        `You fill your waterskin with ${take} portion${take===1?'':'s'} of dwarven ale.`, 'good')
    })
  }
  function drink(idx) {
    const item=player.inventory[idx]
    if (!canDrink(item)) {
      if (usable(item) && item.liquid==='water' && !canConsumeBerryRecovery()) log('You are full.','info')
      return false
    }
    return perform(idx,'drinkWaterskin',skin=>{
      const liquid=skin.liquid
      if (--skin.portions===0) skin.liquid='empty'
      if (liquid==='ale') drinkAle()
      else applyBerryRegeneration('waterskin')
    })
  }
  function empty(idx) {
    if (!canEmpty(player.inventory[idx])) return false
    return perform(idx,'emptyWaterskin',item=>{
      Object.assign(item,initial())
      log('You empty your waterskin.','info')
    })
  }
  function actionAvailable(handler,item) {
    if (handler==='fillWaterskin') return canFill(item)
    if (handler==='drinkWaterskin') return canDrink(item)
    if (handler==='emptyWaterskin') return canEmpty(item)
    return true
  }
  function valid(item) {
    return !isSkin(item) || (Object.hasOwn(icons,item.liquid) &&
      Number.isInteger(item.portions) && item.portions>=0 && item.portions<=capacity() &&
      (dry(item)===(item.portions===0)) && item.count===undefined)
  }
  function validateSaved(data) {
    const {drunkTurns,drunkMode}=data.player
    if (!Number.isSafeInteger(drunkTurns) || drunkTurns<0 ||
        (drunkTurns===0?drunkMode!==null:!['unsteady','courage'].includes(drunkMode)))
      throw Error('Invalid saved Drunk state')
    if (data.caveDecorations.some(p=>isBarrel(p) &&
      (!Number.isInteger(p.alePortions)||p.alePortions<0||p.alePortions>barrelCapacity())))
      throw Error('Invalid saved alcohol barrel stock')
    const containers=[...(data.player.inventory||[]),...(data.merchantStock||[]),
      ...(data.groundItems||[]).flatMap(g=>[g,g.item,g.gear]),
      ...(data.enemies||[]).flatMap(e=>[e.stolenItem,...(e.stolenExtraItems||[]),e.equipment])]
    if (containers.some(item=>!valid(item))) throw Error('Invalid saved Waterskin state')
  }
  return {isSkin,capacity,initial,name,statLine,icon,icons,canFill,canDrink,canEmpty,
    fill,drink,empty,actionAvailable,validateSaved,barrelCapacity,isBarrel,
    drunk,courageous,unsteady,attackBonus,adjustMiss,clearDrunk,tickDrunk}
})()
