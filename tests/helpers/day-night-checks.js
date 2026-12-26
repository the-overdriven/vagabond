async function dayNightChecks() {
  const check = (condition, message) => { if (!condition) throw new Error(message) }
  const spawn = (name, x, y, overrides = {}) => {
    const t = ENEMY_TEMPLATE_BY_NAME[name]
    return addEnemy({...t, baseName: name, x, y, level: 0, homeX: x, homeY: y,
      alive: true, hp: t.hp, maxHp: t.hp, sleeping: false, ...overrides})
  }
  const messages = []
  const original = {log, chance, rng, pickWeighted, enemyTurn, npcTurn, paintLoading}
  try {
    log = message => messages.push(message)
    replayAnimationsDisabled = true
    replayData = null; replayRecording = false
    raceOpen = false
    currentZ = 0; currentCave = -1; map = surfaceMap; tower = null
    player.hp = 1000; player.x = 40; player.y = 40; player.race = 'human'
    player.speedPotionTurns = 0; player.slowTurns = 0; player.baseSpd = 10
    player.inventory = []; player.equip = {weapon: null, armor: null, shield: null}
    player.invisibleTurns = 0; player.godMode = false; deathTransition = null
    player.forestAmbushCooldownUntil = 0
    spawnPoint = {x: 4, y: 4}
    enemies = []; groundItems = []; caveDecorations = []; npcs = []; foragedTiles = new Set()
    for (let y = 20; y <= 60; y++) for (let x = 20; x <= 100; x++) {
      map[y][x] = 'grass'
      grasslandTrees.delete(keyXY(x, y))
    }
    rebuildActiveLevelOccupancy()
    worldCycleStartTurn = 1200
    const morning = 'The morning sun hangs low in the east.'
    const noon = 'The sun rides high, and the shadows draw close.'
    const afternoon = 'The sun hangs low in the west, stretching the shadows eastward.'
    const dusk = 'The last light clings to the western horizon.'
    const earlyNight = 'It is early in the night.'
    const lateNight = 'It is late in the night.'
    const dawn = 'The first light of dawn spreads across the eastern sky.'
    const clockDescriptions = [
      [0, morning], [149, morning], [150, noon], [299, noon], [300, afternoon],
      [449, afternoon], [450, dusk], [499, dusk], [500, earlyNight], [749, earlyNight],
      [750, lateNight], [999, lateNight], [1000, dawn], [1019, dawn], [1020, morning]
    ]
    for (const [offset, description] of clockDescriptions) {
      const atTurn = worldCycleStartTurn + offset
      turnCount = atTurn
      const previousRng = rngState, previousLog = messages.length
      await inspect()
      check(messages.slice(previousLog).filter(message => message === description).length === 1,
        'Inspect reports the correct description at cycle offset ' + offset)
      check(turnCount === atTurn && rngState === previousRng, 'reading the phase costs no turn or RNG')
    }
    const beforeSelfInspect = messages.length
    inspectSelf()
    check(messages.slice(beforeSelfInspect).some(message => message.endsWith(morning)),
      'tapping the player also reports the surface phase')
    currentZ = -1; map = undergroundMap
    const beforeUndergroundInspect = messages.length
    await inspect()
    inspectSelf()
    check(!messages.slice(beforeUndergroundInspect).some(message => clockDescriptions.some(([, description]) => message.includes(description))),
      'underground Inspect omits the surface phase')
    currentZ = 0; map = surfaceMap
    turnCount = 1649
    check(outdoorSightRadius() === null && !surfaceIsNight(), 'turn 449 uses ordinary daylight')
    const daylightSpd = playerSpd()
    enemyTurn()
    check(outdoorSightRadius() === 16 && !surfaceIsNight() && messages.includes('It will be dark soon.'),
      'turn 450 starts dusk without night modifiers')
    turnCount = 1699
    const duskSight = currentOutdoorFov()
    check(outdoorSightRadius() === 9 && duskSight.has(keyXY(49, 40)), 'last dusk ring remains at turn 499')
    enemyTurn()
    check(surfaceIsNight() && playerSpd() === daylightSpd - 1 && outdoorSightRadius() === 8 &&
      !undergroundTileVisible(49, 40) && currentOutdoorFov() !== duskSight, 'turn 500 updates a stationary player')
    check(activePlayerStatuses().some(s => s.id === 'night' && s.counter === '500t until dawn'), 'HUD shows remaining night')
    const sunset = 'The sun sinks beneath the hills. The woods grow still, and watchful.'
    check(messages.includes(sunset), 'surface sunset text')
    check(mutateGeomancyTile({x: 42, y: 40, z: 0, levelKind: 'surface'}, 'grass', 'boulder') &&
      !undergroundTileVisible(44, 40), 'adding a blocker invalidates standing FOV')
    checkSurfaceCanopyInFog(check)
    checkGodModeOutdoorFog(check)
    check(mutateGeomancyTile({x: 42, y: 40, z: 0, levelKind: 'surface'}, 'boulder', 'grass') &&
      undergroundTileVisible(44, 40), 'removing a blocker restores sight')
    turnCount = 2199
    enemyTurn()
    check(!surfaceIsNight() && playerSpd() === daylightSpd && outdoorSightRadius() === 8 &&
      dawnFogOpacity() === 1 && messages.includes('A new day dawns.'), 'turn 1000 starts dawn at the night radius')
    turnCount = 2208
    check(outdoorSightRadius() === 11 && dawnFogOpacity() === 1, 'first dawn rings expand before fog starts fading')
    turnCount = 2216
    check(outdoorSightRadius() === 14 && dawnFogOpacity() === 0.5, 'fog fades while the visible ring grows')
    turnCount = 2219
    check(outdoorSightRadius() === 16 && dawnFogOpacity() === 0.125, 'only a faint shadow remains before daylight')
    turnCount = 2220
    check(outdoorSightRadius() === null, 'full daylight returns after twenty turns')
    currentZ = -1; map = undergroundMap; turnCount = 2699
    enemyTurn()
    check(turnCount === 2700 && worldIsNight() && !surfaceIsNight() && messages.filter(message => message === sunset).length === 1,
      'time passes underground without a surface announcement or modifier')
    currentZ = 0; map = surfaceMap; rebuildActiveLevelOccupancy()
    updateSurfaceAbsence(-1)
    check(surfaceIsNight() && messages.filter(message => message === sunset).length === 1,
      'surface return shows current rules without repeating a threshold message')

    turnCount = 1200
    const near = spawn('Giant Bat', 41, 40, {name: 'Swift Giant Bat'})
    const at50 = spawn('Ghoul', 90, 40)
    const at51 = spawn('Gravehound', 91, 40)
    const downstairs = spawn('Ghoul', 41, 40, {level: -1})
    rebuildActiveLevelOccupancy()
    check(onCurrentLevel(near) && !presentOnCurrentLevel(near) && !occupied.has(keyXY(near.x, near.y)) &&
      !enemyCanBeSeen(near) && !downstairs.nightDormant, 'dormancy does not alter floor identity or underground creatures')
    check(damageEnemyHp(near, near.hp, {playerCredit:true}) === 0 && near.hp === near.maxHp,
      'dormant creatures cannot be damaged')
    await tryMove(1, 0)
    check(player.x === 41 && near.alive, 'player can step through a dormant creature')
    player.x = 40
    turnCount = 1700
    occupied.add(keyXY(91, 40))
    syncNightCreatures()
    check(at50.nightDormant && at51.nightDormant, 'distance 50 and blocked distance 51 defer emergence')
    occupied.delete(keyXY(91, 40))
    syncNightCreatures()
    check(!at51.nightDormant && occupied.has(keyXY(91, 40)) && at50.nightDormant, 'free tile at 51 permits emergence')
    turnCount = 2200
    player.x = 41
    syncNightCreatures()
    check(!at51.nightDormant && enemyHasAbility(at51, 'haste'), 'present monster keeps its abilities at dawn within 50')
    player.x = 40
    syncNightCreatures()
    check(at51.nightDormant && at51.alive && !occupied.has(keyXY(91, 40)), 'past 50 it disappears without dying')

    const combatant = createSummonedEnemy(ENEMY_TEMPLATE_BY_NAME.Ghoul, {level: 0}, {x: 41, y: 40}, {quiet:true})
    check(combatant.alarmed && !combatant.nightDormant && occupied.has(keyXY(41, 40)), 'daytime magic summon is immediately active')
    const hpBefore = player.hp
    turnCount++
    chance = () => false
    enemyAttackPlayer(combatant)
    check(player.hp < hpBefore, 'an active nocturnal enemy may attack in daylight')
    enemies = []; rebuildActiveLevelOccupancy()

    // A precise RNG sequence distinguishes the scaled food and wood thresholds.
    chance = original.chance
    enemyTurn = () => {}
    npcTurn = () => {}
    const forage = (atTurn, x) => {
      player.inventory = []; player.x = x; map[40][x] = 'forest'
      turnCount = atTurn
      const rolls = [0.07, 0.6]
      rng = () => rolls.shift()
      tryForage()
      return player.inventory.map(i => i.kind)
    }
    const duskHarvest = forage(1699, 40)
    const nightHarvest = forage(1700, 41)
    foragedTiles.delete(keyXY(41, 40))
    const nightCover = forestHideChance({aware: false, alarmed: false}, 3)
    turnCount = 1699
    const duskCover = forestHideChance({aware: false, alarmed: false}, 3)
    check(duskHarvest.includes('berries') && duskHarvest.includes('brushwood') &&
      !nightHarvest.includes('berries') && !nightHarvest.includes('brushwood'), 'night shrinks both independent Forage rolls')
    check(nightCover === Math.min(1, duskCover * 2), 'new forest concealment check doubles at night')
    const camouflaged = {x: 43, y: 40, forestConcealX: player.x, forestConcealY: player.y}
    const concealmentRng = rngState
    check(forestConcealsPlayer(camouflaged, 3), 'cached cover holds at dusk')
    turnCount = 1700
    check(forestConcealsPlayer(camouflaged, 3) && rngState === concealmentRng, 'night does not reroll cached cover')
    turnCount = 1699
    player.x = 40
    map[40][40] = map[40][41] = 'forest'
    player.forestAmbushCooldownUntil = 0
    let ambushChance, ambushPool
    chance = p => { ambushChance = p; return true }
    pickWeighted = pool => {
      ambushPool = pool
      return pool.find(t => t.name === 'Giant Bat') || pool[0]
    }
    rng = () => 0.3
    maybeSpawnForestAmbush(40, 40)
    check(ambushChance === 0.025 && ambushPool.every(t => !t.nightCreature), 'day ambush excludes nocturnal species')
    enemies = []; rebuildActiveLevelOccupancy()
    player.forestAmbushCooldownUntil = 0
    turnCount = 1700
    rng = () => 0.3
    maybeSpawnForestAmbush(40, 40)
    const ambusher = enemies.at(-1)
    check(ambushChance === 0.05 && ambusher.baseName === 'Giant Bat' && !ambusher.nightDormant && ambusher.alarmed &&
      occupied.has(keyXY(ambusher.x, ambusher.y)), 'night ambush can immediately spawn a hostile bat nearby')
    player.forestAmbushCooldownUntil = 0
    const base = WORLD_GEN_CONFIG.surfaceEnemies.forestAmbushChance
    try {
      WORLD_GEN_CONFIG.surfaceEnemies.forestAmbushChance = base + 0.09
      chance = p => { ambushChance = p; return false }
      maybeSpawnForestAmbush(40, 40)
      check(Math.abs(ambushChance - 0.14) < 1e-8, 'night doubles only the base ambush chance, not world trait bonuses')
    } finally { WORLD_GEN_CONFIG.surfaceEnemies.forestAmbushChance = base }
    Object.assign(globalThis, original)

    enemies = []; rebuildActiveLevelOccupancy()
    const flyers = [
      spawn('Vulture', 45, 40, {wander: 'far'}),
      spawn('Vulture', 49, 40, {wander: 'far'}),
      spawn('Giant Bat', 52, 40, {wander: 'far'}),
    ]
    map[40][45] = 'water'; map[40][49] = 'boulder'
    for (const [dx, dy] of DIRS8) map[40+dy][49+dx] = 'mountain'
    rebuildActiveLevelOccupancy()
    check(enemyHasAbility(flyers[0], 'fly') && enemyHasAbility(flyers[1], 'fly'), 'stranded flyers retain airborne collision')
    check(landActiveSurfaceFlyer(flyers[0]) && flyers[0].y === 39 && !enemyHasAbility(flyers[0], 'fly'),
      'stranded flyer lands in deterministic neighbor order')
    check(landActiveSurfaceFlyer(flyers[1]) && flyers[1].y === 40 && enemyHasAbility(flyers[1], 'fly'),
      'blocked boulder landing leaves the flyer in place')
    map[39][49] = 'grass'
    check(landActiveSurfaceFlyer(flyers[1]) && flyers[1].y === 39 && !enemyHasAbility(flyers[1], 'fly'),
      'free neighboring ground lets a perched flyer land')
    check(enemyHasAbility(flyers[2], 'fly'), 'nocturnal bats still fly')
    check(!enemyHasAbility(flyers[0], 'fly'), 'landed, idle Vulture is grounded at night')
    flyers[0].aware = true
    check(enemyHasAbility(flyers[0], 'fly') && enemyCanTraverse(flyers[0], 45, 40),
      'aggroed Vulture flies again at night, including over water')
    flyers[0].aware = false
    check(!enemyHasAbility(flyers[0], 'fly'), 'Vulture settles back to ground after losing aggro')
    flyers[1].alarmed = true
    check(enemyHasAbility(flyers[1], 'fly'), 'alarmed Vulture flies again at night')
    flyers[1].alarmed = false
    turnCount = 2200
    check(enemyHasAbility(flyers[0], 'fly') && flyers[0].abilities.includes('fly'), 'daylight restores use of flight')

    turnCount = 1700
    const sleeping = () => {
      const e = spawn('Goblin', 65, 40, {humanoid: true})
      while (!nightSleepRoll(e, nightNumber(turnCount))) e.id = `enemy_${nextEnemyId++}`
      return e
    }
    const sleeper = sleeping()
    const engaged = sleeping()
    engaged.aware = true
    const firstSeededRng = rngState
    check(resolveNightSleep(sleeper) && naturallySleeping(sleeper) && !resolveNightSleep(engaged),
      'eligible humanoids roll once, and combat blocks sleep')
    engaged.aware = false
    check(!resolveNightSleep(engaged) && rngState === firstSeededRng, 'combat-blocked sleep does not reroll or spend game RNG')
    for (const kind of ['Ghoul', 'Vampire', 'Gargoyle'])
      check(!resolveNightSleep(spawn(kind, 67, 40)), kind + ' is excluded from humanoid sleep')
    const wyvern = spawn('Wyvern', 68, 40, {sleeping:true})
    const magicallyAsleep = sleeping()
    magicallyAsleep.profanumSleepUntil = 2205
    resolveNightSleep(magicallyAsleep)
    damageEnemyHp(sleeper, 1)
    const asleep = sleeping()
    asleep.x = 70
    resolveNightSleep(asleep)
    check(!naturallySleeping(sleeper) && !resolveNightSleep(sleeper), 'damage wakes the monster for the rest of the night')
    const snapshot = JSON.parse(JSON.stringify(buildSaveObject()))
    loadGameFromObject(snapshot, {isReplayInit: true})
    const restored = id => enemies.find(e => e.id === id)
    check(worldCycleStartTurn === 1200 && turnCount === 1700 && !resolveNightSleep(restored(sleeper.id)) &&
      naturallySleeping(restored(asleep.id)) && occupied.has(keyXY(asleep.x, asleep.y)), 'sleep and waking round-trip with the clock')
    turnCount = 2200
    check(!naturallySleeping(restored(asleep.id)) && naturallySleeping(restored(wyvern.id)) &&
      ArtifactProfanum.asleep(restored(magicallyAsleep.id)), 'dawn ends only nocturnal humanoid sleep')

    const surfaceEnemy = spawn('Wolf', 46, 40)
    const distantEnemy = spawn('Wolf', 49, 40)
    discovered[40][46] = discovered[40][49] = true
    tower = {x: 39, y: 39, size: 3}
    currentZ = 4
    map = surfaceMap.map(row => row.map(() => 'towervoid'))
    for (let y = 39; y <= 41; y++) for (let x = 39; x <= 41; x++) map[y][x] = 'marble'
    turnCount = 1700
    check(towerSurfaceMonsterVisible(surfaceEnemy) && !towerSurfaceMonsterVisible(distantEnemy) &&
      !undergroundTileVisible(46, 40), 'night summit shows the nearby surface over open air without targeting it')
    turnCount = 2250
    check(towerSurfaceMonsterVisible(distantEnemy) && !surfaceIsNight(), 'summit restores its daylight view')
  } finally {
    Object.assign(globalThis, original)
  }
}

