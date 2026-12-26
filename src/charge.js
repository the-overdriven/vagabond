'use strict'

// A rush consumes no RNG unless the entire straight route is usable. Charge
// works on open natural/constructed floors; Giant Spider Pull additionally works
// across sand so the ability remains relevant outside grassland.
const CHARGE_LINE_TILES = new Set(['grass', 'cavefloor', 'cavefloor2', 'marble'])
const PULL_LINE_TILES = new Set([...CHARGE_LINE_TILES, 'sand'])

function enemyChargeLine(e, charge = enemyHasAbility(e, 'charge')) {
  const cornerOpen = (x, y) => isWalkable(x, y) && !grasslandTrees.has(keyXY(x, y))
  const clear = (x, y) => (charge ? CHARGE_LINE_TILES : PULL_LINE_TILES).has(map[y]?.[x]) &&
    !enemySanctuaryTileForbidden(e, x, y) && cornerOpen(x, y) && !ArtifactCraftwork.weaponAt(x,y) &&
    !enemies.some(other => other !== e && other.alive && presentOnCurrentLevel(other) && other.x === x && other.y === y) &&
    !(currentZ === 0 && npcs.some(n => n.x === x && n.y === y))
  return straightRushLine(e,player,charge ? 3 : 2,effectiveAggroRange(e),clear,cornerOpen)
}

function straightRushLine(from,to,min,max,clear,cornerOpen) {
  const dx=to.x-from.x,dy=to.y-from.y
  const distance=Math.max(Math.abs(dx),Math.abs(dy))
  if (distance<min || distance>max || (dx && dy && Math.abs(dx)!==Math.abs(dy))) return null
  const sx=Math.sign(dx),sy=Math.sign(dy)
  for (let i = 0; i <= distance; i++) {
    const x = from.x + sx * i, y = from.y + sy * i
    if (!clear(x, y)) return null
    if (i > 0 && sx && sy && (!cornerOpen(x - sx, y) || !cornerOpen(x, y - sy))) return null
  }
  return {sx, sy, distance}
}

function forcePlayerPosition(x, y, presentation, fromPosition = null) {
  if (ArtifactCraftwork.weaponAt(x,y)) return
  const from = fromPosition || {x: player.x, y: player.y}
  clearAutoPath()
  if (x !== player.x || y !== player.y) clearSpiderWeb()
  player.x = x; player.y = y
  if (from.x !== x || from.y !== y) markPlayerPositionChanged()
  ArtifactProfanum.playerEntered(from.x,from.y)
  DungeonTraps.onEntry(player, from.x, from.y)
  DungeonHazards.onActorEntered(player, from.x, from.y)
  if (player.hp <= 0 || deathTransition) return
  // Forced movement spends water endurance, but never earns swimming practice.
  ArtifactWayfaring.lavaEntry(from)
  if (player.hp <= 0 || deathTransition) return
  // Forced entry onto a cracking magical bridge collapses it before swimming.
  if (!Frostwalker.forcedEntry(player)) advanceSwimming(false, from)
  Frostwalker.reconcileCrossing()
  if (player.hp <= 0 || deathTransition) return
  currentUndergroundFov()
  animateCameraToPlayer(from, presentation)
  updateHud()
  updateTooltip()
}

function playerForcedTerrainOpen(x,y) {
  return !ArtifactCraftwork.weaponAt(x,y) &&
    !Mining.blocksPathAt(x,y) &&
    (isWalkable(x,y) || deepSwimmingWater(x,y) || (map[y]?.[x]==='lava' && ArtifactWayfaring.lavaWalk()))
}

function enemyKnockback(e, line, charge = false) {
  if (playerHasArtifactAbility('immovable')) return
  const x = player.x + line.sx, y = player.y + line.sy
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H ||
      !playerForcedTerrainOpen(x,y) ||
      grasslandTrees.has(keyXY(x, y)) ||
      enemies.some(other => other.alive && presentOnCurrentLevel(other) && other.x === x && other.y === y) ||
      (currentZ === 0 && npcs.some(n => n.x === x && n.y === y))) return
  if (line.sx && line.sy &&
      (!playerForcedTerrainOpen(player.x + line.sx, player.y) ||
       !playerForcedTerrainOpen(player.x, player.y + line.sy))) return
  log(`The ${e.name}'s ${charge ? 'charge' : 'critical strike'} knocks you back!`, 'bad')
  const impactAt = charge && e.chargeAnim
    ? e.chargeAnim.start + e.chargeAnim.duration : null
  forcePlayerPosition(x, y, impactAt === null ? undefined : {
    kind: 'charge-knockback', delay: Math.max(0, impactAt - performance.now()),
    duration: MOVE_ANIM_MS
  })
}

