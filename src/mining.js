'use strict'

// Mining geology is generated once with the mine. Mutable work, removed
// deposits and released water live beside the authoritative mine map.
const Mining = (() => {
  const dirs4 = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  const key = (x, y) => x + ',' + y
  const config = () => MINING_CONFIG
  const types = () => Object.keys(config().minerals)
  const isMineralKind = kind => Object.hasOwn(config().minerals, kind)
  const floorLevel = () => currentZ <= -9 ? deepLevels[chainDepthForZ(currentZ) - 2] : null
  const activeLevel = () => floorLevel()?.kind === 'dwarvenMines' ? floorLevel() : null
  const find = (level, x, y) => level?.mineExcavations?.find(t => t.x === x && t.y === y && !t.removed)
  const blocksPathAt = (x, y) => find(activeLevel(), x, y)?.kind === 'exposed'
  const excavatedAt = (level, x, y) => !!level?.mineExcavations?.some(t =>
    t.x === x && t.y === y && t.removed && t.kind !== 'exposed')
  const inSight = (x, y) => currentZ === 0 || !!currentUndergroundFov()?.has(key(x, y))
  const adjacent = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1
  const doorFree = (level, x, y, margin = 4) => [level.mineUpstairs, level.mineDownstairs, level.mineCagePad]
    .filter(Boolean).every(p => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) > margin)

  function validateConfig() {
    const cfg = config()
    const bounds = (v, minimum, maximum) => Array.isArray(v) && v.length === 2 &&
      v.every(n => Number.isInteger(n)) && v[0] >= minimum && v[1] <= maximum && v[0] <= v[1]
    const validOpacity = n => Number.isFinite(n) && n >= 0 && n <= 1
    if (!cfg?.skill || !cfg.generation || !cfg.sound || !cfg.minerals || !cfg.lighting ||
      !Number.isInteger(cfg.skill.xpRequiredMultiplier) || cfg.skill.xpRequiredMultiplier < 1 ||
      !Array.isArray(cfg.lighting.fovDarknessByDistance) ||
      cfg.lighting.fovDarknessByDistance.length !== 6 ||
      !cfg.lighting.fovDarknessByDistance.every(validOpacity) ||
      !validOpacity(cfg.lighting.exploredDarkness) ||
      cfg.lighting.exploredDarkness < cfg.lighting.fovDarknessByDistance[5] ||
      !validOpacity(cfg.lighting.tileCenterOpacity) ||
      !validOpacity(cfg.lighting.tileMidOpacity) ||
      !validOpacity(cfg.lighting.tileTintStrength) ||
      !validOpacity(cfg.lighting.darknessReliefMidOpacity) ||
      !Number.isFinite(cfg.lighting.tileDarknessTailTiles) ||
      cfg.lighting.tileDarknessTailTiles <= 0 || cfg.lighting.tileDarknessTailTiles > 3 ||
      !validOpacity(cfg.lighting.tileBloomOpacity) ||
      !validOpacity(cfg.lighting.pulseOpacity) ||
      !validOpacity(cfg.lighting.embeddedRadiusScale) ||
      !validOpacity(cfg.lighting.embeddedOpacityScale) ||
      !Number.isFinite(cfg.lighting.tileMidpoint) ||
      cfg.lighting.tileMidpoint <= 0 || cfg.lighting.tileMidpoint >= 1 ||
      !Number.isFinite(cfg.lighting.tileBloomRadius) ||
      cfg.lighting.tileBloomRadius <= 0 || cfg.lighting.tileBloomRadius > 3 ||
      !Number.isFinite(cfg.lighting.tileRadiusPadding) ||
      cfg.lighting.tileRadiusPadding < 0 || cfg.lighting.tileRadiusPadding > 1 ||
      !Number.isInteger(cfg.lighting.tileFadeMargin) ||
      cfg.lighting.tileFadeMargin < 0 || cfg.lighting.tileFadeMargin > 2 ||
      !Number.isFinite(cfg.lighting.tileLightEdgeSoftness) ||
      cfg.lighting.tileLightEdgeSoftness <= 0 || cfg.lighting.tileLightEdgeSoftness > 1 ||
      !Number.isFinite(cfg.lighting.tileUnknownFogFadeTiles) ||
      cfg.lighting.tileUnknownFogFadeTiles <= 0 || cfg.lighting.tileUnknownFogFadeTiles > 3 ||
      !Number.isFinite(cfg.lighting.pulsePeriodMs) || cfg.lighting.pulsePeriodMs <= 0 ||
      !bounds(cfg.generation.pocketsPerFloor, 1, 30) ||
      !bounds(cfg.generation.openPocketsPerFloor, 1, 3) ||
      !bounds(cfg.generation.looseCracksPerFloor, 0, 100) ||
      !bounds(cfg.generation.waterReleaseTiles, 0, 10) ||
      cfg.skill.max !== 100 || cfg.skill.strikeMilestones?.length !== 5 ||
      cfg.skill.awarenessThresholds?.length !== 4 ||
      !Number.isFinite(cfg.generation.exposedWideCorridorChance) ||
      cfg.generation.exposedWideCorridorChance < 0 || cfg.generation.exposedWideCorridorChance > 1 ||
      !Number.isInteger(cfg.generation.exposedWideCorridorMinNeighbors) ||
      cfg.generation.exposedWideCorridorMinNeighbors < 4 ||
      cfg.generation.exposedWideCorridorMinNeighbors > 8 ||
      !Number.isInteger(cfg.generation.exposedWideCorridorSpacing) ||
      cfg.generation.exposedWideCorridorSpacing < 2 ||
      cfg.generation.exposedWideCorridorSpacing > 8 ||
      !Number.isInteger(cfg.generation.differentMineralSeparation) ||
      cfg.generation.differentMineralSeparation < 1 ||
      !Array.isArray(cfg.generation.pocketDepthBands) ||
      cfg.generation.pocketDepthBands.length < 2 ||
      cfg.generation.pocketDepthBands.some(b => !Number.isInteger(b.min) ||
        !Number.isInteger(b.max) || b.min < 1 || b.max < b.min ||
        !Number.isFinite(b.weight) || b.weight <= 0) ||
      !Number.isInteger(cfg.generation.pocketDepthFallbackRetries) ||
      cfg.generation.pocketDepthFallbackRetries < 0 ||
      !validOpacity(cfg.generation.deepRouteHardChance) ||
      !Number.isInteger(cfg.lighting.droppedRadiusReduction) ||
      cfg.lighting.droppedRadiusReduction < 0 ||
      !Number.isInteger(cfg.lighting.droppedMinimumRadius) ||
      cfg.lighting.droppedMinimumRadius < 1 ||
      !Number.isInteger(cfg.lighting.surfaceExit?.radius) ||
      cfg.lighting.surfaceExit.radius < 1 || cfg.lighting.surfaceExit.radius > 8 ||
      !validOpacity(cfg.lighting.surfaceExit.opacity) ||
      !validOpacity(cfg.lighting.surfaceExit.tileCenterOpacity) ||
      !validOpacity(cfg.lighting.surfaceExit.tileMidOpacity) ||
      !validOpacity(cfg.lighting.surfaceExit.tileBloomOpacity) ||
      !Number.isFinite(cfg.lighting.surfaceExit.tileBloomRadius) ||
      cfg.lighting.surfaceExit.tileBloomRadius <= 0 ||
      cfg.lighting.surfaceExit.tileBloomRadius > 3 ||
      !/^#[0-9a-f]{6}$/i.test(cfg.lighting.surfaceExit.color) ||
      cfg.generation.budgets?.length !== 5 ||
      !cfg.generation.budgets.every(b => bounds(b, 0, 100000)) ||
      Object.keys(cfg.minerals).length !== 7 ||
      Object.values(cfg.minerals).some(m => !Number.isFinite(m.price) || m.price <= 0 ||
        !Number.isFinite(m.radius) || m.radius < 0 || !['weak', 'hard', 'veryHard'].includes(m.hardness)))
      throw new Error('Invalid mining configuration in content/mining_config.json')
  }

  function chooseThreshold(kind) {
    const weights = config().skill.recognitionWeights[kind]
    const threshold = pickWeighted(weights.map((weight, i) => ({weight, i})), t => t.weight).i
    return config().skill.awarenessThresholds[threshold]
  }
  function mark(level, x, y, kind, attrs = {}) {
    if (level.mineExcavations.some(t => t.x === x && t.y === y && !t.removed)) return null
    const deposit = {x, y, kind, progress: 0, removed: false,
      threshold: chooseThreshold(kind === 'embedded' ? 'mineral' : 'crack'), ...attrs}
    level.mineExcavations.push(deposit)
    return deposit
  }
  function choosePocketType(floor) {
    const choices = Object.entries(config().generation.pocketTypes)
      .map(([type, weight]) => ({type, weight: weight * (floor > 1 && type === 'empty'
        ? config().generation.deeperEmptyWeightFactor : 1)}))
    const type = pickWeighted(choices, v => v.weight).type
    // The former cache band is now an ordinary empty chamber: Dwarven Mines
    // never generate chests, while the band's weight keeps worldgen layout and
    // the established seeded pocket distribution stable.
    return type === 'cache' ? 'empty' : type
  }
  function originalMineDistances(cm) {
    // Multi-source Chebyshev distance: a long route must actually reach far
    // from every original corridor, not just its chosen starting corridor.
    const dist = Array.from({length: MAP_H}, () => Array(MAP_W).fill(Infinity))
    const queue = []
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      if (!TILE[cm[y][x]]?.walk) continue
      dist[y][x] = 0
      queue.push({x, y})
    }
    for (let head = 0; head < queue.length; head++) {
      const {x, y} = queue[head], next = dist[y][x] + 1
      for (const [dx, dy] of DIRS8) {
        const xx = x + dx, yy = y + dy
        if (xx < 0 || yy < 0 || xx >= MAP_W || yy >= MAP_H || dist[yy][xx] <= next) continue
        dist[yy][xx] = next
        queue.push({x: xx, y: yy})
      }
    }
    return dist
  }
  function generatePocket(level, floor, originalFloor, originalDistance, preferred = false) {
    const cfg = config().generation, cm = level.map
    const candidates = []
    for (let y = 7; y < MAP_H - 7; y++) for (let x = 7; x < MAP_W - 7; x++) {
      if (!originalFloor.has(key(x, y)) || cm[y][x] !== 'cavefloor2' ||
        !doorFree(level, x, y, preferred ? 3 : cfg.minEntranceClearance)) continue
      if (preferred && Math.max(Math.abs(x - level.mineUpstairs.x), Math.abs(y - level.mineUpstairs.y)) > cfg.respiteTrainingDistance) continue
      candidates.push({x, y})
    }
    if (!candidates.length) return false
    const chosen = preferred ? cfg.pocketDepthBands[0] : pickWeighted(cfg.pocketDepthBands, b => b.weight)
    const bands = preferred ? [{min: 1, max: 1}] : [chosen,
      ...cfg.pocketDepthBands.filter(b => b.max < chosen.min).reverse()]
    for (const [index, band] of bands.entries()) for (let attempt = 0;
      attempt < (index ? cfg.pocketDepthFallbackRetries : cfg.pocketRetries); attempt++) {
      const start = pick(candidates), [dx, dy] = pick(dirs4)
      const depth = preferred ? 1 : randInt(band.min, band.max)
      const maxRadius = Math.floor((cfg.pocketMaxDiameter - 1) / 2)
      const rx = Math.min(maxRadius, randInt(...cfg.pocketRadiusX))
      const ry = Math.min(maxRadius, randInt(...cfg.pocketRadiusY))
      const cx = start.x + dx * ((dx ? rx : ry) + depth + 1)
      const cy = start.y + dy * ((dy ? ry : rx) + depth + 1)
      if (cx - rx < cfg.borderClearance || cy - ry < cfg.borderClearance ||
        cx + rx >= MAP_W - cfg.borderClearance || cy + ry >= MAP_H - cfg.borderClearance) continue
      const cells = [], trial = new Set()
      for (let yy = cy - ry; yy <= cy + ry; yy++) for (let xx = cx - rx; xx <= cx + rx; xx++) {
        const metric = ((xx - cx) / Math.max(1, rx)) ** 2 + ((yy - cy) / Math.max(1, ry)) ** 2
        if (metric > 1 + (rng() - 0.5) * cfg.pocketShapeJitter) continue
        cells.push({x: xx, y: yy})
        trial.add(key(xx, yy))
      }
      const route = Array.from({length: depth}, (_, i) => ({x: start.x + dx * (i + 1), y: start.y + dy * (i + 1)}))
      const entrance = route[0]
      const roomDoor = {x: start.x + (depth + 1) * dx, y: start.y + (depth + 1) * dy}
      if (!trial.has(key(roomDoor.x, roomDoor.y)) || !cells.length) continue
      if (!route.every((p, i) => cm[p.y]?.[p.x] === 'cavewall' &&
        doorFree(level, p.x, p.y, cfg.minEntranceClearance) &&
        !level.mineExcavations.some(t => Math.max(Math.abs(p.x - t.x), Math.abs(p.y - t.y)) <= 1) &&
        // Avoid hidden side entrances and corridors intersecting the seam.
        (i === 0 || originalDistance[p.y][p.x] >= Math.min(i + 1, 3)))) continue
      const clear = cells.every(p => cm[p.y][p.x] === 'cavewall' && doorFree(level, p.x, p.y, cfg.pocketSpacing) &&
        originalDistance[p.y][p.x] >= depth &&
        !level.mineExcavations.some(t => Math.max(Math.abs(p.x - t.x), Math.abs(p.y - t.y)) <= 2) &&
        DIRS8.every(([ax, ay]) => trial.has(key(p.x + ax, p.y + ay)) ||
          !TILE[cm[p.y + ay]?.[p.x + ax]]?.walk))
      if (!clear) continue
      const pocket = {id: level.minePockets.length + 1, type: preferred ? 'minerals' : choosePocketType(floor),
        cells, entrances: [entrance], approachDepth: depth}
      for (const p of cells) cm[p.y][p.x] = 'cavefloor2'
      level.mineFloorTiles += cells.length
      for (const p of route) mark(level, p.x, p.y, 'wall', {
        hardness: p === entrance || preferred || !chance(cfg.deepRouteHardChance) ? 'weak' : 'hard',
        ...(p === entrance && preferred ? {threshold: 0} : {}), pocketId: pocket.id})
      level.minePockets.push(pocket)
      // Additional approaches are short intentionally mineable chains. Deep
      // isolated rooms may have only their first approach; do not punch an
      // unguarded passage through solid walls to satisfy an entrance quota.
      const entranceRange = cells.length < cfg.sizeThresholds[0] ? cfg.pocketEntranceCounts.small :
        cells.length < cfg.sizeThresholds[1] ? cfg.pocketEntranceCounts.medium : cfg.pocketEntranceCounts.large
      const wanted = cells.length < cfg.sizeThresholds[0]
        ? 1 + (chance(cfg.secondApproachChance) ? 1 : 0)
        : randInt(...entranceRange)
      const approachCandidates = []
      for (const p of cells) for (const [ax, ay] of dirs4) {
        const outer = {x: p.x + ax, y: p.y + ay}
        if (trial.has(key(outer.x, outer.y)) || cm[outer.y]?.[outer.x] !== 'cavewall' ||
          !doorFree(level, outer.x, outer.y, cfg.minEntranceClearance)) continue
        for (let length = 1; length <= cfg.chainLength[1]; length++) {
          const route = Array.from({length}, (_, i) => ({x: outer.x + ax * i, y: outer.y + ay * i}))
          const beyond = {x: outer.x + ax * length, y: outer.y + ay * length}
          if (cm[beyond.y]?.[beyond.x] !== 'cavefloor2' || !route.every(c => cm[c.y]?.[c.x] === 'cavewall' &&
            doorFree(level, c.x, c.y, cfg.minEntranceClearance) && !level.mineExcavations.some(t => t.x === c.x && t.y === c.y))) continue
          if (route.some(c => Math.max(Math.abs(c.x - entrance.x), Math.abs(c.y - entrance.y)) < 3)) continue
          approachCandidates.push(route)
          break
        }
      }
      while (pocket.entrances.length < wanted && approachCandidates.length) {
        const i = randInt(0, approachCandidates.length - 1), route = approachCandidates.splice(i, 1)[0]
        if (route.some(c => level.mineExcavations.some(t => t.x === c.x && t.y === c.y))) continue
        for (const c of route) mark(level, c.x, c.y, 'wall', {
          hardness: route.length > 2 || chance(cfg.hardShortApproachChance) ? 'hard' : 'weak',
          pocketId: pocket.id})
        pocket.entrances.push(route[0])
      }
      return true
    }
    return false
  }

  function connectOccasionalPockets(level) {
    const cfg = config().generation, pockets = level.minePockets
    for (let i = 0; i < pockets.length; i++) for (let j = i + 1; j < pockets.length; j++) {
      if (pockets[i].type === 'water' || pockets[j].type === 'water' ||
        !chance(cfg.interPocketLinkChance)) continue
      const routes = []
      for (const a of pockets[i].cells) for (const b of pockets[j].cells) {
        if (a.x !== b.x && a.y !== b.y) continue
        const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y)
        const gap = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) - 1
        if (gap < 1 || gap > cfg.chainLength[1]) continue
        const route = Array.from({length: gap}, (_, n) => ({x: a.x + dx * (n + 1), y: a.y + dy * (n + 1)}))
        if (route.every(p => level.map[p.y]?.[p.x] === 'cavewall' &&
          !level.mineExcavations.some(t => t.x === p.x && t.y === p.y))) routes.push(route)
      }
      if (!routes.length) continue
      const route = pick(routes)
      for (const p of route) mark(level, p.x, p.y, 'wall', {hardness: 'hard', pocketId: pockets[j].id})
      pockets[i].entrances.push(route[0])
      pockets[j].entrances.push(route[route.length - 1])
    }
  }

  function openExistingPockets(level, isRespite) {
    const candidates = []
    const exposed = new Set(level.mineExcavations.filter(t => t.kind === 'exposed')
      .map(t => key(t.x, t.y)))
    for (const pocket of level.minePockets.slice(isRespite ? 1 : 0)) {
      if (pocket.type === 'water') continue
      const entrance = pocket.entrances[0]
      for (const [dx, dy] of dirs4) {
        const route = Array.from({length: pocket.approachDepth}, (_, i) =>
          ({x:entrance.x+dx*i, y:entrance.y+dy*i}))
        if (level.map[entrance.y-dy]?.[entrance.x-dx] !== 'cavefloor2' ||
            !pocket.cells.some(p => p.x === entrance.x+dx*pocket.approachDepth &&
              p.y === entrance.y+dy*pocket.approachDepth)) continue
        if (!route.every(p => level.mineExcavations.some(t => t.x === p.x && t.y === p.y &&
            t.kind === 'wall' && t.pocketId === pocket.id))) continue
        // An exposed crystal can completely plug the pocket's throat. Only
        // pre-open chambers whose unoccupied floor can be reached from the
        // breached entrance; other chambers remain discoverable by mining.
        const pocketFloor = new Set(pocket.cells.filter(p => !exposed.has(key(p.x,p.y)))
          .map(p => key(p.x,p.y)))
        const inside = {x:entrance.x+dx*pocket.approachDepth,
          y:entrance.y+dy*pocket.approachDepth}
        const start = key(inside.x,inside.y)
        if (!pocketFloor.has(start)) continue
        const visited = new Set([start]), queue = [inside]
        for (let i = 0; i < queue.length; i++) for (const [xx,yy] of DIRS8) {
          const next = {x:queue[i].x+xx,y:queue[i].y+yy}
          const k = key(next.x,next.y)
          if (!pocketFloor.has(k) || visited.has(k)) continue
          visited.add(k)
          queue.push(next)
        }
        if (visited.size !== pocketFloor.size) continue
        candidates.push(route)
        break
      }
    }
    const count = Math.min(candidates.length, randInt(...config().generation.openPocketsPerFloor))
    for (let n = 0; n < count; n++) {
      const route = candidates.splice(randInt(0, candidates.length - 1), 1)[0]
      const opened = new Set(route.map(p => key(p.x, p.y)))
      for (const p of route) level.map[p.y][p.x] = 'cavefloor2'
      level.mineFloorTiles += route.length
      level.mineExcavations = level.mineExcavations.filter(t => !opened.has(key(t.x, t.y)))
    }
  }

  function addLooseCracks(level) {
    const pocketCells = new Set(level.minePockets.flatMap(p => p.cells.map(c => key(c.x,c.y))))
    const candidates = []
    for (let y = 5; y < MAP_H - 5; y++) for (let x = 5; x < MAP_W - 5; x++) {
      if (level.map[y][x] !== 'cavewall' || find(level,x,y) || !doorFree(level,x,y,4)) continue
      if (!dirs4.some(([dx,dy]) => level.map[y+dy]?.[x+dx] === 'cavefloor2' &&
        !pocketCells.has(key(x+dx,y+dy)))) continue
      if (DIRS8.some(([dx,dy]) => pocketCells.has(key(x+dx,y+dy)))) continue
      candidates.push({x,y})
    }
    const count = Math.min(candidates.length,randInt(...config().generation.looseCracksPerFloor))
    for (let n = 0; n < count; n++) {
      const p = candidates.splice(randInt(0,candidates.length-1),1)[0]
      mark(level,p.x,p.y,'wall',{hardness:chance(0.8)?'weak':'hard'})
    }
  }

  function generateMinerals(level, floor) {
    const cfg = config().generation, cm = level.map
    const [minimum, maximum] = cfg.budgets[Math.min(floor - 1, cfg.budgets.length - 1)]
    const budget = randInt(minimum, maximum)
    const used = new Set(level.mineExcavations.map(t => key(t.x, t.y)))
    const pocketTiles = new Set(level.minePockets.flatMap(p => p.cells.map(c => key(c.x, c.y))))
    const fertile = new Set(level.minePockets.filter(p => ['minerals', 'precious', 'geode'].includes(p.type))
      .flatMap(p => p.cells.map(c => key(c.x, c.y))))
    const corridorWalls = [], pocketWalls = [], safeExposedCorridorWalls = [], wideCorridorFloors = []
    const pocketCells = [...pocketTiles].map(k => {
      const [x, y] = k.split(',').map(Number)
      return {x, y}
    })
    const fertileFloor = [...fertile].map(k => {
      const [x, y] = k.split(',').map(Number)
      return {x, y}
    })
    const safeWideCorridorTile = (x, y) => {
      if (cm[y]?.[x] !== 'cavefloor2' || pocketTiles.has(key(x, y)) ||
          !doorFree(level, x, y, cfg.minEntranceClearance)) return false
      const neighbours = DIRS8.map(([dx, dy]) => ({x: x + dx, y: y + dy}))
        .filter(p => cm[p.y]?.[p.x] === 'cavefloor2')
      if (neighbours.length < cfg.exposedWideCorridorMinNeighbors) return false
      // A crystal occupies its tile until extracted. Every neighbouring open
      // tile must still have a four-direction route around it: enemy movement
      // cannot squeeze diagonally through the corners of a crystal.
      const orthogonals = dirs4.map(([dx, dy]) => ({x: x + dx, y: y + dy}))
        .filter(p => cm[p.y]?.[p.x] === 'cavefloor2')
      if (!orthogonals.length) return false
      const visited = new Set([key(orthogonals[0].x, orthogonals[0].y)])
      const queue = [orthogonals[0]]
      for (let i = 0; i < queue.length; i++) for (const [dx, dy] of dirs4) {
        const xx = queue[i].x + dx, yy = queue[i].y + dy, k = key(xx, yy)
        if (Math.abs(xx - x) > 1 || Math.abs(yy - y) > 1 || visited.has(k) ||
            cm[yy]?.[xx] !== 'cavefloor2') continue
        visited.add(k)
        queue.push({x: xx, y: yy})
      }
      return orthogonals.every(p => visited.has(key(p.x, p.y)))
    }
    for (let y = 4; y < MAP_H - 4; y++) for (let x = 4; x < MAP_W - 4; x++) {
      if (safeWideCorridorTile(x, y) && !used.has(key(x, y))) wideCorridorFloors.push({x, y})
      if (cm[y][x] !== 'cavewall' || used.has(key(x, y)) || !doorFree(level, x, y, cfg.minEntranceClearance)) continue
      const neighbours = dirs4.map(([dx, dy]) => ({x: x + dx, y: y + dy}))
        .filter(p => cm[p.y]?.[p.x] === 'cavefloor2')
      if (neighbours.some(p => !pocketTiles.has(key(p.x, p.y)))) {
        corridorWalls.push({x, y})
        if (!pocketCells.some(p => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= cfg.exposedPocketClearance))
          safeExposedCorridorWalls.push({x, y})
      }
      if (neighbours.some(p => fertile.has(key(p.x, p.y)))) pocketWalls.push({x, y})
    }
    let earned = 0, deposits = 0, attempts = 0
    // Nearby formations can be part of the same mineral vein, but different
    // minerals always have space between them, including across pocket edges.
    const compatible = (p, mineral) => level.mineExcavations.every(t => !t.mineral || t.mineral === mineral ||
      Math.max(Math.abs(t.x - p.x), Math.abs(t.y - p.y)) >= cfg.differentMineralSeparation)
    const wideFloorKeys = new Set(wideCorridorFloors.map(p => key(p.x, p.y)))
    const placedFloorCrystals = []
    const available = pool => pool.filter(p => !used.has(key(p.x, p.y)) &&
      (!wideFloorKeys.has(key(p.x, p.y)) || placedFloorCrystals.every(q =>
        Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) >= cfg.exposedWideCorridorSpacing)))
    // A floor crystal must not become the only four-direction link between
    // rooms. Local bypass checks cannot catch every generated seam, so also
    // reject any floor candidate whose removal splits the stair's component.
    const floorReachableFromStairs = (blockX, blockY) => {
      const exposed = new Set(level.mineExcavations.filter(t =>
        !t.removed && t.kind === 'exposed').map(t => key(t.x, t.y)))
      const start = level.mineUpstairs
      const seen = new Set([key(start.x, start.y)]), queue = [start]
      for (let i = 0; i < queue.length; i++) for (const [dx, dy] of dirs4) {
        const x = queue[i].x + dx, y = queue[i].y + dy, k = key(x, y)
        if (seen.has(k) || exposed.has(k) || (x === blockX && y === blockY) ||
            !TILE[cm[y]?.[x]]?.walk) continue
        seen.add(k)
        queue.push({x, y})
      }
      return seen
    }
    const exposedDisconnects = (x, y) => {
      if (cm[y][x] !== 'cavefloor2') return false
      const before = floorReachableFromStairs(-1, -1)
      return floorReachableFromStairs(x, y).size < before.size - 1
    }
    // A geode is an actual visible cluster, not just a label on an empty
    // cavity. All guaranteed pocket gems draw from the *same* floor budget.
    for (const pocket of level.minePockets) {
      const promised = pocket.type === 'geode' ? randInt(...cfg.geodeCrystals) :
        ['minerals', 'precious'].includes(pocket.type) ? 1 : 0
      if (!promised) continue
      const cells = pocket.cells.filter(p => cm[p.y]?.[p.x] === 'cavefloor2' && !used.has(key(p.x, p.y)))
      let pocketMineral = null
      for (let i = 0; i < promised && cells.length && deposits < cfg.maxDepositsPerFloor; i++) {
        const affordable = (pocketMineral ? [pocketMineral] : types()).filter(t =>
          config().minerals[t].price + earned <= budget &&
          (pocket.type !== 'precious' || config().minerals[t].tier !== 'common') &&
          cells.some(p => compatible(p, t)))
        if (!affordable.length) break
        const mineral = pickWeighted(affordable, t => config().minerals[t].weight)
        pocketMineral = mineral
        const availableCells = cells.filter(p =>
          compatible(p, mineral) && !exposedDisconnects(p.x, p.y))
        if (!availableCells.length) break
        const spot = pick(availableCells)
        cells.splice(cells.indexOf(spot), 1)
        if (!mark(level, spot.x, spot.y, 'exposed', {mineral,
          hardness: config().minerals[mineral].hardness, threshold: 0})) continue
        used.add(key(spot.x, spot.y))
        earned += config().minerals[mineral].price
        deposits++
      }
    }
    while (earned + config().minerals.quartz.price <= budget && deposits < cfg.maxDepositsPerFloor && attempts++ < cfg.veinPlacementAttempts) {
      const remaining = budget - earned
      const minerals = types().filter(t => config().minerals[t].price <= remaining)
      if (!minerals.length) break
      const mineral = pickWeighted(minerals, t => {
        const type = config().minerals[t]
        return type.weight * (type.tier === 'common' ? 1 : 1 + (floor - 1) * cfg.preciousPoolBonusPerFloor)
      })
      const val = config().minerals[mineral].price
      const wantExposed = chance(cfg.exposedDepositChance)
      const pocketPreference = chance(0.5)
      const corridorExposed = chance(cfg.exposedWideCorridorChance)
        ? wideCorridorFloors : safeExposedCorridorWalls
      const otherCorridorExposed = corridorExposed === wideCorridorFloors
        ? safeExposedCorridorWalls : wideCorridorFloors
      let candidates = (wantExposed
        ? (pocketPreference ? fertileFloor : corridorExposed)
        : (pocketPreference ? pocketWalls : corridorWalls))
      candidates = available(candidates).filter(p => compatible(p, mineral))
      if (!candidates.length) candidates = available(wantExposed
        ? (pocketPreference ? corridorExposed : fertileFloor)
        : (pocketPreference ? corridorWalls : pocketWalls)).filter(p => compatible(p, mineral))
      if (!candidates.length && wantExposed)
        candidates = available(otherCorridorExposed).filter(p => compatible(p, mineral))
      if (!candidates.length) continue
      let start = null
      while (candidates.length) {
        const chosen = pick(candidates)
        if (!wantExposed || !exposedDisconnects(chosen.x, chosen.y)) {
          start = chosen
          break
        }
        candidates = candidates.filter(p => p.x !== chosen.x || p.y !== chosen.y)
      }
      if (!start) continue
      const veinCount = wantExposed ? 1 : randInt(...cfg.veinLength)
      const existingFloor = cm[start.y][start.x] === 'cavefloor2'
      const vein = [start]
      for (let n = 1; n < veinCount && deposits + vein.length < cfg.maxDepositsPerFloor; n++) {
        const neighbours = dirs4.map(([dx, dy]) => ({x: vein[vein.length - 1].x + dx, y: vein[vein.length - 1].y + dy}))
          .filter(p => cm[p.y]?.[p.x] === 'cavewall' && !used.has(key(p.x, p.y)) &&
            !vein.some(c => c.x === p.x && c.y === p.y) &&
            doorFree(level, p.x, p.y, cfg.minEntranceClearance) && compatible(p, mineral))
        if (!neighbours.length) break
        vein.push(pick(neighbours))
      }
      for (const p of vein) {
        if (earned + val > budget) break
        if (wantExposed && !existingFloor && level.mineDownstairs) {
          cm[p.y][p.x] = 'cavefloor2'
          const route = dungeonWalkDistances(cm, level.mineUpstairs)
            .get(key(level.mineDownstairs.x, level.mineDownstairs.y))
          cm[p.y][p.x] = 'cavewall'
          if ((route ?? Infinity) < minePackageConfig().layout.minStairWalkingDistance) continue
        }
        used.add(key(p.x, p.y))
        if (wantExposed && !existingFloor) cm[p.y][p.x] = 'cavefloor2' // corridor alcove, never the passage
        mark(level, p.x, p.y, wantExposed ? 'exposed' : 'embedded', {
          mineral, hardness: config().minerals[mineral].hardness,
          threshold: wantExposed ? 0 : chooseThreshold('mineral')
        })
        if (wantExposed && wideFloorKeys.has(key(p.x, p.y))) placedFloorCrystals.push(p)
        if (wantExposed && !existingFloor) level.mineFloorTiles++
        earned += val; deposits++
      }
    }
    // A random target near the bottom of its range can leave less than one
    // Quartz of unused value. Do not let that roundoff undershoot the agreed
    // floor minimum; spend a small extra amount from the same floor budget.
    while (earned < minimum && deposits < cfg.maxDepositsPerFloor) {
      const replacement = types().sort((a, b) => config().minerals[a].price - config().minerals[b].price)
        .find(t => earned + config().minerals[t].price <= maximum &&
          corridorWalls.some(p => !used.has(key(p.x, p.y)) && compatible(p, t)))
      if (!replacement) break
      const spaces = corridorWalls.filter(p => !used.has(key(p.x, p.y)) && compatible(p, replacement))
      const p = pick(spaces)
      used.add(key(p.x, p.y))
      mark(level, p.x, p.y, 'embedded', {mineral: replacement,
        hardness: config().minerals[replacement].hardness})
      earned += config().minerals[replacement].price
      deposits++
    }
    level.mineMineralValue = earned
    level.mineMineralBudget = Math.max(budget, earned)
  }

  function generate(levels) {
    for (let i = 0; i < levels.length; i++) {
      const level = levels[i]
      level.mineExcavations = []
      level.minePockets = []
      const originalFloor = new Set()
      for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
        if (level.map[y][x] === 'cavefloor2') originalFloor.add(key(x, y))
      }
      const originalDistance = originalMineDistances(level.map)
      // The first seam is conspicuous, cheap and off the mandatory route.
      if (i === 0) generatePocket(level, 1, originalFloor, originalDistance, true)
      const count = randInt(...config().generation.pocketsPerFloor)
      for (let j = level.minePockets.length; j < count; j++)
        generatePocket(level, i + 1, originalFloor, originalDistance)
      connectOccasionalPockets(level)
      generateMinerals(level, i + 1)
      openExistingPockets(level, i === 0)
      addLooseCracks(level)
    }
  }

  function spawnNests(level, z, floor) {
    const cfg = config().generation
    const poolNames = floor === 1 ? minePackageConfig().encounters.respiteSpecies :
      minePackageConfig().encounters.groups[['early', 'middle', 'late'][Math.min(floor - 2, 2)]]
    const roster = poolNames.map(n => ENEMY_TEMPLATE_BY_NAME[n])
      .filter(t => t && !t.humanoid && t.name !== 'Xibal')
    for (const pocket of level.minePockets || []) {
      if (pocket.type !== 'nest' || !roster.length) continue
      const spots = pocket.cells.filter(p => level.map[p.y]?.[p.x] === 'cavefloor2' &&
        !enemies.some(e => e.alive && e.level === z && e.x === p.x && e.y === p.y))
      const amount = Math.min(spots.length, randInt(...cfg.nestSize))
      const tmpl = pickWeighted(roster, t => t.rarity ?? 1)
      for (let i = 0; i < amount; i++) {
        const spot = spots.splice(randInt(0, spots.length - 1), 1)[0]
        const concealed = tmpl.abilities?.includes('wallAmbush') &&
          enemyWallAmbushWallAt(level.map, spot.x, spot.y)
        addEnemy({name: tmpl.name, baseName: tmpl.name, tier: tmpl.tier, level: z,
          levelKind: 'chain', caveIndex: -1, hp: tmpl.hp, maxHp: tmpl.hp,
          atk: tmpl.atk, def: tmpl.def, spd: tmpl.spd, grace: tmpl.grace,
          abilities: [...tmpl.abilities], humanoid: false, aggro: tmpl.aggro,
          x: spot.x, y: spot.y, homeX: spot.x, homeY: spot.y,
          homeTileType: 'cavefloor2', alive: true, prefix: null, equipment: null,
          wallAmbushHidden: !!concealed,
          wallAmbushSpent: tmpl.abilities?.includes('wallAmbush') && !concealed})
      }
    }
  }

  function visible(deposit, x = deposit.x, y = deposit.y) {
    if (deposit.removed || !inSight(x, y)) return false
    const skill = ArtifactWayfaring.effectiveMining()
    if (skill < deposit.threshold) return false
    const thresholds = config().skill.awarenessThresholds
    let tier = 0
    for (let i = 0; i < thresholds.length; i++) if (skill >= thresholds[i]) tier = i
    const maxDistance = config().skill.discoveryRadius[tier]
    // Obvious mineral formations stay visible with normal FOV; fine clues
    // require proximity even when the wall is visible in the distance.
    return deposit.threshold === 0 || Math.max(Math.abs(player.x - x), Math.abs(player.y - y)) <= maxDistance
  }

  function clue(level, x, y) {
    const t = find(level, x, y)
    return t && visible(t) ? t : null
  }

  function canTarget(x, y) {
    // Reinforced maze masonry is immutable even when struck from a neighboring cave.
    if (TowerMaze.isProtectedWall(currentZ, x, y)) return false
    if (map[y]?.[x] === 'boulder') return true
    const level = activeLevel()
    if (!level) return false
    // God mode already permits walking through walls. Do not intercept a
    // movement into ordinary solid rock as a futile mining attempt.
    if (player.godMode && map[y]?.[x] === 'cavewall' && !find(level, x, y)) return false
    return map[y]?.[x] === 'cavewall' || find(level, x, y)?.kind === 'exposed'
  }

  function cost(hardness, mining = ArtifactWayfaring.effectiveMining()) {
    const steps = config().skill.strikes[hardness]
    const rank = config().skill.strikeMilestones.reduce((current, threshold, i) =>
      mining >= threshold ? i : current, 0)
    return steps[rank]
  }

  function grantXp(amount, surface = false) {
    const cfg = config().skill, scale = cfg.surfaceFractionScale
    if (surface) {
      player.minedSurfaceStones++
      amount = player.minedSurfaceStones <= cfg.surfaceFullXpCount ? scale :
        Math.floor(scale / player.minedSurfaceStones)
    } else amount *= scale
    player.miningXpUnits += amount
    let improved = false
    while (player.mining < cfg.max && player.miningXpUnits >=
      (1 + Math.floor(player.mining / cfg.experienceDivisor)) * cfg.xpRequiredMultiplier * scale) {
      player.miningXpUnits -= (1 + Math.floor(player.mining / cfg.experienceDivisor)) * cfg.xpRequiredMultiplier * scale
      player.mining++
      improved = true
    }
    if (improved) log(`Mining improves to ${player.mining}.`, 'good')
  }

  function flood(level, deposit) {
    const pocket = level.minePockets?.find(p => p.id === deposit.pocketId && p.type === 'water')
    if (!pocket || pocket.released) return
    // Opening an outer link of a multi-wall approach is not yet a breach into
    // the chamber. Water escapes only when the last rock touches its interior.
    if (!pocket.cells.some(p => adjacent(p, deposit))) return
    pocket.released = true
    const limit = randInt(...config().generation.waterReleaseTiles)
    const targets = pocket.cells.filter(p => level.map[p.y]?.[p.x] === 'cavefloor2' &&
      !level.mineExcavations.some(d => d.x === p.x && d.y === p.y && !d.removed))
    targets.sort((a, b) => Math.abs(a.x - deposit.x) + Math.abs(a.y - deposit.y) -
      (Math.abs(b.x - deposit.x) + Math.abs(b.y - deposit.y)) || a.y - b.y || a.x - b.x)
    const flooded = targets.slice(0, limit)
    for (const p of flooded) level.map[p.y][p.x] = 'water'
    log('Water seeps from the broken rock and fills the nearby hollow!', 'bad')
    return flooded
  }

  function strike(x, y) {
    if (!canTarget(x, y)) return false
    // A swimmer cannot brace a pickaxe against rock. Rivers also have no
    // solid footing; frozen water is terrain rather than open water.
    if (['water', 'river'].includes(map[player.y]?.[player.x])) {
      log('You cannot mine while standing in water.', 'info')
      return 'warn'
    }
    if (!player.inventory.some(i => i.kind === 'pickaxe')) {
      log('You need a Pickaxe to mine stone and crystals.', 'info')
      return 'warn'
    }
    const level = activeLevel(), target = level ? find(level, x, y) : null
    const conjuredStone = ArtifactGeomancy.temporaryAt(x,y)
    const naturalStone = map[y]?.[x]==='boulder' && !conjuredStone
    const ordinaryStone = !!conjuredStone || naturalStone
    let extractedMineral = false
    let brokenOrdinaryMineWall = false
    const keyTarget = `${currentZ}:${x},${y}`
    if (!player.miningTutorialSeen) {
      player.miningTutorialSeen = true
      player.miningArmedTarget = keyTarget
      log('Strike again to mine this stone. Each blow takes a turn and may attract monsters.', 'info')
      return 'warn'
    }
    player.miningArmedTarget = null
    const valid = ordinaryStone || !!target
    const hardness = ordinaryStone ? 'weak' : target?.hardness || 'hard'
    const surfaceKey = currentZ===0 ? key(x,y) : `${currentZ}:${key(x,y)}`
    if (!valid) {
      log('Your pickaxe rings against solid rock. There is no opening here.', 'info')
    } else {
      const progress = conjuredStone ? conjuredStone.progress : naturalStone ?
        (miningSurfaceProgress[surfaceKey] || 0) : target.progress
      if (conjuredStone) conjuredStone.progress++
      else if (naturalStone) miningSurfaceProgress[surfaceKey] = progress + 1
      else target.progress++
      if (progress + 1 >= cost(hardness)) {
        const strainCfg = config().skill.strain
        const strain = Math.max(0, strainCfg[hardness] -
          Math.floor(ArtifactWayfaring.effectiveMining() / strainCfg.skillReductionEvery) * strainCfg.skillReductionAmount)
        if (strain > 0 && player.hp <= strain) {
          if (conjuredStone) conjuredStone.progress = progress
          else if (naturalStone) miningSurfaceProgress[surfaceKey] = progress
          else target.progress = progress
          log('You are too exhausted to finish mining this rock safely.', 'bad')
          return 'warn'
        }
        artifactLosePlayerHp(strain,{cost:true})
        if (strain) log(`The work strains you for ${strain} HP.`, 'bad')
        if (conjuredStone) {
          // Summoned obstacles are not geological deposits. Mining does not
          // award skill XP, minerals or Flint from player-created rocks.
          if (!ArtifactGeomancy.removeTemporaryAt(x,y)) return 'warn'
          log('You break apart the summoned boulder.', 'good')
        } else if (naturalStone) {
          const underlayKey=tileUnderlayKey(x,y,currentZ)
          const underlay=currentZ===0 && surfaceSwampRockAt(x,y)
            ? 'swamp' : tileUnderlays[underlayKey]
          if (!TILE[underlay]?.walk || !mutateGeomancyTile(
              {x,y,z:currentZ,levelKind:currentLevelKind()},'boulder',underlay)) return 'warn'
          delete tileUnderlays[underlayKey]
          if (currentZ===0 && underlay==='swamp') grasslandTrees.delete(key(x,y))
          delete miningSurfaceProgress[surfaceKey]
          grantXp(0,true)
          log('You clear the boulder.', 'good')
          if (Campfires.findFlint(0.025)) playLootSound('fallback')
        } else {
          target.removed = true
          if (target.kind !== 'exposed') map[y][x] = 'cavefloor2'
          if (target.mineral) {
            receiveLootItem(target.mineral)
            const mineral = config().minerals[target.mineral]
            grantXp(config().skill.xp[mineral.tier])
            log(`You extract ${mineral.name}.`, 'loot')
            extractedMineral = true
          } else {
            grantXp(config().skill.xp[hardness])
            log('The cracked wall gives way.', 'good')
            brokenOrdinaryMineWall = target.kind === 'wall'
          }
          const flooded = flood(level, target) || []
          repaintMinimapTiles([{x,y}, ...flooded])
        }
        player.miningArmedTarget = null
        invalidateUndergroundFov()
      } else log('Your pickaxe chips the stone.', 'info')
    }
    // Rules resolve before enemy movement. Animations never change results.
    sound(x, y, target)
    playLootSound('pickaxe')
    // The action has committed and nearby enemies have already heard it.
    // New adaptive ambushers cannot act until the next player response.
    if (extractedMineral) AdaptivePlayerTrolling.onMineMineralExtracted(x, y)
    if (brokenOrdinaryMineWall) AdaptivePlayerTrolling.onMineWallBroken()
    return 'strike'
  }

  function emitNoise(x,y,{radius,size=1,steps,source,hearing,investigationChance,
      persistent=false,sourceEnemyId=null,excludeEnemyId=null}) {
    const farX=x+size-1, farY=y+size-1
    for (const e of enemies) {
      if (excludeEnemyId !== null && e.id === excludeEnemyId) continue
      if (!e.alive || !presentOnCurrentLevel(e) || enemyIsPassive(e)) continue
      const dx=Math.max(0,x-e.x,e.x-farX), dy=Math.max(0,y-e.y,e.y-farY)
      const distanceSq=dx*dx+dy*dy
      if (distanceSq>radius*radius || (hearing && !chance(hearing(e,Math.sqrt(distanceSq))))) continue
      if (source !== 'false_alarm') alarmEnemy(e)
      else wakeSleepingEnemy(e)
      if (investigationChance !== undefined && !chance(investigationChance)) continue
      e.miningInvestigation={x,y,steps:randInt(...steps),sourceZ:currentZ,announced:false,
        ...(source ? {source} : {}), ...(persistent ? {persistent:true} : {}),
        ...(sourceEnemyId !== null ? {sourceEnemyId} : {}),
        ...(size>1 ? {size,sourceLevelKind:currentLevelKind()} : {})}
    }
  }

  function sound(x, y, deposit) {
    const cfg = config().sound
    emitNoise(x,y,{radius:cfg.radius,steps:cfg.investigationSteps,investigationChance:cfg.investigationChance,
      hearing(e,d) {
        let chanceToHear=Math.max(cfg.minimumHearingChance,cfg.maximumHearingChance*(1-d/cfg.radius)**2)
        if (enemyHasAbility(e,'blind')) chanceToHear*=cfg.blindMultiplier
        if (deposit?.mineral && config().minerals[deposit.mineral].tier==='rare') chanceToHear*=cfg.rareMineralLoudness
        return Math.min(cfg.maximumHearingChance,chanceToHear)
      }})
    if (currentZ < 0 && turnCount - miningLastEchoTurn >= cfg.ambientMessageCooldown && chance(cfg.ambientMessageChance)) {
      miningLastEchoTurn = turnCount
      log('Your blows echo through the shafts. Hopefully nothing heard.', 'info')
    }
  }

  function investigate(e) {
    const job = e.miningInvestigation
    if (!job || job.sourceZ !== currentZ ||
        (job.sourceLevelKind && job.sourceLevelKind !== currentLevelKind())) return false
    const persistent = job.persistent === true
    if (!persistent && job.steps <= 0) return false
    // A scream follows the player's current position instead of the point
    // where it was first heard. Other noise jobs retain their fixed target and
    // finite investigation budget.
    const targetX = job.source === 'noisy' ? player.x : job.x
    const targetY = job.source === 'noisy' ? player.y : job.y
    // A point-source investigation ends next to the obstacle. An area
    // investigation uses whichever cell of the square is reachable first.
    const reached = job.size===2
      ? (x,y)=>x>=job.x && x<=job.x+1 && y>=job.y && y<=job.y+1
      : (x,y)=>Math.max(Math.abs(x-targetX),Math.abs(y-targetY))<=1
    if (reached(e.x,e.y)) {e.miningInvestigation = null; return false}
    let step = null
    if (job.source === 'noisy') {
      // Open ground needs no search: take the first legal step that reduces the
      // Chebyshev distance. Only obstacles pay for the bounded pursuit BFS.
      const current = Math.max(Math.abs(player.x - e.x), Math.abs(player.y - e.y))
      for (const [dx, dy] of DIRS8) {
        const nx = e.x + dx, ny = e.y + dy
        if (Math.max(Math.abs(player.x - nx), Math.abs(player.y - ny)) >= current ||
            !enemyTileOpen(e, nx, ny)) continue
        step = {x:nx, y:ny}
        break
      }
      // A scream follows the live player just like ordinary pursuit. Reuse the
      // pursuit pathfinder when a wall, creature or other obstacle blocks the
      // direct step; its bounded typed-array BFS is much cheaper than a
      // full-radius object/Set search for every listener on a crowded floor.
      if (!step) step = enemyFindStep(e, true)
    } else {
      // Local BFS uses the ordinary traversability and occupancy rules. This
      // provides one legal step, not a teleport or an offscreen instant move.
      const queue = [{x: e.x, y: e.y, first: null}]
      const seen = new Set([key(e.x, e.y)])
      const bound = Math.ceil(config().sound.radius)
      for (let head = 0; head < queue.length && !step && head < bound * bound * 4; head++) {
        const cell = queue[head]
        for (const [dx, dy] of DIRS8) {
          const nx = cell.x + dx, ny = cell.y + dy, k = key(nx, ny)
          if (seen.has(k) || Math.max(Math.abs(nx - e.x), Math.abs(ny - e.y)) > bound ||
            !enemyTileOpen(e, nx, ny)) continue
          seen.add(k)
          const first = cell.first || {x: nx, y: ny}
          if (reached(nx,ny)) {step = first; break}
          queue.push({x: nx, y: ny, first})
        }
      }
    }
    if (!step) {e.miningInvestigation = null; return false}
    const fromX = e.x, fromY = e.y
    if (enemyOpenDoorInsteadOfMove(e, step.x, step.y)) {
      if (!persistent && job.source !== 'false_alarm') job.steps--
      return true
    }
    occupied.delete(key(fromX, fromY))
    e.x = step.x; e.y = step.y
    occupied.add(key(e.x, e.y))
    finishEnemyMove(e, fromX, fromY)
    if (!persistent) job.steps--
    if (!job.announced && enemyIsVisibleOnMainView(e)) {
      const sound = job.source==='false_alarm' ? 'the false alarm' : job.source==='fire' ? 'your fire' :
        job.source==='noisy' ? 'the scream' : 'your mining'
      log(`The ${e.name} approaches, drawn by ${sound}!`, 'bad')
      job.announced = true
    }
    if (!persistent && !job.steps) e.miningInvestigation = null
    return true
  }

  function lightInfo(deposit) {
    if (deposit.kind === 'dwarven-wall-torch') return config().lighting.fortTorch
    if (Campfires.isFire(deposit) && Campfires.burning(deposit)) return {radius:3,opacity:1,color:'#ffae55',pulse:false}
    if (deposit.kind === 'surfaceExit') {
      const daylight = config().lighting.surfaceExit
      return {radius: daylight.radius, opacity: daylight.opacity,
        color: daylight.color, pulse: false}
    }
    if (deposit.removed || !deposit.mineral) return null
    const radius = config().minerals[deposit.mineral]?.radius
    if (!radius) return null
    if (deposit.kind === 'exposed') return {radius, opacity: 1}
    if (deposit.kind === 'dropped') return {
      radius: Math.max(config().lighting.droppedMinimumRadius,
        radius - config().lighting.droppedRadiusReduction), opacity: 1
    }
    // Only plainly visible crystals protruding from the wall glow. A secret
    // ore seam does not give away its presence with an unexplained light.
    if (deposit.kind === 'embedded' && deposit.threshold === 0) return {
      radius: Math.max(1, Math.round(radius * config().lighting.embeddedRadiusScale)),
      opacity: config().lighting.embeddedOpacityScale
    }
    return null
  }

  function lightSources(levelGround, levelDecorations) {
    if (currentZ >= 0) return []
    const natural = activeLevel()?.mineExcavations || []
    const carriedOntoFloor = [], fires = []
    for (const g of levelGround ?? groundItems.filter(onCurrentLevel)) {
      if (isMineralKind(g.kind)) carriedOntoFloor.push({x:g.x,y:g.y,kind:'dropped',mineral:g.kind,removed:false})
      if (Campfires.isFire(g) && Campfires.burning(g)) fires.push(g)
    }
    // Surface daylight enters ordinary caves through their actual z:-1 exits.
    // Their coordinates already live in the persisted cave descriptors.
    const exits = [], seen = new Set()
    if (currentZ === -1) for (const cave of caves) for (const entrance of cave.entrances || [cave]) {
      const position = key(entrance.x, entrance.y)
      if (seen.has(position) || map[entrance.y]?.[entrance.x] !== 'caveentrance') continue
      seen.add(position)
      exits.push({x: entrance.x, y: entrance.y, kind: 'surfaceExit'})
    }
    const torchLevel = deepLevels[chainDepthForZ(currentZ)-2]
    // Imported Ruins floors receive the same authored/imported wall torches as
    // the Fort. Light must come from the level's decoration list, not only its
    // kind, otherwise Ruins torches stay decorative and unreachable light never
    // reveals their small radius beyond the player's ordinary FOV.
    const torches = torchLevel && (torchLevel.kind === 'dwarvenFort' || torchLevel.kind === 'dwarvenRuins')
      ? (levelDecorations ?? caveDecorations.filter(onCurrentLevel)).filter(p => p.kind === 'dwarven-wall-torch') : []
    return [...natural, ...carriedOntoFloor, ...exits, ...torches, ...fires]
  }

  function torchFaceVisible(mapTiles, sx, sy, viewerX, viewerY) {
    return viewerY > sy && UndergroundFov.canSee(mapTiles, viewerX, viewerY, sx, sy+1)
  }

  function lightCanReach(mapTiles, sx, sy, tx, ty, viewerX, viewerY, kind) {
    if (kind === 'dwarven-wall-torch') {
      if (ty < sy || !torchFaceVisible(mapTiles,sx,sy,viewerX,viewerY)) return false
      // The flame sits on the south face. At a shallow angle, a ray to
      // the wall center can enter an adjacent wall before reaching it.
      if (ty === sy && mapTiles[ty]?.[tx] === 'dwarvenwall' &&
          TILE[mapTiles[ty+1]?.[tx]]?.walk) {
        return UndergroundFov.canSee(mapTiles, sx, sy+1, tx, ty+1) &&
          torchFaceVisible(mapTiles, tx, ty, viewerX, viewerY)
      }
      sy++
    }
    if (!UndergroundFov.canSee(mapTiles, sx, sy, tx, ty) ||
      !UndergroundFov.canSee(mapTiles, viewerX, viewerY, tx, ty)) return false
    const opaque = (x, y) => {
      const tile = mapTiles[y]?.[x]
      return !tile || ['cavewall', 'dwarvenwall', 'mountain', 'snowmountain',
        'crypt2niche', 'boulder', 'blackpillar'].includes(tile) || TILE[tile]?.blocksSight === true
    }
    const line = UndergroundFov.traceLine(sx, sy, tx, ty)
    // Sight rays may end on an opaque wall, but a wall's *opposite face*
    // cannot be illuminated. Both the viewer and the light must approach
    // at least one of the wall's four faces from the same side.
    if (opaque(tx, ty) && (sx !== tx || sy !== ty)) {
      const fromLight = line[line.length - 2]
      const viewerLine = UndergroundFov.traceLine(viewerX, viewerY, tx, ty)
      const fromViewer = viewerLine[viewerLine.length - 2]
      if (!fromLight || !fromViewer ||
        !((fromLight.x - tx) * (fromViewer.x - tx) > 0 ||
          (fromLight.y - ty) * (fromViewer.y - ty) > 0)) return false
    }
    for (let i = 1; i < line.length; i++) {
      const from = line[i - 1], to = line[i]
      // A diagonal ray can reach open floor past a single wall through the
      // open neighboring tile. Two walls seal the aperture. Keep the stricter
      // rule for opaque target walls to avoid lighting their hidden corners.
      if (from.x !== to.x && from.y !== to.y) {
        const blockedX = opaque(to.x, from.y)
        const blockedY = opaque(from.x, to.y)
        if ((blockedX && blockedY) ||
          (to.x === tx && to.y === ty && opaque(tx, ty) && (blockedX || blockedY))) return false
      }
    }
    return true
  }

  function lightVisible(mapTiles, px, py, ordinarySet) {
    const visibleSet = new Set(ordinarySet)
    for (const t of lightSources()) {
      const light = lightInfo(t)
      if (!light) continue
      const radius = light.radius
      // Crystal light has its own range around the formation, independent of
      // the player's darkness radius. Distance alone must never hide a light.
      for (let yy = t.y - radius; yy <= t.y + radius; yy++) for (let xx = t.x - radius; xx <= t.x + radius; xx++) {
        if ((xx - t.x) ** 2 + (yy - t.y) ** 2 > radius * radius || !mapTiles[yy]?.[xx]) continue
        if (lightCanReach(mapTiles, t.x, t.y, xx, yy, px, py, t.kind))
          visibleSet.add(key(xx, yy))
      }
    }
    return visibleSet
  }

  return {validateConfig, generate, spawnNests, find, blocksPathAt, excavatedAt, clue, canTarget, strike, emitNoise, investigate, lightVisible, lightInfo, lightSources, lightCanReach, torchFaceVisible, isMineralKind, activeLevel, visible,
    config}
})()

let miningSurfaceProgress = {}
let miningLastEchoTurn = -100000
