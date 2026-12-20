'use strict'

// Targeting and animation are transient; only the committed cast enters replay.
let fireballAim = null
let fireballAnims = []
let aftershockShakeAnims = []

function queueAftershockShake() {
  if (replayAnimationsDisabled || replaySimulationMode) return 0
  const timing=queueEnemyAttackPresentation(650)
  aftershockShakeAnims.push({start:timing.start,mapKey:currentMapViewKey()})
  return timing.delay
}
const FIREBALL_FLIGHT_MS = 280
const FIREBALL_BURST_MS = 780
const FIREBALL_STONE_FADE_MS = 240

function fireballDuration(cross) {
  return FIREBALL_FLIGHT_MS + FIREBALL_BURST_MS + (cross ? FIREBALL_STONE_FADE_MS : 0)
}

function fireballCornerStones(x,y) {
  return [-1,1].flatMap(dy=>[-1,1].map(dx=>({x:x+dx,y:y+dy})))
    .filter(p=>!fireballOpaque(p.x,p.y))
}

function drawFireballCornerStones(a, elapsed) {
  const fade = elapsed - FIREBALL_FLIGHT_MS - FIREBALL_BURST_MS
  const progress = fade > 0 ? 1 - fade/FIREBALL_STONE_FADE_MS :
    Math.min(1, elapsed/FIREBALL_FLIGHT_MS)
  const alpha = Math.max(0, Math.min(1,progress))
  if (!alpha) return
  for (const p of a.cornerStones || []) {
    if (!undergroundTileVisible(p.x,p.y)) continue
    ctx.save()
    ctx.translate((p.x-camX+.5)*TILE_PX,(p.y-camY+.5)*TILE_PX)
    ctx.scale(.35+.65*alpha,.35+.65*alpha)
    const drawn=USE_TILE_IMAGES && drawImageVisual(-TILE_PX/2,-TILE_PX/2,
      RENDER_STYLE.terrainTiles.mountain,alpha)
    if (!drawn) {
      ctx.globalAlpha=alpha;ctx.fillStyle=TILE.mountain.color;ctx.font=`bold ${TILE_PX*.65}px monospace`
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(TILE.mountain.ch || '▲',0,0)
    }
    ctx.restore()
  }
}

function fireballImpactTime() {
  return fireballAnims.reduce((end,a)=>Math.max(end,a.start+FIREBALL_FLIGHT_MS),0)
}

function fireballPresentationEnd() {
  if (replayAnimationsDisabled || replaySimulationMode) return 0
  return fireballAnims.reduce((end, a) => Math.max(end, a.start + fireballDuration(a.cross)), 0)
}

function fireballOpaque(x, y) {
  const tile = map[y]?.[x]
  return !tile || tile === 'towervoid' || TILE[tile]?.blocksSight === true ||
    ['cavewall','dwarvenwall','mountain','snowmountain','crypt2niche','boulder','blackpillar'].includes(tile)
}

function fireballClearLine(fromX, fromY, toX, toY) {
  const path = projectilePathBetween(fromX, fromY, toX, toY)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i]
    if (fireballOpaque(b.x, b.y)) return false
    // No diagonal leak between two touching opaque corners.
    if (a.x !== b.x && a.y !== b.y && fireballOpaque(a.x, b.y) && fireballOpaque(b.x, a.y)) return false
  }
  return !fireballOpaque(fromX, fromY)
}

function validFireballTarget(x, y, range = itemDefinition('scrollOfFireball').effect.range) {
  return Number.isInteger(x) && Number.isInteger(y) &&
    Math.max(Math.abs(x - player.x), Math.abs(y - player.y)) <= range &&
    undergroundTileVisible(x, y) && fireballClearLine(player.x, player.y, x, y)
}