async function surfaceNightCatchupChecks() {
  const check = (condition, message) => { if (!condition) throw new Error(message) }
  const originalTravel = enemyFarWander, originalLog = log
  const originalPaint = paintLoading
  try {
    log = () => {}
    currentZ = 0; currentCave = -1; map = surfaceMap
    player.hp = 1000; player.x = 40; player.y = 40
    replayAnimationsDisabled = true; replayRecording = false
    worldCycleStartTurn = 0; turnCount = 500
    spawnPoint = {x: 4, y: 4}
    enemies = []; groundItems = []; caveDecorations = []; npcs = []
    rngState = 8017265; WORLD_SEED = 8017265
    for (let y = 35; y <= 55; y++) for (let x = 35; x <= 100; x++) {
      map[y][x] = 'grass'
      grasslandTrees.delete(keyXY(x, y))
    }
    const addTraveller = (name, x, y) => {
      const t = ENEMY_TEMPLATE_BY_NAME[name]
      addEnemy({...t, baseName:name, alive:true, x, y, level:0, homeX:x, homeY:y,
        hp:t.hp, maxHp:t.hp, wander:'far', farTargetX:x+10, farTargetY:y})
    }
    addTraveller('Vulture', 61, 43)
    addTraveller('Giant Bat', 61, 48)
    rebuildActiveLevelOccupancy()
    turnCount = 1002
    const saved = JSON.parse(JSON.stringify(buildSaveObject()))
    const seen = new Map()
    const signature = () => JSON.stringify([rngState, enemies.map(e => [e.id, e.x, e.y, e.nightDormant])])
    enemyFarWander = (enemy, age) => {
      if (!seen.has(enemy.baseName)) seen.set(enemy.baseName, [])
      seen.get(enemy.baseName).push([surfaceTravelTurn, enemyHasAbility(enemy, 'fly')])
      return originalTravel(enemy, age)
    }
    simulateSurfaceFarWandering(505)
    check(JSON.stringify(seen.get('Vulture')) === JSON.stringify([[498,true],[499,true],[1000,true],[1001,true],[1002,true]]),
      'non-nocturnal flyer travels only on the historical daylight turns')
    check(seen.get('Giant Bat')?.length === 505 && seen.get('Giant Bat').every(([, fly]) => fly),
      'nocturnal flyer keeps flying for the whole catch-up')
    const expected = signature()
    loadGameFromObject(saved, {isReplayInit: true})
    paintLoading = async () => {}
    await simulateSurfaceFarWanderingResponsive(505)
    check(signature() === expected && surfaceTravelTurn === null, 'responsive catch-up matches synchronous positions and RNG')
  } finally {
    log = originalLog
    enemyFarWander = originalTravel
    paintLoading = originalPaint
  }
}

