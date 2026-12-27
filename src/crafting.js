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
  const hasIngredients = ingredients => Object.entries(ingredients).every(([kind,count])=>Campfires.count(kind)>=count)
  const sameJob = (p,station,id,itemId,material) => p && p.recipe===id && p.itemId===itemId && p.material===material &&
    p.x===station.x && p.y===station.y && p.z===currentZ && p.levelKind===currentLevelKind() &&
    p.playerX===player.x && p.playerY===player.y
  const getRecipe = id => Object.hasOwn(recipes(),id) ? recipes()[id] : null
  const operation = id => Object.hasOwn(ArtifactCraftwork.workshopOperations,id)
    ? ArtifactCraftwork.workshopOperations[id] : null
  const workTurns = id => getRecipe(id)?.turns ?? (operation(id) && artifactRule(id,'workTurns'))
  const needsItem = (op,owner=player) => op.needsItem?.(owner) ?? true
  const operationIngredients = (op,material) => material ? {[material]:1} : op.ingredients?.() || {}
  const workshopPowerAvailable = id => ARTIFACT_ABILITIES.abilities[id]?.enabled === true &&
    player.inventory.some(item => item.kind === 'artifact' && item.artifactSlot === 'trinket' &&
      item.abilityId === id && item.identified)
  function available(station,id,item,material) {
    if (!reachable(station) || Campfires.unsafe() || ArtifactProfanum.prone(player) ||
        player.wayfaring?.rush || (isActuallySwimming() && !raceHas('swims'))) return false
    const recipe = getRecipe(id)
    if (recipe) return !item && material===undefined && hasIngredients(recipe.ingredients)
    const op = operation(id)
    if (!op || !workshopPowerAvailable(id) || op.visible?.(station) === false || op.remaining?.()) return false
    return (needsItem(op) ? !!item && player.inventory.includes(item) && op.eligible(item) : !item) &&
      (op.materials ? op.materials().includes(material) : material===undefined) &&
      hasIngredients(operationIngredients(op,material))
  }
  function interrupt(cause) {
    const job = player.crafting
    player.crafting=null
    if (cause==='damage') ArtifactCraftwork.interruptMadness(job)
  }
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
  function consumeMaterials(ingredients) {
    for (const [kind,count] of Object.entries(ingredients)) {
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
  function finishJob(job,item) {
    const outputId = `craft_${job.z}_${job.x}_${job.y}_${turnCount}_${job.recipe}`
    const op = operation(job.recipe)
    if (op) {
      const ingredients = operationIngredients(op,job.material)
      if (Object.keys(ingredients).length) consumeMaterials(ingredients)
      op.commit(item,outputId,job.material)
      return
    }
    const recipe = getRecipe(job.recipe)
    consumeMaterials(recipe.ingredients)
    addInventoryItem(recipe.result,{replayId:outputId})
    log(`You craft a ${itemDefinition(recipe.result).name.toLowerCase()}.`,'good')
  }
  function perform(station,id,item,material,replayItemId) {
    if (!available(station,id,item,material) || !canUseItemsWhileSwimming()) return false
    let itemRef
    if (item) {
      if (replayItemId && !item.replayId) item.replayId = replayItemId
      ensureReplayItemIds()
      if (!item.replayId) return false
      itemRef = {id:item.replayId, index:player.inventory.indexOf(item),
        kind:item.kind, base:item.base, name:item.name, tier:item.tier}
    }
    const itemId = itemRef?.id
    const scope=recordReplayAction({type:'craft',recipe:id,x:station.x,y:station.y,z:currentZ,
      levelKind:currentLevelKind(),...(itemRef ? {itemRef} : {}),...(material ? {material} : {})})
    try {
      operation(id)?.start?.(station)
      if (!sameJob(player.crafting,station,id,itemId,material)) player.crafting={recipe:id,x:station.x,y:station.y,
        z:currentZ,levelKind:currentLevelKind(),playerX:player.x,playerY:player.y,progress:0,
        ...(itemId ? {itemId} : {}),...(material ? {material} : {})}
      const job=player.crafting, before=turnCount, world=map
      clearAutoPath();pendingMove=null
      working=true
      try {enemyTurn();npcTurn()} finally {working=false}
      if (player.crafting!==job || world!==map || !sameJob(job,station,id,itemId,material) ||
          turnCount!==before+1 || !available(station,id,item,material)) {
        interrupt();log('Crafting is interrupted. Your materials are intact.','info')
      } else if (++job.progress===workTurns(id)) {
        finishJob(job,item)
        playLootSound('workshopComplete')
        interrupt()
      }
      updateHud();render();runAnimationLoop()
      return true
    } finally {finishRecordedReplayAction(scope)}
  }
  function performReplay(station,action) {
    const ref = action.itemRef
    if (!ref) return perform(station,action.recipe,undefined,action.material)
    if (typeof ref.id !== 'string' || !ref.id || !Number.isSafeInteger(ref.index)) return false
    // Fresh loot may have no ID in playback until its first recorded use.
    // Only attach the recorded ID to an unbound item at the expected slot.
    const byId = player.inventory.find(item => item.replayId === ref.id)
    const item = byId ?? player.inventory[ref.index]
    if (!item || (!byId && item.replayId) || item.kind!==ref.kind || item.base!==ref.base ||
        item.name!==ref.name || item.tier!==ref.tier) return false
    return perform(station,action.recipe,item,action.material,ref.id)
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
    overlay.id='campOverlay';overlay.className='overlay show workshop-overlay'
    overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true')
    overlay.setAttribute('aria-label','Dwarven Workshop')
    document.body.appendChild(overlay)
    renderPanel();updateTouchControlsVisibility()
    overlay.querySelector('button:not(:disabled), select:not(:disabled)')?.focus()
    return true
  }
  async function queue(id,item,material) {
    if (queued || enemyAttackPresentationPending()) return
    const token=++queueToken
    queued=true
    while (queued && token===queueToken && craftingOpen) {
      if (!perform(selected,id,item,material)) break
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
    for (const [id,op] of Object.entries(ArtifactCraftwork.workshopOperations)) {
      if (op.visible?.(selected) === false) continue
      if (!needsItem(op)) renderForgedWeapon(box,id,op)
      else if (workshopPowerAvailable(id)) renderGearOperation(box,id,op)
    }
    const stop=document.createElement('button');stop.type='button';stop.className='camp-button camp-button-quiet'
    stop.textContent=queued?'Stop':'Close'
    stop.onclick=()=>{if(queued){queued=false;queueToken++;cancel();renderPanel()}else close()}
    box.appendChild(stop);overlay.appendChild(box)
  }
  function renderForgedWeapon(box,id,op) {
    const result = ArtifactCraftwork.madnessResult()
    const heading = document.createElement('p')
    heading.className = 'camp-status'
    heading.textContent = result.name + visibleItemTierTag(result)
    box.appendChild(heading)
    const info = document.createElement('p')
    info.className = 'camp-info'
    const {ironPiece} = operationIngredients(op)
    info.textContent = itemStatLine(result) + ' · Iron Pieces for the next reforge: ' +
      Campfires.count('ironPiece') + '/' + ironPiece
    box.appendChild(info)
    const take = document.createElement('button')
    take.type = 'button'
    take.className = 'camp-button camp-button-secondary'
    take.textContent = 'Take weapon'
    take.disabled = queued
    take.onclick = () => {ArtifactCraftwork.takeMadnessResult(selected);renderPanel()}
    box.appendChild(take)
    const reforge = document.createElement('button')
    reforge.type = 'button'
    reforge.className = 'camp-button camp-button-primary'
    const progress = sameJob(player.crafting,selected,id) ? player.crafting.progress : 0
    reforge.textContent = 'Reforge weapon · ' + (progress ? progress+'/' : '') + workTurns(id) + ' turns'
    reforge.disabled = queued || !available(selected,id)
    reforge.onclick = () => queue(id)
    box.appendChild(reforge)
  }
  function renderGearOperation(box,id,op) {
    const name = artifactRule(id,'name')
    const heading = document.createElement('p')
    heading.className = 'camp-status'
    heading.textContent = name
    box.appendChild(heading)
    const info = document.createElement('p')
    info.className = 'camp-info'
    const remaining = op.remaining?.() ?? 0
    const items = player.inventory.filter(op.eligible)
    const materials = op.materials?.() || []
    const job = player.crafting
    const activeJob = job?.recipe===id ? job : null
    const selectedGearIndex = activeJob?.itemId ? items.findIndex(item => item.replayId===activeJob.itemId &&
      sameJob(activeJob,selected,id,item.replayId,activeJob.material)) : -1
    const select = workSelect(name + ' equipment','Choose equipment',
      items.map((item,index) => [String(index),item.name+visibleItemTierTag(item)]),
      selectedGearIndex < 0 ? '' : String(selectedGearIndex),queued || remaining>0)
    const materialSelect = op.materials ? workSelect(name + ' material','Choose crystal',
      materials.map(kind => [kind,itemDefinition(kind).name+' ×'+Campfires.count(kind)]),
      selectedGearIndex < 0 ? '' : activeJob.material,queued || remaining>0) : null
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'camp-button camp-button-primary'
    const selectedItem = () => select.value === '' ? null : items[Number(select.value)]
    const selectedMaterial = () => materialSelect?.value || undefined
    const refresh = () => {
      const item = selectedItem()
      const material = selectedMaterial()
      info.textContent = remaining ? `Ready in ${remaining} turns` :
        !items.length ? 'No eligible equipment in your backpack.' :
        op.materials && !materials.length ? 'No crystals in your backpack.' :
        item && (!op.materials || material) ? op.preview(item,material) : ''
      const progress = item?.replayId && sameJob(job,selected,id,item.replayId,material) ? job.progress : 0
      button.textContent = `${name} · ${progress ? progress + '/' : ''}${workTurns(id)} turns`
      button.disabled = queued || !available(selected,id,item,material)
    }
    select.onchange = refresh
    if (materialSelect) materialSelect.onchange = refresh
    button.onclick = () => queue(id,selectedItem(),selectedMaterial())
    refresh()
    box.appendChild(select)
    if (materialSelect) box.appendChild(materialSelect)
    box.appendChild(info)
    box.appendChild(button)
  }
  function workSelect(label,placeholder,options,chosen,disabled) {
    const select = document.createElement('select')
    select.className = 'workshop-item-select'
    select.setAttribute('aria-label',label)
    for (const [value,text] of [['',placeholder],...options]) {
      const option = document.createElement('option')
      option.value = value
      option.textContent = text
      option.selected = value===chosen
      select.appendChild(option)
    }
    select.disabled = disabled || !options.length
    return select
  }
  function keydown(event) {
    if(event.key==='Escape'){event.preventDefault();close();return}
    Campfires.keydown(event)
  }
  function validateSaved(data) {
    const job=data.player.crafting
    if(job===null)return
    const turns = job && workTurns(job.recipe)
    const op = job && operation(job.recipe)
    const items = typeof job?.itemId === 'string'
      ? (data.player.inventory || []).filter(item => item.replayId === job.itemId) : []
    const validMaterial = op?.materials
      ? ArtifactCraftwork.isInlayCrystal(job?.material) &&
        data.player.inventory?.some(item => item.kind===job.material && (item.count ?? 1)>0)
      : job?.material===undefined
    if(!turns || !validMaterial || !Number.isInteger(job.progress) ||
        job.progress<1 || job.progress>=turns ||
        (op && needsItem(op,data.player)
          ? (!job.itemId || items.length!==1 || !op.eligible(items[0])) : job.itemId!==undefined) ||
        ![job.x,job.y,job.playerX,job.playerY,job.z].every(Number.isInteger) ||
        job.playerX!==data.player.x || job.playerY!==data.player.y ||
        job.z!==data.currentZ || job.z>=0 || job.levelKind!==data.currentLevelKind || !data.caveDecorations?.some(p=>isWorkshop(p) &&
          p.x===job.x && p.y===job.y && p.level===job.z && p.levelKind===job.levelKind))
      throw Error('Invalid saved crafting progress')
  }
  return {configure,clearance,isWorkshop,nearby,reachable,available,perform,performReplay,open,close,keydown,
    interrupt,onAction,onTurn,cancel,validateSaved}
})()