function fireballBlastTiles(x, y, cross = playerHasArtifactAbility('burst_bending')) {
  if (cross) {
    const tiles = [{x,y}]
    const reach = artifactRule('burst_bending','fireballArmLength')
    for (const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
      for (let step=1;step<=reach;step++) {
        const tx=x+dx*step,ty=y+dy*step
        if (!fireballClearLine(x,y,tx,ty)) break
        tiles.push({x:tx,y:ty})
      }
    }
    return tiles
  }
  const tiles = []
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    if ((dx === -2 || dx === 2) && (dy === -2 || dy === 2)) continue
    if (fireballClearLine(x, y, x + dx, y + dy)) tiles.push({x:x + dx, y:y + dy})
  }
  return tiles
}

// The flame sprites extend beyond the damage ring. Give them room to curl
// naturally while still masking opaque terrain and blocked sight lines.
function fireballVisualTiles(x, y, cross = playerHasArtifactAbility('burst_bending')) {
  // The cross uses its damage footprint as the exact visual clip too.
  if (cross) return fireballBlastTiles(x,y,cross)
  const tiles = []
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    if (fireballClearLine(x, y, x + dx, y + dy)) tiles.push({x:x + dx, y:y + dy})
  }
  return tiles
}

function fireballControls() {
  let bar = document.getElementById('fireballControls')
  if (bar) return bar
  bar = document.createElement('div')
  bar.id = 'fireballControls'
  bar.style.cssText = 'position:fixed;z-index:15000;left:50%;transform:translateX(-50%);bottom:calc(12px + env(safe-area-inset-bottom));max-width:calc(100vw - 24px);width:430px;box-sizing:border-box;padding:10px;background:#211812f2;border:1px solid #f89445;border-radius:8px;color:#ffe5c1;display:none;text-align:center;box-shadow:0 4px 20px #0009'
  bar.innerHTML = '<div id="fireballHint" style="margin-bottom:8px" role="status"></div><button id="fireballCast" style="min-height:44px;margin-right:12px">Cast</button><button id="fireballCancel" style="min-height:44px">Cancel</button>'
  document.body.appendChild(bar)
  document.getElementById('fireballCast').onclick = () => void castAimedFireball()
  document.getElementById('fireballCancel').onclick = cancelFireballTargeting
  return bar
}

function beginFireballTargeting(idx,sacrifice=null) {
  const item = player.inventory[idx]
  if (item?.kind !== 'scrollOfFireball' || !canUseItemsWhileSwimming() || deathTransition ||
      enemyAttackPresentationPending() || onlineRecordsBlockActions()) return false
  if (sacrifice && !ArtifactSpirits.canPaySacrifice(sacrifice,item,{aiming:true})) return false
  if (playerInsideSanctuary()) {
    log('You cannot cast fireball from sacred ground. Step beyond its protection.', 'info')
    return false
  }
  return beginWorldTargeting({item,sacrifice})
}

function beginProfanumTargeting(item,id) {
  if (onlineRecordsBlockActions() || enemyAttackPresentationPending()) return false
  return beginWorldTargeting({item,profanum:id,anchor:null})
}

function beginWorldTargeting(aim) {
  resetCameraBrowse()
  toggleInv(false)
  clearAutoPath(); clearHoveredAutoPath(); bowAimTarget = null
  fireballAim = {...aim,x:player.x,y:player.y,confirmed:false}
  fireballControls().style.display = window.matchMedia('(pointer: coarse)').matches ? 'block' : 'none'
  setFireballTarget(player.x,player.y)
  return true
}