function checkSurfaceCanopyInFog(check) {
  // The canopy pass runs after terrain shadows. Spy on sprite drawing so
  // a hidden tree cannot be painted again by an offscreen actor or item.
  const original = {drawImageVisual, USE_TILE_IMAGES, camX, camY}
  const hiddenX = player.x + 4, visibleY = player.y + 1
  const hiddenTile = map[player.y][hiddenX], visibleTile = map[visibleY][player.x]
  const wasDiscovered = discovered[player.y][hiddenX]
  let draws = 0
  try {
    map[player.y][hiddenX] = 'forest'
    map[visibleY][player.x] = 'forest'
    invalidateUndergroundFov()
    camX = player.x; camY = player.y
    drawImageVisual = () => { draws++; return true }
    USE_TILE_IMAGES = true
    for (const seen of [false, true]) {
      discovered[player.y][hiddenX] = seen
      check(!drawTreeCanopyOverlayAt(hiddenX, player.y) && draws === 0,
        'fog keeps both unexplored and previously explored trees out of the canopy pass')
    }
    check(drawTreeCanopyOverlayAt(player.x, visibleY) && draws === 1,
      'visible tree still covers a ground actor in tile mode')
    USE_TILE_IMAGES = false
    check(!drawTreeCanopyOverlayAt(player.x, visibleY) && draws === 1,
      'ASCII still skips sprite canopies')
  } finally {
    drawImageVisual = original.drawImageVisual
    USE_TILE_IMAGES = original.USE_TILE_IMAGES
    camX = original.camX; camY = original.camY
    map[player.y][hiddenX] = hiddenTile
    map[visibleY][player.x] = visibleTile
    discovered[player.y][hiddenX] = wasDiscovered
    invalidateUndergroundFov()
  }
}

