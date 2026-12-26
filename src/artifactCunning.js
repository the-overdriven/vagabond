'use strict'

const ArtifactCunning = (() => {
  const razor = 'whirling_razor', plate = 'springplate', trail = 'backtrail'
  const fresh = () => ({razor:null,plate:null,trail:null})
  const bladeView = document.getElementById('whirlingRazorView')
  const bladeSprite = document.getElementById('whirlingRazorSprite')
  let bladeAnchor = null
  const hideBladeSprite = () => {if (!bladeView.hidden) bladeView.hidden = true}
  const reset = () => {player.cunning = fresh();hideBladeSprite()}
  bladeSprite.addEventListener('load', () => {
    if (player.cunning.razor) render()
  })
  const cell = (x,y) => ({x,y})
  const levelCell = (x,y) => ({x,y,level:currentZ,levelKind:currentLevelKind()})
  const distance = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
  const visible = (x,y) => undergroundTileVisible(x,y) &&
    UndergroundFov.canSee(map,player.x,player.y,x,y,UndergroundFov.RADIUS)
  const ground = (x,y) => isWalkable(x,y) && !projectileTerrainBlocks(player,x,y) &&
    !['water','lava'].includes(map[y]?.[x]) && !(currentZ === 0 && isTempleGround(map[y][x]))

  function activeItem(item) {
    const id=SpellScrolls.powerId(item)
    return SpellScrolls.trinketSource(item) && [razor,plate].includes(id) &&
      artifactAbilityUsesButton(SpellScrolls.definition(item))
  }

  function canActivate(item) {
    const id=SpellScrolls.powerId(item)
    return activeItem(item) && SpellScrolls.readySource(item) && player.hp > 0 && !deathTransition &&
      !ArtifactProfanum.prone(player) && !player.wayfaring?.rush && !playerInsideSanctuary() &&
      !SpellScrolls.cooldownRemaining(item) &&
      (!currentDevice(id) || !onCurrentLevel(currentDevice(id)))
  }

  function currentDevice(id) {
    return id === razor ? player.cunning.razor : player.cunning.plate
  }

  function laneStep(from,to) {
    if (projectileTerrainBlocks(from,to.x,to.y) ||
        (currentZ === 0 && isTempleGround(map[to.y]?.[to.x]))) return false
    return from.x === to.x || from.y === to.y ||
      !projectileTerrainBlocks(from,to.x,from.y) || !projectileTerrainBlocks(from,from.x,to.y)
  }

  function targetCells(id,x,y) {
    const target = cell(x,y)
    if (![razor,plate].includes(id) || !Number.isInteger(x) || !Number.isInteger(y) ||
        !map[y]?.[x] || distance(player,target) > artifactRule(id,'range') ||
        !distance(player,target) || !visible(x,y)) return []
    if (id === plate) return ground(x,y) && !occupied.has(keyXY(x,y)) ? [target] : []
    if (distance(player,target) < 2) return []
    const line = projectilePathBetween(player.x,player.y,x,y)
    return line.slice(1).every((p,i) => laneStep(line[i],p) && visible(p.x,p.y)) ? line.slice(1) : []
  }

  function activate(idx,target) {
    const item = player.inventory[idx]
    if (!canActivate(item) || !canUseItemsWhileSwimming() || onlineRecordsBlockActions() ||
        enemyAttackPresentationPending()) return false
    const id = SpellScrolls.powerId(item)
    if (!target) return !replayPlaying && !replaySimulationMode && beginWorldTargeting({item,cunning:id})
    const points = targetCells(id,target.x,target.y)
    if (!points.length) return false
    ensureReplayItemIds()
    const scope = recordReplayAction({type:'useItem',action:'cunningPower',idx,replayId:item.replayId,
      option:cell(target.x,target.y)})
    try {
      ArtifactWayfaring.baselinePosition()
      SpellScrolls.startCooldown(id,item)
      SpellScrolls.consume(item)
      playLootSound('magic')
      clearAutoPath(); pendingMove=null; bowAimTarget=null; toggleInv(false)
      const until = turnCount + artifactRule(id,'duration') + 1
      if (id === razor) {
        player.cunning.razor = {...levelCell(player.x,player.y),until,line:[cell(player.x,player.y),...points],
          index:0,direction:1,legs:artifactRule(id,'legs'),damage:strength(id)}
        log('A razor starts cutting along the marked lane.','good')
      } else {
        player.cunning.plate = {...levelCell(target.x,target.y),until,damage:strength(id)}
        log('You arm a spring-loaded plate.','good')
      }
      cancelFireballTargeting()
      consumeItemTurn()
      return true
    } finally {finishRecordedReplayAction(scope)}
  }

  function strength(id) {
    return artifactRule(id,'damage') + Math.floor(player.lvl / artifactRule(id,'levelsPerDamage'))
  }

  function hostile(e) {
    return e.alive && e.hp > 0 && presentOnCurrentLevel(e) && !enemyIsPassive(e) && !enemyInsideSanctuary(e) &&
      !ArtifactSpirits.isCommanded(e) && e.pendingAbility?.type !== 'burrow' && !ArtifactGeomancy.buried(e)
  }

  function harm(e,id,atk,delay=0) {
    if (enemyImmunityActive(e) ||
        ArtifactSpirits.etherealBlocksWeapon(e,null,false)) return 0
    const damage = damageRoll(atk,enemyDef(e))
    return resolveArtifactSideHit(e,damage,id,'The cutting force hits the',{onKillPowers:false,impactDelay:delay})
  }

  function tick() {
    const state = player.cunning
    for (const key of ['razor','plate','trail'])
      if (state[key]?.until <= turnCount) state[key] = null
    const blade = state.razor
    if (!blade || !onCurrentLevel(blade) || ArtifactSpirits.blocksEnemyActions()) return
    const index = blade.index + blade.direction
    const next = blade.line[index]
    if (!laneStep(blade.line[blade.index],next)) {state.razor = null;return}
    blade.index = index
    const enemy = enemies.find(e=>e.x===next.x && e.y===next.y && hostile(e))
    if (enemy) harm(enemy,razor,blade.damage)
    if (index === 0 || index === blade.line.length-1) {
      blade.legs--
      blade.direction *= -1
      if (!blade.legs) state.razor = null
    }
  }

  function playerStepped(from,voluntary,teleport,consumesTurn) {
    if (!voluntary || teleport || !consumesTurn || playerInsideSanctuary() ||
        !playerHasArtifactAbility(trail) || !ground(from.x,from.y) ||
        ArtifactWayfaring.cooldownRemaining(trail)) return
    if (!enemies.some(e=>hostile(e) && distance(e,from)===1 && distance(e,player)>1 &&
        visible(e.x,e.y) && enemyCanBeSeen(e))) return
    ArtifactWayfaring.startCooldown(trail)
    player.cunning.trail = {...levelCell(from.x,from.y),until:turnCount+artifactRule(trail,'duration')+1,damage:strength(trail)}
  }

  // Call after the built-in entry hazards so forced movement never applies
  // the original tile's hazards twice. Consume before entering another tile.
  function enemyEntered(e,fromX,fromY) {
    if (!player.cunning.razor && !player.cunning.trail && !player.cunning.plate) return false
    if (ArtifactSpirits.blocksEnemyActions() || Math.max(Math.abs(e.x-fromX),Math.abs(e.y-fromY)) !== 1 ||
        !hostile(e) || ArtifactSpirits.etherealBlocksWeapon(e,null,false)) return false
    const state = player.cunning
    const blade = state.razor
    if (blade && blade.until > turnCount && onCurrentLevel(blade) && distance(e,blade.line[blade.index]) === 0)
      harm(e,razor,blade.damage)
    if (!e.alive || e.hp<=0 || player.hp<=0 || deathTransition || ArtifactSpirits.linkDeathPending() ||
        enemyHasAbility(e,'fly')) return false
    const matches = device => device && device.until > turnCount && onCurrentLevel(device) &&
      device.x === e.x && device.y === e.y && ground(e.x,e.y)
    consumeTrailAt(e)
    if (!e.alive || player.hp<=0 || deathTransition || ArtifactSpirits.linkDeathPending() ||
        !matches(state.plate)) return false
    const {damage} = state.plate
    state.plate = null
    if (!harm(e,plate,damage) || !e.alive || player.hp<=0 ||
        deathTransition || ArtifactSpirits.linkDeathPending() || ArtifactOmens.enemyRooted(e)) return false
    const dx = e.x-fromX, dy = e.y-fromY
    if (!enemyKnockbackTileOpen(e,e.x+dx,e.y+dy) ||
        (dx && dy && (!enemyKnockbackTileOpen(e,e.x+dx,e.y) ||
          !enemyKnockbackTileOpen(e,e.x,e.y+dy)))) return false
    forceEnemyPosition(e,e.x+dx,e.y+dy)
    if (e.alive && presentOnCurrentLevel(e)) beginEnemyMoveAnim(e,fromX,fromY)
    return true
  }

  function consumeTrailAt(e) {
    const state = player.cunning, device = state.trail
    if (!device || device.until <= turnCount || !onCurrentLevel(device) ||
        device.x !== e.x || device.y !== e.y || !ground(e.x,e.y)) return false
    const {damage} = device
    state.trail = null
    // The damage resolves immediately, but its feedback lands when the
    // moving pursuer arrives at the barb (including queued fireball motion).
    const animate = !replayAnimationsDisabled && !replaySimulationMode
    const delay = animate ? Math.max(0,actorMoveStart()-performance.now()) + MOVE_ANIM_MS : 0
    if (harm(e,trail,damage,delay) > 0) {
      if (animate) spawnFxAnim(e.x,e.y,'✶','#efb477',-1,delay)
      artifactAbilityMessage(trail,'Backtrail punishes your pursuer!','Your pursuer is cut by a hidden barb!','good',delay)
    }
    return true
  }

  // A charge crosses every tile in one simulation step. It still visits each
  // intervening tile in order for Backtrail, without triggering springplates
  // or the razor at every tile along the route.
  function rushEntered(e,x,y) {
    if (!player.cunning.trail || !hostile(e) ||
        ArtifactSpirits.blocksEnemyActions() || ArtifactSpirits.etherealBlocksWeapon(e,null,false) ||
        enemyHasAbility(e,'fly')) return false
    e.x = x; e.y = y
    return consumeTrailAt(e)
  }

  function crossfire(shooter,shot,impactDelay) {
    const id = 'crossfire'
    if (!playerHasArtifactAbility(id)) return
    const dx=player.x-shooter.x, dy=player.y-shooter.y
    const reach=artifactRule(id,'range'), incomingDistance=distance(shooter,player)
    if (!incomingDistance) return
    const factor=Math.ceil(reach / incomingDistance)
    const path=projectilePathBetween(shooter.x,shooter.y,player.x+dx*factor,player.y+dy*factor)
    const continuation=path.slice(incomingDistance+1,incomingDistance+reach+1)
    const ray=[cell(player.x,player.y)]
    for (const p of continuation) {
      if (!laneStep(ray.at(-1),p) || (currentZ===0 && npcs.some(n=>n.x===p.x && n.y===p.y))) break
      ray.push(p)
      const enemy=enemies.find(e=>e.alive && presentOnCurrentLevel(e) && e.x===p.x && e.y===p.y &&
        !ArtifactGeomancy.buried(e))
      if (!enemy) continue
      if (hostile(enemy) && visible(p.x,p.y) && enemyCanBeSeen(enemy)) {
        const duration=Math.round(RANGED_CONFIG.projectileAnimationMs * (ray.length-1) / reach)
        spawnProjectileAnim(ray,shot.projectile,duration,impactDelay)
        const delay = replayAnimationsDisabled || replaySimulationMode ? 0 : impactDelay+duration
        if (harm(enemy,id,shot.atk,delay) > 0) {
          if (shot.projectile === 'arrow') playLootSound('arrowHit', delay)
          artifactAbilityMessage(id,'Crossfire sends the shot into another foe!','The missed shot strikes another foe!','good',delay)
        }
      }
      break
    }
  }

  function directHit(e,lost) {
    const id = 'break_tempo'
    if (lost <= 0 || e.hp <= 0 || e.pendingAbility?.type === 'burrow' || player.hp<=0 ||
        deathTransition || ArtifactSpirits.linkDeathPending() || !playerHasArtifactAbility(id)) return
    const preparing = !!e.pendingAbility
    if (!preparing && (ArtifactProfanum.cannotAct(e) || e.artifactPetrified)) return
    if (!ArtifactWayfaring.startCooldown(id)) return
    if (preparing) {
      cancelPreparedEnemyAbility(e)
      artifactAbilityMessage(id,'Break Tempo interrupts the prepared attack!','Your blow interrupts the prepared attack!')
    } else {
      e.profanumProneActions = 1
      artifactAbilityMessage(id,`Break Tempo knocks the ${e.name} off balance!`,`The ${e.name} loses its balance!`)
    }
  }

  function draw() {
    const {razor:blade,plate:pad,trail:barb}=player.cunning
    if (blade && blade.until > turnCount && onCurrentLevel(blade)) {
      ctx.save()
      ctx.fillStyle = 'rgba(225,213,180,.19)'
      const inset = TILE_PX * 0.44
      for (const p of blade.line) if (visible(p.x,p.y))
        ctx.fillRect((p.x-camX)*TILE_PX+inset,(p.y-camY)*TILE_PX+inset,TILE_PX*.12,TILE_PX*.12)
      ctx.restore()
    }
    for (const [device,key] of [[pad,'cunningSpringplate'],[barb,'cunningBacktrail']]) {
      if (!device || !onCurrentLevel(device) || device.until<=turnCount || !visible(device.x,device.y)) continue
      const x = Math.round((device.x-camX)*TILE_PX)
      const y = Math.round((device.y-camY)*TILE_PX)
      const visual = RENDER_STYLE.specialTiles[key]
      if (!drawImageVisualWithShadow(x,y,visual)) drawCreature(x,y,visual.glyph,visual.color)
    }
    const bladeTile = blade && blade.until > turnCount && onCurrentLevel(blade) ? blade.line[blade.index] : null
    if (!bladeTile || !visible(bladeTile.x,bladeTile.y)) {
      hideBladeSprite()
      return
    }
    const x = Math.round((bladeTile.x-camX)*TILE_PX)
    const y = Math.round((bladeTile.y-camY)*TILE_PX)
    if (!USE_TILE_IMAGES || !bladeSprite.complete || !bladeSprite.naturalWidth) {
      hideBladeSprite()
      drawCreature(x,y,'✦','#e1d5b4')
      return
    }
    bladeAnchor = positionGameOverlaySprite(bladeView,bladeSprite,x+TILE_PX/2,y+TILE_PX/2,TILE_PX*.9,bladeAnchor)
    const frozen = ArtifactSpirits.blocksEnemyActions()
    if (frozen && bladeView.dataset.frozen === undefined) bladeView.dataset.frozen = ''
    if (!frozen && bladeView.dataset.frozen !== undefined) delete bladeView.dataset.frozen
    if (bladeView.hidden) bladeView.hidden = false
  }

  function validate(data) {
    const state=data.player.cunning
    const point=p=>p && Number.isInteger(p.x) && Number.isInteger(p.y) &&
      p.x>=0 && p.y>=0 && p.x<data.mapWidth && p.y<data.mapHeight
    const device=p=>point(p) && Number.isSafeInteger(p.level) &&
      (p.level===0 ? p.levelKind==='surface' : p.level>0 ? p.levelKind==='tower' :
        p.levelKind==='chain' || (p.level===-2 && p.levelKind==='crypt2')) &&
      Number.isSafeInteger(p.until) && p.until>=0 && Number.isSafeInteger(p.damage) && p.damage>0
    if (!state || !['razor','plate','trail'].every(key=>state[key]===null || device(state[key])))
      throw Error('Invalid saved Cunning devices')
    const b=state.razor
    if (b && (!Array.isArray(b.line) || b.line.length<3 || b.line.length>artifactRule(razor,'range')+1 ||
        !b.line.every((p,i)=>point(p) && (!i || distance(p,b.line[i-1])===1)) ||
        b.line[0].x!==b.x || b.line[0].y!==b.y || !Number.isInteger(b.index) ||
        !b.line[b.index] || ![-1,1].includes(b.direction) || !b.line[b.index+b.direction] ||
        !Number.isInteger(b.legs) || b.legs<1 || b.legs>artifactRule(razor,'legs')))
      throw Error('Invalid saved Whirling Razor route')
  }

  return {fresh,reset,activeItem,canActivate,targetCells,activate,tick,playerStepped,enemyEntered,rushEntered,crossfire,directHit,draw,hideBladeSprite,validate}
})()