function setFireballTarget(x, y) {
  if (!fireballAim) return
  fireballAim.x = x; fireballAim.y = y; fireballAim.confirmed = false
  const cast = document.getElementById('fireballCast')
  const hint = document.getElementById('fireballHint')
  const hiddenWand = Wands.isKind(fireballAim.item?.kind) && !fireballAim.item.identified
  if (fireballAim.wandSpell) {
    const valid = WandSpells.validTarget(fireballAim.wandSpell, x, y)
    cast.disabled = !valid
    cast.textContent = 'Use'
    hint.textContent = WandSpells.targetHint(fireballAim.wandSpell, valid, hiddenWand)
    render()
    return
  }
  if (fireballAim.cunning) {
    cast.disabled = !ArtifactCunning.targetCells(fireballAim.cunning,x,y).length
    cast.textContent = 'Use'
    hint.textContent = hiddenWand ? 'Choose a target.'
      : fireballAim.cunning === 'whirling_razor' ? 'Choose the end of the lane.' : 'Choose a free tile.'
    render()
    return
  }
  if (fireballAim.profanum) {
    const {profanum,anchor} = fireballAim
    cast.disabled = !ArtifactProfanum.targetCells(profanum,x,y,anchor).length
    cast.textContent = profanum==='tripwire' && !anchor ? 'Choose support' : 'Use'
    hint.textContent = hiddenWand ? 'Choose a target area.'
      : profanum==='false_alarm' ? 'Choose a visible 2×2 area.'
        : profanum==='grease' ? 'Choose where to spread the grease.'
          : anchor ? 'Choose the second support.' : 'Choose the first support.'
    render()
    return
  }
  cast.textContent = 'Cast'
  const valid = validFireballTarget(x, y)
  const selfHit = valid && fireballBlastTiles(x, y).some(p => p.x === player.x && p.y === player.y)
  document.getElementById('fireballCast').disabled = !valid
  document.getElementById('fireballHint').textContent = !valid ? 'Choose a visible, unobstructed tile within 6 tiles.'
    : selfHit ? 'Fireball · 10–50 damage · You are in the blast!'
      : 'Fireball · 10–50 damage · Select a tile, then Cast.'
  render()
}

function cancelFireballTargeting() {
  fireballAim = null
  const bar = document.getElementById('fireballControls')
  if (bar) bar.style.display = 'none'
  render()
}

async function castAimedFireball() {
  if (!fireballAim) return false
  const {item, sacrifice, x, y, profanum, anchor, cunning, wandSpell} = fireballAim
  if (wandSpell) return WandSpells.cast(player.inventory.indexOf(item), wandSpell, {x,y})
  if (cunning) return ArtifactCunning.activate(player.inventory.indexOf(item),{x,y})
  if (profanum) {
    if (!ArtifactProfanum.targetCells(profanum,x,y,anchor).length) return false
    if (profanum==='tripwire' && !anchor) {
      fireballAim.anchor = {x,y}
      setFireballTarget(x,y)
      return true
    }
    return ArtifactProfanum.activate(player.inventory.indexOf(item),{x,y,anchor})
  }
  return castFireball(player.inventory.indexOf(item), x, y,sacrifice)
}

async function castFireball(idx, x, y,sacrifice=null) {
  const item = player.inventory[idx]
  if (item?.kind !== 'scrollOfFireball' || mapOpen || invOpen || tradeOpen || npcMenuOpen || raceOpen ||
      onlineRecordsBlockActions() || !canUseItemsWhileSwimming() || player.hp <= 0 ||
      deathTransition || playerInsideSanctuary() || !validFireballTarget(x, y) ||
      (!replayAnimationsDisabled && (cameraAnimating || attackAnim || enemyAttackPresentationPending()))) return false
  if (sacrifice && !ArtifactSpirits.canPaySacrifice(sacrifice,item,{x,y})) return false
  ensureReplayItemIds()
  const scope = recordReplayAction({type:'castFireball', idx, replayId:item.replayId, x, y,...(sacrifice?{sacrificeReplayId:sacrifice.replayId}:{})})
  try {
    cancelFireballTargeting()
    clearAutoPath(); consecutiveWaitTurns = 0
    if (player.berserkTurns > 0 && frenzyTargets().length && chance(0.25)) {
      await performBerserkFrenzy()
      return true
    }
    if (sacrifice) ArtifactSpirits.paySacrifice(item.kind)
    else {
      item.count = (item.count || 1) - 1
      if (item.count <= 0) player.inventory.splice(idx, 1)
    }
    AdaptivePlayerTrolling.onScrollUsed('scrollOfFireball')
    ArtifactWayfaring.fighting()
    AdaptivePlayerTrolling.onCombatAttack(turnCount)
    const result=resolveScrollEffect({kind:'scrollOfFireball'},{source:'read',x,y,paymentMode:sacrifice?'hp':'scroll'})
    if(!result.executed)throw Error('Validated Fireball failed to resolve')
    if (sacrifice && !result.fatal) ArtifactOmens.curseHarm()
    if (result.fatal) {player.hp=0;die(null,'fireball')}
    else consumeItemTurn(null,!!sacrifice)
    updateHud();render();runAnimationLoop()
    return true
  } finally {finishRecordedReplayAction(scope)}
}

