'use strict'

const ArtifactCraftwork = (() => {
  const mark = 'makers_mark'

  function isMagicalGear(item) {
    return !!item && (item.kind === 'artifact' || !!item.mod || item.makersMark === true || !!item.inlaidCrystal)
  }

  function canSalvage(item) {
    if (!item || !Number.isSafeInteger(item.tier) || item.tier < 1 || item.tier > 5) return false
    const gear = artifactGearBase(item.base)
    return gear?.slot === item.kind && gear?.base.ironSalvage === true
  }

  function salvagePreview(item) {
    const crystal = crystalOf(item)
    const iron = itemDefinition('ironPiece').name
    return item.tier + ' × ' + iron + (crystal ? ' · Recover ' + itemDefinition(crystal).name : '')
  }

  function salvage(item, outputId) {
    player.inventory.splice(player.inventory.indexOf(item), 1)
    addInventoryItem('ironPiece', {count:item.tier, replayId:outputId})
    const crystal = crystalOf(item)
    if (crystal) addInventoryItem(crystal, {replayId:outputId + '_crystal'})
    artifactAbilityMessage('salvage', 'You salvage the ' + item.name + '. ' + salvagePreview(item),
      'You recover metal from the equipment.')
  }

  function canMark(item) {
    return item?.kind === 'weapon' && isBreachWeapon(item) && !item.makersMark
  }

  function markWeapon(item) {
    if (!ArtifactWayfaring.startCooldown(mark)) throw Error('Maker’s Mark cooldown could not start')
    item.makersMark = true
    item.atk += artifactRule(mark,'atkBonus')
    item.grace += artifactRule(mark,'graceBonus')
    if (!item.possessor) {
      item.possessor = player.name
      item.name += ' of ' + item.possessor
    }
    artifactAbilityMessage(mark, 'You etch your mark into the ' + item.name + '.',
      'A mark glows on the weapon.')
  }

  const inlay = 'crystal_inlay'

  const crystalRules = () => artifactRule(inlay,'crystals')
  const isInlayCrystal = kind => Object.hasOwn(crystalRules() || {},kind)
  const crystalOf = item => isInlayCrystal(item?.inlaidCrystal) ? item.inlaidCrystal : null
  const crystalEffect = (item, use) => crystalRules()?.[crystalOf(item)]?.[use]
  const armorAndShield = () => [player.equip.armor, player.equip.shield]
  const weaponsAndArmor = new Set(['weapon','armor','shield'])

  function canInlay(item) {
    return weaponsAndArmor.has(item?.kind) && !isMagicalGear(item)
  }

  function inlayMaterials() {
    return Object.keys(crystalRules()).filter(kind => Campfires.count(kind) > 0)
  }

  function tryApplyCrystalStatus(target, effect) {
    if (!effect?.status || !target?.alive || target.hp <= 0 || !chance(effect.chance)) return
    if (effect.status === 'slow') applyArtifactSlow(target,'crystal',effect.turns)
    else if (effect.status === 'confusion') applyArtifactConfusion(target,effect.turns)
    else if (effect.status === 'root' && applyEnemyImmobilization(target,'root',effect.turns) &&
        enemyIsVisibleOnMainView(target)) {
      log('Amber roots the ' + target.name + '!', 'good')
      spawnDamageNumber(target.x,target.y,'Rooted!','#a4cf70')
    }
  }

  function offensiveHit(item, target, damage) {
    if (damage > 0) tryApplyCrystalStatus(target,crystalEffect(item,'weapon'))
  }

  function onMeleeReceived(attacker, gear = armorAndShield()) {
    for (const item of gear) tryApplyCrystalStatus(attacker,crystalEffect(item,'defense'))
  }

  function resists(status) {
    let resisted = false
    for (const item of armorAndShield()) {
      const effect = crystalEffect(item,'defense')
      if (effect?.resists !== status || !chance(effect.chance)) continue
      if (!resisted) {
        const label = {poison:'poisoning',slow:'slowing',root:'rooting'}[status]
        log(itemDefinition(crystalOf(item)).name + ' protects you from ' + label + '!', 'good')
        spawnDamageNumber(player.x,player.y,'Resisted!','#a6dbda')
      }
      resisted = true
    }
    return resisted
  }

  function conditionApplies(condition, target) {
    switch (condition) {
      case 'water': return artifactWaterPosition() || ['water','river'].includes(map?.[target?.y]?.[target?.x])
      case 'poisoned': return (target?.poisonTurns || 0) > 0
      case 'lowHp': return player.hp <= playerMaxHp() * artifactRule(inlay,'lowHpThreshold')
      default: return true
    }
  }

  function strikeMultiplier(item, target) {
    const effect = crystalEffect(item,'weapon')
    return effect?.damageBonus && conditionApplies(effect.condition,target) ? 1+effect.damageBonus : 1
  }

  function targetDefense(item, defense) {
    return defense * (1-(crystalEffect(item,'weapon')?.defPenetration || 0))
  }

  function incomingReduction(impact, gear = armorAndShield()) {
    let reduction = 0
    for (const item of gear) {
      const effect = crystalEffect(item,'defense')
      if (effect?.damageReduction && (effect.impact === impact || effect.impact === 'direct') &&
          conditionApplies(effect.condition)) reduction += effect.damageReduction
    }
    return Math.min(1,reduction)
  }

  function inlaySellValue(item) {
    if (item.kind === 'artifact' && !item.identified) return 0
    return itemDefinition(crystalOf(item))?.sellValue || 0
  }

  function inlayPreview(item, kind) {
    const bow = item.kind === 'weapon' && item.rangedAtk
    const weapon = item.kind === 'weapon'
    const effect = crystalRules()[kind][weapon?'weapon':'defense']
    const pct = value => Math.round(value*100) + '%'
    if (effect.statBonus) return '+' + effect.statBonus + (weapon ? (bow?' Ranged ATK':' ATK') : ' DEF')
    const labels = {confusion:'Confusion',slow:'Slow',root:'Root',poison:'poison'}
    if (effect.status) return pct(effect.chance) + ' chance of ' + labels[effect.status] +
      ' for ' + effect.turns + (effect.turns===1?' turn':' turns') +
      (weapon?' on hit':' when struck in melee')
    if (effect.resists) return pct(effect.chance) + ' chance to resist ' + labels[effect.resists]
    if (effect.defPenetration) return 'Ignores ' + pct(effect.defPenetration) + ' of target DEF'
    const low = pct(artifactRule(inlay,'lowHpThreshold'))
    if (effect.damageBonus) return '+' + pct(effect.damageBonus) + ' damage ' +
      ({water:'when you or the target are in water',poisoned:'against poisoned targets',
        lowHp:'at or below ' + low + ' HP'}[effect.condition] || '')
    return '−' + pct(effect.damageReduction) + ' ' +
      ({projectile:'physical projectile damage',magic:'direct magic damage',
        direct:'direct damage at or below ' + low + ' HP'}[effect.impact])
  }

  function inlayGear(item, _outputId, crystal) {
    const weapon = item.kind === 'weapon'
    const stat = weapon ? (item.rangedAtk ? 'rangedAtk' : 'atk') : 'def'
    const bonus = crystalRules()[crystal][weapon?'weapon':'defense'].statBonus
    if (bonus) item[stat] = (item[stat] || 0) + bonus
    item.inlaidCrystal = crystal
    artifactAbilityMessage(inlay, 'You set ' + itemDefinition(crystal).name + ' into the ' + item.name + '.',
      'The equipment takes on a crystalline glow.')
  }

  const shieldPower = 'shields_up'
  const armsPower = 'call_to_arms'
  const shieldRule = key => artifactRule(shieldPower,key)
  const armsRule = key => artifactRule(armsPower,key)
  const orbitingShields = () => player.orbitingShields || []
  const animatedWeapons = () => player.animatedWeapons || []
  const shieldItem = item => item?.kind === 'shield'
  const activeItem = item => SpellScrolls.trinketSource(item) &&
    [armsPower,shieldPower].includes(SpellScrolls.powerId(item)) && artifactRule(SpellScrolls.powerId(item),'enabled')
  const shieldCapacity = () => shieldRule('capacity') - orbitingShields().length
  const spareShields = () => player.inventory.filter(item => shieldItem(item) && item !== player.equip.shield)
  const shieldDefense = item => item.def + (item.mod === 'def' ? item.modAmt : 0)
  const canHandleOrbit = () => player.hp > 0 && !deathTransition && !player.wayfaring?.rush &&
    !ArtifactProfanum.prone(player) && (!isActuallySwimming() || raceHas('swims'))

  function activationReady(item,power) {
    return SpellScrolls.powerId(item) === power && activeItem(item) && SpellScrolls.readySource(item) &&
      player.inventory.includes(item) && canHandleOrbit() && !SpellScrolls.cooldownRemaining(item)
  }

  function canRaiseShields(item, pool = spareShields()) {
    return activationReady(item,shieldPower) &&
      Math.min(shieldCapacity(),pool.length) >= shieldRule('minimum')
  }

  function prepareGearAction() {
    ArtifactWayfaring.baselinePosition()
    clearAutoPath()
    pendingMove = null
    bowAimTarget = null
    toggleInv(false)
  }

  function raiseShields(item, playback = null) {
    const pool = spareShields()
    if (!canRaiseShields(item,pool) || !canUseItemsWhileSwimming()) return false
    const count = Math.min(shieldCapacity(),pool.length)
    if (playback && (!Array.isArray(playback.shieldIds) || playback.shieldIds.length !== count ||
        new Set(playback.shieldIds).size !== count)) return false
    ensureReplayItemIds()
    const scope = recordReplayAction({type:'shieldsUp',idx:player.inventory.indexOf(item),replayId:item.replayId})
    try {
      const selected = []
      while (selected.length < count) {
        const index = pool.length === 1 ? 0 : randInt(0,pool.length-1)
        selected.push(pool.splice(index,1)[0])
      }
      if (playback && !restoreSelectionIds(selected,playback.shieldIds)) return false
      scope.shieldIds = selected.map(shield => shield.replayId)
      if (!SpellScrolls.startCooldown(shieldPower,item)) return false
      SpellScrolls.consume(item)
      playLootSound('magic')
      prepareGearAction()
      player.orbitingShields = [...orbitingShields(),...selected]
      for (const shield of selected) player.inventory.splice(player.inventory.indexOf(shield),1)
      artifactAbilityMessage(shieldPower,'Your spare shields rise to guard you.','Shields rise around you.')
      consumeItemTurn()
      return true
    } finally {finishRecordedReplayAction(scope)}
  }

  function replayActivation(action) {
    const item = action.spellKind ? SpellScrolls.replaySource(action) :
      player.inventory.find(entry => entry.replayId === action.replayId) || player.inventory[action.idx]
    if (typeof action.replayId !== 'string' || !action.replayId ||
        (item?.replayId && item.replayId !== action.replayId)) return false
    const activate = action.type === 'shieldsUp' ? raiseShields : callToArms
    if (!activate(item,action)) return false
    item.replayId ||= action.replayId
    return true
  }

  function restoreSelectionIds(items,ids) {
    if (!Array.isArray(ids) || ids.length !== items.length || new Set(ids).size !== items.length) return false
    const held = [...player.inventory,...Object.values(player.equip),...orbitingShields(),
      ...animatedWeapons().map(weapon=>weapon.item)]
    // Items created after the replay snapshot can still lack their lazy ID.
    if (items.some((item,i) => {
      const id = ids[i]
      return typeof id !== 'string' || !id || (item.replayId && item.replayId !== id) ||
        held.some(other => other !== item && other?.replayId === id)
    })) return false
    items.forEach((item,i) => {item.replayId = ids[i]})
    return true
  }

  function removeOrbitingShield(item) {
    player.orbitingShields.splice(player.orbitingShields.indexOf(item),1)
    if (!player.orbitingShields.length) clearOrbitingShields()
  }

  function clearOrbitingShields() {delete player.orbitingShields}

  function recallShield(item) {
    if (!canHandleOrbit() || !orbitingShields().includes(item) || !canUseItemsWhileSwimming()) return false
    const scope = recordReplayAction({type:'recallOrbitShield',shieldId:item.replayId})
    try {
      prepareGearAction()
      removeOrbitingShield(item)
      carryItem(item)
      log('The ' + item.name + ' returns to your backpack.','good')
      consumeItemTurn()
      return true
    } finally {finishRecordedReplayAction(scope)}
  }

  function interceptAttack(attacker, atk, impact, delay) {
    const shields = orbitingShields()
    const shield = shields.length > 1 ? pick(shields) : shields[0]
    if (!shield) return false
    const melee = impact === 'melee'
    const roll = damageRoll(atk,0,melee ? attacker : null)
    const damage = roll * (chance(enemyCriticalHitChance(attacker)) ? 2 : 1)
    const breaks = damage * (1-incomingReduction(impact,[shield])) >= shieldDefense(shield)
    if (breaks) removeOrbitingShield(shield)
    playLootSound('combatBlock', delay)
    log('Your orbiting ' + shield.name + (breaks ? ' shatters absorbing the hit.' : ' absorbs the hit.'),'good')
    spawnDamageNumber(player.x,player.y,breaks ? 'Shattered!' : 'Absorbed!','#8dc4e8',delay)
    if (melee) onMeleeReceived(attacker,[shield])
    return true
  }

  function releaseShieldsOnDeath() {
    if (!player.permadeath) for (const item of orbitingShields())
      dropAnimatedGear(item,player.x,player.y,currentZ,currentLevelKind(),currentCave)
    clearOrbitingShields()
  }

  function dropAnimatedGear(item,x,y,level,levelKind,caveIndex) {
    groundItems.push({x,y,level,levelKind,caveIndex,kind:'droppeditem',item,playerDropped:true})
  }

  function validateShields({player: savedPlayer}) {
    const shields = savedPlayer.orbitingShields
    if (shields === undefined) return
    const ids = new Set()
    const otherGear = [...(savedPlayer.inventory || []),...Object.values(savedPlayer.equip || {})]
    if (!Array.isArray(shields) || !shields.length || shields.length > shieldRule('capacity') ||
        shields.some(item => {
          if (!shieldItem(item) || typeof item.replayId !== 'string' || !item.replayId ||
              !SHIELDS.some(base => base.name === item.base && base.tier === item.tier) ||
              !Number.isFinite(shieldDefense(item)) ||
              (item.inlaidCrystal !== undefined && !crystalOf(item)) ||
              ids.has(item.replayId) || otherGear.some(other => other?.replayId === item.replayId)) return true
          ids.add(item.replayId)
          return false
        })) throw Error('Invalid saved Shields Up state')
  }

  const flyingTier = item => item.tier ?? (item.startingWeapon ? 1 : 0)
  const flyingWeapon = item => item?.kind === 'weapon' && !item.rangedAtk &&
    armsRule('hitChanceByTier')?.[flyingTier(item)-1] > 0
  const adjacent = (x,y) => DIRS8.map(([dx,dy])=>({x:x+dx,y:y+dy}))
  const weaponAt = (x,y) => player.animatedWeapons?.find(w=>w.x===x && w.y===y)
  const distance = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
  const randomEntry = entries => entries.length > 1 ? pick(entries) : entries[0]

  function flyable(x,y) {
    const tile = map[y]?.[x]
    return (tile === 'water' || (currentZ > 0 && tile === 'towervoid') || isWalkable(x,y)) &&
      !(currentZ === 0 && grasslandTrees.has(keyXY(x,y))) && !Mining.blocksPathAt(x,y)
  }

  function flyStep(from,to) {
    return flyable(to.x,to.y) && (from.x === to.x || from.y === to.y ||
      flyable(from.x,to.y) || flyable(to.x,from.y))
  }

  function freeFlightCell({x,y}) {
    return (x !== player.x || y !== player.y) && !occupied.has(keyXY(x,y))
  }

  function visibleForArms(x,y) {
    return undergroundTileVisible(x,y) && (currentZ !== 0 ||
      UndergroundFov.canSee(map,player.x,player.y,x,y,UndergroundFov.RADIUS))
  }

  function flyingWeaponVisible(x,y) {
    if (currentZ > 0 && map[y]?.[x] === 'towervoid')
      return UndergroundFov.canSee(map,player.x,player.y,x,y,UndergroundFov.RADIUS)
    return undergroundTileVisible(x,y)
  }

  // Match sources to distinct cells. Packs have identical options. Keep these
  // slots first, so an augmenting path can move a pack weapon without dropping it.
  function placementCount(sources,reserved,limit) {
    if (limit <= 0) return 0
    const assigned = new Map()
    function place(source,seen) {
      for (const {x,y} of source.cells) {
        const key = keyXY(x,y)
        if (reserved.has(key) || seen.has(key)) continue
        seen.add(key)
        const other = assigned.get(key)
        if (!other || place(other,seen)) {
          assigned.set(key,source)
          return true
        }
      }
      return false
    }
    for (const source of sources) {
      place(source,new Set())
      if (assigned.size === limit) break
    }
    return assigned.size
  }

  function armsPlacement(item) {
    if (!activationReady(item,armsPower)) return null
    const minimum = armsRule('minimum')
    const limit = armsRule('capacity') - animatedWeapons().length
    if (limit < minimum) return null
    const backpack = player.inventory.filter(w=>flyingWeapon(w) && w !== player.equip.weapon)
    if (backpack.length < minimum) return null
    return withPathingStoves(()=>{
      const cells = adjacent(player.x,player.y).filter(p=>freeFlightCell(p) && flyStep(player,p))
      const packCount = Math.min(limit,cells.length,backpack.length)
      const pack = backpack.slice(0,packCount).map(item=>({item,cells}))
      const ground = []
      if (packCount < limit) for (const g of groundItems) {
        if (!['droppeditem','stolenloot'].includes(g.kind) || !flyingWeapon(g.item) ||
            !onCurrentLevel(g) || !visibleForArms(g.x,g.y)) continue
        const cells = freeFlightCell(g) && flyable(g.x,g.y) ? [g] :
          enemies.some(e=>e.alive && presentOnCurrentLevel(e) && e.x===g.x && e.y===g.y)
            ? adjacent(g.x,g.y).filter(p=>freeFlightCell(p) && flyStep(g,p)) : []
        if (cells.length) ground.push({item:g.item,cells,ground:g})
      }
      const count = placementCount([...pack,...ground],new Set(),limit)
      return count >= minimum ? {count,pack,backpack,ground} : null
    })
  }

  function chooseArmsPlacement({count,pack,backpack,ground}) {
    const placements = [], reserved = new Set()
    while (placements.length < count) {
      const source = pack.shift() || randomEntry(ground.filter(source=>source.cells.some(cell=>
        preservesPlacement(source,cell))))
      if (source.ground) ground.splice(ground.indexOf(source),1)
      const {x,y} = randomEntry(source.cells.filter(cell=>preservesPlacement(source,cell)))
      reserved.add(keyXY(x,y))
      const item = source.ground ? source.item : randomEntry(backpack)
      if (!source.ground) backpack.splice(backpack.indexOf(item),1)
      placements.push({item,x,y,ground:source.ground})
    }
    return placements

    function preservesPlacement(source,{x,y}) {
      const key = keyXY(x,y)
      if (reserved.has(key)) return false
      const rest = count - placements.length - 1
      return placementCount([...pack,...ground.filter(entry=>entry !== source)],
        new Set([...reserved,key]),rest) === rest
    }
  }

  function callToArms(item, playback = null) {
    const layout = armsPlacement(item)
    if (!layout || !canUseItemsWhileSwimming()) return false
    ensureReplayItemIds()
    const scope = recordReplayAction({type:'callToArms',idx:player.inventory.indexOf(item),replayId:item.replayId})
    try {
      const selected = chooseArmsPlacement(layout)
      const items = selected.map(entry=>entry.item)
      if (playback && !restoreSelectionIds(items,playback.weaponIds)) return false
      selected.forEach(({item},i)=>{ item.replayId ||= `animated_weapon_${turnCount}_${i}` })
      scope.weaponIds = items.map(item=>item.replayId)
      if (!SpellScrolls.startCooldown(armsPower,item)) return false
      SpellScrolls.consume(item)
      playLootSound('magic')
      prepareGearAction()
      const weapons = player.animatedWeapons ||= []
      for (const {item,x,y,ground} of selected) {
        if (ground) {
          ArtifactProfanum.baitRemoved(ground)
          groundItems.splice(groundItems.indexOf(ground),1)
        } else player.inventory.splice(player.inventory.indexOf(item),1)
        weapons.push({item,x,y,firstTurn:turnCount+2})
        occupied.add(keyXY(x,y))
      }
      artifactAbilityMessage(armsPower,'Your weapons rise into the air!','Weapons rise into the air!')
      consumeItemTurn()
      return true
    } finally {finishRecordedReplayAction(scope)}
  }

  function removeWeapon(weapon) {
    const weapons = animatedWeapons()
    if (!weapons.includes(weapon)) return false
    weapons.splice(weapons.indexOf(weapon),1)
    occupied.delete(keyXY(weapon.x,weapon.y))
    if (!weapons.length) clearWeapons()
    return true
  }

  function recallWeapon(weapon) {
    if (!removeWeapon(weapon)) return
    carryItem(weapon.item)
    log('The ' + weapon.item.name + ' returns to your backpack.','good')
  }

  function weaponRoute(weapon,targets) {
    const goals = new Map()
    const ignored = weapon.skipTargetId
    let hasPreferredGoal = false, hasIgnoredGoal = false
    for (const target of [...targets,player]) for (const cell of adjacent(target.x,target.y)) {
      if ((distance(weapon,cell) === 0 || freeFlightCell(cell)) && flyStep(target,cell)) {
        const key = cell.y*MAP_W+cell.x
        if (!goals.has(key)) goals.set(key,[])
        goals.get(key).push(target)
        if (target !== player) {
          if (ignored && target.id === ignored) hasIgnoredGoal = true
          else hasPreferredGoal = true
        }
      }
    }
    if (!goals.size) return null
    const start = weapon.y*MAP_W+weapon.x
    const queue = [{id:start,step:null}], visited = new Set([start])
    let fallback = null, ignoredRoute = null
    let targetsLeft = goals.size
    for (let begin=0;begin<queue.length && targetsLeft; ) {
      const nearest = new Map()
      const end = queue.length
      for (;begin<end;begin++) {
        const {id,step} = queue[begin]
        const arrivals = goals.get(id)
        if (arrivals) {
          targetsLeft--
          for (const target of arrivals) {
            const route = {target,step}
            if (target === player) {
              if (!hasPreferredGoal && !hasIgnoredGoal) return route
              fallback ||= route
            } else if (ignored && target.id === ignored) {
              if (!hasPreferredGoal) return route
              ignoredRoute ||= route
            } else if (!nearest.has(target)) nearest.set(target,route)
          }
        }
        if (nearest.size || !targetsLeft) continue
        const x=id%MAP_W,y=Math.floor(id/MAP_W)
        for (const cell of adjacent(x,y)) {
          if (cell.x<0 || cell.y<0 || cell.x>=MAP_W || cell.y>=MAP_H) continue
          const next=cell.y*MAP_W+cell.x
          if (visited.has(next)) continue
          if (!freeFlightCell(cell)) {visited.add(next);continue}
          if (!flyStep({x,y},cell)) continue
          visited.add(next)
          queue.push({id:next,step:step || cell})
        }
      }
      if (nearest.size) return randomEntry([...nearest.values()])
    }
    return ignoredRoute || fallback
  }

  function tickWeapons() {
    if (!animatedWeapons().length || ArtifactSpirits.blocksEnemyActions()) return
    withPathingStoves(()=>{
      for (const weapon of [...animatedWeapons()]) {
        if (player.hp <= 0 || deathTransition || ArtifactSpirits.linkDeathPending()) break
        if (!animatedWeapons().includes(weapon) || weapon.firstTurn > turnCount) continue
        const targets = enemies.filter(e=>e.alive && e.hp>0 && presentOnCurrentLevel(e) && !enemyIsPassive(e) &&
          !enemyInsideSanctuary(e) && !ArtifactSpirits.isCommanded(e) && visibleForArms(e.x,e.y) && enemyCanBeSeen(e))
        const route = weaponRoute(weapon,targets)
        delete weapon.skipTargetId
        if (!route) continue
        if (route.step) {
          const {x,y} = weapon
          occupied.delete(keyXY(x,y))
          Object.assign(weapon,route.step)
          occupied.add(keyXY(weapon.x,weapon.y))
          beginFlyingWeaponMove(weapon,x,y)
        } else if (route.target !== player) strikeWithWeapon(weapon,route.target)
      }
    })
  }

  function strikeWithWeapon(weapon,target) {
    const item = weapon.item
    const impactDelay = beginFlyingWeaponAttack(weapon,target)
    if (!chance(armsRule('hitChanceByTier')[flyingTier(item)-1])) {
      spawnDamageNumber(target.x,target.y,'Miss!',RENDER_STYLE.damage.miss,impactDelay)
      playLootSound('combatMiss',impactDelay)
      return
    }
    if (tryEvadeMeleeAttack(target,{message:`The ${target.name} evades the flying ${item.name}.`,impactDelay})) {
      playLootSound('combatMiss',impactDelay)
      return
    }
    if (enemyImmunityActive(target) || ArtifactSpirits.etherealBlocksWeapon(target,item,false)) {
      weapon.skipTargetId = target.id
      spawnDamageNumber(target.x,target.y,'Immune!',RENDER_STYLE.damage.miss,impactDelay)
      return
    }
    const atk = item.atk + (item.mod === 'atk' ? item.modAmt : 0)
    const damage = Math.round((armsRule('baseDamage') + armsRule('attackFactor')*atk) * strikeMultiplier(item,target))
    playLootSound(meleeImpactCue(item),impactDelay)
    const lost = resolveArtifactSideHit(target,damage,armsPower,`The flying ${item.name} strikes the`,{
      onKillPowers:false,
      impactDelay,
      onDamage:actual=>{
        offensiveHit(item,target,actual)
        breakEnemyFear(target)
        if (item.makersMark) recallWeapon(weapon)
        else removeWeapon(weapon)
      }
    })
    if (!lost) weapon.skipTargetId = target.id
  }

  function clearWeapons() {delete player.animatedWeapons}

  function settleWeapon(weapon,drop = true) {
    if (!removeWeapon(weapon) || !drop) return
    const {item,x,y} = weapon
    let z = currentZ, kind = currentLevelKind(), tile = map[y]?.[x]
    // Only the actual Fort shaft and the tower's exterior connect these columns.
    if (z === -2 && kind === 'chain' && tile === 'dwarvenhole') {
      z = -3
      tile = depthUndergroundMap(3)?.[y]?.[x]
    }
    while (z > 0 && tile === 'towervoid') {
      z--
      kind = z === 0 ? 'surface' : 'tower'
      tile = (z === 0 ? surfaceMap : towerLevels[z-1]?.map)?.[y]?.[x]
    }
    if (TILE[tile]?.walk && tile !== 'dwarvenhole' && tile !== 'water')
      dropAnimatedGear(item,x,y,z,kind,z===currentZ?currentCave:-1)
  }

  function releaseWeapons(drop = true) {
    flyingWeaponAnims.clear()
    for (const weapon of [...animatedWeapons()]) settleWeapon(weapon,drop)
  }

  function validateWeapons(data) {
    const weapons = data.player.animatedWeapons
    if (weapons === undefined) return
    const ids = new Set([...data.player.inventory,...Object.values(data.player.equip),
      ...(data.player.orbitingShields || [])].filter(Boolean).map(item=>item.replayId))
    const cells = new Set([keyXY(data.player.x,data.player.y)])
    if (!Array.isArray(weapons) || !weapons.length || weapons.length > armsRule('capacity') ||
        weapons.some(w=>{
          if (!w || !Number.isInteger(w.x) || !Number.isInteger(w.y) || w.x<0 || w.y<0 ||
              w.x>=data.mapWidth || w.y>=data.mapHeight || cells.has(keyXY(w.x,w.y)) ||
              !Number.isSafeInteger(w.firstTurn) || w.firstTurn<0 || w.firstTurn>data.turnCount+1 ||
              (w.skipTargetId !== undefined && typeof w.skipTargetId !== 'string') ||
              !flyingWeapon(w.item) || !Number.isFinite(w.item.atk) ||
              (w.item.mod === 'atk' && !Number.isFinite(w.item.modAmt)) ||
              typeof w.item.replayId !== 'string' || !w.item.replayId || ids.has(w.item.replayId) ||
              data.enemies.some(e=>e.alive && !e.nightDormant && e.pendingAbility?.type !== 'burrow' && (e.level??0)===data.currentZ &&
                (!e.levelKind || e.levelKind===data.currentLevelKind) && e.x===w.x && e.y===w.y)) return true
          ids.add(w.item.replayId)
          cells.add(keyXY(w.x,w.y))
          return false
        })) throw Error('Invalid saved Call to Arms state')
  }

  const madness = 'makers_madness'
  const madnessState = () => player.makersMadness
  const madnessRule = key => artifactRule(madness,key)
  const madnessGear = item => weaponsAndArmor.has(item?.kind) &&
    (item.startingWeapon || (Number.isSafeInteger(item.tier) && item.tier >= 1 && item.tier <= 5))
  const forgedTier = item => Math.min(5,(item.tier ?? 1)+1)

  function tickMadness() {
    if (madnessState()?.stage === 'workshop') {
      syncMadnessWorkshop()
      return
    }
    if (madnessState()?.stage === 'awake') {
      if (turnCount >= madnessState().until) {
        if (playerKnowsArtifactAbility(madness))
          log('Your trinket falls still. The forging urge has passed.','info')
        resetMadness()
      }
      return
    }
    if (!madnessRule('enabled') || !playerHasArtifactAbility(madness)) return
    const remaining = madnessState()?.remaining ?? randInt(madnessRule('sleepMin'),madnessRule('sleepMax'))
    if (remaining > 1) {
      player.makersMadness = {stage:'waiting',remaining:remaining-1}
      return
    }
    player.makersMadness = {stage:'awake',until:turnCount+madnessRule('windowTurns')}
    artifactAbilityMessage(madness,'Maker’s Madness stirs! Find a Dwarven Workshop within ' +
      madnessRule('windowTurns') + ' turns.','Something stirs in your backpack.')
  }

  function resetMadness() {
    delete player.makersMadness
  }

  function madnessAt(station) {
    const place = madnessState()?.station
    return !!place && station.x===place.x && station.y===place.y &&
      currentZ===place.z && currentLevelKind()===place.levelKind
  }

  function canForgeMadness(station) {
    const state = madnessState()
    return state?.stage === 'workshop' ? madnessAt(station) :
      state?.stage === 'awake' && turnCount < state.until
  }

  function beginMadness(station) {
    if (madnessState().stage === 'workshop') return
    player.makersMadness = {stage:'workshop',
      station:{x:station.x,y:station.y,z:currentZ,levelKind:currentLevelKind()}, result:null, reforges:0}
  }

  function finishMadness() {
    if (madnessState()?.stage !== 'workshop') return
    const result = madnessState().result
    resetMadness()
    if (result) {
      carryItem(result)
      log('You take the ' + result.name + ' from the anvil.','good')
    }
  }

  function syncMadnessWorkshop() {
    if (madnessState()?.stage !== 'workshop') return
    const station = caveDecorations.find(prop => Crafting.isWorkshop(prop) && onCurrentLevel(prop) && madnessAt(prop))
    if (!Crafting.reachable(station)) finishMadness()
  }

  function takeMadnessResult(station) {
    if (!Crafting.reachable(station) || !madnessAt(station) || !madnessState().result) return false
    const place = madnessState().station
    const scope = recordReplayAction({type:'takeForgedWeapon',...place})
    try {
      finishMadness()
      updateHud()
      return true
    } finally {finishRecordedReplayAction(scope)}
  }

  function interruptMadness(job) {
    if (job?.recipe === madness && madnessState()?.result) finishMadness()
  }

  const madnessResult = () => madnessState()?.result
  const reforgeCost = () => madnessResult() ? {ironPiece:madnessState().reforges+1} : {}

  function forgeMadness(item,outputId) {
    const session = madnessState()
    const previous = session.result
    const tier = previous?.tier ?? forgedTier(item)
    const result = makeMadnessWeapon(tier,previous)
    result.replayId = outputId
    if (previous) session.reforges++
    else {
      player.inventory.splice(player.inventory.indexOf(item),1)
      ArtifactWayfaring.inventoryChanged(item)
    }
    session.result = result
    artifactAbilityMessage(madness,'The workshop yields a ' + result.name + '.','The new weapon is ready.')
  }

  function validateMadness(data) {
    const state = data.player.makersMadness
    const inProgress = data.player.crafting?.recipe === madness
    const fail = () => {throw Error('Invalid saved Maker’s Madness state')}
    if (state === undefined) {
      if (inProgress) fail()
      return
    }
    if (state?.stage === 'waiting') {
      if (inProgress || !Number.isSafeInteger(state.remaining) ||
          state.remaining < 1 || state.remaining >= madnessRule('sleepMax')) fail()
      return
    }
    if (state?.stage === 'awake') {
      if (inProgress || !Number.isSafeInteger(state.until) || state.until <= data.turnCount ||
          state.until > data.turnCount+madnessRule('windowTurns')) fail()
      return
    }
    if (state?.stage !== 'workshop' || !Number.isSafeInteger(state.reforges) || state.reforges < 0) fail()
    const place = state.station
    if (!place || ![place.x,place.y,place.z].every(Number.isSafeInteger) ||
        place.z !== data.currentZ || place.levelKind !== data.currentLevelKind ||
        Math.max(Math.abs(place.x-data.player.x),Math.abs(place.y-data.player.y)) > 1 ||
        !data.caveDecorations?.some(prop => Crafting.isWorkshop(prop) && prop.x===place.x &&
          prop.y===place.y && prop.level===place.z && prop.levelKind===place.levelKind)) fail()
    const result = state.result
    if (result === null) {
      if (state.reforges) fail()
    } else if (result?.kind !== 'weapon' || result.rangedAtk ||
        !WEAPONS.some(base => !base.rangedAtk && base.name===result.base && base.tier===result.tier) ||
        !MODIFIERS.some(mod => mod.stat===result.mod && mod.name+' '+result.base===result.name) ||
        typeof result.replayId !== 'string' || !result.replayId ||
        [...(data.player.inventory || []),...Object.values(data.player.equip || {})]
          .some(item => item?.replayId===result.replayId)) fail()
    if (inProgress && (data.player.crafting.x !== place.x || data.player.crafting.y !== place.y)) fail()
  }

  const workshopOperations = {
    salvage: {eligible:canSalvage, preview:salvagePreview, commit:salvage},
    [inlay]: {eligible:canInlay, materials:inlayMaterials, preview:inlayPreview, commit:inlayGear},
    [madness]: {
      eligible:madnessGear,
      visible:canForgeMadness,
      needsItem:owner => !owner.makersMadness?.result,
      ingredients:reforgeCost,
      start:beginMadness,
      preview:item => 'Forge a tier ' + forgedTier(item) + ' melee weapon',
      commit:forgeMadness,
    },
    [mark]: {
      eligible:canMark,
      remaining:() => ArtifactWayfaring.cooldownRemaining(mark),
      preview:() => '+' + artifactRule(mark,'atkBonus') + ' ATK · +' + artifactRule(mark,'graceBonus') + ' GRACE',
      commit:markWeapon,
    },
  }

  function reforge() {
    if (!playerHasArtifactAbility('reforge')) return
    const ids = artifactRule('reforge','cooldowns')
    if (ArtifactWayfaring.reduceCooldowns(id => ids.includes(id), artifactRule('reforge','reduction')))
      artifactAbilityMessage('reforge', 'Reforge hastens your Craftwork powers.',
        'The block quickens your powers.')
  }

  return {isMagicalGear, workshopOperations, reforge, crystalOf, isInlayCrystal, offensiveHit, onMeleeReceived,
    resists, strikeMultiplier, targetDefense, incomingReduction, inlaySellValue,
    activeItem, canRaiseShields, raiseShields, replayActivation, orbitingShields, shieldDefense,
    canHandleOrbit, recallShield, interceptAttack, clearOrbitingShields, releaseShieldsOnDeath, validateShields,
    animatedWeapons, weaponAt, flyingWeaponVisible, canCallToArms:item=>!!armsPlacement(item), callToArms, tickWeapons, recallWeapon,
    settleWeapon, releaseWeapons, clearWeapons, validateWeapons,
    tickMadness, syncMadnessWorkshop, finishMadness, resetMadness, interruptMadness, madnessResult,
    takeMadnessResult, validateMadness}
})()
