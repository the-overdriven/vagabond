'use strict'

// Profanum uses the shared character cooldown registry and seeded combat RNG.
const ArtifactProfanum = (() => {
  let tripwire = null
  let grease = null
  const spatialPowers = new Set(['tripwire','false_alarm','grease'])
  const greaseImage = 'img/tiles/grease.png'

  const disguisePowers = new Set(['playing_dead','impersonation','chameleon'])
  const playingDead = () => player.profanumPlayingDeadUntil > turnCount
  const disguise = () => player.profanumDisguise?.until > turnCount ? player.profanumDisguise : null
  const cannotDodge = () => prone(player) || playingDead()

  function endPlayingDead() {
    if (!playingDead()) return
    player.profanumPlayingDeadUntil = 0
    log('You stop playing dead.','info')
  }

  function endDisguise() {
    if (!disguise()) return
    player.profanumDisguise = null
    log('Your disguise fades.','info')
  }

  function tickPersona() {
    if (player.profanumPlayingDeadUntil && player.profanumPlayingDeadUntil<=turnCount+1) {
      player.profanumPlayingDeadUntil = 0
      log('You stop playing dead.','info')
    }
    if (player.profanumDisguise && player.profanumDisguise.until<=turnCount+1) {
      player.profanumDisguise = null
      log('Your disguise fades.','info')
    }
  }

  function resetPersona() {
    player.profanumPlayingDeadUntil = 0
    player.profanumDisguise = null
  }

  function validatePersona(saved) {
    const pose = saved.profanumPlayingDeadUntil
    const form = saved.profanumDisguise
    if (!Number.isSafeInteger(pose) || pose < 0) throw Error('Invalid saved Playing Dead')
    if (form === null) return
    if (!form || !Number.isSafeInteger(form.until) || form.until < 0 ||
        !Array.isArray(form.recognized) || form.recognized.some(id=>typeof id!=='string' || !id) ||
        new Set(form.recognized).size!==form.recognized.length ||
        !(form.power==='impersonation' ? ENEMY_TEMPLATE_BY_NAME[form.species]?.humanoid :
          form.power==='chameleon' && validItemForm(form.item))) throw Error('Invalid saved Profanum disguise')
  }

  function knownHumanoids() {
    return ENEMY_TEMPLATES.filter(t=>t.humanoid && player.killsBySpecies?.[t.name]>0)
      .map(t=>t.name).sort((a,b)=>a.localeCompare(b))
  }

  // Snapshot only the base artwork and identity; never the modifiers,
  // artifact power, curse, stack count or mutable inventory reference.
  function itemForm(item) {
    if (item.kind==='artifact') {
      if (item.artifactSlot==='trinket') return {kind:'artifact',artifactSlot:'trinket',noun:item.noun}
      return {kind:item.artifactSlot,base:item.base || item.noun}
    }
    if (['weapon','armor','shield'].includes(item.kind)) return {kind:item.kind,base:item.base || item.name}
    return {kind:item.kind}
  }

  function validItemForm(item) {
    if (!item || typeof item.kind!=='string') return false
    if (item.kind==='artifact') return item.artifactSlot==='trinket' && ARTIFACT_NOUNS.includes(item.noun)
    if (['weapon','armor','shield'].includes(item.kind)) return typeof item.base==='string' && !!item.base
    return !!itemDefinition(item.kind)
  }

  function chameleonForms() {
    const forms = new Map()
    for (const item of player.inventory) {
      const form=itemForm(item)
      if (validItemForm(form)) forms.set(JSON.stringify(form),form)
    }
    return [...forms.values()]
  }

  function formName(form=disguise()) {
    if (!form) return ''
    return form.power==='impersonation' ? form.species :
      groundItemLabel({kind:'droppeditem',item:{...form.item,name:itemDefinition(form.item.kind)?.name}})
  }

  function playingDeadFools(e) {
    const family = e?.family || enemyTemplateForSavedEnemy(e)?.family
    return playingDead() && !!e && presentOnCurrentLevel(e) && !['undead','construct'].includes(family) &&
      !enemyHasAbility(e,'trueSight') && ['far','homeReanchored'].includes(enemyWanderMode(e))
  }

  function formApplicable(e,form) {
    if (!e || enemyHasAbility(e,'trueSight')) return false
    const template=enemyTemplateForSavedEnemy(e)
    if (!template) return false
    if (form.power==='impersonation') return template.name===form.species
    if (!template.humanoid && template.family!=='living') return false
    return !(template.lootTable || []).some(d=>d.chance>0 && d.kind===form.item.kind)
  }

  function closeEnoughToRecognize(e,form) {
    return presentOnCurrentLevel(e) && Math.max(Math.abs(e.x-player.x),Math.abs(e.y-player.y))<=
      artifactRule(form.power,'recognitionRange') && UndergroundFov.canSee(map,e.x,e.y,player.x,player.y)
  }

  // This read-only predicate is also used by combat and UI queries.
  // Only the gameplay observation hook below may add a recognized ID.
  function hidesFrom(e) {
    if (playingDeadFools(e)) return true
    const form=disguise()
    return !!form && !!e && presentOnCurrentLevel(e) && !e.aware && !e.alarmed && !form.recognized.includes(e.id) &&
      formApplicable(e,form) && !closeEnoughToRecognize(e,form)
  }

  function observe(e) {
    const form=disguise()
    if (!form || !e?.alive || !e.id || enemyIsPassive(e) || form.recognized.includes(e.id) ||
        !closeEnoughToRecognize(e,form) || !formApplicable(e,form) ||
        playerInsideSanctuary() || (playerIsInvisible() && !enemyHasAbility(e,'blind')) ||
        playingDeadFools(e)) return
    form.recognized.push(e.id)
    if (enemyIsVisibleOnMainView(e)) log(`The ${e.name} sees through your disguise!`,'bad')
    return true
  }

  function stopPlayingDeadPursuit(e) {
    if (!playingDeadFools(e)) return false
    if (e.aware || e.pendingAbility || e.bowEvasion || e.bowRetreatHold) {
      e.aware=false
      e.bowEvasion=null
      e.bowRetreatHold=false
      e.farPath=null
      cancelPreparedEnemyAbility(e)
    }
    return true
  }

  // Called at the existing committed gameplay action boundary, independent
  // of whether replay recording is active. A preview is not an action.
  function onAction(action) {
    if (action.type!=='skipTurn') endPlayingDead()
    if (!disguise()) return
    if (action.type==='shoot' || action.type==='castFireball') return endDisguise()
    if (action.type!=='useItem') return
    const item=player.inventory[action.idx]
    const id=SpellScrolls.powerId(item)
    const offensive = ['scrollOfFear','scrollOfChaos','echoBlightHorn'].includes(action.action) ||
      (action.action==='profanumPower' && ['unbuckle','leaky_quiver','sleep','kleptomania'].includes(id)) ||
      (action.action==='geomancyPower' && ['grounding','earthmaw','stonepress','cragbowl'].includes(id)) ||
      (action.action==='omensPower' && id==='marked_by_fate') ||
      (action.action==='spiritsPower' && (['command','soul_link'].includes(id) ||
        (action.option?.vesselAction==='power' &&
          ['charge','web_pull','rupture','weaken','venom','petrifying_gaze','root'].includes(item?.soulVessel?.soul?.powerId))))
    if (offensive) endDisguise()
  }

  function drawPersona(px,py,alpha) {
    if (playingDead()) return false // the player lies down as their own body
    const form=disguise()
    if (!form || deathTransition) return false
    if (form.power==='impersonation') {
      const template=ENEMY_TEMPLATE_BY_NAME[form.species]
      if (!drawImageVisual(px,py,RENDER_STYLE.enemies.tiles?.[form.species],alpha))
        drawCreature(px,py,enemyGlyph(template),enemyColor(template),alpha)
    } else {
      const item=form.item
      if (!drawImageVisual(px,py,droppedInventoryVisual(item),alpha)) {
        const glyph=groundGlyph({kind:'droppeditem',item})
        drawCreature(px,py,glyph.ch,glyph.color,alpha)
      }
    }
    return true
  }

  // Magical sleep never replaces the natural Wyvern sleep state.
  const asleep = (e,atTurn=turnCount) => (e?.profanumSleepUntil || 0)>atTurn
  const cannotAct = e => prone(e) || asleep(e)
  const sleeping = (e,atTurn=turnCount) => naturallySleeping(e,atTurn) || asleep(e,atTurn)

  function wake(e, announce=true) {
    if (!asleep(e)) return false
    e.profanumSleepUntil=0
    if (announce && e.alive && e.hp>0 && presentOnCurrentLevel(e) && enemyIsVisibleOnMainView(e))
      log(`The ${e.name} wakes up!`,'bad')
    return true
  }

  function sleepTargets() {
    const radius=artifactRule('sleep','radius'), maxTier=artifactRule('sleep','maxTargetTier')
    return enemies.filter(e=>e.alive && e.hp>0 && presentOnCurrentLevel(e) && !e.sleeping &&
      !ArtifactGeomancy.buried(e) && e.tier>=1 && e.tier<=maxTier &&
      Math.max(Math.abs(e.x-player.x),Math.abs(e.y-player.y))<=radius &&
      !['undead','construct'].includes(e.family || enemyTemplateForSavedEnemy(e)?.family) &&
      !enemyHasAbility(e,'ethereal') && !enemyInsideSanctuary(e))
  }

  function castSleep() {
    const duration=artifactRule('sleep',raceDef()?.id==='wyrdling'?'wyrdlingDuration':'duration')
    const targets = sleepTargets()
    for (const e of targets) {
      cancelPreparedEnemyAbility(e)
      e.profanumSleepUntil=Math.max(e.profanumSleepUntil||0,turnCount+duration+1)
      e.farPath=null
    }
    const visible = targets.filter(enemyIsVisibleOnMainView)
    log(visible.length
      ? `A wave of drowsiness spreads. ${visible.map(e=>e.name).join(', ')} ${visible.length===1 ? 'falls' : 'fall'} asleep.`
      : 'A wave of drowsiness spreads. You see no creatures fall asleep.', visible.length ? 'good' : 'info')
    if (!replayAnimationsDisabled && !replaySimulationMode)
      soundAnims.push({x:player.x+.5,y:player.y+.5,start:performance.now(),duration:SOUND_ANIM_MS,wave:true,
        mapKey:currentMapViewKey()})
  }

  function tickEnemies() {
    for (const e of enemies) {
      // Keep off-floor deadlines available to chronological surface catch-up.
      if (e.profanumSleepUntil && presentOnCurrentLevel(e) && e.profanumSleepUntil<=turnCount+1) {
        wake(e)
        e.profanumSleepUntil=0
      }
      if (e.profanumBaitId && !baitFor(e)) clearBait(e)
    }
  }

  function baitFor(e) {
    if (!e?.profanumBaitId) return null
    return groundItems.find(g=>g.profanumBaitId===e.profanumBaitId && g.kind==='droppeditem' &&
      g.item && (g.level??0)===(e.level??0) && enemyLevelKind(g,g.level??0)===enemyLevelKind(e,e.level??0)) || null
  }

  function clearBait(e) {
    if (!e?.profanumBaitId) return
    const bait=groundItems.find(g=>g.profanumBaitId===e.profanumBaitId)
    if (bait) delete bait.profanumBaitId
    e.profanumBaitId=null
  }

  function baitRemoved(g) {
    if (!g?.profanumBaitId) return
    const actor=enemies.find(e=>e.profanumBaitId===g.profanumBaitId)
    if (actor) clearBait(actor)
    else delete g.profanumBaitId
  }

  function baitItems(spentScroll=null) {
    if (!inventoryDropTileOpen() ||
        groundItems.some(g=>onCurrentLevel(g) && g.x===player.x && g.y===player.y)) return []
    const equipped=new Set(Object.values(player.equip).filter(Boolean))
    return player.inventory.map((item,idx)=>({item,idx})).filter(({item})=>
      (item!==spentScroll || item.count>1) && canDropInventoryItem(item) && item.kind!=='gold' && !equipped.has(item) && (item.count??1)>0)
  }

  function baitTargets(spentScroll) {
    if (!baitItems(spentScroll).length) return []
    return enemies.filter(e=>e.humanoid && e.tier>=1 && e.tier<=artifactRule('kleptomania','maxTargetTier') &&
      ArtifactOmens.visible(e) && !enemyInvisibleActive(e) && !enemyInsideSanctuary(e) &&
      !ArtifactSpirits.isCommanded(e) && !enemyTheftEscapeActive(e) && !baitFor(e) &&
      validFireballTarget(e.x,e.y))
  }

  function castKleptomania(targets) {
    const enemy=pick(targets)
    const {idx}=pick(baitItems())
    const {dropped,item}=takeInventoryDropUnit(idx)
    clearBait(enemy)
    // Exactly one committed activation per world turn; owner + turn is a
    // stable identity even when groundItems is sorted or the world changes Z.
    const id=`${enemy.id}:${turnCount}`
    groundItems.push({kind:'droppeditem',item:dropped,x:player.x,y:player.y,level:currentZ,
      levelKind:currentLevelKind(),caveIndex:currentCave,playerDropped:true,profanumBaitId:id})
    enemy.profanumBaitId=id
    finishInventoryDrop(item)
    cancelPreparedEnemyAbility(enemy)
    enemy.bowEvasion=null;enemy.bowRetreatHold=false;enemy.farPath=null
    log(`You drop ${groundItemLabel({kind:'droppeditem',item:dropped})}; the ${enemy.name} is drawn to it.`,'good')
  }

  function takeBait(e,bait) {
    // The item is moved, not rerolled/cloned into an additional loot entry.
    const item=bait.item
    clearBait(e)
    groundItems.splice(groundItems.indexOf(bait),1)
    beginStolenItemEscape(e,item,enemyIsVisibleOnMainView(e) ?
      `The ${e.name} snatches ${groundItemLabel({kind:'droppeditem',item})} and runs away!` : null)
  }

  function baitTurn(e,immobile=false) {
    if (!e.profanumBaitId) return false
    const bait=baitFor(e)
    if (!bait) {clearBait(e);return false}
    // Any actor can delay access, but only impassable geometry ends the lure.
    const onGoal=()=>e.x===bait.x&&e.y===bait.y
    if (onGoal()) {takeBait(e,bait);return true}
    const playerBlocks=player.x===bait.x&&player.y===bait.y
    const distance=Math.max(Math.abs(e.x-bait.x),Math.abs(e.y-bait.y))
    if (!withPathingStoves(()=>enemyCanPathThrough(e,bait.x,bait.y))) {clearBait(e);return false}
    if (playerBlocks && distance<=1) {
      if (!playerHiddenFromEnemy(e)) enemyAttackPlayer(e)
      return true
    }
    if (immobile) return true
    const occupiedGoal=occupied.has(keyXY(bait.x,bait.y))
    if (occupiedGoal && distance<=1) return true
    // Reuse exact-target food pathing: small local search in normal play,
    // whole-floor fallback to distinguish a long detour from disconnection.
    const options={adjacentGoal:playerBlocks||occupiedGoal}
    let step=enemyFindStepToFood(e,bait.x,bait.y,options)
    if (!step) {
      const geometry=enemyFindStepToFood(e,bait.x,bait.y,{ignoreActors:true}) ||
        enemyFindStepToFood(e,bait.x,bait.y,{wholeMap:true,ignoreActors:true})
      if (!geometry) {clearBait(e);return false}
      step=enemyFindStepToFood(e,bait.x,bait.y,{...options,wholeMap:true})
    }
    if (step) {
      enemyStepTowardPlayer(e,step)
      if (e.alive && presentOnCurrentLevel(e) && onGoal() && !cannotAct(e) && baitFor(e)===bait) takeBait(e,bait)
    }
    return true
  }

  function validateEnemyState(e) {
    if (!Number.isSafeInteger(e.profanumSleepUntil) || e.profanumSleepUntil<0 ||
        !(e.profanumBaitId===null || typeof e.profanumBaitId==='string' && e.profanumBaitId) ||
        !Array.isArray(e.stolenExtraItems) || e.stolenExtraItems.some(item=>!item || typeof item.kind!=='string') ||
        (e.stolenExtraItems.length && !e.stolenItem))
      throw Error('Invalid saved Profanum enemy state')
  }

  function dryFloor(x,y,z=currentZ,terrain=map) {
    const tile = terrain?.[y]?.[x]
    if (!TILE[tile]?.walk || ['water','river','lava','towervoid'].includes(tile) ||
        supportAt(terrain,z,x,y)) return false
    return terrain!==map || isWalkable(x,y)
  }

  function liveGrease() {
    return grease && grease.until > turnCount ? grease : null
  }

  function greaseSnapshot() {
    const area = liveGrease()
    if (!area) return null
    const {z,levelKind,until,cells} = area
    return {z,levelKind,until,cells:structuredClone(cells)}
  }

  function restoreGrease(saved,width,height) {
    grease = null
    if (saved == null) return
    const {z,levelKind,cells,until} = saved
    if (!validLevel(z,levelKind) || !Number.isSafeInteger(until) || until<0 ||
        !Array.isArray(cells) || !cells.length || cells.length>21 ||
        !cells.every(p=>validCell(p,width,height)) ||
        new Set(cells.map(p=>keyXY(p.x,p.y))).size!==cells.length)
      throw new Error('Invalid saved Grease')
    grease = {z,levelKind,until,cells:structuredClone(cells)}
  }

  function greaseHere(actor,x,y) {
    const area = liveGrease()
    const z = actor===player ? currentZ : actor.level ?? 0
    const levelKind = actor===player ? currentLevelKind() : enemyLevelKind(actor,z)
    return area && area.z===z && area.levelKind===levelKind &&
      area.cells.some(p=>p.x===x && p.y===y) && dryFloor(x,y,z,worldTerrainFor(z,levelKind))
  }

  function drawGrease(visible, monochrome) {
    const area = liveGrease()
    if (!area || area.z!==currentZ || area.levelKind!==currentLevelKind()) return
    for (const {x,y} of area.cells) {
      if ((visible && !visible.has(keyXY(x,y))) || !dryFloor(x,y)) continue
      const px = Math.round((x-camX)*TILE_PX), py = Math.round((y-camY)*TILE_PX)
      if (px<-TILE_PX || py<-TILE_PX || px>canvas.width || py>canvas.height) continue
      if (drawImageVisual(px,py,{image:greaseImage,scale:1},undefined,monochrome)) continue
      drawTile(px,py,'~',monochrome?'#a8a8a8':'#d1a855',tileBackground(x,y,map[y][x]))
    }
  }
  const isSpatial = id => spatialPowers.has(id)

  function supportAt(terrain, z, x, y) {
    const tile = terrain?.[y]?.[x]
    if (!tile || ['towervoid','water','river','lava'].includes(tile)) return null
    if (z === 0 && grasslandTrees.has(keyXY(x,y))) return 'tree'
    return TILE[tile]?.walk === false ? tile : null
  }

  function wireCells(a, b) {
    const dx = b.x-a.x, dy = b.y-a.y
    const distance = Math.max(Math.abs(dx),Math.abs(dy))
    if (distance < 2 || distance > artifactRule('tripwire','maxSpan')+1 ||
        (dx && dy && Math.abs(dx) !== Math.abs(dy))) return []
    return Array.from({length:distance-1},(_,i)=>({x:a.x+Math.sign(dx)*(i+1),y:a.y+Math.sign(dy)*(i+1)}))
  }

  function visibleSupport(x,y) {
    return Number.isInteger(x) && Number.isInteger(y) &&
      undergroundTileVisible(x,y) && UndergroundFov.canSee(map,player.x,player.y,x,y) &&
      !!supportAt(map,currentZ,x,y)
  }

  function targetCells(id,x,y,anchor=null) {
    if (id === 'false_alarm') {
      const cells = [{x,y},{x:x+1,y},{x,y:y+1},{x:x+1,y:y+1}]
      return cells.every(p=>validFireballTarget(p.x,p.y)) ? cells : []
    }
    if (id === 'grease') return validFireballTarget(x,y)
      ? fireballBlastTiles(x,y).filter(p=>dryFloor(p.x,p.y)) : []
    if (!visibleSupport(x,y)) return []
    if (!anchor) return [{x,y}]
    if (!visibleSupport(anchor.x,anchor.y)) return []
    const cells = wireCells(anchor,{x,y})
    const seen = currentZ === 0 ? discovered : undergroundDiscovered
    return cells.every(p=>seen?.[p.y]?.[p.x] && isWalkable(p.x,p.y) &&
      !['water','river','lava'].includes(map[p.y][p.x]) && !supportAt(map,currentZ,p.x,p.y) &&
      !(player.x===p.x && player.y===p.y) && !occupied.has(keyXY(p.x,p.y)) &&
      !(currentZ===0 && npcs.some(n=>n.x===p.x && n.y===p.y)) &&
      !groundItems.some(g=>onCurrentLevel(g) && g.x===p.x && g.y===p.y)) ? cells : []
  }

  function supportsIntact(wire) {
    const {z,levelKind,supports} = wire
    const terrain = worldTerrainFor(z,levelKind)
    return supports.every(p=>supportAt(terrain,z,p.x,p.y)===p.kind)
  }

  function refreshTripwire() {
    if (tripwire && !supportsIntact(tripwire)) tripwire = null
  }

  function terrainChanged({x,y,z,levelKind}) {
    if (tripwire?.z === z && tripwire.levelKind === levelKind &&
        tripwire.supports.some(p=>p.x===x && p.y===y)) refreshTripwire()
  }

  function snapshot() {
    if (!tripwire || !supportsIntact(tripwire)) return null
    const {z,levelKind,supports} = tripwire
    return {z,levelKind,supports:structuredClone(supports)}
  }

  function validLevel(z,levelKind) {
    return Number.isSafeInteger(z) &&
      levelKind === (z===0?'surface':z>0?'tower':levelKind==='crypt2' && z===-2?'crypt2':'chain')
  }

  function validCell(p,width,height) {
    return Number.isInteger(p?.x) && Number.isInteger(p?.y) && p.x>=0 && p.x<width && p.y>=0 && p.y<height
  }

  function restore(saved, width, height) {
    if (saved == null) { tripwire = null; return }
    const {z,levelKind,supports} = saved
    if (!validLevel(z,levelKind) || !Array.isArray(supports) || supports.length!==2 ||
        !supports.every(p=>validCell(p,width,height) && typeof p.kind==='string') ||
        !wireCells(...supports).length) throw new Error('Invalid saved Tripwire')
    tripwire = {z,levelKind,supports:structuredClone(supports),cells:wireCells(...supports)}
  }

  const prone = actor => (actor?.profanumProneActions || 0) > 0
  const enemyLevelKind = (enemy,z) => enemy.levelKind || (z===0?'surface':z>0?'tower':'chain')
  const grounded = enemy => !enemyHasAbility(enemy,'ethereal') &&
    (!enemyHasAbility(enemy,'fly') || enemy.sleeping)

  function skipProneAction(actor) {
    if (!prone(actor)) return false
    actor.profanumProneActions--
    return true
  }

  function knockDown(actor,x,y,source) {
    actor.profanumProneActions = artifactRule('tripwire','proneActions')
    if (actor===player) {
      endPlayingDead()
      clearAutoPath()
      clearHoveredAutoPath()
      pendingMove=null
      bowAimTarget=null
      if (fireballAim) cancelFireballTargeting()
      log('You slip and fall!','bad')
    } else {
      if (!presentOnCurrentLevel(actor)) return
      cancelPreparedEnemyAbility(actor)
      if (!enemyIsVisibleOnMainView(actor)) return
      log(source==='tripwire' ? `The ${actor.name} trips and falls!` : `The ${actor.name} slips and falls!`,'good')
    }
    if (!replayAnimationsDisabled && !replaySimulationMode)
      spawnDamageNumber(x,y,source==='tripwire'?'Tripped!':'Slipped!','#e3c589')
  }

  function wireAt(enemy,x,y) {
    if (!tripwire || !enemy.alive || enemy.hp<=0 || !grounded(enemy)) return false
    const z = enemy.level ?? 0
    if (z !== tripwire.z || enemyLevelKind(enemy,z) !== tripwire.levelKind) return false
    refreshTripwire()
    return !!tripwire?.cells.some(p=>p.x===x && p.y===y)
  }

  function slip(actor,x,y) {
    if (actor.hp<=0 || prone(actor) || !greaseHere(actor,x,y)) return false
    if (actor!==player && (!actor.alive || !grounded(actor) ||
        (actor.family || enemyTemplateForSavedEnemy(actor)?.family)==='undead')) return false
    if (!chance(artifactRule('grease','slipChance'))) return false
    knockDown(actor,x,y,'grease')
    return true
  }

  function enemyEntered(enemy, fromX, fromY) {
    if (fromX===enemy.x && fromY===enemy.y) return false
    observe(enemy)
    if (wireAt(enemy,enemy.x,enemy.y)) {
      tripwire = null
      knockDown(enemy,enemy.x,enemy.y,'tripwire')
      return true
    }
    return slip(enemy,enemy.x,enemy.y)
  }

  function playerEntered(fromX,fromY,changedFloor=false) {
    if (changedFloor || player.x!==fromX || player.y!==fromY) {
      endPlayingDead()
      if (disguise()) for (const e of enemies) if (e.alive && presentOnCurrentLevel(e)) observe(e)
      return slip(player,player.x,player.y)
    }
    return false
  }

  function rushInterrupted(enemy,x,y) {
    return wireAt(enemy,x,y) || slip(enemy,x,y)
  }

  function drawTripwire() {
    if (tripwire?.z !== currentZ || tripwire.levelKind !== currentLevelKind() || !supportsIntact(tripwire)) return
    const [a,b] = tripwire.supports
    const ux = Math.sign(b.x-a.x), uy = Math.sign(b.y-a.y)
    const seen = currentZ === 0 ? discovered : undergroundDiscovered
    for (const {x,y} of tripwire.cells) {
      if (!seen?.[y]?.[x] || x+1<camX || y+1<camY || x>=camX+VIEW_W || y>=camY+VIEW_H) continue
      const px = (x-camX+0.5)*TILE_PX, py = (y-camY+0.5)*TILE_PX
      const half = TILE_PX/2
      ctx.save()
      ctx.beginPath()
      ctx.rect(px-half,py-half,TILE_PX,TILE_PX)
      ctx.clip()
      ctx.lineWidth = Math.max(2,TILE_PX*.08)
      ctx.strokeStyle = '#472636'
      ctx.beginPath()
      ctx.moveTo(px-ux*half,py-uy*half)
      ctx.lineTo(px+ux*half,py+uy*half)
      ctx.stroke()
      ctx.strokeStyle = undergroundTileVisible(x,y) ? '#ffd48a' : '#be8a68'
      ctx.setLineDash([Math.max(2,TILE_PX*.14),Math.max(2,TILE_PX*.09)])
      ctx.lineWidth *= .6
      ctx.stroke()
      ctx.restore()
    }
  }

  function commitCooldown(id, mischief = playerHasArtifactAbility('mischief')) {
    if (!ARTIFACT_ABILITIES.domains.profanum.includes(id) ||
        !ARTIFACT_ABILITIES.abilities[id]?.enabled ||
        !artifactAbilityUsesButton(ARTIFACT_ABILITIES.abilities[id]) ||
        !ArtifactWayfaring.startCooldown(id)) return false
    if (mischief) {
      const changed = ArtifactWayfaring.reduceCooldowns(other =>
        other !== id && ARTIFACT_ABILITIES.domains.profanum.includes(other) &&
        ARTIFACT_ABILITIES.abilities[other]?.enabled && artifactAbilityUsesButton(ARTIFACT_ABILITIES.abilities[other]), artifactRule('mischief', 'reduction'))
      if (changed) artifactAbilityMessage('mischief', 'Mischief hastens your other tricks.',
        'Your tricks recover more quickly.')
    }
    return true
  }

  function catchArrow(projectile, spellAttack = null, popupDelay = 0) {
    if (spellAttack || projectile !== 'arrow' || !playerHasArtifactAbility('arrow_catcher') ||
        !chance(artifactRule('arrow_catcher', 'chance'))) return false
    addInventoryItem('arrows')
    log('You catch the arrow!', 'good')
    if (!replayAnimationsDisabled && !replaySimulationMode)
      spawnDamageNumber(player.x, player.y, 'Caught!', '#e3c589', popupDelay)
    return true
  }

  // Recovery is calculated at consumption. Existing racial scaling and the
  // shared food timer remain responsible for the rate and actual HP restored.
  function feastRecovery(kind, amount, announce = false) {
    if (!['berries','fish'].includes(kind) && itemDefinition(kind)?.effect?.cookedRecovery === undefined)
      return amount
    if (!playerHasArtifactAbility('feast') || !Campfires.warm()) return amount
    const boosted = Math.round(amount * artifactRule('feast', 'recoveryMultiplier'))
    if (announce && boosted > amount) {
      log('The meal by the fire feels especially nourishing.', 'good')
      if (!replayAnimationsDisabled && !replaySimulationMode)
        spawnDamageNumber(player.x, player.y, 'Nourished!', '#e3c589')
    }
    return boosted
  }

  function activeItem(item) {
    const id=SpellScrolls.powerId(item)
    return SpellScrolls.trinketSource(item) && ARTIFACT_ABILITIES.domains.profanum.includes(id) &&
      artifactAbilityUsesButton(SpellScrolls.definition(item))
  }

  function quiverTargets() {
    const radius = artifactRule('leaky_quiver', 'radius')
    return enemies.filter(e => e.alive && e.hp > 0 && presentOnCurrentLevel(e) &&
      Math.max(Math.abs(e.x-player.x), Math.abs(e.y-player.y)) <= radius &&
      enemyIsShooter(e) && ['arrow','stone'].includes(shooterDefinition(e).projectile) &&
      !enemyInvisibleActive(e) && !enemyInsideSanctuary(e) && ArtifactOmens.visible(e) &&
      UndergroundFov.canSee(map,player.x,player.y,e.x,e.y))
  }

  function targetsFor(id,spentScroll) {
    if (id === 'leaky_quiver') return quiverTargets()
    if (id === 'playing_dead') return [player]
    if (id === 'impersonation') return knownHumanoids()
    if (id === 'chameleon') return chameleonForms()
    if (id === 'sleep') return [player] // blind/empty casts are valid
    if (id === 'kleptomania') return baitTargets(spentScroll)
    return enemies.filter(e => e.humanoid && e.tier >= 1 && e.tier <= artifactRule(id,'maxTargetTier') &&
      equippedArmor(e.equipment) && Math.max(Math.abs(e.x-player.x),Math.abs(e.y-player.y)) <= artifactRule(id,'radius') &&
      ArtifactOmens.visible(e) && !enemyInvisibleActive(e) && !enemyInsideSanctuary(e) &&
      UndergroundFov.canSee(map,player.x,player.y,e.x,e.y))
  }

  function jugglerSlots() {
    if (!meleeCombatSkill(player.equip.weapon) || (player.equip.weapon.twoHanded && player.equip.shield) ||
        !playerHasArtifactAbility('juggler')) return []
    const slots = []
    player.inventory.forEach((item,index) => {
      if (meleeCombatSkill(item) && (!item.twoHanded || !player.equip.shield)) slots.push(index)
    })
    return slots
  }

  function jugglerGrace() {
    return jugglerSlots().length ? artifactRule('juggler','graceBonus') : 0
  }

  function rotateWeapon() {
    const slots = jugglerSlots()
    if (!slots.length) return false
    const old = player.equip.weapon
    const next = player.inventory[slots[0]]
    for (let i=0; i<slots.length-1; i++) player.inventory[slots[i]] = player.inventory[slots[i+1]]
    player.inventory[slots.at(-1)] = old
    setPlayerWeapon(next)
    artifactAlchemistClamp()
    bowAimTarget = null
    clearHoveredAutoPath()
    log(`You switch from ${artifactDisplayName(old)} to ${artifactDisplayName(next)}.`,'good')
    if (!replayAnimationsDisabled && !replaySimulationMode)
      spawnDamageNumber(player.x,player.y,artifactDisplayName(next),'#e3c589')
    return true
  }

  function canActivate(idx) {
    const item = player.inventory[idx], id = SpellScrolls.powerId(item)
    return activeItem(item) && SpellScrolls.readySource(item) && player.hp > 0 && !deathTransition && !prone(player) &&
      !player.wayfaring?.rush && !playerInsideSanctuary() &&
      (!isActuallySwimming() || raceHas('swims')) &&
      !ArtifactWayfaring.cooldownRemaining(id) && (isSpatial(id) || targetsFor(id,SpellScrolls.power(item) ? item : null).length > 0)
  }

  function activate(idx, option) {
    if (!canActivate(idx) || !canUseItemsWhileSwimming()) return false
    const item = player.inventory[idx], id = SpellScrolls.powerId(item)
    if (isSpatial(id) && !option)
      return !replayPlaying && !replaySimulationMode && beginProfanumTargeting(item,id)
    if (id==='impersonation' && !knownHumanoids().includes(option?.species)) return false
    const anchor = option?.anchor
    if (id === 'tripwire' && !anchor) return false
    const cells = isSpatial(id) ? targetCells(id,option?.x,option?.y,anchor) : []
    if (isSpatial(id) && !cells.length) return false
    const targets = isSpatial(id) ? [] : targetsFor(id,SpellScrolls.power(item) ? item : null)
    // A committed trick can itself drop the Mischief trinket as bait.
    // Eligibility belongs to the activation, not the resulting inventory.
    const mischief = playerHasArtifactAbility('mischief')
    ensureReplayItemIds()
    const scope = recordReplayAction({type:'useItem',action:'profanumPower',idx,replayId:item.replayId,
      ...(isSpatial(id) ? {option:{x:option.x,y:option.y,...(anchor?{anchor:{x:anchor.x,y:anchor.y}}:{})}} :
        id==='impersonation' ? {option:{species:option.species}} : {})})
    try {
      ArtifactWayfaring.baselinePosition()
      clearAutoPath(); pendingMove=null; bowAimTarget=null; toggleInv(false)
      if (isSpatial(id)) cancelFireballTargeting()
      SpellScrolls.consume(item)
      if (disguisePowers.has(id)) {
        const until=turnCount+artifactRule(id,'duration')+1
        if (id==='playing_dead') {
          player.profanumPlayingDeadUntil=until
          consecutiveWaitTurns=0
          log('You fall still and play dead.','good')
          for (const e of enemies) if (e.alive && presentOnCurrentLevel(e)) stopPlayingDeadPursuit(e)
        } else {
          player.profanumDisguise={power:id,until,recognized:[],
            ...(id==='impersonation'?{species:option.species}:{item:pick(targets)})}
          const label=formName()
          log(id==='impersonation'?`You assume the guise of a ${label}.`:`You assume the shape of ${label}.`,'good')
          for (const e of enemies) if (e.alive && presentOnCurrentLevel(e)) observe(e)
        }
      } else if (id==='sleep') {
        castSleep()
      } else if (id==='kleptomania') {
        castKleptomania(targets)
      } else if (id === 'tripwire') {
        const supports = [anchor,{x:option.x,y:option.y}].map(({x,y})=>({x,y,kind:supportAt(map,currentZ,x,y)}))
        tripwire = {z:currentZ,levelKind:currentLevelKind(),supports,cells}
        log('You stretch a tripwire between the obstacles.','good')
      } else if (id === 'grease') {
        grease = {z:currentZ,levelKind:currentLevelKind(),cells,
          until:turnCount+artifactRule(id,'duration')+1}
        log('You spread grease across the ground.','good')
      } else if (id === 'false_alarm') {
        Mining.emitNoise(option.x,option.y,{radius:artifactRule(id,'hearingRadius'),size:2,
          steps:artifactRule(id,'investigationSteps'),source:'false_alarm'})
        log('A false alarm echoes nearby.','good')
        if (!replayAnimationsDisabled && !replaySimulationMode)
          soundAnims.push({x:option.x+.5,y:option.y+.5,start:performance.now(),duration:SOUND_ANIM_MS,wave:true,
            mapKey:currentMapViewKey()})
      } else if (id === 'unbuckle') {
        const enemy = targets.length === 1 ? targets[0] : pick(targets)
        const armor = enemy.equipment
        const converted = detachEnemyEquipment(enemy,armor)
        placeEnemyLootOnGround(enemy,armor)
        log(`The ${enemy.name}'s armor falls to the ground.`,'good')
        if (!replayAnimationsDisabled && !replaySimulationMode) {
          spawnDamageNumber(enemy.x,enemy.y,'Unbuckled!','#e3c589')
          if (converted) spawnRareDropAnim(enemy)
        }
      } else {
        for (const e of targets) {
          const remaining = e.shotsRemaining
          e.shotsRemaining = 0
          switchEnemyShooterMode(e,'melee',true)
          if (shooterDefinition(e).projectile === 'arrow')
            placeEnemyLootOnGround(e,createItem('arrows',{count:remaining}))
        }
        log("Ammunition spills from the enemy's quiver.",'good')
        if (!replayAnimationsDisabled && !replaySimulationMode)
          spawnDamageNumber(player.x,player.y,'Leaky Quiver!','#e3c589')
      }
      commitCooldown(id,mischief)
      consumeItemTurn()
      return true
    } finally { finishRecordedReplayAction(scope) }
  }

  return {commitCooldown, catchArrow, feastRecovery, activeItem, canActivate, activate, jugglerGrace, rotateWeapon,
    targetCells, snapshot, restore, refreshTripwire, terrainChanged, prone, skipProneAction,
    enemyEntered, playerEntered, wireAt, rushInterrupted, drawTripwire,
    greaseSnapshot, restoreGrease, drawGrease, greaseImage,
    playingDead, disguise, cannotDodge, endPlayingDead, endDisguise, tickPersona, resetPersona, validatePersona,
    knownHumanoids, chameleonForms, formName, hidesFrom, observe, stopPlayingDeadPursuit, onAction, drawPersona,
    asleep, sleeping, cannotAct, wake, tickEnemies, baitFor, clearBait, baitRemoved, baitTurn, validateEnemyState}
})()