// Inventory and replay belong to the caller. Aimed or prepared Fireball uses
// one deterministic damage resolver and the same tile footprint for all
// gameplay callbacks and rendering. The source decides whether direct-hit
// abilities and player scroll-use telemetry are eligible.
function resolveFireballEffect({x,y,source='read',origin={x:player.x,y:player.y},
  providedTiles=null,cross=playerHasArtifactAbility('burst_bending'),
  aftershock=playerHasArtifactAbility('aftershock'),includePlayer=true}={}) {
    const read=source==='read'
    const scrollInvisibleCast=read && !player.godMode && player.invisibleTurns > 0
    const tiles = providedTiles || fireballBlastTiles(x,y,cross)
    const cells = new Set(tiles.map(p => keyXY(p.x, p.y)))
    Mimics.revealBySpell((mx,my) => cells.has(keyXY(mx,my)))
    const victims = enemies.filter(e => e.alive && e.hp > 0 && presentOnCurrentLevel(e) &&
      !ArtifactGeomancy.buried(e) && cells.has(keyXY(e.x, e.y)))
    const selfHit = includePlayer && cells.has(keyXY(player.x, player.y))
    const effect = itemDefinition('scrollOfFireball').effect
    ArtifactGeomancy.scheduleAftershock(tiles, effect, aftershock)
    // Snapshot all rolls before callbacks, rewards, deaths or presentation.
    const hits = victims.map(enemy => ({enemy, damage:randInt(effect.minDamage, effect.maxDamage)}))
    const selfDamage = selfHit ? randInt(effect.minDamage, effect.maxDamage) : 0
    const groundingHits = []
    let impactDelay = 0
    if (!replayAnimationsDisabled && !replaySimulationMode) {
      const presentation = queueEnemyAttackPresentation(fireballDuration(cross))
      fireballAnims.push({fromX:origin.x, fromY:origin.y, x, y, tiles,
        visualTiles:providedTiles || fireballVisualTiles(x,y,cross),
        // Keep the cast/inscription shape, even if the trinket changes later.
        cross:!!cross, cornerStones:cross ? fireballCornerStones(x,y) : [], start:presentation.start, mapKey:currentMapViewKey()})
      impactDelay = presentation.delay + FIREBALL_FLIGHT_MS
    }
    playLootSound('fireball', impactDelay)
    log(read?'You cast a fireball!':'Runic fire erupts!', 'info')
    for (const {enemy:e, damage} of hits) {
      if (!e.alive || e.hp<=0) continue
      ArtifactWayfaring.playerAggression(e)
      AdaptivePlayerTrolling.onHungryMonsterAttacked(e)
      // Spell immunity and one-use death protection still work; armor does not.
      if (enemyImmunityActive(e)) {
        spawnDamageNumber(e.x, e.y, 'Immune!', '#c7a5f6', impactDelay)
        continue
      }
      const wasEnraged = enemyIsEnraged(e)
      const damaged = Math.min(Math.max(0,e.hp),damage)
      damageEnemyHp(e,damage,{playerCredit:true})
      if (read && damaged > 0) groundingHits.push({enemy:e,damage:damaged})
      if (scrollInvisibleCast) AdaptivePlayerTrolling.onPlayerInvisibleHit(e, turnCount)
      revealEnemyInvisibility(e); breakEnemyFear(e); wakeSleepingEnemy(e)
      absorbEnemyFatalHit(e); AdaptivePlayerTrolling.onPlayerWoundedEnemy(e,damage); triggerEnemyShellRetreat(e)
      alarmEnemy(e); alarmEnemiesNearHit(e)
      spawnDamageNumber(e.x, e.y, damage, RENDER_STYLE.damage.enemyHit, impactDelay)
      log(`Fireball burns the ${e.name} for ${damage} damage.`, 'good')
      logEnemyEnrageTransition(e, wasEnraged)
    }
    // Grounding selects the nearest actually harmed creature, without
    // reordering the spell's pre-rolled damage or ordinary hit callbacks.
    groundingHits.sort((a,b) =>
      Math.max(Math.abs(a.enemy.x-x),Math.abs(a.enemy.y-y)) -
        Math.max(Math.abs(b.enemy.x-x),Math.abs(b.enemy.y-y)) ||
      a.enemy.y-b.enemy.y || a.enemy.x-b.enemy.x)
    if (read && groundingHits.length) ArtifactGeomancy.groundingHit(groundingHits[0].enemy,
      groundingHits[0].damage)
    // Resolve self damage before XP healing. A lethal simultaneous blast cannot
    // be survived merely by leveling up from one of its kills.
    let actualSelfHpLoss = 0
    if (selfHit) {
      actualSelfHpLoss = artifactLosePlayerHp(selfDamage,{playerCredit:true})
      spawnDamageNumber(player.x, player.y, selfDamage, RENDER_STYLE.damage.playerHit || '#ff6655', impactDelay)
      log(`Your fireball burns you for ${selfDamage} damage!`, 'bad')
      absorbPlayerFatalDamage()
    }
    // Count only a committed cast which actually damages its own caster.
    if (read && selfHit && actualSelfHpLoss > 0) AdaptivePlayerTrolling.onSelfFireballHit()
    const fatal = player.hp <= 0
    for (const {enemy} of hits) if (enemy.hp <= 0) killEnemy(enemy, true, 'fireball', impactDelay)
    return {fatal}
}