function tryEnemyRush(e) {
  if (ArtifactProfanum.cannotAct(e)) return false
  const charge = enemyHasAbility(e, 'charge')
  if ((!charge && !enemyHasAbility(e, 'pull')) || playerHiddenFromEnemy(e) || ArtifactWayfaring.truce(e) ||
      enemyIsPassive(e) || playerInsideSanctuary() || e.summonedTurn === turnCount) return false
  if (!charge && playerHasArtifactAbility('immovable')) return false
  const line = enemyChargeLine(e, charge)
  if (!line || !chance(charge ? 0.60 : 0.70)) return false
  e.aware = true
  e.forestConcealX = null; e.forestConcealY = null
  alarmEnemy(e)
  if (charge) {
    log(`${e.name} is charging at you with incredible speed!`, 'bad')
    const fromX = e.x, fromY = e.y
    occupied.delete(keyXY(e.x, e.y))
    const destinationX = player.x - line.sx, destinationY = player.y - line.sy
    e.x = destinationX; e.y = destinationY
    let stopped = false
    for (let i=1;i<line.distance-1;i++) {
      const x=fromX+i*line.sx,y=fromY+i*line.sy
      e.x=x;e.y=y
      ArtifactCunning.rushEntered(e,x,y)
      if (!e.alive || e.hp<=0) {stopped=true;break}
      if (ArtifactProfanum.rushInterrupted(e,x,y)) {stopped=true;break}
    }
    if (!stopped) {
      e.x=destinationX;e.y=destinationY
      ArtifactCunning.rushEntered(e,destinationX,destinationY)
      if (!e.alive || e.hp<=0) stopped=true
    }
    e.farPath = null
    if (e.alive && e.hp>0) occupied.add(keyXY(e.x, e.y))
    if (!e.alive || e.hp<=0) return true
    finishEnemyMove(e, fromX, fromY)
    if (!e.alive || e.hp<=0) return true
    if (ArtifactProfanum.cannotAct(e)) return true
    // Presentation follows each crossed tile, but the whole charge (including
    // its hit and knockback) is resolved immediately for saves and replay.
    beginEnemyChargeAnim(e, fromX, fromY, line)
    enemyAttackPlayer(e, true, 1, {atkMultiplier: 1 + 0.25 * (line.distance - 1), line})
    // The rush reserves its own visual slot. The queued melee lunge and
    // damage popup already follow it; adding a second delay would desync them.
  } else {
    WanderingTravellers.escortPlayerAttacked()
    const flavorId=ENEMY_TEMPLATE_BY_NAME[e.baseName || e.name]?.pullFlavor || 'web'
    const flavor=PULL_CONFIG.flavors?.[flavorId] || PULL_CONFIG.flavors?.web || {}
    log((flavor.message || '<enemy> drags you closer!').replace(/<enemy>/g, e.name), 'bad')
    const throwMs=flavor.projectile ? SPIDER_WEB_THROW_MS : 0, pullMs=SPIDER_WEB_PULL_MS
    const animated = !replayAnimationsDisabled && !replaySimulationMode
    const presentation = animated ? queueEnemyAttackPresentation(throwMs + pullMs) : {delay:0}
    if (flavorId === 'web') playLootSound('spiderPull', presentation.delay)
    const from = {x:player.x, y:player.y}
    if (animated) {
      if(flavor.projectile) {
        spawnProjectileAnim([{x:e.x,y:e.y}, from], flavor.projectile, throwMs, presentation.delay)
        spawnDamageNumber(from.x, from.y, 'Web!', RENDER_STYLE.damage.miss, throwMs + presentation.delay)
      }
    }
    const ordinaryDistance = line.distance - 1
    const distance = flavorId === 'web' ? ArtifactWayfaring.webPullDistance(e,ordinaryDistance) : ordinaryDistance
    if (distance > 0) forcePlayerPosition(from.x-line.sx*distance,from.y-line.sy*distance,
      animated ? {kind:'pull', delay:throwMs + presentation.delay, duration:pullMs} : undefined)
    if (distance < ordinaryDistance) {
      // Keep the resistance log immediate, but let the Web! impact text finish first.
      const popupDelay = flavor.projectile ? presentation.delay + throwMs + DAMAGE_ANIM_MS : 0
      artifactAbilityMessage('escape_artist', 'Escape Artist resists the pull!', 'You resist the pull!', 'good', popupDelay)
    }
    if (player.hp > 0 && !deathTransition && flavor.overlay === 'web') markSpiderWeb(e, animated, presentation.delay)
    if (player.hp > 0 && !deathTransition && Math.max(Math.abs(player.x-e.x),Math.abs(player.y-e.y)) <= ATTACK_RANGE) {
      enemyAttackPlayer(e, true)
      // The melee lunge is already sequenced after the web's flight and drag.
    }
  }
  return true
}