function checkRememberedGroundUnderCanopy(check) {
  const x = player.x + 10, y = player.y
  const key = keyXY(x, y)
  const original = {tile: map[y]?.[x], seen: discovered[y]?.[x],
    hadTree: grasslandTrees.has(key), groundItems, turnCount, images: USE_TILE_IMAGES,
    godMode: player.godMode, camX, camY}
  try {
    check(original.tile !== undefined, 'canopy fog test tile exists')
    turnCount = worldCycleStartTurn + 500
    player.godMode = false
    map[y][x] = 'forest'
    discovered[y][x] = true
    grasslandTrees.delete(key)
    USE_TILE_IMAGES = true
    groundItems = []
    invalidateUndergroundFov()
    stopCameraAnimation(); clearEnemyAnims(); lastMousePx = null; lastMousePy = null
    renderScene(performance.now())
    check(!undergroundTileVisible(x, y), 'canopy fog test tile is outside current sight')
    const px = Math.round((x - camX) * TILE_PX), py = Math.round((y - camY) * TILE_PX)
    check(px >= 0 && py >= 0 && px + TILE_PX <= canvas.width && py + TILE_PX <= canvas.height,
      'canopy fog test tile lies on the canvas')
    const before = ctx.getImageData(px, py, TILE_PX, TILE_PX).data.slice()
    const rngBefore = rngState
    groundItems = [{x, y, kind: 'chest', tier: 2, opened: false}]
    renderScene(performance.now())
    const chestAfter = ctx.getImageData(px, py, TILE_PX, TILE_PX).data
    check(chestAfter.every((value, index) => value === before[index]),
      'chests outside current sight stay hidden in fog')
    groundItems = [{x, y, kind: 'skeleton', looted: false, level: 0}]
    renderScene(performance.now())
    const after = ctx.getImageData(px, py, TILE_PX, TILE_PX).data.slice()
    const visual = treeCanopyVisualAt(x, y)
    const sprite = scaledVisualCanvas(resolveVisualImage(visual), visual.scale ?? 1,
      visual.filter || '', visual.fit === 'contain')
    const spriteAlpha = sprite.getContext('2d').getImageData(0, 0, sprite.width, sprite.height).data
    const offset = Math.floor((TILE_PX - sprite.width) / 2)
    let opaque = 0, opaqueChanged = 0, clearChanged = 0
    for (let sy = 0; sy < TILE_PX; sy++) for (let sx = 0; sx < TILE_PX; sx++) {
      const i = (sy * TILE_PX + sx) * 4
      const ax = sx - offset, ay = sy - offset
      const alpha = ax >= 0 && ay >= 0 && ax < sprite.width && ay < sprite.height
        ? spriteAlpha[(ay * sprite.width + ax) * 4 + 3] : 0
      const changed = before[i] !== after[i] || before[i + 1] !== after[i + 1] ||
        before[i + 2] !== after[i + 2] || before[i + 3] !== after[i + 3]
      if (alpha === 255) {
        opaque++
        if (changed) opaqueChanged++
      } else if (alpha === 0 && changed) clearChanged++
    }
    check(opaque > 0, 'tree has opaque canopy pixels')
    check(opaqueChanged === 0, 'remembered ground object never paints over opaque tree canopy')
    check(clearChanged > 0, 'remembered ground object still shows through gaps in the canopy')
    check(rngState === rngBefore, 'remembered canopy masking consumes no gameplay RNG')
  } finally {
    map[y][x] = original.tile
    discovered[y][x] = original.seen
    if (original.hadTree) grasslandTrees.add(key)
    groundItems = original.groundItems
    turnCount = original.turnCount
    USE_TILE_IMAGES = original.images
    player.godMode = original.godMode
    camX = original.camX; camY = original.camY
    invalidateUndergroundFov()
    renderScene(performance.now())
  }
}