// Cached, softly feathered flame particles. No external sprites or gameplay RNG.
let fireballFlameTexture = null
function fireballTexture() {
  if (fireballFlameTexture) return fireballFlameTexture
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 64
  const g = sheet.getContext('2d'), pixels=g.createImageData(64,64)
  const noise=(x,y)=>{
    const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy
    const sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy)
    const a=fireballVisualNoise(ix+iy*73),b=fireballVisualNoise(ix+1+iy*73)
    const c=fireballVisualNoise(ix+(iy+1)*73),d=fireballVisualNoise(ix+1+(iy+1)*73)
    return (a+(b-a)*sx)*(1-sy)+(c+(d-c)*sx)*sy
  }
  for(let y=0;y<64;y++)for(let x=0;x<64;x++) {
    const nx=(x-32)/29,ny=(y-34)/28
    const cloud=noise(x/12,y/12)*0.55+noise(x/5,y/5)*0.30+noise(x/2,y/2)*0.15
    const density=1-Math.hypot(nx,ny)+0.65*(cloud-0.5)
    const alpha=Math.max(0,Math.min(1,density*4))
    const heat=Math.max(0,Math.min(1,density*0.6+cloud*0.65))
    const i=(y*64+x)*4
    pixels.data[i]=Math.min(255,175+heat*150)
    pixels.data[i+1]=Math.max(0,Math.min(255,(heat-0.18)*360))
    pixels.data[i+2]=Math.max(0,Math.min(225,(heat-0.5)*650))
    pixels.data[i+3]=Math.round(alpha*255)
  }
  g.putImageData(pixels,0,0)
  fireballFlameTexture=sheet
  return sheet
}

function fireballVisualNoise(n) {
  const value=Math.sin(n*127.1+311.7)*43758.5453
  return value-Math.floor(value)
}

function fireballPuff(x,y,size,stretch,angle,opacity) {
  if (size<=0 || opacity<=0) return
  ctx.save();ctx.translate(x,y);ctx.rotate(angle)
  ctx.globalAlpha=Math.min(1,opacity)
  ctx.drawImage(fireballTexture(),-size/2,-size*stretch/2,size,size*stretch)
  ctx.restore()
}

