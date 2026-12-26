'use strict'

// Mechanisms are generated once and saved with their existing deep-level maps.
// Entry events resolve synchronously; projectile animations only show the result.
const DungeonTraps = (() => {
  const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  const configForLevel = level => dungeonPackageConfig(level?.dungeonPackage)?.traps || null
  const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
  const activeLevel = () => currentLevelKind() === 'chain' && currentZ < 0
    ? deepLevels[chainDepthForZ(currentZ) - 2] : null
  const isTrigger = tile => Object.values(WORLD_GEN_CONFIG.dungeons || {}).some(pkg => {
    const tiles = pkg?.traps?.tileKeys
    return tile === tiles?.spikes || tile === tiles?.pressurePlate
  })

  // A useful trigger lies on a route, not in a dead end or a skippable
  // inside corner. Doors count as routes even while closed/locked. Keep
  // narrow L-bends: their two exits cannot bypass the bend diagonally.
  function usefulTriggerTile(terrain, x, y) {
    const passable = (tx, ty) => {
      const tile = terrain[ty]?.[tx]
      return !!TILE[tile]?.walk || isClosedDungeonDoorTile(tile) || isLockedDungeonDoorTile(tile)
    }
    const exits = directions.filter(([dx, dy]) => passable(x + dx, y + dy))
    if (exits.length < 2) return false
    if (exits.length > 2) return true
    const [a, b] = exits
    if (a[0] + b[0] === 0 && a[1] + b[1] === 0) return true
    return !passable(x + a[0] + b[0], y + a[1] + b[1])
  }

  // Ordinary corridor traps should sit on a meaningful through-route, not
  // on the last squares of a capped spur. This is a directional lookahead:
  // each available exit must reach at least three steps away without
  // reversing across the trigger. It also handles two-wide corridors,
  // whose dead-end caps incorrectly look like 3-way intersections.
  function usefulThroughRoute(terrain, x, y, minimumSteps = 3) {
    if (!usefulTriggerTile(terrain, x, y)) return false
    const passable = (tx, ty) => {
      const tile = terrain[ty]?.[tx]
      return !!TILE[tile]?.walk || isClosedDungeonDoorTile(tile) || isLockedDungeonDoorTile(tile)
    }
    const sides = directions.filter(([dx, dy]) => passable(x + dx, y + dy))
    const reaches = ([dx, dy]) => {
      const start = {x:x+dx,y:y+dy,steps:1}
      const seen = new Set([keyXY(x,y),keyXY(start.x,start.y)])
      const queue = [start]
      for (let i=0; i<queue.length; i++) {
        const p=queue[i]
        if (p.steps >= minimumSteps) return true
        for(const [sx,sy] of directions) {
          const nx=p.x+sx,ny=p.y+sy
          // Stay ahead of the original trigger; this prevents a wide but
          // shallow pocket from appearing to have a through-route.
          if ((nx-x)*dx+(ny-y)*dy <= 0 || !passable(nx,ny)) continue
          const key=keyXY(nx,ny)
          if (seen.has(key)) continue
          seen.add(key);queue.push({x:nx,y:ny,steps:p.steps+1})
        }
      }
      return false
    }
    // On wide passages, a 2x2 capped pocket may have three local exits.
    // Every apparent forward exit must genuinely continue.
    return sides.every(reaches)
  }

  // A wall arrow must come from a backed stone face, not from a thin
  // partition between a corridor and another walkable space. A partition
  // emitter looks like a trap at the end of a passage and covers no proper
  // wall: the incident reproduced at z:-5, emitter (123,56), has a room
  // floor directly behind it. Check the emitter separately from the plate.
  function usefulProjectileEmitterTile(terrain, x, y, dx, dy) {
    if (terrain[y]?.[x] !== 'dwarvenwall') return false
    const backing = terrain[y - dy]?.[x - dx]
    return backing === 'dwarvenwall' || backing === 'cavewall'
  }

  function safeSpawn(x, y, z, levelKind = 'chain') {
    if (levelKind !== 'chain' || z >= 0) return true
    const level = deepLevels[chainDepthForZ(z) - 2]
    const cfg = configForLevel(level)
    if (!cfg) return true
    return !(level?.traps || []).some(trap =>
      distance({x, y}, trap.trigger) <= cfg.spawnClearance ||
      (trap.emitter && distance({x, y}, trap.emitter) <= cfg.spawnClearance))
  }

  // Generation checks routes with all doors unlocked, while treating every
  // trigger as avoidable terrain. Keys themselves remain on their original side.
  function safeReachable(terrain, start, blocked) {
    const seen = new Set([keyXY(start.x, start.y)]), queue = [start]
    for (let i = 0; i < queue.length; i++) for (const [dx, dy] of directions) {
      const x = queue[i].x + dx, y = queue[i].y + dy, tile = terrain[y]?.[x], key = keyXY(x, y)
      if (seen.has(key) || blocked.has(key)) continue
      if (!TILE[tile]?.walk && !isClosedDungeonDoorTile(tile) && !isLockedDungeonDoorTile(tile)) continue
      seen.add(key); queue.push({x, y})
    }
    return seen
  }

  function generate() {
    for (let i = 0; i < deepLevels.length; i++) {
      const level = deepLevels[i]
      const cfg = configForLevel(level)
      if (!cfg?.tileKeys) continue
      level.traps = []
      const terrain = level.map, z = chainZForDepth(i + 2)
      const entrances = level.caves[0].entrances
      const rooms = level.rooms || level._encounterRooms || []
      const tacticalSpots = rooms.flatMap(room => Object.values(room.tacticalSlots || {}).flat())
      const inRoom = (x, y) => rooms.some(r =>
        x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)
      const inLandmark = (x,y) => rooms.some(r => r.landmark &&
        x >= r.x && x < r.x+r.w && y >= r.y && y < r.y+r.h)
      const ground = groundItems.filter(g => g.level === z)
      const keyGround = ground.filter(g => g.kind === 'dwarvenkey')
      const keyRemains = ground.filter(g => g.dungeonKey?.kind === 'dwarvenkey')
      const required = [...entrances, ...keyGround, ...keyRemains]
      for (const shortcut of dungeonShortcutsForPackage(level.dungeonPackage)) for (const p of [shortcut.upper, shortcut.lower]) {
        if (p?.z === z) required.push(p)
      }
      const trapBiasedVaults = (level.vaults || []).filter(v => v.trapBias && v.entrance)
      const progressionGuard = level.progressionKey?.mode === 'trapGuardedSideRoom'
        ? level.progressionKey.guardPoint || null : null
      const trapGuardRadius = dungeonPackageConfig(level.dungeonPackage)?.progressionKeys?.trapGuardRadius ?? 4
      // The side-room guard point is an interior tile next to the doorway.
      // A narrow room can leave no legal trigger outside it once tactical
      // spawn clearance is applied, so allow a fallback trigger inside the
      // guarded target room itself when it is within trapGuardRadius.
      const guardTargetRoom = progressionGuard
        ? rooms.find(room => room.id === level.progressionKey?.targetRoomId) || null : null
      const inGuardTargetRoom = (x, y) => !!guardTargetRoom &&
        x >= guardTargetRoom.x && x < guardTargetRoom.x + guardTargetRoom.w &&
        y >= guardTargetRoom.y && y < guardTargetRoom.y + guardTargetRoom.h
      const isGuardCandidate = (x, y) => !!progressionGuard &&
        inGuardTargetRoom(x, y) && distance(progressionGuard, {x, y}) <= trapGuardRadius
      // Mandatory prison garrisons reserve their cell floor for real shooters.
      // A later corridor trap must not eliminate every safe spawn position by
      // putting its pressure plate or emitter within trap-spawn clearance.
      const prisonCells = level.dungeonPackage === 'dwarvenRuins' ? rooms
        .filter(r=>r.archetype==='Prison' && !r.gallery && r.prisonCellRegion)
        .flatMap(r=>{
          const c=r.prisonCellRegion,points=[]
          for(let y=c.y1;y<=c.y2;y++) for(let x=c.x1;x<=c.x2;x++)
            if(terrain[y]?.[x]==='marble') points.push({x,y})
          return points
        }) : []
      const nearPrison = p => !!p && prisonCells.some(q => distance(p,q) <= cfg.spawnClearance)
      const blocked = new Set(), candidates = []
      for (let y = 2; y < MAP_H - 2; y++) for (let x = 2; x < MAP_W - 2; x++) {
        if (terrain[y][x] !== 'marble' || (inRoom(x, y) && !isGuardCandidate(x, y)) ||
            required.some(p => distance(p, {x,y}) <= cfg.entranceClearance)) continue
        const nearDoor = directions.some(([dx,dy]) => isClosedDungeonDoorTile(terrain[y+dy]?.[x+dx]) || isLockedDungeonDoorTile(terrain[y+dy]?.[x+dx]))
        const walls = directions.filter(([dx,dy]) => terrain[y+dy]?.[x+dx] === 'dwarvenwall')
        if (nearDoor || walls.length) {
          const preferredVault = trapBiasedVaults.find(v => distance(v.entrance, {x,y}) <= 4) || null
          const progressionPreferred = !!progressionGuard && distance(progressionGuard, {x,y}) <= trapGuardRadius
          candidates.push({x, y, walls,
            preferred: progressionPreferred || !!preferredVault,
            progressionPreferred,
            allowedTypes: preferredVault?.trapTypes || []})
        }
      }
      // One seeded shuffle, then bounded attempts; never reroll at runtime.
      for (let n = candidates.length - 1; n > 0; n--) {
        const j = randInt(0, n); [candidates[n], candidates[j]] = [candidates[j], candidates[n]]
      }
      candidates.sort((a, b) => Number(b.progressionPreferred) - Number(a.progressionPreferred) ||
        Number(b.preferred) - Number(a.preferred))
      const count = randInt(cfg.countRange[0], cfg.countRange[1])
      for (const candidate of candidates) {
        if (level.traps.length >= count) break
        const allowedTypes = Array.isArray(candidate.allowedTypes) && candidate.allowedTypes.length
          ? candidate.allowedTypes : ['spikes','projectile']
        const type = isGuardCandidate(candidate.x, candidate.y) ? 'spikes'
          : allowedTypes[level.traps.length % allowedTypes.length]
        let trigger = {x:candidate.x, y:candidate.y}, emitter = null, direction = null
        if (type === 'projectile') {
          // A single wall emitter may serve a plate 1–5 squares away. Draw
          // the distance with seeded RNG, but only among feasible distances.
          const [minDistance,maxDistance] = cfg.triggerDistanceRange || [1,5]
          const placements = []
          for (const [dx,dy] of candidate.walls) {
            const ex=candidate.x+dx,ey=candidate.y+dy
            if (!usefulProjectileEmitterTile(terrain,ex,ey,-dx,-dy)) continue
            for (let n=minDistance;n<=maxDistance;n++) {
              const tx=ex-dx*n,ty=ey-dy*n
              if (!Array.from({length:n},(_,i)=>i+1).every(k=>
                terrain[ey-dy*k]?.[ex-dx*k] === 'marble')) continue
              if (!usefulThroughRoute(terrain,tx,ty)) continue
              placements.push({emitter:{x:ex,y:ey},trigger:{x:tx,y:ty},direction:{dx:-dx,dy:-dy}})
            }
          }
          if (!placements.length) continue
          const selected=placements[randInt(0,placements.length-1)]
          emitter=selected.emitter;trigger=selected.trigger;direction=selected.direction
        }
        if (nearPrison(trigger) || nearPrison(emitter)) continue
        const guardCandidate = isGuardCandidate(trigger.x, trigger.y)
        if (terrain[trigger.y]?.[trigger.x] !== 'marble' || !usefulThroughRoute(terrain, trigger.x, trigger.y) ||
            (inRoom(trigger.x, trigger.y) && !guardCandidate) ||
            (emitter && inLandmark(emitter.x,emitter.y)) ||
            required.some(p => distance(p, trigger) <= cfg.entranceClearance)) continue
        if (level.traps.some(t => distance(t.trigger, trigger) <= cfg.minimumSeparation)) continue
        if (!guardCandidate && tacticalSpots.some(p => distance(p, trigger) <= cfg.spawnClearance ||
            (emitter && distance(p, emitter) <= cfg.spawnClearance))) continue
        if (!guardCandidate && enemies.some(e => e.level === z &&
            (distance(e, trigger) <= cfg.spawnClearance || (emitter && distance(e, emitter) <= cfg.spawnClearance)))) continue
        const nextBlocked = new Set(blocked).add(keyXY(trigger.x, trigger.y))
        const reachable = safeReachable(terrain, entrances[0], nextBlocked)
        if (required.some(p => !reachable.has(keyXY(p.x, p.y)))) continue
        // Preserve all currently reachable keys with intact locks too.
        const before = dungeonWalkDistances(terrain, entrances[0])
        const after = dungeonWalkDistances(terrain, entrances[0], nextBlocked)
        if (keyGround.some(p => before.has(keyXY(p.x,p.y)) && !after.has(keyXY(p.x,p.y)))) continue
        const trap = {id:`${level.dungeonPackage}-trap:${z}:${level.traps.length}`, type, trigger,
          ...(emitter ? {emitter, direction, range:cfg.projectileRange} : {})}
        level.traps.push(trap); blocked.add(keyXY(trigger.x, trigger.y))
        terrain[trigger.y][trigger.x] = type === 'spikes' ? cfg.tileKeys.spikes : cfg.tileKeys.pressurePlate
        if (emitter) terrain[emitter.y][emitter.x] = cfg.tileKeys.projectileEmitter
      }
      if (progressionGuard && !level.traps.some(trap => distance(trap.trigger, progressionGuard) <= trapGuardRadius)) return false
    }
    return true
  }

  function hit(target, trap) {
    const level = activeLevel()
    const cfg = configForLevel(level), isPlayer = target === player
    if (!cfg) return {damage:0, missed:false}
    if (isPlayer && player.godMode) return {damage:0, missed:false}
    if (!isPlayer && (enemyHasAbility(target, 'ethereal') || enemyImmunityActive(target)))
      return {damage:0, missed:false, immune:true}
    const speed = isPlayer ? playerSpd() : enemySpd(target)
    const missed = trap.type === 'projectile' && chance(Math.min(1,
      missChance(cfg.speed, speed) * RANGED_CONFIG.dodgeMultiplier))
    if (missed) return {damage:0, missed:true}
    const armor = equippedArmor(isPlayer ? player.equip.armor : target.equipment)
    const glancing = !!armor && chance(missChance(cfg.speed, speed))
    // Mechanical hazards ignore numeric DEF, not armor glancing/dodge/crit.
    // Traps use a wider, flat spread around their configured ATK; other attacks
    // keep the ordinary peaked damage distribution.
    const trapAtk = trap.type === 'spikes' ? cfg.spikeAtk : cfg.projectileAtk
    const variance = Math.max(0, Math.min(1, Number(cfg.damageVariance) || 0))
    let damage = variance > 0
      ? Math.max(1, Math.round(trapAtk * (1 - variance + 2 * variance * rng())))
      : damageRoll(trapAtk, 0)
    const critical = chance(BASE_CRIT_CHANCE)
    if (glancing) damage = Math.floor(damage / 3)
    else if (critical) damage *= 2
    const wasEnraged = !isPlayer && enemyIsEnraged(target)
    let lost
    if (isPlayer) {
      damage = Math.round(damage * (1 - ArtifactCraftwork.incomingReduction(trap.type === 'projectile' ? 'projectile' : 'direct')))
      lost = artifactLosePlayerHp(damage,{trap:true})
      absorbPlayerFatalDamage()
      checkPlayerHealthWarning()
      // Fatal outcomes resolve after triggerTrap logs the damage.
    } else {
      lost = damageEnemyHp(target,damage)
      if (damage > 0) breakEnemyFear(target)
      absorbEnemyFatalHit(target)
      triggerEnemyShellRetreat(target)
      logEnemyEnrageTransition(target, wasEnraged)
      // Defer removal until the hit's damage message has been logged.
    }
    return {damage, lost, missed:false, glancing, critical:critical && !glancing, fatal:target.hp <= 0}
  }

  function triggerTrap(trap, actor) {
    let target = actor, path = null
    if (trap.type === 'projectile') {
      target = null; path = [{...trap.emitter}]
      for (let step = 1; step <= trap.range; step++) {
        const x = trap.emitter.x + trap.direction.dx * step
        const y = trap.emitter.y + trap.direction.dy * step
        const tile = map[y]?.[x]
        if (!tile || TILE[tile]?.projectileBlock) break
        path.push({x, y})
        if (groundItems.some(g => onCurrentLevel(g) && g.x === x && g.y === y)) break
        target = player.x === x && player.y === y ? player :
          enemies.find(e => e.alive && presentOnCurrentLevel(e) && e.x === x && e.y === y)
        // Arrows phase through ethereal creatures instead of being stopped.
        if (target && target !== player && enemyHasAbility(target, 'ethereal')) target=null
        if (target) break
      }
    }
    const at = target ? {x:target.x, y:target.y} : null
    const result = target ? hit(target, trap) : null
    const impactDelay = path?.length > 1 ? RANGED_CONFIG.projectileAnimationMs : 0
    if (path?.length > 1) spawnProjectileAnim(path, 'arrow')
    if (!target) { playLootSound('projectileMiss', impactDelay); log('A wall mechanism fires an arrow through the ruins.', 'info'); return }
    if (result.critical && result.lost > 0 && (target === player || enemyIsVisibleOnMainView(target)))
      playLootSound('combatCritical', impactDelay)
    else if (trap.type === 'projectile' && (target === player || ((result.missed || result.lost > 0) && enemyIsVisibleOnMainView(target))))
      playLootSound(result.missed ? 'projectileMiss' : 'arrowHit', impactDelay)
    else if (trap.type === 'spikes' && result.lost > 0 && (target === player || enemyIsVisibleOnMainView(target)))
      playLootSound('combatPierce', impactDelay)
    spawnDamageNumber(at.x, at.y, result.immune ? 'Immune!' : result.missed ? 'Miss!' : result.damage,
      target === player ? RENDER_STYLE.damage.playerHit : RENDER_STYLE.damage.enemyHit)
    const who = target === player ? 'You' : target.name
    log(result.immune ? `The ${who} is immune to the trap's attack!` :
      result.missed ? `${who} dodge${target === player ? '' : 's'} the wall arrow.` :
      `${who} take${target === player ? '' : 's'} ${result.damage} damage from ${trap.type === 'spikes' ? 'the spikes' : 'a wall arrow'}${result.glancing ? ' (glancing)' : result.critical ? ' (critical)' : ''}.`,
      target === player ? 'bad' : 'info')
    if (result.fatal) {
      if (target === player) die(null, 'dungeon trap', impactDelay)
      else killEnemy(target, false, 'trap', impactDelay)
    }
  }

  function onEntry(actor, fromX, fromY) {
    if (actor.x === fromX && actor.y === fromY) return
    if (actor !== player && !actor.alive) return
    // Neither an incorporeal body nor a flying one depresses a floor trigger.
    if (actor !== player && (enemyHasAbility(actor, 'ethereal') || enemyHasAbility(actor, 'fly'))) return
    const trap = activeLevel()?.traps?.find(t => t.trigger.x === actor.x && t.trigger.y === actor.y)
    if (trap) {
      if (actor === player) AdaptivePlayerTrolling.onPlayerTriggeredTrap(trap)
      triggerTrap(trap, actor)
    }
  }

  return {generate, onEntry, safeSpawn, isTrigger, safeReachable, usefulTriggerTile, usefulThroughRoute, usefulProjectileEmitterTile}
})()