function checkGodModeOutdoorFog(check) {
  const {x, y} = player
  const original = {godMode: player.godMode, turnCount, USE_TILE_IMAGES, fillRect: ctx.fillRect, alpha: ctx.globalAlpha, renderMinimap}
  const tiles = [[2, 'boulder'], [4, 'grass'], [5, 'grass']]
  const previous = tiles.map(([dx]) => [map[y][x + dx], discovered[y][x + dx]])
  function renderFog(godMode) {
    player.godMode = godMode
    const shaded = new Map()
    ctx.globalAlpha = 1
    ctx.fillRect = function (px, py, width, height) {
      const fog = this.fillStyle === UndergroundFov.EXPLORED_OVERLAY ||
        (this.globalAlpha < 1 && this.fillStyle === RENDER_STYLE.canvas.background)
      if (fog && width === TILE_PX && height === TILE_PX)
        shaded.set(keyXY(px, py), this.globalAlpha)
      original.fillRect.call(this, px, py, width, height)
    }
    renderScene(performance.now(), null, null, false)
    const shadeAt = dx => shaded.get(keyXY(Math.round((x + dx - camX) * TILE_PX), Math.round((y - camY) * TILE_PX))) ?? 0
    return [shadeAt(4), shadeAt(5), shadeAt(1)]
  }
  try {
    turnCount = worldCycleStartTurn + 500
    for (const [dx, tile] of tiles) map[y][x + dx] = tile
    discovered[y][x + 4] = true
    discovered[y][x + 5] = false
    invalidateUndergroundFov()
    check(!undergroundTileVisible(x + 4, y) && !undergroundTileVisible(x + 5, y),
      'both cells lie outside ordinary sight')
    renderMinimap = () => {}
    for (const tileMode of [false, true]) {
      USE_TILE_IMAGES = tileMode
      const ordinary = renderFog(false)
      check(ordinary[0] && !ordinary[1], 'ordinary fog shades explored terrain and skips unexplored terrain')
      const revealed = renderFog(true)
      check(revealed[0] && revealed[1] && !revealed[2],
        'God Mode applies the same FOV shading to explored and unexplored terrain')
      check(!undergroundTileVisible(x + 4, y) && !undergroundTileVisible(x + 5, y),
        'God Mode leaves current sight unchanged')
      const restored = renderFog(false)
      check(restored[0] && !restored[1] && discovered[y][x + 4] && !discovered[y][x + 5],
        'disabling God Mode restores fog without editing discovery')
      turnCount = worldCycleStartTurn + DAY_CYCLE_TURNS + 16
      const dawnFog = renderFog(false)
      check(dawnFog[0] === 0.5 && dawnFog[1] === 0.5 && !dawnFog[2],
        'late dawn fades terrain shading on both explored and unexplored tiles')
      check(!undergroundTileVisible(x + 4, y), 'terrain fade does not reveal targets behind obstacles')
      turnCount = worldCycleStartTurn + NIGHT_TURN
    }
  } finally {
    player.godMode = original.godMode
    turnCount = original.turnCount
    USE_TILE_IMAGES = original.USE_TILE_IMAGES
    ctx.fillRect = original.fillRect
    ctx.globalAlpha = original.alpha
    renderMinimap = original.renderMinimap
    tiles.forEach(([dx], i) => {
      map[y][x + dx] = previous[i][0]
      discovered[y][x + dx] = previous[i][1]
    })
    invalidateUndergroundFov()
  }
}