function fireballGlow(x,y,radius,alpha) {
  if (radius<=0 || alpha<=0) return
  const glow=ctx.createRadialGradient(x,y,0,x,y,radius)
  glow.addColorStop(0,`rgba(255,214,99,${alpha})`)
  glow.addColorStop(0.45,`rgba(255,105,12,${alpha*0.55})`)
  glow.addColorStop(1,'rgba(220,45,0,0)')
  ctx.fillStyle=glow;ctx.fillRect(x-radius,y-radius,radius*2,radius*2)
}

// Paint continuous bands along each arm in small pixel-art steps. Their noise
// travels outward in blast coordinates, so tile boundaries have no seams.
function drawFireballCrossBurst(a, age) {
  const t=Math.max(0,Math.min(1,age/FIREBALL_BURST_MS))
  if (t===1) return
  const size=TILE_PX, step=size/24
  const cx=(a.x-camX+0.5)*size, cy=(a.y-camY+0.5)*size
  const directions=[[1,0],[-1,0],[0,1],[0,-1]]
  const lengths=[0,0,0,0]
  ctx.save()
  ctx.beginPath()
  for (const p of a.visualTiles) {
    const dx=p.x-a.x,dy=p.y-a.y
    if (dx && dy) continue
    if (dx || dy) {
      const arm=dx>0?0:dx<0?1:dy>0?2:3
      lengths[arm]=Math.max(lengths[arm],Math.abs(dx)+Math.abs(dy))
    }
    if (undergroundTileVisible(p.x,p.y))
      ctx.rect((p.x-camX)*size,(p.y-camY)*size,size,size)
  }
  ctx.clip()
  ctx.globalAlpha*=Math.min(1,(1-t)/0.28)
  const front=(Math.max(...lengths)+0.48)*Math.min(1,t/0.48)
  const colors=['#d43c0d','#ff8517','#ffcf42','#fff4a3']
  for (const [arm,[dx,dy]] of directions.entries()) {
    if (!lengths[arm]) continue
    const end=Math.min(front,lengths[arm]+0.48)*24
    for (let i=0;i<Math.floor(end);i++) {
      const wave=i*0.61-t*32+arm*3.7
      const taper=Math.sqrt(Math.min(1,(end-i)/8))
      const bend=Math.round(1.2*Math.sin(wave*0.45))
      const width=(5.7+1.1*Math.sin(wave*0.31))*(1-0.35*t)*taper
      const x=cx+(dx<0?-i-1:i)*step, y=cy+(dy<0?-i-1:i)*step
      for (let layer=0;layer<colors.length;layer++) {
        const radius=width*(1-layer*0.23)
        const lo=Math.round(bend-radius*(1+0.24*Math.sin(wave+layer*0.3)))
        const hi=Math.round(bend+radius*(1+0.31*Math.sin(wave*1.3+2)))
        ctx.fillStyle=colors[layer]
        if (dx) ctx.fillRect(x,cy+lo*step,step,(hi-lo)*step)
        else ctx.fillRect(cx+lo*step,y,(hi-lo)*step,step)
      }
    }
  }
  // A compact incandescent knot also reads when all four arms are blocked.
  fireballPuff(cx,cy,size*(0.76+0.10*Math.sin(t*21)),1.1,t*2,
    Math.min(1,(1-t)/0.28))
  ctx.restore()
}

