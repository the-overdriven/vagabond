'use strict'

function deepSwimmingWater(x, y) {
  return map[y]?.[x] === 'water'
}

// Actual swimming excludes Water Walking, shallow rivers and ice.
function isActuallySwimming(x = player.x, y = player.y) {
  return deepSwimmingWater(x, y) && !ArtifactWayfaring.walkingOnWater(x,y)
}

function canUseItemsWhileSwimming() {
  // The same input gate covers item actions during ordered monster attacks.
  if (ArtifactProfanum.prone(player) || enemyAttackPresentationPending()) return false
  if (!isActuallySwimming() || raceHas('swims')) return true
  log('You cannot use items while swimming.', 'info')
  return false
}

function resetSwimming() {
  ArtifactOmens.resetTideSwim()
  player.swimTurns = 0
  player.drowning = false
  player.swimPosition = null
}

function isDrowning() {
  return player.hp > 0 && !player.godMode && !raceHas('swims') &&
    isActuallySwimming() && player.swimTurns > (player.swimming || 0)
}

function reconcileSwimming() {
  if (!isActuallySwimming() || player.hp <= 0) resetSwimming()
  if (!isDrowning()) player.drowning = false
}

// Called only by successful movement and waiting, never by drawing or the turn clock.
// An ice collapse deals a single larger plunge hit in place of this turn's
// ordinary drowning damage, even to characters who already know Swimming.
function advanceSwimming(moved, from = null, fellThroughIce = false) {
  const here = {x: player.x, y: player.y, z: currentZ}
  const prior = player.swimPosition
  if (prior && (prior.z !== currentZ || (from
    ? prior.x !== from.x || prior.y !== from.y
    : prior.x !== here.x || prior.y !== here.y))) resetSwimming()
  if (!deepSwimmingWater(here.x, here.y)) {
    ArtifactWayfaring.waterLand()
    if (from && deepSwimmingWater(from.x,from.y) && (prior || player.swimTurns>0)) AdaptivePlayerTrolling.onWaterExited(here)
    if (player.swimPosition || player.swimTurns > 0) log('You reach the shore and catch your breath.', 'info')
    resetSwimming()
    return
  }
  if (ArtifactWayfaring.walkingOnWater(here.x,here.y)) {
    resetSwimming()
    return
  }
  if (from && !deepSwimmingWater(from.x, from.y)) {
    AdaptivePlayerTrolling.onWaterEntered(from)
    resetSwimming()
    log(raceHas('swims') ? 'You slip into the water and swim with ease.'
      : 'You enter the deep water and begin swimming.', 'info')
  }
  player.swimPosition = here
  if (moved) {
    AdaptivePlayerTrolling.onWaterMoved()
    ArtifactOmens.onSwimStep()
  }
  if (player.godMode || raceHas('swims')) {
    player.swimTurns = 0
    player.drowning = false
    return
  }
  if (moved && player.swimming > 0) {
    player.swimmingPractice = (player.swimmingPractice || 0) + 1
    while (player.swimmingPractice >= 100) {
      player.swimmingPractice -= 100
      player.swimming++
      log(`Your Swimming improves to ${player.swimming}.`, 'good')
    }
  }
  player.swimTurns = (player.swimTurns || 0) + 1
  const drowning = isDrowning()
  if (!drowning && !fellThroughIce) {
    player.drowning = false
    return
  }
  if (drowning && !player.drowning) log('You are drowning! Get back to shore!', 'bad')
  player.drowning = drowning
  const damage = Math.max(1, Math.round(playerMaxHp() * (fellThroughIce ? 0.08 : 0.05)))
  const actualLoss = artifactLosePlayerHp(damage)
  if (actualLoss > 0 && !fellThroughIce) AdaptivePlayerTrolling.onDrowningDamage()
  absorbPlayerFatalDamage()
  if (fellThroughIce) log(`The plunge into freezing water costs you ${damage} HP.`, 'bad')
  checkPlayerHealthWarning()
  spawnDamageNumber(player.x, player.y, damage, RENDER_STYLE.damage.playerHit)
  if (player.hp <= 0) {
    log(fellThroughIce ? 'The freezing water claims your life.' : 'You have drown.', 'bad')
    die(null, 'drowning')
    return false
  }
}

function drowningShore(safe = false) {
  const queue = [{x: player.x, y: player.y}]
  const visited = new Set([keyXY(player.x, player.y)])
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head]
    for (const [dx, dy] of DIRS8) {
      const x = p.x + dx, y = p.y + dy, key = keyXY(x, y)
      if (visited.has(key)) continue
      visited.add(key)
      if (deepSwimmingWater(x, y)) {
        if (!safe || !occupied.has(key)) queue.push({x, y})
      }
      else if (isWalkable(x, y) && map[y][x] !== 'river' && !ArtifactCraftwork.weaponAt(x,y) &&
        (!safe || (!['lava','frozenriver'].includes(map[y][x]) && !isLakeIce(map[y][x]) &&
          !grasslandTrees.has(keyXY(x,y)) && !DungeonTraps.isTrigger(map[y][x]) && !DungeonHazards.knownDanger(x,y) && !DungeonHazards.gasAt(x,y) &&
          !occupied.has(keyXY(x,y)) && !Mimics.hiddenAt(x,y))) &&
        !enemies.some(e => e.alive && presentOnCurrentLevel(e) && e.x === x && e.y === y) &&
        !(currentZ === 0 && npcs.some(n => n.x === x && n.y === y))) return {x, y}
    }
  }
  return null
}
