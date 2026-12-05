'use strict'

// Recipes share the ordinary world-turn resolver. UI queue timing is cosmetic;
// every committed work turn is independently recorded and replayed.
let craftingOpen = false
const Crafting = (() => {
  let config = null, selected = null, queueToken = 0, queued = false, working = false
  const isWorkshop = p => p?.kind === 'workshop'
  const recipes = () => config.workshop.recipes
  const clearance = () => config.workshop.clearance
  function configure(data) {
    const workshop=data?.workshop
    if (!workshop || !Number.isInteger(workshop.clearance) || workshop.clearance<1 ||
        !workshop.recipes || !Object.keys(workshop.recipes).length) throw Error('Invalid crafting config')
    for (const [id,r] of Object.entries(workshop.recipes)) {
      if (!itemDefinition(r.result) || !Number.isInteger(r.turns) || r.turns<1 ||
          !r.ingredients || !Object.keys(r.ingredients).length ||
          Object.entries(r.ingredients).some(([kind,count])=>!itemDefinition(kind)?.stackable ||
            !Number.isInteger(count) || count<1)) throw Error('Invalid crafting recipe: '+id)
    }
    config=data
  }
  const reachable = p => isWorkshop(p) && caveDecorations.includes(p) && onCurrentLevel(p) &&
    Math.max(Math.abs(p.x-player.x),Math.abs(p.y-player.y))<=1 &&
    Mining.lightCanReach(map,p.x,p.y,player.x,player.y,player.x,player.y)
  const nearby = () => caveDecorations.find(reachable)
  const hasIngredients = r => Object.entries(r.ingredients).every(([kind,count])=>Campfires.count(kind)>=count)
  const sameJob = (p,station,id) => p && p.recipe===id && p.x===station.x && p.y===station.y &&
    p.z===currentZ && p.levelKind===currentLevelKind() &&
    p.playerX===player.x && p.playerY===player.y
  const available = (station,id) => reachable(station) && !Campfires.unsafe() &&
    !ArtifactProfanum.prone(player) && !player.wayfaring?.rush &&
    (!isActuallySwimming() || raceHas('swims')) && Object.hasOwn(recipes(),id) && hasIngredients(recipes()[id])
  function interrupt() {player.crafting=null}
  function onAction(action) {
    if (action.type!=='craft') interrupt()
  }
  function onTurn() {if(!working && player.crafting) interrupt()}
  function cancel() {
    if (!player.crafting) return false
    const scope=recordReplayAction({type:'craftCancel'})
    interrupt()
    finishRecordedReplayAction(scope)
    return true
  }
  function ingredientConsumption(r) {
    for (const [kind,count] of Object.entries(r.ingredients)) {
      let remaining=count
      for (let i=0;i<player.inventory.length && remaining>0;i++) {
        const it=player.inventory[i]
        if (it.kind!==kind) continue
        const take=Math.min(it.count||1,remaining)
        remaining-=take
        it.count=(it.count||1)-take
        if (!it.count) player.inventory.splice(i--,1)
        ArtifactWayfaring.inventoryChanged(it)
      }
    }
    AdaptivePlayerTrolling.onScrollInventoryChanged()
  }
  function perform(station,id) {
    if (!available(station,id) || !canUseItemsWhileSwimming()) return false
    const recipe=recipes()[id]
    const scope=recordReplayAction({type:'craft',recipe:id,x:station.x,y:station.y,z:currentZ,
      levelKind:currentLevelKind()})
    try {
      if (!sameJob(player.crafting,station,id)) player.crafting={recipe:id,x:station.x,y:station.y,
        z:currentZ,levelKind:currentLevelKind(),playerX:player.x,playerY:player.y,progress:0}
      const job=player.crafting, before=turnCount, world=map
      clearAutoPath();pendingMove=null
      working=true
      try {enemyTurn();npcTurn()} finally {working=false}
      if (player.crafting!==job || world!==map || !sameJob(job,station,id) ||
          turnCount!==before+1 || !available(station,id)) {
        interrupt();log('Crafting is interrupted. Your materials are intact.','info')
      } else if (++job.progress===recipe.turns) {
        ingredientConsumption(recipe)
        // A completing turn is unique; the crafted instance has a stable
        // identity immediately in both recording and playback.
        addInventoryItem(recipe.result,{replayId:`craft_${job.z}_${job.x}_${job.y}_${turnCount}_${id}`})
        interrupt()
        log(`You craft a ${itemDefinition(recipe.result).name.toLowerCase()}.`,'good')
      }
      updateHud();render();runAnimationLoop()
      return true
    } finally {finishRecordedReplayAction(scope)}
  }
  function close(preserve=false) {
    if (!preserve && player.crafting) cancel()
    if (craftingOpen) document.getElementById('campOverlay')?.remove()
    craftingOpen=false;selected=null;queued=false;queueToken++
    updateTouchControlsVisibility()
  }
  function open(station) {
    if (replayPlaying || replaySimulationMode || !reachable(station)) return false
    close(true)
    selected=station;craftingOpen=true;clearAutoPath()
    const overlay=document.createElement('div')
    overlay.id='campOverlay';overlay.className='overlay show'
    overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true')
    overlay.setAttribute('aria-label','Dwarven Workshop')
    document.body.appendChild(overlay)
    renderPanel();updateTouchControlsVisibility()
    overlay.querySelector('button:not(:disabled)')?.focus()
    return true
  }
  async function queue(id) {
    if (queued || enemyAttackPresentationPending()) return
    const token=++queueToken
    queued=true
    while (queued && token===queueToken && craftingOpen) {
      if (!perform(selected,id)) break
      renderPanel()
      if (!player.crafting) break // finished or interrupted
      await new Promise(resolve=>setTimeout(resolve,100))
      while (queued && token===queueToken &&
          (enemyAttackPresentationPending() || attackAnim || cameraAnimating))
        await new Promise(resolve=>setTimeout(resolve,40))
    }
    if (token!==queueToken) return
    queued=false
    renderPanel()
  }
  function renderPanel() {
    const overlay=document.getElementById('campOverlay')
    if (!craftingOpen || !overlay) return
    if (!reachable(selected) || player.hp<=0 || deathTransition) {close();return}
    overlay.innerHTML=''
    const box=document.createElement('div');box.className='panelbox'
    const title=document.createElement('h2');title.textContent='Dwarven Workshop';box.appendChild(title)
    const danger=Campfires.unsafe()
    if (danger) {
      const note=document.createElement('p');note.className='camp-notice'
      note.textContent='It is unsafe to work here.';box.appendChild(note)
    }
    for (const [id,r] of Object.entries(recipes())) {
      const heading=document.createElement('p');heading.className='camp-status'
      heading.textContent=itemDefinition(r.result).name;box.appendChild(heading)
      const ingredients=document.createElement('p');ingredients.className='camp-info'
      ingredients.textContent=Object.entries(r.ingredients).map(([kind,count])=>
        `${itemDefinition(kind).name}: ${Campfires.count(kind)}/${count}`).join(' · ')
      box.appendChild(ingredients)
      const progress=sameJob(player.crafting,selected,id)?player.crafting.progress:0
      const button=document.createElement('button')
      button.type='button';button.className='camp-button camp-button-primary'
      button.textContent=progress?`Crafting · ${progress}/${r.turns} turns`:`Craft · ${r.turns} turns`
      button.disabled=queued || !available(selected,id)
      button.onclick=()=>queue(id);box.appendChild(button)
    }
    const stop=document.createElement('button');stop.type='button';stop.className='camp-button camp-button-quiet'
    stop.textContent=queued?'Stop':'Close'
    stop.onclick=()=>{if(queued){queued=false;queueToken++;cancel();renderPanel()}else close()}
    box.appendChild(stop);overlay.appendChild(box)
  }
  function keydown(event) {
    if(event.key==='Escape'){event.preventDefault();close();return}
    Campfires.keydown(event)
  }
  function validateSaved(data) {
    const job=data.player.crafting
    if(job===null)return
    if(!job || !Object.hasOwn(recipes(),job.recipe) || !Number.isInteger(job.progress) ||
        job.progress<1 || job.progress>=recipes()[job.recipe].turns ||
        ![job.x,job.y,job.playerX,job.playerY,job.z].every(Number.isInteger) ||
        job.playerX!==data.player.x || job.playerY!==data.player.y ||
        job.z!==data.currentZ || job.z>=0 || job.levelKind!==data.currentLevelKind || !data.caveDecorations?.some(p=>isWorkshop(p) &&
          p.x===job.x && p.y===job.y && p.level===job.z && p.levelKind===job.levelKind))
      throw Error('Invalid saved crafting progress')
  }
  return {configure,clearance,isWorkshop,nearby,reachable,available,perform,open,close,keydown,
    interrupt,onAction,onTurn,cancel,validateSaved}
})()