function drawFireballBurst(a, age) {
  if (a.cross) {drawFireballCrossBurst(a,age);return}
  const t=Math.min(1,age/FIREBALL_BURST_MS)
  const cx=(a.x-camX+0.5)*TILE_PX,cy=(a.y-camY+0.5)*TILE_PX
  // Damage remains strictly inside a.tiles; visual flames may curl past it.
  // Only opaque barriers and unexplored sight lines trim the presentation.
  ctx.save();ctx.beginPath()
  for (const p of a.visualTiles) if (undergroundTileVisible(p.x,p.y))
    ctx.rect((p.x-camX)*TILE_PX,(p.y-camY)*TILE_PX,TILE_PX,TILE_PX)
  ctx.clip()
  const expansion=Math.min(1,t/0.65)
  const radius=TILE_PX*(0.12+1.98*(1-Math.pow(1-expansion,1.45)))
  const fade=Math.min(1,(1-t)/0.32)
  fireballGlow(cx,cy,radius+TILE_PX*0.65,0.24*fade)
  // Hot impact core collapses as the fire front moves outward, leaving a
  // readable hollow ring rather than a uniformly filled orange disk.
  const coreFade=Math.max(0,1-t/0.40)
  fireballPuff(cx,cy,TILE_PX*(0.7+2*t),1.12,t*2,coreFade)
  if (t<0.18) {
    ctx.save();ctx.globalCompositeOperation='lighter'
    fireballGlow(cx,cy,TILE_PX*(0.55+t*3),0.95*(1-t/0.18))
    ctx.restore()
  }
  // Overlapping turbulent tongues create one continuous, ragged fire front.
  // Each tongue curls outward then rises; the fixed noise only affects pixels.
  for(let i=0;i<120;i++) {
    const seed=fireballVisualNoise(i+1),seed2=fireballVisualNoise(i+101)
    const angle=i*Math.PI*2/120
    const curl=Math.sin(t*18+seed*9)
    const r=radius+TILE_PX*(0.06*Math.sin(angle*9+t*10)+0.07*curl)
    const x=cx+Math.cos(angle)*r,y=cy+Math.sin(angle)*r
    const size=TILE_PX*(0.48+seed*0.27)*(0.75+0.25*Math.sin(t*16+seed2*6))
    fireballPuff(x,y,size,1.1+seed2*0.65,angle+Math.PI/2+curl*0.3,fade*0.95)
    // A smaller, bright root and a thin lifted tip break the beaded outline.
    fireballPuff(x-Math.cos(angle)*size*0.12,y-Math.sin(angle)*size*0.12,
      size*0.36,1.25,angle+Math.PI/2,fade*0.88)
    const lift=TILE_PX*(0.12+0.23*seed2)*(0.5+0.5*Math.sin(t*14+seed*7))
    fireballPuff(x+curl*size*0.16,y-lift,size*0.38,2.2,0.25*curl,fade*0.72)
  }
  // Sparse outward embers fade after the front, with no random draws per frame.
  for(let i=0;i<26;i++) {
    const seed=fireballVisualNoise(i+301),angle=i*2.39996
    const r=radius*(0.8+seed*0.3),x=cx+Math.cos(angle)*r,y=cy+Math.sin(angle)*r-t*TILE_PX*0.3
    ctx.fillStyle=`rgba(255,221,123,${fade*(0.35+seed*0.5)})`
    ctx.fillRect(x,y,Math.max(1,TILE_PX*0.025),Math.max(1,TILE_PX*0.045))
  }
  ctx.restore()
}

function drawFireballPresentation(now) {
  const ready=aftershockShakeAnims.filter(a=>a.start<=now && a.mapKey===currentMapViewKey())
  aftershockShakeAnims=aftershockShakeAnims.filter(a=>a.start>now && a.mapKey===currentMapViewKey())
  if (ready.length) shakeRuptureScreen()
  ctx.save()
  if (fireballAim?.profanum || fireballAim?.cunning) {
    const {profanum,cunning,x,y,anchor} = fireballAim
    const cells = cunning ? ArtifactCunning.targetCells(cunning,x,y) : ArtifactProfanum.targetCells(profanum,x,y,anchor)
    ctx.fillStyle = 'rgba(255,184,94,.26)'
    for (const p of cells) if (undergroundTileVisible(p.x,p.y))
      ctx.fillRect((p.x-camX)*TILE_PX,(p.y-camY)*TILE_PX,TILE_PX,TILE_PX)
    ctx.strokeStyle = cells.length ? '#ffe9b2' : '#ff5555'
    ctx.lineWidth = 2
    ctx.strokeRect((x-camX)*TILE_PX+2,(y-camY)*TILE_PX+2,TILE_PX-4,TILE_PX-4)
    if (anchor) {
      ctx.strokeStyle = '#ffd48a'
      ctx.strokeRect((anchor.x-camX)*TILE_PX+2,(anchor.y-camY)*TILE_PX+2,TILE_PX-4,TILE_PX-4)
    }
  } else if (fireballAim && !fireballAim.wandSpell) {
    for(let y=player.y-6;y<=player.y+6;y++) for(let x=player.x-6;x<=player.x+6;x++) {
      if(!validFireballTarget(x,y))continue
      ctx.fillStyle='rgba(255,160,60,0.07)'
      ctx.fillRect((x-camX)*TILE_PX,(y-camY)*TILE_PX,TILE_PX,TILE_PX)
    }
    const {x,y}=fireballAim,valid=validFireballTarget(x,y)
    if(valid) {
      const tiles=fireballBlastTiles(x,y),cells=new Set(tiles.map(p=>keyXY(p.x,p.y)))
      for(const p of tiles) {
        if(!undergroundTileVisible(p.x,p.y))continue
        const px=(p.x-camX)*TILE_PX,py=(p.y-camY)*TILE_PX
        ctx.fillStyle=p.x===player.x&&p.y===player.y?'rgba(255,45,30,0.40)':'rgba(255,129,30,0.22)'
        ctx.fillRect(px,py,TILE_PX,TILE_PX)
        ctx.strokeStyle='rgba(255,191,93,0.9)';ctx.lineWidth=1.5
        ctx.beginPath()
        for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
          if(cells.has(keyXY(p.x+dx,p.y+dy)))continue
          const sx=px+(dx===1?TILE_PX:0),sy=py+(dy===1?TILE_PX:0)
          ctx.moveTo(sx,sy);ctx.lineTo(sx+(dx===0?TILE_PX:0),sy+(dy===0?TILE_PX:0))
        }
        ctx.stroke()
      }
    }
    const cx=(x-camX+0.5)*TILE_PX,cy=(y-camY+0.5)*TILE_PX
    ctx.strokeStyle=valid?'#ffe9b2':'#ff5555';ctx.lineWidth=2
    ctx.beginPath();ctx.arc(cx,cy,TILE_PX*0.19,0,Math.PI*2)
    ctx.moveTo(cx-TILE_PX*0.3,cy);ctx.lineTo(cx+TILE_PX*0.3,cy)
    ctx.moveTo(cx,cy-TILE_PX*0.3);ctx.lineTo(cx,cy+TILE_PX*0.3);ctx.stroke()
  }
  for(let i=fireballAnims.length-1;i>=0;i--) {
    const a=fireballAnims[i],elapsed=now-a.start
    if(elapsed>=fireballDuration(a.cross)||a.mapKey!==currentMapViewKey()) {
      fireballAnims.splice(i,1);continue
    }
    if(elapsed<0)continue
    if(elapsed<FIREBALL_FLIGHT_MS) {
      const t=elapsed/FIREBALL_FLIGHT_MS,angle=Math.atan2(a.y-a.fromY,a.x-a.fromX)
      for(let tail=14;tail>=0;tail--) {
        const q=Math.max(0,t-tail*0.016)
        const x=(a.fromX+(a.x-a.fromX)*q-camX+0.5)*TILE_PX
        const y=(a.fromY+(a.y-a.fromY)*q-camY+0.5)*TILE_PX
        fireballPuff(x,y,TILE_PX*(0.42-tail*0.022),1.25,angle-Math.PI/2,0.95-tail*0.055)
      }
    } else if (elapsed<FIREBALL_FLIGHT_MS+FIREBALL_BURST_MS)
      drawFireballBurst(a,elapsed-FIREBALL_FLIGHT_MS)
    if (a.cross) drawFireballCornerStones(a,elapsed)
  }
  ctx.restore()
}
