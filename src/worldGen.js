/**
 * Whole logic in this file
 * should run ONLY ONCE
 * after new game is created
 */

'use strict'

/* ============================== MAP GENERATION ============================== */
function makeNoise(cellsX, cellsY) {
  const grid = []
  for (let y = 0; y <= cellsY; y++) {
    const row = []
    for (let x = 0; x <= cellsX; x++) row.push(rng())
    grid.push(row)
  }
  return function (x, y, w, h) {
    const fx = x / w * cellsX, fy = y / h * cellsY
    let x0 = Math.floor(fx), y0 = Math.floor(fy)
    x0 = Math.min(x0, cellsX - 1)
    y0 = Math.min(y0, cellsY - 1)
    const x1 = x0 + 1, y1 = y0 + 1
    const sx = fx - x0, sy = fy - y0
    const lerp = (a, b, t) => a + (b - a) * t
    const top = lerp(grid[y0][x0], grid[y0][x1], sx)
    const bot = lerp(grid[y1][x0], grid[y1][x1], sx)
    return lerp(top, bot, sy)
  }
}

function combineWeightedNoise(noiseFunctions, weights, x, y, width, height) {
  let weightedSum = 0
  let totalWeight = 0
  for (let i = 0; i < noiseFunctions.length; i++) {
    weightedSum += noiseFunctions[i](x, y, width, height) * weights[i]
    totalWeight += weights[i]
  }
  return weightedSum / totalWeight
}

let map = [] // map[y][x] = tile key string
let surfaceMap = null
// Transparent terrain props replace their map cell but render on top of its
// original floor. Surface keys remain x,y; underground keys include the depth
// so a prop at the same coordinates on another floor cannot borrow its ground.
let tileUnderlays = {}
// Successful strikes on persistent, still-solid rubble piles. Crypt 2 is a
// legacy independent map; its rubble cannot share an entry with global z:-2.
let rubbleStrikes = {}
function tileUnderlayKey(x, y, z = 0) {
  return z === 0 ? keyXY(x, y) : `${z}:${keyXY(x, y)}`
}
// Visual-only trees scattered through broad grassland.
let grasslandTrees = new Set()
let undergroundMap = null       // z:-1 shared map (storage)
let caveMaps = []               // z:-1 per-cave local template maps (storage)
let caves = []                  // z:-1 cave descriptors (storage)
let undergroundDiscoveredL1 = [] // z:-1 discovery grid (storage)
// Deeper levels in the generic cavedown/caveup chain, generalized so
// adding another level is just another entry here instead of a new set
// of hardcoded variables. deepLevels[i] = the level at chain-depth (i+2).
// z:-2 is a normal shared underground depth and may also be used by the
// crypt's dedicated second map. Map identity, not the z number, keeps those
// two maps separate. Each entry: {map, caveMaps, caves, discovered}.
let deepLevels = []
let dungeonShortcuts = [] // persistent shortcut registry shared by reusable dungeon packages

function dungeonShortcutsForPackage(packageId) {
  return (dungeonShortcuts || []).filter(shortcut => shortcut?.packageId === packageId)
}

function dungeonShortcutById(shortcutId) {
  return (dungeonShortcuts || []).find(shortcut => shortcut?.id === shortcutId) || null
}

function dwarvenRuinsLiftShortcut() {
  const shortcutId = dungeonPackageConfig('dwarvenRuins')?.shortcut?.id || 'dwarven-ruins-lift-1'
  return dungeonShortcutById(shortcutId)
}

function dungeonPackageLevels(packageId) {
  return deepLevels.map((level, index) => ({level, index, z: chainZForDepth(index + 2)}))
    .filter(entry => entry.level?.dungeonPackage === packageId)
}
function dwarvenRuinsImportedSource(level) {
  return DwarvenRuinsLevels.entrySource(level)
}
let undergroundDiscovered = [] // ACTIVE underground discovery grid, swapped on every level transition
let currentZ = 0
let currentCave = -1

// The generic underground chain uses its actual depth as z:
// depth 1 = z:-1, depth 2 = z:-2, depth 3 = z:-3, and so on.
// The crypt's dedicated second map also uses z:-2, but map identity keeps it
// separate from the generic chain.
function chainZForDepth(depth) {
  return Number.isInteger(depth) && depth > 0 ? -depth : null
}
function chainDepthForZ(z) {
  return Number.isInteger(z) && z < 0 ? -z : null
}

// Reusable dungeon-package helpers. Content packages (Dwarven Ruins now, later
// Mines/Caverns/etc.) keep their own terrain/art while sharing identity, graph,
// progression and validation primitives.
function dungeonPackageConfig(packageId) {
  return WORLD_GEN_CONFIG.dungeons?.[packageId] || null
}

function dungeonStableFeatureId(namespace, level, kind, points) {
  const sorted = (points || []).map(p => ({x: p.x, y: p.y}))
    .sort((a, b) => a.y - b.y || a.x - b.x)
  return `${namespace}:${level}:${kind}:${sorted.map(p => `${p.x},${p.y}`).join('|')}`
}

function dungeonPackageLockId(packageId, level, kind, leaves) {
  const namespace = dungeonPackageConfig(packageId)?.lockNamespace || packageId
  return dungeonStableFeatureId(namespace, level, kind, leaves)
}

// Compatibility wrapper for Dwarven content; the namespace itself comes from
// package configuration so later strata can reuse the lock identity system.
function dwarvenDungeonLockId(level, kind, leaves) {
  return dungeonPackageLockId('dwarvenRuins', level, kind, leaves)
}

function dungeonProgressMultiplier(range, progress, fallback = 1) {
  if (!Array.isArray(range) || range.length < 2) return fallback
  const t = Math.max(0, Math.min(1, Number(progress) || 0))
  return Number(range[0]) + (Number(range[1]) - Number(range[0])) * t
}

function dungeonRoomGraphDegree(graph, roomIndex) {
  return (graph?.edges || []).reduce((count, edge) => count + Number(edge.a === roomIndex || edge.b === roomIndex), 0)
}
// depth means "chain position below the surface": 1 = z:-1, 2 = z:-2, etc.

/* Entrance flavor is loaded from content/dwarven_ruin_entrances.json. */
let villageHuts = []
let mausoleumMap = null
let mausoleumHutPos = null
let mausoleumQuarterTurns = 0
const MAUSOLEUM_CHEST_POSITIONS = [[1, 1], [7, 1], [1, 7], [7, 7]]

function mausoleumOffset(localX, localY, turns = mausoleumQuarterTurns) {
  const x = localX - 4, y = localY - 7
  switch (turns % 4) {
    case 1: return {x: -y, y: x}
    case 2: return {x: -x, y: -y}
    case 3: return {x: y, y: -x}
    default: return {x, y}
  }
}

// Existing current-format saves may predate the stored rotation. Their remaining
// marked chests and explored tiles still identify the rotated 9x9 room.
function inferMausoleumQuarterTurns(hut, items, seen) {
  const remaining = (items || []).filter(item => item.mausoleumChest && item.kind === 'chest')
  const candidates = []
  for (let turns = 0; turns < 4; turns++) {
    const positions = new Set(MAUSOLEUM_CHEST_POSITIONS.map(([x, y]) => {
      const p = mausoleumOffset(x, y, turns)
      return keyXY(hut.x + p.x, hut.y + p.y)
    }))
    if (remaining.every(chest => positions.has(keyXY(chest.x, chest.y)))) {
      let explored = 0
      for (let y = 1; y <= 7; y++) for (let x = 1; x <= 7; x++) {
        const p = mausoleumOffset(x, y, turns)
        if (seen?.[hut.y + p.y]?.[hut.x + p.x]) explored++
      }
      candidates.push({turns, explored})
    }
  }
  if (!candidates.length) throw new Error('Saved mausoleum chests do not match its room layout.')
  candidates.sort((a, b) => b.explored - a.explored || a.turns - b.turns)
  return candidates[0].turns
}

function createMausoleum() {
  const w = 9, h = 9, m = Array.from({length: h}, () => Array(w).fill('crypt2floor'))
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x === 0 || y === 0 || x === w - 1 || y === h - 1) m[y][x] = 'mountain'
  // The staircase stays close to the southern wall, as in the original layout.
  m[7][4] = 'mausoleumstairsup'
  m[4][4] = 'sarcophagus'
  return m
}

function initializeMausoleum({restore = false} = {}) {
  const hut = villageHuts.find(h => h.mausoleum)
  if (!hut || !undergroundMap) return
  // Generation validates the unrotated footprint. A restored world has already
  // passed validation; its surrounding cave maps may now be rotated.
  if (!restore && isMausoleumAdjacentToRandomCave()) return

  mausoleumMap = createMausoleum()
  mausoleumHutPos = {x: hut.x, y: hut.y}
  for (let y = 0; y < mausoleumMap.length; y++) {
    for (let x = 0; x < mausoleumMap[0].length; x++) {
      const offset = mausoleumOffset(x, y)
      const worldX = hut.x + offset.x, worldY = hut.y + offset.y
      if (worldX < 0 || worldY < 0 || worldX >= MAP_W || worldY >= MAP_H) continue
      if (mausoleumMap[y][x] !== 'mountain') undergroundMap[worldY][worldX] = mausoleumMap[y][x]
    }
  }

  // Restoring must never recreate opened chests or replace their saved state.
  if (restore) return
  groundItems = groundItems.filter(item => !item.mausoleumChest)
  for (const [localX, localY] of MAUSOLEUM_CHEST_POSITIONS) {
    const offset = mausoleumOffset(localX, localY)
    groundItems.push({
      x: hut.x + offset.x,
      y: hut.y + offset.y,
      kind: 'chest',
      tier: 5,
      opened: false,
      level: -1,
      mausoleumChest: true
    })
  }
}

let spawnPoint = {x: 0, y: 0}
let discovered = [] // discovered[y][x] = has actual player sight or a map hint discovered this tile
let minimapDirty = true
let miniPlayerX = -1, miniPlayerY = -1

function initDiscovered() {
  discovered = []
  for (let y = 0; y < MAP_H; y++) discovered.push(new Array(MAP_W).fill(false))
}

let generatedHeadwaters = []

function generateSurface() {
  generatedHeadwaters = []
  const cfg = WORLD_GEN_CONFIG.surface
  tombstonesRemaining = TOMBSTONE_INSCRIPTIONS.length
  shuffleTombstoneOrder()
  mausoleumMap = null
  mausoleumHutPos = null
  mausoleumQuarterTurns = 0
  villageHuts = []
  villageCenter = null
  tileUnderlays = {}
  rubbleStrikes = {}
  grasslandTrees = new Set()
  map.length = 0 // a retried world must not append onto the discarded one
  // A rejected cave/fort layout may already have spawned story loot and ghosts.
  enemies = []
  groundItems = []
  caveDecorations = []
  caveSpoor = []
  occupied = new Set()
  const elevationNoiseFunctions = cfg.elevationNoise.layers.map(([x, y]) => makeNoise(x, y))
  const elevationNoiseWeights = cfg.elevationNoise.weights
  const moistureNoiseFunctions = cfg.moistureNoise.layers.map(([x, y]) => makeNoise(x, y))
  const moistureNoiseWeights = cfg.moistureNoise.weights
  const roughnessNoiseFunction = makeNoise(...cfg.elevationNoise.roughnessCells)
  const moistureDetailNoiseFunction = makeNoise(...cfg.moistureNoise.detailCells)
  const lakeNoiseFunction = makeNoise(...cfg.lakes.noiseCells)
  const boulderNoiseFunction = makeNoise(...cfg.boulders.noiseCells)

  const elev = [], moist = []
  for (let y = 0; y < MAP_H; y++) {
    elev.push(new Float32Array(MAP_W))
    moist.push(new Float32Array(MAP_W))
  }
  const cx = MAP_W / 2, cy = MAP_H / 2
  const maxD = Math.sqrt(cx * cx + cy * cy)
  const northernFalloffDepth = MAP_H * cfg.islandFalloff.northernDepthFraction
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      let e = combineWeightedNoise(elevationNoiseFunctions, elevationNoiseWeights, x, y, MAP_W, MAP_H)
      e += (roughnessNoiseFunction(x, y, MAP_W, MAP_H) - 0.5) * cfg.elevationNoise.roughnessAmplitude
      const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / maxD
      // Keep the coast on low ground without erasing natural mountain ranges
      // in the south. Falloff fades smoothly across raw lowland/hill elevation;
      // raw mountain-height noise retains its elevation at every latitude.
      const peak = Math.max(0, Math.min(1, (e - cfg.terrainThresholds.lowlandMaxElevation) /
        (cfg.terrainThresholds.hillMaxElevation - cfg.terrainThresholds.lowlandMaxElevation)))
      const coastalWeight = 1 - peak * peak * (3 - 2 * peak)
      e -= Math.pow(d, cfg.islandFalloff.distancePower) * cfg.islandFalloff.strength *
        Math.min(1, y / northernFalloffDepth) * coastalWeight
      const lk = lakeNoiseFunction(x, y, MAP_W, MAP_H)
      if (lk > cfg.lakes.noiseThreshold && e > cfg.lakes.minElevation && e < cfg.lakes.maxElevation) e -= cfg.lakes.carveAmount // carve inland lakes
      if (y < cfg.northBoundary.rows) e = Math.max(e, cfg.northBoundary.minElevation) // keep the cold northern boundary on land
      elev[y][x] = e
      moist[y][x] = combineWeightedNoise(moistureNoiseFunctions, moistureNoiseWeights, x, y, MAP_W, MAP_H) + (moistureDetailNoiseFunction(x, y, MAP_W, MAP_H) - 0.5) * cfg.moistureNoise.detailAmplitude
    }
  }

  for (let y = 0; y < MAP_H; y++) {
    const row = []
    for (let x = 0; x < MAP_W; x++) {
      const e = elev[y][x], m = moist[y][x]
      let t
      if (e < cfg.terrainThresholds.waterMaxElevation) t = 'water'
      else if (e < cfg.terrainThresholds.sandMaxElevation) t = 'sand'
      else if (e < cfg.terrainThresholds.lowlandMaxElevation) {
        if (m > cfg.terrainThresholds.forestMinMoisture) t = 'forest'
        else t = 'grass'
      } else if (e < cfg.terrainThresholds.hillMaxElevation) t = 'hill'
      else if (e < cfg.terrainThresholds.mountainMaxElevation) t = 'mountain'
      else t = (m > cfg.terrainThresholds.highElevationSnowMinMoisture) ? 'snow' : 'mountain'
      row.push(t)
    }
    map.push(row)
  }

  // Arctic north: freeze the top of the world into a ragged snow band. Snow used to
  // require elevation > 0.86 AND moisture > 0.5, which the island falloff made
  // almost unreachable, so the biome effectively never generated.
  const SNOW_BAND = Math.round(MAP_H * cfg.snow.bandFraction)
  const snowEdgeFn = makeNoise(...cfg.snow.edgeNoiseCells)
  for (let y = 0; y < SNOW_BAND; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const t = map[y][x]
      if (t !== 'water' && t !== 'grass' && t !== 'forest' && t !== 'hill' && t !== 'sand') continue
      const coldness = (SNOW_BAND - y) / SNOW_BAND + (snowEdgeFn(x, y, MAP_W, MAP_H) - 0.5) * cfg.snow.edgeNoiseAmplitude
      if (coldness > cfg.snow.coldnessThreshold) {
        if (t === 'water') tileUnderlays[keyXY(x, y)] = 'snow'
        else map[y][x] = 'snow'
      }
    }
  }
  // Snowy north: exposed mountains get a snow cap, with a few more peaks
  // breaking through the tundra. Ordinary forest does NOT grow inside the
  // snow biome; taiga is the only normal tree cover there.
  for (let y = 0; y < SNOW_BAND; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (map[y][x] === 'mountain' && chance(cfg.snow.mountainSnowChance)) map[y][x] = 'snowmountain'
    }
  }

  for (let y = 0; y < SNOW_BAND; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (map[y][x] === 'snow' && chance(cfg.snow.extraPeakChance)) map[y][x] = 'snowmountain'
    }
  }
  // Dense taiga in the northern snow biome: trees grow in broad, irregular
  // stands rather than as isolated specks. They still grow directly out of
  // the snow so the snow underlay remains visible through their transparent glyph.
  // First seed the biome fairly generously, then let the seeds spread into
  // neighboring snow to form natural-looking wooded patches.
  const taigaSeeds = []
  for (let y = 0; y < SNOW_BAND; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (map[y][x] === 'snow' && chance(cfg.taiga.seedChance)) taigaSeeds.push({x, y})
    }
  }
  for (const seed of taigaSeeds) {
    if (map[seed.y][seed.x] !== 'snow') continue
    tileUnderlays[keyXY(seed.x, seed.y)] = 'snow'
    map[seed.y][seed.x] = 'taiga'
  }
  // Several growth passes make taiga noticeably denser, while retaining
  // holes and ragged edges instead of turning the whole snow band into forest.
  for (let pass = 0; pass < cfg.taiga.growthPasses; pass++) {
    const additions = []
    for (let y = 0; y < SNOW_BAND; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (map[y][x] !== 'snow') continue
        let nearbyTaiga = 0
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue
          const nx = x + dx, ny = y + dy
          if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= SNOW_BAND) continue
          if (map[ny][nx] === 'taiga') nearbyTaiga++
        }
        const growChance = nearbyTaiga >= 3 ? cfg.taiga.growthChanceThreePlusNeighbors : nearbyTaiga >= 1 ? cfg.taiga.growthChanceOnePlusNeighbors : cfg.taiga.growthChanceNoNeighbors
        if (chance(growChance)) additions.push({x, y})
      }
    }
    for (const tile of additions) {
      if (map[tile.y][tile.x] !== 'snow') continue
      tileUnderlays[keyXY(tile.x, tile.y)] = 'snow'
      map[tile.y][tile.x] = 'taiga'
    }
  }

  // Scattered boulders: sprinkle extra impassable terrain across walkable lowlands
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const t = map[y][x]
      if (t === 'grass' || t === 'forest' || t === 'hill' || t === 'sand') {
        const b = boulderNoiseFunction(x, y, MAP_W, MAP_H)
        if (b > cfg.boulders.noiseThreshold) {
          tileUnderlays[keyXY(x, y)] = t
          map[y][x] = 'boulder'
        }
      }
    }
  }

  // Lone trees in broad grassland: scattered visual features with enough
  // density to make large open fields feel naturally wooded.
  const treeEdge = cfg.grasslandTrees.edgeMargin
  const treeRadius = cfg.grasslandTrees.densityRadius
  for (let y = treeEdge; y < MAP_H - treeEdge; y++) for (let x = treeEdge; x < MAP_W - treeEdge; x++) {
    if (map[y][x] !== 'grass' || chance(cfg.grasslandTrees.candidateSkipChance)) continue
    let grassCount = 0
    for (let dy = -treeRadius; dy <= treeRadius; dy++) for (let dx = -treeRadius; dx <= treeRadius; dx++)
      if (map[y + dy][x + dx] === 'grass') grassCount++
    if (grassCount < cfg.grasslandTrees.minGrassTiles) continue
    let tooClose = false
    for (const key of grasslandTrees) {
      const [tx, ty] = key.split(',').map(Number)
      if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) < cfg.grasslandTrees.minSpacing) {
        tooClose = true
        break
      }
    }
    if (!tooClose) grasslandTrees.add(keyXY(x, y))
  }

  // Rivers: from random high points, descend toward water
  // Rivers begin in the highlands. Pick actual mountain cells so every
  // headwater visibly emerges from a mountain range.
  const mountainSources = []
  const riverEdge = cfg.rivers.sourceEdgeMargin
  for (let y = riverEdge; y < MAP_H - riverEdge; y++) for (let x = riverEdge; x < MAP_W - riverEdge; x++) {
    if (map[y][x] === 'mountain' || map[y][x] === 'snowmountain') mountainSources.push({x, y})
  }
  const riverSources = []
  for (let i = 0; i < Math.min(cfg.rivers.maxSources, mountainSources.length); i++) {
    const idx = randInt(0, mountainSources.length - 1)
    riverSources.push(mountainSources.splice(idx, 1)[0])
  }
  for (const src of riverSources) {
    let x = src.x, y = src.y
    let firstChannel = true
    let previousX = -1, previousY = -1
    if (elev[y][x] < cfg.rivers.minSourceElevation) continue
    for (let step = 0; step < cfg.rivers.maxSteps; step++) {
      if (map[y][x] === 'water') break
      // Keep channels one tile wide. A river may continue through its
      // own previous tile, but must not merge with or run alongside an
      // already-carved channel.
      let besideRiver = false
      for (let dy = -1; dy <= 1 && !besideRiver; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue
        const nx = x + dx, ny = y + dy
        if (nx === previousX && ny === previousY) continue
        if (map[ny] && map[ny][nx] === 'river') {
          besideRiver = true
          break
        }
      }
      if (besideRiver) break
      if (map[y][x] !== 'mountain' && map[y][x] !== 'snowmountain' && map[y][x] !== 'cavewall') {
        if (firstChannel && ['mountain','snowmountain'].includes(map[previousY]?.[previousX]))
          generatedHeadwaters.push({x:previousX, y:previousY, outlet:{x,y}})
        firstChannel = false
        map[y][x] = y < SNOW_BAND ? 'frozenriver' : 'river'
      }
      if (y < SNOW_BAND) tileUnderlays[keyXY(x, y)] = 'snow'
      // find lowest neighbor
      let bestX = x, bestY = y, bestE = elev[y][x]
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue
        const nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue
        if (elev[ny][nx] < bestE) {
          bestE = elev[ny][nx]
          bestX = nx
          bestY = ny
        }
      }
      if (bestX === x && bestY === y) break
      previousX = x
      previousY = y
      x = bestX
      y = bestY
    }
  }

  // Guarantee at least one frozen river in the northern snow region.
  // Natural river generation can produce no northern channel in some worlds;
  // carve a short, walkable frozen channel rather than silently omitting it.
  let frozenRiverCount = 0
  for (let yy = 0; yy < SNOW_BAND; yy++) for (let xx = 0; xx < MAP_W; xx++)
    if (map[yy][xx] === 'frozenriver') frozenRiverCount++
  if (cfg.rivers.guaranteeFrozenRiver && frozenRiverCount === 0) {
    const margin = cfg.rivers.frozenFallbackXMargin
    const fx = Math.max(3, Math.min(MAP_W - 4, randInt(margin, MAP_W - margin - 1)))
    const fy = Math.max(3, Math.floor(SNOW_BAND * cfg.rivers.frozenFallbackYFraction))
    const length = Math.max(cfg.rivers.frozenFallbackMinLength, Math.min(cfg.rivers.frozenFallbackMaxLength, SNOW_BAND - fy - 2))
    for (let i = 0; i < length; i++) {
      const yy = fy + i
      if (yy >= SNOW_BAND || yy >= MAP_H - 2) break
      if (map[yy][fx] === 'mountain' || map[yy][fx] === 'snowmountain' || map[yy][fx] === 'water') continue
      map[yy][fx] = 'frozenriver'
      tileUnderlays[keyXY(fx, yy)] = 'snow'
    }
  }

  // NOTE: cave generation ('cavefloor'/'cavewall') used to live here, but those
  // tile keys have no entry in TILE{} (they're commented out above) - any cave
  // tile that scrolled into view would crash render(). Removed until caves are
  // actually supported again.

  // Spawn point: near center, on grass/hill
  let sx = Math.floor(MAP_W / 2), sy = Math.floor(MAP_H / 2)
  let found = false
  for (let r = 0; r < cfg.spawn.searchRadius && !found; r++) {
    for (let dy = -r; dy <= r && !found; dy++) {
      for (let dx = -r; dx <= r && !found; dx++) {
        const nx = sx + dx, ny = sy + dy
        if (nx < cfg.spawn.edgeMargin || ny < cfg.spawn.edgeMargin || nx >= MAP_W - cfg.spawn.edgeMargin || ny >= MAP_H - cfg.spawn.edgeMargin) continue
        if (map[ny][nx] === 'grass' || map[ny][nx] === 'hill') {
          sx = nx
          sy = ny
          found = true
        }
      }
    }
  }
  spawnPoint = {x: sx, y: sy}
  // The Temple is a small walled complex, not a single tile: stamp a
  // random 2x2 / 3x2 / 2x3 footprint of temple ground anchored at the
  // spawn point (skipping any tile that would land on water/mountain,
  // which stay impassable).
  const templeShapes = cfg.temple.shapes
  const [tw, th] = pick(templeShapes)
  const templeTiles = []
  for (let dy = 0; dy < th; dy++) {
    for (let dx = 0; dx < tw; dx++) {
      const tx = sx + dx, ty = sy + dy
      if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue
      if (map[ty][tx] === 'water' || map[ty][tx] === 'mountain' || map[ty][tx] === 'snowmountain') continue
      map[ty][tx] = 'temple'
      templeTiles.push({x: tx, y: ty})
    }
  }

  // The temple complex includes a bell tower - tucked into a corner of the
  // footprint, away from the player's own start tile - whose bell has gone
  // missing (a small dangling hook for later lore).
  let bellSpots = templeTiles.filter(t => !(t.x === sx && t.y === sy))
  if (!bellSpots.length) {
    // The chosen footprint was hemmed in by water/mountain and only the
    // spawn tile itself qualified as temple ground - find the nearest
    // other non-water/mountain tile next to the spawn point and fold it
    // into the temple complex so the bell tower always has somewhere to go.
    outer:
      for (let r = 1; r <= cfg.temple.bellTowerFallbackRadius; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
            const tx = sx + dx, ty = sy + dy
            if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue
            if (tx === sx && ty === sy) continue
            if (map[ty][tx] === 'water' || map[ty][tx] === 'mountain' || map[ty][tx] === 'snowmountain') continue
            map[ty][tx] = 'temple'
            const spot = {x: tx, y: ty}
            templeTiles.push(spot)
            bellSpots = [spot]
            break outer
          }
        }
      }
  }
  if (bellSpots.length) {
    const spot = pick(bellSpots)
    map[spot.y][spot.x] = 'belltower'
  }

  // Lore landmark: a single black stone pillar tucked into the mountains
  // near the start. It sits close to the mountain's edge (not deep inside),
  // reachable within about one screen of walking from the temple.
  placeBlackPillar()

  // A small village of huts, somewhere out in the walkable countryside -
  // not right on top of the temple, but not absurdly far either.
  placeVillage()

  // Dense ancient woodland is deliberately placed well beyond the village,
  // and only on a broad, already-forested patch of terrain.
  placeAncientForest()
  // The cemetery generates the anomalous dwarven name first; only then are
  // hut names assigned so exactly one hut inherits that name.
  placeCemetery()
  assignVillageHutNames()
  syncMausoleumHutToOddTombstone()

  // Lore landmark: a huge brass bell in/next to the mountains, kept
  // fairly close to the temple (map center), guarded by a pair of brutes.
  placeBigBell()

  // Every world has one volcano, with a chance of a second. Each one is a
  // broad volcanic formation rather than a single recoloured mountain tile.
  placeVolcanoes()
}

function placeVolcanoes() {
  const cfg = WORLD_GEN_CONFIG.surface.volcanoes
  const candidates = []
  for (let y = cfg.candidateEdgeMargin; y < MAP_H - cfg.candidateEdgeMargin; y++) for (let x = cfg.candidateEdgeMargin; x < MAP_W - cfg.candidateEdgeMargin; x++) {
    if (map[y][x] !== 'mountain' && map[y][x] !== 'snowmountain') continue
    if (Math.max(Math.abs(x - spawnPoint.x), Math.abs(y - spawnPoint.y)) < cfg.minTempleDistance) continue
    candidates.push({x, y})
  }
  if (!candidates.length) return // practically impossible on the island generator
  const count = chance(cfg.secondVolcanoChance) ? 2 : 1
  const chosen = []
  while (chosen.length < count && candidates.length) {
    const spot = candidates.splice(randInt(0, candidates.length - 1), 1)[0]
    if (chosen.every(other => Math.max(Math.abs(spot.x - other.x), Math.abs(spot.y - other.y)) >= cfg.minSeparation)) {
      chosen.push(spot)
      map[spot.y][spot.x] = 'volcano'
      // Grow a connected pool from the cone. Seeded edge variation makes
      // lobes without consuming additional draws from the world RNG.
      const pool = [spot]
      for (const {x, y} of pool) {
        for (const [dx, dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
          const nx = x + dx, ny = y + dy
          const tile = map[ny]?.[nx]
          if (tile !== 'mountain' && tile !== 'snowmountain') continue
          const variation = 2 * worldDecorationRoll(nx, ny, 73) - 1
          const radius = cfg.lavaRadius + cfg.lavaRadiusVariation * variation
          if (Math.hypot(nx - spot.x, ny - spot.y) > radius) continue
          map[ny][nx] = 'lava'
          pool.push({x: nx, y: ny})
        }
      }
    }
  }
}

// A temple walled in by mountains with no route to any map edge is a dead
// world - the player could never reach the edges or most of the content. We
// don't repair such a map, we throw it away and roll a fresh one.
// Turn an accepted, fully populated world clockwise. No rule/animation RNG is
// consumed while moving generated data; a single seeded roll selects 0/1/2/3.
// Coordinates on every underground map share surface world space.
function initializeDwarvenCrates() {
  const config = WORLD_GEN_CONFIG.dungeons?.dwarvenRuins?.crates
  const loot = config?.loot
  if (!Number.isInteger(config?.hp) || config.hp < 1 || !Array.isArray(loot) || !loot.length ||
      loot.some(entry => !entry || !Number.isFinite(entry.weight) || entry.weight <= 0 ||
        (entry.kind !== null && !['potion', 'speedpotion', 'scrollOfInvisibility', 'idscroll', ...TACTICAL_CONSUMABLE_KINDS].includes(entry.kind))))
    throw new Error('Invalid Dwarven crate durability or loot table.')
  const total = loot.reduce((sum, entry) => sum + entry.weight, 0)
  for (const level of deepLevels) {
    if (level.dungeonPackage !== 'dwarvenRuins') continue
    level.crates = []
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      if (level.map[y]?.[x] !== 'dwarvencrate') continue
      const roll = rng() * total
      let cumulative = 0, lootKind = null
      for (const entry of loot) {
        cumulative += entry.weight
        if (roll < cumulative) { lootKind = entry.kind; break }
      }
      level.crates.push({x, y, hp: config.hp, lootKind})
    }
  }
}

function rotateGeneratedWorld(quarterTurns) {
  const turns = ((quarterTurns % 4) + 4) % 4
  if (!turns) return
  if (mausoleumMap) mausoleumQuarterTurns = (mausoleumQuarterTurns + turns) % 4
  const width = MAP_W, height = MAP_H
  const point = (x, y) => {
    if (turns === 1) return {x: height - 1 - y, y: x}
    if (turns === 2) return {x: width - 1 - x, y: height - 1 - y}
    return {x: y, y: width - 1 - x}
  }
  const vector = (x, y) => turns === 1 ? {x: -y, y: x} :
    turns === 2 ? {x: -x, y: -y} : {x: y, y: -x}
  const rotatedWidth = turns % 2 ? height : width
  const rotatedHeight = turns % 2 ? width : height
  const visitedGrids = new WeakMap()
  const grid = original => {
    if (!Array.isArray(original) || !original.length || !Array.isArray(original[0])) return original
    if (visitedGrids.has(original)) return visitedGrids.get(original)
    const result = Array.from({length:rotatedHeight}, () => new Array(rotatedWidth))
    visitedGrids.set(original, result)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const to = point(x,y)
      result[to.y][to.x] = original[y][x]
    }
    return result
  }
  // The dungeon key is a deterministic coordinate-derived identifier. Rewrite
  // the leaves as well as the tile positions, so matching keys still unlock.
  const rotatedLockId = id => {
    if (typeof id !== 'string') return id
    const match = id.match(/^(.+?:-\d+:(?:gate|door):)(\d+,\d+(?:\|\d+,\d+)*)$/)
    if (!match) return id
    const leaves = match[2].split('|').map(pair => {
      const [x,y] = pair.split(',').map(Number)
      return point(x,y)
    }).sort((a,b) => a.y - b.y || a.x - b.x)
    return match[1] + leaves.map(p => `${p.x},${p.y}`).join('|')
  }
  const seen = new WeakSet()
  const positions = (value) => {
    if (!value || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (Array.isArray(value)) {
      value.forEach(positions)
      return
    }
    // Swap room bounding boxes using their four corners. A 90-degree turn
    // changes width and height, including for non-square map configurations.
    if (Number.isInteger(value.x1) && Number.isInteger(value.y1) &&
        Number.isInteger(value.x2) && Number.isInteger(value.y2)) {
      const corners = [point(value.x1,value.y1), point(value.x2,value.y2),
        point(value.x1,value.y2), point(value.x2,value.y1)]
      value.x1 = Math.min(...corners.map(p => p.x))
      value.x2 = Math.max(...corners.map(p => p.x))
      value.y1 = Math.min(...corners.map(p => p.y))
      value.y2 = Math.max(...corners.map(p => p.y))
    }
    if (Number.isInteger(value.w) && Number.isInteger(value.h) &&
        Number.isInteger(value.x) && Number.isInteger(value.y)) {
      // Room x/y identifies the top-left of a rectangular footprint.
      const corners = [point(value.x,value.y), point(value.x+value.w-1,value.y),
        point(value.x,value.y+value.h-1), point(value.x+value.w-1,value.y+value.h-1)]
      value.x = Math.min(...corners.map(p => p.x))
      value.y = Math.min(...corners.map(p => p.y))
      if (turns % 2) [value.w,value.h] = [value.h,value.w]
    } else if (Number.isInteger(value.x) && Number.isInteger(value.y)) {
      const p = point(value.x,value.y)
      value.x = p.x; value.y = p.y
    }
    for (const [xx,yy] of [['cx','cy'],['homeX','homeY'],['farTargetX','farTargetY'],
      ['forestConcealX','forestConcealY'],['farPrevX','farPrevY'],
      ['lastSeenX','lastSeenY']]) {
      if (!Number.isInteger(value[xx]) || !Number.isInteger(value[yy])) continue
      const p = point(value[xx],value[yy]); value[xx] = p.x; value[yy] = p.y
    }
    if (Number.isInteger(value.dx) && Number.isInteger(value.dy)) {
      const v = vector(value.dx,value.dy); value.dx = v.x; value.dy = v.y
    }
    // Prison dividers rotate with the room: a vertical bar line becomes
    // horizontal after a quarter turn (and vice versa).
    if (turns % 2 && (value.prisonCellAxis === 'vertical' || value.prisonCellAxis === 'horizontal'))
      value.prisonCellAxis = value.prisonCellAxis === 'vertical' ? 'horizontal' : 'vertical'
    if (typeof value.keyId === 'string') value.keyId = rotatedLockId(value.keyId)
    if (typeof value.requiresLockId === 'string') value.requiresLockId = rotatedLockId(value.requiresLockId)
    if (value.type === 'throneHall' || value.landmark === 'throneHall') {
      if (Number.isInteger(value.facing)) value.facing = (value.facing + turns) % 4
    }
    if (typeof value.rotation === 'number' && value.kind === 'web') value.rotation = (value.rotation + turns) % 4
    for (const [name, child] of Object.entries(value)) {
      if (name === 'map' || name === 'caveMaps' || name === 'discovered') continue
      if (name === 'keyId') continue
      // Import provenance keeps its original export-frame crop, endpoints and
      // inferred door metadata when the whole world rotates.
      if (name === 'importedDungeonSource') continue
      positions(child)
    }
  }
  const coordsFromKey = key => {
    const match = key.match(/^(?:(-\d+):)?(\d+),(\d+)$/)
    if (!match) return key
    const p = point(Number(match[2]), Number(match[3]))
    return (match[1] ? match[1] + ':' : '') + keyXY(p.x,p.y)
  }
  const rekeySet = input => new Set([...input].map(coordsFromKey))
  const rekeyObject = obj => Object.fromEntries(Object.entries(obj).map(([key,val]) => [coordsFromKey(key),val]))

  map = grid(map)
  surfaceMap = map
  // The tower is stamped before world rotation. Transform all four elevated
  // maps and their discovery grids exactly like every other world-level grid.
  for (const level of towerLevels) {
    level.map = grid(level.map)
    level.discovered = grid(level.discovered)
  }
  if (tower) {
    const corners = [point(tower.x,tower.y),
      point(tower.x+tower.size-1,tower.y),
      point(tower.x,tower.y+tower.size-1),
      point(tower.x+tower.size-1,tower.y+tower.size-1)]
    positions(tower.entrance)
    tower.x = Math.min(...corners.map(p=>p.x))
    tower.y = Math.min(...corners.map(p=>p.y))
    tower.rotation = (tower.rotation + turns) % 4
  }
  undergroundMap = grid(undergroundMap)
  caveMaps = caveMaps.map(grid)
  undergroundDiscoveredL1 = grid(undergroundDiscoveredL1)
  discovered = grid(discovered)
  for (const level of deepLevels) {
    level.map = grid(level.map)
    level.caveMaps = (level.caveMaps || []).map(grid)
    level.discovered = grid(level.discovered)
  }
  if (cryptLevel2) {
    cryptLevel2.map = grid(cryptLevel2.map)
    cryptLevel2.discovered = grid(cryptLevel2.discovered)
    positions(cryptLevel2)
  }
  // The local mausoleum template is not a full-world grid. Its playable cells
  // already belong to the rotated z:-1 map; keep the template as a local sketch.
  // Crypt burial references are coordinate strings, not x/y objects.
  // Rotate them with the tiles so save restoration cannot stamp old locations.
  for (const cave of caves.filter(cave => cave.crypt)) {
    cave.graves = cave.graves.map(coordsFromKey)
    cave.inscriptions = rekeyObject(cave.inscriptions)
  }
  positions(caves); positions(deepLevels); positions(dungeonShortcuts)
  positions(towerMaze)
  positions(villageHuts); positions(enemies); positions(groundItems)
  positions(generatedHeadwaters); positions(npcs); positions(caveDecorations); positions(caveSpoor)
  for(const spoor of caveSpoor)spoor.direction=(spoor.direction+quarterTurns*2)%8
  for (const value of [spawnPoint, villageCenter, mausoleumHutPos,
    dwarvenRuin, bigBellPos, blackPillarPos, cryptCaveExclusionCenter,
    treasureMapSpot, fishermanHut, fishermanQuest, oldHunterQuest]) positions(value)
  grasslandTrees = rekeySet(grasslandTrees)
  tileUnderlays = rekeyObject(tileUnderlays)
  cemeteryTombstones = rekeyObject(cemeteryTombstones)
  if (gravediggerGraveKey) gravediggerGraveKey = coordsFromKey(gravediggerGraveKey)
  foragedTiles = rekeySet(foragedTiles)
  dugSandTiles = rekeySet(dugSandTiles)
  occupied = rekeySet(occupied)
  MAP_W = rotatedWidth; MAP_H = rotatedHeight
  // Discovery and render caches point to the new grids from now on.
  undergroundDiscovered = undergroundDiscoveredL1
  minimapDirty = true
}

// Keep rejected layout reasons available to CI without changing gameplay or RNG.
function reportWorldGenerationRejection(message) {
  console.warn(message)
  if (window.Cypress) window.dispatchEvent(new CustomEvent('vagabond:world-generation-rejection', {
    detail: {message}
  }))
}

async function generateMap() {
  if (!CAVE_SILHOUETTES.length || CAVE_SILHOUETTES[0].id !== CaveSilhouettes.idForSeed(WORLD_SEED))
    throw new Error('Prepare the world silhouette before generating its map')
  const worldAttempts = MAX_WORLD_ATTEMPTS
  for (let attempt = 1; attempt <= worldAttempts; attempt++) {
    generateSurface()
    const starterHuts = villageHuts.filter(hut =>
      map[hut.y]?.[hut.x] === 'village' && !hut.mausoleum)
    if (!starterHuts.some(hut => hut.startingWeapon) ||
        !starterHuts.some(hut => hut.guaranteedGold && !hut.startingWeapon)) {
      if (attempt === worldAttempts)
        throw new Error(`Could not place distinct village huts for the starting weapon and gold in ${worldAttempts} world attempts.`)
      reportWorldGenerationRejection(`Discarding world ${attempt}: missing starting weapon or gold hut.`)
      continue
    }
    // A bell on a mountain edge is not necessarily connected to the Temple.
    // Check the complete walking component after volcanoes have been stamped.
    if (!isBigBellReachableFromTemple()) {
      if (attempt === worldAttempts) {
        throw new Error(`Could not place a Temple-reachable Big Bell in ${worldAttempts} world attempts.`)
      }
      reportWorldGenerationRejection(`Discarding world ${attempt}: the Big Bell cannot be reached from the Temple.`)
      continue
    }
    if (!isTempleConnectedToEdge()) {
      if (attempt === worldAttempts) {
        console.warn(`World generation failed to connect the Temple to a map edge in ${MAX_WORLD_ATTEMPTS} attempts; keeping the last world.`)
        surfaceMap = map.map(row => row.slice())
        if (!(await generateCaves()) || deepLevels[0]?.caves?.length < WORLD_GEN_CONFIG.caves.deep.minimumCaves)
          throw new Error('Could not generate the required second-level cave layouts.')
        if (!isBigBellReachableFromTemple())
          throw new Error('Cave generation left the Big Bell unreachable from the Temple.')
        if (!placeSwamp())
          throw new Error('Could not place a connected, Temple-reachable swamp.')
        // Cave generation stamps entrances onto `map`; keep the canonical
        // surface copy in sync even when this is the final fallback world.
        surfaceMap = map.map(row => row.slice())
        break
      }
      reportWorldGenerationRejection(`Discarding world ${attempt}: the Temple has no walkable route to a map edge. Generating a new world.`)
      continue
    }
    surfaceMap = map.map(row => row.slice())
    const cavesValid = await generateCaves()
    // `surfaceMap` was snapshotted before cave generation, but the
    // entrance tiles are stamped during generateCaves(). Without this
    // refresh the minimap can show descriptor-based entrance markers
    // while the game canvas still renders the original mountain tile.
    surfaceMap = map.map(row => row.slice())
    // Cave/fort entrance stamping can also change the surface; do not accept a
    // world in which that later work cut off the bell's walking approach.
    if (cavesValid && isBigBellReachableFromTemple() && placeSwamp()) {
      surfaceMap = map.map(row => row.slice())
      break
    }
    if (attempt === worldAttempts) {
      throw new Error(`World generation failed cave/fort or Big Bell reachability validation in ${worldAttempts} attempts.`)
    }
    reportWorldGenerationRejection(`Discarding world ${attempt}: invalid cave/fort, inaccessible Big Bell, or no connected swamp site. Generating a new world.`)
  }
  placeTreasureMapSpot()
  // Validate mandatory walking routes while lakes are still impassable.
  // Fragile ice must never be required to reach a landmark or entrance.
  freezeSurfaceLakes()
  meltSurroundedLakeIce()
  reserveWitchSpawn()
  reserveWitchCauldron()
}

// Picks the sand tile the treasure map's X marks. Chosen once per world so
// the map item is a genuine, resolvable clue rather than decoration.
function placeTreasureMapSpot() {
  treasureMapSpot = null
  const sandTiles = []
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (surfaceMap[y][x] === 'sand') sandTiles.push({
    x,
    y
  })
  if (sandTiles.length) treasureMapSpot = pick(sandTiles)
}

function surfaceReachableFromTemple() {
  const dirs8 = [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]]
  const queue = [{x: spawnPoint.x, y: spawnPoint.y}]
  const seen = new Set([keyXY(spawnPoint.x, spawnPoint.y)])
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]
    for (const [dx, dy] of dirs8) {
      const x = p.x + dx, y = p.y + dy
      if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue
      const key = keyXY(x, y)
      if (seen.has(key) || !TILE[map[y][x]]?.walk || isLakeIce(map[y][x])) continue
      seen.add(key)
      queue.push({x, y})
    }
  }
  return seen
}

function surfaceSwampRockAt(x, y, terrain = surfaceMap, selected = null) {
  if (!['hill', 'boulder'].includes(terrain?.[y]?.[x])) return false
  const underlay = tileUnderlays[keyXY(x, y)]
  if (['snow', 'taiga', 'snowmountain'].includes(underlay)) return false
  if (underlay === 'swamp') return true
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue
    const nx = x + dx, ny = y + dy
    if (selected ? selected.has(keyXY(nx, ny)) :
        ['swamp', 'swamppool', 'witchhut'].includes(terrain?.[ny]?.[nx])) return true
  }
  return false
}

function enclosedSwampLakes(cells, selected) {
  const seen = new Set()
  const enclosed = []
  for (const p of cells) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = p.x + dx, y = p.y + dy
    if (map[y]?.[x] !== 'water' || seen.has(keyXY(x, y))) continue
    const lake = [{x, y}]
    seen.add(keyXY(x, y))
    let surrounded = true
    for (let i = 0; i < lake.length; i++) {
      const {x: lx, y: ly} = lake[i]
      for (let ay = -1; ay <= 1; ay++) for (let ax = -1; ax <= 1; ax++) {
        if (!ax && !ay) continue
        const nx = lx + ax, ny = ly + ay, tile = map[ny]?.[nx]
        if (tile === 'water') {
          const key = keyXY(nx, ny)
          if (!seen.has(key)) {
            seen.add(key)
            lake.push({x: nx, y: ny})
          }
        } else if (!selected.has(keyXY(nx, ny)) &&
            !surfaceSwampRockAt(nx, ny, map, selected)) surrounded = false
      }
    }
    if (surrounded) {
      const waterKeys = new Set(lake.map(p => keyXY(p.x, p.y)))
      const connected = new Set()
      const reachable = []
      for (const p of lake) {
        if (![[0,-1],[1,0],[0,1],[-1,0]].some(([dx, dy]) =>
            selected.has(keyXY(p.x + dx, p.y + dy)))) continue
        connected.add(keyXY(p.x, p.y))
        reachable.push(p)
      }
      for (let i = 0; i < reachable.length; i++) {
        const p = reachable[i]
        for (const [dx, dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
          const x = p.x + dx, y = p.y + dy, key = keyXY(x, y)
          if (!waterKeys.has(key) || connected.has(key)) continue
          connected.add(key)
          reachable.push({x, y})
        }
      }
      if (connected.size === lake.length) enclosed.push(...lake)
    }
  }
  return enclosed
}

function placeSwamp() {
  const cfg = WORLD_GEN_CONFIG.swamp
  const ancientSize = map.reduce((total, row) =>
    total + row.filter(tile => tile === 'ancientForest').length, 0)
  const snowSize = map.reduce((total, row) =>
    total + row.filter(tile => tile === 'snow' || tile === 'taiga').length, 0)
  const [minMultiplier, maxMultiplier] = cfg.sizeMultiplierRange
  const sizeMultiplier = minMultiplier +
    worldDecorationRoll(0, 0, 604) * (maxMultiplier - minMultiplier)
  const target = Math.round(ancientSize * cfg.ancientForestAreaRatio * sizeMultiplier)
  if (!ancientSize || target >= snowSize) return false

  const reachable = surfaceReachableFromTemple()
  const protectedArea = Array.from({length: MAP_H}, () => new Uint8Array(MAP_W))
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const tile = map[y][x]
    if (['grass', 'forest', 'sand', 'hill', 'water', 'river', 'snow', 'taiga',
      'mountain', 'snowmountain', 'boulder'].includes(tile)) continue
    const radius = tile === 'ancientForest' ? cfg.ancientForestClearance : cfg.landmarkClearance
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      if (protectedArea[y + dy]?.[x + dx] !== undefined) protectedArea[y + dy][x + dx] = 1
    }
  }
  const allowed = Array.from({length: MAP_H}, () => new Uint8Array(MAP_W))
  const sites = []
  for (let y = cfg.edgeMargin; y < MAP_H - cfg.edgeMargin; y++) {
    for (let x = cfg.edgeMargin; x < MAP_W - cfg.edgeMargin; x++) {
      const tile = map[y][x]
      if (!['grass', 'forest', 'sand'].includes(tile) ||
          !reachable.has(keyXY(x, y)) ||
          Math.max(Math.abs(x - spawnPoint.x), Math.abs(y - spawnPoint.y)) < cfg.minTempleDistance ||
          protectedArea[y][x]) continue
      allowed[y][x] = 1
      sites.push({x, y})
    }
  }
  if (sites.length < target) return false
  const directions = [[0,-1],[1,0],[0,1],[-1,0]]
  const visited = Array.from({length: MAP_H}, () => new Uint8Array(MAP_W))
  const candidates = []
  for (const site of sites) {
    if (visited[site.y][site.x]) continue
    const component = [site]
    visited[site.y][site.x] = 1
    for (let i = 0; i < component.length; i++) {
      const p = component[i]
      for (const [dx, dy] of directions) {
        const x = p.x + dx, y = p.y + dy
        if (!allowed[y]?.[x] || visited[y][x]) continue
        visited[y][x] = 1
        component.push({x, y})
      }
    }
    if (component.length < target) continue
    const componentSet = new Set(component.map(p => keyXY(p.x, p.y)))
    for (const p of component) {
      if (directions.some(([dx, dy]) => !componentSet.has(keyXY(p.x + dx, p.y + dy)))) continue
      let wet = 0
      for (let dy = -cfg.waterSearchRadius; dy <= cfg.waterSearchRadius; dy++)
        for (let dx = -cfg.waterSearchRadius; dx <= cfg.waterSearchRadius; dx++)
          if (['water', 'river'].includes(map[p.y + dy]?.[p.x + dx])) wet++
      candidates.push({...p, componentSet, score: wet * cfg.waterPreference +
        (map[p.y][p.x] === 'forest' ? cfg.forestPreference : 0) +
        worldDecorationRoll(p.x, p.y, 601)})
    }
  }
  candidates.sort((a, b) => b.score - a.score || a.y - b.y || a.x - b.x)
  for (const origin of candidates.slice(0, cfg.seedAttempts)) {
    const selected = new Set([keyXY(origin.x, origin.y)])
    const cells = [{x: origin.x, y: origin.y}]
    const frontier = new Map()
    const add = (x, y) => {
      const key = keyXY(x, y)
      if (origin.componentSet.has(key) && !selected.has(key)) frontier.set(key, {x, y})
    }
    for (const [dx, dy] of directions) add(origin.x + dx, origin.y + dy)
    while (cells.length < target && frontier.size) {
      let best = null, bestScore = -Infinity
      for (const p of frontier.values()) {
        const neighbors = directions.reduce((sum, [dx, dy]) =>
          sum + (selected.has(keyXY(p.x + dx, p.y + dy)) ? 1 : 0), 0)
        const score = neighbors * cfg.compactness -
          Math.hypot(p.x - origin.x, p.y - origin.y) +
          worldDecorationRoll(p.x, p.y, 602) * cfg.edgeVariation
        if (score > bestScore || (score === bestScore &&
            (p.y < best.y || (p.y === best.y && p.x < best.x)))) {
          best = p
          bestScore = score
        }
      }
      frontier.delete(keyXY(best.x, best.y))
      selected.add(keyXY(best.x, best.y))
      cells.push(best)
      for (const [dx, dy] of directions) add(best.x + dx, best.y + dy)
    }
    if (cells.length !== target) continue
    const lakeCells = enclosedSwampLakes(cells, selected)
    if (target + lakeCells.length >= snowSize) continue
    const huts = cells.filter(p => directions.every(([dx, dy]) =>
      selected.has(keyXY(p.x + dx, p.y + dy))))
    if (!huts.length) continue
    huts.sort((a, b) => Math.hypot(a.x - origin.x, a.y - origin.y) -
      Math.hypot(b.x - origin.x, b.y - origin.y) || a.y - b.y || a.x - b.x)
    const hut = huts[0]
    for (const p of cells) {
      const key = keyXY(p.x, p.y)
      grasslandTrees.delete(key)
      map[p.y][p.x] = p === hut ? 'witchhut' :
        ((p.x === hut.x && p.y === hut.y - 1) ||
        (p.x === hut.x + 1 && p.y === hut.y) ||
        worldDecorationRoll(p.x, p.y, 603) >= cfg.poolFraction) ? 'swamp' : 'swamppool'
    }
    for (const p of lakeCells) map[p.y][p.x] = 'swamppool'
    return true
  }
  return false
}

function isSurfacePointReachableFromTemple(x, y) {
  return surfaceReachableFromTemple().has(keyXY(x, y))
}

function isBigBellReachableFromTemple() {
  return !!bigBellPos && map[bigBellPos.y]?.[bigBellPos.x] === 'bigbell' &&
    isSurfacePointReachableFromTemple(bigBellPos.x, bigBellPos.y)
}

function isTempleConnectedToEdge() {
  const seen = surfaceReachableFromTemple()
  for (const key of seen) {
    const [x, y] = key.split(',').map(Number)
    if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) return true
  }
  return false
}

function blankCaveMap() {
  return Array.from({length: MAP_H}, () => new Array(MAP_W).fill('cavewall'))
}

// Random z:-1 caves must not be generated against the crypt footprint.
// buildCrypt() occupies roughly x +/-3 and y +/-12 around the ruined chapel;
// this clearance also covers the maximum +/-8 tile random-walk radius, so a
// generated cave blob cannot touch the crypt even if its primary spot is
// outside the exclusion area. Larger chambers may extend farther, so each
// generated map is checked before acceptance. The final connectivity check remains as a
// defensive fallback for any future geometry changes.
let cryptCaveExclusionCenter = null

function isInsideCryptCaveExclusion(x, y) {
  const c = cryptCaveExclusionCenter
  if (!c) return false
  return Math.max(Math.abs(x - c.x) - 3, Math.abs(y - c.y) - 12) <= WORLD_GEN_CONFIG.caves.cryptClearance
}

function isCaveMapTouchingCryptExclusion(cm) {
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (cm[y][x] !== 'cavewall' && isInsideCryptCaveExclusion(x, y)) return true
  }
  return false
}

function isSegmentTouchingCryptExclusion(a, b) {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0
    const x = Math.round(a.x + (b.x - a.x) * t)
    const y = Math.round(a.y + (b.y - a.y) * t)
    if (isInsideCryptCaveExclusion(x, y)) return true
  }
  return false
}

// A compact winding cave or a broader chamber cave. Bounds and steps vary per
// entrance; the latter uses several connected irregular rooms.
function carveShallowCave(cm, spot, style) {
  const cfg = WORLD_GEN_CONFIG.caves.shallow
  const radiusRange = style === 'chambers' ? cfg.chamberRadiusRange : cfg.walkRadiusRange
  const radius = randInt(radiusRange[0], radiusRange[1])
  const minX = Math.max(2, spot.x - radius), maxX = Math.min(MAP_W - 3, spot.x + radius)
  const minY = Math.max(2, spot.y - radius), maxY = Math.min(MAP_H - 3, spot.y + radius)
  if (style === 'walk') {
    let x = spot.x, y = spot.y
    const steps = randInt(cfg.walkStepsRange[0], cfg.walkStepsRange[1])
    for (let step = 0; step < steps; step++) {
      cm[y][x] = 'cavefloor'
      // Cardinal moves keep the dug path connected, including narrow caves.
      const [dx, dy] = pick([[0, -1], [0, 1], [-1, 0], [1, 0]])
      x = Math.max(minX, Math.min(maxX, x + dx))
      y = Math.max(minY, Math.min(maxY, y + dy))
    }
    return
  }
  const rooms = [{x: spot.x, y: spot.y}]
  const count = randInt(cfg.chamberCountRange[0], cfg.chamberCountRange[1])
  for (let i = 1; i < count; i++) rooms.push({
    x: randInt(minX + 2, maxX - 2), y: randInt(minY + 2, maxY - 2)})
  for (const room of rooms) {
    const rx = randInt(cfg.chamberRadiusXRange[0], cfg.chamberRadiusXRange[1]), ry = randInt(cfg.chamberRadiusYRange[0], cfg.chamberRadiusYRange[1])
    for (let y = Math.max(minY, room.y - ry); y <= Math.min(maxY, room.y + ry); y++)
      for (let x = Math.max(minX, room.x - rx); x <= Math.min(maxX, room.x + rx); x++)
        if (((x - room.x) / rx) ** 2 + ((y - room.y) / ry) ** 2 <= cfg.chamberFillThreshold && chance(cfg.chamberFillChance))
          cm[y][x] = 'cavefloor'
    cm[room.y][room.x] = 'cavefloor'
  }
  for (let i = 1; i < rooms.length; i++) {
    let x = rooms[i - 1].x, y = rooms[i - 1].y
    while (x !== rooms[i].x || y !== rooms[i].y) {
      cm[y][x] = 'cavefloor'
      if (x !== rooms[i].x && (y === rooms[i].y || chance(cfg.corridorHorizontalBias))) x += Math.sign(rooms[i].x - x)
      else y += Math.sign(rooms[i].y - y)
    }
    cm[y][x] = 'cavefloor'
  }
}

// A goal-biased digger wanders during generation; a distance field bounds its
// work and guarantees a dry cardinal route without crossing protected regions.
function carveShallowEntranceTrail(cm, from, to) {
  const cfg = WORLD_GEN_CONFIG.caves.shallow.entranceTrail
  const hut = villageHuts.find(h => h.mausoleum)
  const x1=Math.max(1,Math.min(from.x,to.x)-cfg.margin),x2=Math.min(MAP_W-2,Math.max(from.x,to.x)+cfg.margin)
  const y1=Math.max(1,Math.min(from.y,to.y)-cfg.margin),y2=Math.min(MAP_H-2,Math.max(from.y,to.y)+cfg.margin)
  const allowed=(x,y)=>x>=x1&&x<=x2&&y>=y1&&y<=y2&&!isInsideCryptCaveExclusion(x,y)&&
    !(hut&&x>=hut.x-4&&x<=hut.x+4&&y>=hut.y-7&&y<=hut.y+1)
  if(!allowed(from.x,from.y)||!allowed(to.x,to.y))return false
  const dirs=[[0,-1],[1,0],[0,1],[-1,0]],queue=[to],distance=new Map([[keyXY(to.x,to.y),0]])
  for(let i=0;i<queue.length;i++)for(const [dx,dy] of dirs){
    const p={x:queue[i].x+dx,y:queue[i].y+dy},key=keyXY(p.x,p.y)
    if(!allowed(p.x,p.y)||distance.has(key))continue
    distance.set(key,distance.get(keyXY(queue[i].x,queue[i].y))+1);queue.push(p)
  }
  const initial=distance.get(keyXY(from.x,from.y))
  if(initial===undefined)return false
  let path=[{...from}],positions=new Map([[keyXY(from.x,from.y),0]]),lastDirection=-1
  const wanderSteps=Math.ceil(initial*cfg.wanderStepsFactor)
  for(let step=0;step<wanderSteps+queue.length;step++){
    const p=path[path.length-1],d=distance.get(keyXY(p.x,p.y))
    if(d===0)break
    let options=dirs.map(([dx,dy],direction)=>({x:p.x+dx,y:p.y+dy,direction}))
      .filter(q=>distance.has(keyXY(q.x,q.y)))
    // Once the wandering budget is spent, every step gets closer to the goal.
    const advancing=step>=wanderSteps||chance(cfg.goalBias)
    if(advancing)options=options.filter(q=>distance.get(keyXY(q.x,q.y))===d-1)
    const fresh=options.filter(q=>!positions.has(keyXY(q.x,q.y)))
    if(fresh.length)options=fresh
    const forward=options.find(q=>q.direction===lastDirection)
    const next=forward&&chance(cfg.persistence)?forward:pick(options)
    lastDirection=next.direction
    const key=keyXY(next.x,next.y),old=positions.get(key)
    if(old!==undefined){
      for(const q of path.slice(old+1))positions.delete(keyXY(q.x,q.y))
      path.length=old+1
    }else{positions.set(key,path.length);path.push({x:next.x,y:next.y})}
  }
  if(path[path.length-1].x!==to.x||path[path.length-1].y!==to.y)return false
  for(const p of path)if(cm[p.y][p.x]!=='caveentrance')cm[p.y][p.x]='cavefloor'
  return true
}

// Geomancy obstacles belong to the existing global Z maps, not local
// virtual rooms. Preserve mandatory transitions and connectivity even when
// cavern masks overlap. All placement uses world RNG at generation time.
// A Ruins rock must leave every cardinal connection intact without
// crossing a trap or relying on a door that could still be locked.
function dwarvenStoneHasSafeDetour(terrain, x, y, trapBlocked, range) {
  const dirs = [[0,-1],[1,0],[0,1],[-1,0]]
  const walk = (xx,yy) => (xx !== x || yy !== y) &&
    !!TILE[terrain[yy]?.[xx]]?.walk && !trapBlocked.has(keyXY(xx,yy))
  // A doorway may be essential to a key dependency. Leave its approach alone.
  if (dirs.some(([dx,dy]) => {
    const tile = terrain[y+dy]?.[x+dx]
    return isClosedDungeonDoorTile(tile) || isLockedDungeonDoorTile(tile)
  })) return false
  const neighbors = dirs.map(([dx,dy])=>({x:x+dx,y:y+dy})).filter(p=>walk(p.x,p.y))
  if (neighbors.length < 2) return true
  const queue = [neighbors[0]], seen = new Set([keyXY(queue[0].x,queue[0].y)])
  for (let i=0;i<queue.length;i++) {
    const p=queue[i]
    for (const [dx,dy] of dirs) {
      const xx=p.x+dx,yy=p.y+dy,key=keyXY(xx,yy)
      if (Math.abs(xx-x)>range || Math.abs(yy-y)>range || seen.has(key) || !walk(xx,yy)) continue
      seen.add(key);queue.push({x:xx,y:yy})
    }
  }
  return neighbors.every(p=>seen.has(keyXY(p.x,p.y)))
}

function placeGeomancyStoneObstacles() {
  const cfg = WORLD_GEN_CONFIG.geomancyStones
  if (!cfg || !Array.isArray(cfg.shallowCaves) || !Array.isArray(cfg.deepCaves))
    throw Error('Missing Geomancy obstacle-generation configuration')
  const dirs = DIRS8
  const floorTile = new Set(['cavefloor', 'cavefloor2', 'marble'])
  const safety = (terrain, x, y, z, specialRubble = false, trapBlocked = null) => {
    const tile = terrain[y]?.[x]
    if (!floorTile.has(tile)) return false
    if (groundItems.some(g => g.x === x && g.y === y && (g.level ?? 0) === z &&
        (g.levelKind || (z === 0 ? 'surface' : 'chain')) === 'chain')) return false
    if (z <= -9 && deepLevels[chainDepthForZ(z) - 2]?.mineExcavations?.some(d =>
        d.x === x && d.y === y && !d.removed)) return false
    const radius = cfg.landingClearance
    for (let yy = Math.max(0,y-radius); yy <= Math.min(MAP_H-1,y+radius); yy++)
      for (let xx = Math.max(0,x-radius); xx <= Math.min(MAP_W-1,x+radius); xx++) {
        const neighbor = terrain[yy]?.[xx]
        if (CAVE_TRANSITION_TILES.has(neighbor) ||
            ['dwarvenkey','dwarvenstove','dwarvenlever','dwarvenleverpulled','dwarventhrone',
              'dwarvencrate','dwarvenpressureplate','dwarvencrusherpinch'].includes(neighbor)) return false
      }
    const open = (xx,yy) => (xx !== x || yy !== y) && !!TILE[terrain[yy]?.[xx]]?.walk
    const neighbors = dirs.filter(([dx,dy]) => !!TILE[terrain[y+dy]?.[x+dx]]?.walk)
    if (neighbors.length < (specialRubble ? 2 : 3)) return false
    // A new obstruction must not disconnect any adjacent passages. Check a
    // local neighborhood, accepting only a conservative safe placement.
    const start = {x:x+neighbors[0][0],y:y+neighbors[0][1]}
    const seen = new Set([keyXY(start.x,start.y)]), queue = [start]
    const range = cfg.neighborSearchRadius
    for (let at=0;at<queue.length;at++) {
      const point=queue[at]
      for (const [dx,dy] of dirs) {
        const xx=point.x+dx,yy=point.y+dy, key=keyXY(xx,yy)
        if (Math.abs(xx-x)>range || Math.abs(yy-y)>range || seen.has(key) || !open(xx,yy)) continue
        // Don't count corner-squeezing through two occupied orthogonal cells.
        if (dx && dy && !open(point.x+dx,point.y) && !open(point.x,point.y+dy)) continue
        seen.add(key);queue.push({x:xx,y:yy})
      }
    }
    return neighbors.every(([dx,dy])=>seen.has(keyXY(x+dx,y+dy))) &&
      (!trapBlocked || dwarvenStoneHasSafeDetour(terrain,x,y,trapBlocked,range))
  }
  const place = (terrain, localMasks, z, range, floorFilter, rubble = false, trapBlocked = null, guardSlots = null) => {
    const traps = trapBlocked ? deepLevels[chainDepthForZ(z) - 2].traps || [] : []
    const desired = randInt(range[0],range[1]), candidates=[]
    for (let y=2;y<MAP_H-2;y++) for (let x=2;x<MAP_W-2;x++) {
      if (!floorTile.has(terrain[y]?.[x]) ||
          !floorFilter(x,y,terrain[y][x])) continue
      const neighbors = DIRS8.map(([dx,dy])=>terrain[y+dy]?.[x+dx])
      const walls = neighbors.filter(tile=>!TILE[tile]?.walk).length
      // Rocks favor chamber edges; a few open-room candidates remain.
      if (walls >= (rubble ? 1 : 1) || (x+y)%7===0) candidates.push({x,y})
    }
    let built=0
    while (candidates.length && built<desired) {
      const idx=randInt(0,candidates.length-1),{x,y}=candidates.splice(idx,1)[0]
      if (guardSlots?.has(keyXY(x,y)) || !safety(terrain,x,y,z,rubble,trapBlocked)) continue
      const underlay=terrain[y][x],to=rubble?'dwarvenrubble':'boulder'
      terrain[y][x]=to
      if (traps.some(({trigger}) => Math.max(Math.abs(x-trigger.x),Math.abs(y-trigger.y)) <= 3 &&
          !DungeonTraps.usefulThroughRoute(terrain,trigger.x,trigger.y))) {
        terrain[y][x]=underlay
        continue
      }
      for (const local of localMasks || []) if (local !== terrain && local[y]?.[x] === underlay)
        local[y][x]=to
      tileUnderlays[tileUnderlayKey(x,y,z)]=underlay
      built++
    }
    // The range is a density target, not a mandatory feature or route. A
    // confined cave may have fewer safe placements than requested. Never
    // discard otherwise valid world geometry to satisfy optional rocks.
    return built
  }
  // Each local cave mask refers to a region of the same global map.
  for (const [index,cm] of caveMaps.entries()) {
    if (caves[index]?.crypt) continue // legacy Crypt is deliberately excluded
    place(undergroundMap,caveMaps,-1,cfg.shallowCaves,(x,y,t)=>cm[y]?.[x]===t)
  }
  const deep = deepLevels[0]
  for (const cm of deep?.caveMaps || []) {
    place(deep.map,deep.caveMaps,-2,cfg.deepCaves,(x,y,t)=>cm[y]?.[x]===t)
  }
  for (let i=1;i<deepLevels.length;i++) {
    const level=deepLevels[i],z=chainZForDepth(i+2)
    if (!level || level.kind === 'unused') continue
    const mine=level.kind==='dwarvenMines'
    const range=mine?cfg.mines:cfg.fortAndRuins
    // Reserve entire transit halls and gallery firing lanes before picking
    // optional rocks. Other safe candidates on this same floor fill the quota.
    const reserved = new Set()
    for (const room of level.rooms || []) {
      if (room.stairRoom || room.gallery)
        for (const {x,y} of dwarvenRoomInterior(room)) reserved.add(keyXY(x,y))
    }
    // Imported doorways promise three open floor tiles beside each leaf and
    // flanking wall cell. Optional Geomancy boulders must not fill them later.
    for (const key of dwarvenImportedDoorClearance(level)) reserved.add(key)
    const trapBlocked = level.kind === 'dwarvenRuins'
      ? new Set((level.traps || []).map(t=>keyXY(t.trigger.x,t.trigger.y))) : null
    const throneHall = level.rooms?.find(room => room.landmark === 'throneHall')
    const guardSlots = new Set(Object.values(throneHall?.tacticalSlots || {}).flat()
      .map(({x,y}) => keyXY(x,y)))
    const cage = mine ? level.mineCagePad : null
    const clearOfCage = (x,y) => !cage || Math.max(Math.abs(x-cage.x),Math.abs(y-cage.y)) > 1
    place(level.map,level.caveMaps,z,range,(x,y)=>clearOfCage(x,y) && !reserved.has(keyXY(x,y)),
      false,trapBlocked,guardSlots)
    if (mine) place(level.map,level.caveMaps,z,cfg.mineRubble,clearOfCage,true)
  }
  return true
}

async function generateCaves() {
  dungeonShortcuts = []
  const cfg = WORLD_GEN_CONFIG.caves.shallow
  cryptCaveExclusionCenter = null
  for (let y = 1; y < MAP_H - 1 && !cryptCaveExclusionCenter; y++) for (let x = 1; x < MAP_W - 1; x++) {
    if (surfaceMap?.[y]?.[x] === 'ruinedchapel') {
      cryptCaveExclusionCenter = {x, y}
      break
    }
  }
  caves = []
  caveMaps = []
  undergroundMap = blankCaveMap()
  const mausoleumHut = villageHuts.find(h => h.mausoleum)
  const mausoleumBounds = mausoleumHut ? {minX: mausoleumHut.x - 4, maxX: mausoleumHut.x + 4,
    minY: mausoleumHut.y - 7, maxY: mausoleumHut.y + 1} : null
  const villageCaveClearance = WORLD_GEN_CONFIG.caves.villageEntranceClearance
  const candidates = []
  for (let y = 2; y < MAP_H - 2; y++) for (let x = 2; x < MAP_W - 2; x++) {
    if (map[y][x] !== 'mountain' && map[y][x] !== 'snowmountain') continue
    if (villageHuts.some(h =>
      Math.max(Math.abs(x - h.x), Math.abs(y - h.y)) <= villageCaveClearance)) continue
    const edge = DIRS8.some(([dx, dy]) => {
      const t = map[y + dy] && map[y + dy][x + dx]
      return t && TILE[t] && TILE[t].walk
    })
    if (edge && !isInsideCryptCaveExclusion(x, y)) candidates.push({x, y})
  }
  for (let i = 0; i < cfg.attemptedCaves; i++) {
    let spot = null
    for (let tries = 0; tries < cfg.placementTries && !spot; tries++) {
      const c = pick(candidates)
      if (c && caves.every(v => Math.max(Math.abs(v.x - c.x), Math.abs(v.y - c.y)) > cfg.minPrimarySeparation)) spot = c
    }
    if (!spot) continue
    const entrances = [spot]
    if (i === 0 || (cfg.extraEntranceChance > 0 && chance(cfg.extraEntranceChance))) {
      const second = candidates.find(c => c !== spot &&
          Math.max(Math.abs(c.x - spot.x), Math.abs(c.y - spot.y)) >= cfg.secondEntranceMinDistance &&
          Math.max(Math.abs(c.x - spot.x), Math.abs(c.y - spot.y)) <= cfg.secondEntranceMaxDistance &&
          !isSegmentTouchingCryptExclusion(spot, c))
        || candidates.find(c => c !== spot && !isSegmentTouchingCryptExclusion(spot, c))
      if (second) entrances.push(second)
    }
    const style = chance(cfg.walkStyleChance) ? 'walk' : 'chambers'
    const cave = {x: spot.x, y: spot.y, style,
      entrances: entrances.map(p => ({x: p.x, y: p.y}))}
    const cm = blankCaveMap()
    carveShallowCave(cm, spot, style)
    for (const entrance of entrances) {
      for (let yy = entrance.y - cfg.entranceCarveDepth; yy <= entrance.y; yy++) for (let xx = entrance.x - cfg.entranceCarveWidth; xx <= entrance.x + cfg.entranceCarveWidth; xx++) {
        if (xx >= 0 && yy >= 0 && xx < MAP_W && yy < MAP_H) cm[yy][xx] = 'cavefloor'
      }
      cm[entrance.y][entrance.x] = 'caveentrance'
    }
    if (entrances.length > 1 && !carveShallowEntranceTrail(cm, entrances[0], entrances[1])) continue
    for (const entrance of entrances) cm[entrance.y][entrance.x] = 'caveentrance'
    if (isCaveMapTouchingCryptExclusion(cm)) continue
    if (mausoleumBounds) {
      let overlaps = false
      for (let y = mausoleumBounds.minY; y <= mausoleumBounds.maxY && !overlaps; y++)
        for (let x = mausoleumBounds.minX; x <= mausoleumBounds.maxX; x++)
          if (cm[y]?.[x] === 'cavefloor' || cm[y]?.[x] === 'caveentrance') { overlaps = true; break }
      if (overlaps) continue
    }
    for (const entrance of entrances) map[entrance.y][entrance.x] = 'caveentrance'
    caveMaps.push(cm)
    caves.push(cave)
    for (const entrance of entrances) candidates.splice(candidates.indexOf(entrance), 1)
  }
  for (const cm of caveMaps) {
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      if (cm[y][x] !== 'cavewall') undergroundMap[y][x] = cm[y][x]
    }
  }
  undergroundDiscoveredL1 = Array.from({length: MAP_H}, () => new Array(MAP_W).fill(false))
  // Two caves' floor blobs can overlap in world space (they're only kept
  // >10 tiles apart at their primary spot, not along their whole random
  // walk), so the merge above can let one cave's plain floor tile paint
  // over a neighboring cave's entrance tile. Re-stamp every entrance last
  // so you always land on (and can always leave from) the exact tile you
  // came in through.
  for (const cave of caves) {
    for (const entrance of cave.entrances) {
      if (undergroundMap[entrance.y] && undergroundMap[entrance.y][entrance.x] !== undefined) {
        undergroundMap[entrance.y][entrance.x] = 'caveentrance'
      }
    }
  }
  if (isMausoleumAdjacentToRandomCave()) return false
  buildCrypt()
  buildCryptLevel2()
  const cryptInvalid = isCryptConnectedToRandomCave()
  // Try independent placement orders before rejecting the whole world.
  // Work on copies so a failed trial cannot leave orphaned stair tiles behind.
  let deep = null
  for (let trial = 0; trial < WORLD_GEN_CONFIG.caves.deep.generationTrials; trial++) {
    const trialMaps = caveMaps.map(cm => cm.map(row => row.slice()))
    const trialMap = undergroundMap.map(row => row.slice())
    const candidate = generateDeepLevel(caves, trialMaps, trialMap, 'cavefloor', 'cavefloor2', 'cavedown', 'caveup')
    if (candidate.caves.length < WORLD_GEN_CONFIG.caves.deep.minimumCaves || !candidate.caves.some(c => c.style === 'silhouette')) continue
    caveMaps = trialMaps
    undergroundMap = trialMap
    deep = candidate
    break
  }
  if (!deep) return false
  deepLevels = [deep]
  // z:-3 is reserved for the Dwarven Fort. It is the third level in the
  // generic chain and is not generated as a random cave blob.
  deepLevels.push({
    map: blankCaveMap(),
    caveMaps: [],
    caves: [],
    discovered: Array.from({length: MAP_H}, () => new Array(MAP_W).fill(false))
  })
  if (!buildDwarvenRuin(deepLevels[1])) return false
  // The surface Fort gate must belong to the Temple's walkable component.
  // Candidate selection already enforces this, and this check remains as a
  // defensive invariant against future terrain/gate-placement changes.
  if (!dwarvenRuin || !isSurfacePointReachableFromTemple(dwarvenRuin.x, dwarvenRuin.y)) return false
  // More cave entrances must never put a random cave mouth next to the gate.
  const fortTooClose = dwarvenRuin && caves.some(c => !c.crypt && (c.entrances || []).some(e =>
    Math.max(Math.abs(e.x - dwarvenRuin.x), Math.abs(e.y - dwarvenRuin.y)) <= 15))
  if (fortTooClose) return false
  if (!(await buildDwarvenRuinsStratum())) return false
  if (!buildDwarvenMinesStratum()) return false
  placeDwarvenFortHole()
  initializeMausoleum()
  if (!placeGeomancyStoneObstacles()) return false
  // Optional boulders are placed after furnishing. Re-check fortification
  // windows last, so no later blocking prop can leave a one-sided slit.
  if (typeof DwarvenRuinsLevels !== 'undefined')
    for (const level of deepLevels) DwarvenRuinsLevels.repairFortifications(level)
  undergroundDiscovered = undergroundDiscoveredL1
  return !cryptInvalid
}

// A shaft can only land on a marble tile already belonging to the Fort.
// Never excavate a corridor or breach a Fort wall to connect a distant cave.
// Require a direct dry route from the existing gate, with no doors or locks.
function ensureDwarvenFortHoleLanding(x, y) {
  const fort = deepLevels[1]
  const fortMap = fort?.map
  const fortCave = fort?.caveMaps?.[dwarvenRuin?.caveIndex]
  if (!fortMap || !fortCave || !dwarvenRuin ||
      fortMap[y]?.[x] !== 'marble' || fortCave[y]?.[x] !== 'marble') return false
  const gate = {x:dwarvenRuin.x,y:dwarvenRuin.y}
  if (fortMap[gate.y]?.[gate.x] !== 'dwarvenfortexit') return false
  const dirs = [[0,-1],[1,0],[0,1],[-1,0]]
  const queue = [gate], seen = new Set([keyXY(gate.x,gate.y)])
  for (let i=0;i<queue.length;i++) {
    const p=queue[i]
    for (const [dx,dy] of dirs) {
      const nx=p.x+dx,ny=p.y+dy,k=keyXY(nx,ny)
      if (seen.has(k) || fortMap[ny]?.[nx] !== 'marble') continue
      if (nx===x && ny===y) return true
      seen.add(k);queue.push({x:nx,y:ny})
    }
  }
  return false
}

// The hole lives on reachable z:-2 grotto floor directly over an existing,
// gate-accessible Fort floor tile on z:-3; neither level is excavated to fit.
function placeDwarvenFortHole() {
  const deep=deepLevels[0]
  const fort=deepLevels[1]
  const cfg=WORLD_GEN_CONFIG.caves.deep
  if (!deep?.map || !fort?.map || !dwarvenRuin || !chance(cfg.fortHoleChance)) return
  const fortCave=fort.caveMaps?.[dwarvenRuin.caveIndex]
  if (!fortCave) return
  const queue=[],distances=new Map()
  for(const cave of deep.caves||[])for(const p of cave.entrances||[]) {
    if(deep.map[p.y]?.[p.x]!=='caveup') continue
    const k=keyXY(p.x,p.y)
    if(distances.has(k))continue
    queue.push({x:p.x,y:p.y});distances.set(k,0)
  }
  for(let i=0;i<queue.length;i++) {
    const p=queue[i],distance=distances.get(keyXY(p.x,p.y))
    for(const [dx,dy] of DIRS8) {
      const x=p.x+dx,y=p.y+dy,k=keyXY(x,y)
      if(distances.has(k)||!TILE[deep.map[y]?.[x]]?.walk)continue
      distances.set(k,distance+1);queue.push({x,y})
    }
  }
  const spots=[]
  for(const [k,distance] of distances) {
    if(distance<cfg.fortHoleMinStairDistance)continue
    const [x,y]=k.split(',').map(Number)
    if(deep.map[y][x]!=='cavefloor2' || fort.map[y]?.[x]!=='marble' ||
       fortCave[y]?.[x]!=='marble')continue
    if(groundItems.some(g=>(g.level===-2||g.level===-3)&&g.x===x&&g.y===y)||
       enemies.some(e=>e.alive&&(e.level===-2||e.level===-3)&&e.x===x&&e.y===y)||
       npcs.some(n=>n.x===x&&n.y===y&&(n.level===-2||n.level===-3)))continue
    if(!deep.caveMaps.some(cm=>cm[y]?.[x]==='cavefloor2'))continue
    spots.push({x,y})
  }
  // Prefer the gate-side interior when several natural vertical intersections
  // exist. No candidate can create a new corridor or bypass a locked room.
  spots.sort((a,b)=>Math.abs(a.x-dwarvenRuin.x)+Math.abs(a.y-dwarvenRuin.y)-
    Math.abs(b.x-dwarvenRuin.x)-Math.abs(b.y-dwarvenRuin.y))
  const first=spots.length?randInt(0,Math.min(9,spots.length-1)):-1
  for(let i=0;i<spots.length;i++) {
    const site=spots[(first+i)%spots.length]
    if(!ensureDwarvenFortHoleLanding(site.x,site.y))continue
    deep.map[site.y][site.x]='dwarvenhole'
    for(const cm of deep.caveMaps)if(cm[site.y]?.[site.x]==='cavefloor2')
      cm[site.y][site.x]='dwarvenhole'
    return
  }
}

// The crypt must remain a separate z:-1 region. Check the actual merged
// map, since overlapping cave templates can create a route even when the
// cave descriptors themselves are far apart.
function isMausoleumAdjacentToRandomCave() {
  const mausoleumHut = villageHuts.find(h => h.mausoleum)
  if (!mausoleumHut) return false

  // Surface rule: random cave mouths must not spawn right beside the village.
  // A 4-tile Chebyshev clearance keeps entrances visibly outside the settlement
  // instead of allowing cases such as an entrance only two tiles from a hut.
  const VILLAGE_CAVE_CLEARANCE = WORLD_GEN_CONFIG.caves.villageEntranceClearance

  // Underground rule: the mausoleum is a 9x9 template whose walkable/stamped
  // interior occupies x = hut.x-3..hut.x+3 and y = hut.y-6..hut.y.
  // Keep one extra tile of breathing room around that footprint so a random
  // cave cannot touch or bleed into the mausoleum when the maps are merged.
  const mausoleumMinX = mausoleumHut.x - 4
  const mausoleumMaxX = mausoleumHut.x + 4
  const mausoleumMinY = mausoleumHut.y - 7
  const mausoleumMaxY = mausoleumHut.y + 1

  for (let i = 0; i < caves.length; i++) {
    const cave = caves[i]
    if (cave.crypt) continue

    for (const e of (cave.entrances || [])) {
      if (villageHuts.some(h =>
        Math.max(Math.abs(e.x - h.x), Math.abs(e.y - h.y)) <= VILLAGE_CAVE_CLEARANCE
      )) return true
    }

    const cm = caveMaps[i]
    if (!cm) continue
    for (let y = mausoleumMinY; y <= mausoleumMaxY; y++) {
      for (let x = mausoleumMinX; x <= mausoleumMaxX; x++) {
        if (cm[y]?.[x] === 'cavefloor' || cm[y]?.[x] === 'caveentrance') return true
      }
    }
  }
  return false
}

function isCryptConnectedToRandomCave() {
  if (cryptCaveIndex < 0) return false
  const crypt = caves[cryptCaveIndex]
  const entrance = crypt?.entrances?.[0]
  if (!entrance) return false
  const queue = [entrance]
  const seen = new Set([keyXY(entrance.x, entrance.y)])
  while (queue.length) {
    const p = queue.shift()
    for (let i = 0; i < caves.length; i++) {
      if (i === cryptCaveIndex || caves[i]?.crypt) continue
      if ((caves[i].entrances || []).some(e => e.x === p.x && e.y === p.y)) return true
      if (caveMaps[i]?.[p.y]?.[p.x] === 'cavefloor') return true
    }
    for (const [dx, dy] of DIRS8) {
      const x = p.x + dx, y = p.y + dy
      if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue
      const key = keyXY(x, y)
      if (seen.has(key) || !TILE[undergroundMap[y][x]]?.walk) continue
      seen.add(key)
      queue.push({x, y})
    }
  }
  return false
}

// The chapel's crypt is deliberately compact: a long central aisle with
// coffins pressed into either wall.
function buildCrypt() {
  cryptCaveIndex = -1
  let chapel = null
  for (let y = 1; y < MAP_H - 1 && !chapel; y++) for (let x = 1; x < MAP_W - 1; x++)
    if (surfaceMap[y]?.[x] === 'ruinedchapel') {
      chapel = {x, y}
      break
    }
  if (!chapel) return
  const cm = blankCaveMap(), x0 = chapel.x, y0 = chapel.y
  const minX = Math.max(2, x0 - 3), maxX = Math.min(MAP_W - 3, x0 + 3)
  const minY = Math.max(2, y0 - 12), maxY = Math.min(MAP_H - 3, y0 + 12)
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) cm[y][x] = 'cryptfloor'
  cm[y0][x0] = 'caveentrance'
  const graves = []
  for (let y = minY + 2; y <= maxY - 2; y += 3) {
    for (const x of [minX + 1, maxX - 1]) {
      cm[y][x] = 'coffin'
      graves.push({x, y})
    }
  }
  const shuffledGraves = graves.slice()
  for (let i = shuffledGraves.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [shuffledGraves[i], shuffledGraves[j]] = [shuffledGraves[j], shuffledGraves[i]]
  }
  const inscriptions = {}
  shuffledGraves.forEach((g, i) => {
    if (i < CRYPT_INSCRIPTIONS.length) inscriptions[keyXY(g.x, g.y)] = CRYPT_INSCRIPTIONS[i]
    else if (i === CRYPT_INSCRIPTIONS.length) inscriptions[keyXY(g.x, g.y)] = 'Stone coffin. It\'s empty.'
    else inscriptions[keyXY(g.x, g.y)] = 'Stone coffin. The slab is heavy.'
  })
  const cave = {
    x: x0,
    y: y0,
    entrances: [{x: x0, y: y0}],
    crypt: true,
    graves: graves.map(g => keyXY(g.x, g.y)),
    inscriptions
  }
  cryptCaveIndex = caves.length
  caves.push(cave)
  caveMaps.push(cm)
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) if (cm[y][x] !== 'cavewall') undergroundMap[y][x] = cm[y][x]
}

// A tighter, darker, more claustrophobic crypt level lives beneath the
// first. Reached only via a dedicated staircase at the southernmost,
// centre tile of the first level's aisle - never via the generic shared
// cavedown/caveup chain (which never touches z:-2, this level's z). Level
// 1 itself is untouched here beyond stamping that one staircase tile.
function buildCryptLevel2() {
  cryptLevel2 = null
  if (cryptCaveIndex < 0) return
  const crypt = caves[cryptCaveIndex]
  const cm1 = caveMaps[cryptCaveIndex]
  if (!crypt || !cm1) return
  const x0 = crypt.x
  let stairY = -1
  for (let y = MAP_H - 1; y >= 0; y--) {
    if (cm1[y] && cm1[y][x0] === 'cryptfloor') {
      stairY = y
      break
    }
  }
  if (stairY < 0) return
  cm1[stairY][x0] = 'cryptstairsdown'
  if (undergroundMap[stairY] && undergroundMap[stairY][x0] !== undefined) undergroundMap[stairY][x0] = 'cryptstairsdown'

  const cm2 = blankCaveMap()
  const minX = Math.max(2, x0 - 2), maxX = Math.min(MAP_W - 3, x0 + 2)
  const minY = Math.max(2, stairY - 16), maxY = Math.min(MAP_H - 3, stairY)
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) cm2[y][x] = 'crypt2floor'
  cm2[stairY][x0] = 'cryptstairsup'

  // Collapsed sections along the edges break up the corridor so it never
  // reads as a clean, uniform hallway like the level above.
  for (let i = 0; i < Math.max(3, Math.round((maxY - minY) * 0.3)); i++) {
    const y = randInt(minY + 1, maxY - 1), x = chance(0.5) ? minX : maxX
    if (cm2[y][x] === 'crypt2floor') cm2[y][x] = 'cryptrubble'
  }
  // A few forced pinch points make the passage genuinely tighter than
  // level 1's open aisle.
  for (let i = 0; i < 3; i++) {
    const y = randInt(minY + 3, maxY - 3)
    if (chance(0.5)) cm2[y][minX] = 'cavewall'
    else cm2[y][maxX] = 'cavewall'
  }
  // Burial niches lining the walls - decorative only.
  for (let y = minY + 1; y < maxY; y += 2) {
    if (cm2[y][minX - 1] !== undefined && cm2[y][minX - 1] === 'cavewall' && chance(0.6)) cm2[y][minX - 1] = 'crypt2niche'
    if (cm2[y][maxX + 1] !== undefined && cm2[y][maxX + 1] === 'cavewall' && chance(0.6)) cm2[y][maxX + 1] = 'crypt2niche'
  }
  // A cluster of sarcophagi down the centre line - one is a trap, the
  // rest are just atmosphere.
  const spots = []
  for (let y = minY + 2; y < maxY - 1; y += 3) if (cm2[y][x0] === 'crypt2floor') spots.push({x: x0, y})
  for (let i = spots.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [spots[i], spots[j]] = [spots[j], spots[i]]
  }
  let trapPos = null
  spots.forEach((spot, i) => {
    if (i === 0) {
      cm2[spot.y][spot.x] = 'crypttrap'
      trapPos = {x: spot.x, y: spot.y}
    } else cm2[spot.y][spot.x] = 'sarcophagus'
  })

  // A forgotten burial chamber at the far, deepest end holds a long-dead
  // explorer and the treasure map.
  const explorerSpot = {x: x0, y: Math.min(maxY, minY + 1)}
  if (cm2[explorerSpot.y] && cm2[explorerSpot.y][explorerSpot.x] === 'crypt2floor' &&
    !(trapPos && trapPos.x === explorerSpot.x && trapPos.y === explorerSpot.y)) {
    groundItems.push({
      x: explorerSpot.x, y: explorerSpot.y, kind: 'explorerremains', level: -2, levelKind: 'crypt2', looted: false,
      description: CRYPT2_EXPLORER_FLAVOR
    })
  }

  cryptLevel2 = {
    map: cm2,
    discovered: Array.from({length: MAP_H}, () => new Array(MAP_W).fill(false)),
    x: x0, y: stairY, trapSprung: false, trapPos,
  }
}

// A constructed ruin deliberately occupies a broad, two-screen footprint.
// The same world coordinates are used on the surface and below, keeping the
// gate's descent intuitive and making the layout persist in saves.
let dwarvenRuin = null

function dungeonRoomHasSeparation(rooms, candidate, separation) {
  return rooms.every(room => candidate.x > room.x + room.w + separation ||
    candidate.x + candidate.w + separation < room.x ||
    candidate.y > room.y + room.h + separation ||
    candidate.y + candidate.h + separation < room.y)
}

function carveDungeonRoomConnection(carveWide, a, b, cfg) {
  const carveCorridor = (x1, y1, x2, y2) => {
    const sx = Math.sign(x2 - x1), sy = Math.sign(y2 - y1)
    while (x1 !== x2) {
      carveWide(x1, y1, chance(cfg.corridorWideChance) ? 3 : 2)
      x1 += sx
    }
    while (y1 !== y2) {
      carveWide(x1, y1, chance(cfg.corridorWideChance) ? 3 : 2)
      y1 += sy
    }
    carveWide(x2, y2, 2)
  }
  if (chance(cfg.corridorHorizontalFirstChance)) {
    carveCorridor(a.cx, a.cy, b.cx, a.cy)
    carveCorridor(b.cx, a.cy, b.cx, b.cy)
  } else {
    carveCorridor(a.cx, a.cy, a.cx, b.cy)
    carveCorridor(a.cx, b.cy, b.cx, b.cy)
  }
}

// The entrance statues are transparent props, so clear their ground before
// stamping them. Keep a consistent snowy approach when the gate borders snow;
// otherwise preserve sand and replace mountains/tree cover with bare grass.
function stampDwarvenSurfaceGate(x0, y0) {
  const columnXs = [x0 - 1, x0 + 1].filter(x => x >= 0 && x < MAP_W)
  const snowy = [x0, ...columnXs].some(x =>
    ['snow', 'snowmountain', 'taiga'].includes(map[y0][x]))
  map[y0][x0] = 'dwarvengate'
  grasslandTrees.delete(keyXY(x0, y0))
  for (const x of columnXs) {
    const underlayKey = tileUnderlayKey(x, y0)
    tileUnderlays[underlayKey] = snowy ? 'snow' : map[y0][x] === 'sand' ? 'sand' : 'grass'
    grasslandTrees.delete(keyXY(x, y0))
    map[y0][x] = 'dwarvenstatue'
  }
  if (surfaceMap) {
    surfaceMap[y0][x0] = 'dwarvengate'
    for (const x of columnXs) surfaceMap[y0][x] = 'dwarvenstatue'
  }
}

function buildDwarvenRuin(targetLevel) {
  const cfg = WORLD_GEN_CONFIG.dwarvenFort
  const DIRS4 = [[0, -1], [0, 1], [-1, 0], [1, 0]]
  const DIRS8 = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]
  const templeReachable = surfaceReachableFromTemple()
  const candidates = []
  for (let y = cfg.candidateEdgeMargin; y < MAP_H - cfg.candidateEdgeMargin; y++) for (let x = cfg.candidateEdgeMargin; x < MAP_W - cfg.candidateEdgeMargin; x++) {
    if (map[y][x] !== 'mountain' && map[y][x] !== 'snowmountain') continue
    if (DIRS8.some(([dx, dy]) => templeReachable.has(keyXY(x + dx, y + dy)))) candidates.push({x, y})
  }
  // The fort is mandatory. Prefer a natural mountain entrance, but if
  // the generated world has no suitable mountain tile, create a small
  // snowy mountain outcrop in the north and place the gate there.
  if (!candidates.length) {
    const fallback = []
    const northLimit = Math.max(cfg.fallbackNorthMinRows, Math.floor(MAP_H * cfg.fallbackNorthFraction))
    for (let y = cfg.candidateEdgeMargin; y < northLimit; y++) for (let x = cfg.candidateEdgeMargin; x < MAP_W - cfg.candidateEdgeMargin; x++) {
      if (!TILE[map[y]?.[x]]?.walk) continue
      if (!templeReachable.has(keyXY(x, y))) continue
      if (!DIRS8.some(([dx, dy]) => templeReachable.has(keyXY(x + dx, y + dy)))) continue
      fallback.push({x, y})
    }
    const gate = fallback.length ? pick(fallback) : {x: Math.floor(MAP_W / 2), y: cfg.fallbackCenterY}
    const {x: fx, y: fy} = gate
    for (let yy = fy - cfg.fallbackOutcropRadius; yy <= fy + cfg.fallbackOutcropRadius; yy++) for (let xx = fx - cfg.fallbackOutcropRadius; xx <= fx + cfg.fallbackOutcropRadius; xx++) {
      if (yy < 1 || yy >= MAP_H - 1 || xx < 1 || xx >= MAP_W - 1) continue
      if (Math.abs(xx - fx) <= cfg.fallbackOutcropCoreRadius && Math.abs(yy - fy) <= cfg.fallbackOutcropCoreRadius) continue
      map[yy][xx] = 'snowmountain'
    }
    candidates.push({x: fx, y: fy})
  }
  // Keep the fort gate away from random cave mouths instead of building the
  // whole fort and then discarding the world when the entrance clearance fails.
  const safeGates = candidates.filter(gate => !caves.some(cave => !cave.crypt &&
    (cave.entrances || []).some(e =>
      Math.max(Math.abs(e.x - gate.x), Math.abs(e.y - gate.y)) <= 15)))
  const gate = pick(safeGates.length ? safeGates : candidates), x0 = gate.x, y0 = gate.y
  stampDwarvenSurfaceGate(x0, y0)
  const cm = blankCaveMap(), minX = Math.max(2, x0 - cfg.boundsX), maxX = Math.min(MAP_W - 3, x0 + cfg.boundsX),
    minY = Math.max(2, y0 - cfg.boundsY), maxY = Math.min(MAP_H - 3, y0 + cfg.boundsY)
  // Generate a larger, irregular fort: sealed rooms with single entrances,
  // connected by deliberately non-intersecting 2-3 tile-wide corridors.
  const carve = (x, y) => {
    if (x >= minX && x <= maxX && y >= minY && y <= maxY) cm[y][x] = 'marble'
  }
  const carveWide = (x, y, width = 2) => {
    const span = Math.max(2, width)
    for (let dy = 0; dy < span; dy++) for (let dx = 0; dx < span; dx++) carve(x + dx - Math.floor(span / 2), y + dy - Math.floor(span / 2))
  }
  const rooms = []
  const roomCount = randInt(cfg.roomCountRange[0], cfg.roomCountRange[1])
  for (let attempt = 0; rooms.length < roomCount && attempt < cfg.roomPlacementAttempts; attempt++) {
    const w = randInt(cfg.roomWidthRange[0], cfg.roomWidthRange[1]), h = randInt(cfg.roomHeightRange[0], cfg.roomHeightRange[1])
    const rx = randInt(minX + cfg.roomBoundsMargin, maxX - w - cfg.roomBoundsMargin), ry = randInt(minY + cfg.roomBoundsMargin, maxY - h - cfg.roomBoundsMargin)
    const candidate = {x: rx, y: ry, w, h, cx: rx + Math.floor(w / 2), cy: ry + Math.floor(h / 2)}
    if (dungeonRoomHasSeparation(rooms, candidate, cfg.roomSeparation)) rooms.push(candidate)
  }
  const [entranceW, entranceH] = cfg.entranceRoomSize
  const entranceRoom = {x: x0 - Math.floor(entranceW / 2), y: y0 - Math.floor(entranceH / 2), w: entranceW, h: entranceH, cx: x0, cy: y0}
  rooms.unshift(entranceRoom)
  for (const r of rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) carve(x, y)
  const connected = [rooms[0]]
  while (connected.length < rooms.length) {
    let best = null
    for (const r of rooms) if (!connected.includes(r)) for (const c of connected) {
      const d = Math.abs(r.cx - c.cx) + Math.abs(r.cy - c.cy)
      if (!best || d < best.d) best = {r, c, d}
    }
    const {r, c} = best
    carveDungeonRoomConnection(carveWide, c, r, cfg)
    connected.push(r)
  }
  // Give every room exactly one doorway into its corridor network.
  // The doorway is carved AFTER the walls are built: this prevents a room
  // from being sealed by a wall where the corridor enters it.
  for (let i = 1; i < rooms.length; i++) {
    const r = rooms[i], parent = connected[i - 1] || rooms[0]
    const horizontal = Math.abs(parent.cx - r.cx) >= Math.abs(parent.cy - r.cy)
    let dx = r.cx, dy = r.cy
    if (horizontal) {
      if (parent.cx < r.cx) { dx = r.x; dy = r.cy } else { dx = r.x + r.w - 1; dy = r.cy }
    } else {
      if (parent.cy < r.cy) { dx = r.cx; dy = r.y } else { dx = r.cx; dy = r.y + r.h - 1 }
    }
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) {
      if (xx === r.x || xx === r.x + r.w - 1 || yy === r.y || yy === r.y + r.h - 1) cm[yy][xx] = 'dwarvenwall'
    }
    // Open a genuine two-tile-wide doorway on the side facing the parent.
    // The corridor approaches the room from that same side.
    if (horizontal) {
      const sideX = parent.cx < r.cx ? r.x : r.x + r.w - 1
      const inward = parent.cx < r.cx ? 1 : -1
      for (let oy = -1; oy <= 0; oy++) {
        const yy = Math.max(r.y + 1, Math.min(r.y + r.h - 2, r.cy + oy))
        cm[yy][sideX] = 'marble'
        cm[yy][sideX + inward] = 'marble'
      }
    } else {
      const sideY = parent.cy < r.cy ? r.y : r.y + r.h - 1
      const inward = parent.cy < r.cy ? 1 : -1
      for (let ox = -1; ox <= 0; ox++) {
        const xx = Math.max(r.x + 1, Math.min(r.x + r.w - 2, r.cx + ox))
        cm[sideY][xx] = 'marble'
        cm[sideY + inward][xx] = 'marble'
      }
    }
  }
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) if (cm[y][x] === 'cavewall' && DIRS8.some(([dx, dy]) => cm[y + dy]?.[x + dx] === 'marble')) cm[y][x] = 'dwarvenwall'
  cm[y0][x0] = targetLevel ? 'dwarvenfortexit' : 'dwarvengate'
  const fortOverlayUnderlays = {}
  for (let i = 0; i < cfg.collapseAttempts; i++) {
    const x = randInt(minX + 2, maxX - 2), y = randInt(minY + 2, maxY - 2)
    if (cm[y][x] === 'marble' && Math.abs(x - x0) + Math.abs(y - y0) > cfg.collapseMinGateDistance) {
      const rubble = chance(cfg.rubbleChance)
      if (rubble) fortOverlayUnderlays[keyXY(x, y)] = cm[y][x]
      cm[y][x] = rubble ? 'dwarvenrubble' : 'dwarvenwall'
    }
  }
  // Final connectivity repair: every outermost walkable fort tile must
  // have a path to the gate.  Room walls and rubble can otherwise seal
  // off a room even when its doorway was carved correctly.
  const fortWalkable = (x, y) => {
    const t = cm[y]?.[x]
    return t === 'marble' || t === 'dwarvenfortexit' || t === 'dwarvengate'
  }
  const reachableFromGate = () => {
    const seen = new Set(), queue = [{x: x0, y: y0}]
    seen.add(`${x0},${y0}`)
    for (let qi = 0; qi < queue.length; qi++) {
      const p = queue[qi]
      for (const [dx, dy] of DIRS4) {
        const nx = p.x + dx, ny = p.y + dy, key = `${nx},${ny}`
        if (nx < minX || nx > maxX || ny < minY || ny > maxY || seen.has(key) || !fortWalkable(nx, ny)) continue
        seen.add(key); queue.push({x: nx, y: ny})
      }
    }
    return seen
  }
  const outerFortTiles = []
  for (let yy = minY; yy <= maxY; yy++) for (let xx = minX; xx <= maxX; xx++) {
    if (!fortWalkable(xx, yy)) continue
    if (DIRS4.some(([dx, dy]) => !fortWalkable(xx + dx, yy + dy))) outerFortTiles.push({x: xx, y: yy})
  }
  let reachable = reachableFromGate()
  for (const tile of outerFortTiles) {
    if (reachable.has(`${tile.x},${tile.y}`)) continue
    // Find the nearest reachable tile and carve a two-tile-wide route.
    let best = null
    for (const key of reachable) {
      const [rx, ry] = key.split(',').map(Number)
      const d = Math.abs(rx - tile.x) + Math.abs(ry - tile.y)
      if (!best || d < best.d) best = {x: rx, y: ry, d}
    }
    if (!best) continue
    let cx = tile.x, cy = tile.y
    const step = (x, y) => {
      carve(x, y); carve(x + 1, y); carve(x, y + 1); carve(x + 1, y + 1)
    }
    while (cx !== best.x) { step(cx, cy); cx += Math.sign(best.x - cx) }
    while (cy !== best.y) { step(cx, cy); cy += Math.sign(best.y - cy) }
    step(best.x, best.y)
    reachable = reachableFromGate()
  }
  const ruinCave = {x: x0, y: y0, entrances: [{x: x0, y: y0}]}
  const ruinMap = targetLevel ? targetLevel.map : undergroundMap
  const ruinMaps = targetLevel ? targetLevel.caveMaps : caveMaps
  const ruinCaves = targetLevel ? targetLevel.caves : caves
  ruinMaps.push(cm)
  ruinCaves.push(ruinCave)
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) if (cm[y][x] !== 'cavewall' && ruinMap[y][x] === 'cavewall') ruinMap[y][x] = cm[y][x]
  ruinMap[y0][x0] = targetLevel ? 'dwarvenfortexit' : 'dwarvengate'
  dwarvenRuin = {x: x0, y: y0, caveIndex: ruinMaps.length - 1, level: targetLevel ? -3 : -1}
  const ghost = ENEMY_TEMPLATES.find(t => t.name === 'Ghost')
  const ruinLevel = targetLevel ? -3 : -1
  for (const [xy, floor] of Object.entries(fortOverlayUnderlays)) {
    const [x, y] = xy.split(',').map(Number)
    if (cm[y]?.[x] === 'dwarvenrubble') tileUnderlays[`${ruinLevel}:${xy}`] = floor
  }
  if (ghost) {
    // Spawn eight ghosts on actual fort floor tiles
    const ghostSpots = []
    for (let gy = minY + 1; gy < maxY; gy++) for (let gx = minX + 1; gx < maxX; gx++) {
      if (cm[gy]?.[gx] !== 'marble') continue
      if (Math.abs(gx - x0) + Math.abs(gy - y0) < cfg.ghostMinGateDistance) continue
      ghostSpots.push({x: gx, y: gy})
    }
    for (let i = 0; i < cfg.ghostCount && ghostSpots.length; i++) {
      const pickIndex = randInt(0, ghostSpots.length - 1)
      const {x: gx, y: gy} = ghostSpots.splice(pickIndex, 1)[0]
      const e = {
        name: 'Ghost',
        baseName: 'Ghost',
        tier: ghost.tier || 2,
        level: ruinLevel,
        levelKind: 'chain',
        caveIndex: dwarvenRuin.caveIndex,
        hp: ghost.hp,
        maxHp: ghost.hp,
        atk: ghost.atk,
        def: ghost.def,
        spd: ghost.spd,
        abilities: [...ghost.abilities],
        humanoid: true,
        aggro: ghost.aggro ?? AGGRO_RANGE,
        x: gx,
        y: gy,
        homeX: gx,
        homeY: gy,
        homeTileType: 'marble',
        alive: true,
        prefix: null,
        equipment: null
      }
      const names = enemyPrefixNames(e)
      const prefix = chance(cfg.ghostPrefixChance) && names.length ? pick(names) : null
      prepareEnemyEquipment(e, prefix)
      if (prefix) {
        e.prefix = prefix
        e.prefixBase = prefixBaseStats(e)
        applyEnemyPrefix(e, prefix)
        e.name = prefix + ' ' + e.name
      }
      addEnemy(e)
    }
  }
  const fortDoorBuffer=dwarvenDoorwayBuffer({map:cm})
  for (let i = 0; i < cfg.ruinPropAttempts; i++) {
    const x = randInt(minX + 2, maxX - 2), y = randInt(minY + 2, maxY - 2)
    if (cm[y][x] === 'marble' && !fortDoorBuffer.has(keyXY(x,y))) groundItems.push({
      x,
      y,
      kind: 'ruinprop',
      looted: false,
      level: ruinLevel,
      levelKind: 'chain',
      caveIndex: dwarvenRuin.caveIndex,
      description: pick(['A snapped pick lies beside a dead dwarven miner.', 'A cracked keg lies beside the bones of its owner.', 'An old workbench collapsed over a dwarven worker.', 'A worn lintel pins the remains of a long-dead dwarf.'])
    })
  }
  // Place the anvil on a valid, reachable marble tile. The old fixed
  // offset could land on a wall or rubble after the fort was randomized.
  const anvilCandidates = []
  for (let y = minY + 1; y < maxY; y++) for (let x = minX + 1; x < maxX; x++) {
    if (cm[y]?.[x] !== 'marble' || fortDoorBuffer.has(keyXY(x,y))) continue
    if (Math.abs(x - x0) + Math.abs(y - y0) < cfg.anvilMinGateDistance) continue
    if (groundItems.some(i => i.level === ruinLevel && i.caveIndex === dwarvenRuin.caveIndex && i.x === x && i.y === y)) continue
    anvilCandidates.push({x, y})
  }
  const anvilSpot = anvilCandidates.length ? anvilCandidates[randInt(0, anvilCandidates.length - 1)] : null
  if (anvilSpot) groundItems.push({
    x: anvilSpot.x,
    y: anvilSpot.y,
    kind: 'anvil',
    level: ruinLevel,
    levelKind: 'chain',
    caveIndex: dwarvenRuin.caveIndex,
    description: 'The abandoned dwarven anvil is cold; its surface is scarred by a thousand unfinished blades.'
  })
  const ruinFloorSpots = []
  for (let yy = minY + 3; yy < maxY - 2; yy++) for (let xx = minX + 3; xx < maxX - 2; xx++) {
    if (cm[yy][xx] === 'marble' && !fortDoorBuffer.has(keyXY(xx,yy))) ruinFloorSpots.push({x: xx, y: yy})
  }
  // A seeded Fisher-Yates shuffle keeps fort layout reproducible in saves/replays.
  const shuffledRuinSpots = ruinFloorSpots.slice()
  for (let i = shuffledRuinSpots.length - 1; i > 0; i--) {
    const j = randInt(0, i)
    ;[shuffledRuinSpots[i], shuffledRuinSpots[j]] = [shuffledRuinSpots[j], shuffledRuinSpots[i]]
  }
  const farFrom = (p, q, distance = 10) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) >= distance
  let artifactSpot = shuffledRuinSpots.find(p => farFrom(p, {x: x0, y: y0}, cfg.artifactChestMinGateDistance)) || shuffledRuinSpots[0]
  if (artifactSpot) groundItems.push({
    x: artifactSpot.x,
    y: artifactSpot.y,
    kind: 'chest',
    tier: cfg.artifactChestTier,
    artifactGuaranteed: true,
    opened: false,
    level: ruinLevel,
    levelKind: 'chain',
    caveIndex: dwarvenRuin.caveIndex
  })
  let deepSpot = shuffledRuinSpots.find(p => farFrom(p, artifactSpot || {x: x0, y: y0}, cfg.wheelbarrowMinArtifactDistance) && farFrom(p, {x: x0, y: y0}, cfg.wheelbarrowMinGateDistance))
  if (!deepSpot) deepSpot = shuffledRuinSpots.find(p => farFrom(p, artifactSpot || {x: x0, y: y0}, cfg.wheelbarrowFallbackArtifactDistance))
  if (deepSpot) {
    groundItems.push({
      x: deepSpot.x,
      y: deepSpot.y,
      kind: 'wheelbarrow',
      level: ruinLevel,
      levelKind: 'chain',
      caveIndex: dwarvenRuin.caveIndex,
      description: 'You find something resembling a wheelbarrow. It has not been used in years, yet its craftsmanship is exceptional and the material is unfamiliar. It looks surprisingly light - you could pick it up, though you are not sure why you would need it.'
    })
    const coinSpot = [[deepSpot.x - 1, deepSpot.y], [deepSpot.x + 1, deepSpot.y], [deepSpot.x, deepSpot.y - 1], [deepSpot.x, deepSpot.y + 1]]
      .map(([x, y]) => ({x, y})).find(p => cm[p.y]?.[p.x] === 'marble' && !fortDoorBuffer.has(keyXY(p.x,p.y)))
    if (coinSpot) groundItems.push({
      x: coinSpot.x,
      y: coinSpot.y,
      kind: 'goldcoin',
      level: ruinLevel,
      levelKind: 'chain',
      caveIndex: dwarvenRuin.caveIndex,
      description: 'You see a single, enormous gold coin. A skeleton lies crushed beneath it, its bones flattened under the weight. Poor greedy soul.'
    })
  }
  // Choose spread-out floor sites from a seeded shuffle; these are searchable
  // skeletons, separate from the decorative dwarven rubble remains.
  const skeletonSites = []
  for (let y = minY + 1; y < maxY; y++) for (let x = minX + 1; x < maxX; x++) {
    if (cm[y]?.[x] !== 'marble' || fortDoorBuffer.has(keyXY(x,y))) continue
    if (groundItems.some(g => g.level === ruinLevel && g.caveIndex === dwarvenRuin.caveIndex && g.x === x && g.y === y)) continue
    skeletonSites.push({x, y})
  }
  for (let i = skeletonSites.length - 1; i > 0; i--) {
    const j = randInt(0, i)
    ;[skeletonSites[i], skeletonSites[j]] = [skeletonSites[j], skeletonSites[i]]
  }
  const chosenSkeletons = []
  const skeletonCount = randInt(5, 9)
  for (let i = 0; i < skeletonCount && skeletonSites.length; i++) {
    let best = 0, bestDistance = -1
    for (let j = 0; j < skeletonSites.length; j++) {
      const site = skeletonSites[j]
      const distance = chosenSkeletons.length ? Math.min(...chosenSkeletons.map(p =>
        Math.max(Math.abs(p.x - site.x), Math.abs(p.y - site.y)))) : 0
      if (distance > bestDistance) { best = j; bestDistance = distance }
    }
    const site = skeletonSites.splice(best, 1)[0]
    chosenSkeletons.push(site)
    groundItems.push({...site, kind: 'skeleton', looted: false, description: pick(SKELETON_INSPECTIONS), hasLoot: chance(0.10),
      level: ruinLevel, levelKind: 'chain', caveIndex: dwarvenRuin.caveIndex})
  }
  for (let i = 0; i < cfg.remainsAttempts; i++) {
    const x = randInt(minX + 2, maxX - 2), y = randInt(minY + 2, maxY - 2)
    if (cm[y][x] === 'dwarvenrubble' && !fortDoorBuffer.has(keyXY(x,y))) groundItems.push({
      x,
      y,
      kind: 'dwarvenremains',
      looted: false,
      level: ruinLevel,
      levelKind: 'chain',
      caveIndex: dwarvenRuin.caveIndex,
      description: 'The bones are laid where the collapse caught them.'
    })
  }

  // The entrance Fort predates the themed Ruins room generator. Furnish one
  // enclosed, reachable room as a kitchen instead of scattering a loose stove.
  const fortReach = reachableFromGate()
  const freeKitchenTile = p => cm[p.y]?.[p.x] === 'marble' && !fortDoorBuffer.has(keyXY(p.x,p.y)) &&
    fortReach.has(keyXY(p.x,p.y)) &&
    !groundItems.some(g => g.level === ruinLevel && g.x === p.x && g.y === p.y) &&
    !enemies.some(e => e.alive && e.level === ruinLevel && e.x === p.x && e.y === p.y)
  const kitchenOptions = []
  for (const room of rooms.slice(1)) {
    const edge = dwarvenRoomInterior(room).filter(p => freeKitchenTile(p) &&
      (p.x === room.x+1 || p.x === room.x+room.w-2 ||
        p.y === room.y+1 || p.y === room.y+room.h-2))
    const pairs = []
    for (const stove of edge) {
      if (!dwarvenWallAdjacent(cm,stove.x,stove.y) || !furnitureSiteKeepsRoutes(cm,stove.x,stove.y) ||
          DIRS8.some(([dx,dy])=>{
            const x=stove.x+dx,y=stove.y+dy
            return (x===room.x||x===room.x+room.w-1||y===room.y||y===room.y+room.h-1) &&
              cm[y]?.[x]==='marble'
          })) continue
      if (![[0,1],[0,-1],[1,0],[-1,0]].some(([dx,dy]) => freeKitchenTile({x:stove.x+dx,y:stove.y+dy}))) continue
      for (const table of edge) {
        if (Math.max(Math.abs(stove.x-table.x),Math.abs(stove.y-table.y)) < 3) continue
        cm[table.y][table.x] = 'dwarventable'
        const accessible = reachableFromGate().has(keyXY(stove.x,stove.y)) &&
          furnitureSiteKeepsRoutes(cm,stove.x,stove.y)
        cm[table.y][table.x] = 'marble'
        if (accessible) { pairs.push({stove,table}); break }
      }
      if (pairs.length) break
    }
    if (pairs.length) kitchenOptions.push({room,pairs})
  }
  if (!kitchenOptions.length) return false
  const chosenKitchen = pick(kitchenOptions)
  const kitchenPair = pick(chosenKitchen.pairs)
  const table = kitchenPair.table, stove = kitchenPair.stove
  cm[table.y][table.x] = 'dwarventable'
  ruinMap[table.y][table.x] = 'dwarventable'
  ruinCave.kitchenRoom = {x:chosenKitchen.room.x,y:chosenKitchen.room.y,
    w:chosenKitchen.room.w,h:chosenKitchen.room.h,archetype:'Kitchen'}
  groundItems.push({x:stove.x,y:stove.y,kind:'dwarvenstove',burnUntil:0,
    level:ruinLevel,levelKind:'chain',caveIndex:dwarvenRuin.caveIndex,
    description:'A stone-and-iron cooking stove in an old dwarven kitchen.'})
  return true

}

function dungeonWalkDistances(cm, start, blocked = null, allowUnlockedDoors = false) {
  const DIRS4 = [[0, -1], [0, 1], [-1, 0], [1, 0]]
  const distances = new Map()
  const queue = [{x: start.x, y: start.y}]
  distances.set(keyXY(start.x, start.y), 0)
  for (let qi = 0; qi < queue.length; qi++) {
    const p = queue[qi], nextDistance = distances.get(keyXY(p.x, p.y)) + 1
    for (const [dx, dy] of DIRS4) {
      const x = p.x + dx, y = p.y + dy, key = keyXY(x, y)
      if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H || distances.has(key) || blocked?.has(key)) continue
      const tile = cm[y]?.[x]
      if (!TILE[tile]?.walk && !(allowUnlockedDoors &&
          ['dwarvendoorclosed','dwarvenprisondoorclosed','dwarvengateclosed'].includes(tile))) continue
      distances.set(key, nextDistance)
      queue.push({x, y})
    }
  }
  return distances
}

// Generation-time reachability may look through doors that have a valid future
// interaction (open/unlock/breach). This is deliberately separate from normal
// pathfinding so it cannot make a locked gate traversable during play.
function dungeonWalkDistancesWithDoorTraversal(cm, start, blocked = null, allowDiagonals = false) {
  const traversableDoor = new Set(['dwarvendoorclosed','dwarvendoorlocked','dwarvenprisondoorclosed','dwarvenprisondoorlocked','dwarvengatelocked'])
  const dirs = allowDiagonals
    ? [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]]
    : [[0,-1],[0,1],[-1,0],[1,0]]
  const distances = new Map([[keyXY(start.x, start.y), 0]])
  const queue = [{x:start.x, y:start.y}]
  for (let qi = 0; qi < queue.length; qi++) {
    const p = queue[qi], nextDistance = distances.get(keyXY(p.x, p.y)) + 1
    for (const [dx, dy] of dirs) {
      const x = p.x + dx, y = p.y + dy, key = keyXY(x, y)
      if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H || distances.has(key) || blocked?.has(key)) continue
      const tile = cm[y]?.[x]
      if (!TILE[tile]?.walk && !traversableDoor.has(tile)) continue
      distances.set(key, nextDistance)
      queue.push({x, y})
    }
  }
  return distances
}


// Feature-specific deterministic rolls keep optional gallery placement from
// consuming ordinary encounter RNG. All outcomes are resolved in worldgen.
function dwarvenGalleryRoll(z, salt) {
  let n = (WORLD_SEED ^ Math.imul(z, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b) ^ 0x47414c4c) | 0
  n ^= n >>> 16; n = Math.imul(n, 0x7feb352d)
  n ^= n >>> 15; n = Math.imul(n, 0x846ca68b)
  n ^= n >>> 16
  return (n >>> 0) / 4294967296
}

// A connected U-shaped prison: long barred shooting bays along both sides
// meet behind ONE central barred door at the far end of the exposed aisle.
// Shooter density is one per six usable tiles in each bay, rounded up.
function planDwarvenCrossfireGallery(cm, room, protectedPoints = []) {
  if (!room?.optional || room.connectionCount !== 1 || room.doorways?.length !== 1 || room.vaultType) return null
  const leaves = room.doorways[0]
  if (leaves.length !== 2 || !leaves.every(p => cm[p.y]?.[p.x] === 'marble' ||
    ['dwarvendoorclosed','dwarvendoorlocked','dwarvendoorbreached'].includes(cm[p.y]?.[p.x]))) return null
  const horizontal = room.w >= room.h
  const side = horizontal
    ? leaves.every(p => p.x === room.x) ? 'left' : leaves.every(p => p.x === room.x+room.w-1) ? 'right' : null
    : leaves.every(p => p.y === room.y) ? 'top' : leaves.every(p => p.y === room.y+room.h-1) ? 'bottom' : null
  if (!side) return null
  const forward = side === 'left' ? [1,0] : side === 'right' ? [-1,0] :
    side === 'top' ? [0,1] : [0,-1]
  const cross = [-forward[1], forward[0]]
  const interiorLength = horizontal ? room.w-2 : room.h-2
  const interiorWidth = horizontal ? room.h-2 : room.w-2
  if (interiorLength < 13 || interiorWidth < 9) return null
  const near = horizontal
    ? {x:side === 'left' ? room.x : room.x+room.w-1,y:room.cy}
    : {x:room.cx,y:side === 'top' ? room.y : room.y+room.h-1}
  const at = (depth,offset) => ({x:near.x + depth*forward[0]+offset*cross[0],
    y:near.y + depth*forward[1]+offset*cross[1]})
  const aisle = [], bars = [], bays = [[],[]]
  for (let d=1;d<=interiorLength;d++) {
    for (let w=-1;w<=1;w++) aisle.push(at(d,w))
    for (const flank of [-1,1]) {
      // At the last depth the bar stops, connecting BOTH side prisons to
      // the rear passage and to the sole central prison door.
      if (d < interiorLength) bars.push(at(d,flank*2))
      for (let w=3;w<=4;w++) bays[flank === -1 ? 0 : 1].push(at(d,flank*w))
    }
  }
  // One visible alarm threshold across the entire three-wide aisle.
  // Crossing any marked square alerts both barred shooting bays.
  const alarmTiles = [-1,0,1].map(offset => at(1,offset))
  const farDoor = at(interiorLength-1,0)
  const farBars = [at(interiorLength-1,-1),at(interiorLength-1,1)]
  const chest = at(interiorLength,2)
  // Five shooters per 30-tile bay; distribute them along the full length,
  // with their front rank one tile behind the bars. No extra free monsters.
  const shooterSpots = bays.map((bay, sideIndex) => {
    const count = Math.ceil(bay.length / 6)
    const flank = sideIndex === 0 ? -1 : 1
    return Array.from({length:count},(_,i) => at(Math.max(2,Math.min(interiorLength-2,
      2+Math.round(i*(interiorLength-4)/Math.max(1,count-1)))), flank*3))
  })
  const fireTargets = [at(Math.min(7,interiorLength-4),0),at(Math.min(10,interiorLength-3),0)]
  const owned = [...aisle,...bars,...bays.flat(),...farBars]
  const forbidden = new Set(protectedPoints.map(p => keyXY(p.x,p.y)))
  if (owned.some(p => cm[p.y]?.[p.x] !== 'marble' || forbidden.has(keyXY(p.x,p.y)))) return null
  if (!shooterSpots.flat().every(p => fireTargets.some(t => dungeonClearProjectileLine(cm,p,t)))) return null
  if (!leaves.every(p => Math.abs((p.x-near.x)*cross[0]+(p.y-near.y)*cross[1]) <= 1)) return null
  return {variant:'crossfire',entrance:leaves.map(p=>({...p})),length:interiorLength,width:interiorWidth,
    aisle,alarmTiles,bars,bays,farDoor,farBars,chest,shooterSpots,fireTargets}
}

function buildDwarvenCrossfireGallery(cm, room) {
  const gallery = room.gallery
  if (!gallery) return
  for (const p of gallery.alarmTiles) cm[p.y][p.x] = 'dwarvengalleryalarm'
  for (const p of [...gallery.bars,...gallery.farBars]) cm[p.y][p.x] = 'dwarvenprisonbars'
  cm[gallery.farDoor.y][gallery.farDoor.x] = 'dwarvenprisondoorclosed'
  room.internalDoors = [{leaves:[{...gallery.farDoor}],kind:'galleryPrison',locked:false}]
  room.tacticalSlots = {backline:gallery.shooterSpots.flat().map(p=>({...p})),frontline:[],group:[],champion:[],any:[]}
}

function dwarvenRoomArchetypeForProgress(progress, finalFloor = false) {
  const roomCfg = WORLD_GEN_CONFIG.dungeons?.dwarvenRuins?.rooms || {}
  const defs = roomCfg.archetypes || {}
  // Kitchen rooms are selected separately after the Prison quota is secured.
  const names = Object.keys(defs).filter(name => name !== 'Kitchen')
  if (!names.length) return 'Storage'
  const defensive = new Set(['Barracks', 'Armory', 'Dormitory', 'Prison'])
  return pickWeighted(names, name => {
    const def = defs[name] || {}
    const early = Number(def.weightEarly ?? 1)
    const late = Number(def.weightLate ?? early)
    let weight = Math.max(0.0001, early + (late - early) * progress)
    if (finalFloor && defensive.has(name)) weight *= Number(roomCfg.finalFloorDefensiveWeightMultiplier ?? 1)
    return weight
  })
}

function dwarvenRoomInterior(room) {
  const out = []
  for (let y = room.y + 1; y < room.y + room.h - 1; y++) {
    for (let x = room.x + 1; x < room.x + room.w - 1; x++) out.push({x, y})
  }
  return out
}

function dwarvenKeyRoomAt(roomMetas, x, y) {
  return roomMetas.find(room => !room.stairRoom && !room.landmark &&
    x > room.x && x < room.x + room.w - 1 &&
    y > room.y && y < room.y + room.h - 1) || null
}

function dwarvenPrisonCellPoints(room) {
  const region = room?.prisonCellRegion
  if (!region) return []
  const points = []
  for (let y = region.y1; y <= region.y2; y++) for (let x = region.x1; x <= region.x2; x++)
    points.push({x, y})
  return points
}

function dungeonClearProjectileLine(cm, from, to) {
  let x0 = from.x, y0 = from.y
  const x1 = to.x, y1 = to.y
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1
  const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  while (!(x0 === x1 && y0 === y1)) {
    const e2 = 2 * err
    if (e2 >= dy) { err += dy; x0 += sx }
    if (e2 <= dx) { err += dx; y0 += sy }
    if (x0 === x1 && y0 === y1) return true
    if (TILE[cm[y0]?.[x0]]?.projectileBlock) return false
  }
  return true
}

function dwarvenRoomEntryPoint(cm, room) {
  const leaves = room.doorways?.[0] || []
  if (!leaves.length) return {x: room.cx, y: room.cy}
  const mx = leaves.reduce((sum, p) => sum + p.x, 0) / leaves.length
  const my = leaves.reduce((sum, p) => sum + p.y, 0) / leaves.length
  const candidates = dwarvenRoomInterior(room).filter(p => cm[p.y]?.[p.x] === 'marble')
  if (!candidates.length) return {x: room.cx, y: room.cy}
  return candidates.reduce((best, p) => {
    const d = Math.abs(p.x - mx) + Math.abs(p.y - my)
    return !best || d < best.d ? {...p, d} : best
  }, null)
}

function deriveDwarvenTacticalSlots(cm, room, roleCounts = null) {
  const requested = roleCounts || {backline: 1, frontline: 2, group: 2, champion: 1, any: 2}
  const entry = dwarvenRoomEntryPoint(cm, room)
  const interior = dwarvenRoomInterior(room).filter(p => cm[p.y]?.[p.x] === 'marble' &&
    !(room.stoveSpot && room.stoveSpot.x === p.x && room.stoveSpot.y === p.y))
  const used = new Set()
  const take = (pool, count) => {
    const result = []
    for (const p of pool) {
      const key = keyXY(p.x, p.y)
      if (used.has(key)) continue
      used.add(key)
      result.push({x: p.x, y: p.y})
      if (result.length >= count) break
    }
    return result
  }
  const byEntryDistance = interior.map(p => ({...p, d: Math.abs(p.x - entry.x) + Math.abs(p.y - entry.y)}))
  const zoneKeys = ids => new Set(dungeonZonePoints(room, ids).map(p => keyXY(p.x,p.y)))
  const backlineZones = zoneKeys(['backline','archive','stores','treasure','reliquary','sleeping','rubble','cistern'])
  const frontlineZones = zoneKeys(['frontline','guard','approach','barricade','walkway','aisles'])
  const groupZones = zoneKeys(['guard','cells','sleeping','stores','rubble','treasure'])
  const preferZone = (pool, keys) => {
    if (!keys.size) return pool
    const preferred = pool.filter(p => keys.has(keyXY(p.x,p.y)))
    return preferred.length ? preferred.concat(pool.filter(p => !keys.has(keyXY(p.x,p.y)))) : pool
  }
  const backlinePool = preferZone(byEntryDistance.filter(p => dungeonClearProjectileLine(cm, p, entry))
    .sort((a, b) => b.d - a.d || a.y - b.y || a.x - b.x), backlineZones)
  const frontlinePool = preferZone(byEntryDistance.slice().sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x), frontlineZones)
  const groupPool = preferZone(interior.map(p => ({...p, d: Math.abs(p.x - room.cx) + Math.abs(p.y - room.cy)}))
    .sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x), groupZones)
  const anyPool = interior.slice()
  for (let i = anyPool.length - 1; i > 0; i--) {
    const j = randInt(0, i)
    ;[anyPool[i], anyPool[j]] = [anyPool[j], anyPool[i]]
  }
  return {
    backline: take(backlinePool, Math.max(0, requested.backline || 0)),
    frontline: take(frontlinePool, Math.max(0, requested.frontline || 0)),
    group: take(groupPool, Math.max(0, requested.group || 0)),
    champion: take(backlinePool.length ? backlinePool : groupPool, Math.max(0, requested.champion || 0)),
    any: take(anyPool, Math.max(0, requested.any || 0))
  }
}

function dwarvenRoyalTreasury(room, throne) {
  const {forward} = dwarvenThroneHallGeometry(room)
  const side = {x:forward[1],y:-forward[0]}
  const halfWidth = Math.floor((Math.min(room.w,room.h)-2)/2)
  const at = (depth,offset=0) => ({
    x:throne.x+depth*forward[0]+offset*side.x,
    y:throne.y+depth*forward[1]+offset*side.y
  })
  const offsets = Array.from({length:halfWidth*2+1},(_,i)=>i-halfWidth)
  return {door:at(2),chest:at(3,2),bars:offsets.filter(offset=>offset!==0).map(offset=>at(2,offset)),
    cells:offsets.map(offset=>at(3,offset))}
}

// Fixed role areas relative to the hall's near port. The central approach
// remains open to movement, while flankers use column gaps and ranged guards
// use an actual clear projectile line toward the entrance apron.
function deriveDwarvenThroneHallSlots(cm, room, stairEntrances = []) {
  const {near,forward} = dwarvenThroneHallGeometry(room)
  const side = {x:forward[1],y:-forward[0]}
  const longSpan = Math.max(room.w, room.h)-2
  const entry = {x:near[0].x+forward[0]*3,y:near[0].y+forward[1]*3}
  const clearance = dungeonPackageConfig('dwarvenRuins')?.encounters?.entranceClearance ?? 8
  const pool = dwarvenRoomInterior(room).filter(p => cm[p.y]?.[p.x] === 'marble' &&
    stairEntrances.every(stair => Math.max(Math.abs(p.x-stair.x),Math.abs(p.y-stair.y)) > clearance))
    .map(p => ({...p,
      depth:(p.x-near[0].x)*forward[0]+(p.y-near[0].y)*forward[1],
      offset:Math.abs((p.x-room.cx)*side.x+(p.y-room.cy)*side.y)}))
    .filter(p => p.depth >= 5 && p.depth <= longSpan-3)
  const chosen = new Set()
  const take = (candidates, n) => {
    const out=[]
    for (const p of candidates) {
      const key=keyXY(p.x,p.y)
      if (chosen.has(key)) continue
      chosen.add(key)
      out.push({x:p.x,y:p.y})
      if (out.length === n) break
    }
    return out
  }
  const ordered = (points, score) => points.slice().sort((a,b) =>
    score(a)-score(b) || a.y-b.y || a.x-b.x)
  const backline = take(ordered(pool.filter(p => p.depth >= longSpan*0.55 &&
    dungeonClearProjectileLine(cm,p,entry)),p =>
      Math.abs(p.depth-longSpan*0.72)*4 + Math.abs(p.offset-2)),1)
  const frontline = take(ordered(pool.filter(p => p.depth <= longSpan*0.65),p =>
    Math.abs(p.depth-longSpan*0.33)*4 + Math.abs(p.offset-2)),2)
  const group = take(ordered(pool.filter(p => p.depth >= longSpan*0.35),p =>
    Math.abs(p.depth-longSpan*0.62)*4 + Math.abs(p.offset-2)),2)
  const champion = take(ordered(pool,p =>
    Math.abs(p.depth-longSpan*0.70)*4 + Math.abs(p.offset-1)),1)
  const any = take(ordered(pool,p =>
    Math.abs(p.depth-longSpan*0.58)*4 + Math.abs(p.offset-2)),2)
  return {backline,frontline,group,champion,any}
}

// The exact same dry-run partition is used for quota planning and actual
// construction. It must never mutate terrain, room metadata or seeded RNG.
function planDwarvenPrisonPartition(cm, room, reserved = new Set()) {
  const doorwayKeys = new Set((room.doorways || []).flat().map(p => keyXY(p.x, p.y)))
  const allInterior = dwarvenRoomInterior(room)
    const entry = dwarvenRoomEntryPoint(cm, room)
    const zones = room.vaultZones?.length ? room.vaultZones : dungeonInternalZones(room, ['guard','cells'], entry)
    const cell = zones.find(zone => zone.id === 'cells')
    const horizontalApproach = Math.abs(entry.x - room.cx) >= Math.abs(entry.y - room.cy)
    const split = horizontalApproach
      ? (entry.x <= room.cx ? cell?.x1 : cell?.x2)
      : (entry.y <= room.cy ? cell?.y1 : cell?.y2)
    const towardCell = horizontalApproach
      ? (entry.x <= room.cx ? 1 : -1)
      : (entry.y <= room.cy ? 1 : -1)
    const dividerCoords = [...new Set([split,
      Number.isFinite(split) ? split + towardCell : null,
      horizontalApproach ? room.cx : room.cy].filter(Number.isFinite))]
    const doorwayNear = p => [...doorwayKeys].some(key => {
      const [x,y] = key.split(',').map(Number)
      return Math.max(Math.abs(p.x-x),Math.abs(p.y-y)) <= 1
    })
    let line = [], cellRegion = null
    for (const divider of dividerCoords) {
      const candidateLine = allInterior.filter(p => horizontalApproach ? p.x === divider : p.y === divider)
        .sort((a,b) => Math.abs((horizontalApproach ? a.y : a.x) - (horizontalApproach ? room.cy : room.cx)) -
          Math.abs((horizontalApproach ? b.y : b.x) - (horizontalApproach ? room.cy : room.cx)))
      const expectedLength = horizontalApproach ? room.h - 2 : room.w - 2
      // A partial partition is worse than no cell: actors can walk around a
      // missing end bar (including diagonally) and bypass its locked door.
      if (candidateLine.length !== expectedLength || candidateLine.some(p =>
        cm[p.y]?.[p.x] !== 'marble' || reserved.has(keyXY(p.x,p.y)) || doorwayNear(p))) continue
      const far = horizontalApproach
        ? {x1: towardCell > 0 ? divider + 1 : room.x + 1,
          x2: towardCell > 0 ? room.x + room.w - 2 : divider - 1,
          y1: room.y + 1, y2: room.y + room.h - 2}
        : {x1: room.x + 1, x2: room.x + room.w - 2,
          y1: towardCell > 0 ? divider + 1 : room.y + 1,
          y2: towardCell > 0 ? room.y + room.h - 2 : divider - 1}
      const depth = horizontalApproach ? far.x2 - far.x1 + 1 : far.y2 - far.y1 + 1
      if (depth < 2) continue
      const viable = allInterior.filter(p => p.x >= far.x1 && p.x <= far.x2 &&
        p.y >= far.y1 && p.y <= far.y2 && cm[p.y]?.[p.x] === 'marble' && !reserved.has(keyXY(p.x,p.y)))
      if (viable.length < 3) continue
      line = candidateLine
      cellRegion = far
      break
    }
    return line.length >= 3 && cellRegion ? {line, cellRegion, horizontalApproach, door:line[0]} : null
}

function decorateDwarvenRoomTerrain(cm, room, progress = 0, finalFloor = false, reserved = new Set(), overlayUnderlays = {}) {
  if (!room || room.stairRoom || room.landmark === 'throneHall' || room.crusherReserved) return
  const story = dungeonPackageConfig('dwarvenRuins')?.story || {}
  const finalBarricadeMultiplier = finalFloor ? (story.finalFloorBarricadeMultiplier ?? 1) : 1
  const doorwayKeys = new Set((room.doorways || []).flat().map(p => keyXY(p.x, p.y)))
  const protectedTile = p => reserved.has(keyXY(p.x, p.y)) ||
    (room.prisonCellDoorCandidate && Math.max(Math.abs(p.x-room.prisonCellDoorCandidate.x),
      Math.abs(p.y-room.prisonCellDoorCandidate.y))<=1) ||
    Math.abs(p.x - room.cx) <= 1 && Math.abs(p.y - room.cy) <= 1 ||
    [...doorwayKeys].some(key => {
      const [x, y] = key.split(',').map(Number)
      return Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= 1
    })
  const allInterior = dwarvenRoomInterior(room)
  const edge = allInterior.filter(p => cm[p.y]?.[p.x] === 'marble' && !protectedTile(p) &&
    (p.x <= room.x + 2 || p.x >= room.x + room.w - 3 || p.y <= room.y + 2 || p.y >= room.y + room.h - 3))
  const center = allInterior.filter(p => cm[p.y]?.[p.x] === 'marble' && !protectedTile(p))
  const shuffle = arr => {
    const copy = arr.slice()
    for (let i = copy.length - 1; i > 0; i--) { const j = randInt(0, i); [copy[i], copy[j]] = [copy[j], copy[i]] }
    return copy
  }
  const zonePool = (ids, fallback = center) => {
    const points = dungeonZonePoints(room, ids).filter(p => cm[p.y]?.[p.x] === 'marble' && !protectedTile(p))
    return points.length ? points : fallback
  }
  const place = (tile, count, pool = edge) => {
    let placed = 0
    for (const p of shuffle(pool)) {
      if (cm[p.y]?.[p.x] !== 'marble' || protectedTile(p)) continue
      if (tile === 'dwarvenrubble' || tile === 'dwarvenstatue')
        overlayUnderlays[keyXY(p.x, p.y)] = cm[p.y][p.x]
      // Roughly one in ten crates were destroyed long before the player
      // arrived. Their fragments use the existing walkable debris tile.
      cm[p.y][p.x] = tile === 'dwarvencrate' && chance(0.10) ? 'dwarvencratepieces' : tile
      if (++placed >= count) break
    }
    return placed
  }
  const span = Math.max(1, Math.floor((room.w + room.h) / 8))
  if (room.archetype === 'Barracks') place('dwarvenbed', Math.min(5, 2 + span), zonePool(['backline','sleeping'], edge))
  else if (room.archetype === 'Armory') place('dwarvencrate', Math.min(5, 2 + span), zonePool(['stores','treasure'], edge))
  else if (room.archetype === 'Dining Hall') place('dwarventable', Math.min(4, 1 + span), center)
  else if (room.archetype === 'Kitchen') {
    if (!place('dwarventable', Math.min(3, 1 + span), edge)) room.kitchenFurnishingFailed = true
  }
  else if (room.archetype === 'Library') place('dwarvenshelf', Math.min(6, 2 + span), zonePool(['archive','aisles'], edge))
  else if (room.archetype === 'Forge') place('dwarvencrate', Math.min(3, 1 + span), zonePool(['backline'], edge))
  else if (room.archetype === 'Workshop') place('dwarvencrate', Math.min(4, 1 + span), zonePool(['stores'], edge))
  else if (room.archetype === 'Dormitory') place('dwarvenbed', Math.min(7, 3 + span), zonePool(['sleeping'], edge))
  else if (room.archetype === 'Burial Chamber' || room.archetype === 'Temple') place('dwarvenstatue', Math.min(3, span), zonePool(['reliquary'], edge))
  else if (room.archetype === 'Storage') place('dwarvencrate', Math.min(6, 2 + span), zonePool(['stores','treasure'], edge))

  const vaultType = room.vaultType
  if (vaultType === 'collapsedHall') place('dwarvenrubble', Math.min(7, 3 + span), zonePool(['rubble'], center))
  else if (vaultType === 'libraryArchive') place('dwarvenshelf', Math.min(4, 1 + span), zonePool(['archive'], edge))
  else if (vaultType === 'forgeKillzone') place('dwarvencrate', Math.min(4, 1 + span), zonePool(['backline'], center))
  else if (vaultType === 'treasury' || vaultType === 'trappedArmory') place('dwarvencrate', Math.min(4, 1 + span), zonePool(['treasure','stores'], edge))
  else if (vaultType === 'floodedCistern') place('water', Math.min(6, Math.max(2, span + 1)), zonePool(['cistern'], center))

  // Prison architecture is structural rather than decorative: bars divide a
  // far-side cell area from the guard side and leave one real door position.
  // Vault prison blocks always lock it; ordinary Prison rooms can lock it via
  // the archetype's configured internalLockedCellChance.
  if (room.archetype === 'Prison') {
    const partition = planDwarvenPrisonPartition(cm, room, reserved)
    if (!partition) room.prisonCellGenerationFailed = true
    else {
      if (!room.vaultZones?.length) room.internalZones = dungeonInternalZones(room, ['guard','cells'], dwarvenRoomEntryPoint(cm, room))
      const {line, door, cellRegion, horizontalApproach} = partition
      for (const p of line) if (p.x !== door.x || p.y !== door.y) cm[p.y][p.x] = 'dwarvenprisonbars'
      room.prisonCellDoorCandidate = {...door}
      room.prisonCellAxis = horizontalApproach ? 'vertical' : 'horizontal'
      room.prisonCellRegion = cellRegion
    }
  }

  const barricadeChance = Math.min(1, dungeonProgressMultiplier(story.barricadeChanceRange, progress, 0) * finalBarricadeMultiplier)
  if ((vaultType === 'fortifiedBarracks' || vaultType === 'barricadedDormitory' ||
      (room.archetype === 'Dormitory' && chance(barricadeChance)))) {
    const near = zonePool(['barricade','frontline','guard'], center)
    if (!place('dwarvenbedbarricade', 1, near)) place('dwarvenbedbarricade', 1, center)
    if (finalFloor && finalBarricadeMultiplier > 1.5) place('dwarvenbedbarricade', 1, edge.filter(p => !near.some(n => n.x === p.x && n.y === p.y)))
  }

  // Optional branches acquire gradually heavier defensive debris as the
  // stratum deepens. It never seals the branch doorway or a reserved tile.
  const debrisChance = dungeonProgressMultiplier(story.optionalDefenseDebrisChanceRange, progress, 0)
  if (room.optional && !room.vaultType && chance(debrisChance)) {
    const entry = dwarvenRoomEntryPoint(cm, room)
    const far = center.slice().sort((a,b) =>
      (Math.abs(b.x-entry.x)+Math.abs(b.y-entry.y)) - (Math.abs(a.x-entry.x)+Math.abs(a.y-entry.y)))
    place('dwarvenrubble', finalFloor ? 2 : 1, far.slice(0, Math.max(4, Math.ceil(far.length / 3))))
  }
}

function addDwarvenRoomInternalLocks(cm, roomMetas, vaults, entry, floorZ, ordinaryLocks, ordinaryKeys, reserved, usedKeyRooms) {
  const roomDefs = WORLD_GEN_CONFIG.dungeons?.dwarvenRuins?.rooms?.archetypes || {}
  for (const room of roomMetas) {
    const door = room.prisonCellDoorCandidate
    if (room.archetype !== 'Prison' || room.gallery || !door || cm[door.y]?.[door.x] !== 'marble') continue
    const forceLocked = room.vaultType === 'prisonBlock'
    const lockChance = Math.min(1, Math.max(0, Number(roomDefs.Prison?.internalLockedCellChance ?? 0)))
    const locked = forceLocked || chance(lockChance)
    if (!locked) {
      cm[door.y][door.x] = 'dwarvenprisondoorclosed'
      room.internalDoors = [{leaves:[{x:door.x,y:door.y}],kind:'prisonCell',locked:false}]
      continue
    }
    cm[door.y][door.x] = 'dwarvenprisondoorlocked'
    const keyId = dwarvenDungeonLockId(floorZ, 'door', [door])
    const reachable = dungeonWalkDistances(cm, entry, null, true)
    const doorBuffer=dwarvenDoorwayBuffer({map:cm,rooms:roomMetas})
    const candidates = []
    for (const [key, distance] of reachable.entries()) {
      if (distance <= 0 || reserved.has(key) || doorBuffer.has(key)) continue
      const [x,y] = key.split(',').map(Number)
      const keyRoom = dwarvenKeyRoomAt(roomMetas, x, y)
      if (!keyRoom || usedKeyRooms.has(keyRoom.id) || keyRoom.id === room.id) continue
      if (ordinaryKeys.some(p=>Math.max(Math.abs(p.x-x),Math.abs(p.y-y))<4)) continue
      if (cm[y]?.[x] !== 'marble') continue
      candidates.push({x,y,distance,roomId:keyRoom.id})
    }
    if (!candidates.length) return false
    candidates.sort((a,b) => b.distance - a.distance || a.y - b.y || a.x - b.x)
    const keyBand = Math.max(1, Math.floor(roomDefs.Prison?.internalKeyFarCandidateBand ?? 8))
    const band = candidates.slice(0, Math.min(keyBand, candidates.length))
    const keySpot = pick(band)
    ordinaryLocks.push({leaves:[{x:door.x,y:door.y}],keyId,roomId:room.id,
      vaultId:vaults.find(v => v.roomId === room.id)?.id || null,internalRoomLock:true})
    ordinaryKeys.push({x:keySpot.x,y:keySpot.y,keyId,internalRoomKey:true})
    usedKeyRooms.add(keySpot.roomId)
    reserved.add(keyXY(keySpot.x,keySpot.y))
    room.internalLocks = [{keyId,leaves:[{x:door.x,y:door.y}],kind:'prisonCell'}]
    const vault = vaults.find(v => v.roomId === room.id)
    if (vault) vault.internalLocks = structuredClone(room.internalLocks)
  }
  // Other doors might open later. Even then, every locked cell must have
  // exactly one entry: its own leaf. Test eight-way movement, including the
  // diagonal corner cases that four-way worldgen reachability misses.
  for (const room of roomMetas) {
    if (room.archetype !== 'Prison' || room.gallery || !room.prisonCellRegion) continue
    const cellDoor = room.prisonCellDoorCandidate
    const withoutCellDoor = dungeonWalkDistancesWithDoorTraversal(cm, entry,
      new Set([keyXY(cellDoor.x, cellDoor.y)]), true)
    if (dwarvenPrisonCellPoints(room).some(p => withoutCellDoor.has(keyXY(p.x, p.y)))) return false
  }
  return true
}

// Runtime treats touching locked leaves as one double doorway. Reject room
// combinations that accidentally put two unrelated locks beside each other;
// this also avoids three-/four-leaf clusters with ambiguous key identities.
function dwarvenLockLeavesAreUnambiguous(cm, ordinaryLocks, gateDoorway, gateKeyId) {
  const ids=new Map()
  for(const lock of ordinaryLocks)for(const leaf of lock.leaves)
    ids.set(keyXY(leaf.x,leaf.y),lock.keyId)
  if(gateKeyId)for(const leaf of gateDoorway)ids.set(keyXY(leaf.x,leaf.y),gateKeyId)
  for(const [coord,keyId] of ids) {
    const [x,y]=coord.split(',').map(Number)
    for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const neighbor=keyXY(x+dx,y+dy)
      if(ids.has(neighbor) && ids.get(neighbor)!==keyId)return false
    }
  }
  return true
}

function dungeonInternalZones(room, names = [], entry = null) {
  const x1 = room.x + 1, y1 = room.y + 1
  const x2 = room.x + room.w - 2, y2 = room.y + room.h - 2
  const midX = Math.floor((x1 + x2) / 2), midY = Math.floor((y1 + y2) / 2)
  const from = entry || {x: room.cx, y: room.cy}
  const horizontalApproach = Math.abs(from.x - room.cx) >= Math.abs(from.y - room.cy)
  const entryOnLowSide = horizontalApproach ? from.x <= room.cx : from.y <= room.cy
  const nearRect = horizontalApproach
    ? (entryOnLowSide ? {x1,y1,x2:midX,y2} : {x1:midX,y1,x2,y2})
    : (entryOnLowSide ? {x1,y1,x2,y2:midY} : {x1,y1:midY,x2,y2})
  const farRect = horizontalApproach
    ? (entryOnLowSide ? {x1:midX,y1,x2,y2} : {x1,y1,x2:midX,y2})
    : (entryOnLowSide ? {x1,y1:midY,x2,y2} : {x1,y1,x2,y2:midY})
  const near = new Set(['frontline','guard','approach','barricade','walkway','aisles'])
  const far = new Set(['backline','archive','stores','treasure','reliquary','sleeping','rubble','cells','cistern'])
  return names.map(name => ({id:name, ...(far.has(name) ? farRect : near.has(name) ? nearRect : {x1,y1,x2,y2})}))
}

function dungeonZonePoints(room, zoneIds = []) {
  const zones = Array.isArray(room?.vaultZones) && room.vaultZones.length ? room.vaultZones : room?.internalZones
  if (!Array.isArray(zones) || !zones.length || !zoneIds.length) return []
  const wanted = new Set(zoneIds)
  const out = []
  for (const zone of zones) {
    if (!wanted.has(zone.id)) continue
    for (let y = zone.y1; y <= zone.y2; y++) for (let x = zone.x1; x <= zone.x2; x++) {
      if (x > room.x && x < room.x + room.w - 1 && y > room.y && y < room.y + room.h - 1) out.push({x,y})
    }
  }
  return out
}

function dwarvenVaultInternalZones(cm, room, names = []) {
  return dungeonInternalZones(room, names, dwarvenRoomEntryPoint(cm, room))
}

function selectDungeonVaults(packageId, cm, roomMetas, structuralDoors, gateDoorway, progress, floorZ, finalFloor, hooks = {}) {
  const cfg = dungeonPackageConfig(packageId)?.vaults || {}
  const buildZones = hooks.buildZones || ((grid, room, names) => dungeonInternalZones(room, names, dwarvenRoomEntryPoint(grid, room)))
  const buildSlots = hooks.buildSlots || deriveDwarvenTacticalSlots
  const defs = cfg.definitions || {}
  const entranceClearance = dungeonPackageConfig(packageId)?.encounters?.entranceClearance ?? 0
  const backlineClearOfEntrances = (room, def) => !(def.roles?.backline > 0) ||
    (buildSlots(cm, room, def.roles).backline || []).some(p =>
      (hooks.entrances || []).every(e => Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) > entranceClearance))
  const gateRoom = structuralDoors.find(d => d.leaves === gateDoorway)?.room || null
  const selectable = roomMetas.filter(room => !room.stairRoom && !room.landmark && room._source !== gateRoom)
  if (!selectable.length) return null

  const selected = []
  const usedRooms = new Set()
  const usedTypes = new Set()
  const definitionFits = (type, room, ignoreArchetype = false, allowFallback = false) => {
    const def = defs[type]
    if (!def || (def.fallbackOnly && !allowFallback)) return false
    const range = def.progressRange || [0, 1]
    const minSize = def.minSize || [1, 1]
    const maxSize = def.maxSize || [Infinity, Infinity]
    const entranceRange = def.requiredEntrances || [1, Infinity]
    const entranceCount = Math.max(1, Number(room.connectionCount) || room.doorways?.length || 0)
    const doorRequirement = def.doorRequirement || 'any'
    const requiresStructuralEntrance = doorRequirement === 'closed' || doorRequirement === 'locked'
    const hasStructuralEntrance = structuralDoors.some(door => door.room === room._source && door.leaves !== gateDoorway)
    return progress >= range[0] && progress <= range[1] &&
      room.w >= minSize[0] && room.h >= minSize[1] && room.w <= maxSize[0] && room.h <= maxSize[1] &&
      entranceCount >= entranceRange[0] && entranceCount <= entranceRange[1] &&
      (!requiresStructuralEntrance || hasStructuralEntrance) &&
      backlineClearOfEntrances(room, def) &&
      (ignoreArchetype || !Array.isArray(def.archetypes) || def.archetypes.includes(room.archetype))
  }
  const attach = (type, room, artifactReserved = false) => {
    const def = defs[type]
    room.vaultType = type
    room.vaultLabel = def.label || type
    if (Array.isArray(def.archetypes) && def.archetypes.length && !def.archetypes.includes(room.archetype)) room.archetype = def.archetypes[0]
    room.vaultZones = buildZones(cm, room, def.internalZones || [])
    const slots = buildSlots(cm, room, def.roles || {})
    room.tacticalSlots = slots
    const vault = {
      id: `${packageId}-vault:${floorZ}:${selected.length}`,
      type,
      label: def.label || type,
      roomId: room.id,
      entrance: dwarvenRoomEntryPoint(cm, room),
      roles: structuredClone(def.roles || {}),
      slots,
      zones: structuredClone(room.vaultZones || []),
      doorRequirement: def.doorRequirement || 'any',
      trapBias: def.trapBias === true,
      trapTypes: Array.isArray(def.trapTypes) ? def.trapTypes.slice() : [],
      lootMultiplier: Number(def.lootMultiplier ?? 1),
      tierBiasBonus: Number(def.tierBiasBonus ?? 0),
      artifactReserved
    }
    selected.push(vault)
    usedRooms.add(room.id)
    usedTypes.add(type)
    return vault
  }

  let artifactRoom = null
  if (finalFloor) {
    // A prison reservation is only a preference. If every optional branch was
    // reserved, the artifact chamber may still use that branch.
    const optional = selectable.filter(room =>
      room.optional && !room.galleryReserved && !room.crusherReserved)
      .sort((a, b) => (Math.abs(b.cx - roomMetas[0].cx) + Math.abs(b.cy - roomMetas[0].cy)) -
        (Math.abs(a.cx - roomMetas[0].cx) + Math.abs(a.cy - roomMetas[0].cy)))
    const configuredArtifactTypes = Array.isArray(cfg.artifactTypes) ? cfg.artifactTypes : []
    artifactRoom = optional.find(room => configuredArtifactTypes.some(type => definitionFits(type, room, true))) || null
    if (artifactRoom) {
      const artifactTypes = configuredArtifactTypes.filter(type => definitionFits(type, artifactRoom, true))
      if (!artifactTypes.length) return null
      const type = pickWeighted(artifactTypes, t => Math.max(0.0001, defs[t]?.weight ?? 1))
      attach(type, artifactRoom, true)
    } else {
      // A final floor must never lose its artifact because the ordinary vault
      // roll produced no suitable room. Promote the farthest spare branch into
      // a dedicated guarded side chamber; it is fallback-only and therefore
      // never enters normal vault selection.
      artifactRoom = optional.find(room => definitionFits('guardedArtifactChamber', room, true, true)) || null
      if (!artifactRoom) return null
      attach('guardedArtifactChamber', artifactRoom, true)
    }
  }

  const rolledTarget = Math.max(1, randInt(cfg.countRange?.[0] ?? 1, cfg.countRange?.[1] ?? 2))
  // The reserved throne hall fulfills the final defensive scenario. Only the
  // artifact vault remains mandatory; a second fitted vault is a normal roll.
  const target = finalFloor ? Math.max(1, rolledTarget) : rolledTarget
  let guard = 0
  const selectionGuardLimit = Math.max(1, Math.floor(cfg.selectionGuardLimit ?? 50))
  while (selected.length < target && guard++ < selectionGuardLimit) {
    // Prefer unreserved rooms, but fall back to prison-reserved ones when no
    // ordinary room fits; the post-vault quota pass can choose other prisons.
    let rooms = selectable.filter(room => !usedRooms.has(room.id) && !room.prisonReserved &&
      !room.galleryReserved && !room.crusherReserved)
    if (!rooms.length) rooms = selectable.filter(room => !usedRooms.has(room.id) &&
      room.prisonReserved && !room.galleryReserved && !room.crusherReserved)
    if (!rooms.length) break
    const room = pick(rooms)
    let types = Object.keys(defs).filter(type => !defs[type]?.fallbackOnly && !usedTypes.has(type) && definitionFits(type, room, false))
    if (!types.length) types = Object.keys(defs).filter(type => !defs[type]?.fallbackOnly && !usedTypes.has(type) && definitionFits(type, room, true))
    if (!types.length) { usedRooms.add(room.id); continue }
    const type = pickWeighted(types, t => Math.max(0.0001, defs[t]?.weight ?? 1))
    attach(type, room, false)
  }
  if (!selected.length) return null
  return {vaults: selected, artifactRoom}
}

function dungeonRoomGraphDistances(graph, startIndex) {
  const distances = new Map([[startIndex, 0]])
  const queue = [startIndex]
  const adjacency = new Map()
  for (const edge of graph.edges || []) {
    if (!adjacency.has(edge.a)) adjacency.set(edge.a, [])
    if (!adjacency.has(edge.b)) adjacency.set(edge.b, [])
    adjacency.get(edge.a).push(edge.b)
    adjacency.get(edge.b).push(edge.a)
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const current = queue[qi]
    const nextDistance = distances.get(current) + 1
    for (const next of adjacency.get(current) || []) {
      if (distances.has(next)) continue
      distances.set(next, nextDistance)
      queue.push(next)
    }
  }
  return distances
}

// A reserved landmark is a real room, placed before ordinary room generation.
// Only its declared front two-leaf entrance may interrupt its perimeter. Geometry is
// kept in world coordinates so generation, rotation, and saves agree.
function dwarvenThroneHallGeometry(room) {
  const forward = [[0,-1],[1,0],[0,1],[-1,0]][room.facing]
  const vertical = forward[0] === 0
  const center = vertical ? room.cx : room.cy
  const half = [center - 1, center]
  const near = vertical
    ? half.map(x => ({x, y:forward[1] < 0 ? room.y + room.h-1 : room.y}))
    : half.map(y => ({x:forward[0] < 0 ? room.x + room.w-1 : room.x, y}))
  const far = vertical
    ? half.map(x => ({x, y:forward[1] < 0 ? room.y : room.y+room.h-1}))
    : half.map(y => ({x:forward[0] < 0 ? room.x : room.x+room.w-1, y}))
  const outside = (port, distance) => port.map(p => ({x:p.x + distance*forward[0], y:p.y + distance*forward[1]}))
  return {near, far, nearOutside:outside(near,-1), farOutside:outside(far,1), forward}
}

// Deterministic, obstacle-aware two-cell corridor. Non-landmark passages must
// not accidentally tunnel through a reserved hall, including its outer walls.
function carveReservedDungeonCorridor(carveWide, from, to, bounds, protectedRoom) {
  const key = (x,y) => `${x},${y}`
  const protectedRooms = Array.isArray(protectedRoom) ? protectedRoom : [protectedRoom]
  const blocked = (x,y) => x < bounds.minX+1 || y < bounds.minY+1 ||
    x > bounds.maxX-1 || y > bounds.maxY-1 ||
    protectedRooms.some(room => room && x >= room.x && x < room.x+room.w &&
      y >= room.y && y < room.y+room.h)
  const permitted = new Set([key(from.x,from.y), key(to.x,to.y)])
  const queue = [from], visited = new Set([key(from.x,from.y)])
  const parents = new Map()
  const dirs = [[1,0],[0,1],[-1,0],[0,-1]]
  let found = false
  for (let i=0;i<queue.length;i++) {
    const at = queue[i]
    if (at.x===to.x && at.y===to.y) {found=true;break}
    // A stable distance-first order keeps the corridors short without using
    // animation time, browser state or any unseeded source of randomness.
    const nextDirs = dirs.slice().sort((a,b) =>
      (Math.abs(to.x-at.x-a[0])+Math.abs(to.y-at.y-a[1])) -
      (Math.abs(to.x-at.x-b[0])+Math.abs(to.y-at.y-b[1])))
    for (const [dx,dy] of nextDirs) {
      const x=at.x+dx, y=at.y+dy, k=key(x,y)
      if (visited.has(k) || (blocked(x,y) && !permitted.has(k))) continue
      visited.add(k); parents.set(k,at); queue.push({x,y})
    }
  }
  if (!found) return false
  const path=[]
  let p=to
  while (p) {path.push(p);p=parents.get(key(p.x,p.y))}
  for (const step of path.reverse()) carveWide(step.x,step.y,2)
  return true
}

// An optional loop joins corridors *outside* existing room entrances. The
// authored doors remain the only breaches in a room perimeter. Route with a
// stable four-way search, then widen only into cells outside all room footprints;
// otherwise a two/three-cell brush can create a third tile beside a door.
function carveDwarvenLoopOutsideRooms(cm, carve, from, to, bounds, rooms) {
  const insideRoom = (x,y) => rooms.some(r => x >= r.x && x < r.x+r.w && y >= r.y && y < r.y+r.h)
  const allowed = (x,y) => x >= bounds.minX+1 && x < bounds.maxX &&
    y >= bounds.minY+1 && y < bounds.maxY && !insideRoom(x,y)
  if (!allowed(from.x,from.y) || !allowed(to.x,to.y)) return false
  const id = (x,y) => keyXY(x,y)
  const queue=[from], previous=new Map([[id(from.x,from.y),null]])
  const dirs=[[1,0],[0,1],[-1,0],[0,-1]]
  for(let i=0;i<queue.length;i++) {
    const pos=queue[i]
    if(pos.x===to.x && pos.y===to.y) break
    const ordered=dirs.slice().sort((a,b) =>
      (Math.abs(to.x-pos.x-a[0])+Math.abs(to.y-pos.y-a[1])) -
      (Math.abs(to.x-pos.x-b[0])+Math.abs(to.y-pos.y-b[1])))
    for(const [dx,dy] of ordered) {
      const x=pos.x+dx,y=pos.y+dy,k=id(x,y)
      if(previous.has(k) || !allowed(x,y)) continue
      previous.set(k,pos);queue.push({x,y})
    }
  }
  if(!previous.has(id(to.x,to.y))) return false
  const route=[]
  for(let at=to;at;at=previous.get(id(at.x,at.y))) route.push(at)
  // Never touch room terrain, including diagonally adjacent door jambs.
  for(const pos of route) for(let dy=-1;dy<=0;dy++) for(let dx=-1;dx<=0;dx++) {
    const x=pos.x+dx,y=pos.y+dy
    if(allowed(x,y)) carve(x,y)
  }
  return true
}

// Restore connectivity after collapses without cutting a new hole in a room
// perimeter. Only the already-selected two-leaf door cells may cross a wall;
// other rock and damaged interior cells can be repaired on a short 4-way route.
function repairDwarvenCorridorSafely(cm, from, connected, rooms, doorways, bounds, carve) {
  const portalKeys=new Set(doorways.flatMap(d=>d.leaves.map(p=>keyXY(p.x,p.y))))
  const allowed=(x,y) => {
    if(x<=bounds.minX || x>=bounds.maxX || y<=bounds.minY || y>=bounds.maxY) return false
    for(const r of rooms) {
      if(x<r.x || x>=r.x+r.w || y<r.y || y>=r.y+r.h) continue
      const edge=x===r.x || x===r.x+r.w-1 || y===r.y || y===r.y+r.h-1
      if(edge && !portalKeys.has(keyXY(x,y))) return false
      // Don't repair through a collapsed doorway; that would make an intended
      // door vanish silently. This attempt should instead be retried.
      if(edge && cm[y][x]!=='marble') return false
    }
    return true
  }
  if(!allowed(from.x,from.y)) return false
  const queue=[from], parent=new Map([[keyXY(from.x,from.y),null]])
  const dirs=[[0,-1],[1,0],[0,1],[-1,0]]
  let goal=null
  for(let i=0;i<queue.length;i++) {
    const pos=queue[i],k=keyXY(pos.x,pos.y)
    if(connected.has(k)) {goal=pos;break}
    for(const [dx,dy] of dirs) {
      const x=pos.x+dx,y=pos.y+dy,nextKey=keyXY(x,y)
      if(parent.has(nextKey) || !allowed(x,y)) continue
      parent.set(nextKey,pos);queue.push({x,y})
    }
  }
  if(!goal) return false
  for(let at=goal;at;at=parent.get(keyXY(at.x,at.y))) {
    // Prefer the existing two-cell corridor width, but never widen across an
    // authored wall or alter one of its door leaves.
    for(let dy=-1;dy<=0;dy++) for(let dx=-1;dx<=0;dx++) {
      const x=at.x+dx,y=at.y+dy
      if(allowed(x,y) && !portalKeys.has(keyXY(x,y)) && cm[y][x]!=='marble') carve(x,y)
    }
  }
  return true
}

// Remove long one-tile STRAIGHT bottlenecks left by collapses/route repair.
// Never expand into room rectangles, stairs, authored doorway leaves or the
// one-tile buffer around a room: widening there could bypass a real lock.
// Use a snapshot so new tiles cannot cascade an accidental widening chain.
function widenDwarvenStraightCorridors(cm, rooms, bounds) {
  const insideRoomBuffer = (x,y) => rooms.some(r => x>=r.x-1 && x<r.x+r.w+1 &&
    y>=r.y-1 && y<r.y+r.h+1)
  const floor=(x,y)=>cm[y]?.[x]==='marble'
  const candidates=[]
  for(let y=bounds.minY+2;y<bounds.maxY-1;y++) for(let x=bounds.minX+2;x<bounds.maxX-1;x++) {
    if(!floor(x,y)||insideRoomBuffer(x,y)) continue
    const vertical=floor(x,y-1)&&floor(x,y+1)&&!floor(x-1,y)&&!floor(x+1,y)
    const horizontal=floor(x-1,y)&&floor(x+1,y)&&!floor(x,y-1)&&!floor(x,y+1)
    if(!vertical&&!horizontal) continue
    // Widen only a continuous safe side; keep the other side solid if no
    // room-safe two-wide solution exists rather than puncturing a wall.
    for(const [dx,dy] of (vertical?[[-1,0],[1,0]]:[[0,-1],[0,1]])) {
      const nx=x+dx,ny=y+dy
      if(insideRoomBuffer(nx,ny) || !['dwarvenwall','cavewall'].includes(cm[ny]?.[nx])) continue
      candidates.push({x:nx,y:ny});break
    }
  }
  for(const p of candidates) cm[p.y][p.x]='marble'
  // A two-cell brush can still pinch to one square at a turn after collapse
  // repair. Widen the actual navigable footprint (2x2) where there is a
  // bounded rock-only expansion, not just its straight centerline. The
  // protected one-tile ring excludes room walls, door jambs, vaults and
  // prison bars. Do not connect two preexisting corridors across a partition.
  const passable=(x,y)=>cm[y]?.[x]==='marble'
  const rock=(x,y)=>['dwarvenwall','cavewall'].includes(cm[y]?.[x])
  const roomSafe=(x,y)=>x>bounds.minX+1&&y>bounds.minY+1&&
    x<bounds.maxX-1&&y<bounds.maxY-1&&!insideRoomBuffer(x,y)
  const proposed=[]
  const hasSquare=(x,y)=>[[-1,-1],[-1,0],[0,-1],[0,0]].some(([dx,dy])=>
    [[0,0],[1,0],[0,1],[1,1]].every(([sx,sy])=>passable(x+dx+sx,y+dy+sy)))
  for(let y=bounds.minY+2;y<bounds.maxY-1;y++) for(let x=bounds.minX+2;x<bounds.maxX-1;x++){
    if(!passable(x,y)||!roomSafe(x,y)||hasSquare(x,y))continue
    let best=null
    for(const [dx,dy] of [[-1,-1],[-1,0],[0,-1],[0,0]]){
      const square=[[0,0],[1,0],[0,1],[1,1]].map(([sx,sy])=>({x:x+dx+sx,y:y+dy+sy}))
      const fresh=square.filter(p=>!passable(p.x,p.y))
      if(!fresh.length||fresh.some(p=>!roomSafe(p.x,p.y)||!rock(p.x,p.y)))continue
      // Outside the proposed footprint, a new floor tile cannot bridge
      // into another branch of the dungeon and silently bypass a locked door.
      if(fresh.some(p=>[[1,0],[-1,0],[0,1],[0,-1]].some(([vx,vy])=>
        !square.some(q=>q.x===p.x+vx&&q.y===p.y+vy)&&passable(p.x+vx,p.y+vy))))continue
      if(!best||fresh.length<best.length)best=fresh
    }
    if(best)for(const p of best){cm[p.y][p.x]='marble';proposed.push(p)}
  }
  candidates.push(...proposed)
  // Refresh exposed cave rock to match the fort's stone-wall rendering.
  for(const p of candidates) for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
    if(cm[p.y+dy]?.[p.x+dx]==='cavewall') cm[p.y+dy][p.x+dx]='dwarvenwall'
  }
}

// Room walls have exactly their authored openings. Test walkability, not
// just marble: breached doors are passable but must still occupy a known port.
function dwarvenRoomPerimeterSealed(cm,room,doorways) {
  const ports=new Set(doorways.flatMap(d=>d.leaves.map(p=>keyXY(p.x,p.y))))
  for(let y=room.y;y<room.y+room.h;y++) for(let x=room.x;x<room.x+room.w;x++) {
    if(x!==room.x && x!==room.x+room.w-1 && y!==room.y && y!==room.y+room.h-1) continue
    if(TILE[cm[y]?.[x]]?.walk && !ports.has(keyXY(x,y))) return false
  }
  return true
}

// Generic room-graph foundation used by authored dungeon strata. Geography is
// placed first, but no corridor is carved until this graph has selected the
// mandatory route, optional branches and loop edges. That keeps progression
// reasoning independent from tile carving and makes the same graph metadata
// reusable by later dungeon content packages.
function buildDungeonRoomGraph(rooms, cfg = {}) {
  if (!Array.isArray(rooms) || rooms.length < 3) return null
  const minGraphDistance = Math.max(2, Math.floor(cfg.minimumEntranceExitRoomGraphDistance ?? 3))
  if (rooms.length < minGraphDistance + 1) return null
  const branchRange = Array.isArray(cfg.optionalBranchCountRange) ? cfg.optionalBranchCountRange : [1, 3]
  const requestedMinBranches = Math.max(0, Math.floor(branchRange[0] ?? 0))
  const branchCapacity = rooms.length - (minGraphDistance + 1)
  if (branchCapacity < requestedMinBranches) return null
  const maxBranches = Math.max(requestedMinBranches, Math.min(branchCapacity, Math.floor(branchRange[1] ?? branchRange[0] ?? 0)))
  const minBranches = requestedMinBranches
  const branchTarget = maxBranches > 0 ? randInt(minBranches, maxBranches) : 0
  const routeNodeCount = Math.max(minGraphDistance + 1, rooms.length - branchTarget)
  const sideLandmarkIndex = Number.isInteger(cfg.landmarkSideRoomIndex) ? cfg.landmarkSideRoomIndex : -1
  const hasSideLandmark = sideLandmarkIndex > 0 && sideLandmarkIndex < rooms.length
  const gallerySideIndex = Number.isInteger(cfg.gallerySideRoomIndex) ? cfg.gallerySideRoomIndex : -1
  const hasSideGallery = gallerySideIndex > 0 && gallerySideIndex < rooms.length && gallerySideIndex !== sideLandmarkIndex
  const crusherSideIndex = Number.isInteger(cfg.crusherSideRoomIndex) ? cfg.crusherSideRoomIndex : -1
  const hasSideCrusher = crusherSideIndex > 0 && crusherSideIndex < rooms.length &&
    crusherSideIndex !== sideLandmarkIndex && crusherSideIndex !== gallerySideIndex
  if (branchTarget < Number(hasSideLandmark) + Number(hasSideGallery) + Number(hasSideCrusher)) return null
  const unused = new Set(rooms.map((_, index) => index).slice(1)
    .filter(index => (!hasSideLandmark || index !== sideLandmarkIndex) &&
      (!hasSideGallery || index !== gallerySideIndex) &&
      (!hasSideCrusher || index !== crusherSideIndex)))
  const mainRoute = [0]
  const treeEdges = []
  const distanceBetween = (a, b) => Math.abs(rooms[a].cx - rooms[b].cx) + Math.abs(rooms[a].cy - rooms[b].cy)

  while (mainRoute.length < routeNodeCount && unused.size) {
    const from = mainRoute[mainRoute.length - 1]
    let candidates = [...unused].map(index => ({index, distance: distanceBetween(from, index)}))
      .sort((a, b) => a.distance - b.distance || a.index - b.index)
    // Reserve an unthemed room for the descending stair when possible: the
    // final main-route node must not consume a mandatory prison reservation.
    if (mainRoute.length === routeNodeCount - 1) {
      const ordinary = candidates.filter(({index}) => !rooms[index].prisonReserved)
      if (ordinary.length) candidates = ordinary
    }
    // Prefer nearby rooms so corridors remain readable, while a small seeded
    // candidate band prevents every graph from degenerating into one pattern.
    const band = candidates.slice(0, Math.min(3, candidates.length))
    const chosen = pick(band).index
    treeEdges.push({a: from, b: chosen, kind: 'main'})
    mainRoute.push(chosen)
    unused.delete(chosen)
  }
  if (mainRoute.length < minGraphDistance + 1) return null

  const branchRoots = []
  if (hasSideLandmark) {
    // The throne is an optional leaf, not a required passage to the mines.
    // Prefer a nearby late-route chamber; don't attach it to the entrance or
    // exit, and never select it as a branch root for anything else.
    const parents = mainRoute.slice(1, -1).map(index => ({
      index, distance: distanceBetween(index, sideLandmarkIndex)
    })).sort((a,b) => a.distance-b.distance || a.index-b.index)
    if (!parents.length) return null
    const parent = parents[0].index
    treeEdges.push({a:parent,b:sideLandmarkIndex,kind:'branch'})
    branchRoots.push({root:parent,room:sideLandmarkIndex})
  }
  if (hasSideGallery) {
    const parents = mainRoute.slice(1,-1).map(index => ({index,distance:distanceBetween(index,gallerySideIndex)}))
      .sort((a,b)=>a.distance-b.distance || a.index-b.index)
    if (!parents.length) return null
    treeEdges.push({a:parents[0].index,b:gallerySideIndex,kind:'branch'})
    branchRoots.push({root:parents[0].index,room:gallerySideIndex})
  }
  if (hasSideCrusher) {
    // A Crusher is an optional side encounter, never the staircase route.
    const parents = mainRoute.slice(1,-1).map(index => ({index,distance:distanceBetween(index,crusherSideIndex)}))
      .sort((a,b)=>a.distance-b.distance || a.index-b.index)
    if (!parents.length) return null
    treeEdges.push({a:parents[0].index,b:crusherSideIndex,kind:'branch'})
    branchRoots.push({root:parents[0].index,room:crusherSideIndex})
  }
  for (const index of [...unused]) {
    const candidates = mainRoute.slice(0, -1)
      .map(parent => ({parent, distance: distanceBetween(parent, index)}))
      .sort((a, b) => a.distance - b.distance || a.parent - b.parent)
    if (!candidates.length) return null
    const parent = candidates[0].parent
    treeEdges.push({a: parent, b: index, kind: 'branch'})
    branchRoots.push({root: parent, room: index})
    unused.delete(index)
  }

  const graph = {
    entranceRoom: 0,
    exitRoom: mainRoute[mainRoute.length - 1],
    mainRoute: mainRoute.slice(),
    branches: branchRoots,
    edges: treeEdges.map(edge => ({...edge}))
  }
  const existing = new Set(graph.edges.map(edge => edge.a < edge.b ? `${edge.a}:${edge.b}` : `${edge.b}:${edge.a}`))
  const loopPairs = []
  for (let a = 0; a < rooms.length; a++) for (let b = a + 1; b < rooms.length; b++) {
    if ((hasSideLandmark && (a === sideLandmarkIndex || b === sideLandmarkIndex)) ||
        (hasSideGallery && (a === gallerySideIndex || b === gallerySideIndex)) ||
        (hasSideCrusher && (a === crusherSideIndex || b === crusherSideIndex))) continue
    if (existing.has(`${a}:${b}`)) continue
    loopPairs.push({a, b, distance: distanceBetween(a, b)})
  }
  loopPairs.sort((a, b) => a.distance - b.distance || a.a - b.a || a.b - b.b)
  const loopLimit = Math.max(0, Math.floor(cfg.loopMaxConnections ?? 0))
  let loopsAdded = 0
  for (const pair of loopPairs) {
    if (loopsAdded >= loopLimit) break
    if (!chance(cfg.loopProbability ?? 0)) continue
    const candidate = {...pair, kind: 'loop'}
    graph.edges.push(candidate)
    const graphDistance = dungeonRoomGraphDistances(graph, graph.entranceRoom).get(graph.exitRoom)
    if (!Number.isFinite(graphDistance) || graphDistance < minGraphDistance) {
      graph.edges.pop()
      continue
    }
    loopsAdded++
  }
  const graphDistance = dungeonRoomGraphDistances(graph, graph.entranceRoom).get(graph.exitRoom)
  if (!Number.isFinite(graphDistance) || graphDistance < minGraphDistance) return null
  graph.graphDistance = graphDistance
  return graph
}

// Every Dwarven staircase has a full, unobstructed 3x3 marble landing.
// Use this during placement and again after room dressing to reject blocked layouts.
function dwarvenStairLandingClear(cm, x, y) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (dx === 0 && dy === 0) continue
    if (cm[y + dy]?.[x + dx] !== 'marble') return false
  }
  return true
}

function dwarvenStairLandingKeys(x, y) {
  const keys = []
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
    keys.push(keyXY(x + dx, y + dy))
  return keys
}

function createDwarvenRuinsFloor(entry, floorIndex, floorCount, includeKitchen) {
  const cfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.layout
  const progress = floorCount <= 1 ? 1 : floorIndex / (floorCount - 1)
  const finalFloor = floorIndex === floorCount - 1
  const storyCfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.story || {}
  const DIRS4 = [[0, -1], [0, 1], [-1, 0], [1, 0]]
  const DIRS8 = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]
  const hallCfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.landmarks?.throneHall
  const hallFootprintMargin = finalFloor && hallCfg?.enabled ? (hallCfg.extraHalfBounds ?? 0) : 0
  const boundsX = randInt(cfg.boundsXRange[0], cfg.boundsXRange[1]) + hallFootprintMargin
  const boundsY = randInt(cfg.boundsYRange[0], cfg.boundsYRange[1]) + hallFootprintMargin
  const minX = Math.max(2, entry.x - boundsX), maxX = Math.min(MAP_W - 3, entry.x + boundsX)
  const minY = Math.max(2, entry.y - boundsY), maxY = Math.min(MAP_H - 3, entry.y + boundsY)
  const cm = blankCaveMap()
  const overlayUnderlays = {}

  let reservedHall = null, reservedGallery = null, reservedCrusher = null
  const carve = (x, y) => {
    if (x < minX || x > maxX || y < minY || y > maxY) return
    if ([reservedHall,reservedGallery,reservedCrusher].some(room => room && x >= room.x && x < room.x+room.w &&
        y >= room.y && y < room.y+room.h)) return
    cm[y][x] = 'marble'
  }
  const carveWide = (x, y, width = 2) => {
    const span = Math.max(2, width)
    for (let dy = 0; dy < span; dy++) for (let dx = 0; dx < span; dx++) {
      carve(x + dx - Math.floor(span / 2), y + dy - Math.floor(span / 2))
    }
  }
  const rooms = []
  const doorways = []
  const [entranceW, entranceH] = cfg.entranceRoomSize
  rooms.push({
    x: Math.max(minX + 1, Math.min(maxX - entranceW, entry.x - Math.floor(entranceW / 2))),
    y: Math.max(minY + 1, Math.min(maxY - entranceH, entry.y - Math.floor(entranceH / 2))),
    w: entranceW, h: entranceH, cx: entry.x, cy: entry.y
  })
  let hall = null
  if (finalFloor && hallCfg?.enabled) {
    const options = []
    for (const [interiorWidth, interiorLength] of hallCfg.interiorSizes || []) {
      for (let facing=0;facing<4;facing++) {
        const w = facing%2 ? interiorLength+2 : interiorWidth+2
        const h = facing%2 ? interiorWidth+2 : interiorLength+2
        options.push({w,h,facing})
      }
    }
    for (let i=options.length-1;i>0;i--) {
      const j=randInt(0,i); [options[i],options[j]]=[options[j],options[i]]
    }
    for (const option of options) {
      const x1=minX+cfg.roomBoundsMargin, x2=maxX-option.w-cfg.roomBoundsMargin
      const y1=minY+cfg.roomBoundsMargin, y2=maxY-option.h-cfg.roomBoundsMargin
      if (x1>x2 || y1>y2) continue
      const positions=[]
      for (let ry=y1;ry<=y2;ry+=2) for (let rx=x1;rx<=x2;rx+=2) {
        const room={x:rx,y:ry,w:option.w,h:option.h,facing:option.facing,
          cx:rx+Math.floor(option.w/2),cy:ry+Math.floor(option.h/2),landmark:'throneHall'}
        if (!dungeonRoomHasSeparation(rooms,room,cfg.roomSeparation)) continue
        const geom=dwarvenThroneHallGeometry(room)
        if (![...geom.nearOutside,...geom.farOutside].every(p =>
          p.x>minX+2 && p.x<maxX-2 && p.y>minY+2 && p.y<maxY-2)) continue
        positions.push(room)
      }
      if (!positions.length) continue
      hall=pick(positions)
      rooms.push(hall)
      break
    }
    if (!hall) return null
  }
  const roomCount = randInt(cfg.roomCountRange[0], cfg.roomCountRange[1])
  const prisonCfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.rooms?.prisonGeneration || {}
  const prisonShare = Number(prisonCfg.targetShareEarly ?? 0.20) + progress *
    (Number(prisonCfg.targetShareLate ?? 0.30) - Number(prisonCfg.targetShareEarly ?? 0.20))
  // The arriving and departing stair rooms are transit spaces, not themed
  // room slots. Only rooms that can receive a gameplay archetype count.
  const predictedOrdinarySlots = Math.max(1, roomCount - 2 - (hall ? 1 : 0))
  const expectedQuota = Math.max(Number(prisonCfg.guaranteedMinimum ?? 1), Math.ceil(predictedOrdinarySlots * prisonShare))
  const galleryCfg = prisonCfg.crossfire || {}
  const galleryEligible = -(floorIndex+4) <= (galleryCfg.minimumZ ?? -5) &&
    (galleryCfg.maxPerFloor ?? 1) > 0 &&
    (floorIndex === 1 || dwarvenGalleryRoll(-(floorIndex+4),0) < (galleryCfg.floorAttemptChance ?? 0))
  // Reserve the signature branch before prisons claim the limited floor area.
  // D2 is mandatory; other eligible depths make extra attempts.
  let gallerySource = null
  if (galleryEligible && rooms.length < roomCount) {
    const footprint = galleryCfg.preferredExteriorSize || [17,11]
    const sizes = [footprint,[footprint[1],footprint[0]]]
    const candidates = []
    for (const [w,h] of sizes) {
      if (Math.max(w,h)-2 < (galleryCfg.minimumInteriorLength ?? 13) ||
          Math.min(w,h)-2 < (galleryCfg.minimumInteriorWidth ?? 9)) continue
      for (let y=minY+cfg.roomBoundsMargin;y<=maxY-h-cfg.roomBoundsMargin;y+=2)
        for (let x=minX+cfg.roomBoundsMargin;x<=maxX-w-cfg.roomBoundsMargin;x+=2) {
          const candidate = {x,y,w,h,cx:x+Math.floor(w/2),cy:y+Math.floor(h/2),galleryReserved:true}
          if (dungeonRoomHasSeparation(rooms,candidate,hall ? Math.max(1,cfg.roomSeparation-1) : cfg.roomSeparation))
            candidates.push(candidate)
        }
    }
    if (candidates.length) {
      const start = Math.floor(dwarvenGalleryRoll(-(floorIndex+4),1)*candidates.length)
      gallerySource = candidates[start]
      rooms.push(gallerySource)
    }
  }
  if (floorIndex === 1 && !gallerySource) return null
  // Reserve a clean Crusher chamber before the room graph, walls or props.
  // Candidate rooms are built on every eligible depth: the guaranteed gas
  // chamber can occupy one floor, but another must still support the Crusher.
  let crusherSource = null
  const crusherCfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.timedHazards || {}
  if (floorIndex + 4 >= Math.abs(crusherCfg.minimumZ ?? -5) && rooms.length < roomCount) {
    const options = []
    for (const [w,h] of [[9,11],[11,9]]) {
      for(let y=minY+cfg.roomBoundsMargin;y<=maxY-h-cfg.roomBoundsMargin;y+=2)
        for(let x=minX+cfg.roomBoundsMargin;x<=maxX-w-cfg.roomBoundsMargin;x+=2) {
          const candidate={x,y,w,h,cx:x+Math.floor(w/2),cy:y+Math.floor(h/2),crusherReserved:true}
          if(dungeonRoomHasSeparation(rooms,candidate,hall ? Math.max(1,cfg.roomSeparation-1):cfg.roomSeparation))
            options.push(candidate)
        }
    }
    if (options.length) {
      const salt=(WORLD_SEED ^ Math.imul(floorIndex+4,0x5bd1e995)) >>> 0
      crusherSource=options[salt % options.length]
      rooms.push(crusherSource)
    }
  }
  // Reserve larger room footprints BEFORE the graph is built. These are not
  // automatically counted as prisons: their doors and cells must pass preflight.
  const prisonReserveTarget = Math.min(predictedOrdinarySlots, expectedQuota + 2)
  const reserveSearchLimit = Math.max(1, Math.floor(prisonCfg.prisonCandidateSearchLimit ?? 128))
  let prisonReservedCount = 0
  for (let attempt = 0; attempt < reserveSearchLimit && prisonReservedCount < prisonReserveTarget && rooms.length < roomCount; attempt++) {
    const w = randInt(Math.max(10, cfg.roomWidthRange[0]), cfg.roomWidthRange[1])
    const h = randInt(Math.max(9, cfg.roomHeightRange[0]), cfg.roomHeightRange[1])
    const minRoomX = minX + cfg.roomBoundsMargin, maxRoomX = maxX - w - cfg.roomBoundsMargin
    const minRoomY = minY + cfg.roomBoundsMargin, maxRoomY = maxY - h - cfg.roomBoundsMargin
    if (maxRoomX < minRoomX || maxRoomY < minRoomY) continue
    const rx = randInt(minRoomX, maxRoomX), ry = randInt(minRoomY, maxRoomY)
    const candidate = {x:rx,y:ry,w,h,cx:rx+Math.floor(w/2),cy:ry+Math.floor(h/2),prisonReserved:true}
    if (!dungeonRoomHasSeparation(rooms,candidate,hall ? Math.max(1,cfg.roomSeparation-1) : cfg.roomSeparation)) continue
    rooms.push(candidate)
    prisonReservedCount++
  }
  if (prisonReservedCount < expectedQuota) return null
  for (let attempt = 0; rooms.length < roomCount && attempt < cfg.roomPlacementAttempts * (hall ? 3 : 1); attempt++) {
    const w = randInt(cfg.roomWidthRange[0], cfg.roomWidthRange[1])
    const h = randInt(cfg.roomHeightRange[0], cfg.roomHeightRange[1])
    const minRoomX = minX + cfg.roomBoundsMargin
    const maxRoomX = maxX - w - cfg.roomBoundsMargin
    const minRoomY = minY + cfg.roomBoundsMargin
    const maxRoomY = maxY - h - cfg.roomBoundsMargin
    if (maxRoomX < minRoomX || maxRoomY < minRoomY) continue
    const rx = randInt(minRoomX, maxRoomX), ry = randInt(minRoomY, maxRoomY)
    const candidate = {x: rx, y: ry, w, h, cx: rx + Math.floor(w / 2), cy: ry + Math.floor(h / 2)}
    if (dungeonRoomHasSeparation(rooms, candidate, hall ? Math.max(1,cfg.roomSeparation-1) : cfg.roomSeparation)) rooms.push(candidate)
  }
  if (rooms.length < 3) return null
  const roomGraphOptions = hall
    ? {...cfg, landmarkSideRoomIndex:1,
        optionalBranchCountRange: hallCfg.optionalBranchCountRange || cfg.optionalBranchCountRange} : {...cfg}
  if (gallerySource) roomGraphOptions.gallerySideRoomIndex = rooms.indexOf(gallerySource)
  if (crusherSource) roomGraphOptions.crusherSideRoomIndex = rooms.indexOf(crusherSource)
  const roomGraph = buildDungeonRoomGraph(rooms,roomGraphOptions)
  if (!roomGraph) return null

  // The down-stair hall contains no furniture or encounter. Shrink the
  // selected room in place before carving; keep its graph centre and allow
  // a clear 3x3 landing inside at most 4x4 walkable interior tiles.
  const downRoom = rooms[roomGraph.exitRoom]
  downRoom.w = Math.min(downRoom.w,6)
  downRoom.h = Math.min(downRoom.h,6)
  downRoom.x = downRoom.cx-Math.floor(downRoom.w/2)
  downRoom.y = downRoom.cy-Math.floor(downRoom.h/2)

  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) carve(x, y)
  }

  // Rooms are initially carved as open footprints. After this point all
  // ordinary corridor brushes must respect the hall perimeter.
  reservedHall = hall
  reservedGallery = gallerySource
  reservedCrusher = crusherSource
  const hallGeometry = hall ? dwarvenThroneHallGeometry(hall) : null
  const thronePosition = hall ? {
    x:hall.cx + hallGeometry.forward[0]*(Math.floor((hall.facing%2 ? hall.w : hall.h)/2)-4),
    y:hall.cy + hallGeometry.forward[1]*(Math.floor((hall.facing%2 ? hall.w : hall.h)/2)-4)
  } : null
  const hallPortOutside = () => hallGeometry.nearOutside[1]
  const galleryPortOutside = (room, other) => {
    if (!room.galleryPort) {
      const horizontal = room.w > room.h
      const forward = horizontal
        ? (other.cx < room.cx ? [1,0] : [-1,0])
        : (other.cy < room.cy ? [0,1] : [0,-1])
      const near = horizontal
        ? {x:forward[0] > 0 ? room.x : room.x+room.w-1,y:room.cy}
        : {x:room.cx,y:forward[1] > 0 ? room.y : room.y+room.h-1}
      const across = [-forward[1],forward[0]]
      room.galleryPort = {
        leaves:[{x:near.x-across[0],y:near.y-across[1]},{x:near.x,y:near.y}],
        outside:{x:near.x-forward[0],y:near.y-forward[1]}
      }
    }
    return room.galleryPort.outside
  }
  // The Crusher must be entered along its length. Author a short-side
  // two-leaf port so a corridor cannot put the jaws against a side entrance.
  const crusherPortOutside = (room,other) => {
    if (!room.crusherPort) {
      const horizontal=room.w>room.h
      const x=horizontal ? (other.cx<room.cx?room.x:room.x+room.w-1) : room.cx
      const y=horizontal ? room.cy : (other.cy<room.cy?room.y:room.y+room.h-1)
      const dx=horizontal ? (x===room.x?-1:1) : 0
      const dy=horizontal ? 0 : (y===room.y?-1:1)
      room.crusherPort={leaves:horizontal?[{x,y:y-1},{x,y}]:[{x:x-1,y},{x,y}],
        outside:{x:x+dx,y:y+dy}}
    }
    return room.crusherPort.outside
  }
  const connectRoomCenters = (a,b) => {
    if (!hall && !gallerySource && !crusherSource) {carveDungeonRoomConnection(carveWide,a,b,cfg);return true}
    const port=(room,other)=>room===hall ? hallPortOutside(other) :
      room===gallerySource ? galleryPortOutside(room,other) :
      room===crusherSource ? crusherPortOutside(room,other) : {x:room.cx,y:room.cy}
    return carveReservedDungeonCorridor(carveWide,port(a,b),port(b,a),
      {minX,minY,maxX,maxY},[hall,gallerySource,crusherSource].filter(Boolean))
  }

  const parentByRoom = new Map()
  for (const edge of roomGraph.edges.filter(edge => edge.kind !== 'loop')) {
    const parent = rooms[edge.a], child = rooms[edge.b]
    if (!parent || !child) return null
    parentByRoom.set(child, parent)
    if (!connectRoomCenters(parent, child)) return null
  }

  // The entrance room stays open. Find the actual corridor crossing each
  // child's perimeter; center-to-center direction alone can point at a wall.
  for (let i = 1; i < rooms.length; i++) {
    const r = rooms[i], parent = parentByRoom.get(r) || rooms[0]
    // Landmark entrances are authored below; generic room-door selection
    // must not add or retain a second accidental doorway.
    if (r === hall) continue
    const candidates = []
    if (r === gallerySource && r.galleryPort) {
      candidates.push({leaves:r.galleryPort.leaves,score:1000})
    } else if (r === crusherSource && r.crusherPort) {
      candidates.push({leaves:r.crusherPort.leaves,score:1000})
    } else for (const side of ['left', 'right', 'top', 'bottom']) {
      const vertical = side === 'left' || side === 'right'
      const fixed = side === 'left' ? r.x : side === 'right' ? r.x + r.w - 1 :
        side === 'top' ? r.y : r.y + r.h - 1
      const from = vertical ? r.y + 1 : r.x + 1
      const to = vertical ? r.y + r.h - 3 : r.x + r.w - 3
      const outward = side === 'left' || side === 'top' ? -1 : 1
      for (let offset = from; offset <= to; offset++) {
        const leaves = [offset, offset + 1].map(v => vertical ? {x: fixed, y: v} : {x: v, y: fixed})
        const outside = leaves.map(p => vertical ? {x: p.x + outward, y: p.y} : {x: p.x, y: p.y + outward})
        const inside = leaves.map(p => vertical ? {x: p.x - outward, y: p.y} : {x: p.x, y: p.y - outward})
        if (!outside.every(p => cm[p.y]?.[p.x] === 'marble') ||
            !inside.every(p => cm[p.y]?.[p.x] === 'marble')) continue
        const centerOffset = vertical ? r.cy : r.cx
        const parentFacing = side === 'left' ? parent.cx < r.cx :
          side === 'right' ? parent.cx > r.cx :
          side === 'top' ? parent.cy < r.cy : parent.cy > r.cy
        candidates.push({leaves, score: (parentFacing ? 100 : 0) - Math.abs(offset - centerOffset)})
      }
    }
    if (!candidates.length) return null
    candidates.sort((a, b) => b.score - a.score)
    const doorway = candidates[0].leaves
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) {
      if (xx === r.x || xx === r.x + r.w - 1 || yy === r.y || yy === r.y + r.h - 1) cm[yy][xx] = 'dwarvenwall'
    }
    for (const p of doorway) cm[p.y][p.x] = 'marble'
    doorways.push({leaves: doorway, room: r})
  }

  if (hall) {
    for (let y=hall.y;y<hall.y+hall.h;y++) for (let x=hall.x;x<hall.x+hall.w;x++) {
      cm[y][x] = x===hall.x || x===hall.x+hall.w-1 ||
        y===hall.y || y===hall.y+hall.h-1 ? 'dwarvenwall' : 'marble'
    }
    for (const p of hallGeometry.near) cm[p.y][p.x]='marble'
    doorways.push({leaves:hallGeometry.near,room:hall})
  }

  // Loops connect the *outside* of the already-authored doorways, without
  // opening a new hole in any room wall (even when the brush is two tiles wide).
  // A loop that cannot be routed safely is removed from the optional graph.
  const outsideDoor = (room) => {
    const doorway=doorways.find(d=>d.room===room)?.leaves
    if (doorway) return doorway.map(p => {
      const dx=p.x===room.x ? -1 : p.x===room.x+room.w-1 ? 1 : 0
      const dy=p.y===room.y ? -1 : p.y===room.y+room.h-1 ? 1 : 0
      return {x:p.x+dx,y:p.y+dy}
    }).filter(p=>cm[p.y]?.[p.x]==='marble')
    // The entrance room is intentionally open rather than door-framed.
    const border=[]
    for(let y=room.y;y<room.y+room.h;y++) for(let x=room.x;x<room.x+room.w;x++) {
      if(x!==room.x && x!==room.x+room.w-1 && y!==room.y && y!==room.y+room.h-1) continue
      for(const [dx,dy] of DIRS4) {
        const px=x+dx,py=y+dy
        if((px<room.x || px>=room.x+room.w || py<room.y || py>=room.y+room.h) &&
           cm[py]?.[px]==='marble') border.push({x:px,y:py})
      }
    }
    return border
  }
  for (const edge of roomGraph.edges.filter(edge=>edge.kind==='loop').slice()) {
    const from=outsideDoor(rooms[edge.a]), to=outsideDoor(rooms[edge.b])
    let connected=false
    const pairs=[]
    for(const a of from) for(const b of to) pairs.push({a,b,d:Math.abs(a.x-b.x)+Math.abs(a.y-b.y)})
    pairs.sort((a,b)=>a.d-b.d || a.a.y-b.a.y || a.a.x-b.a.x || a.b.y-b.b.y || a.b.x-b.b.x)
    for(const pair of pairs) {
      if(carveDwarvenLoopOutsideRooms(cm,carve,pair.a,pair.b,{minX,minY,maxX,maxY},rooms)) {
        connected=true;break
      }
    }
    if(!connected) roomGraph.edges.splice(roomGraph.edges.indexOf(edge),1)
  }
  roomGraph.graphDistance=dungeonRoomGraphDistances(roomGraph,roomGraph.entranceRoom).get(roomGraph.exitRoom)

  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    if (cm[y][x] === 'cavewall' && DIRS8.some(([dx, dy]) => cm[y + dy]?.[x + dx] === 'marble')) cm[y][x] = 'dwarvenwall'
  }
  cm[entry.y][entry.x] = 'dwarvenstairsup'

  const collapseBase = randInt(cfg.collapseAttemptsRange[0], cfg.collapseAttemptsRange[1])
  const rubbleProgressMultiplier = dungeonProgressMultiplier(storyCfg.rubbleProgressMultiplierRange, progress, 1)
  const rubbleMultiplier = finalFloor ? Math.max(rubbleProgressMultiplier, Number(storyCfg.finalFloorRubbleMultiplier ?? 1)) : rubbleProgressMultiplier
  const collapseAttempts = Math.max(1, Math.round(collapseBase * rubbleMultiplier))
  const authoredDoorTiles=new Set(doorways.flatMap(d=>d.leaves.map(p=>keyXY(p.x,p.y))))
  for (let i = 0; i < collapseAttempts; i++) {
    const x = randInt(minX + 2, maxX - 2), y = randInt(minY + 2, maxY - 2)
    if (cm[y][x] !== 'marble' || authoredDoorTiles.has(keyXY(x,y))) continue
    // Neither the arriving nor the descending stair room is a rubble room.
    if ([rooms[0],rooms[roomGraph.exitRoom]].some(room => room &&
        x > room.x && x < room.x+room.w-1 && y > room.y && y < room.y+room.h-1)) continue
    if (hall && x >= hall.x-1 && x <= hall.x+hall.w && y >= hall.y-1 && y <= hall.y+hall.h) continue
    if (gallerySource && x >= gallerySource.x-1 && x <= gallerySource.x+gallerySource.w &&
        y >= gallerySource.y-1 && y <= gallerySource.y+gallerySource.h) continue
    if (crusherSource && x >= crusherSource.x-1 && x <= crusherSource.x+crusherSource.w &&
        y >= crusherSource.y-1 && y <= crusherSource.y+crusherSource.h) continue
    if (Math.abs(x - entry.x) + Math.abs(y - entry.y) <= cfg.collapseMinEntranceDistance) continue
    const rubble = chance(cfg.rubbleChance)
    if (rubble) overlayUnderlays[keyXY(x, y)] = cm[y][x]
    cm[y][x] = rubble ? 'dwarvenrubble' : 'dwarvenwall'
  }

  // Collapse repair must respect every authored perimeter, not punch a new
  // entrance beside a doorway. Restore the broken component via interior and
  // external rock only; when no safe repair exists, retry this floor.
  const reachable=()=>dungeonWalkDistances(cm,entry)
  const outerTiles=[]
  for(let y=minY;y<=maxY;y++) for(let x=minX;x<=maxX;x++) {
    if(!TILE[cm[y]?.[x]]?.walk) continue
    if(DIRS4.some(([dx,dy])=>!TILE[cm[y+dy]?.[x+dx]]?.walk)) outerTiles.push({x,y})
  }
  let distances=reachable()
  for(const tile of outerTiles) {
    if(distances.has(keyXY(tile.x,tile.y))) continue
    if(!repairDwarvenCorridorSafely(cm,tile,distances,rooms,doorways,{minX,minY,maxX,maxY},carve)) return null
    cm[entry.y][entry.x]='dwarvenstairsup'
    distances=reachable()
  }
  if(rooms.some(room=>!distances.has(keyXY(room.cx,room.cy)))) return null
  widenDwarvenStraightCorridors(cm,rooms,{minX,minY,maxX,maxY})
  distances=reachable()
  // A one-cell corner breach can be traversed diagonally. Check the entire
  // perimeter, not merely the two-leaf door's four-way reachability.
  for(const room of rooms.slice(1)) {
    if(!dwarvenRoomPerimeterSealed(cm,room,doorways.filter(d=>d.room===room))) return null
  }

  const minimumWalkingDistance = Math.max(1, Math.floor(cfg.minimumEntranceExitWalkingDistance ?? 1))
  const graphExitRoom = rooms[roomGraph.exitRoom]
  if (!graphExitRoom) return null
  const exitCandidates = []
  for (let y = graphExitRoom.y + 1; y < graphExitRoom.y + graphExitRoom.h - 1; y++) {
    for (let x = graphExitRoom.x + 1; x < graphExitRoom.x + graphExitRoom.w - 1; x++) {
      const distance = distances.get(keyXY(x, y))
      if (!Number.isFinite(distance) || distance < minimumWalkingDistance) continue
      if (cm[y]?.[x] !== 'marble' || !dwarvenStairLandingClear(cm, x, y)) continue
      exitCandidates.push({x, y, distance})
    }
  }
  if (!exitCandidates.length) return null

  // The abstract graph chooses the exit room; tile distance only chooses a
  // sensible stair position within that already-selected destination room.
  const maxDistance = Math.max(...exitCandidates.map(p => p.distance))
  const farCandidates = exitCandidates.filter(p => p.distance >= Math.max(minimumWalkingDistance, maxDistance - cfg.exitFarCandidateBand))
  const exit = pick(farCandidates)
  cm[exit.y][exit.x] = finalFloor ? 'dwarvenminessealed' : 'dwarvenstairsdown'

  const doorCfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.doors || {}
  const floorZ = chainZForDepth(floorIndex + 4)

  // Every Ruins floor has one mandatory progression gate on a two-tile room
  // entrance that genuinely separates the entrance side from the deeper exit.
  // Blocking both leaves and recomputing reachability makes the gate structural,
  // rather than decorative: there must be no alternate corridor around it.
  const structuralDoors = []
  for (const {leaves: doorway, room} of doorways) {
    if (doorway.length !== 2 || doorway.some(p => cm[p.y]?.[p.x] !== 'marble')) continue
    const blocked = new Set(doorway.map(p => keyXY(p.x, p.y)))
    const interior = {x: room.cx, y: room.cy}
    if (!dungeonWalkDistances(cm, entry).has(keyXY(interior.x, interior.y))) continue
    const after = dungeonWalkDistancesWithDoorTraversal(cm, entry, blocked, true)
    if (after.has(keyXY(interior.x, interior.y))) continue
    structuralDoors.push({leaves: doorway, room,
      blocksExit: !after.has(keyXY(exit.x, exit.y))})
  }
  const mainRouteRooms = new Set(roomGraph.mainRoute.map(index => rooms[index]))
  const gateCandidates = structuralDoors.filter(d => d.blocksExit && mainRouteRooms.has(d.room) &&
    d.room !== hall).map(d => d.leaves)
  if (!gateCandidates.length) return null
  const gateDoorway = pick(gateCandidates)
  const gateKeyId = dwarvenDungeonLockId(floorZ, 'gate', gateDoorway)
  const gatePreBreached = chance(doorCfg.progressionGatePreBreachedChance ?? 0)
  for (const p of gateDoorway) cm[p.y][p.x] = gatePreBreached ? 'dwarvengatebreached' : 'dwarvengatelocked'

  // Intact gates choose a progression-key scenario after rooms/vaults are
  // known. The key can be carried by a champion, hidden in searchable remains,
  // guarded by a trap-side room, or placed behind one reachable local lock.
  let progressionKey = null
  let progressionKeyPlan = gatePreBreached ? null : {keyId: gateKeyId, mode: null}

  const doorwayByRoom = new Map()
  for (const {leaves, room} of doorways) {
    if (!doorwayByRoom.has(room)) doorwayByRoom.set(room, [])
    doorwayByRoom.get(room).push(leaves.map(p => ({x:p.x,y:p.y})))
  }
  const roomMetas = rooms.map((room, index) => ({
    id: `dwarven-room:${floorZ}:${index}`,
    index,
    x: room.x,
    y: room.y,
    w: room.w,
    h: room.h,
    cx: room.cx,
    cy: room.cy,
    archetype: index === 0 ? 'Entrance Hall' : index === roomGraph.exitRoom ? 'Stair Hall' : room === hall ? 'Throne Hall' : room.crusherReserved ? 'Crusher Chamber' : dwarvenRoomArchetypeForProgress(progress, finalFloor),
    stairRoom: index === 0 || index === roomGraph.exitRoom,
    ...(room === hall ? {landmark:'throneHall',facing:room.facing} : {}),
    doorways: doorwayByRoom.get(room) || [],
    connectionCount: dungeonRoomGraphDegree(roomGraph, index),
    onMainRoute: roomGraph.mainRoute.includes(index),
    optional: index > 0 && !roomGraph.mainRoute.includes(index),
    vaultType: null,
    vaultLabel: null,
    tacticalSlots: null,
    prisonReserved: !!room.prisonReserved,
    galleryReserved: !!room.galleryReserved,
    crusherReserved: !!room.crusherReserved,
    _source: room
  }))
  const roomMetaBySource = new Map(roomMetas.map(room => [room._source, room]))
  const vaultSelection = selectDungeonVaults('dwarvenRuins', cm, roomMetas, structuralDoors, gateDoorway, progress, floorZ, finalFloor, {
    buildZones: dwarvenVaultInternalZones,
    buildSlots: deriveDwarvenTacticalSlots,
    entrances: [entry, exit]
  })
  if (!vaultSelection) return null
  const vaults = vaultSelection.vaults
  const artifactRoom = vaultSelection.artifactRoom
  // The gallery is an optional, one-port leaf. If its port orientation,
  // reserved topology or accessible reward cannot work, it remains an
  // ordinary room rather than forcing a world retry or breaking the quota.
  const galleryRoom = roomMetas.find(room => room.galleryReserved)
  if (galleryRoom && galleryRoom.optional && !galleryRoom.vaultType &&
      !structuralDoors.some(d => d.leaves === gateDoorway && d.room === galleryRoom._source) &&
      !(exit.x >= galleryRoom.x && exit.x < galleryRoom.x+galleryRoom.w &&
        exit.y >= galleryRoom.y && exit.y < galleryRoom.y+galleryRoom.h)) {
    const galleryPlan = planDwarvenCrossfireGallery(cm,galleryRoom,[entry,exit])
    if (galleryPlan) {galleryRoom.gallery = galleryPlan;galleryRoom.archetype = 'Prison'}
  }
  // Quota is based on ALL ordinary-room slots, not only rooms whose geometry
  // happens to accommodate a partition. Vaults cannot silently shrink it.
  const ordinarySlots = roomMetas.filter(room => !room.stairRoom && !room.landmark)
  const requiredPrisons = Math.max(Number(prisonCfg.guaranteedMinimum ?? 1), Math.ceil(ordinarySlots.length * prisonShare))
  // Preflight after final structural door/vault choice, but before rolling
  // furniture/keys. This uses precisely the construction planner below.
  const prisonViable = room => !!planDwarvenPrisonPartition(cm, room)
  for (const room of ordinarySlots) {
    if (room.archetype === 'Prison' && !room.gallery && !prisonViable(room)) {
      if (room.vaultType === 'prisonBlock') return null
      room.archetype = 'Storage'
    }
  }
  let validPrisons = ordinarySlots.filter(room => room.archetype === 'Prison').length
  const ranked = ordinarySlots.filter(room => room.archetype !== 'Prison' && !room.crusherReserved && !room.vaultType && prisonViable(room))
    .sort((a,b) => Number(b.prisonReserved)-Number(a.prisonReserved) || a.index-b.index)
  for (const room of ranked) {
    if (validPrisons >= requiredPrisons) break
    room.archetype = 'Prison'
    validPrisons++
  }
  if (validPrisons < requiredPrisons) return null
  // Optional kitchen: prefer an existing Dining Hall without displacing the
  // guaranteed Prison quota, vaults, or special chambers.
  let kitchen = null
  if (includeKitchen) {
    const kitchenCandidates = ordinarySlots.filter(room => room.archetype !== 'Prison' &&
      !room.vaultType && !room.galleryReserved && !room.crusherReserved && !room.landmark)
    if (!kitchenCandidates.length) return null
    const diningKitchens = kitchenCandidates.filter(room => room.archetype === 'Dining Hall')
    kitchen = pick(diningKitchens.length ? diningKitchens : kitchenCandidates)
    kitchen.archetype = 'Kitchen'
  }
  // Ensure one actual Workshop room exists; do not fall back to a bedroom,
  // library or corridor when the random archetypes leave no usable workshop.
  const workshopRooms = ordinarySlots.filter(room=>!room.stairRoom && !room.vaultType &&
    !room.gallery && !room.crusherReserved && !room.landmark &&
    !['Prison','Kitchen'].includes(room.archetype))
  if (!workshopRooms.some(room=>room.archetype==='Workshop')) {
    if (!workshopRooms.length) return null
    const suitable=workshopRooms.filter(room=>['Forge','Storage','Armory'].includes(room.archetype))
    const preferred=suitable.length?suitable:workshopRooms.filter(room=>!['Barracks','Dormitory','Library'].includes(room.archetype))
    const pool=preferred.length?preferred:workshopRooms
    // Prefer a main-route chamber so later optional mechanisms need not share it.
    const main=pool.filter(room=>room.onMainRoute)
    pick(main.length?main:pool).archetype='Workshop'
  }
  const roomCfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.rooms?.archetypes || {}
  const vaultCfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.vaults?.definitions || {}
  const keyCfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.progressionKeys || {}

  let progressionSideDoorway = null
  let progressionSideRoom = null
  let progressionForceUnlocked = false
  if (progressionKeyPlan) {
    const modeWeights = keyCfg.modes || {remains: 1}
    const entranceSideReach = dungeonWalkDistances(cm, entry)
    const structuralByRoom = new Map(structuralDoors.filter(d => d.leaves !== gateDoorway).map(d => [d.room, d]))
    const entranceSideRooms = roomMetas.filter(room => !room.stairRoom &&
      entranceSideReach.has(keyXY(room.cx, room.cy)) && room._source !== structuralDoors.find(d => d.leaves === gateDoorway)?.room)
    // Progression-key side chambers must not themselves contain barred prison
    // cells: a random key position behind a second internal lock can make the
    // primary gate unsolvable even though the room centre was initially reachable.
    const sideRooms = entranceSideRooms.filter(room => room.optional &&
      room.archetype !== 'Prison' && !room.crusherReserved && !room.gallery &&
      structuralByRoom.has(room._source))
    const unlockedSideRooms = sideRooms.filter(room =>
      (vaultCfg[room.vaultType]?.doorRequirement || 'any') !== 'locked')
    const eligibleModes = []
    if (entranceSideRooms.length && Number(modeWeights.championCarrier) > 0) eligibleModes.push('championCarrier')
    if (Number(modeWeights.remains) > 0) eligibleModes.push('remains')
    if (unlockedSideRooms.length && Number(modeWeights.trapGuardedSideRoom) > 0) eligibleModes.push('trapGuardedSideRoom')
    if (sideRooms.length && Number(modeWeights.lockedSideRoom) > 0) eligibleModes.push('lockedSideRoom')
    if (!eligibleModes.length) return null
    const mode = pickWeighted(eligibleModes, value => Math.max(0.0001, Number(modeWeights[value]) || 0))
    progressionKeyPlan.mode = mode
    if (mode === 'championCarrier') {
      const ordered = entranceSideRooms.slice().sort((a, b) =>
        (Math.abs(b.cx-entry.x)+Math.abs(b.cy-entry.y)) - (Math.abs(a.cx-entry.x)+Math.abs(a.cy-entry.y)))
      progressionSideRoom = ordered[0]
      progressionKeyPlan.targetRoomId = progressionSideRoom.id
      const structural = structuralByRoom.get(progressionSideRoom._source)
      if (structural) { progressionSideDoorway = structural.leaves; progressionForceUnlocked = true }
    } else if (mode === 'trapGuardedSideRoom' || mode === 'lockedSideRoom') {
      const pool = mode === 'trapGuardedSideRoom' ? unlockedSideRooms : sideRooms
      progressionSideRoom = pick(pool)
      progressionSideDoorway = structuralByRoom.get(progressionSideRoom._source)?.leaves || null
      if (!progressionSideDoorway) return null
      progressionKeyPlan.targetRoomId = progressionSideRoom.id
      progressionForceUnlocked = mode === 'trapGuardedSideRoom'
      if (mode === 'trapGuardedSideRoom') {
        progressionKeyPlan.trapGuarded = true
        progressionKeyPlan.guardPoint = dwarvenRoomEntryPoint(cm, progressionSideRoom)
      }
    }
  }

  // Resolve ordinary room topology before rolling ordinary doors and locks.
  // Gates, truly locked vaults and key chambers preserve their authored geometry.
  const secondaryOpenings = openOrdinaryDwarvenRoomPassages(
    cm, roomMetas, entry, exit, progressionKeyPlan, floorZ, finalFloor, overlayUnderlays)
  for (const {room, leaves} of secondaryOpenings) doorways.push({room:room._source, leaves})
  closeDwarvenThroughVaultEntrances(cm,roomMetas,vaults,progressionKeyPlan)
  const ordinaryStructuralDoors = structuralDoors.filter(({leaves,room}) => {
    if (leaves === gateDoorway) return false
    const meta = roomMetaBySource.get(room)
    // Through rooms must not require a random key, even if a secondary
    // opening begins obstructed by excavatable rubble.
    if (dwarvenOrdinaryThroughRoom(meta, progressionKeyPlan) && meta.doorways.length > 1)
      return false
    const blocked = new Set(leaves.map(p=>keyXY(p.x,p.y)))
    return !dungeonWalkDistancesWithDoorTraversal(cm,entry,blocked,true)
      .has(keyXY(room.cx,room.cy))
  })

  // Ordinary doors roll once per physical two-leaf doorway. If that doorway
  // becomes locked, both leaves share the same derived lock ID so the player
  // cannot bypass the lock by using the adjacent leaf.
  const doorChance = doorCfg.ordinaryDoorChance ?? 0
  const lockedDoorChance = doorCfg.ordinaryLockedDoorChance ?? 0
  const ordinaryLocks = []
  for (const {leaves: doorway, room} of ordinaryStructuralDoors) {
    if (doorway.length !== 2 || doorway.some(p => cm[p.y]?.[p.x] !== 'marble')) continue
    const meta = roomMetaBySource.get(room)
    const vault = vaults.find(candidate => candidate.roomId === meta?.id) || null
    const vaultDoorRequirement = vaultCfg[meta?.vaultType]?.doorRequirement || 'any'
    const forcedProgressionLock = progressionKeyPlan?.mode === 'lockedSideRoom' && doorway === progressionSideDoorway
    const forcedProgressionUnlocked = progressionForceUnlocked && doorway === progressionSideDoorway
    const forceLocked = forcedProgressionLock || vaultDoorRequirement === 'locked'
    const forceClosedUnlocked = !forceLocked && (forcedProgressionUnlocked || vaultDoorRequirement === 'closed')
    if (!forceLocked && !forceClosedUnlocked && !chance(doorChance)) continue
    const breachedProgressMultiplier = dungeonProgressMultiplier(storyCfg.breachedDoorProgressMultiplierRange, progress, 1)
    const breachedMultiplier = finalFloor ? Math.max(breachedProgressMultiplier, Number(storyCfg.finalFloorBreachedDoorMultiplier ?? 1)) : breachedProgressMultiplier
    const breachedChance = Math.min(1, (doorCfg.ordinaryBreachedDoorChance ?? 0) * breachedMultiplier)
    if (!forceLocked && !forceClosedUnlocked && chance(breachedChance)) {
      for (const p of doorway) cm[p.y][p.x] = 'dwarvendoorbreached'
      continue
    }
    const archetypeLockMultiplier = Number(roomCfg[meta?.archetype]?.lockMultiplier ?? 1)
    const vaultLockMultiplier = Number(vaultCfg[meta?.vaultType]?.lockMultiplier ?? 1)
    const locked = forceLocked || (!forceClosedUnlocked &&
      chance(Math.min(1, lockedDoorChance * archetypeLockMultiplier * vaultLockMultiplier)))
    for (const p of doorway) cm[p.y][p.x] = locked ? 'dwarvendoorlocked' : 'dwarvendoorclosed'
    if (vault && (vaultDoorRequirement === 'closed' || vaultDoorRequirement === 'locked')) {
      vault.entranceDoorLeaves = doorway.map(p => ({x:p.x,y:p.y}))
    }
    if (locked) ordinaryLocks.push({
      leaves: doorway.map(p => ({x: p.x, y: p.y})),
      keyId: dwarvenDungeonLockId(floorZ, 'door', doorway),
      roomId: meta?.id || null,
      vaultId: vaults.find(vault => vault.roomId === meta?.id)?.id || null,
      progressionSideLock: forcedProgressionLock
    })
  }

  // Ordinary lock keys are chosen only from the component reachable from the
  // floor entrance while *all* generated locks remain closed. This prevents a
  // key from spawning behind its own door or behind another locked doorway,
  // eliminating circular key dependencies.
  const ordinaryKeys = []
  const keyDoorBuffer = dwarvenDoorwayBuffer({map:cm,rooms:roomMetas})
  // Every generated key source has its own actual chamber. A key held by the
  // Champion or located in a designated side room reserves that chamber even
  // before the item (or enemy) is created.
  const usedKeyRooms = new Set(progressionKeyPlan?.targetRoomId ? [progressionKeyPlan.targetRoomId] : [])
  if (ordinaryLocks.length) {
    const reachable = dungeonWalkDistances(cm, entry, null, true)
    const reservedKeys = new Set()
    const candidates = []
    for (const [key, distance] of reachable.entries()) {
      if (distance <= 0) continue
      const [x, y] = key.split(',').map(Number)
      const keyRoom = dwarvenKeyRoomAt(roomMetas, x, y)
      if (!keyRoom || usedKeyRooms.has(keyRoom.id)) continue
      if (cm[y]?.[x] !== 'marble') continue
      if (hall && x >= hall.x && x < hall.x+hall.w && y >= hall.y && y < hall.y+hall.h) continue
      if (roomMetas.some(room => room.stairRoom && x > room.x && x < room.x+room.w-1 &&
          y > room.y && y < room.y+room.h-1)) continue
      if ([entry, exit].some(stair => Math.max(Math.abs(x - stair.x), Math.abs(y - stair.y)) <= 1)) continue
      if (keyDoorBuffer.has(keyXY(x,y))) continue
      if (galleryRoom?.gallery && [galleryRoom.gallery.chest,...galleryRoom.gallery.aisle,
          ...galleryRoom.gallery.bays.flat()].some(p => p.x === x && p.y === y)) continue
      candidates.push({x, y, roomId:keyRoom.id})
    }
    if (candidates.length < ordinaryLocks.length) return null
    for (const lock of ordinaryLocks) {
      const available = candidates.filter(p => !reservedKeys.has(keyXY(p.x, p.y)) &&
        !usedKeyRooms.has(p.roomId) &&
        ordinaryKeys.every(k=>Math.max(Math.abs(p.x-k.x),Math.abs(p.y-k.y))>=4))
      if (!available.length) return null
      const spot = pick(available)
      reservedKeys.add(keyXY(spot.x, spot.y))
      ordinaryKeys.push({x: spot.x, y: spot.y, keyId: lock.keyId})
      usedKeyRooms.add(spot.roomId)
    }
  }

  if (progressionKeyPlan) {
    const usedKeyTiles = new Set(ordinaryKeys.map(key => keyXY(key.x, key.y)))
    const validKeyTile = (x, y) => cm[y]?.[x] === 'marble' && !usedKeyTiles.has(keyXY(x, y)) &&
      ordinaryKeys.every(k=>Math.max(Math.abs(x-k.x),Math.abs(y-k.y))>=4) &&
      !!dwarvenKeyRoomAt(roomMetas, x, y) &&
      (!hall || x < hall.x || x >= hall.x+hall.w || y < hall.y || y >= hall.y+hall.h) &&
      !roomMetas.some(room => room.stairRoom && x > room.x && x < room.x+room.w-1 &&
        y > room.y && y < room.y+room.h-1) &&
      [entry, exit].every(stair => Math.max(Math.abs(x - stair.x), Math.abs(y - stair.y)) > 1) &&
      !keyDoorBuffer.has(keyXY(x,y)) &&
      !(galleryRoom?.gallery && [galleryRoom.gallery.chest,...galleryRoom.gallery.aisle,
        ...galleryRoom.gallery.bays.flat()].some(p => p.x === x && p.y === y))
    if (progressionKeyPlan.mode === 'lockedSideRoom') {
      const sideLock = ordinaryLocks.find(lock => lock.progressionSideLock)
      if (!sideLock || !progressionSideRoom) return null
      progressionKeyPlan.requiresLockId = sideLock.keyId
      const candidates = dwarvenRoomInterior(progressionSideRoom).filter(p => validKeyTile(p.x, p.y))
      if (!candidates.length) return null
      const spot = pick(candidates)
      progressionKey = {...progressionKeyPlan, x:spot.x, y:spot.y}
    } else if (progressionKeyPlan.mode === 'trapGuardedSideRoom') {
      if (!progressionSideRoom) return null
      const candidates = dwarvenRoomInterior(progressionSideRoom).filter(p => validKeyTile(p.x, p.y))
      if (!candidates.length) return null
      const spot = pick(candidates)
      progressionKey = {...progressionKeyPlan, x:spot.x, y:spot.y}
    } else if (progressionKeyPlan.mode === 'remains') {
      const reachable = dungeonWalkDistances(cm, entry, null, true)
      const candidates = [...reachable.keys()].map(key => {
        const [x, y] = key.split(',').map(Number)
        const room = dwarvenKeyRoomAt(roomMetas, x, y)
        return {x, y, distance:reachable.get(key), roomId:room?.id}
      }).filter(p => p.distance > 0 && p.roomId && !usedKeyRooms.has(p.roomId) && validKeyTile(p.x, p.y))
      if (!candidates.length) return null
      const maxDistance = Math.max(...candidates.map(p => p.distance))
      const farBand = Math.max(0, Math.floor(keyCfg.remainsFarCandidateBand ?? 8))
      const remote = candidates.filter(p => p.distance >= Math.max(1, maxDistance - farBand))
      const spot = pick(remote.length ? remote : candidates)
      progressionKey = {...progressionKeyPlan, x:spot.x, y:spot.y}
      usedKeyRooms.add(spot.roomId)
    } else if (progressionKeyPlan.mode === 'championCarrier') {
      if (!progressionKeyPlan.targetRoomId) return null
      progressionKey = {...progressionKeyPlan}
    } else return null
  }

  const reserved = new Set([
    ...dwarvenStairLandingKeys(entry.x, entry.y),
    ...dwarvenStairLandingKeys(exit.x, exit.y),
    ...(progressionKey && Number.isInteger(progressionKey.x) && Number.isInteger(progressionKey.y)
      ? [keyXY(progressionKey.x, progressionKey.y)] : []),
    ...ordinaryKeys.map(k => keyXY(k.x, k.y))
  ])
  if (galleryRoom?.gallery) for (const p of [galleryRoom.gallery.chest,
    ...galleryRoom.gallery.aisle,...galleryRoom.gallery.bays.flat()]) reserved.add(keyXY(p.x,p.y))
  if (kitchen) {
    // Preserve a stone hearth and working space before furniture, tactical
    // positions, keys and rewards are finalized.
    const stoveCandidates = dwarvenRoomInterior(kitchen).filter(p => cm[p.y]?.[p.x] === 'marble' &&
      dwarvenWallAdjacent(cm,p.x,p.y) && furnitureSiteKeepsRoutes(cm,p.x,p.y) &&
      !reserved.has(keyXY(p.x,p.y)) &&
      (p.x === kitchen.x+1 || p.x === kitchen.x+kitchen.w-2 ||
        p.y === kitchen.y+1 || p.y === kitchen.y+kitchen.h-2) &&
      (kitchen.doorways || []).flat().every(door => Math.max(Math.abs(p.x-door.x),Math.abs(p.y-door.y)) > 2) &&
      [[0,1],[0,-1],[1,0],[-1,0]].some(([dx,dy]) => cm[p.y+dy]?.[p.x+dx] === 'marble'))
    if (!stoveCandidates.length) return null
    kitchen.stoveSpot = pick(stoveCandidates)
    for (let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++)
      reserved.add(keyXY(kitchen.stoveSpot.x+dx,kitchen.stoveSpot.y+dy))
  }
  for (const room of roomMetas) {
    if (room.gallery) {buildDwarvenCrossfireGallery(cm, room); continue}
    decorateDwarvenRoomTerrain(cm, room, progress, finalFloor, reserved, overlayUnderlays)
    if (room.archetype === 'Prison' && (room.prisonCellGenerationFailed || !room.prisonCellDoorCandidate)) return null
    if (room.kitchenFurnishingFailed) return null
  }
  if (hall) {
    // Three paired supports preserve the central aisle and usable side routes.
    const transverse = hall.facing%2 ? {x:0,y:1} : {x:1,y:0}
    const forward = hallGeometry.forward
    const origin = {x:hall.cx,y:hall.cy}
    const longSpan = hall.facing%2 ? hall.w : hall.h
    for (let row=0;row<3;row++) {
      const step = -Math.floor(longSpan/2)+5+Math.floor(row*(longSpan-10)/2)
      for (const side of [-1,1]) {
        const lateral = Math.floor((hall.facing%2 ? hall.h : hall.w)/2)-2
        const x=origin.x+step*forward[0]+side*lateral*transverse.x
        const y=origin.y+step*forward[1]+side*lateral*transverse.y
        if (cm[y]?.[x] !== 'marble') return null
        overlayUnderlays[keyXY(x,y)]='marble'
        cm[y][x]='dwarvenstatue'
      }
    }
    // The dais is walkable; the stone throne itself obstructs only movement,
    // not sight or projectiles. Give the transparent throne its actual underlay.
    // No RNG or animation state is involved in either placement.
    const side = {x:forward[1],y:-forward[0]}
    for (let depth=-1;depth<=1;depth++) for (let offset=-1;offset<=1;offset++) {
      const x=thronePosition.x+depth*forward[0]+offset*side.x
      const y=thronePosition.y+depth*forward[1]+offset*side.y
      if (cm[y]?.[x] !== 'marble') return null
      cm[y][x]='dwarvendais'
    }
    overlayUnderlays[keyXY(thronePosition.x,thronePosition.y)]='dwarvendais'
    cm[thronePosition.y][thronePosition.x]='dwarventhrone'
  }
  if (hall) {
    // Modest walkable edge damage keeps the hall recognizable. Never touch
    // the columns, dais, central aisle, ports or structural wall perimeter.
    const direction = hallGeometry.forward
    const side = {x:direction[1],y:-direction[0]}
    const length = Math.max(hall.w,hall.h)-2
    const width = Math.min(hall.w,hall.h)-2
    const candidates = dwarvenRoomInterior(hall).filter(p => {
      const depth=(p.x-hallGeometry.near[0].x)*direction[0]+(p.y-hallGeometry.near[0].y)*direction[1]
      const offset=Math.abs((p.x-hall.cx)*side.x+(p.y-hall.cy)*side.y)
      return cm[p.y]?.[p.x] === 'marble' && depth >= 4 && depth <= length-5 && offset >= Math.floor(width/2)-1
    })
    const amount = Math.min(candidates.length,randInt(2,3))
    for (let n=0;n<amount;n++) {
      const index=randInt(0,candidates.length-1)
      const [spot] = candidates.splice(index,1)
      overlayUnderlays[keyXY(spot.x,spot.y)]='marble'
      cm[spot.y][spot.x]='dwarvenrubble'
    }
  }
  const treasury = hall ? dwarvenRoyalTreasury(hall,thronePosition) : null
  if (treasury) {
    for (const p of [...treasury.bars,treasury.door,...treasury.cells])
      if (cm[p.y]?.[p.x] !== 'marble' || reserved.has(keyXY(p.x,p.y))) return null
    for (const p of treasury.bars) cm[p.y][p.x] = 'dwarvenprisonbars'
    cm[treasury.door.y][treasury.door.x] = 'dwarvenprisondoorlocked'
    for (const p of treasury.cells) reserved.add(keyXY(p.x,p.y))
  }
  if (!addDwarvenRoomInternalLocks(cm, roomMetas, vaults, entry, floorZ, ordinaryLocks, ordinaryKeys, reserved,usedKeyRooms)) return null
  const finalDoorBuffer=dwarvenDoorwayBuffer({map:cm,rooms:roomMetas})
  if (ordinaryKeys.some(p=>finalDoorBuffer.has(keyXY(p.x,p.y))) ||
      (progressionKey?.x!=null && progressionKey?.y!=null &&
       finalDoorBuffer.has(keyXY(progressionKey.x,progressionKey.y)))) return null
  if (!dwarvenLockLeavesAreUnambiguous(cm,ordinaryLocks,gateDoorway,gatePreBreached?null:gateKeyId)) return null
  if (roomMetas.filter(room => room.archetype === 'Prison').length < requiredPrisons) return null
  for (const room of roomMetas.filter(room => room.archetype === 'Prison' && !room.gallery)) {
    const hasBars = dwarvenRoomInterior(room).some(p => cm[p.y]?.[p.x] === 'dwarvenprisonbars')
    const hasCellDoor = (room.internalLocks || []).some(lock => lock.kind === 'prisonCell') ||
      (room.internalDoors || []).some(door => door.kind === 'prisonCell')
    if (!hasBars || !hasCellDoor) return null
  }
  for (const room of roomMetas) {
    if (room.stairRoom) continue
    const vault = vaults.find(v => v.roomId === room.id)
    room.tacticalSlots = room.gallery ? room.tacticalSlots : room.landmark === 'throneHall'
      ? deriveDwarvenThroneHallSlots(cm, room, [entry, exit])
      : deriveDwarvenTacticalSlots(cm, room, vault?.roles || null)
    if (room.landmark === 'throneHall' && treasury)
      for (const [role,points] of Object.entries(room.tacticalSlots))
        room.tacticalSlots[role] = points.filter(p => !treasury.cells.some(cell => cell.x===p.x && cell.y===p.y))
    if (vault) vault.slots = structuredClone(room.tacticalSlots)
    if (vault?.roles?.backline > 0 && !(vault.slots.backline || []).some(p =>
      [entry, exit].every(e => Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) >
        (WORLD_GEN_CONFIG.dungeons.dwarvenRuins.encounters?.entranceClearance ?? 0)))) return null
  }

  // All eight surrounding tiles remain free after furniture and prison placement.
  if (![entry, exit].every(stair => dwarvenStairLandingClear(cm, stair.x, stair.y))) return null

  // Dressing, rubble and locks may reshape optional spaces, but may never
  // invalidate a mandatory key or the eventual route to the exit.
  const closedReach = dungeonWalkDistances(cm, entry, null, true)
  if (progressionKey?.mode === 'remains' && !closedReach.has(keyXY(progressionKey.x, progressionKey.y))) return null
  if (ordinaryKeys.some(key => !closedReach.has(keyXY(key.x, key.y)))) return null
  const eventualReach = dungeonWalkDistancesWithDoorTraversal(cm, entry)
  if (!eventualReach.has(keyXY(exit.x, exit.y))) return null
  if (!gatePreBreached) {
    const gateBlocked=new Set(gateDoorway.map(p=>keyXY(p.x,p.y)))
    if (dungeonWalkDistancesWithDoorTraversal(cm,entry,gateBlocked,true).has(keyXY(exit.x,exit.y))) return null
  }
  if (hall) {
    const doorBlocked = new Set(hallGeometry.near.map(p => keyXY(p.x,p.y)))
    const withoutHall = dungeonWalkDistancesWithDoorTraversal(cm, entry, doorBlocked)
    if (!withoutHall.has(keyXY(exit.x,exit.y))) return null
    const apron = {x:hall.cx,y:hall.cy}
    if (withoutHall.has(keyXY(apron.x,apron.y))) return null
    if (!eventualReach.has(keyXY(apron.x,apron.y))) return null
  }
  for (const room of roomMetas) for (const slots of Object.values(room.tacticalSlots || {})) {
    if ((slots || []).some(p => cm[p.y]?.[p.x] !== 'marble')) return null
  }

  if (floorIndex === 1 && !galleryRoom?.gallery) return null
  if (galleryRoom?.gallery) {
    const g = galleryRoom.gallery
    if (g.length < (galleryCfg.minimumInteriorLength ?? 13) || g.width < (galleryCfg.minimumInteriorWidth ?? 9) ||
        !g.aisle.every(p => cm[p.y]?.[p.x] === 'marble' ||
          (g.alarmTiles.some(w => w.x===p.x && w.y===p.y) && cm[p.y][p.x]==='dwarvengalleryalarm') ||
          (p.x === g.farDoor.x && p.y === g.farDoor.y && cm[p.y][p.x] === 'dwarvenprisondoorclosed') ||
          g.farBars.some(w=>w.x===p.x&&w.y===p.y)) ||
        ![...g.bars,...g.farBars].every(p => cm[p.y]?.[p.x] === 'dwarvenprisonbars') ||
        !g.shooterSpots.flat().every(p => g.fireTargets.some(t => dungeonClearProjectileLine(cm,p,t)))) return null
  }
  const serializableRooms = roomMetas.map(({_source, ...room}) => room)
  const serializableArtifactRoom = artifactRoom
    ? serializableRooms.find(room => room.id === artifactRoom.id) || null
    : null
  const royalChestSpot = treasury?.chest ?? null
  if (treasury && (!eventualReach.has(keyXY(royalChestSpot.x,royalChestSpot.y)) ||
      dungeonWalkDistancesWithDoorTraversal(cm,entry,new Set([keyXY(treasury.door.x,treasury.door.y)]),true)
        .has(keyXY(royalChestSpot.x,royalChestSpot.y)))) return null
  let artifactSpot = null
  if (artifactRoom) {
    const tacticalKeys = new Set(Object.values(artifactRoom.tacticalSlots || {}).flat().map(p => keyXY(p.x, p.y)))
    const artifactCandidates = dwarvenRoomInterior(artifactRoom).filter(p =>
      cm[p.y]?.[p.x] === 'marble' && eventualReach.has(keyXY(p.x, p.y)) &&
      !reserved.has(keyXY(p.x, p.y)) && !tacticalKeys.has(keyXY(p.x, p.y)) &&
      !finalDoorBuffer.has(keyXY(p.x,p.y)))
    if (!artifactCandidates.length) return null
    artifactSpot = pick(artifactCandidates)
  }
  const serializableRoomGraph = {
    entranceRoomId: serializableRooms[roomGraph.entranceRoom]?.id || null,
    exitRoomId: serializableRooms[roomGraph.exitRoom]?.id || null,
    graphDistance: roomGraph.graphDistance,
    mainRoute: roomGraph.mainRoute.map(index => serializableRooms[index]?.id).filter(Boolean),
    branches: roomGraph.branches.map(branch => ({
      rootRoomId: serializableRooms[branch.root]?.id || null,
      roomId: serializableRooms[branch.room]?.id || null
    })).filter(branch => branch.rootRoomId && branch.roomId),
    edges: roomGraph.edges.map(edge => ({
      aRoomId: serializableRooms[edge.a]?.id || null,
      bRoomId: serializableRooms[edge.b]?.id || null,
      kind: edge.kind
    })).filter(edge => edge.aRoomId && edge.bRoomId)
  }
  const landmarks = hall ? [{
    id:`dwarvenRuins-landmark:${floorZ}:throneHall`,type:'throneHall',recipeRevision:3,
    roomId:serializableRooms[1].id,facing:hall.facing,
    entrance:hallGeometry.near.map(p=>({...p})),
    thronePosition:{...thronePosition}
  }] : []
  const descriptor = {
    x: entry.x,
    y: entry.y,
    entrances: [{x: entry.x, y: entry.y}, {x: exit.x, y: exit.y}],
    dwarvenRuins: true,
    dungeonPackage: 'dwarvenRuins',
    dungeonFloor: floorIndex + 1,
    floorCount,
    progress,
    rooms: serializableRooms,
    roomGraph: structuredClone(serializableRoomGraph),
    vaults: structuredClone(vaults),
    landmarks: structuredClone(landmarks),
    artifactRoomId: serializableArtifactRoom?.id || null
  }
  const discovered = Array.from({length: MAP_H}, () => new Array(MAP_W).fill(false))
  return {
    map: cm,
    caveMaps: [cm],
    caves: [descriptor],
    discovered,
    kind: 'dwarvenRuins',
    dungeonPackage: 'dwarvenRuins',
    dungeonFloor: floorIndex + 1,
    floorCount,
    progress,
    progressionKey,
    ordinaryKeys,
    rooms: serializableRooms,
    roomGraph: structuredClone(serializableRoomGraph),
    vaults: structuredClone(vaults),
    landmarks: structuredClone(landmarks),
    artifactRoomId: serializableArtifactRoom?.id || null,
    _artifactRoom: serializableArtifactRoom,
    _artifactSpot: artifactSpot,
    _royalChestSpot: royalChestSpot,
    // Local, visual-only underlays; committed only after this generated floor
    // has passed validation (failed generation retries must not leak entries).
    _overlayUnderlays: overlayUnderlays,
    // Only needed during world creation; actors themselves persist in saves.
    _encounterRooms: serializableRooms,
    _doorways: ordinaryStructuralDoors.map(d => ({leaves: d.leaves, room: {x:d.room.cx,y:d.room.cy}}))
  }
}

function placeDwarvenRuinsFortDescent() {
  const cfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.layout
  const fort = deepLevels[1]
  if (!fort || !dwarvenRuin || dwarvenRuin.caveIndex < 0) return null
  const distances = dungeonWalkDistances(fort.map, dwarvenRuin)
  const candidates = []
  for (const [key, distance] of distances.entries()) {
    if (distance < cfg.minimumEntranceExitWalkingDistance) continue
    const [x, y] = key.split(',').map(Number)
    if (fort.map[y]?.[x] !== 'marble' || !dwarvenStairLandingClear(fort.map, x, y)) continue
    if (dwarvenStairLandingKeys(x, y).some(key =>
      enemies.some(e => e.alive && e.level === -3 && keyXY(e.x, e.y) === key) ||
      groundItems.some(g => (g.level ?? 0) === -3 && keyXY(g.x, g.y) === key))) continue
    candidates.push({x, y, distance})
  }
  if (!candidates.length) return null
  const maxDistance = Math.max(...candidates.map(p => p.distance))
  const far = candidates.filter(p => p.distance >= Math.max(cfg.minimumEntranceExitWalkingDistance, maxDistance - cfg.exitFarCandidateBand))
  const stair = pick(far)
  fort.map[stair.y][stair.x] = 'dwarvenstairsdown'
  const local = fort.caveMaps[dwarvenRuin.caveIndex]
  if (local?.[stair.y]) local[stair.y][stair.x] = 'dwarvenstairsdown'
  return {x: stair.x, y: stair.y}
}

function placeDwarvenRuinsLift(levelCount) {
  const shortcutCfg = WORLD_GEN_CONFIG.dungeons?.dwarvenRuins?.shortcut || {}
  const progressRange = shortcutCfg.targetFloorProgressRange || [0.5, 1]
  if (levelCount < 2 || !deepLevels[2]) return false

  const minFloor = Math.max(2, Math.min(levelCount, Math.ceil(levelCount * progressRange[0])))
  const maxFloor = Math.max(minFloor, Math.min(levelCount, Math.ceil(levelCount * progressRange[1])))
  const upperIndex = 2
  const upperLevel = deepLevels[upperIndex]
  const occupiedGround = (z) => new Set([
    ...groundItems.filter(g => (g.level ?? 0) === z),
    ...enemies.filter(e => e.alive && (e.level ?? 0) === z)
  ].map(g => keyXY(g.x, g.y)))
  const upperZ = chainZForDepth(4)
  const upperGround = occupiedGround(upperZ)

  const endpointCandidates = (level, ground, requireWall, reachable = null) => {
    const out = []
    const doorBuffer=dwarvenDoorwayBuffer(level)
    const reservedRooms = (level.rooms || []).filter(room => room.stairRoom || room.landmark || room.gallery || room.crusherReserved)
    const tacticalSlots = new Set((level.rooms || []).flatMap(room =>
      Object.values(room.tacticalSlots || {}).flat().map(p => keyXY(p.x, p.y))))
    const reserved = (x,y) => reservedRooms.some(room =>
      x >= room.x-2 && x <= room.x+room.w+1 && y >= room.y-2 && y <= room.y+room.h+1)
    for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
      if (reserved(x,y) || doorBuffer.has(keyXY(x,y)) || level.map[y]?.[x] !== 'marble' || ground.has(keyXY(x, y)) ||
          tacticalSlots.has(keyXY(x, y))) continue
      // Leave the stair landings unobstructed, including when the lift is
      // generated after the floor furniture and stair locations.
      if ((level.caves?.[0]?.entrances || []).some(stair =>
        Math.max(Math.abs(x - stair.x), Math.abs(y - stair.y)) <= 1)) continue
      if (reachable && !reachable.has(keyXY(x, y))) continue
      // Leave at least one ordinary cardinal exit for both travel and a
      // creature yielding an occupied arrival. Avoid isolated furniture pads.
      if (![[0,-1],[1,0],[0,1],[-1,0]].some(([dx,dy]) =>
        level.map[y+dy]?.[x+dx] === 'marble' && !ground.has(keyXY(x+dx,y+dy)))) continue
      const wallNeighbors = [[0,-1],[1,0],[0,1],[-1,0]].map(([dx,dy]) => ({x:x+dx,y:y+dy}))
        .filter(p => !reserved(p.x,p.y) && !doorBuffer.has(keyXY(p.x,p.y)) && level.map[p.y]?.[p.x] === 'dwarvenwall')
      if (requireWall && !wallNeighbors.length) continue
      out.push({x, y, wallNeighbors})
    }
    return out
  }

  // The upper platform belongs on the entrance side of D1's intact locks so
  // the unlocked lift is a true shortcut back toward the Fort, not a landing
  // point stranded behind D1's progression gate.
  const upperReachable = dungeonWalkDistances(upperLevel.map, upperLevel.caves[0].entrances[0])
  const upperCandidates = endpointCandidates(upperLevel, upperGround, false, upperReachable)
  const upperByPosition = new Map(upperCandidates.map(p => [keyXY(p.x,p.y),p]))
  if (!upperByPosition.size) return false

  // Each intermediate floor must have untouched rock at the shaft's column.
  // The shaft is enclosed within that rock, with no door or landing on those
  // floors. Never bore through a room, corridor, trap or another connection.
  // Try the seeded preferred depth first, then the other configured depths.
  const preferredFloor = randInt(minFloor, maxFloor)
  const alternatives = Array.from({length:maxFloor-minFloor+1},(_,i)=>minFloor+i).filter(floor=>floor!==preferredFloor)
  // Randomized fallback avoids systematically favoring the shallowest floor.
  for (let i=alternatives.length-1;i>0;i--) {
    const j=randInt(0,i); [alternatives[i],alternatives[j]]=[alternatives[j],alternatives[i]]
  }
  const floors = [preferredFloor, ...alternatives]
  let selected = null
  for (const targetFloor of floors) {
    const lowerIndex = targetFloor + 1
    const lowerLevel = deepLevels[lowerIndex]
    if (!lowerLevel) continue
    // Imported DF layouts stay intact: neither lift platform nor its wall
    // lever may overwrite authored floor cells. A shaft may still pass
    // through untouched rock outside the embedded footprint.
    if (dwarvenRuinsImportedSource(lowerLevel)) continue
    const lowerZ = chainZForDepth(targetFloor + 3)
    const reachable = dungeonWalkDistancesWithDoorTraversal(lowerLevel.map, lowerLevel.caves[0].entrances[0])
    const lowerCandidates = endpointCandidates(lowerLevel, occupiedGround(lowerZ), true, reachable)
      .filter(p => upperByPosition.has(keyXY(p.x,p.y)) &&
        deepLevels.slice(upperIndex+1,lowerIndex).every(level => level.map[p.y]?.[p.x] === 'cavewall'))
    if (!lowerCandidates.length) continue
    const lower = pick(lowerCandidates)
    selected = {targetFloor,lowerLevel,lowerZ,lower,upper:upperByPosition.get(keyXY(lower.x,lower.y))}
    break
  }
  if (!selected) return false
  const {targetFloor,lowerLevel,lowerZ,lower,upper} = selected
  const lever = pick(lower.wallNeighbors)

  upperLevel.map[upper.y][upper.x] = 'dwarvenliftoff'
  lowerLevel.map[lower.y][lower.x] = 'dwarvenliftoff'
  lowerLevel.map[lever.y][lever.x] = 'dwarvenlever'
  for (const level of deepLevels.slice(upperIndex+1,targetFloor+1))
    level.map[upper.y][upper.x] = 'dwarvenliftshaft'
  dungeonShortcuts.push({
    id: shortcutCfg.id || 'dwarven-ruins-lift-1',
    packageId: 'dwarvenRuins',
    kind: 'lift',
    unlocked: false,
    upper: {floor: 1, z: upperZ, x: upper.x, y: upper.y},
    lower: {floor: targetFloor, z: lowerZ, x: lower.x, y: lower.y},
    lever: {z: lowerZ, x: lever.x, y: lever.y}
  })
  return true
}

function importedDwarvenChambers(cm) {
  const around = [[0, -1], [0, 1], [-1, 0], [1, 0]]
  const seen = new Set(), chambers = []
  for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
    const startKey = keyXY(x, y)
    if (cm[y][x] !== 'marble' || seen.has(startKey)) continue
    const cells = [], queue = [{x, y}]
    seen.add(startKey)
    for (let head = 0; head < queue.length; head++) {
      const at = queue[head]
      cells.push(at)
      for (const [dx, dy] of around) {
        const nx = at.x + dx, ny = at.y + dy, key = keyXY(nx, ny)
        if (seen.has(key) || cm[ny]?.[nx] !== 'marble') continue
        seen.add(key)
        queue.push({x: nx, y: ny})
      }
    }
    if (cells.length >= 9) chambers.push(cells)
  }
  return chambers
}

function dwarvenImportedDoorClearance(level) {
  const cm = level?.map, clearance = new Set()
  if (!cm || !dwarvenRuinsImportedSource(level)) return clearance
  const doorWall = tile => ['dwarvenwall', 'dwarvenfortification', 'cavewall'].includes(tile)
  const seen = new Set()
  for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
    if (cm[y][x] !== 'dwarvendoorclosed' || seen.has(keyXY(x, y))) continue
    let horizontal = cm[y][x - 1] === 'dwarvendoorclosed' || cm[y][x + 1] === 'dwarvendoorclosed'
    let vertical = cm[y - 1][x] === 'dwarvendoorclosed' || cm[y + 1][x] === 'dwarvendoorclosed'
    if (!horizontal && !vertical) {
      vertical = doorWall(cm[y - 1][x]) || doorWall(cm[y + 1][x])
      horizontal = doorWall(cm[y][x - 1]) || doorWall(cm[y][x + 1])
    }
    const leaves = []
    if (horizontal) {
      let first = x, last = x
      while (cm[y][first - 1] === 'dwarvendoorclosed') first--
      while (cm[y][last + 1] === 'dwarvendoorclosed') last++
      for (let xx = first; xx <= last; xx++) {
        leaves.push({x: xx, y})
        seen.add(keyXY(xx, y))
      }
    }
    if (vertical) {
      let first = y, last = y
      while (cm[first - 1][x] === 'dwarvendoorclosed') first--
      while (cm[last + 1][x] === 'dwarvendoorclosed') last++
      for (let yy = first; yy <= last; yy++) {
        if (!seen.has(keyXY(x, yy))) leaves.push({x, y: yy})
        seen.add(keyXY(x, yy))
      }
    }
    if (!leaves.length) continue
    for (const leaf of leaves) {
      clearance.add(keyXY(leaf.x, leaf.y))
      for (let depth = 1; depth <= 3; depth++) {
        if (vertical) {
          clearance.add(keyXY(leaf.x - depth, leaf.y))
          clearance.add(keyXY(leaf.x + depth, leaf.y))
        }
        if (horizontal) {
          clearance.add(keyXY(leaf.x, leaf.y - depth))
          clearance.add(keyXY(leaf.x, leaf.y + depth))
        }
      }
    }
    const xs = leaves.map(p => p.x), ys = leaves.map(p => p.y)
    const minX = Math.min(...xs), maxX = Math.max(...xs)
    const minY = Math.min(...ys), maxY = Math.max(...ys)
    if (vertical) for (const wallY of [minY - 1, maxY + 1])
      for (let depth = 1; depth <= 3; depth++) {
        clearance.add(keyXY(minX - depth, wallY))
        clearance.add(keyXY(minX + depth, wallY))
      }
    if (horizontal) for (const wallX of [minX - 1, maxX + 1])
      for (let depth = 1; depth <= 3; depth++) {
        clearance.add(keyXY(wallX, minY - depth))
        clearance.add(keyXY(wallX, minY + depth))
      }
  }
  return clearance
}

// Imported DF levels carry no object layer. Dress their marble chambers with
// the same kinds of fittings found on procedural Ruins floors, using only
// cells that keep local routes connected and stay clear of stairs and doors.
// The DF map stores a boulder as terrain, hiding which exported floor glyph
// lies beneath it. Imported floors are marble, but infer from nearby walkable
// floor so a saved cave/fort boulder keeps the correct backdrop as well.
function importedBoulderUnderlay(cm, x, y) {
  const counts = new Map()
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    if (!dx && !dy) continue
    const tile = cm[y + dy]?.[x + dx]
    if (!tile || tile === 'boulder' || !TILE[tile]?.walk) continue
    if (/^dwarven(?:door|stairs|pressureplate|spikes)/.test(tile)) continue
    counts.set(tile, (counts.get(tile) || 0) + 1)
  }
  let best = 'marble', bestCount = 0
  for (const [tile, count] of counts)
    if (count > bestCount) { best = tile; bestCount = count }
  return TILE[best]?.walk ? best : 'marble'
}

function dressImportedDwarvenRuinsFloor(level, z, floorIndex) {
  if (!level?.map) return
  const cm = level.map, entrances = level.caves?.[0]?.entrances || []
  const around8 = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]
  const doorBuffer = dwarvenDoorwayBuffer(level)
  const stairBuffer = new Set(entrances.flatMap(e => dwarvenStairLandingKeys(e.x, e.y)))
  const doorClearance = dwarvenImportedDoorClearance(level)
  const occupied = new Set(groundItems.filter(g => g.level === z).map(g => keyXY(g.x, g.y)))
  const chambers = importedDwarvenChambers(cm)
  for (let i = chambers.length - 1; i > 0; i--) {
    const j = randInt(0, i)
    ;[chambers[i], chambers[j]] = [chambers[j], chambers[i]]
  }
  const smallRooms = chambers.map((cells, index) => ({cells, index})).filter(({cells}) => {
    const xs = cells.map(p => p.x), ys = cells.map(p => p.y)
    return Math.max(...xs) - Math.min(...xs) + 1 < 14 &&
      Math.max(...ys) - Math.min(...ys) + 1 < 14
  })
  const smallChambers = smallRooms.map(room => room.cells)
  const smallRoomIndices = new Set(smallRooms.map(room => room.index))
  const largeChambers = chambers.filter((cells, index) => !smallRoomIndices.has(index))
  const smallRoomKeys = new Set(smallChambers.flat().map(p => keyXY(p.x, p.y)))
  const placedBlocking = []
  let blockingCursor = 0
  const openNeighbours = (x, y) => around8.reduce((count, [dx, dy]) =>
    count + (cm[y + dy]?.[x + dx] === 'marble' ? 1 : 0), 0)
  const free = (x, y) => cm[y]?.[x] === 'marble' && !occupied.has(keyXY(x, y)) &&
    !doorBuffer.has(keyXY(x, y)) && (!doorClearance.has(keyXY(x, y)) || smallRoomKeys.has(keyXY(x, y))) &&
    !stairBuffer.has(keyXY(x, y)) &&
    entrances.every(e => Math.max(Math.abs(x - e.x), Math.abs(y - e.y)) > 2)
  const addBlocking = (kind, pool = chambers, spacing = 4) => {
    if (!pool.length) return null
    for (let offset = 0; offset < pool.length; offset++) {
      const index = (blockingCursor + offset) % pool.length
      for (const p of pool[index]) {
        if (!free(p.x, p.y) || openNeighbours(p.x, p.y) < 5 ||
            !furnitureSiteKeepsRoutes(cm, p.x, p.y) ||
            placedBlocking.some(q => Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) < spacing)) continue
        cm[p.y][p.x] = kind
        occupied.add(keyXY(p.x, p.y))
        placedBlocking.push({x: p.x, y: p.y})
        blockingCursor = (index + 1) % pool.length
        return p
      }
    }
    return null
  }
  const addGround = (kind, extra = {}, options = {}) => {
    const candidates = []
    const pool = options.pool || chambers
    for (const chamber of pool) for (const p of chamber) {
      if (!free(p.x, p.y) || openNeighbours(p.x, p.y) < 4) continue
      if (options.wallAdjacent && !dwarvenWallAdjacent(cm, p.x, p.y)) continue
      candidates.push(p)
    }
    if (!candidates.length) return null
    const p = pick(candidates)
    occupied.add(keyXY(p.x, p.y))
    groundItems.push({x: p.x, y: p.y, level: z, levelKind: 'chain', caveIndex: -1, kind, ...extra})
    return p
  }
  const stove = {burnUntil: 0, description: 'A stone-and-iron cooking stove in an old dwarven kitchen.'}
  const roomsBySize = () => smallRooms.slice().sort((a, b) => b.cells.length - a.cells.length)
  const claimed = new Set()
  // One library: put both bookshelves in the same room, even if the second
  // needs a tighter shelf-to-shelf gap. Never split them across bedrooms.
  let libraryRoom = null
  for (const room of roomsBySize()) {
    if (addBlocking('dwarvenshelf', [room.cells], 2)) {
      libraryRoom = room
      claimed.add(room.index)
      break
    }
  }
  if (libraryRoom) {
    addBlocking('dwarvenshelf', [libraryRoom.cells], 2) ||
      addBlocking('dwarvenshelf', [libraryRoom.cells], 1)
    // The library scroll pass uses these runtime-frame cells after dressing.
    level.importedLibraryRooms = [libraryRoom.cells.map(p => ({x: p.x, y: p.y}))]
  }
  // Beds have a bedroom separate from the library. A second bed joins the
  // first bedroom when it fits; otherwise it may claim another spare room.
  let bedRoom = null
  for (const room of roomsBySize()) {
    if (claimed.has(room.index)) continue
    if (addBlocking('dwarvenbed', [room.cells], 4)) {
      bedRoom = room
      claimed.add(room.index)
      break
    }
  }
  if (bedRoom) {
    let secondBed = null
    const freeRooms = roomsBySize().filter(room => !claimed.has(room.index))
    // Prefer a second, separate bedroom while leaving at least one free room
    // for the kitchen. With only one spare room, share the first bedroom.
    if (freeRooms.length > 1) {
      for (const room of freeRooms) {
        if (addBlocking('dwarvenbed', [room.cells], 4)) {
          claimed.add(room.index)
          secondBed = room
          break
        }
      }
    }
    if (!secondBed) addBlocking('dwarvenbed', [bedRoom.cells], 4) ||
      addBlocking('dwarvenbed', [bedRoom.cells], 1)
  }
  // The kitchen is another separate room. A stove and tables may share it
  // with each other, but never with beds or bookshelves.
  const kitchenRoom = roomsBySize().find(room => !claimed.has(room.index)) || null
  if (kitchenRoom) claimed.add(kitchenRoom.index)
  const kitchenPool = kitchenRoom ? [kitchenRoom.cells] : []
  let smallStove = null
  if (kitchenRoom) smallStove =
    addGround('dwarvenstove', stove, {wallAdjacent: true, pool: kitchenPool}) ||
    addGround('dwarvenstove', stove, {pool: kitchenPool})
  if (!smallStove) addGround('dwarvenstove', stove, {wallAdjacent: true, pool: largeChambers}) ||
    addGround('dwarvenstove', stove, {pool: largeChambers})
  for (let n = 0; n < 2; n++) {
    const placed = kitchenRoom ? addBlocking('dwarventable', kitchenPool) : null
    if (!placed) addBlocking('dwarventable', largeChambers)
  }
  for (let n = 0; n < 2; n++) addBlocking('dwarvencrate', chambers)
  addGround('anvil', {
    description: 'The abandoned dwarven anvil is cold; its surface is scarred by a thousand unfinished blades.'
  })
  for (let n = 0, count = randInt(2, 4); n < count; n++)
    addGround('chest', {
      opened: false, tier: dungeonLootTier('dwarvenRuins', floorIndex),
      importedDwarvenTreasure: true
    })
  const gems = ['quartz', 'amethyst', 'topaz', 'aquamarine', 'emerald', 'sapphire', 'ruby', 'amber']
  for (let n = 0, count = randInt(2, 4); n < count; n++)
    addGround(pick(gems), {importedDwarvenTreasure: true})
  for (let n = 0, count = randInt(3, 5); n < count; n++)
    addGround('dwarvenremains', {
      looted: false,
      description: pick([
        'The bones are laid where the collapse caught them.',
        'Old dwarven remains lie amid the abandoned settlement.',
        'A dead dwarf rests beside a rusted tool.'
      ])
    })
  for (let n = 0, count = randInt(3, 5); n < count; n++)
    addGround('skeleton', {
      looted: false, hasLoot: chance(0.10), description: pick(SKELETON_INSPECTIONS)
    })
  // Every originally disconnected area joined by our rubble tunnel gets an
  // independent 50% bonus treasure roll. It can still roll no bonus at all.
  for (const area of level.importedSeparatedAreas || []) {
    if (!chance(0.5)) continue
    addGround('chest', {
      opened: false, tier: dungeonLootTier('dwarvenRuins', floorIndex),
      importedDwarvenTreasure: true, secludedTreasure: true
    }, {pool: [area]})
  }
}

async function buildDwarvenRuinsStratum() {
  const cfg = WORLD_GEN_CONFIG.dungeons?.dwarvenRuins
  if (!cfg || !deepLevels[1]) return false
  deepLevels[0].kind = 'caves'
  deepLevels[1].kind = 'dwarvenFort'
  deepLevels[1].dungeonFloor = 0
  deepLevels[1].progress = 0

  const generatedCount = randInt(cfg.levelCountRange[0], cfg.levelCountRange[1])
  const levelCount = generatedCount + (cfg.importedLevel?.enabled ? 1 : 0)
  // The imported DF floor is always the penultimate Ruins floor. It adds one
  // level after the generated penultimate floor; the old final floor moves
  // one Z-level deeper and keeps the throne hall and Deep Mines connection.
  const importedFloorIndex = cfg.importedLevel?.enabled ? generatedCount - 1 : -1
  let entry = placeDwarvenRuinsFortDescent()
  if (!entry) return false
  for (let floorIndex = 0; floorIndex < levelCount; floorIndex++) {
    if (floorIndex === importedFloorIndex) {
      const imported = await DwarvenRuinsLevels.buildFloor(entry, floorIndex, levelCount)
      if (!imported) return false
      const importedZ = chainZForDepth(floorIndex + 4)
      // Carved passages are collapsed rubble over real marble floors. The
      // underlay keeps their background transparent and makes them mineable.
      for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
        if (imported.map[y][x] === 'dwarvenrubble')
          tileUnderlays[tileUnderlayKey(x, y, importedZ)] = 'marble'
        else if (imported.map[y][x] === 'boulder')
          tileUnderlays[tileUnderlayKey(x, y, importedZ)] =
            importedBoulderUnderlay(imported.map, x, y)
      }
      deepLevels.push(imported)
      dressImportedDwarvenRuinsFloor(imported, importedZ, floorIndex)
      entry = {...imported.caves[0].entrances[1]}
      continue
    }
    // Decide once per floor, not on each layout retry, so failed layouts do
    // not change the 35% kitchen probability.
    const includeKitchen = chance(cfg.kitchenChance ?? 0.35)
    let level = null
    for (let attempt = 0; attempt < cfg.floorGenerationRetries && !level; attempt++) {
      level = createDwarvenRuinsFloor(entry, floorIndex, levelCount, includeKitchen)
    }
    if (!level) return false
    const z = chainZForDepth(floorIndex + 4)
    const kitchens = level.rooms?.filter(room => room.archetype === 'Kitchen') || []
    if (kitchens.length !== Number(includeKitchen) || (includeKitchen && !kitchens[0]?.stoveSpot)) return false
    if (includeKitchen) {
      const kitchen = kitchens[0]
      groundItems.push({x:kitchen.stoveSpot.x,y:kitchen.stoveSpot.y,kind:'dwarvenstove',
        level:z,levelKind:'chain',caveIndex:-1,burnUntil:0,dungeonRoomId:kitchen.id,
        description:'An old dwarven kitchen stove stands beside the preparation tables.'})
    }
    for (const [xy, floor] of Object.entries(level._overlayUnderlays || {})) {
      const [x, y] = xy.split(',').map(Number)
      if (['dwarvenrubble', 'dwarvenstatue', 'dwarventhrone'].includes(level.map[y]?.[x]))
        tileUnderlays[`${z}:${xy}`] = floor
    }
    delete level._overlayUnderlays
    deepLevels.push(level)
    if (level.progressionKey) {
      const key = level.progressionKey
      const z = chainZForDepth(floorIndex + 4)
      if (key.mode === 'remains') {
        groundItems.push({
          x:key.x,y:key.y,level:z,levelKind:'chain',caveIndex:-1,kind:'skeleton',looted:false,hasLoot:false,
          dungeonKey:{kind:'dwarvenkey',keyId:key.keyId,progressionKey:true},
          description:'A dead dwarf still grips a small iron key beneath its ribs.'
        })
      } else if (key.mode !== 'championCarrier') {
        groundItems.push({
          x:key.x,y:key.y,level:z,levelKind:'chain',caveIndex:-1,kind:'dwarvenkey',keyId:key.keyId,
          progressionKey:true,progressionKeyMode:key.mode
        })
      }
    }
    for (const ordinaryKey of level.ordinaryKeys || []) {
      groundItems.push({
        x: ordinaryKey.x,
        y: ordinaryKey.y,
        level: chainZForDepth(floorIndex + 4),
        levelKind: 'chain',
        caveIndex: -1,
        kind: 'dwarvenkey',
        keyId: ordinaryKey.keyId,
        ordinaryDoorKey: true
      })
    }
    if (level._royalChestSpot) {
      const royalCfg = cfg.landmarks.throneHall.royalTreasury
      groundItems.push({
        x: level._royalChestSpot.x, y: level._royalChestSpot.y,
        level: chainZForDepth(floorIndex + 4), levelKind:'chain', caveIndex:-1,
        kind:'chest', opened:false, tier:royalCfg.rewardTier,
        royalThroneChest:true,
        dungeonRoomId:level.landmarks[0].roomId
      })
      const landmark = level.landmarks[0]
      const hallRoom = level.rooms.find(room => room.id === landmark.roomId)
      const treasury = dwarvenRoyalTreasury(hallRoom,landmark.thronePosition)
      const doorBuffer=dwarvenDoorwayBuffer(level)
      const spots = treasury.cells.filter(p => !doorBuffer.has(keyXY(p.x,p.y)) &&
        (p.x!==treasury.chest.x || p.y!==treasury.chest.y))
      const gemKinds = ['quartz','amethyst','topaz','aquamarine','emerald','sapphire','ruby','amber']
      for (let i=0,count=randInt(2,3);i<count;i++) {
        const [spot] = spots.splice(randInt(0,spots.length-1),1)
        groundItems.push({...spot,level:chainZForDepth(floorIndex+4),levelKind:'chain',caveIndex:-1,
          kind:pick(gemKinds),dungeonRoomId:hallRoom.id})
      }
    }
    delete level._royalChestSpot
    if (level._artifactSpot) {
      const lootCfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.loot
      groundItems.push({
        x: level._artifactSpot.x,
        y: level._artifactSpot.y,
        level: chainZForDepth(floorIndex + 4),
        levelKind: 'chain',
        caveIndex: -1,
        kind: 'chest',
        tier: lootCfg.artifactTier,
        opened: false,
        artifactGuaranteed: true,
        dwarvenRuinsArtifact: true,
        vaultId: level.vaults.find(vault => vault.artifactReserved)?.id || null
      })
    }
    for (const room of level.rooms || []) if (room.gallery) {
      const p = room.gallery.chest
      const cap = Math.max(...Object.keys(cfg.loot?.tierWeights || {'4':1}).map(Number))
      groundItems.push({x:p.x,y:p.y,level:chainZForDepth(floorIndex+4),levelKind:'chain',caveIndex:-1,
        kind:'chest',opened:false,tier:Math.min(cap,dungeonLootTier('dwarvenRuins',floorIndex,room)+1),
        dungeonRoomId:room.id, galleryReward:true})
    }
    spawnDwarvenRuinsRoomProps(level, chainZForDepth(floorIndex + 4))
    const descriptor = level.caves[0]
    if (floorIndex < levelCount - 1) {
      const down = descriptor.entrances[1]
      entry = {x: down.x, y: down.y}
    }
  }
  if (!placeDwarvenRuinsLift(levelCount)) return false
  if (!DungeonTraps.generate()) return false
  if (!DungeonHazards.generate()) return false
  return true
}

// Deep Caves 2.0, batch 1: topology variation is sampled once per layout
// attempt. Everything is resolved during seeded worldgen and stored as tiles;
// there is no runtime or save-only topology flag to desynchronize a replay.
function caveTopologyRoll(range) { return randInt(range[0], range[1]) }
function caveTopologyCenterRoll(range) {
  return Math.round((caveTopologyRoll(range) + caveTopologyRoll(range)) / 2)
}
function caveDryReachable(cm, start, floorTile) {
  if (cm[start.y]?.[start.x] !== floorTile && cm[start.y]?.[start.x] !== 'caveup') return new Set()
  const seen = new Set([keyXY(start.x, start.y)]), queue = [start]
  for (let i = 0; i < queue.length; i++) for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const x = queue[i].x + dx, y = queue[i].y + dy, key = keyXY(x, y)
    if (cm[y]?.[x] !== floorTile || seen.has(key)) continue
    seen.add(key); queue.push({x,y})
  }
  return seen
}
// Returns walking distance without altering the map. Used to avoid carving
// cosmetic 'loops' between two ends which are already connected nearby.
function caveDryPathLength(cm, start, target, floorTile) {
  const queue = [{x:start.x, y:start.y, d:0}], seen = new Set([keyXY(start.x,start.y)])
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]
    if (p.x === target.x && p.y === target.y) return p.d
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x=p.x+dx,y=p.y+dy,key=keyXY(x,y)
      if (cm[y]?.[x]!==floorTile || seen.has(key)) continue
      seen.add(key);queue.push({x,y,d:p.d+1})
    }
  }
  return Infinity
}

// Water is optional, never blocks stairs or disconnects a formerly connected
// dry cave. An unsuccessful pool is discarded, not repaired with new corridors.
function carveDeepWaterPockets(cm, rooms, bounds, entrance, floorTile, config, count, radiusX, radiusY) {
  let hasWater = false, accepted = 0
  const candidates = rooms.slice(1)
  for (let i=candidates.length-1;i>0;i--) { const j=randInt(0,i);[candidates[i],candidates[j]]=[candidates[j],candidates[i]] }
  for (const room of candidates) {
    if (accepted >= count) break
    const wx = room.cx + randInt(-config.waterCenterJitter, config.waterCenterJitter)
    const wy = room.cy + randInt(-config.waterCenterJitter, config.waterCenterJitter)
    const cells=[]
    for (let dy=-radiusY;dy<=radiusY;dy++) for (let dx=-radiusX;dx<=radiusX;dx++) {
      const x=wx+dx,y=wy+dy
      if (cm[y]?.[x]!==floorTile || (Math.abs(x-entrance.x)<=2 && Math.abs(y-entrance.y)<=2) ||
        dx*dx/(radiusX*radiusX)+dy*dy/(radiusY*radiusY) >= config.waterEllipseThreshold) continue
      cells.push({x,y});cm[y][x]='water'
    }
    if (cells.length < config.minWaterCells) { for (const p of cells) cm[p.y][p.x]=floorTile;continue }
    let remaining=0
    for(let y=bounds.y1;y<=bounds.y2;y++)for(let x=bounds.x1;x<=bounds.x2;x++)if(cm[y][x]===floorTile)remaining++
    if (caveDryReachable(cm,entrance,floorTile).size !== remaining) {
      for (const p of cells) cm[p.y][p.x]=floorTile
      continue
    }
    hasWater=true;accepted++
  }
  return hasWater
}

// Organic grotto chambers and winding passages, using the world seed.
function carveDeepDungeon(spot, floorTile, reserved) {
  const cfg = WORLD_GEN_CONFIG.caves.deep.grotto
  const variation = cfg.topologyVariation
  const densityDivisor = caveTopologyCenterRoll(variation.roomDensityDivisorRange)
  const countBonus = caveTopologyCenterRoll(variation.roomCountBonusRange) +
    (cfg.roomCountBonus - variation.baselineRoomCountBonus)
  const separationSquared = caveTopologyCenterRoll(variation.centerSeparationSquaredRange)
  const jitter = caveTopologyCenterRoll(variation.passageJitterRange)
  const alternativeRouteTarget=caveTopologyCenterRoll(variation.alternativeRouteTargetPercentRange)/100
  const loopLimit=Math.max(0,variation.extraLoopCountRange[1]+
    cfg.extraConnections-variation.baselineExtraConnections)
  const narrowChance = variation.singleWidthChance
  const edgeMin = caveTopologyRoll(variation.edgeVarianceMinRange)
  const edgeMax = caveTopologyRoll(variation.edgeVarianceMaxRange)
  // A cave can roll a true 0% water probability. Flooded Depths still adds
  // its usual +25 percentage points to the randomized grotto baseline.
  const baseWaterChance = chance(variation.dryChance) ? 0 :
    caveTopologyRoll(variation.waterChancePercentRange) / 100
  const waterChance = Math.max(0, Math.min(1,
    baseWaterChance + cfg.waterChance - variation.baselineWaterChance))
  const waterPockets = chance(waterChance) ? caveTopologyCenterRoll(variation.waterPocketCountRange) : 0
  const radiusXMax = variation.radiusXRange[1] + cfg.roomRadiusXRange[1] - variation.baselineRoomRadiusX
  const radiusYMax = variation.radiusYRange[1] + cfg.roomRadiusYRange[1] - variation.baselineRoomRadiusY
  const DIRS4 = [[0, -1], [0, 1], [-1, 0], [1, 0]]
  const sizes = cfg.sizes.map(size => size.slice())
  for (let i = sizes.length - 1; i > 0; i--) {
    const j = randInt(0, i)
    ;[sizes[i], sizes[j]] = [sizes[j], sizes[i]]
  }
  for (const [w, h] of sizes) {
    const anchors = [[9, 9], [w - 10, 9], [9, h - 10], [w - 10, h - 10],
      [Math.floor(w / 2), 9], [Math.floor(w / 2), h - 10],
      [9, Math.floor(h / 2)], [w - 10, Math.floor(h / 2)],
      [Math.floor(w / 2), Math.floor(h / 2)]]
    for (let i = anchors.length - 1; i > 0; i--) {
      const j = randInt(0, i)
      ;[anchors[i], anchors[j]] = [anchors[j], anchors[i]]
    }
    for (const [ax, ay] of anchors) {
      const bounds = {x1: spot.x - ax, y1: spot.y - ay}
      bounds.x2 = bounds.x1 + w - 1
      bounds.y2 = bounds.y1 + h - 1
      if (bounds.x1 < 2 || bounds.y1 < 2 || bounds.x2 >= MAP_W - 2 || bounds.y2 >= MAP_H - 2) continue
      if (reserved.some(r => bounds.x1 <= r.x2 + cfg.reservedPadding && bounds.x2 >= r.x1 - cfg.reservedPadding &&
        bounds.y1 <= r.y2 + cfg.reservedPadding && bounds.y2 >= r.y1 - cfg.reservedPadding)) continue

      // Choose separated centers first. Chambers can meet at their ragged
      // edges; this makes open caverns without square room boundaries.
      const targetRooms = Math.max(cfg.minRooms, Math.round(w * h / densityDivisor) + countBonus)
      const rooms = [{cx: spot.x, cy: spot.y}]
      for (let tries = 0; tries < cfg.roomPlacementTries && rooms.length < targetRooms; tries++) {
        const cx = randInt(bounds.x1 + cfg.roomCenterMargin, bounds.x2 - cfg.roomCenterMargin)
        const cy = randInt(bounds.y1 + cfg.roomCenterMargin, bounds.y2 - cfg.roomCenterMargin)
        if (rooms.some(r => (r.cx - cx) ** 2 + (r.cy - cy) ** 2 < separationSquared)) continue
        rooms.push({cx, cy})
      }
      // Topology targets are preferences: a densely sampled target must not
      // reject every feasible cave when a large room/spacing combination fits
      // fewer centers. Retain a genuine minimum number of chambers.
      if (rooms.length < Math.max(cfg.minRooms, Math.round(targetRooms * .66))) continue
      const cm = blankCaveMap()
      for (const room of rooms) {
        const rx = randInt(variation.radiusXRange[0], radiusXMax),
          ry = randInt(variation.radiusYRange[0], radiusYMax)
        room.x1 = Math.max(bounds.x1 + 1, room.cx - rx)
        room.x2 = Math.min(bounds.x2 - 1, room.cx + rx)
        room.y1 = Math.max(bounds.y1 + 1, room.cy - ry)
        room.y2 = Math.min(bounds.y2 - 1, room.cy + ry)
        // Angular radius changes every few tiles; the center always stays
        // open, while the wall becomes lobed rather than rectangular.
        const edge = Array.from({length: cfg.edgeSamples}, () => randInt(edgeMin, edgeMax) / 100)
        for (let y = room.y1; y <= room.y2; y++) for (let x = room.x1; x <= room.x2; x++) {
          const dx = (x - room.cx) / rx, dy = (y - room.cy) / ry
          const angle = Math.floor((Math.atan2(dy, dx) + Math.PI) * cfg.edgeSamples / (2 * Math.PI)) % cfg.edgeSamples
          if (dx * dx + dy * dy <= (cfg.baseRadius + edge[angle]) ** 2)
            cm[y][x] = floorTile
        }
        cm[room.cy][room.cx] = floorTile
      }
      // Step toward an offset midpoint and then the target; varied passage
      // widths and turns keep the links from reading as grid-aligned halls.
      const passage = (from, to) => {
        const mid = {
          x: Math.max(bounds.x1 + 2, Math.min(bounds.x2 - 2,
            Math.round((from.cx + to.cx) / 2) + randInt(-jitter, jitter))),
          y: Math.max(bounds.y1 + 2, Math.min(bounds.y2 - 2,
            Math.round((from.cy + to.cy) / 2) + randInt(-jitter, jitter)))
        }
        const brush = (x, y, width) => {
          const left = Math.floor((width - 1) / 2), right = Math.ceil((width - 1) / 2)
          for (let yy=y-left; yy<=y+right; yy++) for (let xx=x-left; xx<=x+right; xx++)
            if (xx > bounds.x1 && xx < bounds.x2 && yy > bounds.y1 && yy < bounds.y2)
              cm[yy][xx] = floorTile
        }
        const baseWidth = chance(narrowChance) ? 1 : caveTopologyCenterRoll(variation.passageWidthRange)
        let x = from.cx, y = from.cy, step = 0
        for (const goal of [mid, {x: to.cx, y: to.cy}]) {
          while (x !== goal.x || y !== goal.y) {
            const moveX = x !== goal.x && (y === goal.y || chance(cfg.passageHorizontalChance))
            if (moveX) x += Math.sign(goal.x - x)
            else y += Math.sign(goal.y - y)
            brush(x, y, step++ % cfg.passageWideCycle < cfg.passageWideSteps ?
              Math.min(4, baseWidth + 1) : baseWidth)
          }
        }
      }
      const connected = [rooms[0]], edges = new Set()
      const remaining = rooms.slice(1)
      const edgeKey = (a,b) => [rooms.indexOf(a), rooms.indexOf(b)].sort((x,y)=>x-y).join(':')
      while (remaining.length) {
        let best = null, score = Infinity
        for (const r of remaining) for (const parent of connected) {
          const d = (r.cx-parent.cx)**2 + (r.cy-parent.cy)**2
          if (d < score) { score=d;best={r,parent} }
        }
        passage(best.parent,best.r)
        edges.add(edgeKey(best.parent,best.r))
        connected.push(best.r)
        remaining.splice(remaining.indexOf(best.r),1)
      }
      // Choose genuine alternative routes. A nearby shortcut already reachable
      // in approximately the same walking distance is not a meaningful loop.
      const candidates=[]
      for(let a=0;a<rooms.length;a++)for(let b=a+1;b<rooms.length;b++){
        const from=rooms[a],to=rooms[b],direct=Math.abs(from.cx-to.cx)+Math.abs(from.cy-to.cy)
        if(edges.has(edgeKey(from,to)) || direct<variation.minLoopEndpointDistance ||
          direct>variation.maxLoopEndpointDistance)continue
        candidates.push({from,to,direct})
      }
      for(let i=candidates.length-1;i>0;i--){const j=randInt(0,i);[candidates[i],candidates[j]]=[candidates[j],candidates[i]]}
      const loopTarget=Math.min(loopLimit,Math.round(alternativeRouteTarget*Math.max(1,rooms.length-1)))
      let loops=0
      for(const pair of candidates){
        if(loops>=loopTarget)break
        if(caveDryPathLength(cm,pair.from,pair.to,floorTile) < pair.direct*variation.loopDetourFactor)continue
        passage(pair.from,pair.to);edges.add(edgeKey(pair.from,pair.to));loops++
      }
      // Jagged chamber edges can leave tiny isolated floor fragments. Keep
      // only the continuous grotto reached from the staircase.
      const reachable = new Set([keyXY(spot.x, spot.y)]), flood = [spot]
      for (let i = 0; i < flood.length; i++) for (const [dx, dy] of DIRS4) {
        const x = flood[i].x + dx, y = flood[i].y + dy, key = keyXY(x, y)
        if (cm[y]?.[x] !== floorTile || reachable.has(key)) continue
        reachable.add(key)
        flood.push({x, y})
      }
      for (let y = bounds.y1; y <= bounds.y2; y++)
        for (let x = bounds.x1; x <= bounds.x2; x++)
          if (cm[y][x] === floorTile && !reachable.has(keyXY(x, y))) cm[y][x] = 'cavewall'
      // Several independent pockets may be accepted; each must preserve
      // cardinal dry access to every other part of the cave.
      // Reuse the silhouette's contour softener conservatively: add small
      // exterior bulges, never cut away narrow escape routes or room entrances.
      softenSilhouetteOutline(cm,bounds,spot,floorTile,{
        outlineMinStraightRun:caveTopologyRoll(variation.smoothingMinRunRange),
        outlineChangeFraction:caveTopologyRoll(variation.smoothingPercentRange)/100,
        expandOnly:true
      })
      const hasWater = waterPockets > 0 && carveDeepWaterPockets(cm,rooms,bounds,spot,floorTile,
        cfg,waterPockets,Math.max(1,caveTopologyCenterRoll(variation.waterRadiusXRange) +
          cfg.waterRadiusX - variation.baselineWaterRadiusX),
        Math.max(1,caveTopologyCenterRoll(variation.waterRadiusYRange) +
          cfg.waterRadiusY - variation.baselineWaterRadiusY))
      let dryFloor = 0
      for (let y = bounds.y1; y <= bounds.y2; y++)
        for (let x = bounds.x1; x <= bounds.x2; x++)
          if (cm[y][x] === floorTile) dryFloor++
      if (dryFloor < Math.round(w * h * cfg.minDryFloorFraction)) continue
      return {cm, rooms, bounds, hasWater, topology:{alternativeRouteTarget,
        attemptedLoops:loopTarget,acceptedLoops:loops}}
    }
  }
  return null
}

// A second z:-2 layout: branching, narrow dug passages and scattered pockets.
// It can fit around crowded surface entrances where a broad grotto cannot.
function carveBurrowDungeon(spot, floorTile, reserved) {
  const cfg = WORLD_GEN_CONFIG.caves.deep.burrow
  const variation = cfg.topologyVariation
  const turnChance = Math.max(0, Math.min(.85,
    caveTopologyRoll(variation.turnPercentRange) / 100 + cfg.turnChance - variation.baselineTurnChance))
  const branchCountBonus = caveTopologyCenterRoll(variation.branchCountBonusRange)
  const stepBonus = caveTopologyCenterRoll(variation.stepLengthBonusRange) +
    (cfg.stepLengthBonus - variation.baselineStepLengthBonus)
  const normalRadius = caveTopologyRoll(variation.normalBrushRadiusRange)
  const wideRadius = Math.max(normalRadius, caveTopologyRoll(variation.wideBrushRadiusRange))
  const widePeriod = caveTopologyCenterRoll(variation.widePeriodRange)
  const wideSteps = caveTopologyRoll(variation.wideStepsRange)
  const pocketHalfSize = caveTopologyCenterRoll(variation.pocketHalfSizeRange)
  const alternativeRouteTarget=caveTopologyCenterRoll(variation.alternativeRouteTargetPercentRange)/100
  const extraLinkLimit=variation.extraLoopCountRange[1]
  const continueLastBranchChance = caveTopologyRoll(variation.continueLastBranchPercentRange) / 100
  const waterChance = chance(variation.dryChance) ? 0 :
    caveTopologyRoll(variation.waterChancePercentRange) / 100
  const waterPockets = chance(waterChance) ? caveTopologyRoll(variation.waterPocketCountRange) : 0
  const sizes = cfg.sizes
  const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]]
  for (const [w, h] of sizes) {
    const edge = cfg.anchorEdgeOffset
    const anchors = [[Math.floor(w / 2), Math.floor(h / 2)], [edge, Math.floor(h / 2)],
      [w - edge - 1, Math.floor(h / 2)], [Math.floor(w / 2), edge],
      [Math.floor(w / 2), h - edge - 1], [edge, edge], [w - edge - 1, h - edge - 1]]
    for (let n = anchors.length - 1; n > 0; n--) {
      const j = randInt(0, n)
      ;[anchors[n], anchors[j]] = [anchors[j], anchors[n]]
    }
    for (const [ax, ay] of anchors) {
      const bounds = {x1: spot.x - ax, y1: spot.y - ay}
      bounds.x2 = bounds.x1 + w - 1
      bounds.y2 = bounds.y1 + h - 1
      if (bounds.x1 < 2 || bounds.y1 < 2 || bounds.x2 >= MAP_W - 2 || bounds.y2 >= MAP_H - 2) continue
      if (reserved.some(r => bounds.x1 <= r.x2 + cfg.reservedPadding && bounds.x2 >= r.x1 - cfg.reservedPadding &&
        bounds.y1 <= r.y2 + cfg.reservedPadding && bounds.y2 >= r.y1 - cfg.reservedPadding)) continue
      const cm = blankCaveMap(), rooms = []
      const brush = (x, y, wide) => {
        const radius = wide ? wideRadius : normalRadius
        for (let yy = y - radius; yy <= y + radius; yy++)
          for (let xx = x - radius; xx <= x + radius; xx++)
            if (xx > bounds.x1 && xx < bounds.x2 && yy > bounds.y1 && yy < bounds.y2)
              cm[yy][xx] = floorTile
      }
      brush(spot.x, spot.y, true)
      const tips = [{x: spot.x, y: spot.y}]
      const branches = Math.min(variation.maxBranches, Math.max(variation.minBranches +
        cfg.minBranches - variation.baselineMinBranches,
        Math.round(w * h / cfg.branchDensityDivisor) + branchCountBonus))
      for (let branch = 0; branch < branches; branch++) {
        const origin = chance(continueLastBranchChance) ? tips[tips.length-1] : pick(tips)
        let x = origin.x, y = origin.y
        let [dx, dy] = pick(dirs)
        const steps = randInt(Math.max(variation.minSteps + cfg.minSteps - variation.baselineMinSteps,
          Math.round((w + h) / 3)),
          w + h + stepBonus)
        for (let step = 0; step < steps; step++) {
          if (chance(turnChance)) [dx, dy] = pick(dirs)
          const nx = x + dx, ny = y + dy
          if (nx <= bounds.x1 + cfg.boundsMargin || nx >= bounds.x2 - cfg.boundsMargin ||
            ny <= bounds.y1 + cfg.boundsMargin || ny >= bounds.y2 - cfg.boundsMargin) {
            ;[dx, dy] = pick(dirs)
            continue
          }
          x = nx; y = ny
          brush(x, y, step % widePeriod < wideSteps)
        }
        brush(x, y, true)
        tips.push({x, y})
        rooms.push({cx:x,cy:y,x1:x-pocketHalfSize,x2:x+pocketHalfSize,
          y1:y-pocketHalfSize,y2:y+pocketHalfSize})
      }
      // Burrow shortcuts are short, narrow connectors across nearby branches;
      // unlike grotto loops, they never carve new broad chambers.
      const candidates=[]
      for(let a=0;a<tips.length;a++)for(let b=a+1;b<tips.length;b++){
        const from=tips[a],to=tips[b],direct=Math.abs(from.x-to.x)+Math.abs(from.y-to.y)
        if(direct>=variation.minLoopEndpointDistance && direct<=variation.maxLoopEndpointDistance)
          candidates.push({from,to,direct})
      }
      for(let i=candidates.length-1;i>0;i--){const j=randInt(0,i);[candidates[i],candidates[j]]=[candidates[j],candidates[i]]}
      const extraLinks=Math.min(extraLinkLimit,Math.round(alternativeRouteTarget*Math.max(1,tips.length-1)))
      let made=0
      for(const p of candidates){
        if(made>=extraLinks)break
        if(caveDryPathLength(cm,p.from,p.to,floorTile)<p.direct*variation.loopDetourFactor)continue
        let x=p.from.x,y=p.from.y
        const horizontalFirst=chance(.5)
        for(const axis of (horizontalFirst?['x','y']:['y','x']))while((axis==='x'?x:y)!==(axis==='x'?p.to.x:p.to.y)){
          if(axis==='x')x+=Math.sign(p.to.x-x);else y+=Math.sign(p.to.y-y)
          if(x>bounds.x1 && x<bounds.x2 && y>bounds.y1 && y<bounds.y2)cm[y][x]=floorTile
        }
        made++
      }
      let floor=0
      for(let y=bounds.y1;y<=bounds.y2;y++)for(let x=bounds.x1;x<=bounds.x2;x++)if(cm[y][x]===floorTile)floor++
      if(floor<cfg.minFloorTiles || floor/(w*h)>variation.maxDryFootprintFraction)continue
      // Very light exterior smoothing keeps long straight tunnel walls from
      // looking machine-cut, without broadening the burrow into a grotto.
      softenSilhouetteOutline(cm,bounds,spot,floorTile,{
        outlineMinStraightRun:caveTopologyRoll(variation.smoothingMinRunRange),
        outlineChangeFraction:caveTopologyRoll(variation.smoothingPercentRange)/100,
        expandOnly:true
      })
      const hasWater = waterPockets>0 && carveDeepWaterPockets(cm,
        [{cx:spot.x,cy:spot.y},...rooms],bounds,spot,floorTile,
        {waterCenterJitter:variation.waterCenterJitter,
          minWaterCells:variation.minWaterCells,waterEllipseThreshold:.88},
        waterPockets,variation.waterRadiusX,variation.waterRadiusY)
      // Water can only remove dry cells, never sever mandatory paths.
      return {cm,rooms,bounds,hasWater,style:'burrow',topology:{alternativeRouteTarget,
        attemptedLoops:extraLinks,acceptedLoops:made}}
    }
  }
  return null
}

function silhouetteDryFloorConnected(cm,bounds,spot,floorTile) {
  const seen=new Set([keyXY(spot.x,spot.y)]),queue=[spot]
  for(let i=0;i<queue.length;i++)for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
    const x=queue[i].x+dx,y=queue[i].y+dy,k=keyXY(x,y)
    if(cm[y]?.[x]!==floorTile||seen.has(k))continue
    seen.add(k);queue.push({x,y})
  }
  let floor=0
  for(let y=bounds.y1;y<=bounds.y2;y++)for(let x=bounds.x1;x<=bounds.x2;x++)if(cm[y][x]===floorTile)floor++
  return seen.size===floor
}

// Soften long, cut-looking exterior edges without blurring thin silhouette limbs.
function softenSilhouetteOutline(cm,bounds,spot,floorTile,options=null) {
  const cfg=options || WORLD_GEN_CONFIG.caves.deep.silhouette
  const original=cm.map(row=>row.slice()),dirs=[[0,-1],[1,0],[0,1],[-1,0]]
  const inside=p=>p.x>bounds.x1&&p.x<bounds.x2&&p.y>bounds.y1&&p.y<bounds.y2
  const safe=p=>Math.max(Math.abs(p.x-spot.x),Math.abs(p.y-spot.y))<=1
  const hash=(x,y,salt)=>{
    let value=(WORLD_SEED>>>0)^Math.imul(x+1,73856093)^Math.imul(y+1,19349663)^Math.imul(salt+1,83492791)
    value=Math.imul(value^(value>>>16),0x45d9f3b)
    return (value^(value>>>16))>>>0
  }
  // Exterior rock is connected to the reserved boundary; enclosed holes stay intact.
  const outside=new Set([keyXY(bounds.x1,bounds.y1)]),queue=[{x:bounds.x1,y:bounds.y1}]
  for(let i=0;i<queue.length;i++)for(const [dx,dy] of dirs) {
    const x=queue[i].x+dx,y=queue[i].y+dy,k=keyXY(x,y)
    if(x<bounds.x1||x>bounds.x2||y<bounds.y1||y>bounds.y2||outside.has(k)||original[y][x]!=='cavewall')continue
    outside.add(k);queue.push({x,y})
  }
  let floor=0
  for(let y=bounds.y1;y<=bounds.y2;y++)for(let x=bounds.x1;x<=bounds.x2;x++)if(original[y][x]===floorTile)floor++
  const budget=Math.floor(floor*cfg.outlineChangeFraction),proposals=[]
  for(let side=0;side<dirs.length;side++) {
    const [dx,dy]=dirs[side],tx=dy===0?0:1,ty=dx===0?0:1
    const edge=(x,y)=>original[y]?.[x]===floorTile&&outside.has(keyXY(x+dx,y+dy))&&original[y-dy]?.[x-dx]===floorTile
    for(let y=bounds.y1+1;y<bounds.y2;y++)for(let x=bounds.x1+1;x<bounds.x2;x++) {
      if(!edge(x,y)||edge(x-tx,y-ty))continue
      const run=[]
      for(let xx=x,yy=y;edge(xx,yy);xx+=tx,yy+=ty)run.push({x:xx,y:yy})
      if(run.length<cfg.outlineMinStraightRun)continue
      const seed=hash(x,y,side)
      for(let start=2;start+4<run.length-1;start+=7+(seed%3)) {
        const base=run.slice(start,start+4),order=hash(base[0].x,base[0].y,side+4)
        proposals.push({base,dx,dy,order,expand:cfg.expandOnly||!!(order&1)})
      }
    }
  }
  proposals.sort((a,b)=>a.order-b.order)
  let changed=0
  const touched=new Set()
  for(const {base,dx,dy,expand} of proposals) {
    const baseKeys=new Set(base.map(p=>keyXY(p.x,p.y))),patch=[]
    const heights=[1,2,2,1]
    for(let i=0;i<base.length;i++)for(let depth=1;depth<=heights[i];depth++) {
      const p=base[i]
      const q=expand?{x:p.x+dx*depth,y:p.y+dy*depth}:{x:p.x-dx*(depth-1),y:p.y-dy*(depth-1)}
      if(!inside(q))break
      patch.push(q)
    }
    if(!patch.length||changed+patch.length>budget||patch.some(p=>safe(p)||touched.has(keyXY(p.x,p.y))))continue
    const expected=expand?'cavewall':floorTile,replacement=expand?floorTile:'cavewall'
    if(patch.some(p=>cm[p.y][p.x]!==expected))continue
    // Bulges may extend a local edge, but must not bridge another cave lobe.
    if(expand&&patch.some(p=>dirs.some(([nx,ny])=>original[p.y+ny]?.[p.x+nx]===floorTile&&!baseKeys.has(keyXY(p.x+nx,p.y+ny)))))continue
    for(const p of patch)cm[p.y][p.x]=replacement
    // Exterior-only expansions can never disconnect a dry cave. The full
    // flood check remains necessary for the silhouette's inward notches.
    if(!cfg.expandOnly && !silhouetteDryFloorConnected(cm,bounds,spot,floorTile)) {
      for(const p of patch)cm[p.y][p.x]=expected
      continue
    }
    for(const p of patch)touched.add(keyXY(p.x,p.y))
    changed+=patch.length
  }
  return changed
}

// Compact, connected obstacle outlines. The candidate's center always remains occupied.
function silhouetteObstacleCells(center,size,kind,shape) {
  const cells=[]
  const rockCorners=[[0,8],[2,6],[0,2,6],[0,2,8],[0,6,8],[2,6,8],[0,2,6,8],[0]]
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    if(size===3) {
      const omit=kind==='water'?(shape%2===0?[0,8]:[2,6]):rockCorners[shape%rockCorners.length]
      if(omit.includes(y*3+x))continue
    } else if(size===2 && y*2+x===[0,1,2][shape%3])continue
    cells.push({x:center.x+x-Math.floor(size/2),y:center.y+y-Math.floor(size/2)})
  }
  return cells
}

// Stop neighboring placements from rebuilding the same conspicuous square island.
function silhouetteRockIsRectangle(cm,start) {
  if(cm[start.y]?.[start.x]!=='cavewall')return false
  const queue=[start],seen=new Set([keyXY(start.x,start.y)])
  let x1=start.x,x2=start.x,y1=start.y,y2=start.y
  for(let i=0;i<queue.length;i++) {
    const p=queue[i]
    x1=Math.min(x1,p.x);x2=Math.max(x2,p.x);y1=Math.min(y1,p.y);y2=Math.max(y2,p.y)
    for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
      const x=p.x+dx,y=p.y+dy,k=keyXY(x,y)
      if(cm[y]?.[x]!=='cavewall'||seen.has(k))continue
      seen.add(k);queue.push({x,y})
      // The surrounding rock mass is not an isolated generated outcrop.
      if(queue.length>64)return false
    }
  }
  return queue.length>=4&&x2>x1&&y2>y1&&queue.length===(x2-x1+1)*(y2-y1+1)
}

// Break long dry-floor runs with rock or water, preserving one dry component.
function breakLongSilhouetteRuns(cm, bounds, spot, floorTile, waterChance) {
  const limit = WORLD_GEN_CONFIG.caves.deep.silhouette.maxStraightRun
  const pillars = new Set(), directions = [[1,0],[0,1]]
  const safe = p => Math.max(Math.abs(p.x-spot.x),Math.abs(p.y-spot.y)) <= 1
  const inside = p => p.x>bounds.x1 && p.x<bounds.x2 && p.y>bounds.y1 && p.y<bounds.y2
  const connected=()=>silhouetteDryFloorConnected(cm,bounds,spot,floorTile)
  // Every accepted iteration reserves another obstruction permanently, so this terminates.
  for(let iteration=0;iteration<(bounds.x2-bounds.x1+1)*(bounds.y2-bounds.y1+1);iteration++) {
    const runs=[]
    for(const [dx,dy] of directions) for(let y=bounds.y1+1;y<bounds.y2;y++)for(let x=bounds.x1+1;x<bounds.x2;x++) {
      if(cm[y][x]!==floorTile||cm[y-dy]?.[x-dx]===floorTile)continue
      const cells=[]
      for(let xx=x,yy=y;cm[yy]?.[xx]===floorTile;xx+=dx,yy+=dy)cells.push({x:xx,y:yy})
      if(cells.length>limit)runs.push({cells,dx,dy})
    }
    if(!runs.length)return true
    runs.sort((a,b)=>b.cells.length-a.cells.length)
    // One seeded roll per obstruction, shared by all of its placement attempts.
    const obstacleTile=chance(waterChance)?'water':'cavewall'
    const shape=randInt(0,obstacleTile==='water'?3:7)
    let changed=false
    for(const {cells,dx,dy} of runs) {
      const candidates=cells.slice(1,-1).sort((a,b)=>
        Math.abs(cells.indexOf(a)-(cells.length-1)/2)-Math.abs(cells.indexOf(b)-(cells.length-1)/2))
      for(const p of candidates) {
        if(safe(p))continue
        // Prefer clustered rocks or notched, connected pools over single-tile pinholes.
        for(const size of [3,2]) {
          let block=silhouetteObstacleCells(p,size,obstacleTile,shape)
          // Preserve earlier obstructions and the silhouette's original rock boundary.
          block=block.filter(q=>inside(q)&&cm[q.y][q.x]===floorTile)
          if(block.some(q=>!inside(q)||safe(q)))continue
          const old=block.map(q=>cm[q.y][q.x])
          for(const q of block)cm[q.y][q.x]=obstacleTile
          if(connected() && (obstacleTile!=='cavewall'||!silhouetteRockIsRectangle(cm,p))){for(const q of block)pillars.add(keyXY(q.x,q.y));changed=true;break}
          block.forEach((q,i)=>{cm[q.y][q.x]=old[i]})
        }
        if(changed)break
        cm[p.y][p.x]=obstacleTile
        if(connected() && (obstacleTile!=='cavewall'||!silhouetteRockIsRectangle(cm,p))) { pillars.add(keyXY(p.x,p.y));changed=true;break }
        // A one-tile-wide limb needs a dry bend around its new obstruction.
        for(const side of [1,-1]) {
          const nx=-dy*side,ny=dx*side
          const detour=[{x:p.x-dx+nx,y:p.y-dy+ny},{x:p.x+nx,y:p.y+ny},{x:p.x+dx+nx,y:p.y+dy+ny}]
          if(detour.some(q=>!inside(q)||pillars.has(keyXY(q.x,q.y))))continue
          const old=detour.map(q=>cm[q.y][q.x])
          for(const q of detour)cm[q.y][q.x]=floorTile
          if(connected() && (obstacleTile!=='cavewall'||!silhouetteRockIsRectangle(cm,p))) { pillars.add(keyXY(p.x,p.y));changed=true;break }
          detour.forEach((q,i)=>{cm[q.y][q.x]=old[i]})
        }
        if(changed)break
        cm[p.y][p.x]=floorTile
      }
      if(changed)break
    }
    if(!changed)return false
  }
  return false
}

// Choose size independently of source count and placement retries. Compensate
// for empty pixels so sparse silhouettes do not become tiny playable caves.
function silhouetteSizePlan(prototype) {
  const cfg=WORLD_GEN_CONFIG.caves.deep.silhouette
  let value=(WORLD_SEED>>>0)^0x73a9b51d
  value=Math.imul(value^(value>>>16),0x45d9f3b)
  value=Math.imul(value^(value>>>16),0x45d9f3b)
  const roll=(value^(value>>>16))>>>0
  const [min,max]=cfg.targetDryFloorRange,targetFloor=min+roll%(max-min+1)
  const rows=prototype.rows,pw=rows[0].length,ph=rows.length
  const solid=rows.reduce((sum,row)=>sum+Array.from(row).filter(c=>c==='1').length,0)
  if(!solid)return {targetFloor,sizes:[]}
  const density=solid/(pw*ph),aspect=cfg.maxFootprint[0]/cfg.maxFootprint[1],sizes=[]
  for(const fraction of cfg.placementScaleFractions){
    const area=targetFloor*fraction/(density*cfg.dryFloorRetention)
    const width=Math.sqrt(area*aspect),height=Math.sqrt(area/aspect)
    const scale=Math.min(1,(cfg.maxFootprint[0]-4)/width,(cfg.maxFootprint[1]-4)/height)
    const size=[Math.min(cfg.maxFootprint[0],Math.ceil(width*scale)+4),Math.min(cfg.maxFootprint[1],Math.ceil(height*scale)+4)]
    if(!sizes.some(s=>s[0]===size[0]&&s[1]===size[1]))sizes.push(size)
  }
  return {targetFloor,sizes}
}

// Integer prototype sampling keeps geometry independent of browser image decoding.
function carveSilhouetteDungeon(spot, floorTile, reserved, chosenPrototype = CAVE_SILHOUETTES[0]) {
  const cfg = WORLD_GEN_CONFIG.caves.deep.silhouette
  const prototype = chosenPrototype
  const rows = prototype.rows, ph = rows.length, pw = rows[0].length
  const mirror = chance(.5)
  // Roll once per silhouette cave, not once per long run. A dry cave has
  // exclusively rock separators; others may still roll any ratio up to 25%.
  const waterChance = chance(cfg.dryChance) ? 0 :
    caveTopologyRoll(cfg.waterChancePercentRange) / 100
  for (const [w, h] of silhouetteSizePlan(prototype).sizes) {
    const cells = []
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const sx = Math.floor((x - 2) * pw / (w - 4))
      const sy = Math.floor((y - 2) * ph / (h - 4))
      if (rows[sy][mirror ? pw - 1 - sx : sx] === '1') cells.push({x, y})
    }
    if (cells.length < cfg.minFloorTiles) continue
    // Different solid anchors let the same shape fit beside nearby caves.
    const targets = [[w/2,h/2],[w/4,h/4],[3*w/4,h/4],[w/4,3*h/4],[3*w/4,3*h/4]]
    for (const [tx,ty] of targets) {
      const anchor = cells.reduce((a,b) => (b.x-tx)**2+(b.y-ty)**2 < (a.x-tx)**2+(a.y-ty)**2 ? b : a)
      const bounds = {x1:spot.x-anchor.x,y1:spot.y-anchor.y}
      bounds.x2=bounds.x1+w-1; bounds.y2=bounds.y1+h-1
      if (bounds.x1<2 || bounds.y1<2 || bounds.x2>=MAP_W-2 || bounds.y2>=MAP_H-2) continue
      if (reserved.some(r => bounds.x1<=r.x2+2 && bounds.x2>=r.x1-2 && bounds.y1<=r.y2+2 && bounds.y2>=r.y1-2)) continue
      const cm=blankCaveMap()
      const floors=cells.map(p=>({x:bounds.x1+p.x,y:bounds.y1+p.y}))
      for (const p of floors) cm[p.y][p.x]=floorTile
      for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) cm[spot.y+dy][spot.x+dx]=floorTile
      const seen=new Set(), queue=[spot], dirs=[[0,-1],[1,0],[0,1],[-1,0]]
      const flood=()=>{
        for(let i=0;i<queue.length;i++) {
          const p=queue[i];seen.add(keyXY(p.x,p.y))
          for(const [dx,dy] of dirs) {
            const x=p.x+dx,y=p.y+dy,k=keyXY(x,y)
            if(cm[y]?.[x]!==floorTile || seen.has(k)) continue
            seen.add(k);queue.push({x,y})
          }
        }
      }
      flood()
      // Detached horns, weapons and thin diagonal limbs get short dry links.
      for(const p of floors) if(!seen.has(keyXY(p.x,p.y))) {
        const near=queue.reduce((a,b)=>Math.abs(b.x-p.x)+Math.abs(b.y-p.y)<Math.abs(a.x-p.x)+Math.abs(a.y-p.y)?b:a)
        let x=p.x,y=p.y
        while(x!==near.x || y!==near.y) {
          cm[y][x]=floorTile
          if(x!==near.x)x+=Math.sign(near.x-x);else y+=Math.sign(near.y-y)
        }
        seen.clear();queue.length=0;queue.push(spot);flood()
      }
      softenSilhouetteOutline(cm,bounds,spot,floorTile)
      if (!breakLongSilhouetteRuns(cm,bounds,spot,floorTile,waterChance)) continue
      let dryFloor=0
      for(let y=bounds.y1;y<=bounds.y2;y++)for(let x=bounds.x1;x<=bounds.x2;x++)if(cm[y][x]===floorTile)dryFloor++
      if(dryFloor<cfg.minFloorTiles)continue
      return {cm,bounds,rooms:[],hasWater:cm.some(row=>row.includes('water')),silhouetteId:prototype.id,silhouetteIds:prototype.sourceIds}
    }
  }
  return null
}

// Each world needs a silhouette, a broad grotto and a compact burrow at z:-2. Other
// branches are optional and use either generator, with reserved nonoverlap.
// Distance affects the first link between two source caves independently of
// the world affinity and the separate penalty for already-large complexes.
// The bands describe source-to-source rock gaps, not the carved detour length.
function deepCaveMergeDistanceChance(cfg,rockDistance) {
  const band=cfg.distanceBands.find(b=>rockDistance>=b.minRock&&rockDistance<=b.maxRock)
  if(!band)return 0
  const t=band.minRock===band.maxRock?0:(rockDistance-band.minRock)/(band.maxRock-band.minRock)
  return band.nearChance+(band.farChance-band.nearChance)*t
}

// Deep Caves 2.0: optional, bounded links between the existing source caves.
// Links belong only to the shared z:-2 map: a silhouette's source mask and
// the brown-burrow source mask are deliberately never modified.
function deepCaveComplexes(level) {
  const cfg = WORLD_GEN_CONFIG.caves.deep.merging
  const tiles = level.map, sources = level.caveMaps, n = sources.length
  const dry = t => t === 'cavefloor2' || t === 'caveup'
  const k = (x,y) => y * MAP_W + x
  const dirs = [[0,-1],[-1,0],[1,0],[0,1]]
  const parent = Array.from({length:n}, (_,i)=>i)
  const sizes = new Array(n).fill(1)
  const areas = sources.map(cm => cm.reduce((v,row)=>v+row.filter(dry).length,0))
  const areaTotals = areas.slice()
  const degree = new Array(n).fill(0)
  const root = i => {while(parent[i]!==i)i=parent[i];return i}
  const blockedStairs = level.caves.flatMap(c => c.entrances || [])
  const nearStairs = (x,y) => blockedStairs.some(e=>Math.max(Math.abs(x-e.x),Math.abs(y-e.y))<=cfg.stairClearance)
  const ends = sources.map(cm => {
    const pts=[]
    for(let y=2;y<MAP_H-2;y++)for(let x=2;x<MAP_W-2;x++){
      if(!dry(cm[y][x]) || nearStairs(x,y))continue
      if(dirs.some(([dx,dy])=>tiles[y+dy][x+dx]==='cavewall'))pts.push({x,y})
    }
    return pts
  })
  const candidates=[]
  for(let a=0;a<n;a++)for(let b=a+1;b<n;b++){
    let best=[]
    for(const e of ends[a])for(const f of ends[b]){
      const d=Math.abs(e.x-f.x)+Math.abs(e.y-f.y)-1
      if(d<cfg.minRock || d>cfg.maxRock)continue
      best.push({a,b,e,f,d})
    }
    best.sort((p,q)=>p.d-q.d || p.e.y-q.e.y || p.e.x-q.e.x || p.f.y-q.f.y || p.f.x-q.f.x)
    // Bounded options prevent a large coastline from dominating worldgen time.
    candidates.push(...best.slice(0,cfg.pairCandidates))
  }
  candidates.sort((a,b)=>a.d-b.d || a.a-b.a || a.b-b.b || a.e.y-b.e.y || a.e.x-b.e.x)
  const affinity=(randInt(cfg.affinity[0],cfg.affinity[1]))/100
  const links=[]
  const findRockConnector = ({e,f}) => {
    const queue=[{x:e.x,y:e.y,n:0,prev:-1}]
    const visited=new Set([k(e.x,e.y)])
    for(let at=0;at<queue.length;at++){
      const here=queue[at]
      if(here.x===f.x && here.y===f.y && here.n>=cfg.minRock && here.n<=cfg.maxRock){
        const path=[]
        for(let q=here.prev;q>0;q=queue[q].prev)path.push({x:queue[q].x,y:queue[q].y})
        return path.reverse()
      }
      if(here.n>cfg.maxRock || Math.abs(here.x-f.x)+Math.abs(here.y-f.y)>cfg.maxRock+1-here.n)continue
      for(const [dx,dy] of dirs){
        const x=here.x+dx,y=here.y+dy
        if(x<2||y<2||x>=MAP_W-2||y>=MAP_H-2||visited.has(k(x,y)))continue
        const ending=x===f.x && y===f.y
        if(!ending && (tiles[y][x]!=='cavewall' || nearStairs(x,y)))continue
        if(ending && !dry(tiles[y][x]))continue
        visited.add(k(x,y));queue.push({x,y,n:here.n+(!ending?1:0),prev:at})
      }
    }
    return null
  }
  const attempted = new Set()
  for(const entry of candidates){
    const {a,b,d}=entry, ra=root(a),rb=root(b)
    if(ra===rb || degree[a]>=cfg.maxDegree || degree[b]>=cfg.maxDegree)continue
    if(sizes[ra]+sizes[rb]>cfg.maxMembers)continue
    const pair=`${a}:${b}`
    if(attempted.has(pair))continue
    attempted.add(pair)
    const rockDistance=Math.max(cfg.minRock,d)
    const decay=Math.pow(cfg.mergeDecay,sizes[ra]+sizes[rb]-2)
    const areaDecay=Math.pow(1+(areaTotals[ra]+areaTotals[rb])/cfg.areaScale,-.5)
    const distanceChance=deepCaveMergeDistanceChance(cfg,rockDistance)
    const p=Math.min(1,affinity*distanceChance*decay*areaDecay)
    if(!chance(p))continue
    // Different near-equal coastline pairs are allowed if the closest one
    // cannot be linked. No replacement rolls after a failed optional link.
    let cells=null
    for(const option of candidates.filter(v=>v.a===a&&v.b===b).slice(0,cfg.pairCandidates)){
      cells=findRockConnector(option)
      if(cells)break
    }
    if(!cells)continue
    for(const point of cells)tiles[point.y][point.x]='cavefloor2'
    // Most water-lined connectors retain a dry causeway. On 15% of water
    // passages, flood 1-3 *central* connector tiles instead: this optional
    // shortcut then requires Swimming (or the Merling racial ability).
    // Both source caves retain their independent stairs and dry landing tiles.
    const waterCells=[]
    if(cells.length>=cfg.waterPassageMinLength && chance(cfg.waterPassageChance)){
      const middle=cells[Math.floor(cells.length/2)]
      const span=Math.min(cfg.waterPassageSpan,cells.length)
      const ordered=cells.slice().sort((u,v)=>
        (Math.abs(u.x-middle.x)+Math.abs(u.y-middle.y))-
        (Math.abs(v.x-middle.x)+Math.abs(v.y-middle.y)))
      const pathSet=new Set(cells.map(p=>k(p.x,p.y)))
      const candidates=new Map()
      for(const p of ordered.slice(0,span))for(const [dx,dy] of dirs){
        const x=p.x+dx,y=p.y+dy,key=k(x,y)
        if(x<2||y<2||x>=MAP_W-2||y>=MAP_H-2||pathSet.has(key)||nearStairs(x,y))continue
        if(tiles[y][x]==='cavewall')candidates.set(key,{x,y})
      }
      for(const p of [...candidates.values()].slice(0,cfg.waterPassageMaxTiles)){
        tiles[p.y][p.x]='water';waterCells.push(p)
      }
      if(chance(cfg.waterPassageFloodChance)){
        // At least one dry connector tile survives at both ends. A swimmer
        // starting at level 5 can cross at most three contiguous wet steps
        // without drowning. Do not change either source map or its stairs.
        const maxFlood=Math.min(3,cells.length-2)
        const floodLength=randInt(Math.min(2,maxFlood),maxFlood)
        const first=Math.floor((cells.length-floodLength)/2)
        for(const p of cells.slice(first,first+floodLength)){
          tiles[p.y][p.x]='water';waterCells.push(p)
        }
      }
    }
    links.push({a,b,cells,waterCells})
    degree[a]++;degree[b]++
    parent[rb]=ra;sizes[ra]+=sizes[rb];areaTotals[ra]+=areaTotals[rb]+cells.length
  }
  const groups=new Map()
  for(let i=0;i<n;i++){
    const r=root(i)
    if(!groups.has(r))groups.set(r,[])
    groups.get(r).push(i)
  }
  const complexes=[...groups.values()].map(members=>({
    id:members[0],members,
    entrances:members.flatMap(i=>level.caves[i].entrances || []),
    dryTiles:members.reduce((sum,i)=>sum+areas[i],0)+links.filter(l=>members.includes(l.a)).reduce((s,l)=>
      s+l.cells.filter(p=>tiles[p.y][p.x]==='cavefloor2').length,0)
  })).sort((a,b)=>a.id-b.id)
  for(const complex of complexes)for(const index of complex.members)level.caves[index].complexId=complex.id
  level.links=links
  level.complexes=complexes
  level.territories=deepCaveTerritories(level)
  return level
}

// Territory seeds use geodesic distance over the final shared topology,
// including carved links. They are spatial generation metadata; there are no
// permanent faction borders and no changes to monster AI or wandering.
function deepCaveTerritories(level) {
  const cfg=WORLD_GEN_CONFIG.caves.deep.territories
  const dry=t=>t==='cavefloor2'||t==='caveup'
  const dirs=[[0,-1],[-1,0],[1,0],[0,1]]
  const encode=(x,y)=>y*MAP_W+x
  const out=[]
  for(const complex of level.complexes){
    const owned=new Set()
    for(const index of complex.members){
      const cm=level.caveMaps[index]
      for(let y=1;y<MAP_H-1;y++)for(let x=1;x<MAP_W-1;x++)if(dry(cm[y][x]))owned.add(encode(x,y))
    }
    for(const link of level.links)if(complex.members.includes(link.a))for(const p of link.cells)owned.add(encode(p.x,p.y))
    const first=complex.entrances[0]
    if(!first||!owned.has(encode(first.x,first.y)))continue
    const cells=[]
    const reachable=new Set([encode(first.x,first.y)])
    const queue=[{x:first.x,y:first.y}]
    for(let at=0;at<queue.length;at++){
      const p=queue[at];cells.push(p)
      for(const [dx,dy] of dirs){const x=p.x+dx,y=p.y+dy,id=encode(x,y)
        if(!reachable.has(id)&&owned.has(id)){reachable.add(id);queue.push({x,y})}
      }
    }
    // Root both sampling and tie-breaking in topology rather than rectangles.
    const maxCount=Math.min(cfg.maxCount,Math.max(1,Math.floor(cells.length/cfg.minTilesPerTerritory)))
    const count=randInt(1,maxCount)
    const anchors=[{x:first.x,y:first.y}]
    const dist=new Map(), owner=new Map()
    const grow=()=>{
      dist.clear();owner.clear()
      const q=[]
      anchors.forEach((p,i)=>{const id=encode(p.x,p.y);dist.set(id,0);owner.set(id,i);q.push(p)})
      for(let at=0;at<q.length;at++){
        const p=q[at],key=encode(p.x,p.y),d=dist.get(key)
        for(const [dx,dy] of dirs){const x=p.x+dx,y=p.y+dy,id=encode(x,y)
          if(!reachable.has(id)||dist.has(id))continue
          dist.set(id,d+1);owner.set(id,owner.get(key));q.push({x,y})
        }
      }
    }
    for(let i=1;i<count;i++){
      grow()
      let far=null,best=-1
      for(const p of cells){const d=dist.get(encode(p.x,p.y))
        if(d>best){best=d;far=p}
      }
      if(!far||best<cfg.minAnchorSeparation)break
      anchors.push({...far})
    }
    grow()
    const records=anchors.map((anchor,i)=>({id:`${complex.id}:${i}`,complexId:complex.id,anchor,area:0}))
    for(const p of cells)records[owner.get(encode(p.x,p.y))].area++
    out.push(...records)
  }
  return out
}

function generateDeepLevel(parentCaves, parentCaveMaps, parentMap, parentFloorTile, floorTile, downTile, upTile) {
  const cfg = WORLD_GEN_CONFIG.caves.deep
  const levelCaves = [], levelCaveMaps = [], reserved = []
  const eligible = parentCaves.map((c, i) => i).filter(i => !parentCaves[i]?.crypt)
  for (let n = eligible.length - 1; n > 0; n--) {
    const j = randInt(0, n)
    ;[eligible[n], eligible[j]] = [eligible[j], eligible[n]]
  }
  const used = new Set()
  const addBranch = (i, style) => {
    const cm = parentCaveMaps[i]
    const entrances = parentCaves[i].entrances || []
    const open = []
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      if (cm[y][x] === parentFloorTile && parentMap[y]?.[x] === parentFloorTile &&
        !entrances.some(e => e.x === x && e.y === y)) open.push({x, y})
    }
    const silhouetteOrdinal=levelCaves.filter(c=>c.style==='silhouette').length
    // Each silhouette cave uses another preloaded, independently blended
    // prototype. Never choose a shape based on asynchronous image load order.
    const carve = style === 'silhouette'
      ? (spot,tile,claims)=>carveSilhouetteDungeon(spot,tile,claims,
        CAVE_SILHOUETTES[silhouetteOrdinal%CAVE_SILHOUETTES.length])
      : style === 'burrow' ? carveBurrowDungeon : carveDeepDungeon
    let spot = null, layout = null
    for (let tries = 0; tries < cfg.placementTriesPerBranch && open.length; tries++) {
      const candidate = open.splice(randInt(0, open.length - 1), 1)[0]
      const result = carve(candidate, floorTile, reserved)
      if (result) { spot = candidate; layout = result; break }
    }
    if (!layout) return false
    cm[spot.y][spot.x] = downTile
    parentMap[spot.y][spot.x] = downTile
    layout.cm[spot.y][spot.x] = upTile
    reserved.push(layout.bounds)
    levelCaveMaps.push(layout.cm)
    levelCaves.push({x: spot.x, y: spot.y, entrances: [{x: spot.x, y: spot.y}],
      rooms: layout.rooms, hasWater: layout.hasWater, style,
      // Silhouette shapes stay untouched; their actual route share is measured later.
      topology: layout.topology || {alternativeRouteTarget:null,attemptedLoops:0,acceptedLoops:0},
      ...(layout.silhouetteId ? {silhouetteId: layout.silhouetteId, silhouetteIds: layout.silhouetteIds} : {}),
      brownFloor: style === 'burrow' && !levelCaves.some(c => c.brownFloor)})
    used.add(i)
    return true
  }
  for (const style of ['silhouette', 'grotto', 'burrow']) {
    for (const i of eligible) {
      if (addBranch(i, style)) break
    }
  }
  if (levelCaves.length >= cfg.minimumCaves) {
    // A second silhouette is a genuine possibility rather than the old
    // hard-coded ceiling of one; the mandatory grotto/burrow never disappear.
    if(chance(cfg.extraSilhouetteChance))for(const i of eligible){
      if(!used.has(i) && addBranch(i,'silhouette'))break
    }
    for (const i of eligible) {
      if (used.has(i) || !chance(cfg.optionalBranchChance)) continue
      const canSilhouette=levelCaves.filter(c=>c.style==='silhouette').length<cfg.maxSilhouetteCaves
      const style=canSilhouette && chance(cfg.optionalSilhouetteChance)
        ? 'silhouette' : chance(cfg.optionalGrottoChance) ? 'grotto' : 'burrow'
      // A failed large silhouette attempt may still fit as a smaller layout.
      if(!addBranch(i,style) && style==='silhouette')addBranch(i,chance(.5)?'burrow':'grotto')
    }
  }
  const levelMap = blankCaveMap()
  for (const cm of levelCaveMaps)
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++)
      if (cm[y][x] !== 'cavewall') levelMap[y][x] = cm[y][x]
  for (const cave of levelCaves)
    for (const entrance of cave.entrances)
      levelMap[entrance.y][entrance.x] = upTile
  return deepCaveComplexes({map: levelMap, caveMaps: levelCaveMaps, caves: levelCaves,
    discovered: Array.from({length: MAP_H}, () => new Array(MAP_W).fill(false))})
}

let bigBellPos = null

function placeBigBell() {
  const cfg = WORLD_GEN_CONFIG.landmarks
  bigBellPos = null
  // Work with the Temple's connected walking area, not arbitrary pockets of
  // walkable snow/grass stranded on the other side of the mountains.
  const connected = surfaceReachableFromTemple()
  // Prefer a mountain edge with enough accessible spaces for both guards.
  // If none exists, one accessible neighbor is sufficient for the bell.
  function search(minR, maxR, minAccessibleNeighbors) {
    for (let r = minR; r <= maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
          const x = spawnPoint.x + dx, y = spawnPoint.y + dy
          if (x < cfg.placementEdgeMargin || y < cfg.placementEdgeMargin || x >= MAP_W - cfg.placementEdgeMargin || y >= MAP_H - cfg.placementEdgeMargin) continue
          if (map[y][x] !== 'mountain' && map[y][x] !== 'snowmountain') continue
          // Keep well clear of the black pillar - the two landmarks
          // shouldn't spawn side by side.
          if (blackPillarPos && Math.max(Math.abs(x - blackPillarPos.x), Math.abs(y - blackPillarPos.y)) < BELL_PILLAR_MIN_DIST) continue
          let accessibleNeighbors = 0
          for (const [nx, ny] of DIRS8) {
            if (connected.has(keyXY(x + nx, y + ny))) accessibleNeighbors++
          }
          if (accessibleNeighbors < minAccessibleNeighbors) continue
          return {x, y}
        }
      }
    }
    return null
  }

  // At least 20 tiles from the temple; widen the search before settling for
  // a narrower approach. Never fall back to an inaccessible mountain pocket.
  const searches = cfg.bigBellSearches
  const widest = searches[searches.length - 1]
  let spot = null
  for (const [minR, maxR] of searches) {
    spot = search(minR, maxR ?? Math.max(MAP_W, MAP_H), Math.max(1, cfg.bellGuardianCount))
    if (spot) break
  }
  if (!spot) spot = search(widest[0], widest[1] ?? Math.max(MAP_W, MAP_H), 1)
  if (!spot) return
  map[spot.y][spot.x] = 'bigbell'
  bigBellPos = spot
}

function spawnBellGuardians() {
  const cfg = WORLD_GEN_CONFIG.landmarks
  if (!bigBellPos) return
  const guardName = pick(['Ogre', 'Cyclops'])
  const tmpl = ENEMY_TEMPLATES.find(t => t.name === guardName)
  if (!tmpl) return
  const candidates = []
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue
      const x = bigBellPos.x + dx, y = bigBellPos.y + dy
      if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue
      if (!isWalkable(x, y)) continue
      if (occupied.has(keyXY(x, y))) continue
      candidates.push({x, y})
    }
  }
  for (let i = 0; i < cfg.bellGuardianCount && candidates.length; i++) {
    const idx = randInt(0, candidates.length - 1)
    const p = candidates.splice(idx, 1)[0]
    const variance = cfg.enemyStatVarianceMin + rng() * cfg.enemyStatVarianceSpan
    const e = {
      name: tmpl.name, tier: tmpl.tier,
      hp: Math.max(1, Math.round(tmpl.hp * variance)),
      atk: Math.max(1, Math.round(tmpl.atk * variance)),
      def: Math.max(0, Math.round(tmpl.def * variance)),
      spd: Math.max(1, Math.round(tmpl.spd * variance)),
      abilities: [...tmpl.abilities],
      humanoid: !!tmpl.humanoid,
      aggro: tmpl.aggro ?? AGGRO_RANGE,
      x: p.x, y: p.y, homeX: p.x, homeY: p.y, alive: true, prefix: null, equipment: null,
    }
    e.maxHp = e.hp
    e.baseName = tmpl.name
    prepareEnemyEquipment(e)
    addEnemy(e)
    occupied.add(keyXY(p.x, p.y))
  }
}

let blackPillarPos = null

function placeBlackPillar() {
  const cfg = WORLD_GEN_CONFIG.landmarks
  // Preferred: a mountain tile 15-45 tiles from the temple, right on the
  // mountain's edge (bordering walkable ground) so it's easy to reach.
  function search(minR, maxR, requireEdge) {
    for (let r = minR; r <= maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
          const x = spawnPoint.x + dx, y = spawnPoint.y + dy
          if (x < cfg.placementEdgeMargin || y < cfg.placementEdgeMargin || x >= MAP_W - cfg.placementEdgeMargin || y >= MAP_H - cfg.placementEdgeMargin) continue
          if (map[y][x] !== 'mountain' && map[y][x] !== 'snowmountain') continue
          if (requireEdge) {
            let onEdge = false
            for (let ny = -1; ny <= 1 && !onEdge; ny++) {
              for (let nx = -1; nx <= 1 && !onEdge; nx++) {
                if (nx === 0 && ny === 0) continue
                const t = map[y + ny] && map[y + ny][x + nx]
                if (t && TILE[t] && TILE[t].walk) onEdge = true
              }
            }
            if (!onEdge) continue
          }
          return {x, y}
        }
      }
    }
    return null
  }

  // Widen the search and drop the edge requirement if the terrain around
  // the temple doesn't happen to offer a nearby mountain edge.
  const searches = cfg.blackPillarSearches
  const spot = search(searches[0][0], searches[0][1], searches[0][2]) ||
    search(searches[1][0], searches[1][1], searches[1][2]) ||
    search(searches[2][0], searches[2][1] ?? Math.max(MAP_W, MAP_H), searches[2][2])
  if (spot) {
    map[spot.y][spot.x] = 'blackpillar'
    blackPillarPos = spot
  }
}

let villageCenter = null

function syncMausoleumHutToOddTombstone() {
  if (!villageHuts.length) return
  const oddName = Object.values(cemeteryTombstones).find(t => t.odd)?.name
  if (!oddName) return
  // The anomalous tombstone's dwarven name is the source of truth. Do not
  // silently rename an arbitrary hut or pick a central hut if the link is
  // missing; a generated world should already contain the matching name.
  const target = villageHuts.find(h => h.name === oddName)
  if (!target) return
  for (const hut of villageHuts) hut.mausoleum = false
  target.mausoleum = true
  mausoleumHutPos = {x: target.x, y: target.y}
}

function reconcileVillageHuts() {
  // Village huts live on the surface layer only. Use surfaceMap explicitly
  // rather than the currently active `map` - a save made while underground
  // (a cave, the crypt, or the mausoleum) would otherwise have `map` pointing
  // at that underground layer here, wiping out every hut (and with it the
  // mausoleum link) because none of their coordinates read as 'village' there.
  villageHuts = villageHuts.filter(h => surfaceMap[h.y]?.[h.x] === 'village')
  const known = new Set(villageHuts.map(h => keyXY(h.x, h.y)))
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (surfaceMap[y]?.[x] !== 'village' || known.has(keyXY(x, y))) continue
    // Older saves can contain village tiles that were not included in the
    // villageHuts metadata. Give those tiles stable fallback human names so
    // they remain inspectable after loading. Do not invent a mausoleum link.
    const nameIndex = Math.abs((x * 31 + y * 17) % HUMAN_NAMES.length)
    villageHuts.push({x, y, name: HUMAN_NAMES[nameIndex], mausoleum: false})
    known.add(keyXY(x, y))
  }

  // First recover an explicitly persisted mausoleum coordinate; otherwise
  // recover the canonical hut by matching the anomalous tombstone's name.
  let target = null
  if (mausoleumHutPos && surfaceMap[mausoleumHutPos.y]?.[mausoleumHutPos.x] === 'village') {
    target = villageHuts.find(h => h.x === mausoleumHutPos.x && h.y === mausoleumHutPos.y) || null
  }
  if (!target) {
    const oddName = Object.values(cemeteryTombstones).find(t => t.odd)?.name
    target = oddName ? villageHuts.find(h => h.name === oddName) || null : null
  }
  if (target) {
    for (const hut of villageHuts) hut.mausoleum = false
    target.mausoleum = true
    mausoleumHutPos = {x: target.x, y: target.y}
  }
}

function placeVillage() {
  const cfg = WORLD_GEN_CONFIG.village
  // Find a clearing just outside the temple grounds, then grow a small
  // blob of hut tiles outward from it so it reads as a loose little
  // settlement right next door. Forest counts as isBuildable ground too -
  // a village simply clears the trees it needs, so dense woods around
  // the temple no longer block it from appearing at all.
  function isBuildable(x, y) {
    const t = map[y][x]
    return t === 'grass' || t === 'hill' || t === 'forest'
  }

  function findCenter() {
    const primary = cfg.primarySearch
    for (let r = primary.minRadius; r <= primary.maxRadius; r += primary.radiusStep) {
      for (let tries = 0; tries < primary.triesPerRadius; tries++) {
        const ang = rng() * Math.PI * 2
        const x = Math.round(spawnPoint.x + Math.cos(ang) * r)
        const y = Math.round(spawnPoint.y + Math.sin(ang) * r)
        if (x < cfg.edgeMargin || y < cfg.edgeMargin || x >= MAP_W - cfg.edgeMargin || y >= MAP_H - cfg.edgeMargin) continue
        if (!isBuildable(x, y)) continue
        return {x, y}
      }
    }

    // Fallback: widen the search a lot further out so a village always
    // finds somewhere to stand, even in heavily forested/mountainous seeds.
    const fallback = cfg.fallbackSearch
    for (let r = fallback.minRadius; r <= fallback.maxRadius; r += fallback.radiusStep) {
      for (let tries = 0; tries < fallback.triesPerRadius; tries++) {
        const ang = rng() * Math.PI * 2
        const x = Math.round(spawnPoint.x + Math.cos(ang) * r)
        const y = Math.round(spawnPoint.y + Math.sin(ang) * r)
        if (x < cfg.edgeMargin || y < cfg.edgeMargin || x >= MAP_W - cfg.edgeMargin || y >= MAP_H - cfg.edgeMargin) continue
        if (!isBuildable(x, y)) continue
        return {x, y}
      }
    }
    return null
  }

  const center = findCenter()
  if (!center) return
  villageCenter = center
  const huts = [{x: center.x, y: center.y}]
  const targetHuts = cfg.minHuts + Math.floor(rng() * (cfg.maxHuts - cfg.minHuts + 1))
  let guard = 0
  while (huts.length < targetHuts && guard < cfg.growthAttempts) {
    guard++
    const base = huts[randInt(0, huts.length - 1)]
    const dx = randInt(-cfg.growthStepRange, cfg.growthStepRange), dy = randInt(-cfg.growthStepRange, cfg.growthStepRange)
    if (dx === 0 && dy === 0) continue
    const x = base.x + dx, y = base.y + dy
    if (x < cfg.placementEdgeMargin || y < cfg.placementEdgeMargin || x >= MAP_W - cfg.placementEdgeMargin || y >= MAP_H - cfg.placementEdgeMargin) continue
    if (!isBuildable(x, y)) continue
    if (huts.some(h => h.x === x && h.y === y)) continue
    huts.push({x, y})
  }
  // Generate the settlement geometry first. Hut names are assigned only
  // after the cemetery has generated its anomalous dwarven name, so one hut
  // can receive that exact name and become the mausoleum hut.
  villageHuts = huts.map(h => ({x: h.x, y: h.y, name: null, mausoleum: false}))
  for (const h of huts) map[h.y][h.x] = 'village'
  // Keep the woods from crowding right up against the settlement - clear
  // a buffer ring around the huts so no forest tile sits directly next
  // to (or inside) the village.
  const clearRadius = cfg.forestClearRadius
  for (const h of huts) {
    for (let dy = -clearRadius; dy <= clearRadius; dy++) {
      for (let dx = -clearRadius; dx <= clearRadius; dx++) {
        const x = h.x + dx, y = h.y + dy
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue
        if (map[y][x] === 'forest') map[y][x] = 'grass'
      }
    }
  }
}

function placeAncientForest() {
  const cfg = WORLD_GEN_CONFIG.ancientForest
  const size = ANCIENT_FOREST_SIZE
  let best = null
  let bestScore = -1

  function consider(x, y) {
    if (villageCenter && Math.max(Math.abs(x - villageCenter.x), Math.abs(y - villageCenter.y)) < ANCIENT_FOREST_MIN_VILLAGE_DIST) return
    let forestCount = 0
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        if (map[y + dy][x + dx] === 'forest') forestCount++
      }
    }
    if (forestCount > bestScore) {
      bestScore = forestCount
      best = {x, y}
    }
  }

  for (let y = 2; y < MAP_H - size - 2; y++) {
    for (let x = 2; x < MAP_W - size - 2; x++) consider(x, y)
  }
  // Ancient forest is a special landmark, so don't make its existence depend
  // on finding an unusually dense 10x10 patch of ordinary forest. Recent terrain
  // balancing can legitimately produce thinner woods, which used to make this
  // function silently fail and left Old Hunter with no dialogue.
  // Require a modest forest presence, then let the ancient wood reclaim the
  // remaining suitable temperate ground in the footprint.
  const minForest = Math.max(cfg.minForestTiles, Math.floor(size * size * cfg.minForestFraction))
  if (!best || bestScore < minForest) return
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const x = best.x + dx, y = best.y + dy
      const tile = map[y][x]
      if (tile === 'forest' || tile === 'grass') map[y][x] = 'ancientForest'
    }
  }

  // Keep the guaranteed 10x10 core, then grow unevenly through adjacent
  // forest so the biome has a natural, branching outline.
  const frontier = []
  const queued = new Set()

  function queueForest(x, y) {
    if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) return
    const key = keyXY(x, y)
    if (queued.has(key) || map[y][x] !== 'forest') return
    queued.add(key)
    frontier.push({x, y})
  }

  for (let y = best.y; y < best.y + size; y++) {
    queueForest(best.x - 1, y)
    queueForest(best.x + size, y)
  }
  for (let x = best.x; x < best.x + size; x++) {
    queueForest(x, best.y - 1)
    queueForest(x, best.y + size)
  }
  let grown = 0
  while (frontier.length && grown < cfg.maxGrowthTiles) {
    const index = randInt(0, frontier.length - 1)
    const tile = frontier.splice(index, 1)[0]
    if (rng() > cfg.growthChance) continue
    map[tile.y][tile.x] = 'ancientForest'
    grown++
    for (const [dx, dy] of DIRS8) {
      if (chance(cfg.neighborQueueChance)) queueForest(tile.x + dx, tile.y + dy)
    }
  }

  // Remove any ordinary-forest pockets trapped inside the new outline.
  let minX = MAP_W, minY = MAP_H, maxX = -1, maxY = -1
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (map[y][x] !== 'ancientForest') continue
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
  }
  const checked = new Set()
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (map[y][x] !== 'forest' || checked.has(keyXY(x, y))) continue
      const component = [], queue = [{x, y}]
      const componentKeys = new Set([keyXY(x, y)])
      let touchesBounds = false
      while (queue.length) {
        const tile = queue.shift()
        component.push(tile)
        if (tile.x === minX || tile.x === maxX || tile.y === minY || tile.y === maxY) touchesBounds = true
        for (const [dx, dy] of DIRS8) {
          const nx = tile.x + dx, ny = tile.y + dy
          const key = keyXY(nx, ny)
          if (nx < minX || nx > maxX || ny < minY || ny > maxY || componentKeys.has(key)) continue
          if (map[ny][nx] !== 'forest') continue
          componentKeys.add(key)
          queue.push({x: nx, y: ny})
        }
      }
      for (const key of componentKeys) checked.add(key)
      if (!touchesBounds) {
        for (const tile of component) map[tile.y][tile.x] = 'ancientForest'
      }
    }
  }
}

/* ============================== ENEMIES / ITEMS ON MAP ============================== */
let enemies = []
let caveDecorations = [] // Cosmetic ordinary-cave overlays, saved separately from loot.
let groundItems = [] // level 0 is surface, level -1 is the shared cave layer
let occupied = new Set() // "x,y" for enemies

function keyXY(x, y) {
  return x + ',' + y
}

function allowsNaturalSpawns(tmpl) {
  return !!tmpl && tmpl.adaptiveOnly !== true && (tmpl.rarity ?? 1) > 0
}

// Only explicitly flagged ultra-rare species are limited to one world-wide
// encounter. Rarity weights are independent: Myrka and Vampire can repeat.
// The saved enemy roster and world kill history enforce the limit, including
// after the first individual dies or a new permadeath character begins.
function naturalSpawnEligible(tmpl) {
  if (!allowsNaturalSpawns(tmpl)) return false
  if (tmpl.ultraRare !== true) return true
  return !worldKilledSpecies.has(tmpl.name) &&
    !enemies.some(e => (e.baseName || e.name) === tmpl.name)
}

// Depth-only templates are not surface wanderers. In particular, the surface
// biome fallback must never place a mine-exclusive species on grass or snow.
function surfaceSpawnEligible(tmpl) {
  return allowsNaturalSpawns(tmpl) && tmpl.name !== 'Ghost' &&
    enemyBiomes(tmpl).some(biome => !/^z-\d+$/.test(biome))
}

function witchSpawnSpot() {
  const hutY = map.findIndex(row => row.includes('witchhut'))
  if (hutY < 0) return null
  const hutX = map[hutY].indexOf('witchhut')
  for (const [dx, dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
    const x = hutX + dx, y = hutY + dy
    if (map[y]?.[x] !== 'swamp' ||
        !TILE[map[y][x]]?.walk || grasslandTrees.has(keyXY(x, y))) continue
    return {x, y, hutX, hutY}
  }
  return null
}

function reserveWitchSpawn() {
  const spot = witchSpawnSpot()
  if (!spot || occupied.has(keyXY(spot.x, spot.y)))
    throw new Error('No safe swamp neighbour to reserve for the Witch.')
  occupied.add(keyXY(spot.x, spot.y))
  return spot
}

function witchCauldronSpot(spot = witchSpawnSpot()) {
  if (!spot) return null
  for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
    const x = spot.x + dx, y = spot.y + dy, key = keyXY(x, y)
    if (occupied.has(key) || grasslandTrees.has(key) || map[y]?.[x] !== 'swamp') continue
    return {x, y}
  }
  return null
}

function reserveWitchCauldron() {
  const spot = witchSpawnSpot()
  if (!spot || !occupied.has(keyXY(spot.x, spot.y)))
    throw new Error('The Witch spawn must be reserved before reserving her cauldron.')
  for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
    const x = spot.x + dx, y = spot.y + dy, key = keyXY(x, y)
    if (occupied.has(key) || grasslandTrees.has(key) || map[y]?.[x] !== 'swamp') continue
    const previous = map[y][x]
    map[y][x] = 'witchcauldron'
    // The cauldron must not block the only way to the Witch. If it would,
    // try the next adjacent swamp tile instead of failing later at spawnNpcs.
    if (!surfaceReachableFromTemple().has(keyXY(spot.x, spot.y))) {
      map[y][x] = previous
      continue
    }
    tileUnderlays[key] = 'swamp'
    if (surfaceMap && surfaceMap !== map) surfaceMap[y][x] = 'witchcauldron'
    occupied.add(key)
    return {x, y}
  }
  throw new Error('No unoccupied swamp ground next to the Witch for her cauldron.')
}

// Shared same-species bodyguard spawning for surface and dungeon encounters:
// ordinary unbranded nearby members, no recursion, optional chance roll.
function spawnBodyguardGroup(leader, tmpl, {chanceValue, countRange, nearbySpots, spawnMember}) {
  if (!(chanceValue > 0) || !Array.isArray(countRange)) return 0
  if (chanceValue < 1 && !chance(chanceValue)) return 0
  const lo = Math.max(1, Math.floor(countRange[0] ?? 1))
  const hi = Math.max(lo, Math.floor(countRange[1] ?? lo))
  const count = randInt(lo, hi)
  let spawned = 0
  for (let n = 0; n < count; n++) {
    const options = nearbySpots()
    if (!options.length) break
    const spot = pick(options)
    if (!spawnMember(spot)) break
    spawned++
  }
  return spawned
}

function spawnEnemies() {
  const cfg = WORLD_GEN_CONFIG.surfaceEnemies
  const weights = cfg.tierWeights // tier 1..5
  const witchSpot = witchSpawnSpot()
  if (!witchSpot || !occupied.has(keyXY(witchSpot.x, witchSpot.y)))
    throw new Error('The Witch spawn must be reserved before spawning enemies.')

  // Index every legal spawn tile by terrain once. Rejection-sampling the whole map
  // would almost never land a Mummy on sand or a Lich on snow, so restricted
  // creatures would silently fail to spawn.
  const tilesByBiome = {}
  const allSpawnTiles = []
  for (let y = cfg.spawnEdgeMargin; y < MAP_H - cfg.spawnEdgeMargin; y++) {
    for (let x = cfg.spawnEdgeMargin; x < MAP_W - cfg.spawnEdgeMargin; x++) {
      const tile = map[y][x]
      if (tile === 'temple' || tile === 'belltower' || tile === 'ancientForest' || tile === 'caveentrance' || !isWalkable(x, y)) continue
      if (Math.max(Math.abs(x - witchSpot.hutX), Math.abs(y - witchSpot.hutY)) <= WORLD_GEN_CONFIG.swamp.enemyClearance) continue
      if (Math.abs(x - spawnPoint.x) + Math.abs(y - spawnPoint.y) < cfg.minTempleManhattanDistance) continue
      // Keep the bell's vicinity free of random spawns - the guard pair
      // should be the only threat there.
      if (bigBellPos && Math.max(Math.abs(x - bigBellPos.x), Math.abs(y - bigBellPos.y)) < BELL_GUARD_EXCLUSION_RADIUS) continue
      if (!tilesByBiome[tile]) tilesByBiome[tile] = []
      tilesByBiome[tile].push(x, y)
      allSpawnTiles.push(x, y)
    }
  }
  const total = Math.round(allSpawnTiles.length / 2 / SURFACE_TILES_PER_ENEMY * cfg.populationDensityMultiplier)
  const poolCache = {}

  function poolFor(tmpl) {
    if (poolCache[tmpl.name]) return poolCache[tmpl.name]
    let pool = []
    for (const biome of enemyBiomes(tmpl)) {
      if (tilesByBiome[biome]) pool = pool.concat(tilesByBiome[biome])
    }
    // If this world happens to contain none of the creature's biomes, fall back to
    // anywhere walkable rather than dropping it from the world entirely.
    if (!pool.length) pool = allSpawnTiles
    if (tmpl.tier >= cfg.highTierMinTier) {
      const distantPool = []
      for (let i = 0; i < pool.length; i += 2) {
        const x = pool[i], y = pool[i + 1]
        if (Math.max(Math.abs(x - spawnPoint.x), Math.abs(y - spawnPoint.y)) >= cfg.highTierMinTempleDistance) {
          distantPool.push(x, y)
        }
      }
      pool = distantPool
    }
    poolCache[tmpl.name] = pool
    return pool
  }

  function spawnOneFromTemplate(tmpl, preferredPool = null, forcedSpot = null, championEscort = false) {
    if (!surfaceSpawnEligible(tmpl) || !naturalSpawnEligible(tmpl)) return false
    const pool = preferredPool || poolFor(tmpl)
    if (!pool.length) return false
    let x = forcedSpot?.x ?? 0, y = forcedSpot?.y ?? 0, tries = 0, placed = !!forcedSpot
    while (!forcedSpot && tries < cfg.placementTries) {
      tries++
      const p = randInt(0, (pool.length >> 1) - 1) * 2
      x = pool[p]
      y = pool[p + 1]
      if (occupied.has(keyXY(x, y))) continue
      placed = true
      break
    }
    if (!placed || occupied.has(keyXY(x, y))) return null
    const variance = cfg.statVarianceMin + rng() * cfg.statVarianceSpan
    const e = {
      name: tmpl.name, tier: tmpl.tier, level: 0, ordinarySurface: true,
      hp: Math.max(1, Math.round(tmpl.hp * variance)),
      atk: Math.max(1, Math.round(tmpl.atk * variance)),
      def: Math.max(0, Math.round(tmpl.def * variance)),
      spd: Math.max(1, Math.round(tmpl.spd * variance)),
      abilities: [...tmpl.abilities],
      humanoid: !!tmpl.humanoid,
      aggro: tmpl.aggro ?? AGGRO_RANGE,
      x, y, homeX: x, homeY: y, homeTileType: map[y][x], alive: true, prefix: null, equipment: null,
    }
    e.maxHp = e.hp
    e.baseName = tmpl.name // keep clean name for image lookup, separate from display name
    let prefix = null
    if (!championEscort && chance(cfg.prefixChance)) {
      const names = enemyPrefixNames(e, true)
      const pfx = pick(names)
      // A tier-1–3 surface Champion must have room for its promised escort.
      // A cramped spawn stays ordinary rather than creating a lone Champion.
      if (pfx !== 'Champion' || tmpl.tier > 3 || nearbyGroupSpots(tmpl, {x, y}).length >= 2) {
        prefix = pfx
      }
    }
    prepareEnemyEquipment(e, prefix)
    if (prefix) {
      e.prefix = prefix
      e.prefixBase = prefixBaseStats(e)
      applyEnemyPrefix(e, prefix)
      e.name = prefix + ' ' + e.name
    }
    addEnemy(e)
    // Template wandering stays authoritative unless this world explicitly
    // promotes a mobile surface monster. Stationary monsters remain stationary.
    if (e.wander === 'home' || e.wander === 'homeReanchored' || e.wander === 'roam') {
      if (cfg.farPromotionChance > 0 && chance(cfg.farPromotionChance)) e.wander = 'far'
      else if ((e.wander === 'home' || e.wander === 'homeReanchored') && cfg.roamPromotionChance > 0 && chance(cfg.roamPromotionChance)) e.wander = 'roam'
    }
    occupied.add(keyXY(x, y))
    // A natural low-tier Champion is accompanied by ordinary members of its
    // own species. These occupy separate real tiles, never inherit a prefix,
    // and cannot recursively form another escort group.
    if (!championEscort && e.prefix === 'Champion' && tmpl.tier >= 1 && tmpl.tier <= 3) {
      spawnBodyguardGroup(e, tmpl, {
        chanceValue: 1,
        countRange: [2, 3],
        nearbySpots: () => nearbyGroupSpots(tmpl, e),
        spawnMember: spot => spawnOneFromTemplate(tmpl, null, spot, true)
      })
    }
    return e
  }

  const groupPools = new Map()
  function nearbyGroupSpots(tmpl, anchor) {
    let allowed = groupPools.get(tmpl.name)
    if (!allowed) {
      const pool = poolFor(tmpl)
      allowed = new Set()
      for (let i = 0; i < pool.length; i += 2) allowed.add(keyXY(pool[i], pool[i + 1]))
      groupPools.set(tmpl.name, allowed)
    }
    const spots = []
    for (let dy = -cfg.groupRadius; dy <= cfg.groupRadius; dy++)
      for (let dx = -cfg.groupRadius; dx <= cfg.groupRadius; dx++) {
        if (!dx && !dy) continue
        const x = anchor.x + dx, y = anchor.y + dy, key = keyXY(x, y)
        if (allowed.has(key) && !occupied.has(key)) spots.push({x, y})
      }
    return spots
  }


  // Packs are additional monsters: never reduce the usual world population.
  for (let i = 0; i < total; i++) {
    let r = rng(), tier = 1, acc = 0
    for (let t = 0; t < weights.length; t++) {
      acc += weights[t]
      if (r <= acc) {
        tier = t + 1
        break
      }
    }
    const templates = ENEMY_TEMPLATES.filter(e => e.tier === tier && surfaceSpawnEligible(e) && naturalSpawnEligible(e))
    if (!templates.length) continue
    const tmpl = pickWeighted(templates, t => (t.surfaceRarity ?? t.rarity ?? 1) * (t.humanoid ? 1 : cfg.nonHumanoidRarityMultiplier))
    const first = spawnOneFromTemplate(tmpl)
    if (!first) continue
    const packChance = cfg.groupChanceByTier[String(tier)] || 0
    if (!packChance || !chance(packChance)) continue
    const packSize = randInt(...cfg.groupSizeRange)
    for (let member = 1; member < packSize; member++) {
      const available = nearbyGroupSpots(tmpl, first)
      if (!available.length) break
      const spot = pick(available)
      if (!spawnOneFromTemplate(tmpl, null, spot)) break
    }
  }

  // Migrant groups start on a world edge. Their far pathfinding targets the
  // opposite edge through the existing wander=far behavior.
  if (cfg.migrationGroups > 0) {
    const edgeWidth = cfg.migrationEdgeWidth
    const edgeSpots = []
    for (let i = 0; i < allSpawnTiles.length; i += 2) {
      const x = allSpawnTiles[i], y = allSpawnTiles[i + 1]
      if (Math.min(x, y, MAP_W - 1 - x, MAP_H - 1 - y) <= edgeWidth) edgeSpots.push({x, y})
    }
    const migrants = ENEMY_TEMPLATES.filter(t => t.tier <= cfg.migrationMaxTier && t.wander !== false && surfaceSpawnEligible(t))
    for (let group = 0; group < cfg.migrationGroups && edgeSpots.length && migrants.length; group++) {
      const anchor = pick(edgeSpots)
      const matching = migrants.filter(t => enemyBiomes(t).includes(map[anchor.y][anchor.x]))
      const tmpl = pick(matching.length ? matching : migrants)
      const local = []
      for (const site of edgeSpots) if (Math.max(Math.abs(site.x - anchor.x), Math.abs(site.y - anchor.y)) <= cfg.migrationLocalRadius &&
        enemyBiomes(tmpl).includes(map[site.y][site.x])) local.push(site.x, site.y)
      if (!local.length) for (const site of edgeSpots)
        if (Math.max(Math.abs(site.x - anchor.x), Math.abs(site.y - anchor.y)) <= cfg.migrationLocalRadius) local.push(site.x, site.y)
      if (!local.length) continue
      for (let i = 0; i < cfg.migrationGroupSize; i++) {
        if (!spawnOneFromTemplate(tmpl, local)) break
        const e = enemies[enemies.length - 1]
        e.wander = 'far'
      }
      for (let i = edgeSpots.length - 1; i >= 0; i--)
        if (Math.max(Math.abs(edgeSpots[i].x - anchor.x), Math.abs(edgeSpots[i].y - anchor.y)) < cfg.migrationGroupSpacing) edgeSpots.splice(i, 1)
    }
  }

  // The Lich is the sole source of the rare tombstones, so make sure the world
  // never rolls too few of them - top up to a guaranteed minimum if short.
  const lichTmpl = ENEMY_TEMPLATES.find(t => t.name === 'Lich')
  if (lichTmpl) {
    let lichCount = enemies.filter(e => e.baseName === 'Lich').length
    let guard = 0
    while (lichCount < MIN_LICHES && guard < cfg.lichTopUpAttempts) {
      guard++
      if (spawnOneFromTemplate(lichTmpl)) lichCount++
    }
  }
}

// Shallow caves draw without replacement from eight encounters. The ID and clue
// live on the cave descriptor, which is already saved with the generated world.
// Named story maps (crypt, mausoleum, fort) keep their own populations and loot.
const CAVE_SCENARIOS = [
  {id: 'abandoned_camp', clue: 'Cold smoke and old footprints lead into the dark.',
    intro: 'An abandoned camp lies just beyond the entrance. Something has moved into it.',
    surface: {mobs: [['Giant Bat', 1], ['Giant Rat', 1]], tier: 1, camp: true, supply: 'potion'}},
  {id: 'bat_roost', clue: 'A flurry of wings and the smell of guano drift from below.',
    intro: 'Bats cling to every crack in the ceiling.',
    surface: {mobs: [['Giant Bat', 5]], tier: 1, placement: 'far'}},
  {id: 'rat_warren', clue: 'A chorus of squeaks echoes from the passage.',
    intro: 'The stone is scored with narrow runs. Rats are everywhere.',
    surface: {mobs: [['Giant Rat', 5]], tier: 1, remains: true}},
  {id: 'goblin_cache', clue: 'Small bootprints and a glimmer of stolen metal mark the entrance.',
    intro: 'Goblins have made a guarded cache among the rocks.',
    surface: {mobs: [['Goblin', 3]], tier: 2, placement: 'guard'}},
  {id: 'bone_hollow', clue: 'Dry bones are scattered across the threshold.',
    intro: 'The dead have gathered around a hollow in the stone.',
    surface: {mobs: [['Skeleton', 2]], tier: 2, remains: true, placement: 'guard'}},
  {id: 'chitin_nest', clue: 'A brittle clicking rises from within.',
    intro: 'An insect nest fills the cracks. Its keepers are close.',
    surface: {mobs: [['Giant Bug', 3]], tier: 2, placement: 'far'}},
  {id: 'beast_den', clue: 'Fresh tracks and a strong animal scent lead inside.',
    intro: 'A pack has claimed this cave as its den.',
    surface: {mobs: [['Wolf', 3]], tier: 1, placement: 'far'}},
  {id: 'smugglers_refuge', clue: 'A ragged trail and a discarded torch suggest recent visitors.',
    intro: 'Someone used this passage to hide supplies. Goblins found it first.',
    surface: {mobs: [['Goblin', 2], ['Giant Rat', 1]], tier: 2, camp: true, supply: 'scrollOfInvisibility'}}
]

function scenarioAt(z, x, y) {
  const descriptors = z === -1 ? caves : z === -2 ? deepLevels[0]?.caves : null
  const cave = descriptors?.find(c => !c.crypt && c.scenario && c.entrances?.some(e => e.x === x && e.y === y))
  return CAVE_SCENARIOS.find(s => s.id === cave?.scenario)
}

function caveScenarioClue(z, x, y) {
  return scenarioAt(z, x, y)?.clue || null
}

function caveScenarioIntro(z, x, y) {
  return scenarioAt(z, x, y)?.intro || null
}

// One distant underground Vampire, in a crypt or an ordinary cave with bats.
// This runs after cave population so eligibility reflects actual spawned bats.
function undergroundVampireAreas() {
  const areas = []
  const crypt = caves[cryptCaveIndex]
  if (crypt && caveMaps[cryptCaveIndex]) areas.push({
    cm: caveMaps[cryptCaveIndex], shared: undergroundMap, level: -1,
    levelKind: 'chain', caveIndex: cryptCaveIndex, entries: crypt.entrances,
    floor: 'cryptfloor'
  })
  if (cryptLevel2) areas.push({
    cm: cryptLevel2.map, shared: cryptLevel2.map, level: -2, levelKind: 'crypt2',
    entries: [{x: cryptLevel2.x, y: cryptLevel2.y}], floor: 'crypt2floor'
  })
  const layers = [{caves, caveMaps, map: undergroundMap, level: -1},
    ...deepLevels.map((layer, i) => ({...layer, level: -2 - i}))]
  for (const layer of layers) for (let i = 0; i < layer.caveMaps.length; i++) {
    const descriptor = layer.caves[i], cm = layer.caveMaps[i]
    if (!descriptor || descriptor.crypt || !(descriptor.scenario || descriptor.populated)) continue
    const area = {cm, shared: layer.map, level: layer.level, levelKind: 'chain',
      caveIndex: i, entries: descriptor.entrances, floor: layer.level === -1 ? 'cavefloor' : 'cavefloor2'}
    if (enemies.some(e => e.alive && (e.baseName || e.name) === 'Giant Bat' && vampireEnemyInArea(e, area))) areas.push(area)
  }
  return areas
}

function vampireEnemyInArea(enemy, area) {
  return enemy.level === area.level && (enemy.levelKind || 'chain') === area.levelKind &&
    (area.caveIndex === undefined || enemy.caveIndex === area.caveIndex) &&
    TILE[area.cm[enemy.y]?.[enemy.x]]?.walk
}

function undergroundVampireSites(area) {
  const entries = [...(area.entries || [])]
  // Every staircase/exit matters for safety, including the crypt's down stairs.
  const transitions = new Set(['caveentrance', 'cavedown', 'caveup', 'cryptstairsdown', 'cryptstairsup'])
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++)
    if (transitions.has(area.cm[y][x])) entries.push({x, y})
  const distances = new Map(), queue = []
  const canWalk = (x, y) => !!TILE[area.cm[y]?.[x]]?.walk && !!TILE[area.shared[y]?.[x]]?.walk
  for (const entry of entries) if (canWalk(entry.x, entry.y)) {
    const key = keyXY(entry.x, entry.y)
    if (!distances.has(key)) {distances.set(key, 0); queue.push(entry)}
  }
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head], nextDistance = distances.get(keyXY(p.x, p.y)) + 1
    for (const [dx, dy] of DIRS8) {
      const x = p.x + dx, y = p.y + dy, key = keyXY(x, y)
      if (!canWalk(x, y) || distances.has(key)) continue
      distances.set(key, nextDistance); queue.push({x, y})
    }
  }
  const sites = []
  const blocked = new Set()
  for (const e of enemies) if (e.alive && vampireEnemyInArea(e, area)) blocked.add(keyXY(e.x, e.y))
  for (const g of groundItems) if (g.level === area.level && (g.levelKind || 'chain') === area.levelKind)
    blocked.add(keyXY(g.x, g.y))
  for (const p of queue) {
    const key = keyXY(p.x, p.y), distance = distances.get(key)
    if (area.cm[p.y][p.x] !== area.floor || area.shared[p.y][p.x] !== area.floor || blocked.has(key)) continue
    if (distance < 8 || entries.some(e => Math.max(Math.abs(p.x - e.x), Math.abs(p.y - e.y)) < 8)) continue
    const walls = DIRS8.filter(([dx, dy]) => area.cm[p.y + dy]?.[p.x + dx] === 'cavewall').length
    sites.push({...p, distance, walls})
  }
  if (!sites.length) return []
  const farthest = Math.max(...sites.map(p => p.distance))
  const far = sites.filter(p => p.distance >= farthest * 0.75)
  const mostWalls = Math.max(...far.map(p => p.walls))
  return far.filter(p => p.walls === mostWalls)
}

function ensureUndergroundVampire() {
  const areas = undergroundVampireAreas()
  if (enemies.some(e => e.alive && (e.baseName || e.name) === 'Vampire' &&
      areas.some(area => vampireEnemyInArea(e, area)))) return
  const eligible = areas.map(area => ({area, sites: undergroundVampireSites(area)})).filter(entry => entry.sites.length)
  if (!eligible.length) throw new Error('No safe distant underground site for the guaranteed Vampire.')
  const {area, sites} = pick(eligible), spot = pick(sites)
  const tmpl = ENEMY_TEMPLATE_BY_NAME.Vampire
  const enemy = {name: tmpl.name, baseName: tmpl.name, tier: tmpl.tier,
    level: area.level, levelKind: area.levelKind, caveIndex: area.caveIndex,
    hp: tmpl.hp, maxHp: tmpl.hp, atk: tmpl.atk, def: tmpl.def, spd: tmpl.spd,
    abilities: [...tmpl.abilities], humanoid: !!tmpl.humanoid, aggro: tmpl.aggro ?? AGGRO_RANGE,
    x: spot.x, y: spot.y, homeX: spot.x, homeY: spot.y, homeTileType: area.floor,
    alive: true, prefix: null, equipment: null}
  prepareEnemyEquipment(enemy)
  addEnemy(enemy)
}

// v194: deterministic generation-only threat accounting. Costs describe both
// single-creature abilities and nearby *combinations* (not raw tier alone).
// The extra cost belongs to the newer spawn so existing enemies are never
// rescored or made dependent on the order in which animations play.
function deepCaveThreatCost(t, pos, prefix, nearby, ec) {
  const abilities = new Set(t.abilities || [])
  const weights = ec.synergy.abilityCosts
  const tierCost = ({1:1,2:2,3:4,4:12})[t.tier] || 20
  let result = tierCost + [...abilities].reduce((a,b)=>a+(weights[b]||0),0)
  if(prefix==='Champion')result+=ec.championThreatCost
  const ranged=a=>a.has('shooterArrows')||a.has('shooterStones')||a.has('shooterBigStones')
  const control=a=>a.has('root')||a.has('wail')||a.has('pull')||a.has('mummyCurse')||a.has('petrifyingGaze')
  for (const e of nearby) {
    if(!e.alive || e.level!==-2 || e.levelKind!=='chain' ||
       Math.max(Math.abs(e.x-pos.x),Math.abs(e.y-pos.y))>ec.synergy.nearbyRadius)continue
    const other = new Set(e.abilities||[])
    if(abilities.has('gangPower')&&other.has('gangPower')&&e.baseName===t.name)
      result+=ec.synergy.gangPairCost
    if(ranged(abilities)&&ranged(other))result+=ec.synergy.rangedPairCost
    if((ranged(abilities)&&other.has('pull'))||(abilities.has('pull')&&ranged(other)))
      result+=ec.synergy.pullShooterCost
    if(control(abilities)&&control(other))result+=ec.synergy.controlComboCost
    if(abilities.has('summon')||other.has('summon'))result+=ec.synergy.summonSupportCost
    if((abilities.has('healSelf')&&other.has('wrestler'))||
       (other.has('healSelf')&&abilities.has('wrestler')))result+=ec.synergy.healerFrontlineCost
    if((abilities.has('knockback')&&ranged(other))||
       (other.has('knockback')&&ranged(abilities)))result+=ec.synergy.knockbackRangedCost
    if((abilities.has('haste')&&ranged(other))||
       (other.has('haste')&&ranged(abilities)))result+=ec.synergy.fastRangedCost
    if((abilities.has('invisibility')&&control(other))||
       (other.has('invisibility')&&control(abilities)))result+=ec.synergy.ambushControlCost
    if(Math.max(Math.abs(e.x-pos.x),Math.abs(e.y-pos.y))<=2 &&
       (prefix==='Champion'||e.prefix==='Champion'))result+=ec.synergy.championSupportCost
  }
  return Math.round(result*100)/100
}

// Deep Caves 2.0: independent local ecosystems inside each connected complex.
// Territory IDs are generation metadata; they never restrict pursuit or movement.
// Deliberately do not alter enemy templates, the underground far-wander rule,
// the silhouette generator, or the z:-1 scenario system.
function populateDeepCaveEcosystems(deep, fungusTopUpSites) {
  const cfg = WORLD_GEN_CONFIG.cavePopulation
  const ec = cfg.ecosystem
  const floor = 'cavefloor2'
  const allEntries = deep.caves.flatMap(c => c.entrances || [])
  const excluded = new Set(ec.excludedSpecies)
  const allowed = new Set(ec.allowedSpecies)
  const conditional = ec.conditionalSpecies
  const special = new Set(['Vampire']) // handled by the existing bat/crypt guarantee
  const templates = ENEMY_TEMPLATES.filter(t => t.tier <= 3 && t.aggro > 0 &&
    !t.ultraRare && !excluded.has(t.name) && !special.has(t.name) &&
    (allowed.has(t.name) || Object.hasOwn(conditional, t.name)))
  const tier4 = ENEMY_TEMPLATES.filter(t => t.tier === 4 && !t.ultraRare &&
    !excluded.has(t.name) && (allowed.has(t.name) || Object.hasOwn(conditional, t.name)))
  const occupied = new Set(enemies.filter(e => e.alive && e.level === -2 && e.levelKind === 'chain')
    .map(e => keyXY(e.x,e.y)))
  const itemCells = new Set(groundItems.filter(g => g.level === -2 && g.levelKind === 'chain')
    .map(g => keyXY(g.x,g.y)))
  const k = (x,y) => y * MAP_W + x
  const dirs = [[0,-1],[-1,0],[1,0],[0,1]]
  const center = (a,b) => (randInt(a,b) + randInt(a,b)) / 2
  const sample = range => randInt(range[0],range[1])
  const maxDistance = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
  const unoccupied = p => !occupied.has(keyXY(p.x,p.y)) && !itemCells.has(keyXY(p.x,p.y))
  const canSpawn = p => unoccupied(p) && allEntries.every(e => maxDistance(e,p) >= ec.stairClearance)
  let currentComplexMembers = new Set()
  const cost = (t,p,prefix=null) => deepCaveThreatCost(t,p,prefix,
    enemies.filter(e=>e.alive && e.level===-2 && e.levelKind==='chain' &&
      currentComplexMembers.has(e.caveIndex)),ec)
  const pickChampionCount = () => {
    let roll=rng()
    for(let i=0;i<ec.championCountWeights.length;i++){
      roll-=ec.championCountWeights[i]
      if(roll<0)return i
    }
    return ec.championCountWeights.length-1
  }

  // Every tile has a source owner (used by caveIndex) even inside a connected complex.
  // Connector cells have no source owner and are kept clear for traversal.
  for (const complex of deep.complexes) {
    currentComplexMembers=new Set(complex.members)
    const sites=[], owned=new Map(), transit=new Set()
    for (const i of complex.members) {
      const cm = deep.caveMaps[i]
      for (let y=1;y<MAP_H-1;y++) for (let x=1;x<MAP_W-1;x++) {
        if (cm[y][x] === floor || cm[y][x] === 'caveup') {
          const id=k(x,y)
          transit.add(id)
          if (cm[y][x] === floor && deep.map[y][x] === floor) {
            const p={x,y,caveIndex:i,territory:-1}
            sites.push(p);owned.set(id,p)
          }
        }
      }
    }
    for (const link of deep.links) if (complex.members.includes(link.a))
      for (const p of link.cells) transit.add(k(p.x,p.y))
    // Each source cave has independent tier proportions, even if joined by a
    // corridor. This is a worldgen roll, never recomputed on cave entry.
    for(const i of complex.members){
      const weights=[1,2,3].map(t=>{
        const [lo,hi]=ec.tierWeightRanges[t]
        return lo + rng()*(hi-lo)
      })
      const sum=weights.reduce((a,b)=>a+b,0)
      deep.caves[i].tierWeights=weights.map(w=>Math.round(w/sum*10000)/10000)
    }
    const territories=deep.territories.filter(t=>t.complexId===complex.id)
    if (!territories.length || sites.length < cfg.minOpenTilesForScenario) continue

    // One cardinal multi-source BFS assigns every reachable site to its nearest
    // territory anchor using actual walking distance across connectors.
    const owners=new Map(),queue=[]
    for (let i=0;i<territories.length;i++) {
      const {anchor}=territories[i],id=k(anchor.x,anchor.y)
      if (!transit.has(id)||owners.has(id))continue
      owners.set(id,i);queue.push({x:anchor.x,y:anchor.y})
    }
    for (let q=0;q<queue.length;q++) {
      const p=queue[q],owner=owners.get(k(p.x,p.y))
      for (const [dx,dy] of dirs) {
        const x=p.x+dx,y=p.y+dy,id=k(x,y)
        if (!transit.has(id)||owners.has(id))continue
        owners.set(id,owner);queue.push({x,y})
      }
    }
    const zones=territories.map((record,i)=>({record,sites:[],available:[],
      weight:0,count:0,spawned:0,chosen:[],speciesNames:[],isEmpty:false}))
    for (const p of sites) {
      p.territory=owners.get(k(p.x,p.y)) ?? 0
      zones[p.territory].sites.push(p)
      if (canSpawn(p)) zones[p.territory].available.push(p)
      fungusTopUpSites.push({x:p.x,y:p.y,caveIndex:p.caveIndex,level:-2,floorTile:floor,cm:deep.caveMaps[p.caveIndex]})
    }
    const water=sites.filter(p=>dirs.some(([dx,dy])=>deep.map[p.y+dy]?.[p.x+dx]==='water'))
    const nearWater=p=>water.some(w=>Math.abs(w.x-p.x)+Math.abs(w.y-p.y)<ec.waterRange)
    const habitat=(t,p)=> {
      if (!conditional[t.name])return true
      return conditional[t.name] !== 'water' || nearWater(p)
    }
    // Build a soft coherence bias, not a named cave type or mandatory species.
    const lead=pickWeighted(templates,t=>Math.max(0.005,t.rarity??1)/(1+Math.max(0,t.tier-2)))
    const coherence=center(0,100)/100
    const wantedDensity=center(ec.densityPerThousand[0],ec.densityPerThousand[1])
    const traitFactor=0.5*((cfg.deepMonsterMin/24)+(cfg.deepMonsterMax/36))
    const desired=Math.max(0,Math.min(Math.round(sites.length/1000*wantedDensity*traitFactor),
      ec.maximumMonstersPerSource*complex.members.length))
    const threatFactor=center(ec.threatPercent[0],ec.threatPercent[1])/100
    const budget=desired * ec.baseThreatPerMonster * threatFactor
    const maxSpecies=Math.min(ec.maxSpecies,Math.max(1,desired))
    const introduced=new Set()
    for (const z of zones) {
      z.isEmpty=chance(ec.emptyTerritoryChance)
      z.weight=z.isEmpty?0:z.available.length*(center(0,200)/100)**2
    }
    if (!zones.some(z=>z.weight>0)) zones.find(z=>z.available.length).weight=1
    const sum=zones.reduce((n,z)=>n+z.weight,0)
    for(const z of zones)z.count=sum?Math.round(desired*z.weight/sum):0
    const deficit=desired-zones.reduce((n,z)=>n+z.count,0)
    if(deficit && sum)zones.filter(z=>z.weight>0).sort((a,b)=>b.weight-a.weight)[0].count+=deficit
    // Independently sampled local difficulty, normalized back to the shared
    // complex budget. Empty and tiny territories cannot acquire free elites.
    const threatShares=zones.map(z=>z.count*center(...ec.territoryThreatMultiplier))
    const threatSum=threatShares.reduce((a,b)=>a+b,0)
    for(let zi=0;zi<zones.length;zi++){
      const z=zones[zi]
      z.budget=threatSum?budget*threatShares[zi]/threatSum:0
      z.spent=0
      const clusterLimit=Math.min(ec.territoryClusterCount[1],Math.floor(z.count/2),z.available.length)
      const requested=clusterLimit?randInt(ec.territoryClusterCount[0],clusterLimit):0
      z.clusterRadius=sample(ec.territoryClusterRadius)
      z.clusterPreference=ec.territoryClusterPreference[0]+rng()*
        (ec.territoryClusterPreference[1]-ec.territoryClusterPreference[0])
      z.clusters=[]
      const possibles=z.available.slice()
      for(let j=0;j<requested&&possibles.length;j++){
        const pickIndex=randInt(0,possibles.length-1),p=possibles[pickIndex]
        z.clusters.push({x:p.x,y:p.y})
        for(let q=possibles.length-1;q>=0;q--)
          if(maxDistance(p,possibles[q])<z.clusterRadius)possibles.splice(q,1)
      }
    }
    let spent=0,spawned=0,champions=0,tier4Count=0
    function spawn(t,p,prefix=null) {
      if (!p||!canSpawn(p)||!habitat(t,p)||!naturalSpawnEligible(t))return false
      const e={name:t.name,baseName:t.name,tier:t.tier,level:-2,levelKind:'chain',caveIndex:p.caveIndex,
        hp:t.hp,maxHp:t.hp,atk:t.atk,def:t.def,spd:t.spd,abilities:[...t.abilities],
        humanoid:!!t.humanoid,aggro:t.aggro??AGGRO_RANGE,x:p.x,y:p.y,
        homeX:p.x,homeY:p.y,homeTileType:floor,alive:true,prefix:null,equipment:null}
      const z=zones[p.territory]
      const effectiveCost=t.name==='Fungus'?0:cost(t,p,prefix)
      if(t.name!=='Fungus' && (spent+effectiveCost>budget*1.05 ||
         z.spent+effectiveCost>z.budget*1.15))return false
      prepareEnemyEquipment(e, prefix)
      if(prefix){e.prefix=prefix;e.prefixBase=prefixBaseStats(e);applyEnemyPrefix(e,prefix);e.name=prefix+' '+e.name}
      addEnemy(e);occupied.add(keyXY(p.x,p.y));spent+=effectiveCost;z.spent+=effectiveCost
      if (t.name !== 'Fungus') {
        spawned++;introduced.add(t.name);z.spawned++
        if (!zones[p.territory].speciesNames.includes(t.name)) zones[p.territory].speciesNames.push(t.name)
      }
      return true
    }
    // Choose positions from local territory. Start with cardinally separated
    // locations; groups are an intentional exception, but stairs are always safe.
    function take(z,target=null,near=0) {
      const options=z.available.filter(p=>canSpawn(p) && (!target||
        Math.abs(p.x-target.x)+Math.abs(p.y-target.y)<=near))
      if(!options.length)return null
      const far=options.filter(p=>zones.every(zone=>zone.recent===undefined||maxDistance(zone.recent,p)>=ec.spacing))
      const pool=far.length?far:options
      if(!target && z.clusters.length && chance(z.clusterPreference)) {
        const center=pick(z.clusters)
        const grouped=pool.filter(p=>Math.abs(p.x-center.x)+Math.abs(p.y-center.y)<=z.clusterRadius)
        if(grouped.length)return pick(grouped)
      }
      return pick(pool)
    }
    function chooseSpecies(z,p,forceTier4=false) {
      const pool=(forceTier4?tier4:templates).filter(t=>habitat(t,p) &&
        (t.tier!==3 || (spent+cost(t,p)<=budget*1.12)) &&
        (introduced.has(t.name)||introduced.size<maxSpecies))
      if(!pool.length)return null
      const chosenSet=z.speciesNames
      // Reuse local species more often than introducing another; each zone may
      // have a different dominant species despite the cave-wide lead.
      const reuse=chosenSet.length && chance(ec.localReuseChance)
      const filtered=reuse?pool.filter(t=>chosenSet.includes(t.name)):pool
      const candidates=filtered.length?filtered:pool
      const tierWeights=deep.caves[p.caveIndex].tierWeights
      return pickWeighted(candidates,t=>Math.max(0.005,t.rarity??1)*
        (tierWeights[t.tier-1]||1)*
        (t.name===lead.name?1+coherence*ec.coherenceMultiplier:1)*
        (z.speciesNames.includes(t.name)?ec.localDominanceMultiplier:1))
    }
    // 0..5 Champion *candidates* per complex, centered on zero. Candidates
    // consume the real territory budget; a rolled five is never five free elites.
    const candidateChampions=pickChampionCount()
    const strongChance=chance(ec.tier4Chance)
    const sortedZones=zones.filter(z=>z.available.length>=ec.minimumEliteSites)
      .sort((a,b)=>Math.max(...b.available.map(p=>Math.min(...allEntries.map(e=>
        Math.abs(e.x-p.x)+Math.abs(e.y-p.y))))) -
        Math.max(...a.available.map(p=>Math.min(...allEntries.map(e=>
        Math.abs(e.x-p.x)+Math.abs(e.y-p.y))))))
    for(let attempt=0;attempt<candidateChampions && sortedZones.length;attempt++){
      const candidates=sortedZones.filter(z=>z.spent<z.budget*.85 && z.spawned<z.count)
      if(!candidates.length)break
      const z=pick(candidates.slice(0,Math.min(3,candidates.length)))
      const p=take(z)
      const t=p&&chooseSpecies(z,p)
      if(t && t.tier<=3 && spawn(t,p,'Champion')) {
        champions++;z.recent=p
        const escorts=sample(ec.escortCount)
        for(let i=0;i<escorts;i++){
          const guard=take(z,p,ec.escortRadius)
          if(!guard || !spawn(t,guard))break
          z.recent=guard
        }
      }
    }
    if(strongChance && sortedZones.length && spent+12<=budget*1.05) {
      const eligible=sortedZones.filter(z=>z.spent+12<=z.budget*1.15 && z.spawned<z.count)
      const z=eligible.length?pick(eligible.slice(0,Math.min(2,eligible.length))):null
      const p=z&&take(z)
      const t=p&&chooseSpecies(z,p,true)
      if(t&&spawn(t,p)){tier4Count++;z.recent=p}
    }
    // Spawn per territory until count or budget is exhausted. Rebalance surplus
    // towards neighboring territories only when a zone lacks valid sites.
    // Elite members also consume the ordinary population cap, not just threat points.
    let slots=Math.max(0,desired-spawned)
    for(const z of zones) {
      const localSpeciesLimit=Math.min(ec.localSpeciesMax,Math.max(1,Math.ceil(z.count/2)))
      for(let n=z.spawned;n<z.count && slots>0;n++) {
        slots--
        if(spent>=budget)break
        const p=take(z)
        if(!p)break
        let t=chooseSpecies(z,p)
        if(!t)break
        if(z.speciesNames.length>=localSpeciesLimit&&!z.speciesNames.includes(t.name)) {
          const prev=templates.filter(e=>z.speciesNames.includes(e.name)&&habitat(e,p))
          if(prev.length)t=pickWeighted(prev,e=>Math.max(0.005,e.rarity??1))
        }
        const prefixNames=enemyPrefixNames(t)
        const prefix=prefixNames.length&&chance(cfg.deepPrefixChance)?pick(prefixNames):null
        if(spawn(t,p,prefix))z.recent=p
      }
    }
    for(const i of complex.members)deep.caves[i].populated=true
    complex.ecosystem={density:wantedDensity,threatBudget:Math.round(budget*100)/100,
      spentThreat:Math.round(spent*100)/100,championCandidates:candidateChampions,
      population:spawned,champions,tier4:tier4Count,species:[...introduced].sort()}
    for(const z of zones)Object.assign(z.record,{population:z.spawned,species:z.speciesNames.slice(),
      threatBudget:Math.round(z.budget*100)/100,threatUsed:Math.round(z.spent*100)/100,
      clusterCenters:z.clusters,clusterRadius:z.clusterRadius})
    for(const caveIndex of complex.members){
      const ownedSites=sites.filter(p=>p.caveIndex===caveIndex)
      const free=()=>ownedSites.filter(p=>unoccupied(p) && allEntries.every(e=>maxDistance(e,p)>4))
      // Independent natural Fungus roll, retaining world-wide top-up.
      const fungus=ENEMY_TEMPLATE_BY_NAME.Fungus
      const count=(chance(cfg.fungusFirstChance)?1:0)+(chance(cfg.fungusSecondChance)?1:0)
      for(let n=0;n<count;n++){const positions=free();if(positions.length)spawn(fungus,pick(positions))}
    }
  }
}

// One shared, area-derived world budget, allocated once after all ecosystems.
// Connected members are never each rewarded again when they share a complex.
function populateDeepCaveRewards(deep) {
  const cfg=WORLD_GEN_CONFIG.cavePopulation.rewards
  if (!deep?.complexes?.length || !cfg) return
  const entrances=deep.caves.flatMap(c=>c.entrances||[])
  const members=new Map()
  const occupied=new Set([...groundItems.filter(g=>g.level===-2&&g.levelKind==='chain'),
    ...enemies.filter(e=>e.alive&&e.level===-2&&e.levelKind==='chain')].map(e=>keyXY(e.x,e.y)))
  // Spatial crowding is evaluated across the whole connected complex.
  // This prevents a rich complex from placing nearly all rewards in one room.
  const rewardLocations=[]
  const distance=new Map(),queue=[]
  for(const e of entrances){const k=keyXY(e.x,e.y);if(!distance.has(k)){distance.set(k,0);queue.push(e)}}
  const dirs=[[0,-1],[1,0],[0,1],[-1,0]]
  for(let i=0;i<queue.length;i++){
    const p=queue[i],d=distance.get(keyXY(p.x,p.y))
    for(const [dx,dy] of dirs){const x=p.x+dx,y=p.y+dy,k=keyXY(x,y)
      if(distance.has(k)||!['cavefloor2','caveup'].includes(deep.map[y]?.[x]))continue
      distance.set(k,d+1);queue.push({x,y})
    }
  }
  for (const complex of deep.complexes) {
    const sourceOwners=new Set(complex.members)
    const cells=[]
    for(const ci of complex.members){const cm=deep.caveMaps[ci]
      for(let y=1;y<MAP_H-1;y++)for(let x=1;x<MAP_W-1;x++)
        if(cm[y][x]==='cavefloor2'&&deep.map[y]?.[x]==='cavefloor2')cells.push({x,y,caveIndex:ci})
    }
    if(cells.length)members.set(complex.id,{complex,cells,area:cells.length,
      focus:pick(cells),chests:0,provisions:0})
  }
  const entries=[...members.values()]
  if(!entries.length)return
  const areaTotal=entries.reduce((n,e)=>n+e.area,0)
  // Expected value stays near the previous ten ordinary chests per source.
  // A large world can differ by its real explorable area, but merging alone
  // neither duplicates rewards nor removes a component's original allowance.
  const sourceCount=deep.caves.filter(c=>!c.crypt).length
  const areaFactor=Math.max(.75,Math.min(1.35,areaTotal/Math.max(1,sourceCount*cfg.referenceDryTilesPerSource)))
  const totalChests=Math.max(0,Math.round(sourceCount*cfg.referenceChestsPerSource*areaFactor*
    (cfg.worldChestMultiplier[0]+rng()*(cfg.worldChestMultiplier[1]-cfg.worldChestMultiplier[0]))))
  const totalSupplies=Math.max(0,Math.round(sourceCount*cfg.referenceProvisionsPerSource*
    (cfg.worldSupplyMultiplier[0]+rng()*(cfg.worldSupplyMultiplier[1]-cfg.worldSupplyMultiplier[0]))))
  // Correlation is usually neutral, sometimes favors dangerous complexes,
  // and only rarely weakly disfavors them. A difficult cave is not doomed to be poor.
  const correlationRoll=rng()
  const correlation=correlationRoll<.65 ? 0 : correlationRoll<.90 ? .5 : -.2
  const weight=e=>Math.pow(e.area,.82)*e.randomWeight*
    (1+correlation*Math.max(-.65,Math.min(.65,(e.complex.ecosystem?.threatBudget||0)/Math.max(1,e.area)*15-1)))
  for(const e of entries)e.randomWeight=.4+rng()*1.2
  function rewardSpot(e,tier,kind) {
    if(!e.cells.length)return null
    const nearby=enemies.filter(m=>m.alive&&m.level===-2&&m.levelKind==='chain'&&e.complex.members.includes(m.caveIndex))
    let chosen=null,best=-Infinity
    // Select from bounded samples rather than iterating all tiles for each chest.
    for(let attempt=0;attempt<Math.min(72,e.cells.length*2);attempt++){
      const p=e.cells[randInt(0,e.cells.length-1)],k=keyXY(p.x,p.y)
      if(occupied.has(k))continue
      const d=distance.get(k)
      if(d===undefined||d<cfg.minimumStairDistance)continue
      const near=nearby.reduce((m,enemy)=>Math.min(m,Math.max(Math.abs(enemy.x-p.x),Math.abs(enemy.y-p.y))),9999)
      const closeRewards=q=>Math.max(Math.abs(q.x-p.x),Math.abs(q.y-p.y))<=cfg.localRewardRadius
      const local=rewardLocations.filter(closeRewards)
      const guardedAt=q=>nearby.some(enemy=>
        Math.max(Math.abs(enemy.x-q.x),Math.abs(enemy.y-q.y))<=cfg.guardedEnemyDistance)
      const rewardLimit=q=>guardedAt(q)?cfg.maxGuardedLocalRewards:cfg.maxUnguardedLocalRewards
      // Check both the proposed point and earlier reward centers. Otherwise a
      // new guarded reward could overcrowd a nearby unguarded treasure spot.
      if(local.length >= rewardLimit(p) || local.some(q=>
        rewardLocations.filter(r=>Math.max(Math.abs(r.x-q.x),Math.abs(r.y-q.y))<=cfg.localRewardRadius).length >= rewardLimit(q)))continue
      if(kind==='chest'&&rewardLocations.some(q=>q.kind==='chest'&&
        Math.max(Math.abs(q.x-p.x),Math.abs(q.y-p.y))<cfg.minimumChestSpacing))continue
      const early=d<cfg.earlyTier3Distance
      // Tier-3 chests can be found early, but exceptionally rarely without
      // nearby encounter pressure. Tier-2 supplies need no such gate.
      if(tier===3 && early && near>cfg.earlySafeEnemyDistance && rng()<cfg.earlySafeTier3Reject)continue
      const remoteness=Math.min(1,d/65),concentration=1/(1+Math.hypot(p.x-e.focus.x,p.y-e.focus.y)/24)
      const score=rng()*1.3 + remoteness*cfg.remotenessBias*(tier===3?1.4:.5) +
        concentration*cfg.concentrationBias + (tier===3?1/(1+near)*.8:0) -
        local.length*cfg.localCrowdingPenalty
      if(score>best){best=score;chosen=p}
    }
    return chosen
  }
  function place(kind){
    // Spend the world budget against connected complexes, never source indices.
    const options=entries.filter(e=>e.cells.length>e.chests+e.provisions+2)
    if(!options.length)return false
    const e=pickWeighted(options,weight)
    const tier=kind==='chest'?(rng()<cfg.tier3Chance?3:2):0
    const p=rewardSpot(e,tier,kind)
    if(!p)return false
    occupied.add(keyXY(p.x,p.y))
    rewardLocations.push({x:p.x,y:p.y,kind})
    if(kind==='chest'){
      groundItems.push({x:p.x,y:p.y,kind:'chest',tier,opened:false,level:-2,levelKind:'chain',caveIndex:p.caveIndex})
      e.chests++
    }else{
      const supply=kind==='supply'?(rng()<.5?'potion':'idscroll'):kind
      groundItems.push({x:p.x,y:p.y,kind:supply,level:-2,levelKind:'chain',caveIndex:p.caveIndex})
      e.provisions++
    }
    return true
  }
  for(let i=0;i<totalChests;i++)place('chest')
  for(let i=0;i<totalSupplies;i++)place('supply')
  for(const e of entries)e.complex.rewards={chests:e.chests,provisions:e.provisions,
    dryArea:e.area}
}

// v194: observe the topology and exploration workload AFTER inhabitants and
// treasure are placed. Metrics are deterministic diagnostics, not secret
// gameplay changes or RNG draws. A non-trivial alternate route must survive
// closing a 3x3 segment of the original shortest route (open-room wiggles do
// not count as a corridor bypass).
function measureDeepCaveExploration(deep) {
  const cfg=WORLD_GEN_CONFIG.caves.deep.explorationMetrics
  const dirs=[[0,-1],[1,0],[0,1],[-1,0]]
  const id=(x,y)=>y*MAP_W+x
  const pos=q=>({x:q%MAP_W,y:Math.floor(q/MAP_W)})
  const isDry=t=>t==='cavefloor2'||t==='caveup'
  for(const complex of deep.complexes){
    const walkable=new Set()
    for(const index of complex.members){
      const cm=deep.caveMaps[index]
      for(let y=1;y<MAP_H-1;y++)for(let x=1;x<MAP_W-1;x++)
        if(isDry(cm[y][x]))walkable.add(id(x,y))
    }
    for(const link of deep.links)if(complex.members.includes(link.a))
      for(const p of link.cells)if(deep.map[p.y][p.x]==='cavefloor2')walkable.add(id(p.x,p.y))
    if(!walkable.size)continue
    const neighbors=q=>{
      const x=q%MAP_W,y=Math.floor(q/MAP_W),out=[]
      for(const [dx,dy] of dirs){const next=id(x+dx,y+dy);if(walkable.has(next))out.push(next)}
      return out
    }
    const entrances=complex.entrances.map(e=>id(e.x,e.y)).filter(q=>walkable.has(q))
    if(!entrances.length)continue
    const sources=new Set([...entrances])
    const events=new Set()
    for(const e of enemies)if(e.alive&&e.level===-2&&e.levelKind==='chain'&&
       complex.members.includes(e.caveIndex)&&walkable.has(id(e.x,e.y)))events.add(id(e.x,e.y))
    for(const item of groundItems)if(item.level===-2&&item.levelKind==='chain'&&
       complex.members.includes(item.caveIndex)&&walkable.has(id(item.x,item.y)))events.add(id(item.x,item.y))
    const bfs=(start,blocked=null,goal=null)=>{
      const dist=new Map(),prev=new Map(),q=[]
      for(const seed of start)if(walkable.has(seed)&&!(blocked&&blocked.has(seed))&&!dist.has(seed)){
        dist.set(seed,0);q.push(seed)
      }
      for(let at=0;at<q.length;at++){
        const here=q[at],nextDist=dist.get(here)+1
        if(here===goal)break
        for(const nxt of neighbors(here))if(!dist.has(nxt)&&!(blocked&&blocked.has(nxt))){
          dist.set(nxt,nextDist);prev.set(nxt,here);q.push(nxt)
        }
      }
      return {dist,prev}
    }
    const fromEntrance=bfs(sources)
    const maxEntranceDist=Math.max(0,...fromEntrance.dist.values())
    let firstEncounter=null
    for(const e of events){const d=fromEntrance.dist.get(e)
      if(d!==undefined&&(firstEncounter===null||d<firstEncounter))firstEncounter=d
    }
    const fromEvents=bfs(events.size?events:sources)
    let longestEmptyStretch=0
    for(const [cell,d] of fromEvents.dist)
      if(d>longestEmptyStretch)longestEmptyStretch=d
    // An empty branch counts only if all intermediate corridor cells lack
    // encounters or treasure. Its return cost is twice the walking distance.
    let longestEmptyDeadEnd=0,totalEmptyDeadEndReturnCost=0,emptyDeadEnds=0
    const marked=new Set()
    for(const cell of walkable){
      if(neighbors(cell).length!==1||marked.has(cell)||sources.has(cell))continue
      let at=cell,prev=-1,len=0,isEmpty=true
      const branch=[]
      while(true){
        branch.push(at);if(events.has(at))isEmpty=false
        const next=neighbors(at).filter(q=>q!==prev)
        if(next.length!==1)break
        const step=next[0]
        if(neighbors(step).length!==2 || sources.has(step))break
        len++;prev=at;at=step
        if(len>walkable.size)break
      }
      if(isEmpty&&len>=cfg.emptyBranchMinimumLength){
        emptyDeadEnds++;longestEmptyDeadEnd=Math.max(longestEmptyDeadEnd,len)
        totalEmptyDeadEndReturnCost+=2*(len+1)
        branch.forEach(q=>marked.add(q))
      }
    }
    // Candidate destinations are rewards and distant extremities, not every
    // tile of a wide room. No RNG: deterministic distance and tile ordering.
    const targets=[...new Set([...events,...walkable].filter(q=>
      fromEntrance.dist.get(q)>=cfg.minimumRouteLength &&
      (events.has(q)||neighbors(q).length<=2)))].sort((a,b)=>
        fromEntrance.dist.get(b)-fromEntrance.dist.get(a)||a-b)
    const stride=Math.max(1,Math.floor(targets.length/cfg.destinationSampleLimit))
    let tested=0,alternateRoutes=0
    for(let ti=0;ti<targets.length&&tested<cfg.destinationSampleLimit;ti+=stride){
      const target=targets[ti],length=fromEntrance.dist.get(target)
      const path=[]
      let cur=target
      for(let k=0;k<=length;k++){
        path.push(cur)
        if(sources.has(cur))break
        cur=fromEntrance.prev.get(cur)
        if(cur===undefined)break
      }
      if(path.length<cfg.minimumRouteLength)continue
      const middle=pos(path[Math.floor(path.length/2)])
      const blocked=new Set()
      for(let dy=-cfg.alternativeBlockRadius;dy<=cfg.alternativeBlockRadius;dy++)
        for(let dx=-cfg.alternativeBlockRadius;dx<=cfg.alternativeBlockRadius;dx++)
          blocked.add(id(middle.x+dx,middle.y+dy))
      if(blocked.has(target)||[...sources].some(q=>blocked.has(q)))continue
      const alt=bfs(sources,blocked,target),detour=alt.dist.get(target)
      tested++
      if(detour!==undefined&&detour<=length*cfg.alternativeDetourMultiplier){
        const original=new Set(path)
        let current=target,unique=0
        for(let k=0;k<=detour;k++){
          if(!original.has(current))unique++
          if(sources.has(current))break
          current=alt.prev.get(current)
          if(current===undefined)break
        }
        if(unique>=cfg.minimumAlternateUniqueTiles)alternateRoutes++
      }
    }
    complex.exploration={dryTiles:walkable.size,events:events.size,stairs:entrances.length,
      maximumEntranceDistance:maxEntranceDist,firstEncounterDistance:firstEncounter,
      longestEmptyStretch,emptyDeadEnds,longestEmptyDeadEnd,
      emptyDeadEndReturnCost:totalEmptyDeadEndReturnCost,
      alternativeDestinationsTested:tested,alternativeDestinations:alternateRoutes,
      alternativeRouteShare:tested?Math.round(100*alternateRoutes/tested)/100:0}
  }
}

function spawnCaveScenarios() {
  const cfg = WORLD_GEN_CONFIG.cavePopulation
  let surfaceDeck = []
  const fungusTopUpSites = []

  function nextScenario(level) {
    let deck = surfaceDeck
    if (!deck.length) {
      deck = CAVE_SCENARIOS.slice()
      for (let i = deck.length - 1; i > 0; i--) {
        const j = randInt(0, i)
        ;[deck[i], deck[j]] = [deck[j], deck[i]]
      }
      surfaceDeck = deck
    }
    return deck.pop()
  }

  function populate(descriptor, cm, caveIndex, level, floorTile) {
    if (descriptor.crypt || descriptor.scenario || !descriptor.entrances?.length || level === -2) return
    const open = []
    const entries = descriptor.entrances
    const sharedMap = level === -1 ? undergroundMap : deepLevels[0].map
    const allEntrances = (level === -1 ? caves : deepLevels[0].caves)
      .flatMap(c => c.entrances || [])
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      if (cm[y][x] !== floorTile) continue
      if (sharedMap[y]?.[x] !== floorTile) continue
      if (allEntrances.some(e => e.x === x && e.y === y)) continue
      if (enemies.some(e => e.alive && e.level === level && e.x === x && e.y === y)) continue
      if (groundItems.some(g => g.level === level && g.x === x && g.y === y)) continue
      open.push({x, y})
    }
    // A tiny or malformed cave must not consume a scenario without room for it.
    if (open.length < cfg.minOpenTilesForScenario) return
    const scenario = nextScenario(level)
    descriptor.scenario = scenario.id
    const rules = level === -1 ? scenario.surface : scenario.deep
    const entrance = entries[0]
    const distance = p => Math.abs(p.x - entrance.x) + Math.abs(p.y - entrance.y)
    const ordinaryMobSpots = []
    function takeSpot(mode, target) {
      if (!open.length) return null
      let candidates = open
      if (mode === 'deepMob') {
        const away = open.filter(p => entries.every(e =>
          Math.abs(p.x - e.x) + Math.abs(p.y - e.y) > cfg.deepMobEntranceClearance))
        if (away.length) candidates = away
        const spaced = candidates.filter(p => ordinaryMobSpots.every(m =>
          Math.max(Math.abs(p.x - m.x), Math.abs(p.y - m.y)) >= cfg.deepMobMinSpacing))
        if (spaced.length) candidates = spaced
        if (target) {
          const inRoom = candidates.filter(p => p.x >= target.x1 && p.x <= target.x2 &&
            p.y >= target.y1 && p.y <= target.y2)
          if (inRoom.length) candidates = inRoom
        }
      } else if (mode === 'guard' && target) {
        const near = open.filter(p => Math.abs(p.x - target.x) + Math.abs(p.y - target.y) <= cfg.guardRadius)
        if (near.length) candidates = near
      } else if (mode === 'room' && target) {
        const inRoom = open.filter(p => p.x >= target.x1 && p.x <= target.x2 &&
          p.y >= target.y1 && p.y <= target.y2 && distance(p) > cfg.roomMinEntranceDistance)
        if (inRoom.length) candidates = inRoom
      } else if (mode === 'far') {
        const max = Math.max(...open.map(distance))
        candidates = open.filter(p => distance(p) >= max - cfg.farDistanceSlack)
      } else if (mode === 'corner') {
        const wallCount = p => DIRS8.filter(([dx, dy]) => cm[p.y + dy]?.[p.x + dx] === 'cavewall').length
        const max = Math.max(...open.map(wallCount))
        candidates = open.filter(p => wallCount(p) >= Math.max(cfg.cornerMinWalls, max - 1))
        if (!candidates.length) candidates = open
      }
      const spot = pick(candidates)
      open.splice(open.indexOf(spot), 1)
      return spot
    }
    const roomOrder = level === -2 && descriptor.rooms ? descriptor.rooms.slice(1) : []
    if (roomOrder.length) for (let i = roomOrder.length - 1; i > 0; i--) {
      const j = randInt(0, i)
      ;[roomOrder[i], roomOrder[j]] = [roomOrder[j], roomOrder[i]]
    }
    const makeEnemy = (tmpl, spot, prefix = null) => {
      if (!naturalSpawnEligible(tmpl)) return
      const e = {name: tmpl.name, baseName: tmpl.name, tier: tmpl.tier, level,
        levelKind: 'chain', caveIndex, hp: tmpl.hp, maxHp: tmpl.hp, atk: tmpl.atk,
        def: tmpl.def, spd: tmpl.spd, abilities: [...tmpl.abilities], humanoid: !!tmpl.humanoid,
        aggro: tmpl.aggro ?? AGGRO_RANGE,
        x: spot.x, y: spot.y, homeX: spot.x, homeY: spot.y, homeTileType: floorTile,
        alive: true, prefix: null, equipment: null}
      prepareEnemyEquipment(e, prefix)
      if (prefix) {
        e.prefix = prefix
        e.prefixBase = prefixBaseStats(e)
        applyEnemyPrefix(e, prefix)
        e.name = prefix + ' ' + e.name
      }
      addEnemy(e)
    }

    // Fungus can occur naturally in ordinary caves, but it is not guaranteed
    // per cave. A world-wide minimum is enforced after all z:-1/z:-2 caves
    // have been populated.
    const fungusTemplate = ENEMY_TEMPLATES.find(t => t.name === 'Fungus')
    if (fungusTemplate) {
      let fungusCount = 0
      if (chance(cfg.fungusFirstChance)) fungusCount++
      if (chance(cfg.fungusSecondChance)) fungusCount++
      for (let i = 0; i < fungusCount; i++) {
        const spot = takeSpot('random')
        if (!spot) break
        makeEnemy(fungusTemplate, spot)
      }
    }

    const chestCount = level === -2 ? Math.min(cfg.deepChestMax, Math.max(cfg.deepChestMin, Math.ceil(roomOrder.length / 2))) : 1
    let chest = null
    for (let i = 0; i < chestCount; i++) {
      const spot = level === -2 ? takeSpot('room', roomOrder[i] || null) : takeSpot('corner')
      if (!spot) break
      if (!chest) chest = spot
      groundItems.push({x: spot.x, y: spot.y, kind: 'chest',
        tier: level === -2 && i % 2 === 1 ? 2 : rules.tier,
        opened: false, level, levelKind: 'chain', caveIndex})
    }
    for (const [name, count] of rules.mobs) {
      const tmpl = ENEMY_TEMPLATES.find(t => t.name === name)
      if (!tmpl) continue
      const total = count
      for (let n = 0; n < total; n++) {
        const spot = takeSpot(rules.placement || 'random', chest)
        if (!spot) break
        
        let prefix = null
        if (chance(cfg.shallowPrefixChance)) {
          const names = enemyPrefixNames(tmpl, true)
          if (names.length) prefix = pick(names)
        }
        makeEnemy(tmpl, spot, prefix)
      }
    }
    // Shallow caves retain authored camp scenes and their independent
    // chance of an abandoned fire. Deep caves use their own ecosystem pass.
    if (rules.camp || chance(0.25)) {
      const spot = takeSpot('far')
      if (spot) groundItems.push({x: spot.x, y: spot.y, kind: 'campfire', burnUntil: 0,
        description: pick(CAMPFIRE_INSPECTIONS), level, levelKind: 'chain', caveIndex})
    }
    // Shallow scenarios can include searchable remains.
    if (rules.remains) {
      const spot = takeSpot('far')
      if (spot) groundItems.push({x: spot.x, y: spot.y, kind: 'skeleton', looted: false,
        description: pick(SKELETON_INSPECTIONS), level, levelKind: 'chain', caveIndex})
    }
    if (rules.supply) {
      const spot = takeSpot('far')
      if (spot) groundItems.push({x: spot.x, y: spot.y, kind: rules.supply,
        level, levelKind: 'chain', caveIndex})
    }
    if (level === -2) {
      // Scattered provisions reward searching side rooms after the first chest.
      for (let i = 0; i < cfg.deepProvisionCount; i++) {
        const spot = takeSpot('room', roomOrder[(i + 2) % roomOrder.length] || null)
        if (spot) groundItems.push({x: spot.x, y: spot.y,
          kind: i % 2 === 0 ? 'potion' : 'idscroll', level, levelKind: 'chain', caveIndex})
      }
    }

    // Keep only leftover floor positions for the world-wide Fungus minimum.
    // They are revalidated after every cave has populated because cave blobs can
    // overlap in world coordinates.
    for (const spot of open) fungusTopUpSites.push({
      x: spot.x, y: spot.y, caveIndex, level, floorTile, cm
    })
  }

  // The ordinary scenario deck deliberately skips z:-2, whose inhabitants
  // and rewards belong to connected ecosystems. Furnish reachable dry ground
  // on the shared floor without overwriting existing loot, actors or landings.
  function populateDeepCaveFurnishings(deep) {
    if (!deep) return
    const allEntrances = deep.caves.flatMap(c => c.entrances || [])
    const occupied = new Set([...groundItems, ...enemies.filter(e => e.alive)]
      .filter(e => e.level === -2 && e.levelKind === 'chain')
      .map(e => keyXY(e.x,e.y)))
    for (let i = 0; i < deep.caves.length; i++) {
      const cave = deep.caves[i], cm = deep.caveMaps[i]
      if (cave.crypt || !cm || !cave.entrances?.length) continue
      const camp = chance(.20)
      const remains = chance(.35) ? randInt(2,3) : 0
      if (!camp && !remains) continue
      const reachable = dungeonWalkDistances(deep.map, cave.entrances[0])
      const sites = []
      for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
        if (cm[y][x] !== 'cavefloor2' || deep.map[y]?.[x] !== 'cavefloor2' ||
            !reachable.has(keyXY(x,y)) || occupied.has(keyXY(x,y)) ||
            allEntrances.some(p => Math.max(Math.abs(p.x-x),Math.abs(p.y-y)) < 4)) continue
        sites.push({x,y})
      }
      const furnishings = [
        ...(camp ? [{kind:'campfire',burnUntil:0}] : []),
        ...Array.from({length:remains}, () => ({kind:'skeleton',looted:false}))
      ]
      for (const prop of furnishings) {
        if (!sites.length) break
        const {x,y} = sites.splice(randInt(0, sites.length - 1), 1)[0]
        const description = pick(prop.kind === 'campfire' ? CAMPFIRE_INSPECTIONS : SKELETON_INSPECTIONS)
        groundItems.push({x,y,...prop,description,level:-2,levelKind:'chain',caveIndex:i})
        occupied.add(keyXY(x,y))
      }
    }
  }

  for (let i = 0; i < caveMaps.length; i++)
    populate(caves[i], caveMaps[i], i, -1, 'cavefloor')
  // z:-2 has ordinary caves; z:-3 is the purpose-built Dwarven Fort.
  const deep = deepLevels[0]
  if (deep) {
    populateDeepCaveEcosystems(deep, fungusTopUpSites)
    populateDeepCaveRewards(deep)
    populateDeepCaveFurnishings(deep)
  }

  // Guarantee at least three Fungus across the whole ordinary underground
  // network, not three per cave. Natural cave rolls above may already satisfy
  // the minimum; only top up the shortfall.
  const fungusTemplate = ENEMY_TEMPLATES.find(t => t.name === 'Fungus')
  if (fungusTemplate) {
    let fungusCount = enemies.filter(e => e.alive && e.baseName === 'Fungus' &&
      e.levelKind === 'chain' && (e.level === -1 || e.level === -2)).length

    while (fungusCount < cfg.minimumFungus && fungusTopUpSites.length) {
      const siteIndex = randInt(0, fungusTopUpSites.length - 1)
      const site = fungusTopUpSites.splice(siteIndex, 1)[0]
      const sharedMap = site.level === -1 ? undergroundMap : deep?.map
      if (!sharedMap || site.cm[site.y]?.[site.x] !== site.floorTile ||
        sharedMap[site.y]?.[site.x] !== site.floorTile ||
        enemies.some(e => e.alive && e.level === site.level && e.x === site.x && e.y === site.y) ||
        groundItems.some(g => g.level === site.level && g.x === site.x && g.y === site.y)) continue

      addEnemy({
        name: fungusTemplate.name, baseName: fungusTemplate.name, tier: fungusTemplate.tier,
        level: site.level, levelKind: 'chain', caveIndex: site.caveIndex,
        hp: fungusTemplate.hp, maxHp: fungusTemplate.hp, atk: fungusTemplate.atk,
        def: fungusTemplate.def, spd: fungusTemplate.spd, abilities: [...fungusTemplate.abilities],
        humanoid: !!fungusTemplate.humanoid, aggro: fungusTemplate.aggro ?? AGGRO_RANGE,
        x: site.x, y: site.y, homeX: site.x, homeY: site.y,
        homeTileType: site.floorTile, alive: true, prefix: null, equipment: null
      })
      fungusCount++
    }
  }
}

// A z-n monster biome unlocks its species at depth n and every deeper floor.
// Dwarven Ruins and Dwarven Mines share this minimum-depth interpretation.
function enemyDepthBiomeMinimum(tmpl) {
  const depths = (tmpl?.biomes || [])
    .filter(b => typeof b === 'string' && /^z-\d+$/.test(b))
    .map(b => Number(b.slice(2)))
  return depths.length ? Math.min(...depths) : null
}

function enemyDepthBiomeEligible(tmpl, z) {
  const minimum = enemyDepthBiomeMinimum(tmpl)
  return minimum !== null && Math.abs(z) >= minimum
}

function dungeonEncounterTemplatesForDepth(packageId, z, cfg, hooks = {}) {
  const depth = Math.abs(z)
  // An explicitly empty list disables broad biome eligibility: dungeon
  // packages can require an explicit z-n monster biome at their depth.
  const nativeBiomes = new Set(Array.isArray(cfg?.nativeBiomes) ? cfg.nativeBiomes : ['cave'])
  return ENEMY_TEMPLATES.filter(tmpl => {
    if (!allowsNaturalSpawns(tmpl)) return false
    // Unique beasts never inhabit the dwarven stronghold.
    if (tmpl.ultraRare && (packageId === 'dwarvenRuins' || packageId === 'dwarvenFort')) return false
    const minDepth = Number(cfg?.minDepthByTier?.[String(tmpl.tier)])
    if (!Number.isFinite(minDepth) || depth < minDepth) return false
    if ((tmpl.aggro ?? AGGRO_RANGE) <= 0) return false
    const biomes = tmpl.biomes || []
    const minimumBiomeDepth = enemyDepthBiomeMinimum(tmpl)
    // Dungeon packages declare which existing biome memberships count as
    // native. Other species must opt in with an explicit z-* depth tag.
    if (!biomes.some(biome => nativeBiomes.has(biome)) && minimumBiomeDepth === null) return false
    if (minimumBiomeDepth !== null && !enemyDepthBiomeEligible(tmpl,z)) return false
    if (typeof hooks.templateEligible === 'function' && !hooks.templateEligible(tmpl, {packageId,z,depth,cfg})) return false
    return true
  })
}

function dungeonEncounterFamilies(eligible, cfg) {
  const families = []
  const pool = eligible || []
  for (const [id, weight] of Object.entries(cfg?.familyWeights || {})) {
    const members = pool.filter(tmpl => tmpl.encounterGroup === id)
    if (!members.length) continue
    const common = members.filter(tmpl => (tmpl.rarity ?? 1) > (cfg.dominantRarityCutoff ?? 0.1))
    families.push({id, weight: Number(weight ?? 1), members, commonMembers: common})
  }
  if (!families.length) {
    for (const tmpl of eligible || []) {
      if ((tmpl.rarity ?? 1) <= (cfg?.dominantRarityCutoff ?? 0.1)) continue
      families.push({id: tmpl.name, weight: Math.max(0.0001, tmpl.rarity ?? 1), members: [tmpl], commonMembers: [tmpl]})
    }
  }
  return families
}

function dungeonEncounterFamiliesForDepth(packageId, z, cfg, hooks = {}) {
  const eligible = dungeonEncounterTemplatesForDepth(packageId, z, cfg, hooks)
  return {eligible, families: dungeonEncounterFamilies(eligible, cfg)}
}

function spawnDungeonPackageEncounters(packageId, hooks = {}) {
  const packageCfg = dungeonPackageConfig(packageId) || {}
  const cfg = packageCfg.encounters
  if (!cfg) return
  const ruins = dungeonPackageLevels(packageId)
  if (!ruins.length) return

  const growthMin = cfg.densityGrowthRange?.[0] ?? 0.10
  const growthMax = cfg.densityGrowthRange?.[1] ?? growthMin
  const densityGrowth = growthMin + rng() * Math.max(0, growthMax - growthMin)
  const championRange = Array.isArray(cfg.championsPerFloorRange) ? cfg.championsPerFloorRange : [1, 1]
  const minChampions = Math.max(1, Math.floor(championRange[0] ?? 1))
  const maxChampions = Math.max(minChampions, Math.floor(championRange[1] ?? minChampions))
  let previousChampionCount = maxChampions
  const minSpacing = Math.max(1, cfg.minSpacing ?? 3)
  const tacticalMinSpacing = Math.max(1, cfg.tacticalMinSpacing ?? 1)
  const entranceClearance = Math.max(0, cfg.entranceClearance ?? 8)
  const shooterAbility = tmpl => (tmpl?.abilities || []).find(ability => Object.hasOwn(RANGED_CONFIG?.abilities || {}, ability)) || null
  const isShooterTemplate = tmpl => !!shooterAbility(tmpl)
  const hasGangPower = tmpl => (tmpl?.abilities || []).includes('gangPower')
  const weightedWithoutReplacement = (pool, count, weightFn) => {
    const available = pool.slice(), chosen = []
    while (available.length && chosen.length < count) {
      const value = pickWeighted(available, item => Math.max(0.0001, weightFn(item)))
      chosen.push(value)
      available.splice(available.indexOf(value), 1)
    }
    return chosen
  }
  // Dominant family encounters use only common members. Rare species remain
  // possible through the globally weighted corridor/ambient encounter pools;
  // choosing a themed family must not multiply their spawn opportunities.
  const chooseMember = (family, role = 'any') => {
    let pool = family?.commonMembers?.slice() || []
    if (!pool.length) return null
    if (role === 'backline') {
      const shooters = pool.filter(isShooterTemplate)
      if (!shooters.length) return null
      pool = shooters
    } else if (role === 'frontline') {
      const preferred = pool.filter(tmpl => hasGangPower(tmpl) || !isShooterTemplate(tmpl))
      if (preferred.length) pool = preferred
    } else if (role === 'group') {
      const gang = pool.filter(hasGangPower)
      if (gang.length) pool = gang
    }
    return pickWeighted(pool, tmpl => Math.max(0.0001, tmpl.rarity ?? 1))
  }

  for (let floorIndex = 0; floorIndex < ruins.length; floorIndex++) {
    const {level, z} = ruins[floorIndex]
    // Roll each floor independently, but never let a deeper floor exceed
    // 1.5x the previous floor's Champion count.
    const championCap = floorIndex === 0
      ? maxChampions
      : Math.min(maxChampions, Math.floor(previousChampionCount * 1.5))
    const championCount = randInt(minChampions, Math.max(minChampions, championCap))
    previousChampionCount = championCount
    level.expectedChampions = championCount
    const {eligible, families} = dungeonEncounterFamiliesForDepth(packageId, z, cfg, hooks)
    if (!eligible.length || !families.length) continue

    const descriptor = level.caves?.[0]
    const entrances = descriptor?.entrances || []
    const rooms = Array.isArray(level.rooms) && level.rooms.length ? level.rooms : (level._encounterRooms || [])
    const roomById = new Map(rooms.map(room => [room.id, room]))
    const landmark = level.landmarks?.find(record => record.type === 'throneHall')
    const royalRoom = landmark && roomById.get(landmark.roomId)
    const treasury = royalRoom && dwarvenRoyalTreasury(royalRoom,landmark.thronePosition)
    const treasuryTiles = new Set((treasury?.cells || []).map(p=>keyXY(p.x,p.y)))
    const separatedAreas = Array.isArray(level.importedSeparatedAreas) ? level.importedSeparatedAreas : []
    const separatedKeys = new Set(separatedAreas.flat().map(p => keyXY(p.x, p.y)))
    const walkableTiles = [], safeTiles = [], secludedSafeTiles = []
    for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
      const tile = level.map[y]?.[x]
      if (!TILE[tile]?.walk) continue
      walkableTiles.push({x, y})
      if (treasuryTiles.has(keyXY(x,y))) continue
      if (Array.isArray(cfg.spawnFloorTiles) && cfg.spawnFloorTiles.length && !cfg.spawnFloorTiles.includes(tile)) continue
      if (entrances.some(e => Math.max(Math.abs(e.x - x), Math.abs(e.y - y)) <= entranceClearance)) continue
      if (!DungeonTraps.safeSpawn(x, y, z)) continue
      if (groundItems.some(item => (item.level ?? 0) === z && item.x === x && item.y === y)) continue
      if (enemies.some(enemy => enemy.alive && (enemy.level ?? 0) === z && enemy.x === x && enemy.y === y)) continue
      if (separatedKeys.has(keyXY(x, y))) secludedSafeTiles.push({x, y})
      else safeTiles.push({x, y})
    }
    if (!safeTiles.length && !secludedSafeTiles.length) continue

    const patrolCfg = cfg.corridorPatrols || {}
    const patrolRange = Array.isArray(patrolCfg.countRange) ? patrolCfg.countRange : [1, 4]
    const patrolMin = Math.max(1, Math.floor(patrolRange[0] ?? 1))
    const patrolMax = Math.max(patrolMin, Math.floor(patrolRange[1] ?? patrolMin))
    const patrolCount = randInt(patrolMin, patrolMax)
    const patrolPool = eligible.filter(tmpl => tmpl.humanoid && tmpl.family !== 'undead' &&
      !(tmpl.abilities || []).some(ability => ability === 'fly' || ability === 'ethereal'))
    const cheapestPatrolCost = patrolPool.length
      ? Math.min(...patrolPool.map(tmpl => Math.max(1, tmpl.tier))) : 0
    const patrolReserveCost = patrolCount * cheapestPatrolCost

    let threatBudget = Math.max(1, Math.round(
      walkableTiles.length / Math.max(1, cfg.baseTilesPerEnemy ?? 75) *
      Math.pow(1 + densityGrowth, floorIndex)
    ))

    const dominantPool = families.filter(family => family.commonMembers.length)
    const requestedFamilies = randInt(cfg.dominantFamilyCountRange?.[0] ?? 2, cfg.dominantFamilyCountRange?.[1] ?? 4)
    let dominant = weightedWithoutReplacement(dominantPool, Math.min(requestedFamilies, dominantPool.length), family =>
      family.weight * family.commonMembers.reduce((sum, tmpl) => sum + Math.max(0.0001, tmpl.rarity ?? 1), 0))
    if (!dominant.length) continue

    const vaults = Array.isArray(level.vaults) ? level.vaults : []
    const needsShooterFamily = vaults.some(vault => (vault.roles?.backline || 0) > 0 && (vault.slots?.backline || []).length)
    const shooterFamilies = dominantPool.filter(family => family.commonMembers.some(isShooterTemplate))
    if (needsShooterFamily && shooterFamilies.length && !dominant.some(family => family.commonMembers.some(isShooterTemplate))) {
      const shooterFamily = pickWeighted(shooterFamilies, family => Math.max(0.0001, family.weight))
      if (dominant.length >= Math.max(1, requestedFamilies)) dominant[dominant.length - 1] = shooterFamily
      else dominant.push(shooterFamily)
      dominant = [...new Map(dominant.map(family => [family.id, family])).values()]
    }

    level.encounterFamilies = dominant.map(family => family.id)
    if (descriptor) descriptor.encounterFamilies = level.encounterFamilies.slice()

    // Avoid an outsider-only pool: it can contain almost exclusively rare
    // species when all ordinary families are represented on this floor.
    // Every ambient roll compares rarity against the full eligible pool.
    const roamerPool = eligible
    const championFamily = pickWeighted(dominant, family => Math.max(0.0001, family.weight))
    const championTemplate = chooseMember(championFamily, 'champion') || championFamily.commonMembers[0]
    // Every Dwarven Ruins floor guarantees one Cabalist-prefixed humanoid.
    // Prefer a humanoid from a dominant family but fall back to any eligible
    // common humanoid, so a floor without a humanoid-themed family still
    // receives its Cabalist.
    const dominantHumanoids = dominant.flatMap(family => family.commonMembers.filter(tmpl => tmpl.humanoid))
    const ruinHumanoids = eligible.filter(tmpl => tmpl.humanoid &&
      (tmpl.rarity ?? 1) > (cfg.dominantRarityCutoff ?? 0.1))
    const cabalistPool = packageId === 'dwarvenRuins'
      ? (dominantHumanoids.length ? dominantHumanoids : ruinHumanoids) : []
    const guaranteedCabalistTemplate = cabalistPool.length
      ? pickWeighted(cabalistPool, tmpl => Math.max(0.0001, tmpl.rarity ?? 1)) : null
    const guaranteedCabalistCost = guaranteedCabalistTemplate
      ? Math.max(1, guaranteedCabalistTemplate.tier) : 0
    const cheapestDominant = dominant.reduce((sum, family) => sum + Math.min(...family.commonMembers.map(tmpl => Math.max(1, tmpl.tier))), 0)
    const cheapestRoamer = Math.min(...roamerPool.map(tmpl => Math.max(1, tmpl.tier)))
    const guaranteedShooterCost = needsShooterFamily && shooterFamilies.length
      ? Math.min(...shooterFamilies.flatMap(family => family.commonMembers.filter(isShooterTemplate).map(tmpl => Math.max(1, tmpl.tier))))
      : 0
    // Shooter density is a real staffing requirement in *all* barred Prisons,
    // not a 65% chance for only one cell guard. Fund it before allocating
    // ambient enemies so gallery and normal Prison quotas cannot be crowded out.
    const shooterTilesPerEnemy = Math.max(1, Math.floor(packageCfg.rooms?.prisonGeneration?.shooterTilesPerEnemy ?? 6))
    const ordinaryPrisonRooms = rooms.filter(r => r.archetype === 'Prison' && !r.gallery && r.prisonCellRegion)
    const prisonShootersRequired = new Map(ordinaryPrisonRooms.map(room => [room.id,
      Math.ceil(dwarvenPrisonCellPoints(room).filter(p => level.map[p.y]?.[p.x] === 'marble').length / shooterTilesPerEnemy)]))
    const shooterTemplates = ['Goblin','Kobold'].map(name => ENEMY_TEMPLATE_BY_NAME[name])
      .filter(t => isShooterTemplate(t) && naturalSpawnEligible(t))
      .sort((a,b) => Math.max(1,a.tier)-Math.max(1,b.tier) || a.name.localeCompare(b.name))
    const cheapestShooter = shooterTemplates.length ? Math.max(1,shooterTemplates[0].tier) : Infinity
    const galleryShooterCount = rooms.filter(r => r.gallery).reduce((sum,r)=>sum+r.gallery.shooterSpots.flat().length,0)
    const reservedShooterCount = galleryShooterCount + [...prisonShootersRequired.values()].reduce((a,b)=>a+b,0)
    // Prison guards do not consume the minimum non-prison encounters: the
    // final throne guard, champion escort, and corridor roamers remain real.
    const throneReserveCost = floorIndex === ruins.length-1
      ? 5 * Math.max(...dominant.map(f => Math.min(...f.commonMembers.map(t=>Math.max(1,t.tier))))) : 0
    const championReserveCost = Math.max(1, championTemplate.tier) * 2 * championCount
    const ambientReserveCost = Math.max(10, cheapestDominant + cheapestRoamer + 4)
    threatBudget = Math.max(threatBudget,
      championReserveCost + cheapestDominant + cheapestRoamer + guaranteedShooterCost + patrolReserveCost + guaranteedCabalistCost,
      reservedShooterCount * cheapestShooter + championReserveCost + throneReserveCost + ambientReserveCost + patrolReserveCost + guaranteedCabalistCost)
    if (!Number.isFinite(threatBudget)) {
      for (const room of ordinaryPrisonRooms) room.prisonPopulationFailed = true
      continue
    }

    const spawned = []
    const spawnedFamilies = new Set()
    const usedPositions = new Set()
    const safeSet = new Set(safeTiles.map(p => keyXY(p.x, p.y)))
    const galleryRooms = rooms.filter(room => !!room.gallery)
    // A barred room is a gang territory: all its guards are Goblins or all
    // Kobolds. Choose the species once per room, before staffing both bays.
    const guardSpecies = new Map([...galleryRooms,...ordinaryPrisonRooms].map(room =>
      [room.id, chance(0.25) ? 'Kobold' : 'Goblin']))
    const inGallery = p => galleryRooms.some(room => p.x > room.x && p.x < room.x+room.w-1 &&
      p.y > room.y && p.y < room.y+room.h-1)
    const inOrdinaryCell = p => ordinaryPrisonRooms.some(room => {
      const c = room.prisonCellRegion
      return p.x >= c.x1 && p.x <= c.x2 && p.y >= c.y1 && p.y <= c.y2
    })
    // Other encounters never occupy the gallery aisle or shooter cells;
    // guaranteed shooters are positioned explicitly before ambient population.
    for (const p of safeTiles) if (inGallery(p)) safeSet.delete(keyXY(p.x,p.y))
    const isSpaced = (p, tactical = false) => spawned.every(s =>
      Math.max(Math.abs(s.x - p.x), Math.abs(s.y - p.y)) >= (tactical ? tacticalMinSpacing : minSpacing))
    const validSpot = (p, tactical = false) => !!p && safeSet.has(keyXY(p.x, p.y)) &&
      !usedPositions.has(keyXY(p.x, p.y)) && isSpaced(p, tactical)
    const claimSpot = (p) => {
      usedPositions.add(keyXY(p.x, p.y))
      spawned.push({x:p.x, y:p.y})
      return {x:p.x, y:p.y}
    }
    const takeRoleSpot = (room, role, required = false) => {
      for (const p of room?.tacticalSlots?.[role] || []) if (validSpot(p, true)) return claimSpot(p)
      if (required) {
        for (const p of room?.tacticalSlots?.[role] || [])
          if (safeSet.has(keyXY(p.x, p.y)) && !usedPositions.has(keyXY(p.x, p.y))) return claimSpot(p)
        const fallback = safeTiles.find(p => !usedPositions.has(keyXY(p.x, p.y)) && !inOrdinaryCell(p) &&
          p.x > room.x && p.x < room.x + room.w - 1 && p.y > room.y && p.y < room.y + room.h - 1)
        if (fallback) return claimSpot(fallback)
      }
      return null
    }
    const takeSpot = (room = null, far = false, tactical = false) => {
      let candidates = safeTiles.filter(p => validSpot(p, tactical))
      candidates = candidates.filter(p => !inOrdinaryCell(p))
      if (room) {
        const inside = candidates.filter(p => p.x > room.x && p.x < room.x + room.w - 1 && p.y > room.y && p.y < room.y + room.h - 1)
        if (inside.length) candidates = inside
      }
      if (!candidates.length) return null
      if (far && entrances[0]) {
        const maxD = Math.max(...candidates.map(p => Math.max(Math.abs(p.x - entrances[0].x), Math.abs(p.y - entrances[0].y))))
        const remoteBand = Math.max(0, Math.floor(cfg.remoteCandidateBand ?? 4))
        const remote = candidates.filter(p => Math.max(Math.abs(p.x - entrances[0].x), Math.abs(p.y - entrances[0].y)) >= maxD - remoteBand)
        if (remote.length) candidates = remote
      }
      return claimSpot(pick(candidates))
    }

    // Do not override wandering for tactical roles: addEnemy applies each
    // species mode and home radius, including underground far -> roam.
    const spawnTemplate = (tmpl, spot, prefix = null, role = 'any', familyId = null, roomId = null, vaultId = null, bodyguard = false) => {
      if (!spot || !naturalSpawnEligible(tmpl)) return false
      if (separatedKeys.has(keyXY(spot.x, spot.y)) &&
          tmpl.family !== 'undead' && tmpl.family !== 'construct') return false
      const enemy = {
        name: tmpl.name,
        baseName: tmpl.name,
        tier: tmpl.tier,
        level: z,
        levelKind: 'chain',
        caveIndex: -1,
        hp: tmpl.hp,
        maxHp: tmpl.hp,
        atk: tmpl.atk,
        def: tmpl.def,
        spd: tmpl.spd,
        grace: tmpl.grace,
        abilities: [...tmpl.abilities],
        humanoid: !!tmpl.humanoid,
        aggro: tmpl.aggro ?? AGGRO_RANGE,
        x: spot.x,
        y: spot.y,
        homeX: spot.x,
        homeY: spot.y,
        homeTileType: level.map[spot.y][spot.x],
        alive: true,
        prefix: null,
        equipment: null,
        dungeonRole: role,
        encounterFamily: familyId,
        dungeonRoomId: roomId,
        dungeonVaultId: vaultId
      }
      if (role === 'backline' || role === 'galleryBackline' || role === 'prisonShooter') {
        const ability = shooterAbility(tmpl)
        if (ability) {
          enemy.shooterAbility = ability
          enemy.shotsRemaining = RANGED_CONFIG.startingShots
        }
      } else if (role === 'frontline' || role === 'group') {
        enemy.shooterAbility = null
        enemy.shotsRemaining = 0
      }
      // All ordinary roles use the same equipment preparation, with the
      // actual ranged role and selected prefix known before the gear rolls.
      if (!prefix && !bodyguard) {
        const prefixChance = Math.min(cfg.prefixChanceCap ?? 1, (cfg.prefixBaseChance ?? 0) + floorIndex * (cfg.prefixGrowthPerFloor ?? 0))
        const prefixNames = enemyPrefixNames(tmpl)
        if (prefixNames.length && chance(prefixChance)) prefix = pick(prefixNames)
      }
      // Guards behind prison bars keep their humanoid HP scaling and prefix
      // chances, but their equipment rolls are discarded: they never wear gear.
      if (role === 'galleryBackline' || role === 'prisonShooter') enemy.gearless = true
      prepareEnemyEquipment(enemy, prefix)
      if (prefix) {
        enemy.prefix = prefix
        enemy.prefixBase = prefixBaseStats(enemy)
        applyEnemyPrefix(enemy, prefix)
        enemy.name = prefix + ' ' + enemy.name
      }
      addEnemy(enemy)
      if (familyId) spawnedFamilies.add(familyId)
      if (!bodyguard && enemy.prefix) spawnBodyguards(enemy, tmpl, familyId, roomId, vaultId)
      return enemy
    }

    let spent = 0
    const spawnBodyguards = (leader, tmpl, familyId, roomId, vaultId) => {
      // The throne Lich is a unique guardian: a same-species bodyguard could
      // stand just as close to the throne or chest and fail that invariant.
      if (leader.dungeonRole === 'throneLich') return 0
      const bgCfg = cfg.bodyguards || {}
      const isChampion = leader.prefix === 'Champion'
      const chanceValue = Number(isChampion
        ? (bgCfg.championExtraChance ?? 0)
        : (bgCfg.prefixedChance ?? 0))
      const range = isChampion ? bgCfg.championExtraCountRange : bgCfg.prefixedCountRange
      const radius = Math.max(1, Math.floor(bgCfg.radius ?? 3))
      const cost = Math.max(1, tmpl.tier)
      const room = roomId ? roomById.get(roomId) : null
      const inRoom = p => !room || (p.x > room.x && p.x < room.x + room.w - 1 &&
        p.y > room.y && p.y < room.y + room.h - 1)
      return spawnBodyguardGroup(leader, tmpl, {
        chanceValue,
        countRange: range,
        nearbySpots: () => {
          let candidates = safeTiles.filter(p => validSpot(p, true) &&
            !inOrdinaryCell(p) &&
            Math.max(Math.abs(p.x - leader.x), Math.abs(p.y - leader.y)) <= radius)
          if (room) {
            const inside = candidates.filter(inRoom)
            if (inside.length) candidates = inside
          }
          return candidates
        },
        spawnMember: spot => {
          if (spent + Math.max(1, tmpl.tier) + cost > threatBudget) return false
          const guard = spawnTemplate(tmpl, claimSpot(spot), null,
            'group', familyId, roomId, vaultId, true)
          if (!guard) return false
          spent += cost
          return true
        }
      })
    }
    const corridorClearance = Math.max(0, Math.floor(cfg.corridorDoorClearance ?? 2))
    const doorwayLeaves = rooms.flatMap(room => (room.doorways || []).flat())
    const corridorSites = safeTiles.filter(p =>
      !rooms.some(room => p.x >= room.x && p.x < room.x + room.w &&
        p.y >= room.y && p.y < room.y + room.h) &&
      !doorwayLeaves.some(leaf => Math.max(Math.abs(leaf.x-p.x), Math.abs(leaf.y-p.y)) <= corridorClearance))
    // Dedicated humanoid corridor patrols are funded before room encounters
    // so every floor gets its rolled 1-4 guards. Each walks a stored
    // two-point route while idle and resumes after combat from its current tile.
    const patrolMinDistance = Math.max(1, Math.floor(patrolCfg.minDistance ?? 6))
    for (let n = 0; n < patrolCount && patrolPool.length; n++) {
      const affordable = patrolPool.filter(tmpl => Math.max(1, tmpl.tier) <= threatBudget - spent)
      if (!affordable.length) break
      const starts = corridorSites.filter(p => validSpot(p))
      if (!starts.length) break
      const tmpl = pickWeighted(affordable, candidate => Math.max(0.0001, candidate.rarity ?? 1))
      const start = pick(starts)
      const far = corridorSites.filter(p => Math.max(Math.abs(p.x - start.x), Math.abs(p.y - start.y)) >= patrolMinDistance)
      const end = pick(far.length ? far : corridorSites)
      const guard = spawnTemplate(tmpl, claimSpot(start), null, 'corridorPatrol', null, null, null)
      if (!guard) break
      guard.wander = 'patrol'
      guard.patrolPoints = [{x:start.x, y:start.y}, {x:end.x, y:end.y}]
      guard.patrolGoal = 1
      guard.patrolPath = null
      // Keep the turnaround tile clear for the patrol rather than letting a
      // random roamer permanently block its destination.
      usedPositions.add(keyXY(end.x, end.y))
      spent += Math.max(1, tmpl.tier)
    }
    // One real shooter for each six usable bay tiles. They are funded FIRST,
    // before the ordinary floor population; never place decorative stand-ins.
    for (const room of galleryRooms) {
      const pool = shooterTemplates.filter(t => t.name === guardSpecies.get(room.id))
      if (!pool.length) {room.galleryPopulationFailed = true;continue}
      for (let side=0;side<2;side++) for (const spot of room.gallery.shooterSpots[side]) {
        const tmpl = pool.find(t => Math.max(1,t.tier) <= threatBudget-spent)
        if (!tmpl || level.map[spot.y]?.[spot.x] !== 'marble' || usedPositions.has(keyXY(spot.x,spot.y)))
          {room.galleryPopulationFailed = true;break}
        const enemy = spawnTemplate(tmpl,claimSpot(spot),null,'galleryBackline',null,room.id,null)
        if (!enemy || !enemyIsShooter(enemy)) {room.galleryPopulationFailed = true;break}
        enemy.dungeonRole = `gallery${side}`
        spent += Math.max(1,tmpl.tier)
      }
    }
    // This bonus threat is in the unbarred three-wide aisle, never in the
    // shooter bays. It leaves the guaranteed ranged staffing unchanged.
    const crossfireCfg = packageCfg.rooms?.prisonGeneration?.crossfire || {}
    const spiderTemplate = ENEMY_TEMPLATE_BY_NAME['Giant Spider']
    for (const room of galleryRooms) {
      if (!spiderTemplate || !chance(crossfireCfg.giantSpiderChance ?? 0)) continue
      const possible = room.gallery.aisle.filter(p => level.map[p.y]?.[p.x] === 'marble' &&
        !usedPositions.has(keyXY(p.x,p.y)) &&
        DungeonTraps.safeSpawn(p.x,p.y,z) &&
        !groundItems.some(g => g.level === z && g.x === p.x && g.y === p.y) &&
        room.gallery.alarmTiles.every(a => a.x !== p.x || a.y !== p.y) &&
        Math.max(Math.abs(p.x-room.gallery.chest.x),Math.abs(p.y-room.gallery.chest.y)) >= 3)
      if (!possible.length) continue
      spawnTemplate(spiderTemplate,claimSpot(pick(possible)),null,'gallerySpider',null,room.id)
    }
    // Mandatory ordinary Prison archers spawn BEFORE other organized fights.
    // Distribute them across cell depth, with clear lines through the bars.
    for (const room of ordinaryPrisonRooms) {
      const needed = prisonShootersRequired.get(room.id) || 0
      const cell = room.prisonCellRegion
      const inside = p => p.x >= cell.x1 && p.x <= cell.x2 && p.y >= cell.y1 && p.y <= cell.y2
      const door = room.prisonCellDoorCandidate
      // Prison bays are physically separated by bars; they can staff a cell
      // slightly nearer a stair than ambient roamers without occupying its
      // 3x3 safe landing. This exception is limited to locked cell geometry.
      const candidates = dwarvenPrisonCellPoints(room).filter(p =>
        level.map[p.y]?.[p.x] === 'marble' &&
        entrances.every(e=>Math.max(Math.abs(p.x-e.x),Math.abs(p.y-e.y))>1) &&
        !groundItems.some(g=>g.level===z && g.x===p.x && g.y===p.y) &&
        DungeonTraps.safeSpawn(p.x,p.y,z))
      let placed = 0
      while (placed < needed) {
        const available = candidates.filter(p => !usedPositions.has(keyXY(p.x,p.y)) && isSpaced(p,true))
        if (!available.length || !shooterTemplates.length) { room.prisonPopulationFailed = true; break }
        // Pick the farthest still-available position from the previous guards;
        // ties prefer a shorter path through the cell's actual barred divider.
        available.sort((a,b)=>{
          const distance=p => spawned.filter(e=>inside(e)).length ?
            Math.min(...spawned.filter(e=>inside(e)).map(e=>Math.max(Math.abs(e.x-p.x),Math.abs(e.y-p.y)))) : 0
          return Number(dungeonClearProjectileLine(level.map,b,door))-Number(dungeonClearProjectileLine(level.map,a,door)) ||
            distance(b)-distance(a) ||
            (Math.abs(a.x-door.x)+Math.abs(a.y-door.y))-(Math.abs(b.x-door.x)+Math.abs(b.y-door.y)) ||
            a.y-b.y || a.x-b.x
        })
        const tmpl = shooterTemplates.find(t => t.name === guardSpecies.get(room.id) &&
          Math.max(1,t.tier) <= threatBudget-spent)
        if (!tmpl) { room.prisonPopulationFailed = true; break }
        const spot = claimSpot(available[0])
        const enemy = spawnTemplate(tmpl,spot,null,'prisonShooter',null,room.id,null)
        if (!enemy || !enemyIsShooter(enemy)) { room.prisonPopulationFailed = true; break }
        enemy.dungeonRole = 'prisonShooter'
        spent += Math.max(1,tmpl.tier)
        placed++
      }
    }
    // The only inhabitants of cells are their designated same-species guards.
    // Other encounters, including Giant Spiders, belong outside the bars.
    for (const p of safeTiles) if (inOrdinaryCell(p)) safeSet.delete(keyXY(p.x,p.y))
    const organizedBudget = Math.max(spent + throneReserveCost,
      Math.max(1, Math.floor(threatBudget * Math.min(1, Math.max(0, cfg.dominantFamilyShare ?? 0.82)))))
    const nonEntranceRooms = rooms.filter(room => !room.stairRoom)
    const ordinaryEncounterRooms = nonEntranceRooms.filter(room => !room.landmark && !room.gallery)
    if (packageId === 'dwarvenRuins' && guaranteedCabalistTemplate) {
      const cabalistRooms = ordinaryEncounterRooms.length ? ordinaryEncounterRooms : nonEntranceRooms
      let cabalistEnemy = null
      const roomCount = Math.max(1, cabalistRooms.length)
      for (let attempt = 0; attempt < roomCount && !cabalistEnemy; attempt++) {
        const room = cabalistRooms.length
          ? cabalistRooms[(floorIndex + attempt) % cabalistRooms.length] : null
        const spot = takeRoleSpot(room, 'any') || takeRoleSpot(room, 'frontline') ||
          takeSpot(room, false, true) || takeSpot(room)
        if (!spot) continue
        cabalistEnemy = spawnTemplate(guaranteedCabalistTemplate, spot, 'Cabalist',
          'cabalist', null, room?.id || null, null)
      }
      if (!cabalistEnemy) {
        const spot = takeSpot(null, true, true) || takeSpot()
        if (spot) cabalistEnemy = spawnTemplate(guaranteedCabalistTemplate, spot, 'Cabalist',
          'cabalist', null, null, null)
      }
      if (cabalistEnemy) spent += guaranteedCabalistCost
    }
    const farthestRoom = ordinaryEncounterRooms.length && entrances[0]
      ? ordinaryEncounterRooms.reduce((best, room) => {
          const d = Math.max(Math.abs(room.cx - entrances[0].x), Math.abs(room.cy - entrances[0].y))
          return !best || d > best.d ? {room, d} : best
        }, null)?.room
      : null
    const artifactVault = vaults.find(vault => vault.artifactReserved)
    const championVault = vaults.find(vault => (vault.roles?.champion || 0) > 0) || artifactVault || null
    const keyCarrierPlan = level.progressionKey?.mode === 'championCarrier' ? level.progressionKey : null
    const keyCarrierRoom = keyCarrierPlan ? roomById.get(keyCarrierPlan.targetRoomId) || null : null
    const throneRoom = packageId === 'dwarvenRuins' && floorIndex === ruins.length-1
      ? rooms.find(room => room.landmark === 'throneHall') || null : null
    if (throneRoom) {
      const chest = groundItems.find(item => item.level === z && item.royalThroneChest)
      if (!chest) continue
      const throne = level.landmarks.find(landmark => landmark.roomId === throneRoom.id)?.thronePosition
      if (!throne) continue
      const distance = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
      const innerDistance = p => Math.min(distance(p,chest),distance(p,throne))
      const tacticalKeys = new Set(Object.values(throneRoom.tacticalSlots || {}).flat()
        .map(p => keyXY(p.x,p.y)))
      const hallTiles = safeTiles.filter(p => p.x > throneRoom.x &&
        p.x < throneRoom.x+throneRoom.w-1 && p.y > throneRoom.y &&
        p.y < throneRoom.y+throneRoom.h-1 && !tacticalKeys.has(keyXY(p.x,p.y)))
      const lichSpot = hallTiles.filter(p => distance(p,chest)>0 && validSpot(p,true))
        .sort((a,b) => innerDistance(a)-innerDistance(b) ||
          distance(a,chest)-distance(b,chest) ||
          (Math.abs(a.x-chest.x)+Math.abs(a.y-chest.y))-
          (Math.abs(b.x-chest.x)+Math.abs(b.y-chest.y)) || a.y-b.y || a.x-b.x)[0]
      const surfaceLich = enemies.findIndex(enemy => isSurfaceEnemy(enemy) && enemy.baseName === 'Lich')
      const guardian = surfaceLich >= 0 && lichSpot &&
        spawnTemplate(ENEMY_TEMPLATE_BY_NAME.Lich,claimSpot(lichSpot),null,'throneLich',null,throneRoom.id,null)
      if (guardian) {
        guardian.carriedDungeonKey = {kind:'dwarvenkey',keyId:dwarvenDungeonLockId(z,'door',[treasury.door])}
        const [relocated] = enemies.splice(surfaceLich,1)
        occupied.delete(keyXY(relocated.x,relocated.y))
        // Keep the closest part of the hall for the Lich when other groups spawn.
        for (const p of dwarvenRoomInterior(throneRoom))
          if (innerDistance(p) <= innerDistance(lichSpot)) safeSet.delete(keyXY(p.x,p.y))
      }
      // This is the final-floor defensive encounter, not a bonus population.
      // Favor a family with a ranged member when one is already selected, but
      // never force a ranged species into a non-shooter family.
      const shooterDominant = dominant.filter(family => family.commonMembers.some(isShooterTemplate))
      const throneFamily = pickWeighted(shooterDominant.length ? shooterDominant : dominant,
        family => Math.max(0.0001,family.weight))
      throneRoom.encounterFamily = throneFamily.id
      const roles = ['frontline','group','frontline','group',...(shooterDominant.length ? ['backline'] : [])]
      for (const role of roles) {
        const template = chooseMember(throneFamily,role)
        if (!template) continue
        const cost = Math.max(1,template.tier)
        if (spent+cost > organizedBudget) break
        const spot = takeRoleSpot(throneRoom,role)
        if (!spot) continue
        if (spawnTemplate(template,spot,null,role,throneFamily.id,throneRoom.id,null)) spent += cost
      }
      // Royal guards are an explicit additional encounter, not a hidden tax
      // on ordinary room/corridor populations or an extra Champion. Selecting
      // only eligible common tier-4 species preserves the rarity exclusion.
      const royalCfg = packageCfg.landmarks?.throneHall?.royalTreasury || {}
      const royalPool = eligible.filter(tmpl => tmpl.tier === 4 &&
        (tmpl.rarity ?? 1) > (cfg.dominantRarityCutoff ?? .1))
      if (!royalPool.length) continue // Final validator will reject and retry this populated world
      const guardCount = randInt(royalCfg.guardCountRange?.[0] ?? 2, royalCfg.guardCountRange?.[1] ?? 3)
      const candidates = hallTiles.filter(p => distance(p,chest) >= 2)
        .sort((a,b) => {
          const da=Math.max(Math.abs(a.x-chest.x),Math.abs(a.y-chest.y))
          const db=Math.max(Math.abs(b.x-chest.x),Math.abs(b.y-chest.y))
          return da-db || a.y-b.y || a.x-b.x
        })
      for (let n=0;n<guardCount;n++) {
        const spot = candidates.find(p => validSpot(p,true))
        if (!spot) break // Too few guards is rejected by final population validation
        const tmpl = pickWeighted(royalPool, template => Math.max(.0001,template.rarity ?? 1))
        const claimed = claimSpot(spot)
        spawnTemplate(tmpl,claimed,null,'royalGuard',null,throneRoom.id,null)
      }

    }
    // Vaults spend their most tactical slots first. A backline slot is not a
    // cosmetic label: where the selected family has a ranged-capable member,
    // that spawn is forced to be a shooter and therefore starts with ammo.
    let vaultFamilyCursor = 0
    for (const vault of vaults) {
      const room = roomById.get(vault.roomId)
      if (!room) continue
      let familyChoices = dominant
      if ((vault.roles?.backline || 0) > 0) {
        const shooterDominant = dominant.filter(family => family.commonMembers.some(isShooterTemplate))
        if (shooterDominant.length) familyChoices = shooterDominant
      }
      const family = familyChoices[vaultFamilyCursor++ % familyChoices.length]
      vault.encounterFamily = family.id
      room.encounterFamily = family.id
      for (const role of ['backline', 'frontline', 'group', 'any']) {
        const slots = room.tacticalSlots?.[role] || []
        const requested = Math.min(Number(vault.roles?.[role] || 0), slots.length)
        for (let n = 0; n < requested; n++) {
          const tmpl = chooseMember(family, role)
          if (!tmpl) continue
          const cost = Math.max(1, tmpl.tier)
          if (spent + cost > organizedBudget && !(role === 'backline' && n === 0)) break
          const spot = takeRoleSpot(room, role, role === 'backline' && n === 0)
          if (!spot) break
          if (spawnTemplate(tmpl, spot, null, role, family.id, room.id, vault.id)) spent += cost
        }
      }
    }

    for (let championIndex = 0; championIndex < championCount; championIndex++) {
      const family = championIndex === 0
        ? championFamily
        : pickWeighted(dominant, candidate => Math.max(0.0001, candidate.weight))
      let tmpl = chooseMember(family, 'champion') || family.commonMembers[0]
      // Progression keys must never be carried into impassable terrain.
      // Ethereal champions can phase into walls before the player kills them.
      if (championIndex === 0 && keyCarrierPlan && tmpl?.abilities?.includes('ethereal')) {
        tmpl = (family.commonMembers || []).find(member => !member.abilities?.includes('ethereal')) ||
          eligible.find(member => (member.rarity ?? 1) > (cfg.dominantRarityCutoff ?? 0.1) &&
            !member.abilities?.includes('ethereal')) || null
      }
      const championRoom = championIndex === 0
        ? (keyCarrierRoom || throneRoom || roomById.get(championVault?.roomId) || farthestRoom)
        : (nonEntranceRooms[championIndex % Math.max(1, nonEntranceRooms.length)] || farthestRoom)
      const championRoomVault = vaults.find(vault => vault.roomId === championRoom?.id) || null
      const vaultId = championIndex === 0
        ? (championRoom?.landmark ? null : championRoomVault?.id || championVault?.id || null) : null
      const championSpot = takeRoleSpot(championRoom, 'champion') || takeRoleSpot(championRoom, 'group') ||
        takeRoleSpot(championRoom, 'frontline') || takeRoleSpot(championRoom, 'any') ||
        takeSpot(championRoom, true, true) || takeSpot(null, true)
      if (!championSpot) continue
      const championEnemy = spawnTemplate(tmpl, championSpot, 'Champion', 'champion', family.id,
        championRoom?.id || null, vaultId)
      if (!championEnemy) continue
      if (championIndex === 0 && keyCarrierPlan) {
        const keyItemKind = packageCfg.progressionKeys?.itemKind || hooks.progressionKeyItemKind || 'dungeonkey'
        championEnemy.carriedDungeonKey = {kind:keyItemKind,keyId:keyCarrierPlan.keyId,progressionKey:true}
      }
      spent += Math.max(1, tmpl.tier)
      const escortSpot = takeRoleSpot(championRoom, 'group') || takeRoleSpot(championRoom, 'frontline') ||
        takeSpot(championRoom, false, true) || takeSpot(null, false, true) || takeSpot()
      if (escortSpot && spawnTemplate(tmpl, escortSpot, null, 'group', family.id,
        championRoom?.id || null, vaultId, true)) spent += Math.max(1, tmpl.tier)
    }

    // Make every selected family visible even if the tactical vaults happened
    // to consume the whole first budget slice with another family.
    let roomCursor = 0
    for (const family of dominant) {
      if (spawnedFamilies.has(family.id)) continue
      const room = ordinaryEncounterRooms.length ? ordinaryEncounterRooms[roomCursor++ % ordinaryEncounterRooms.length] : null
      const tmpl = chooseMember(family, room?.archetype === 'Barracks' ? 'group' : 'any')
      const spot = takeRoleSpot(room, 'group') || takeRoleSpot(room, 'any') || takeSpot(room, false, true)
      if (!tmpl || !spot) continue
      if (spawnTemplate(tmpl, spot, null, 'group', family.id, room?.id || null, null)) spent += Math.max(1, tmpl.tier)
    }

    // Procedural rooms use the same role geometry as authored vaults. Room
    // archetype changes how much of the remaining floor budget it receives.
    const roomDefs = packageCfg.rooms?.archetypes || {}
    const ordinaryRooms = nonEntranceRooms.filter(room => !room.vaultType && !room.landmark && !room.gallery)
    for (const room of ordinaryRooms) {
      if (spent >= organizedBudget) break
      const family = dominant[roomCursor++ % dominant.length]
      room.encounterFamily = family.id
      const multiplier = Math.max(0.5, Number(roomDefs[room.archetype]?.encounterMultiplier ?? 1))
      const target = Math.max(1, Math.min(4, Math.round(multiplier * 2)))
      const configuredRoleOrder = roomDefs[room.archetype]?.tacticalRoleOrder
      const roleOrder = Array.isArray(configuredRoleOrder) && configuredRoleOrder.length
        ? configuredRoleOrder
        : ['group','any','frontline']
      for (let n = 0; n < target && spent < organizedBudget; n++) {
        const role = roleOrder[n % roleOrder.length]
        const tmpl = chooseMember(family, role)
        const cost = tmpl ? Math.max(1, tmpl.tier) : Infinity
        if (!tmpl || spent + cost > organizedBudget) break
        const spot = takeRoleSpot(room, role) || takeSpot(room, false, true)
        if (!spot) break
        if (spawnTemplate(tmpl, spot, null, role, family.id, room.id, null)) spent += cost
      }
    }

    // Reserve some of the increased population for actual corridors. Room
    // encounter slots and ambient roamers otherwise absorb nearly every spawn,
    // leaving long passages empty even when the floor has ample walkable area.
    // Candidate order comes from the stable row-major safeTiles scan; only the
    // seeded dungeon RNG chooses the species and a final position.
    const corridorShare = Math.max(0, Math.min(0.5,
      (cfg.corridorBudgetShare ?? 0) + floorIndex * (cfg.corridorBudgetGrowthPerFloor ?? 0)))
    const corridorTarget = Math.round(threatBudget * corridorShare)
    // Corridors are unthemed wandering encounters, like ambient roamers.
    // Select globally so 0.02 retains its weight relative to all other
    // eligible species, including those outside the selected room families.
    const corridorPool = roamerPool
    let corridorSpent = 0, corridorAttempts = 0
    while (corridorSpent < corridorTarget && spent < threatBudget && corridorAttempts++ < 100) {
      const affordable = corridorPool.filter(tmpl => naturalSpawnEligible(tmpl) && Math.max(1, tmpl.tier) <= threatBudget - spent)
      if (!affordable.length) break
      const candidates = corridorSites.filter(p => validSpot(p))
      if (!candidates.length) break
      const tmpl = pickWeighted(affordable, candidate => Math.max(0.0001, candidate.rarity ?? 1))
      const spot = claimSpot(pick(candidates))
      if (spawnTemplate(tmpl, spot, null, 'corridor', null, null, null)) {
        const cost = Math.max(1, tmpl.tier)
        spent += cost
        corridorSpent += cost
      }
    }

    // Ambient roamers remain the broad-pool exception for family selection,
    // but all encounter roles now share normal species wandering behavior.
    let guard = 0
    while (spent < threatBudget && guard++ < 100) {
      const affordable = roamerPool.filter(tmpl => naturalSpawnEligible(tmpl) && Math.max(1, tmpl.tier) <= threatBudget - spent)
      if (!affordable.length) break
      const tmpl = pickWeighted(affordable, t => Math.max(0.0001, t.rarity ?? 1))
      const spot = takeSpot(null)
      if (!spot) break
      if (spawnTemplate(tmpl, spot, null, 'roamer', null, null, null)) spent += Math.max(1, tmpl.tier)
    }

    // Areas originally cut off from the stairs and later joined by our carved
    // rubble tunnels never use the ordinary living encounter pool. Spawn only
    // undead or construct templates there, using a separate small budget.
    const secludedFamilies = new Set(['undead', 'construct'])
    const secludedEligible = eligible.filter(tmpl =>
      secludedFamilies.has(tmpl.family) && naturalSpawnEligible(tmpl))
    if (secludedEligible.length && secludedSafeTiles.length) {
      const secludedSet = new Set(secludedSafeTiles.map(p => keyXY(p.x, p.y)))
      const validSecludedSpot = p => secludedSet.has(keyXY(p.x, p.y)) &&
        !usedPositions.has(keyXY(p.x, p.y)) && isSpaced(p)
      const secludedBudget = Math.max(1, Math.round(secludedSafeTiles.length /
        Math.max(1, cfg.baseTilesPerEnemy ?? 75) * Math.pow(1 + densityGrowth, floorIndex)))
      let secludedSpent = 0, secludedGuard = 0
      while (secludedSpent < secludedBudget && secludedGuard++ < 100) {
        const areas = separatedAreas.map(cells => cells.filter(validSecludedSpot))
          .filter(cells => cells.length)
        if (!areas.length) break
        const affordable = secludedEligible.filter(tmpl =>
          Math.max(1, tmpl.tier) <= secludedBudget - secludedSpent)
        if (!affordable.length) break
        const tmpl = pickWeighted(affordable, t => Math.max(0.0001, t.rarity ?? 1))
        const spot = pick(pick(areas))
        claimSpot(spot)
        if (spawnTemplate(tmpl, spot, null, 'secluded', null, null, null))
          secludedSpent += Math.max(1, tmpl.tier)
      }
    }
    // Natural noisy species are common, but family selection does not
    // mathematically guarantee one on shallow floors. Top up only when the
    // finished floor has no noisy monster at all.
    if (packageId === 'dwarvenRuins' &&
        !enemies.some(enemy => enemy.alive && (enemy.level ?? 0) === z &&
          enemy.levelKind === 'chain' && enemy.abilities?.includes('noisy'))) {
      const noisyPool = eligible.filter(tmpl => tmpl.abilities?.includes('noisy') &&
        (tmpl.rarity ?? 1) > (cfg.dominantRarityCutoff ?? 0.1))
      if (noisyPool.length) {
        const tmpl = pickWeighted(noisyPool, t => Math.max(0.0001, t.rarity ?? 1))
        let spot = takeSpot(null, true) || takeSpot()
        if (!spot) {
          const free = safeTiles.find(p => !usedPositions.has(keyXY(p.x, p.y)) && !inOrdinaryCell(p))
          if (free) spot = claimSpot(free)
        }
        if (spot) spawnTemplate(tmpl, spot, null, 'noisyGuarantee', null, null, null)
      }
    }
  }
}

function spawnDwarvenRuinsEncounters() {
  return spawnDungeonPackageEncounters('dwarvenRuins')
}

function spawnDwarvenRuinsRoomProps(level, z) {
  if (!level || level.dungeonPackage !== 'dwarvenRuins') return
  const story = dungeonPackageConfig(level.dungeonPackage)?.story || {}
  const rooms = (level.rooms || []).filter(room => !room.stairRoom)
  const hall = rooms.find(room => room.landmark === 'throneHall') || null
  const occupied = new Set(groundItems.filter(g => (g.level ?? 0) === z).map(g => keyXY(g.x, g.y)))
  const trapTriggerKeys = new Set((level.traps || []).map(trap =>
    keyXY(trap.trigger.x, trap.trigger.y)))
  const slotKeys = new Set(rooms.flatMap(room => Object.values(room.tacticalSlots || {}).flat().map(p => keyXY(p.x, p.y))))
  // Keep authored shooter lanes clear of decorative ground props as well as
  // terrain. Ground items stop projectiles, so occupying an intermediate lane
  // cell would silently turn a valid backline role into a fake one.
  for (const room of rooms) {
    const entry = dwarvenRoomEntryPoint(level.map, room)
    for (const slot of room.tacticalSlots?.backline || []) {
      let x0 = slot.x, y0 = slot.y
      const dx = Math.abs(entry.x - x0), sx = x0 < entry.x ? 1 : -1
      const dy = -Math.abs(entry.y - y0), sy = y0 < entry.y ? 1 : -1
      let err = dx + dy
      while (!(x0 === entry.x && y0 === entry.y)) {
        const e2 = 2 * err
        if (e2 >= dy) { err += dy; x0 += sx }
        if (e2 <= dx) { err += dx; y0 += sy }
        slotKeys.add(keyXY(x0, y0))
      }
    }
  }
  const inPrisonCell = (room, p) => {
    const c = room.prisonCellRegion
    return !!c && p.x >= c.x1 && p.x <= c.x2 && p.y >= c.y1 && p.y <= c.y2
  }
  const stairLandings = (level.caves?.[0]?.entrances || []).flatMap(e => dwarvenStairLandingKeys(e.x, e.y))
  const stairLandingKeys = new Set(stairLandings)
  const doorBuffer=dwarvenDoorwayBuffer(level)
  const roomSpots = (room, outsideCells = false) => dwarvenRoomInterior(room).filter(p =>
    level.map[p.y]?.[p.x] === 'marble' && !occupied.has(keyXY(p.x, p.y)) &&
    !trapTriggerKeys.has(keyXY(p.x, p.y)) &&
    !doorBuffer.has(keyXY(p.x,p.y)) &&
    (!room.landmark || (outsideCells && (() => {
      const forward = [[0,-1],[1,0],[0,1],[-1,0]][room.facing]
      const across = {x:forward[1],y:-forward[0]}
      const depth = (p.x-room.cx)*forward[0]+(p.y-room.cy)*forward[1]
      const offset = Math.abs((p.x-room.cx)*across.x+(p.y-room.cy)*across.y)
      return offset >= Math.floor(Math.min(room.w,room.h)/2)-2 &&
        Math.abs(depth) < Math.max(room.w,room.h)/2-4
    })())) &&
    !slotKeys.has(keyXY(p.x, p.y)) && !stairLandingKeys.has(keyXY(p.x, p.y)) &&
    Math.abs(p.x - room.cx) + Math.abs(p.y - room.cy) > 1 &&
    (!outsideCells || !inPrisonCell(room, p)))
  const addProp = (room, kind, description, extra = null, outsideCells = false) => {
    const spots = roomSpots(room, outsideCells)
    if (!spots.length) return false
    const spot = pick(spots)
    groundItems.push({x:spot.x,y:spot.y,kind,looted:false,level:z,levelKind:'chain',caveIndex:-1,
      ...(description ? {description} : {}), ...(extra || {})})
    occupied.add(keyXY(spot.x, spot.y))
    return true
  }
  // Every cell has a visible prisoner or cache, but these count toward the
  // floor's existing searchable-remains and ordinary-chest budgets.
  const lootConfig = dungeonPackageConfig(level.dungeonPackage)?.loot || {}
  const floorIndex = Math.max(0, (level.dungeonFloor || 1) - 1)
  const baseChestAllowance = Math.max(1, Math.round((lootConfig.baseBudget ?? 1) *
    (1 + floorIndex * (lootConfig.growthPerFloor ?? 0))))
  let cellPrisonerRemains = 0, cellChestCount = 0
  for (const room of rooms.filter(room => room.archetype === 'Prison' && !room.gallery)) {
    const cell = room.prisonCellRegion
    if (!cell) continue
    const inside = p => p.x >= cell.x1 && p.x <= cell.x2 && p.y >= cell.y1 && p.y <= cell.y2
    // Keep firing lanes clear if possible, but never leave a cell empty just
    // because every good corpse location also overlaps a tactical slot.
    let spots = roomSpots(room).filter(inside)
    if (!spots.length) spots = dwarvenPrisonCellPoints(room).filter(p =>
      level.map[p.y]?.[p.x] === 'marble' && !occupied.has(keyXY(p.x, p.y)) &&
      !trapTriggerKeys.has(keyXY(p.x, p.y)) &&
      !doorBuffer.has(keyXY(p.x,p.y)))
    if (!spots.length) continue
    const spot = pick(spots)
    if (chance(0.75) || cellChestCount >= baseChestAllowance) {
      groundItems.push({x:spot.x,y:spot.y,level:z,levelKind:'chain',caveIndex:-1,
        kind:'skeleton',looted:false,hasLoot:chance(0.10),
        description:'A dead prisoner lies behind the old dwarven bars.'})
      cellPrisonerRemains++
    } else {
      groundItems.push({x:spot.x,y:spot.y,level:z,levelKind:'chain',caveIndex:-1,
        kind:'chest',opened:false,tier:dungeonLootTier('dwarvenRuins', Math.max(0, (level.dungeonFloor || 1)-1), room),
        dungeonRoomId:room.id})
      cellChestCount++
    }
    occupied.add(keyXY(spot.x, spot.y))
  }
  for (const room of rooms) {
    if (room.archetype === 'Forge') addProp(room, 'anvil', 'A dwarven anvil abandoned in the middle of unfinished work.')
    else if (room.archetype === 'Burial Chamber' || room.archetype === 'Temple')
      addProp(room, 'dwarvenremains', 'Old dwarven remains lie where this chamber was overrun.')
  }
  // Ambient dwarven remains and skeletal remains are separate populations.
  // Both are searchable, with their own independent loot tables and placement.
  const remainsRange = story.remainsPerFloorRange || [2, 4]
  const remainsBase = randInt(remainsRange[0], remainsRange[1])
  const remainsProgress = dungeonProgressMultiplier(story.remainsProgressMultiplierRange, level.progress, 1)
  const remainsMultiplier = level.progress >= 1
    ? Math.max(remainsProgress, Number(story.finalFloorRemainsMultiplier ?? 1))
    : remainsProgress
  const remainsTarget = Math.max(1, Math.round(remainsBase * remainsMultiplier))
  for (let n = 0; n < remainsTarget; n++) {
    const candidates = rooms.filter(room => !room.gallery && !room.crusherReserved && (n < 2 || !room.landmark) && roomSpots(room, true).length)
    if (!candidates.length) break
    const room = hall && n < 2 && candidates.includes(hall) ? hall : pick(candidates)
    addProp(room, 'dwarvenremains', level.progress >= 1
      ? 'Dwarven remains are piled around a failed defensive position.'
      : 'Dwarven remains lie amid the abandoned settlement.', null, true)
  }

  const skeletonRange = story.searchableSkeletonsPerFloorRange || [3, 5]
  const skeletonBase = randInt(skeletonRange[0], skeletonRange[1])
  const skeletonProgress = dungeonProgressMultiplier(story.searchableSkeletonsProgressMultiplierRange, level.progress, 1)
  const skeletonMultiplier = level.progress >= 1
    ? Math.max(skeletonProgress, Number(story.finalFloorSearchableSkeletonsMultiplier ?? 1))
    : skeletonProgress
  // A visible prisoner skeleton replaces an ambient searchable skeleton,
  // rather than raising expected floor loot whenever the prison quota rises.
  const skeletonTarget = Math.max(0, Math.round(skeletonBase * skeletonMultiplier) - cellPrisonerRemains)
  for (let n = 0; n < skeletonTarget; n++) {
    const candidates = rooms.filter(room => !room.landmark && !room.gallery && !room.crusherReserved && roomSpots(room, true).length)
    if (!candidates.length) break
    const room = pick(candidates)
    addProp(room, 'skeleton', level.progress >= 1
      ? 'The bones are piled around a failed defensive position.'
      : 'A dead dwarf lies where the settlement fell.',
      {hasLoot: chance(0.10)}, true)
  }
}

function dungeonLootBudget(packageId, floorIndex, hasMajorVault = false) {
  const cfg = dungeonPackageConfig(packageId)?.loot || {}
  let budget = (cfg.baseBudget ?? 1) * (1 + floorIndex * (cfg.growthPerFloor ?? 0))
  if (hasMajorVault && chance(cfg.majorVaultBonusChance ?? 0)) budget += 1
  return Math.max(1, Math.round(budget))
}

function dungeonLootTier(packageId, floorIndex, room = null, vault = null) {
  const cfg = dungeonPackageConfig(packageId)?.loot || {}
  const bias = Math.min(cfg.tierBiasCap ?? 1,
    floorIndex * (cfg.tierBiasGrowth ?? 0) + Number(room?.tierBiasBonus ?? 0) + Number(vault?.tierBiasBonus ?? 0))
  const tiers = Object.entries(cfg.tierWeights || {'2':1}).map(([tier, weight]) => ({
    tier: Number(tier),
    weight: Math.max(0.0001, Number(weight) * (1 + bias * Math.max(0, Number(tier) - 1)))
  }))
  return pickWeighted(tiers, entry => entry.weight).tier
}

function spawnDwarvenRuinsChests() {
  const packageId = 'dwarvenRuins'
  const packageCfg = dungeonPackageConfig(packageId) || {}
  const cfg = packageCfg.loot || {}
  const roomDefs = packageCfg.rooms?.archetypes || {}
  for (const {level, z} of dungeonPackageLevels(packageId)) {
    const floorIndex = Math.max(0, (level.dungeonFloor || 1) - 1)
    const entry = level.caves[0].entrances[0]
    const stairLandings = new Set((level.caves?.[0]?.entrances || [])
      .flatMap(stair => dwarvenStairLandingKeys(stair.x, stair.y)))
    const safeRoute = DungeonTraps.safeReachable(level.map, entry,
      new Set((level.traps || []).map(t => keyXY(t.trigger.x, t.trigger.y))))
    const rooms = (level.rooms || level._encounterRooms || []).filter(room =>
      !room.stairRoom && !room.landmark && !room.gallery && !room.gasChamber && !room.crusherReserved)
    const vaultByRoom = new Map((level.vaults || []).map(vault => [vault.roomId, vault]))
    const excluded=dwarvenObjectPlacementExclusions(level)
    const candidatesForRoom = room => {
      const spots = []
      for (let y = room.y + 1; y < room.y + room.h - 1; y++) for (let x = room.x + 1; x < room.x + room.w - 1; x++) {
        if (level.map[y]?.[x] !== 'marble' || !safeRoute.has(keyXY(x, y)) ||
            stairLandings.has(keyXY(x, y)) || excluded.has(keyXY(x,y)) ||
            Math.max(Math.abs(x - entry.x), Math.abs(y - entry.y)) <= cfg.entranceClearance ||
            !DungeonTraps.safeSpawn(x, y, z) ||
            enemies.some(e => e.alive && e.level === z && e.x === x && e.y === y) ||
            groundItems.some(g => g.level === z && g.x === x && g.y === y)) continue
        spots.push({x, y})
      }
      return spots
    }

    // The guaranteed Ruins artifact chest is placed during stratum construction
    // so props, traps, and encounters all treat its tile as occupied. Ordinary
    // depth-scaled loot is added here afterward.

    const prisonIds = new Set(rooms.filter(room => room.archetype === 'Prison').map(room => room.id))
    // Gallery rewards already belong to a Prison room. Count them exactly
    // once against the same discretionary chest allowance as cell chests.
    const prisonCellChests = groundItems.filter(item => item.level === z && item.kind === 'chest' &&
      prisonIds.has(item.dungeonRoomId) && !item.vaultId).length
    // Prison caches replace discretionary treasury chests rather than adding
    // free rewards. Guaranteed royal and artifact chests remain untouched.
    const gasChamberChests = groundItems.filter(item => item.level === z && item.gasChamberId).length
    const crusherChests = groundItems.filter(item => item.level === z && item.crusherReward).length
    const chestCount = Math.max(0, dungeonLootBudget(packageId, floorIndex, !!(level.vaults || []).length) - prisonCellChests - gasChamberChests - crusherChests)
    const roomUse = new Map()
    for (let n = 0; n < chestCount; n++) {
      const available = rooms.map(room => ({room, spots:candidatesForRoom(room)})).filter(entry => entry.spots.length)
      if (!available.length) break
      const chosen = pickWeighted(available, entry => {
        const room = entry.room, vault = vaultByRoom.get(room.id)
        const roomMultiplier = Number(roomDefs[room.archetype]?.lootMultiplier ?? 1)
        const vaultMultiplier = Number(vault?.lootMultiplier ?? 1)
        const repeatPenalty = 1 / (1 + (roomUse.get(room.id) || 0))
        return Math.max(0.05, roomMultiplier * vaultMultiplier * repeatPenalty)
      })
      const room = chosen.room, vault = vaultByRoom.get(room.id)
      room.tierBiasBonus = Number(roomDefs[room.archetype]?.tierBiasBonus ?? 0)
      const spot = pick(chosen.spots)
      groundItems.push({x:spot.x,y:spot.y,level:z,levelKind:'chain',caveIndex:-1,kind:'chest',
        tier:dungeonLootTier(packageId, floorIndex, room, vault),opened:false,
        dungeonRoomId:room.id,vaultId:vault?.id || null})
      roomUse.set(room.id, (roomUse.get(room.id) || 0) + 1)
    }
    const crossfireCfg = packageCfg.rooms?.prisonGeneration?.crossfire || {}
    for (const room of (level.rooms || []).filter(room => room.gallery)) {
      if (!chance(crossfireCfg.bonusChestChance ?? 0)) continue
      const spots = room.gallery.aisle.filter(p => level.map[p.y]?.[p.x] === 'marble' &&
        !excluded.has(keyXY(p.x,p.y)) && safeRoute.has(keyXY(p.x,p.y)) && !stairLandings.has(keyXY(p.x,p.y)) &&
        DungeonTraps.safeSpawn(p.x,p.y,z) &&
        !enemies.some(e => e.alive && e.level === z && e.x === p.x && e.y === p.y) &&
        !groundItems.some(g => g.level === z && g.x === p.x && g.y === p.y) &&
        room.gallery.alarmTiles.every(a => a.x !== p.x || a.y !== p.y) &&
        Math.max(Math.abs(p.x-room.gallery.chest.x),Math.abs(p.y-room.gallery.chest.y)) >= 3)
      if (!spots.length) continue
      const p = pick(spots)
      groundItems.push({x:p.x,y:p.y,level:z,levelKind:'chain',caveIndex:-1,
        kind:'chest',opened:false,tier:dungeonLootTier(packageId,floorIndex,room),
        dungeonRoomId:room.id,galleryBonusChest:true})
    }
    const libraryCfg = cfg.libraryScrolls || {}
    const placeLibraryScrolls = (spotsFor, extra = {}) => {
      if (!libraryCfg.kinds?.length) return
      for (const kind of SpellScrolls.libraryScrollKinds(libraryCfg)) {
        // Re-read the room after every placement so extra scrolls take
        // different unoccupied tiles.
        const spots = spotsFor()
        if (!spots.length) break
        const p = pick(spots)
        groundItems.push({x:p.x,y:p.y,level:z,levelKind:'chain',caveIndex:-1,
          kind,libraryScroll:true,...extra})
      }
    }
    for (const room of rooms.filter(room => room.archetype === 'Library'))
      placeLibraryScrolls(() => candidatesForRoom(room), {dungeonRoomId:room.id})
    // Imported DF libraries are recognized by the bookshelves placed during
    // dressing, not by procedural room archetypes. They use the same scroll
    // rolls and safe-placement rules as ordinary Libraries.
    for (const cells of level.importedLibraryRooms || []) {
      placeLibraryScrolls(() => cells.filter(p => {
        // Separated DF areas joined by rubble tunnels are valid secluded rooms;
        // the imported scroll pass does not require a pre-mined route to them.
        if (level.map[p.y]?.[p.x] !== 'marble' ||
            stairLandings.has(keyXY(p.x, p.y)) || excluded.has(keyXY(p.x, p.y)) ||
            Math.max(Math.abs(p.x - entry.x), Math.abs(p.y - entry.y)) <= cfg.entranceClearance ||
            !DungeonTraps.safeSpawn(p.x, p.y, z) ||
            enemies.some(e => e.alive && e.level === z && e.x === p.x && e.y === p.y) ||
            groundItems.some(g => g.level === z && g.x === p.x && g.y === p.y)) return false
        return true
      }))
    }
  }
  return spawnDwarvenFortLifePotions()
}

function spawnDwarvenFortLifePotions() {
  const range = dungeonPackageConfig('dwarvenRuins')?.loot?.lifePotionsPerFortFloor || [1,2]
  const ruins = dungeonPackageLevels('dwarvenRuins')
  const floors = [{level:deepLevels[1],z:-3,stairs:[dwarvenRuin, ruins[0]?.level.caves?.[0]?.entrances?.[0]]},
    ...ruins.map(({level,z})=>({level,z,stairs:level.caves?.[0]?.entrances || []}))]
  for (const {level,z,stairs} of floors) {
    const [entry] = stairs
    if (!level?.map || !entry) throw new Error(`Missing Dwarven Fort floor at ${z}`)
    const reachable = DungeonTraps.safeReachable(level.map,entry,
      new Set((level.traps || []).map(t => keyXY(t.trigger.x,t.trigger.y))))
    const occupiedTiles = new Set([
      ...enemies.filter(e => e.alive && e.level === z),
      ...groundItems.filter(item => item.level === z)
    ].map(item => keyXY(item.x,item.y)))
    const stairLandings = new Set(stairs.filter(Boolean).flatMap(stair => dwarvenStairLandingKeys(stair.x, stair.y)))
    const stairRooms = (level.rooms || []).filter(room => room.stairRoom)
    const excluded=dwarvenObjectPlacementExclusions(level)
    const spots=[]
    for (const xy of reachable) {
      const [x,y] = xy.split(',').map(Number)
      if (x<1 || y<1 || x>=MAP_W-1 || y>=MAP_H-1 ||
        level.map[y]?.[x]!=='marble' ||
        stairLandings.has(xy) || excluded.has(xy) ||
        stairRooms.some(room => x > room.x && x < room.x+room.w-1 &&
          y > room.y && y < room.y+room.h-1) ||
        Math.max(Math.abs(x-entry.x),Math.abs(y-entry.y)) < 5 ||
        !DungeonTraps.safeSpawn(x,y,z) ||
        occupiedTiles.has(xy)) continue
      spots.push({x,y})
    }
    const count=randInt(range[0],range[1])
    // A valid supply position is mandatory, but a rejected populated layout
    // is recoverable. Let the caller's existing world retry discard it.
    if(spots.length<count) return `No safe positions for ${count} Dwarven Fort Life Potions at ${z} (found ${spots.length})`
    for(let n=0;n<count;n++) {
      const index=randInt(0,spots.length-1),p=spots.splice(index,1)[0]
      groundItems.push({x:p.x,y:p.y,level:z,levelKind:'chain',caveIndex:-1,
        kind:'potion',fortSupply:true})
    }
  }
  return null
}


function dungeonGenerationLockLeavesAt(cm, x, y) {
  const tile = cm[y]?.[x]
  const isGate = tile === 'dwarvengatelocked'
  const isDoor = tile === 'dwarvendoorlocked' || tile === 'dwarvenprisondoorlocked'
  if (!isGate && !isDoor) return []
  const family = isGate
    ? new Set(['dwarvengatelocked','dwarvengateopen','dwarvengatebreached'])
    : tile === 'dwarvenprisondoorlocked'
      ? new Set(['dwarvenprisondoorlocked','dwarvenprisondoorbreached'])
      : new Set(['dwarvendoorlocked','dwarvendoorbreached'])
  const leaves = [{x,y}]
  const adjacent = [[0,-1],[-1,0],[1,0],[0,1]].map(([dx,dy]) => ({x:x+dx,y:y+dy}))
    .filter(p => family.has(cm[p.y]?.[p.x]))
    .sort((a,b) => a.y-b.y || a.x-b.x)
  if (adjacent.length) leaves.push(adjacent[0])
  return leaves.sort((a,b) => a.y-b.y || a.x-b.x)
}

function dungeonGenerationReachableWithKeys(cm, start, z, heldKeys) {
  const dirs = [[0,-1],[0,1],[-1,0],[1,0]]
  const seen = new Set([keyXY(start.x,start.y)]), queue = [{x:start.x,y:start.y}]
  for (let qi=0; qi<queue.length; qi++) {
    const p = queue[qi]
    for (const [dx,dy] of dirs) {
      const x=p.x+dx, y=p.y+dy, key=keyXY(x,y)
      if (x<0 || y<0 || x>=MAP_W || y>=MAP_H || seen.has(key)) continue
      const tile = cm[y]?.[x]
      let passable = !!TILE[tile]?.walk || tile === 'dwarvendoorclosed' || tile === 'dwarvenprisondoorclosed'
      if (!passable && (tile === 'dwarvendoorlocked' || tile === 'dwarvenprisondoorlocked' || tile === 'dwarvengatelocked')) {
        const kind = tile === 'dwarvengatelocked' ? 'gate' : 'door'
        const lockId = dwarvenDungeonLockId(z, kind, dungeonGenerationLockLeavesAt(cm,x,y))
        passable = heldKeys.has(lockId)
      }
      if (!passable) continue
      seen.add(key); queue.push({x,y})
    }
  }
  return seen
}

function validateDwarvenRuinsKeyDependencies(level, z, entry, exit) {
  const plan = level.progressionKey || null
  if (!plan) {
    const hasBreachedGate = level.map.some(row => row.includes('dwarvengatebreached'))
    return {ok:hasBreachedGate, reason:hasBreachedGate ? null : 'missing breached progression gate'}
  }
  const keySources = []
  for (const item of groundItems) {
    if ((item.level ?? 0) !== z) continue
    if (item.kind === 'dwarvenkey' && item.keyId) keySources.push({x:item.x,y:item.y,keyId:item.keyId,kind:'ground'})
    if (item.dungeonKey?.kind === 'dwarvenkey' && item.dungeonKey.keyId)
      keySources.push({x:item.x,y:item.y,keyId:item.dungeonKey.keyId,kind:'remains'})
  }
  for (const enemy of enemies) if (enemy.alive && (enemy.level ?? 0) === z && enemy.carriedDungeonKey?.keyId)
    keySources.push({x:enemy.x,y:enemy.y,keyId:enemy.carriedDungeonKey.keyId,kind:'carrier'})

  const matchingProgressionSources = keySources.filter(source => source.keyId === plan.keyId)
  if (matchingProgressionSources.length !== 1)
    return {ok:false, reason:`progression key has ${matchingProgressionSources.length} live sources`}

  const held = new Set(), collected = new Set()
  let reachable = null, changed = true
  while (changed) {
    changed = false
    reachable = dungeonGenerationReachableWithKeys(level.map, entry, z, held)
    for (let i=0; i<keySources.length; i++) {
      if (collected.has(i) || !reachable.has(keyXY(keySources[i].x,keySources[i].y))) continue
      collected.add(i); held.add(keySources[i].keyId); changed = true
    }
  }
  reachable = dungeonGenerationReachableWithKeys(level.map, entry, z, held)
  if (!held.has(plan.keyId)) return {ok:false, reason:`${plan.mode} progression key is not reachable before its gate`}
  if (!reachable.has(keyXY(exit.x,exit.y))) return {ok:false, reason:'exit remains unreachable after collecting reachable keys'}
  if (plan.mode === 'lockedSideRoom' && plan.requiresLockId && !held.has(plan.requiresLockId))
    return {ok:false, reason:'locked side-room local key is not reachable'}
  return {ok:true, reason:null}
}

function validateDungeonStratumBasics(packageId) {
  const cfg = dungeonPackageConfig(packageId) || {}
  const issues = []
  const levels = deepLevels.map((level, index) => ({level,index}))
    .filter(entry => entry.level?.dungeonPackage === packageId)
  const importedLevels = levels.filter(entry => dwarvenRuinsImportedSource(entry.level))
  const generatedLevels = levels.filter(entry => !dwarvenRuinsImportedSource(entry.level))
  const [minFloors,maxFloors] = cfg.levelCountRange || [0,Infinity]
  if (generatedLevels.length < minFloors || generatedLevels.length > maxFloors)
    issues.push(`generated floor count ${generatedLevels.length} outside ${minFloors}-${maxFloors}`)
  const expectedImported = cfg.importedLevel?.enabled ? 1 : 0
  if (importedLevels.length !== expectedImported)
    issues.push(`imported floor count ${importedLevels.length} does not match configured ${expectedImported}`)
  if (expectedImported === 1 && levels[levels.length - 2]?.level !== importedLevels[0]?.level)
    issues.push('imported floor is not the penultimate Dwarven Ruins floor')

  const contexts = []
  for (let floorIndex=0; floorIndex<levels.length; floorIndex++) {
    const {level,index} = levels[floorIndex]
    const z = chainZForDepth(index + 2)
    const descriptor = level.caves?.[0], entry = descriptor?.entrances?.[0], exit = descriptor?.entrances?.[1]
    const tag = `D${floorIndex+1}`
    const imported = !!dwarvenRuinsImportedSource(level)
    const context = {level,index,z,descriptor,entry,exit,tag,floorIndex,imported}
    contexts.push(context)
    if (!entry || !exit) { issues.push(`${tag}: missing entrance/exit`); continue }
    if (!imported) {
      const graph = level.roomGraph || descriptor?.roomGraph
      if (!graph || graph.graphDistance < (cfg.layout?.minimumEntranceExitRoomGraphDistance ?? 1))
        issues.push(`${tag}: room graph distance is too short or missing`)
      if (!graph?.mainRoute?.length || graph.mainRoute[0] !== graph.entranceRoomId || graph.mainRoute.at(-1) !== graph.exitRoomId)
        issues.push(`${tag}: main-route metadata is inconsistent`)
    }

    const eventual = dungeonWalkDistancesWithDoorTraversal(level.map, entry)
    context.eventual = eventual
    const walkingDistance = eventual.get(keyXY(exit.x,exit.y))
    const configuredWalking = cfg.layout?.minimumEntranceExitWalkingDistance ?? 1
    const authoredStairDistance = imported
      ? level.importedDungeonSource?.stairWalkingDistance : null
    const requiredWalking = Number.isFinite(authoredStairDistance)
      ? Math.min(configuredWalking, authoredStairDistance) : configuredWalking
    if (!Number.isFinite(walkingDistance) || walkingDistance < requiredWalking)
      issues.push(`${tag}: entrance/exit walking separation is invalid`)

    for (const room of imported ? [] : (level.rooms || [])) {
      if (room.index === 0) continue
      const connected = dwarvenRoomInterior(room).some(p => eventual.has(keyXY(p.x,p.y)))
      if (!connected) issues.push(`${tag}: disconnected room ${room.id}`)
    }
    for (const vault of imported ? [] : (level.vaults || [])) {
      const room = (level.rooms || []).find(candidate => candidate.id === vault.roomId)
      if (!room) { issues.push(`${tag}: vault ${vault.id} has no room`); continue }
      const def = cfg.vaults?.definitions?.[vault.type] || {}
      const entranceRange = def.requiredEntrances || [1, Infinity]
      const connectionCount = Math.max(1, Number(room.connectionCount) || room.doorways?.length || 0)
      if (connectionCount < entranceRange[0] || connectionCount > entranceRange[1])
        issues.push(`${tag}: vault ${vault.id} has ${connectionCount} graph entrances outside ${entranceRange[0]}-${entranceRange[1]}`)
      const requiredZones = new Set(def.internalZones || [])
      const actualZones = new Set((vault.zones || []).map(zone => zone.id))
      for (const zone of requiredZones) if (!actualZones.has(zone)) issues.push(`${tag}: vault ${vault.id} is missing ${zone} zone`)
      if ((vault.roles?.backline || 0) > 0 && !(vault.slots?.backline || []).length)
        issues.push(`${tag}: vault ${vault.id} has no usable backline slot`)
    }

    const trapBlocked = new Set((level.traps || []).map(trap => keyXY(trap.trigger.x,trap.trigger.y)))
    const trapSafe = DungeonTraps.safeReachable(level.map, entry, trapBlocked)
    context.trapSafe = trapSafe
    if (!trapSafe.has(keyXY(exit.x,exit.y))) issues.push(`${tag}: traps block mandatory traversal`)

    const floorEnemies = enemies.filter(enemy => enemy.alive && (enemy.level ?? 0) === z)
    context.floorEnemies = floorEnemies
    const champions = floorEnemies.filter(enemy => enemy.prefix === 'Champion')
    const expectedChampions = Number.isInteger(level.expectedChampions)
      ? level.expectedChampions
      : Math.max(1, Math.floor(cfg.encounters?.championsPerFloorRange?.[0] ?? 1))
    if (champions.length !== expectedChampions) issues.push(`${tag}: expected ${expectedChampions} champion, found ${champions.length}`)
    if (packageId === 'dwarvenRuins') {
      if (!floorEnemies.some(enemy => enemy.abilities?.includes('cabalist')))
        issues.push(`${tag}: missing guaranteed Cabalist`)
      if (!floorEnemies.some(enemy => enemy.abilities?.includes('noisy')))
        issues.push(`${tag}: missing guaranteed Noisy monster`)
    }
    for (const enemy of floorEnemies) {
      if (!TILE[level.map[enemy.y]?.[enemy.x]]?.walk) issues.push(`${tag}: enemy ${enemy.id || enemy.name} on invalid terrain`)
      if ((level.traps || []).some(trap => Math.max(Math.abs(enemy.x-trap.trigger.x),Math.abs(enemy.y-trap.trigger.y)) <= (cfg.traps?.spawnClearance ?? 0)))
        issues.push(`${tag}: enemy ${enemy.id || enemy.name} spawned too near a trap`)
    }

    const floorGround = groundItems.filter(item => (item.level ?? 0) === z)
    context.floorGround = floorGround
    const occupiedGround = new Set()
    for (const item of floorGround) {
      const key = keyXY(item.x,item.y)
      if (occupiedGround.has(key)) issues.push(`${tag}: multiple ground objects share ${key}`)
      occupiedGround.add(key)
      if ((level.traps || []).some(trap => trap.trigger.x === item.x && trap.trigger.y === item.y))
        issues.push(`${tag}: ground object occupies a trap trigger at ${key}`)
    }
  }
  return {ok:issues.length === 0,issues,contexts,levels:levels.map(entry => entry.level)}
}

// A furnished vault is not necessarily a locked chamber. Its configured
// entrance count and door requirement, not the mere label, govern access.
function dwarvenVaultAllowsThroughRoom(room) {
  if (!room.vaultType) return true
  const def=dungeonPackageConfig('dwarvenRuins')?.vaults?.definitions?.[room.vaultType]
  return !!def && def.doorRequirement!=='locked' && (def.requiredEntrances?.[1] ?? 1)>=2
}

function dwarvenOrdinaryThroughRoom(room, progressionKey) {
  return !room.stairRoom && !room.landmark && !room.gallery && !room.gasChamber &&
    !room.crusherReserved && dwarvenVaultAllowsThroughRoom(room) && room.archetype !== 'Prison' &&
    !room.internalLocks?.length && !room.internalDoors?.length &&
    room.id !== progressionKey?.targetRoomId
}

// Closed (but unlocked) vaults keep their doors on every port, even when
// the newly opened topology makes the old structural entrance nonessential.
function closeDwarvenThroughVaultEntrances(cm, rooms, vaults, progressionKey) {
  for (const room of rooms) {
    if (!dwarvenOrdinaryThroughRoom(room,progressionKey) || (room.doorways?.length ?? 0)<2) continue
    const vault=vaults.find(v=>v.roomId===room.id)
    if (vault?.doorRequirement!=='closed') continue
    for (const p of room.doorways.flat()) cm[p.y][p.x]='dwarvendoorclosed'
    vault.entranceDoorLeaves=room.doorways[0].map(p=>({...p}))
  }
}

// Same geometry criteria used by the later gas mechanism placement.
function dwarvenGasRoomCandidate(room) {
  return !room.stairRoom && room.optional && !room.onMainRoute && !room.gallery &&
    !room.landmark && !room.vaultType && !['Prison','Kitchen','Workshop'].includes(room.archetype) &&
    !room.prisonCell && room.w >= 8 && room.h >= 8 &&
    room.doorways?.length === 1 && room.doorways[0].length === 2
}

// Establish ports while rooms are bare, before locks, furniture and hazards.
function openOrdinaryDwarvenRoomPassages(cm, rooms, entry, exit, progressionKey, z,
    finalFloor, overlayUnderlays) {
  const contains = (r,x,y) => x >= r.x && x < r.x+r.w && y >= r.y && y < r.y+r.h
  const acceptsSecondary = room => dwarvenOrdinaryThroughRoom(room, progressionKey) &&
    room.doorways?.length === 1 &&
    room.doorways[0].every(p => cm[p.y]?.[p.x] === 'marble')
  const protectedDoorways = rooms.flatMap(room => (room.doorways || []).filter(leaves =>
    !dwarvenOrdinaryThroughRoom(room,progressionKey) ||
    leaves.some(p => ['dwarvengatelocked','dwarvengatebreached'].includes(cm[p.y]?.[p.x]))))
  // Opening a wall must not merge the components on either side of any
  // protected door, even diagonally. This also preserves pre-breached gates.
  const cuts = protectedDoorways.map(leaves => {
    const blocked = new Set(leaves.map(p => keyXY(p.x,p.y)))
    return {blocked, reachable:dungeonWalkDistancesWithDoorTraversal(cm,entry,blocked,true)}
  })
  const minDistance = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.layout.minimumEntranceExitWalkingDistance
  const gasEligibleFloor = z <= (WORLD_GEN_CONFIG.dungeons.dwarvenRuins.timedHazards?.minimumZ ?? -5)
  const gasCandidates = new Set(gasEligibleFloor ? rooms.filter(room=>dwarvenGasRoomCandidate(room) &&
    room.doorways[0].every(p=>cm[p.y]?.[p.x]==='marble') &&
    !(progressionKey?.mode==='lockedSideRoom' && room.id===progressionKey.targetRoomId)) : [])
  const openings = []
  for (const room of rooms) {
    if (!acceptsSecondary(room)) continue
    // Preserve the last available one-port gas chamber candidate.
    if (gasCandidates.has(room) && gasCandidates.size <= 1) continue
    const candidates = []
    for (const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const wall = dx ? room.x+(dx>0?room.w-1:0) : room.y+(dy>0?room.h-1:0)
      // Secondary entrances must use a different room wall.
      if (room.doorways.flat().some(p=>(dx?p.x:p.y)===wall)) continue
      const length = dx ? room.h : room.w
      const valid = []
      for (let offset=1; offset<length-1; offset++) {
        const x = dx ? room.x+(dx>0?room.w-1:0) : room.x+offset
        const y = dy ? room.y+(dy>0?room.h-1:0) : room.y+offset
        const ox=x+dx, oy=y+dy
        if (cm[y]?.[x] !== 'dwarvenwall' || cm[y-dy]?.[x-dx] !== 'marble' ||
            cm[oy]?.[ox] !== 'marble' || rooms.some(r=>contains(r,ox,oy)) ||
            room.doorways.flat().some(p=>Math.max(Math.abs(p.x-x),Math.abs(p.y-y))<=2) ||
            [entry,exit].some(p=>Math.max(Math.abs(p.x-x),Math.abs(p.y-y))<=2)) continue
        valid.push({x,y,offset})
      }
      for (let j=0;j<valid.length;j++) {
        const p=valid[j], next=valid[j+1]
        const leaves = next?.offset===p.offset+1 ? [p,next] : [p]
        candidates.push(leaves.map(({x,y})=>({x,y})))
      }
    }
    // Prefer a two-tile opening aligned with a two-tile corridor.
    candidates.sort((a,b)=>b.length-a.length)
    for (const leaves of candidates) {
      for (const p of leaves) cm[p.y][p.x]='marble'
      const added = new Set(leaves.map(p=>keyXY(p.x,p.y)))
      const distance = dungeonWalkDistancesWithDoorTraversal(cm,entry).get(keyXY(exit.x,exit.y))
      const safe = distance >= minDistance && cuts.every(cut => {
        const after = dungeonWalkDistancesWithDoorTraversal(cm,entry,cut.blocked,true)
        return [...after.keys()].every(k=>cut.reachable.has(k) || added.has(k))
      })
      if (!safe) {
        for (const p of leaves) cm[p.y][p.x]='dwarvenwall'
        continue
      }
      room.doorways.push(leaves)
      gasCandidates.delete(room)
      // Refresh each cut baseline; subsequent openings may not compound into
      // an unintended bypass. The abstract graph still describes planned edges.
      for (const cut of cuts)
        cut.reachable=dungeonWalkDistancesWithDoorTraversal(cm,entry,cut.blocked,true)
      openings.push({room,leaves})
      break
    }
  }
  // The deepest floor may have a collapsed secondary entrance. Its primary
  // entrance remains usable; both leaves have their own real floor underlay.
  const collapsible = openings.filter(({room}) =>
    dungeonPackageConfig('dwarvenRuins')?.vaults?.definitions?.[room.vaultType]?.doorRequirement!=='closed')
  if (finalFloor && collapsible.length) {
    for (const p of collapsible.at(-1).leaves) {
      cm[p.y][p.x]='dwarvenrubble'
      overlayUnderlays[keyXY(p.x,p.y)]='marble'
    }
  }
  return openings
}

// Structural entrances already rolled for physical doors. Roll only once for
// other ports, including new secondary entrances. Bedrooms always have doors;
// late placement adds no locks, and occupied ports must remain traversable.
function furnishOrdinaryDwarvenDoors(level,z) {
  const cm=level.map
  const doorChance=WORLD_GEN_CONFIG.dungeons.dwarvenRuins.doors.ordinaryDoorChance
  const rolled=new Set((level._doorways || []).flatMap(d=>d.leaves.map(p=>keyXY(p.x,p.y))))
  const occupied=new Set([
    ...groundItems.filter(g=>(g.level??0)===z),
    ...enemies.filter(e=>e.alive&&(e.level??0)===z),
    ...(level.traps || []).map(t=>t.trigger)
  ].map(p=>keyXY(p.x,p.y)))
  for (const room of level.rooms || []) {
    if (room.stairRoom || room.gallery || room.landmark || room.gasChamber ||
        room.crusherReserved || room.archetype==='Prison' ||
        (room.vaultType && !dwarvenVaultAllowsThroughRoom(room))) continue
    const bedroom=['Barracks','Dormitory'].includes(room.archetype) ||
      dwarvenRoomInterior(room).some(p=>['dwarvenbed','dwarvenbedbarricade'].includes(cm[p.y]?.[p.x]))
    for (const leaves of room.doorways || []) {
      if (!leaves.every(p=>cm[p.y]?.[p.x]==='marble')) continue
      if (!bedroom && (leaves.some(p=>rolled.has(keyXY(p.x,p.y))) || !chance(doorChance))) continue
      const closed=bedroom && !leaves.some(p=>occupied.has(keyXY(p.x,p.y)))
      for (const p of leaves) cm[p.y][p.x]=closed?'dwarvendoorclosed':'dwarvendooropen'
    }
  }
}

// A wall-mounted lever can be placed in any safe ordinary room on the floor,
// not necessarily the nearest one. It replaces masonry, never walkable space.
function dwarvenTreasureLeverCandidates(level,z) {
  const cm=level.map,rooms=level.rooms || []
  const entry=level.caves[0].entrances[0]
  const reachable=DungeonTraps.safeReachable(cm,entry,new Set((level.traps || []).map(t=>keyXY(t.trigger.x,t.trigger.y))))
  const occupied=new Set(groundItems.filter(p=>(p.level??0)===z).map(p=>keyXY(p.x,p.y)))
  const allDoors=rooms.flatMap(r=>(r.doorways || []).flat())
  const candidates=[]
  for (const room of rooms) {
    if (room.stairRoom || room.gallery || room.landmark || room.gasChamber ||
        room.crusherReserved || room.archetype==='Prison' || room.vaultType) continue
    for (const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const length=dx?room.h:room.w
      for (let offset=1;offset<length-1;offset++) {
        const x=dx?room.x+(dx>0?room.w-1:0):room.x+offset
        const y=dy?room.y+(dy>0?room.h-1:0):room.y+offset
        const ix=x-dx,iy=y-dy
        if(cm[y]?.[x]!=='dwarvenwall' || cm[iy]?.[ix]!=='marble' ||
          !reachable.has(keyXY(ix,iy)) || occupied.has(keyXY(x,y)) ||
          tileUnderlays[`${z}:${keyXY(x,y)}`] ||
          allDoors.some(p=>Math.max(Math.abs(p.x-x),Math.abs(p.y-y))<3) ||
          (level.treasureLevers || []).some(l=>Math.max(Math.abs(l.lever.x-x),Math.abs(l.lever.y-y))<3)) continue
        candidates.push({x,y})
      }
    }
  }
  return candidates
}

// A compact 3x3 treasure chamber, surrounded by untouched rock except for
// its one authored wall. Only corridor faces outside all room footprints
// qualify, keeping stair landings, vaults, cells and traps independent.
function placeDwarvenRuinsTreasurePockets(level,z) {
  const cm=level.map, rooms=level.rooms || []
  const [entry,exit]=level.caves[0].entrances
  const reachable=dungeonWalkDistancesWithDoorTraversal(cm,entry)
  const nearRoom=(x,y)=>rooms.some(r=>x>=r.x-1&&x<=r.x+r.w&&y>=r.y-1&&y<=r.y+r.h)
  const occupiedTiles=new Set([...groundItems,...enemies].filter(p=>(p.level??0)===z).map(p=>keyXY(p.x,p.y)))
  const busy=new Set((level.traps || []).map(t=>keyXY(t.trigger.x,t.trigger.y)))
  const gems=['quartz','amethyst','topaz','aquamarine','emerald','sapphire','ruby','amber']
  const hiddenEntrances=[]
  let count=0
  for (const barrier of ['dwarvenwall','dwarvenrubble','dwarvenwall']) {
    const candidates=[]
    for (const k of reachable.keys()) {
      const [x,y]=k.split(',').map(Number)
      if (cm[y]?.[x]!=='marble'||nearRoom(x,y)||occupiedTiles.has(k)||busy.has(k)||
          [entry,exit].some(p=>Math.max(Math.abs(x-p.x),Math.abs(y-p.y))<=3)) continue
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const at=(depth,side)=>({x:x+dx*depth-dy*side,y:y+dy*depth+dx*side})
        const door=at(1,0), cells=[], ring=[]
        if (cm[door.y]?.[door.x]!=='dwarvenwall' ||
            tileUnderlays[`${z}:${keyXY(door.x,door.y)}`]) continue
        let valid=true
        for (let depth=1;depth<=5;depth++) for (let side=-2;side<=2;side++) {
          const p=at(depth,side)
          const tile=cm[p.y]?.[p.x]
          if (p.x<=1||p.y<=1||p.x>=MAP_W-2||p.y>=MAP_H-2||
              nearRoom(p.x,p.y)||!['cavewall','dwarvenwall'].includes(tile)||
              occupiedTiles.has(keyXY(p.x,p.y)) || tileUnderlays[`${z}:${keyXY(p.x,p.y)}`])
            valid=false
          if (depth>=2&&depth<=4&&Math.abs(side)<=1) cells.push(p)
          else if (p.x!==door.x||p.y!==door.y) ring.push(p)
        }
        // The middle three cells of the front ring (apart from the door)
        // isolate diagonals, not just orthogonal movement.
        if (valid) candidates.push({door,cells,ring,reward:at(3,0)})
      }
    }
    if (!candidates.length) continue
    const {door,cells,ring,reward}=pick(candidates)
    for (const p of ring) cm[p.y][p.x]='dwarvenwall'
    for (const p of cells) cm[p.y][p.x]='marble'
    cm[door.y][door.x]=barrier
    if (barrier==='dwarvenwall') hiddenEntrances.push(door)
    tileUnderlays[`${z}:${keyXY(door.x,door.y)}`]='marble'
    const common={level:z,levelKind:'chain',caveIndex:-1}
    groundItems.push({...reward,...common,kind:'chest',opened:false,
      tier:dungeonLootTier('dwarvenRuins',level.dungeonFloor-1),ruinsTreasurePocket:true,
      ruinsTreasureEntrance:{...door}})
    occupiedTiles.add(keyXY(reward.x,reward.y))
    const gem=pick(cells.filter(p=>(p.x!==reward.x||p.y!==reward.y) &&
      Math.max(Math.abs(p.x-door.x),Math.abs(p.y-door.y))>1))
    groundItems.push({...gem,...common,kind:pick(gems)})
    occupiedTiles.add(keyXY(gem.x,gem.y))
    count++
  }
  // With an odd number, round up or down by a seeded coin flip: on average
  // half of false-wall chambers are lever-controlled. Never convert rubble.
  level.treasureLevers=[]
  const hiddenCount=hiddenEntrances.length
  const leverCount=Math.floor(hiddenCount/2)+(hiddenCount%2&&chance(0.5)?1:0)
  for (let n=0;n<leverCount;n++) {
    const candidates=dwarvenTreasureLeverCandidates(level,z)
    if (!candidates.length) break // keep the pickaxe route when no safe wall exists
    const entrance=hiddenEntrances.splice(randInt(0,hiddenEntrances.length-1),1)[0]
    const lever=pick(candidates)
    cm[lever.y][lever.x]='dwarvenlever'
    delete tileUnderlays[`${z}:${keyXY(entrance.x,entrance.y)}`]
    level.treasureLevers.push({lever:{...lever},entrance:{...entrance}})
  }
  return count
}

function finishDwarvenRuinsPassages() {
  const floors=dungeonPackageLevels('dwarvenRuins')
  const last=floors.at(-1)
  for (const {level,z} of floors) furnishOrdinaryDwarvenDoors(level,z)
  if (last) placeDwarvenRuinsTreasurePockets(last.level,last.z)
  // Door and treasure-pocket carving can leave a fortification slit with no
  // usable pair across it. Prune after these final terrain edits so loading a
  // fresh save repairs nothing and reproduces the generated map exactly.
  for (const {level} of floors) DwarvenRuinsLevels.repairFortifications(level)
}

function validateDwarvenRuinsStratum() {
  const cfg = dungeonPackageConfig('dwarvenRuins') || {}
  const base = validateDungeonStratumBasics('dwarvenRuins')
  const issues = base.issues.slice()
  const fortKitchen = deepLevels[1]?.caves?.find(c => c.kitchenRoom)?.kitchenRoom
  const fortStoves = groundItems.filter(g => g.kind === 'dwarvenstove' && g.level === -3)
  if (!fortKitchen || fortStoves.length !== 1 ||
      !fortStoves.every(g => g.x > fortKitchen.x && g.x < fortKitchen.x+fortKitchen.w-1 &&
        g.y > fortKitchen.y && g.y < fortKitchen.y+fortKitchen.h-1 &&
        deepLevels[1]?.map[g.y]?.[g.x] === 'marble' &&
        dwarvenWallAdjacent(deepLevels[1].map,g.x,g.y) &&
        furnitureSiteKeepsRoutes(deepLevels[1].map,g.x,g.y) &&
        dungeonWalkDistances(deepLevels[1].map,dwarvenRuin).has(keyXY(g.x,g.y))))
    issues.push('Dwarven Fort: expected exactly one reachable stove inside its kitchen')
  for (const [i,level] of deepLevels.entries()) {
    if (!['dwarvenFort','dwarvenRuins'].includes(level?.kind)) continue
    const z=chainZForDepth(i+2), buffer=dwarvenDoorwayBuffer(level)
    const object=groundItems.find(p=>p.level===z && buffer.has(keyXY(p.x,p.y)))
    if (object) issues.push(`Dwarven floor ${z}: ${object.kind} beside a doorway`)
    const danger=dwarvenCrusherFootprint(level)
    const trappedObject=groundItems.find(p=>p.level===z && danger.has(keyXY(p.x,p.y)))
    if (trappedObject) issues.push(`Dwarven floor ${z}: ${trappedObject.kind} inside the Crusher's path`)
    const furniture=new Set(['dwarvenbed','dwarvenbedbarricade','dwarvenshelf','dwarventable',
      'dwarvencrate','dwarvencratepieces','dwarvenstatue','dwarventhrone',
      'dwarvenlever','dwarvengasvalve','dwarvengasvent'])
    for (const xy of buffer) {
      const [x,y]=xy.split(',').map(Number)
      if (furniture.has(level.map[y]?.[x])) {
        issues.push(`Dwarven floor ${z}: ${level.map[y][x]} beside a doorway`)
        break
      }
    }
  }
  let artifactCount = 0
  const eligible = base.contexts.filter(({z}) => z <= (cfg.timedHazards?.minimumZ ?? -5))
  const gasCount = eligible.reduce((total,{level}) => total +
    (level.hazards || []).filter(h => h.type === 'gas').length, 0)
  if (gasCount !== (cfg.timedHazards?.guaranteedGasChambersPerStratum ?? 1))
    issues.push(`Dwarven Ruins: expected exactly one functional poison-gas chamber, found ${gasCount}`)
  const crusherCount = eligible.reduce((total,{level}) => total +
    (level.hazards || []).filter(h => h.type === 'crusher').length, 0)
  if (crusherCount < (cfg.timedHazards?.guaranteedCrushersPerStratum ?? 1))
    issues.push(`Dwarven Ruins: expected at least one functional Crusher, found ${crusherCount}`)

  for (const context of base.contexts) {
    const {level,z,entry,exit,tag,floorIndex,trapSafe,floorGround,imported} = context
    if (!entry || !exit) continue
    const leverSafe=DungeonTraps.safeReachable(level.map,entry,new Set((level.traps || []).map(t=>keyXY(t.trigger.x,t.trigger.y))))
    if (imported) {
      const source = dwarvenRuinsImportedSource(level)
      const descriptorSource = level.caves?.[0]?.importedDungeonSource
      const stairTiles = []
      for (let y = 0; y < level.map.length; y++) for (let x = 0; x < (level.map[y]?.length || 0); x++)
        if (['dwarvenstairsup', 'dwarvenstairsdown'].includes(level.map[y][x])) stairTiles.push({x, y})
      const isEntry = p => p.x === entry.x && p.y === entry.y
      const isExit = p => p.x === exit.x && p.y === exit.y
      if (level.map[entry.y]?.[entry.x] !== 'dwarvenstairsup' ||
          level.map[exit.y]?.[exit.x] !== 'dwarvenstairsdown')
        issues.push(`${tag}: imported floor entry/exit stairs are invalid`)
      if (stairTiles.length !== 2 || !stairTiles.some(isEntry) || !stairTiles.some(isExit))
        issues.push(`${tag}: imported floor must expose exactly its two connected stairs`)
      if ((level.rooms || []).length || level.roomGraph || (level.vaults || []).length ||
          (level.landmarks || []).length || level.progressionKey)
        issues.push(`${tag}: imported floor contains generated room, vault, landmark or gate metadata`)
      if (!source || !descriptorSource || source.id !== descriptorSource.id ||
          source.file !== descriptorSource.file)
        issues.push(`${tag}: imported floor source metadata is missing or inconsistent`)
      continue
    }
    for (const {lever,entrance} of level.treasureLevers || []) {
      if (level.map[lever.y]?.[lever.x]!=='dwarvenlever' ||
          level.map[entrance.y]?.[entrance.x]!=='dwarvenwall' ||
          tileUnderlays[tileUnderlayKey(entrance.x,entrance.y,z)] ||
          !DIRS8.some(([dx,dy])=>leverSafe.has(keyXY(lever.x+dx,lever.y+dy))) ||
          (level.rooms || []).flatMap(r=>(r.doorways || []).flat()).some(d=>
            Math.max(Math.abs(d.x-lever.x),Math.abs(d.y-lever.y))<3))
        issues.push(`${tag}: treasure lever lacks a safe, separate approach`)
    }
    const kitchens = (level.rooms || []).filter(room => room.archetype === 'Kitchen')
    const stoves = floorGround.filter(item => item.kind === 'dwarvenstove')
    if (kitchens.length > 1 || stoves.length !== kitchens.length || !stoves.every(stove => {
      const room = kitchens[0]
      return room && stove.dungeonRoomId === room.id && room.stoveSpot?.x === stove.x &&
        dwarvenWallAdjacent(level.map,stove.x,stove.y) &&
        furnitureSiteKeepsRoutes(level.map,stove.x,stove.y) &&
        room.stoveSpot?.y === stove.y && level.map[stove.y]?.[stove.x] === 'marble' &&
        dungeonWalkDistancesWithDoorTraversal(level.map,entry).has(keyXY(stove.x,stove.y)) &&
        !groundItems.some(other => other !== stove && other.level === z && other.x === stove.x && other.y === stove.y)
    })) issues.push(`${tag}: expected at most one accessible stove in a Kitchen, with no prop overlap`)
    for (const crusher of (level.hazards || []).filter(h=>h.type==='crusher')) {
      const reward=crusher.geometry.rewardChest
      const chests=floorGround.filter(g=>g.kind==='chest' && g.crusherReward===crusher.id)
      const room=level.rooms.find(r=>r.id===crusher.roomId)
      if (!room || room.doorways?.length!==1 || !reward || chests.length!==1 ||
          crusher.geometry.dangerTiles.some(p=>(room.doorways || []).flat().some(d=>
            Math.max(Math.abs(p.x-d.x),Math.abs(p.y-d.y))<3)) ||
          chests[0].x!==reward.x || chests[0].y!==reward.y ||
          crusher.geometry.dangerTiles.some(p=>p.x===reward.x && p.y===reward.y) ||
          level.map[reward.y]?.[reward.x]!=='marble' ||
          !dungeonWalkDistancesWithDoorTraversal(level.map,entry).has(keyXY(reward.x,reward.y)))
        issues.push(`${tag}: Crusher ${crusher.id} has no safe guaranteed far-end chest`)
    }
    const prisonCfg = cfg.rooms?.prisonGeneration || {}
    const progress = base.contexts.length <= 1 ? 1 : floorIndex / (base.contexts.length-1)
    const share = Number(prisonCfg.targetShareEarly ?? 0.20) + progress *
      (Number(prisonCfg.targetShareLate ?? 0.30) - Number(prisonCfg.targetShareEarly ?? 0.20))
    // Stair rooms are plain transit halls throughout the full lifecycle.
    const stairRooms = (level.rooms || []).filter(room => room.stairRoom)
    for (const [position, stair] of [[0,entry],[1,exit]]) {
      const matching = stairRooms.filter(room => stair.x > room.x && stair.x < room.x + room.w - 1 &&
        stair.y > room.y && stair.y < room.y + room.h - 1)
      if (matching.length !== 1 || matching[0].archetype !== (position ? 'Stair Hall' : 'Entrance Hall'))
        issues.push(`${tag}: ${position ? 'down' : 'up'} staircase is not in an ordinary transit hall`)
      else if (position && (matching[0].w>6 || matching[0].h>6))
        issues.push(`${tag}: down-stair hall exceeds a 4x4 interior`)
    }
    for (const room of stairRooms) {
      if (room.vaultType || room.gallery || room.gasChamber || room.crusherReserved ||
          room.archetype === 'Prison' || (level.vaults || []).some(v => v.roomId === room.id))
        issues.push(`${tag}: stair room ${room.id} has a special gameplay role`)
      for (const point of dwarvenRoomInterior(room)) {
        if (!['marble','dwarvenstairsup','dwarvenstairsdown','dwarvenminessealed'].includes(level.map[point.y]?.[point.x])) {
          issues.push(`${tag}: non-transit terrain ${level.map[point.y]?.[point.x]} at ${point.x},${point.y} inside stair room ${room.id}`)
          break
        }
      }
      if (floorGround.some(item => item.x > room.x && item.x < room.x + room.w - 1 &&
          item.y > room.y && item.y < room.y + room.h - 1))
        issues.push(`${tag}: item or decoration inside stair room ${room.id}`)
    }
    const ordinarySlots = (level.rooms || []).filter(room => !room.stairRoom && !room.landmark)
    const requiredPrisons = Math.max(Number(prisonCfg.guaranteedMinimum ?? 1), Math.ceil(ordinarySlots.length * share))
    const prisonCount = ordinarySlots.filter(room => room.archetype === 'Prison').length
    if (prisonCount < requiredPrisons)
      issues.push(`${tag}: only ${prisonCount} Prisons for ${ordinarySlots.length} slots; require ${requiredPrisons}`)
    if (level.progressionKey && Number.isInteger(level.progressionKey.x) && Number.isInteger(level.progressionKey.y) &&
        !trapSafe.has(keyXY(level.progressionKey.x,level.progressionKey.y)))
      issues.push(`${tag}: traps make the progression key unavoidable/unreachable`)
    if (level.progressionKey?.mode === 'trapGuardedSideRoom') {
      const guard = level.progressionKey.guardPoint
      const radius = cfg.progressionKeys?.trapGuardRadius ?? 4
      if (!guard || !(level.traps || []).some(trap => Math.max(Math.abs(trap.trigger.x-guard.x),Math.abs(trap.trigger.y-guard.y)) <= radius))
        issues.push(`${tag}: trap-guarded key room has no nearby trap`)
    }

    const dependency = validateDwarvenRuinsKeyDependencies(level,z,entry,exit)
    if (!dependency.ok) issues.push(`${tag}: ${dependency.reason}`)

    for (const vault of level.vaults || []) {
      const room = (level.rooms || []).find(candidate => candidate.id === vault.roomId)
      if (!room) continue
      const def = cfg.vaults?.definitions?.[vault.type] || {}
      const entranceDoorLeaves = Array.isArray(vault.entranceDoorLeaves) && vault.entranceDoorLeaves.length
        ? vault.entranceDoorLeaves : (room.doorways || []).flat()
      const doorwayTiles = entranceDoorLeaves.map(p => level.map[p.y]?.[p.x])
      if (room.doorways?.length>1 && def.doorRequirement==='closed' &&
          room.doorways.flat().some(p=>level.map[p.y]?.[p.x]!=='dwarvendoorclosed'))
        issues.push(`${tag}: through vault ${vault.id} needs unlocked closed doors at every entrance`)
      if (room.doorways?.length>(def.requiredEntrances?.[1] ?? Infinity))
        issues.push(`${tag}: vault ${vault.id} has too many physical entrances`)
      if (def.doorRequirement === 'locked' && (!doorwayTiles.length || !doorwayTiles.every(tile => tile === 'dwarvendoorlocked')))
        issues.push(`${tag}: vault ${vault.id} requires a locked entrance`)
      if (def.doorRequirement === 'closed' && (!doorwayTiles.length || !doorwayTiles.every(tile => tile === 'dwarvendoorclosed' || tile === 'dwarvendoorlocked')))
        issues.push(`${tag}: vault ${vault.id} requires a closed entrance`)
    }
    // Fail the whole world if a loop, repair, or later placement creates an
    // undeclared opening. This also detects diagonal leaks beside two-leaf gates.
    for (const room of (level.rooms || []).filter(room=>room.index>0)) {
      const doorways=(room.doorways || []).map(leaves=>({leaves}))
      if(!dwarvenRoomPerimeterSealed(level.map,room,doorways))
        issues.push(`${tag}: room ${room.id} has an unregistered wall opening`)
      for (const {leaves} of doorways) {
        if (!leaves.some(p=>level.map[p.y]?.[p.x]==='dwarvendoorlocked')) continue
        const blocked=new Set(leaves.map(p=>keyXY(p.x,p.y)))
        const reachable=dungeonWalkDistancesWithDoorTraversal(level.map,entry,blocked,true)
        if (dwarvenRoomInterior(room).some(p=>reachable.has(keyXY(p.x,p.y))))
          issues.push(`${tag}: room ${room.id} has a bypassable entrance lock`)
      }
      if (dwarvenOrdinaryThroughRoom(room,level.progressionKey) && doorways.length>1 &&
          doorways.some(({leaves})=>leaves.some(p=>level.map[p.y]?.[p.x]==='dwarvendoorlocked')))
        issues.push(`${tag}: ordinary through room ${room.id} has a locked entrance`)
      if (doorways.length>1) {
        const sides=doorways.map(({leaves:[p]})=>
          p.x===room.x?'W':p.x===room.x+room.w-1?'E':p.y===room.y?'N':'S')
        if(new Set(sides).size!==sides.length)
          issues.push(`${tag}: room ${room.id} has multiple entrances on one wall`)
      }
    }
    const gateLeaves=[]
    for(let y=0;y<level.map.length;y++) for(let x=0;x<(level.map[y]?.length||0);x++)
      if(level.map[y][x]==='dwarvengatelocked') gateLeaves.push({x,y})
    if(gateLeaves.length===2) {
      const blocked=new Set(gateLeaves.map(p=>keyXY(p.x,p.y)))
      if(dungeonWalkDistancesWithDoorTraversal(level.map,entry,blocked,true).has(keyXY(exit.x,exit.y)))
        issues.push(`${tag}: locked progression gate has an eight-way bypass`)
    }
    for (const room of level.rooms || []) {
      if (room.archetype !== 'Prison') continue
      if (room.gallery) {
        const g = room.gallery
        const shooters = (context.floorEnemies || []).filter(e => e.alive && e.dungeonRoomId === room.id &&
          ['gallery0','gallery1'].includes(e.dungeonRole) && enemyIsShooter(e) && (e.shotsRemaining || 0) > 0)
        const reward = floorGround.filter(item => item.galleryReward && item.dungeonRoomId === room.id)
        if (!room.optional || room.onMainRoute || room.connectionCount !== 1 || g.length < 13 || g.width < 9 ||
            room.vaultType || room.galleryPopulationFailed || shooters.length !== g.shooterSpots.flat().length ||
            g.bays.some((bay,i)=>shooters.filter(e=>e.dungeonRole===`gallery${i}`).length !== Math.ceil(bay.length/6)) ||
            reward.length !== 1 || !['dwarvenprisondoorclosed','dwarvenprisondooropen',
              'dwarvenprisondoorbreached'].includes(level.map[g.farDoor.y]?.[g.farDoor.x]) ||
            g.alarmTiles?.length !== 3 || !g.alarmTiles.every(p=>level.map[p.y]?.[p.x] === 'dwarvengalleryalarm') ||
            ![...g.bars,...g.farBars].every(p=>level.map[p.y]?.[p.x] === 'dwarvenprisonbars') ||
            !g.shooterSpots.flat().every(p=>g.fireTargets.some(t=>dungeonClearProjectileLine(level.map,p,t))))
          issues.push(`${tag}: invalid crossfire gallery ${room.id}`)
        continue
      }
      const hasBars = dwarvenRoomInterior(room).some(p => level.map[p.y]?.[p.x] === 'dwarvenprisonbars')
      const hasCellDoor = (room.internalLocks || []).some(lock => lock.kind === 'prisonCell') ||
        (room.internalDoors || []).some(door => door.kind === 'prisonCell')
      if (!hasBars || !hasCellDoor) issues.push(`${tag}: Prison room ${room.id} lacks a functional barred side cell`)
      if (room.prisonPopulationFailed) issues.push(`${tag}: Prison shooter staffing failed: ${room.id}`)
      const requiredShooters = Math.ceil(dwarvenPrisonCellPoints(room).filter(p => level.map[p.y]?.[p.x]==='marble').length /
        Math.max(1, Math.floor(cfg.rooms?.prisonGeneration?.shooterTilesPerEnemy ?? 6)))
      const cellShooters = (context.floorEnemies || []).filter(e => e.alive && e.dungeonRoomId===room.id &&
        e.dungeonRole==='prisonShooter' && enemyIsShooter(e) && (e.shotsRemaining||0)>0)
      if (cellShooters.length < requiredShooters)
        issues.push(`${tag}: prison ${room.id} has ${cellShooters.length}/${requiredShooters} shooters`)
      const cell = room.prisonCellRegion, door = room.prisonCellDoorCandidate
      if (!cell || !door) { issues.push(`${tag}: Prison room ${room.id} is missing cell geometry`); continue }
      const cells = dwarvenPrisonCellPoints(room)
      const content = [...(floorGround || []), ...(context.floorEnemies || [])].some(p =>
        p.x >= cell.x1 && p.x <= cell.x2 && p.y >= cell.y1 && p.y <= cell.y2)
      if (!content) issues.push(`${tag}: Prison room ${room.id} has an empty cell`)
      const reachableAroundCellDoor = dungeonWalkDistancesWithDoorTraversal(level.map, entry,
        new Set([keyXY(door.x, door.y)]), true)
      if (cells.some(p => reachableAroundCellDoor.has(keyXY(p.x, p.y))))
        issues.push(`${tag}: Prison room ${room.id} can be entered without using its barred door`)
    }

    const hallRecords = (level.landmarks || []).filter(record => record.type === 'throneHall')
    if (JSON.stringify(level.caves?.[0]?.landmarks || []) !== JSON.stringify(level.landmarks || []))
      issues.push(`${tag}: level and descriptor landmark metadata differ`)
    const isLast = floorIndex === base.contexts.length - 1
    if (hallRecords.length !== (isLast ? 1 : 0))
      issues.push(`${tag}: expected ${isLast ? 1 : 0} throne hall landmarks, found ${hallRecords.length}`)
    for (const hallRecord of hallRecords) {
      const room = (level.rooms || []).find(r => r.id === hallRecord.roomId)
      if (!room || room.landmark !== 'throneHall' || room.onMainRoute || !room.optional ||
          room.connectionCount !== 1 ||
          (level.roomGraph?.branches || []).filter(branch => branch.roomId === room.id).length !== 1)
        {issues.push(`${tag}: throne hall must be a single-connection optional branch`);continue}
      if (hallRecord.facing !== room.facing || !Number.isInteger(room.facing) || room.facing < 0 || room.facing > 3)
        issues.push(`${tag}: throne hall orientation mismatch`)
      const width = Math.min(room.w-2, room.h-2),length = Math.max(room.w-2,room.h-2)
      const sizes = cfg.landmarks?.throneHall?.interiorSizes || []
      if (!sizes.some(size => size[0] === width && size[1] === length))
        issues.push(`${tag}: throne hall has invalid dimensions`)
      const near = hallRecord.entrance || []
      const ports = new Set(near.map(p => keyXY(p.x,p.y)))
      if (near.length !== 2 || Object.hasOwn(hallRecord,'onward') || room.doorways?.length !== 1)
        issues.push(`${tag}: throne hall requires exactly one two-leaf entrance`)
      for (let y=room.y;y<room.y+room.h;y++) for (let x=room.x;x<room.x+room.w;x++) {
        const edge=x===room.x || x===room.x+room.w-1 || y===room.y || y===room.y+room.h-1
        if (edge && !ports.has(keyXY(x,y)) && level.map[y]?.[x] !== 'dwarvenwall')
          issues.push(`${tag}: throne hall perimeter breached at ${x},${y}`)
      }
      const blocked = new Set(near.map(p => keyXY(p.x,p.y)))
      const noHall = dungeonWalkDistancesWithDoorTraversal(level.map,entry,blocked)
      if (!noHall.has(keyXY(exit.x,exit.y)))
        issues.push(`${tag}: mine route incorrectly depends on entering the throne hall`)
      if (noHall.has(keyXY(room.cx,room.cy)))
        issues.push(`${tag}: throne hall has an unintended second entrance`)
      if (!dungeonWalkDistancesWithDoorTraversal(level.map,entry).has(keyXY(room.cx,room.cy)))
        issues.push(`${tag}: throne hall is not accessible by its entrance`)
      const throne = hallRecord.thronePosition
      if (!throne || level.map[throne.y]?.[throne.x] !== 'dwarventhrone') {
        issues.push(`${tag}: missing blocking throne at landmark anchor`)
        continue
      }
      const throneCells = dwarvenRoomInterior(room).filter(p => level.map[p.y]?.[p.x] === 'dwarventhrone')
      if (throneCells.length !== 1) issues.push(`${tag}: throne hall must have exactly one throne`)
      if (hallRecord.recipeRevision !== 3) issues.push(`${tag}: unexpected throne recipe revision`)
      if (throne) {
        const direction = [[0,-1],[1,0],[0,1],[-1,0]][hallRecord.facing] || [0,0]
        const across = [direction[1],-direction[0]]
        for (let forward=-1;forward<=1;forward++) for (let side=-1;side<=1;side++) {
          const x=throne.x+forward*direction[0]+side*across[0]
          const y=throne.y+forward*direction[1]+side*across[1]
          if (level.map[y]?.[x] !== (forward===0 && side===0 ? 'dwarventhrone':'dwarvendais'))
            issues.push(`${tag}: throne dais damaged at ${x},${y}`)
        }
        if (tileUnderlays[`${chainZForDepth(floorIndex+4)}:${keyXY(throne.x,throne.y)}`] !== 'dwarvendais')
          issues.push(`${tag}: missing throne dais floor underlay`)
      }
      const hallGuards = (context.floorEnemies || []).filter(enemy => enemy.dungeonRoomId === room.id)
      const ordinaryGuards = hallGuards.filter(enemy => ['frontline','group','backline'].includes(enemy.dungeonRole))
      if (ordinaryGuards.length < 2 || !ordinaryGuards.some(enemy => enemy.dungeonRole === 'frontline') ||
          !ordinaryGuards.some(enemy => enemy.dungeonRole === 'group'))
        issues.push(`${tag}: throne hall lacks budgeted flank and supporting defenders`)
      for (const guard of hallGuards) {
        if (guard.dungeonVaultId) issues.push(`${tag}: throne guard incorrectly assigned to a fitted vault`)
        if (!dwarvenRoomInterior(room).some(p => p.x === guard.x && p.y === guard.y))
          issues.push(`${tag}: throne guard outside hall interior`)
      }
      for (const slots of Object.values(room.tacticalSlots || {})) for (const p of slots)
        if (level.map[p.y]?.[p.x] !== 'marble') issues.push(`${tag}: damaged throne guard position`)
      const royalCfg = cfg.landmarks?.throneHall?.royalTreasury || {}
      const royalGuards = hallGuards.filter(enemy => enemy.dungeonRole === 'royalGuard')
      if (royalGuards.length < (royalCfg.guardCountRange?.[0] ?? 2) ||
          royalGuards.length > (royalCfg.guardCountRange?.[1] ?? 3) ||
          royalGuards.some(enemy => enemy.tier !== 4 || enemy.prefix === 'Champion' ||
            (ENEMY_TEMPLATES.find(t=>t.name === enemy.baseName)?.rarity ?? 1) <=
              (cfg.encounters?.dominantRarityCutoff ?? .1)))
        issues.push(`${tag}: royal guard count, tier or rarity is invalid`)
      const throneLiches = hallGuards.filter(enemy => enemy.dungeonRole === 'throneLich' && enemy.baseName === 'Lich')
      if (throneLiches.length !== 1) issues.push(`${tag}: throne hall must contain one Lich`)
      else {
        const distance = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
        const chest = (floorGround || []).find(item => item.royalThroneChest)
        const lich = throneLiches[0]
        if (chest && hallGuards.some(enemy => enemy !== lich &&
          Math.min(distance(enemy,chest),distance(enemy,throne)) <=
          Math.min(distance(lich,chest),distance(lich,throne))))
          issues.push(`${tag}: throne Lich must stand closer to the throne or chest than the other guards`)
      }
      const royalChests = (floorGround || []).filter(item => item.royalThroneChest)
      const treasury = dwarvenRoyalTreasury(room,throne)
      const expectedChest = treasury.chest
      const tileKey = p => keyXY(p.x,p.y)
      const lockId = dwarvenDungeonLockId(z,'door',[treasury.door])
      const withoutDoor = dungeonWalkDistancesWithDoorTraversal(level.map,entry,new Set([tileKey(treasury.door)]),true)
      const withDoor = dungeonWalkDistancesWithDoorTraversal(level.map,entry,null,true)
      if (level.map[treasury.door.y]?.[treasury.door.x] !== 'dwarvenprisondoorlocked' ||
          treasury.bars.some(p=>level.map[p.y]?.[p.x] !== 'dwarvenprisonbars') ||
          treasury.cells.some(p=>withoutDoor.has(tileKey(p)) || !withDoor.has(tileKey(p))) ||
          throneLiches[0]?.carriedDungeonKey?.keyId !== lockId ||
          !withoutDoor.has(tileKey(throneLiches[0])))
        issues.push(`${tag}: royal treasury barrier or key is invalid`)
      if (royalChests.length !== 1 || royalChests[0].x !== expectedChest.x ||
          royalChests[0].y !== expectedChest.y ||
          royalChests[0].kind !== 'chest' || royalChests[0].artifactGuaranteed ||
          royalChests[0].dwarvenRuinsArtifact ||
          level.map[expectedChest.y]?.[expectedChest.x] !== 'marble')
        issues.push(`${tag}: royal treasury chest missing or misplaced`)
      const columns = dwarvenRoomInterior(room).filter(p => level.map[p.y]?.[p.x] === 'dwarvenstatue')
      if (columns.length !== 6) issues.push(`${tag}: throne hall requires six indoor columns`)
    }
    artifactCount += (floorGround || []).filter(item => item.dwarvenRuinsArtifact && item.artifactGuaranteed).length
    if (floorIndex === base.contexts.length-1 && !level.map.some(row => row.includes('dwarvenminessealed')))
      issues.push(`${tag}: sealed Deep Mines continuation is missing`)
  }

  if (artifactCount !== 1) issues.push(`expected exactly one Ruins artifact chest, found ${artifactCount}`)
  const ruinLift = dungeonShortcutsForPackage('dwarvenRuins')[0] || null
  if (!ruinLift?.upper || !ruinLift?.lower || !ruinLift?.lever) issues.push('shortcut lift metadata is incomplete')
  else {
    const upper = deepLevels[chainDepthForZ(ruinLift.upper.z)-2]
    const lower = deepLevels[chainDepthForZ(ruinLift.lower.z)-2]
    if (upper?.map[ruinLift.upper.y]?.[ruinLift.upper.x] !== 'dwarvenliftoff') issues.push('upper lift endpoint is invalid')
    if (!['dwarvenliftoff','dwarvenlifton'].includes(lower?.map[ruinLift.lower.y]?.[ruinLift.lower.x])) issues.push('lower lift endpoint is invalid')
    const {x,y} = ruinLift.upper
    if (x !== ruinLift.lower.x || y !== ruinLift.lower.y || ruinLift.lower.z >= ruinLift.upper.z)
      issues.push('shortcut lift is not a vertical column')
    for (let z=ruinLift.upper.z-1; z>ruinLift.lower.z; z--)
      if (depthUndergroundMap(chainDepthForZ(z))?.[y]?.[x] !== 'dwarvenliftshaft')
        issues.push('shortcut lift shaft intersects intermediate floor geometry')
    if (ruinLift.lever.z !== ruinLift.lower.z ||
        Math.abs(ruinLift.lever.x-x)+Math.abs(ruinLift.lever.y-y)!==1 ||
        lower?.map[ruinLift.lever.y]?.[ruinLift.lever.x]!=='dwarvenlever')
      issues.push('shortcut lift lever is invalid')
    for (const [level,endpoint] of [[upper,ruinLift.upper],[lower,ruinLift.lower]]) {
      if (!level) continue
      const key=keyXY(endpoint.x,endpoint.y)
      const blocked=new Set((level.traps||[]).map(t=>keyXY(t.trigger.x,t.trigger.y)))
      if (!DungeonTraps.safeReachable(level.map,level.caves[0].entrances[0],blocked).has(key))
        issues.push('shortcut lift has no trap-free approach')
      if (![[0,-1],[1,0],[0,1],[-1,0]].some(([dx,dy])=>{
        const px=endpoint.x+dx,py=endpoint.y+dy
        return level.map[py]?.[px]==='marble' && DungeonTraps.safeSpawn(px,py,endpoint.z) &&
          !groundItems.some(g=>g.level===endpoint.z && g.x===px && g.y===py && g.kind==='dwarvenstove')
      })) issues.push('shortcut lift has no safe adjacent landing space')
      if (groundItems.some(g=>g.level===endpoint.z && g.x===endpoint.x && g.y===endpoint.y) ||
          enemies.some(e=>e.alive && e.level===endpoint.z && e.x===endpoint.x && e.y===endpoint.y))
        issues.push('shortcut lift landing occupied at generation')
    }
    if (upper && !dungeonWalkDistances(upper.map,upper.caves[0].entrances[0],null,true).has(keyXY(x,y)))
      issues.push('upper lift is beyond intact locks')
  }
  return {ok:issues.length === 0, issues}
}


function nearWitchHut(x, y) {
  return map[y]?.[x] === 'witchhut' ||
    DIRS8.some(([dx, dy]) => map[y + dy]?.[x + dx] === 'witchhut')
}

function guardedChestSpots(e, used, accept = () => true) {
  const edgeMargin = WORLD_GEN_CONFIG.surfaceLoot.placementEdgeMargin
  const spots = []
  const aggroRange = effectiveAggroRange(e)
  for (let dy = -aggroRange; dy <= aggroRange; dy++) for (let dx = -aggroRange; dx <= aggroRange; dx++) {
    const x = e.x + dx, y = e.y + dy
    if (x < edgeMargin || y < edgeMargin || x >= MAP_W - edgeMargin || y >= MAP_H - edgeMargin || !accept(x, y)) continue
    if (!isWalkable(x, y) || map[y][x] === 'temple' || map[y][x] === 'belltower' || map[y][x] === 'caveentrance' ||
        nearWitchHut(x, y)) continue
    if (occupied.has(keyXY(x, y)) || used.has(keyXY(x, y))) continue
    spots.push({x, y})
  }
  return spots
}

function spawnRemoteHighTierChests() {
  const cfg = WORLD_GEN_CONFIG.surfaceLoot
  // A few valuable tier-3 chests are deliberately placed in remote areas,
  // inside the aggro range of tier-3+ monsters so reaching them carries risk.
  const candidates = enemies.filter(e => e.alive && e.level === 0 && e.tier >= cfg.guardedChestMinEnemyTier && e.x >= 0 && e.y >= 0)
  let placed = 0
  const used = new Set(groundItems.filter(g => (g.level ?? 0) === 0).map(g => keyXY(g.x, g.y)))
  const shuffled = candidates.slice()
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  for (const e of shuffled) {
    if (placed >= cfg.remoteHighTierChestCount) break
    const aggroRange = effectiveAggroRange(e)
    const remote = villageCenter && Math.max(Math.abs(e.x - villageCenter.x), Math.abs(e.y - villageCenter.y)) >= cfg.remoteChestMinVillageDistance
    if (!remote || aggroRange < 1) continue
    const spots = guardedChestSpots(e, used)
    if (!spots.length) continue
    const spot = pick(spots)
    groundItems.push({x: spot.x, y: spot.y, kind: 'chest', tier: cfg.remoteHighTierChestTier, opened: false})
    used.add(keyXY(spot.x, spot.y))
    placed++
  }
}

function spawnEdgeHighTierChests() {
  const cfg = WORLD_GEN_CONFIG.surfaceLoot
  const edgeBand = Math.max(cfg.edgeBandMin, Math.round(Math.min(MAP_W, MAP_H) * cfg.edgeBandFraction))
  const northEdge = (x, y) => y <= edgeBand
  const anyEdge = (x, y) => northEdge(x, y) || x <= edgeBand || x >= MAP_W - 1 - edgeBand || y >= MAP_H - 1 - edgeBand
  const used = new Set(groundItems.filter(g => (g.level ?? 0) === 0).map(g => keyXY(g.x, g.y)))
  for (const n of npcs) used.add(keyXY(n.x, n.y))
  const candidates = enemies.filter(e => e.alive && e.level === 0 && e.tier >= cfg.guardedChestMinEnemyTier)
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]]
  }
  candidates.sort((a, b) => b.tier - a.tier)
  const guarded = new Set()
  let placed = 0
  const placeNear = (accept, limit) => {
    for (const e of candidates) {
      if (placed >= limit) break
      if (guarded.has(e)) continue
      const spots = guardedChestSpots(e, used, accept)
      if (!spots.length) continue
      const spot = pick(spots)
      groundItems.push({x: spot.x, y: spot.y, kind: 'chest', tier: e.tier, opened: false})
      used.add(keyXY(spot.x, spot.y))
      guarded.add(e)
      placed++
    }
  }
  placeNear(northEdge, cfg.northEdgeChestLimit)
  placeNear(anyEdge, cfg.allEdgeChestLimit)
}

function surfaceOrdinaryChestTier(x, y) {
  const cfg = WORLD_GEN_CONFIG.surfaceLoot
  return Math.min(cfg.ordinaryChestMaxTier,
    cfg.ordinaryChestBaseTier + Math.floor((Math.abs(x - spawnPoint.x) + Math.abs(y - spawnPoint.y)) / cfg.chestDistancePerTier))
}

// Submerged treasure requires a real 4–8-step swim to the nearest dry shore.
// Water touching the world border is sea; enclosed water bodies are lakes.
function submergedSurfaceChestCandidates() {
  const cfg = WORLD_GEN_CONFIG.surfaceLoot.submergedChests
  const [minDistance, maxDistance] = cfg.shoreDistanceRange
  const width = MAP_W, height = MAP_H, length = width * height
  const regions = new Int32Array(length).fill(-1)
  const shoreDistances = new Int16Array(length).fill(-1)
  const queue = new Int32Array(length)
  const directions = [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]
  const isDryShore = tile => !!TILE[tile]?.walk &&
    tile !== 'water' && tile !== 'river' && tile !== 'frozenriver'
  const seaRegions = []
  let regionId = 0
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const start = y * width + x
    if (map[y][x] !== 'water' || regions[start] !== -1) continue
    let head = 0, tail = 1, sea = false
    queue[0] = start
    regions[start] = regionId
    while (head < tail) {
      const pos = queue[head++], px = pos % width, py = (pos / width) | 0
      if (px === 0 || py === 0 || px === width - 1 || py === height - 1) sea = true
      for (const [dx, dy] of directions) {
        const nx = px + dx, ny = py + dy
        if (nx < 0 || ny < 0 || nx >= width || ny >= height || map[ny][nx] !== 'water') continue
        const next = ny * width + nx
        if (regions[next] === -1) { regions[next] = regionId; queue[tail++] = next }
      }
    }
    seaRegions[regionId++] = sea
  }

  // Multi-source water-only BFS measures shortest swimming distance from a
  // traversable shore. This uses the player's eight-direction movement model.
  let head = 0, tail = 0
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (map[y][x] !== 'water') continue
    if (!directions.some(([dx, dy]) => isDryShore(map[y + dy]?.[x + dx]))) continue
    const index = y * width + x
    shoreDistances[index] = 1
    queue[tail++] = index
  }
  while (head < tail) {
    const pos = queue[head++], x = pos % width, y = (pos / width) | 0
    if (shoreDistances[pos] >= maxDistance) continue
    for (const [dx, dy] of directions) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || ny < 0 || nx >= width || ny >= height || map[ny][nx] !== 'water') continue
      const next = ny * width + nx
      if (shoreDistances[next] !== -1) continue
      shoreDistances[next] = shoreDistances[pos] + 1
      queue[tail++] = next
    }
  }
  const used = new Set(groundItems.filter(g => (g.level ?? 0) === 0).map(g => keyXY(g.x,g.y)))
  const pools = {sea: [], lake: []}
  const bodies = {sea: new Map(), lake: new Map()}
  for (let y = cfg.placementEdgeMargin; y < height - cfg.placementEdgeMargin; y++)
    for (let x = cfg.placementEdgeMargin; x < width - cfg.placementEdgeMargin; x++) {
      const index = y * width + x, distance = shoreDistances[index]
      if (distance < minDistance || distance > maxDistance || used.has(keyXY(x, y)) || occupied.has(keyXY(x, y))) continue
      const type = seaRegions[regions[index]] ? 'sea' : 'lake'
      const spot = {x, y}
      pools[type].push(spot)
      const region = regions[index]
      let body = bodies[type].get(region)
      if (!body) bodies[type].set(region, body = [])
      body.push(spot)
    }
  return {...pools, bodies:{sea:[...bodies.sea.values()], lake:[...bodies.lake.values()]}}
}

function spawnSubmergedSurfaceChests() {
  const cfg = WORLD_GEN_CONFIG.surfaceLoot.submergedChests
  if (!cfg?.countRange || !cfg?.shoreDistanceRange) return
  const pools = submergedSurfaceChestCandidates()
  // Keep a shared world budget from bunching up in one small basin: each
  // connected water body may spend one chest per 32 eligible tiles (but at
  // least one), and chests within a basin stay at least three tiles apart.
  const basinLimit = spots => Math.max(1, Math.floor(spots.length / 32))
  const basins = {sea: [], lake: []}
  for (const type of ['sea', 'lake']) for (const spots of pools.bodies[type])
    basins[type].push({spots:spots.slice(), capacity:Math.min(basinLimit(spots), spots.length)})
  const capacity = type => basins[type].reduce((sum, basin) => sum + basin.capacity, 0)
  const total = Math.min(pools.sea.length + pools.lake.length, randInt(...cfg.countRange))
  const lakeTarget = Math.min(capacity('lake'), Math.round(total * cfg.lakeShare))
  const seaTarget = Math.min(capacity('sea'), total - lakeTarget)
  const counts = {sea: seaTarget, lake: lakeTarget}
  // When one water class is scarce, fill the remaining budget from the other.
  let remaining = total - seaTarget - lakeTarget
  for (const type of ['sea','lake']) {
    const extra = Math.min(remaining, capacity(type) - counts[type])
    counts[type] += extra
    remaining -= extra
  }
  for (const type of ['sea','lake']) {
    const tokens = []
    for (let i=0; i<basins[type].length; i++)
      for (let n=0; n<basins[type][i].capacity; n++) tokens.push(i)
    for (let i=tokens.length-1; i>0; i--) {
      const j=randInt(0,i)
      const swap=tokens[i]; tokens[i]=tokens[j]; tokens[j]=swap
    }
    let placed=0
    for (const token of tokens) {
      if (placed>=counts[type]) break
      const basin=basins[type][token]
      if (!basin.spots.length) continue
      const index=randInt(0,basin.spots.length-1)
      const {x, y}=basin.spots[index]
      basin.spots=basin.spots.filter(spot => Math.max(Math.abs(spot.x-x),Math.abs(spot.y-y))>2)
      groundItems.push({x, y, kind:'chest', tier:surfaceOrdinaryChestTier(x, y), opened:false})
      placed++
    }
  }
}

function spawnOrdinarySurfaceChests() {
  const cfg = WORLD_GEN_CONFIG.surfaceLoot
  const usedChests = new Set(groundItems.filter(g => (g.level ?? 0) === 0).map(g => keyXY(g.x, g.y)))
  const spots = []
  for (let y = cfg.placementEdgeMargin; y < MAP_H - cfg.placementEdgeMargin; y++) for (let x = cfg.placementEdgeMargin; x < MAP_W - cfg.placementEdgeMargin; x++) {
    const tile = map[y][x]
    if (isWalkable(x, y) && tile !== 'temple' && tile !== 'belltower' && tile !== 'caveentrance' &&
        !nearWitchHut(x, y) && !usedChests.has(keyXY(x, y))) {
      spots.push({x, y})
    }
  }
  const total = Math.min(spots.length, Math.round(spots.length / SURFACE_TILES_PER_CHEST))
  for (let i = 0; i < total; i++) {
    const index = randInt(0, spots.length - 1)
    const {x, y} = spots[index]
    spots[index] = spots[spots.length - 1]
    spots.pop()
    groundItems.push({x, y, kind: 'chest', tier: surfaceOrdinaryChestTier(x, y), opened: false})
  }
}

function rollLooseSupplyVariant(kind) {
  if (!['scrollOfInvisibility','speedpotion'].includes(kind)) return kind
  const variants=kind==='scrollOfInvisibility' ? LOOSE_SCROLL_VARIANTS : LOOSE_CONSUMABLE_VARIANTS
  if (!chance(variants.chance)) return kind
  let roll=rng()*variants.table.reduce((sum,entry)=>sum+entry.weight,0)
  for(const entry of variants.table) {
    roll-=entry.weight
    if(roll<0)return entry.kind
  }
  return kind
}

function rollLooseSupplyKind(kind) {
  // Determine whether this slot produces a spell using the existing supply
  // rules. Only spell results participate in the pool split.
  const result = rollLooseSupplyVariant(kind)
  if (result !== 'idscroll' && isScrollKind(result) && chance(0.5)) return SpellScrolls.roll(1)
  return result
}

function spawnGroundStuff() {
  const cfg = WORLD_GEN_CONFIG.surfaceLoot
  spawnOrdinarySurfaceChests()
  spawnSubmergedSurfaceChests()
  const used = new Set(groundItems.filter(g => (g.level ?? 0) === 0).map(g => keyXY(g.x, g.y)))
  const spots = []
  for (let y = cfg.placementEdgeMargin; y < MAP_H - cfg.placementEdgeMargin; y++) {
    for (let x = cfg.placementEdgeMargin; x < MAP_W - cfg.placementEdgeMargin; x++) {
      if (!isWalkable(x,y) || ['temple','belltower','caveentrance'].includes(map[y][x]) ||
          nearWitchHut(x, y) || used.has(keyXY(x,y))) continue
      spots.push({x,y})
    }
  }
  for (const [kind,count] of [['potion',cfg.loosePotions], ['scrollOfInvisibility',cfg.looseScrolls],
    ['speedpotion',cfg.looseSpeedPotions], ['herb',cfg.looseHerbs], ['mushroom',cfg.looseMushrooms]]) {
    for (let i=0;i<count && spots.length;i++) {
      const index=randInt(0,spots.length-1), spot=spots[index]
      spots[index]=spots[spots.length-1];spots.pop()
      const dropKind=rollLooseSupplyKind(kind)
      groundItems.push({...spot,kind:dropKind})
    }
  }
  groundItems.push(...Wands.looseWandDrops(spots))
  // A handful of equipment pieces are buried beneath surface sand. Their
  // positions and items are fixed during world generation; digging merely
  // reveals the predetermined object rather than rolling forage loot.
  const occupiedGround = new Set(groundItems.filter(g => (g.level ?? 0) === 0).map(g => keyXY(g.x, g.y)))
  const sandSpots = []
  for (let y = cfg.placementEdgeMargin; y < MAP_H - cfg.placementEdgeMargin; y++) for (let x = cfg.placementEdgeMargin; x < MAP_W - cfg.placementEdgeMargin; x++) {
    if (map[y][x] !== 'sand' || occupiedGround.has(keyXY(x, y)) || occupied.has(keyXY(x, y))) continue
    sandSpots.push({x, y})
  }
  for (let i = 0; i < cfg.buriedGearCount && sandSpots.length; i++) {
    const spot = sandSpots.splice(randInt(0, sandSpots.length - 1), 1)[0]
    const tier = Math.min(cfg.buriedGearMaxTier, 1 + Math.floor((Math.abs(spot.x - spawnPoint.x) + Math.abs(spot.y - spawnPoint.y)) / cfg.chestDistancePerTier))
    let item
    if (i < cfg.buriedGearArtifactCount) {
      item = makeArtifactItem(randInt(...cfg.buriedArtifactTierRange), 0, {gearOnly:true})
    } else {
      const gearRoll = rng()
      item = gearRoll < cfg.buriedWeaponChance ? makeWeaponItem(tier)
        : gearRoll < cfg.buriedWeaponChance + cfg.buriedArmorChance ? makeArmorItem(tier)
        : makeShieldItem(tier)
    }
    groundItems.push({x: spot.x, y: spot.y, kind: 'buriedgear', item})
  }
  // Two rarer buried finds are full artifacts. Their artifact tier is rolled
  // independently during world generation, and they remain hidden until dug up.
  for (let i = 0; i < cfg.buriedArtifactCount && sandSpots.length; i++) {
    const spot = sandSpots.splice(randInt(0, sandSpots.length - 1), 1)[0]
    const item = makeArtifactItem(randInt(cfg.buriedArtifactTierRange[0], cfg.buriedArtifactTierRange[1]))
    groundItems.push({x: spot.x, y: spot.y, kind: 'buriedartifact', item})
  }
}

function assignVillageHutNames() {
  if (!villageHuts.length) return
  const oddName = Object.values(cemeteryTombstones).find(t => t.odd)?.name
  villageHuts.forEach(h => { h.name = null; h.mausoleum = false })

  // The first generated hut is the stable mausoleum hut. Its name comes
  // directly from the anomalous dwarven tombstone; no RNG is used for it.
  const mausoleumHut = villageHuts[0]
  if (oddName) {
    mausoleumHut.name = oddName
    mausoleumHut.mausoleum = true
    mausoleumHutPos = {x: mausoleumHut.x, y: mausoleumHut.y}
  }

  // Draw without replacement, so even duplicate entries in the name list
  // cannot give two peasants the same name. Keep the odd tombstone name reserved.
  const availableNames = [...new Set(HUMAN_NAMES)].filter(name => name !== oddName)
  for (let i = 1; i < villageHuts.length; i++) {
    if (!availableNames.length) throw new Error('Not enough unique human names for the village huts.')
    villageHuts[i].name = availableNames.splice(randInt(0, availableNames.length - 1), 1)[0]
  }
  // Keep the Black Key hut's special inspection separate. The selected
  // ordinary hut holds one fixed improvised weapon until it is claimed.
  const ordinaryHuts = villageHuts.filter(h => !h.mausoleum)
  if (ordinaryHuts.length) {
    const hut = pick(ordinaryHuts)
    hut.startingWeapon = pick(STARTING_WEAPONS)
    hut.startingWeaponTaken = false
  }
  // Keep the guaranteed gold in a different hut from the starting weapon.
  // Amounts and the other huts' 20% rolls are fixed at world creation.
  const goldHuts = ordinaryHuts.filter(h => !h.startingWeapon)
  if (goldHuts.length) {
    const guaranteedHut = pick(goldHuts)
    for (const hut of goldHuts) {
      if (hut !== guaranteedHut && !chance(WORLD_GEN_CONFIG.village.optionalGoldChance)) continue
      hut.goldLoot = randInt(WORLD_GEN_CONFIG.village.goldRange[0], WORLD_GEN_CONFIG.village.goldRange[1])
      hut.goldLootTaken = false
      if (hut === guaranteedHut) hut.guaranteedGold = true
    }
  }
}

function placeCemetery() {
  let forest = null
  for (let y = 3; y < MAP_H - 3 && !forest; y++) for (let x = 3; x < MAP_W - 3 && !forest; x++) if (map[y][x] === 'ancientForest') forest = {
    x,
    y
  }
  if (!forest) return
  cemeteryTombstones = {}
  let placed = 0, oddIndex = randInt(0, 5)
  const shapes = [[[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]], [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]], [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]]]
  let shape = pick(shapes), origin = null
  for (let attempt = 0; attempt < 100 && !origin; attempt++) {
    const candidate = {x: forest.x + randInt(-8, 8), y: forest.y + randInt(-8, 8)}
    if (shape.every(([sx, sy]) => {
      const x = candidate.x + sx, y = candidate.y + sy
      return x >= 2 && y >= 2 && x < MAP_W - 2 && y < MAP_H - 2 && isWalkable(x, y) && map[y][x] !== 'ancientForest' && map[y][x] !== 'temple' && map[y][x] !== 'belltower' && map[y][x] !== 'ruinedchapel' && map[y][x] !== 'village'
    })) origin = candidate
    else if (attempt === 99) {
      for (const alt of shapes) {
        for (let y = forest.y - 10; y <= forest.y + 15 && !origin; y++) for (let x = forest.x - 10; x <= forest.x + 15 && !origin; x++) if (alt.every(([sx, sy]) => isWalkable(x + sx, y + sy) && map[y + sy][x + sx] !== 'ancientForest' && map[y + sy][x + sx] !== 'village')) {
          shape = alt
          origin = {x, y}
        }
      }
    }
  }
  if (!origin) return
  for (const [sx, sy] of shape) {
    const x = origin.x + sx, y = origin.y + sy
    if (!isWalkable(x, y) || map[y][x] === 'ancientForest' || map[y][x] === 'temple' || map[y][x] === 'ruinedchapel' || map[y][x] === 'village') continue
    const name = pick(ARTIFACT_NAMES_DWARF)
    const n = typeof name === 'string' ? name : (name.name || 'Unknown Dwarf')
    const death = placed === oddIndex ? randInt(701, 780) : randInt(520, 700)
    const birth = placed === oddIndex ? death - 70 : Math.max(120, death - randInt(35, 80))
    tileUnderlays[keyXY(x, y)] = tileUnderlays[keyXY(x, y)] || map[y][x]
    map[y][x] = 'grave'
    cemeteryTombstones[keyXY(x, y)] = {
      name: n,
      birth,
      death,
      odd: placed === oddIndex,
      inscription: `The tombstone bears the name ${n}. Born ${birth}, died ${death}.`
    }
    placed++
  }
  const graveKeys = Object.keys(cemeteryTombstones)
  if (graveKeys.length) {
    const [gx, gy] = graveKeys[0].split(',').map(Number)
    const chapelSpot = DIRS8.map(([dx, dy]) => ({
      x: gx + dx,
      y: gy + dy
    })).find(p => isWalkable(p.x, p.y) && map[p.y][p.x] !== 'grave')
    if (chapelSpot) {
      const key = keyXY(chapelSpot.x, chapelSpot.y)
      tileUnderlays[key] = tileUnderlays[key] || map[chapelSpot.y][chapelSpot.x]
      map[chapelSpot.y][chapelSpot.x] = 'ruinedchapel'
    }
  }
  const gh = ENEMY_TEMPLATES.find(t => t.name === 'Ghoul')
}

function spawnCemeteryGhouls() {
  const gh = ENEMY_TEMPLATES.find(t => t.name === 'Ghoul')
  if (!gh) return
  const graves = Object.keys(cemeteryTombstones).map(k => k.split(',').map(Number))
  if (!graves.length) return
  for (let i = 0; i < 3; i++) {
    const [gx, gy] = graves[i % graves.length]
    const x = gx + 1, y = gy
    if (!isWalkable(x, y) || occupied.has(keyXY(x, y))) continue
    const enemy = {
      name: 'Ghoul',
      baseName: 'Ghoul',
      tier: gh.tier,
      hp: gh.hp,
      maxHp: gh.hp,
      atk: gh.atk,
      def: gh.def,
      spd: gh.spd,
      aggro: gh.aggro ?? AGGRO_RANGE,
      x,
      y,
      homeX: x,
      homeY: y,
      level: 0,
      alive: true,
      humanoid: true,
      abilities: [],
      prefix: null, equipment: null
    }
    prepareEnemyEquipment(enemy)
    addEnemy(enemy)
    occupied.add(keyXY(x, y))
  }
}

function ensureGravediggerGrave() {
  const digger = npcs.find(n => n.name === 'Gravedigger')
  if (!digger || !surfaceMap) return
  const sx = gravediggerGraveKey && +gravediggerGraveKey.split(',')[0],
    sy = gravediggerGraveKey && +gravediggerGraveKey.split(',')[1]
  if (gravediggerGraveKey && surfaceMap[sy]?.[sx] === 'grave') return
  // Only the saved reference identifies this grave; cemetery graves are unrelated.
  // Use his home so NPC wandering never moves the landmark.
  const homeX = digger.homeX ?? digger.x, homeY = digger.homeY ?? digger.y
  for (let radius = 1; radius <= 20; radius++) for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue
    const gx = homeX + dx, gy = homeY + dy, key = keyXY(gx, gy)
    const walkable = TILE[surfaceMap[gy]?.[gx]]?.walk
    if (!walkable || npcs.some(n => n.x === gx && n.y === gy) || surfaceMap[gy][gx] === 'temple' || surfaceMap[gy][gx] === 'river' || surfaceMap[gy][gx] === 'water' || surfaceMap[gy][gx] === 'belltower' || surfaceMap[gy][gx] === 'grave' || surfaceMap[gy][gx] === 'village') continue
    const blocker = enemies.find(e => e.alive && e.level === 0 && e.x === gx && e.y === gy)
    if (blocker) {
      blocker.alive = false
      occupied.delete(key)
      enemies = enemies.filter(e => e !== blocker)
    }
    tileUnderlays[key] = surfaceMap[gy][gx]
    surfaceMap[gy][gx] = 'grave'
    if (currentZ === 0) map[gy][gx] = 'grave'
    gravediggerGraveKey = key
    return
  }
}

function clearGroundItemsUnderMerchant() {
  const merchant = npcs.find(n => n.name === 'Merchant')
  if (!merchant) return
  // Clear generated loot obstructing the merchant, never a player-owned drop.
  groundItems = groundItems.filter(g => ['droppeditem','playerremains','stolenloot'].includes(g.kind) || Mining.isMineralKind(g.kind) ||
    !((g.level ?? 0) === 0 && g.x === merchant.x && g.y === merchant.y))
}

// Mirrors the canopy overlay used by the renderer: forest tiles, lone
// grassland trees and swamp dead trees hide any ground actor standing on
// them. NPC spawn and wander checks must reject these tiles.
function surfaceTreeCoverAt(x, y, terrain = surfaceMap) {
  const tile = terrain?.[y]?.[x]
  if (!tile) return false
  if (grasslandTrees.has(keyXY(x, y))) return true
  if (tile === 'forest' || tile === 'taiga' || tile === 'ancientForest') return true
  if (tile !== 'swamp' && tile !== 'swamppool') return false
  if (DIRS8.some(([dx, dy]) => terrain[y + dy]?.[x + dx] === 'witchhut')) return false
  const treeChance = (tile === 'swamppool' ? 0.38 : 0.52) * 0.7
  return worldDecorationRoll(x, y, 701) < treeChance
}

function npcCanTraverseSurface(x, y) {
  if (!isWalkable(x, y)) return false
  const tile = map[y][x]
  return tile !== 'river' && tile !== 'water' && tile !== 'swamppool' &&
    !isLakeIce(tile) && tile !== 'forest' && !surfaceTreeCoverAt(x, y, map)
}

function templeNpcCandidates(maxDistance) {
  const distances = new Map([[keyXY(spawnPoint.x, spawnPoint.y), 0]])
  const queue = [{x: spawnPoint.x, y: spawnPoint.y}]
  const candidates = []
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]
    const distance = distances.get(keyXY(cur.x, cur.y))
    if (distance >= maxDistance) continue
    for (const [dx, dy] of DIRS8) {
      const x = cur.x + dx, y = cur.y + dy
      const key = keyXY(x, y)
      if (distances.has(key) || !npcCanTraverseSurface(x, y)) continue
      const nextDistance = distance + 1
      distances.set(key, nextDistance)
      queue.push({x, y})
      if (nextDistance >= WORLD_GEN_CONFIG.npcs.minOriginDistance && nextDistance <= maxDistance)
        candidates.push({x, y, distance: nextDistance})
    }
  }
  return candidates
}

function spawnNpcs() {
  const cfg = WORLD_GEN_CONFIG.npcs
  npcs = []
  gravediggerGraveKey = null
  const nearTemple = templeNpcCandidates(cfg.templeMaxWalkDistance)
  for (const tmpl of NPC_TEMPLATES) {
    if (tmpl.placement === 'shoreline') continue
    let x, y
    if (tmpl.placement === 'swamp') {
      const spot = witchSpawnSpot()
      if (tmpl.name !== 'Witch' || !spot ||
          !occupied.has(keyXY(spot.x, spot.y)) ||
          !npcCanTraverseSurface(spot.x, spot.y) ||
          !surfaceReachableFromTemple().has(keyXY(spot.x, spot.y)) ||
          enemies.some(e => e.alive && (e.level ?? 0) === 0 && e.x === spot.x && e.y === spot.y) ||
          groundItems.some(g => (g.level ?? 0) === 0 && g.x === spot.x && g.y === spot.y) ||
          npcs.some(n => n.x === spot.x && n.y === spot.y))
        throw new Error('The Witch cannot occupy her reserved swamp neighbour.')
      x = spot.x
      y = spot.y
    } else if (tmpl.name === 'Drunk') {
      let tries = 0
      do {
        x = randInt(Math.max(cfg.edgeMargin, spawnPoint.x - cfg.drunkSpread), Math.min(MAP_W - cfg.edgeMargin - 1, spawnPoint.x + cfg.drunkSpread))
        y = randInt(Math.max(cfg.edgeMargin, spawnPoint.y - cfg.drunkSpread), Math.min(MAP_H - cfg.edgeMargin - 1, spawnPoint.y + cfg.drunkSpread))
        tries++
      } while ((!npcCanTraverseSurface(x, y) || grasslandTrees.has(keyXY(x, y)) || map[y][x] === 'temple' || map[y][x] === 'belltower' || map[y][x] === 'village' || occupied.has(keyXY(x, y))) && tries < cfg.placementTries)
      if (tries >= cfg.placementTries) continue
    } else {
      const available = nearTemple.filter(pos => {
        const tile = map[pos.y][pos.x]
        if (tile === 'temple' || tile === 'belltower' || tile === 'village') return false
        if (occupied.has(keyXY(pos.x, pos.y)) || grasslandTrees.has(keyXY(pos.x, pos.y))) return false
        if (tmpl.name === 'Merchant' && groundItems.some(g => (g.level ?? 0) === 0 && g.x === pos.x && g.y === pos.y)) return false
        return true
      })
      if (!available.length) continue
      const chosen = available[randInt(0, available.length - 1)]
      x = chosen.x
      y = chosen.y
    }
    const npc = {
      name: tmpl.name,
      lines: linesForNpcTemplate(tmpl),
      free: !!tmpl.free,
      static: !!tmpl.static,
      trades: !!tmpl.trades,
      services: !!tmpl.services,
      portrait: tmpl.portrait,
      x,
      y,
      homeX: x,
      homeY: y
    }
    npcs.push(npc)
    occupied.add(keyXY(x, y))
    if (tmpl.name === 'Gravedigger') {
      // A lone grave kept right next to him - fitting company for his line
      // of work (and a quiet nod to his own unanswered questions).
      for (const [dx, dy] of DIRS8) {
        const gx = x + dx, gy = y + dy
        if (!isWalkable(gx, gy) || occupied.has(keyXY(gx, gy))) continue
        if (map[gy][gx] === 'grave' || map[gy][gx] === 'river' || map[gy][gx] === 'water' || map[gy][gx] === 'temple' || map[gy][gx] === 'belltower' || map[gy][gx] === 'village') continue
        tileUnderlays[keyXY(gx, gy)] = map[gy][gx]
        map[gy][gx] = 'grave'
        surfaceMap[gy][gx] = 'grave'
        gravediggerGraveKey = keyXY(gx, gy)
        break
      }
    }
  }
  ensureGravediggerGrave()
}

// Surface spider nests are cosmetic only: generate after the final map rotation,
// from final coordinates without advancing the replay-sensitive RNG stream.
function spawnSurfaceSpiderWebs(roll) {
  const occupiedProps = new Set([...groundItems.filter(g => (g.level ?? 0) === 0),
    ...enemies.filter(e => e.alive && (e.level ?? 0) === 0),
    ...npcs].map(e => keyXY(e.x, e.y)))
  const used = new Set()
  for (const spider of enemies) {
    if (!spider.alive || (spider.level ?? 0) !== 0 || (spider.baseName || spider.name) !== 'Giant Spider') continue
    // Two or three tile steps from the spawn point, never on or next to
    // the spider. Use Chebyshev distance like the game's other radii.
    const sites = []
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const distance = Math.max(Math.abs(dx), Math.abs(dy))
      if (distance < 2 || distance > 3) continue
      const x = spider.x + dx, y = spider.y + dy, key = keyXY(x, y)
      if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue
      if (surfaceMap[y]?.[x] !== 'grass' || grasslandTrees.has(key)) continue
      if (occupiedProps.has(key) || used.has(key)) continue
      sites.push({x,y,rank:roll(x,y,31)})
    }
    sites.sort((a,b) => a.rank - b.rank || a.y - b.y || a.x - b.x)
    let count = 0
    for (const site of sites) {
      if (count >= 2) break
      if (roll(site.x,site.y,37) >= 0.45) continue
      caveDecorations.push({x:site.x,y:site.y,kind:'web',level:0,levelKind:'surface',caveIndex:-1})
      used.add(keyXY(site.x,site.y))
      count++
    }
  }
}

// One-time old spoor: never consumes turn RNG, never expires or enforces
// wandering behavior. Direction points toward the original source beast only.
function spawnDeepCaveSpoor(){
  caveSpoor=[]
  const layer=deepLevels[0],cfg=WORLD_GEN_CONFIG.cavePopulation.spoor
  if(!layer?.complexes?.length||!cfg)return
  const occupied=new Set([...groundItems.filter(g=>g.level===-2&&g.levelKind==='chain'),
    ...enemies.filter(e=>e.alive&&e.level===-2&&e.levelKind==='chain')].map(e=>keyXY(e.x,e.y)))
  const directions=[[0,-1],[1,0],[0,1],[-1,0]]
  for(const complex of layer.complexes){
    const living=enemies.filter(e=>e.alive&&e.level===-2&&e.levelKind==='chain'&&
      complex.members.includes(e.caveIndex)&&caveSpoorEligibleSpecies(e.baseName||e.name))
    if(!living.length)continue
    const entrances=complex.members.flatMap(i=>layer.caves[i]?.entrances||[])
    const samples=[]
    // Multi-source walks stay entirely within the already connected complex.
    const visited=new Set(),queue=[]
    for(const entry of entrances){const k=keyXY(entry.x,entry.y)
      if(!visited.has(k)){visited.add(k);queue.push({...entry,d:0,origin:entry})}}
    for(let head=0;head<queue.length;head++){
      const p=queue[head]
      if(p.d>=cfg.distanceRange[1])continue
      for(const [dx,dy] of directions){const x=p.x+dx,y=p.y+dy,k=keyXY(x,y)
        if(visited.has(k)||!['caveup','cavefloor2'].includes(layer.map[y]?.[x]))continue
        visited.add(k);queue.push({x,y,d:p.d+1,origin:p.origin})
      }
    }
    const chanceForEntrance=cfg.entranceChanceRange[0]+rng()*(cfg.entranceChanceRange[1]-cfg.entranceChanceRange[0])
    const candidates=queue.filter(p=>p.d>=cfg.distanceRange[0]&&p.d<=cfg.distanceRange[1]&&
      layer.map[p.y]?.[p.x]==='cavefloor2'&&!occupied.has(keyXY(p.x,p.y)))
    function lay(pool,source){
      if(!pool.length||caveSpoor.filter(s=>s.complexId===complex.id).length>=cfg.maxPerComplex)return false
      const p=pick(pool),beast=source||pick(living)
      const direction=trackDirection(beast.x-p.x,beast.y-p.y)
      if(direction===null)return false
      const owner=complex.members.find(i=>layer.caveMaps[i][p.y]?.[p.x]==='cavefloor2')
      caveSpoor.push({x:p.x,y:p.y,level:-2,levelKind:'chain',caveIndex:owner??complex.members[0],
        species:beast.baseName||beast.name,direction,complexId:complex.id})
      occupied.add(keyXY(p.x,p.y))
      return true
    }
    for(const entry of entrances)if(chance(chanceForEntrance)){
      const pool=candidates.filter(p=>p.origin.x===entry.x&&p.origin.y===entry.y&&
        !occupied.has(keyXY(p.x,p.y)))
      if(!pool.length)continue
      const count=randInt(1,cfg.maxPerEntrance)
      for(let i=0;i<count;i++){
        const options=pool.filter(p=>!occupied.has(keyXY(p.x,p.y)))
        if(!options.length)break
        const local=living.filter(e=>Math.abs(e.x-entry.x)+Math.abs(e.y-entry.y)<=32)
        const source=local.length&&chance(cfg.nearbySpeciesBias)?pick(local):pick(living)
        lay(options,source)
      }
    }
    for(const territory of layer.territories.filter(t=>t.complexId===complex.id)){
      if(!chance(cfg.territoryChance))continue
      const pool=candidates.filter(p=>!occupied.has(keyXY(p.x,p.y))&&
        Math.abs(p.x-territory.anchor.x)+Math.abs(p.y-territory.anchor.y)<=15)
      lay(pool)
    }
  }
}

// The cosmetic pass uses coordinate hashes, not the combat/world RNG stream.
function worldDecorationRoll(x, y, level) {
  let n = WORLD_SEED ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(level, 1274126177)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

// Headwater outlets are scenery only. Prefer the actual recorded downhill
// direction; for a crater without one, select an adjacent channel endpoint.
// A diagonal outlet must not paint over a landmark, water or forest corner.
function mountainSpringOutlet(grid, spring) {
  const {x,y} = spring
  if (!['mountain','snowmountain'].includes(grid[y]?.[x])) return null
  const river = (x,y) => ['river','frozenriver'].includes(grid[y]?.[x])
  const valid = ({x:tx,y:ty}) => {
    const dx = tx-x, dy = ty-y
    return Math.max(Math.abs(dx),Math.abs(dy)) === 1 && river(tx,ty) &&
      (!dx || !dy || [grid[y]?.[tx],grid[ty]?.[x]].every(t =>
        ['grass','sand','snow','hill','mountain','snowmountain'].includes(t)))
  }
  if (spring.outlet) return valid(spring.outlet) ? spring.outlet : null
  const candidates = []
  for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
    const outlet = {x:x+dx,y:y+dy}
    if (!valid(outlet)) continue
    let neighbors = 0
    for (let oy=-1;oy<=1;oy++) for (let ox=-1;ox<=1;ox++)
      if ((ox || oy) && river(outlet.x+ox,outlet.y+oy)) neighbors++
    candidates.push({outlet,neighbors,distance:Math.abs(dx)+Math.abs(dy)})
  }
  candidates.sort((a,b) => a.neighbors-b.neighbors || a.distance-b.distance ||
    a.outlet.y-b.outlet.y || a.outlet.x-b.outlet.x)
  return candidates[0]?.outlet ?? null
}

// The workshop occupies an existing safe floor tile, not a new map or
// blocking obstacle. The same candidate rule preflights populated geometry
// and selects the final (rotated) location in the deterministic scenery pass.
// Permanent furniture must not cut off passages or vertical connections.
// Every cardinal exit around a candidate has to remain connected through the
// surrounding 3x3 ring after its center becomes solid. This is a local,
// deterministic sufficient condition for preserving full-floor connectivity.
function furnitureSiteKeepsRoutes(grid, x, y, blocked = new Set()) {
  const options = [[0,-1],[1,0],[0,1],[-1,0]]
  const passable = (dx,dy) => grid[y+dy]?.[x+dx] === 'marble' &&
    !blocked.has(keyXY(x+dx,y+dy))
  const exits=options.filter(([dx,dy])=>passable(dx,dy))
  if(exits.length<2) return false
  const available=new Set()
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
    if((dx||dy) && passable(dx,dy)) available.add(keyXY(x+dx,y+dy))
  const connected=new Set([keyXY(x+exits[0][0],y+exits[0][1])])
  const queue=[...connected]
  for(let i=0;i<queue.length;i++) {
    const [qx,qy]=queue[i].split(',').map(Number)
    for(const [dx,dy] of options) {
      const nx=qx+dx,ny=qy+dy,k=keyXY(nx,ny)
      if(available.has(k) && !connected.has(k)) {connected.add(k);queue.push(k)}
    }
  }
  return exits.every(([dx,dy])=>connected.has(keyXY(x+dx,y+dy)))
}

// Leave the immediate eight-neighbour approach of every door free of fixed
// scenery, including open arches and collapsed secondary ports.
function dwarvenDoorwayBuffer(layer) {
  const keys=new Set()
  const add=(x,y)=>{
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
      keys.add(keyXY(x+dx,y+dy))
  }
  for(const room of layer.rooms||[]) for(const p of (room.doorways||[]).flat()) add(p.x,p.y)
  for(const room of layer.rooms||[]) if(room.prisonCellDoorCandidate)
    add(room.prisonCellDoorCandidate.x,room.prisonCellDoorCandidate.y)
  for(let y=0;y<layer.map.length;y++)for(let x=0;x<layer.map[y].length;x++)
    if(layer.map[y][x]==='dwarvengate' || /^dwarven(?:door|prisondoor|gate)(?:open|closed|locked|breached)$/.test(layer.map[y][x])) add(x,y)
  return keys
}

function dwarvenCrusherFootprint(layer) {
  return new Set((layer.hazards || []).filter(h=>h.type==='crusher')
    .flatMap(h=>h.geometry.dangerTiles.map(p=>keyXY(p.x,p.y))))
}

function dwarvenObjectPlacementExclusions(layer) {
  const keys=dwarvenDoorwayBuffer(layer)
  for (const xy of dwarvenCrusherFootprint(layer)) keys.add(xy)
  return keys
}

function dwarvenWallAdjacent(cm,x,y) {
  return [[0,-1],[0,1],[-1,0],[1,0]].some(([dx,dy])=>cm[y+dy]?.[x+dx]==='dwarvenwall')
}

// The unthemed Fort uses its actual floor geometry: corridors are 2-3 tiles
// wide, so require a broad 4x4 floor patch rather than a narrow passage.
function fortWorkshopRoomSite(fortMask,x,y) {
  for(let oy=-3;oy<=0;oy++)for(let ox=-3;ox<=0;ox++){
    let room=true
    for(let dy=0;dy<4&&room;dy++)for(let dx=0;dx<4;dx++)
      if(fortMask[y+oy+dy]?.[x+ox+dx]!=='marble') {room=false;break}
    if(room)return true
  }
  return false
}

function workshopSites(layer,z) {
  const fort=layer.kind==='dwarvenFort'
  const descriptor=fort?layer.caves?.[dwarvenRuin?.caveIndex]:layer.caves?.[0]
  const start=descriptor?.entrances?.[0]
  if (!start) return []
  const cm=layer.map
  const fortMask=fort?layer.caveMaps?.[dwarvenRuin.caveIndex]:null
  const blocked=new Set()
  const taken=new Set([...groundItems,...enemies.filter(e=>e.alive),...caveSpoor,...npcs]
    .filter(e=>(e.level??0)===z).map(e=>keyXY(e.x,e.y)))
  for (const g of groundItems) if (g.level===z && g.kind==='dwarvenstove') blocked.add(keyXY(g.x,g.y))
  for (const trap of layer.traps||[]) {
    if (trap.trigger) blocked.add(keyXY(trap.trigger.x,trap.trigger.y))
    if (trap.emitter) taken.add(keyXY(trap.emitter.x,trap.emitter.y))
  }
  // Avoid active hazard rooms instead of placing an interactive object among
  // gas vents or a crusher's moving tiles. Nothing modifies the terrain.
  const suitable=new Set(['Workshop','Forge','Storage','Armory'])
  const excluded=(layer.rooms||[]).filter(r=>r.stairRoom || r.landmark || r.gallery ||
    r.gasChamber || r.crusherReserved || r.vaultType || !suitable.has(r.archetype) ||
    dwarvenRoomInterior(r).some(p=>['dwarvenbed','dwarvenbedbarricade','dwarvenshelf'].includes(cm[p.y]?.[p.x])) ||
    (layer.hazards||[]).some(h=>h.roomId===r.id))
  const inside=(r,x,y)=>x>r.x&&x<r.x+r.w-1&&y>r.y&&y<r.y+r.h-1
  const doorBuffer=dwarvenDoorwayBuffer(layer)
  const entrances=(layer.caves||[]).flatMap(c=>c.entrances||[])
  const reachable=DungeonTraps.safeReachable(cm,start,blocked)
  const clearance=Crafting.clearance()
  const tiles=[]
  const rooms=fort?[]:(layer.rooms||[]).filter(r=>!excluded.includes(r))
  const isSafe=(x,y)=>cm[y]?.[x]==='marble' && (!fortMask || fortMask[y]?.[x]==='marble') &&
    reachable.has(keyXY(x,y)) && !taken.has(keyXY(x,y)) && !blocked.has(keyXY(x,y)) &&
    !entrances.some(e=>Math.max(Math.abs(e.x-x),Math.abs(e.y-y))<=clearance) &&
    !doorBuffer.has(keyXY(x,y)) &&
    !DIRS8.some(([dx,dy])=>['dwarvenfortexit','dwarvenstairsup','dwarvenstairsdown',
      'dwarvenminessealed'].includes(cm[y+dy]?.[x+dx])) &&
    !excluded.some(r=>inside(r,x,y))
  for (let y=1;y<MAP_H-1;y++) for (let x=1;x<MAP_W-1;x++) {
    if (!isSafe(x,y) || !furnitureSiteKeepsRoutes(cm,x,y,blocked) ||
        ![[0,-1],[0,1],[-1,0],[1,0]].some(([dx,dy])=>isSafe(x+dx,y+dy))) continue
    const room=rooms.find(r=>inside(r,x,y))
    if (fort) {
      if (!fortWorkshopRoomSite(fortMask,x,y) ||
          (descriptor.kitchenRoom && inside(descriptor.kitchenRoom,x,y))) continue
    } else if (!room) continue
    const rank=room?.archetype==='Workshop'?0:1
    tiles.push({x,y,rank})
  }
  return tiles
}

function validateWorkshopCandidates() {
  return deepLevels.every((layer,i)=>!['dwarvenFort','dwarvenRuins'].includes(layer?.kind) ||
    !!dwarvenRuinsImportedSource(layer) || workshopSites(layer,chainZForDepth(i+2)).length>0)
}

// Keep natural and abandoned-world props on the existing saved decoration layer.
function spawnNaturalDecorations(roll) {
  const cfg = WORLD_GEN_CONFIG.worldDecorations
  const occupied = new Set([...groundItems, ...enemies.filter(e => e.alive), ...npcs, ...caveSpoor]
    .map(e => `${e.level ?? 0}:${keyXY(e.x,e.y)}`))
  const used = new Set(caveDecorations.map(p => `${p.level}:${keyXY(p.x,p.y)}`))
  const furniture= new Map()
  for(const p of caveDecorations.filter(p=>p.kind==='workshop' || p.kind==='alcohol-barrel')) {
    if(!furniture.has(p.level)) furniture.set(p.level,new Set())
    furniture.get(p.level).add(keyXY(p.x,p.y))
  }
  for(const g of groundItems.filter(g=>g.kind==='dwarvenstove')) {
    if(!furniture.has(g.level)) furniture.set(g.level,new Set())
    furniture.get(g.level).add(keyXY(g.x,g.y))
  }
  const objectExclusions=new Map(deepLevels.flatMap((layer,i)=>
    ['dwarvenFort','dwarvenRuins'].includes(layer?.kind)
      ? [[chainZForDepth(i+2),dwarvenObjectPlacementExclusions(layer)]] : []))
  const add = (level, kind, site, caveIndex = -1) => {
    const id = `${level}:${keyXY(site.x,site.y)}`
    if (used.has(id) || occupied.has(id) ||
        objectExclusions.get(level)?.has(keyXY(site.x,site.y))) return false
    if ((kind==='workshop' || kind==='alcohol-barrel') &&
        !furnitureSiteKeepsRoutes(deepLevels[-level-2].map,site.x,site.y,furniture.get(level))) return false
    caveDecorations.push({x:site.x,y:site.y,kind,level,
      levelKind:level===0?'surface':'chain',caveIndex,
      ...(kind==='alcohol-barrel'?{alePortions:Waterskins.barrelCapacity()}:{})})
    used.add(id)
    if (kind==='workshop' || kind==='alcohol-barrel') {
      if(!furniture.has(level)) furniture.set(level,new Set())
      furniture.get(level).add(keyXY(site.x,site.y))
    }
    return true
  }
  const scatter = (level, kind, sites, count, salt, spacing = 0, caveIndex = -1) => {
    const ranked = sites.map(({x,y}) => ({x,y,rank:roll(x+salt*37,y-salt*19,level+salt)}))
      .sort((a,b) => a.rank-b.rank || a.y-b.y || a.x-b.x)
    const chosen = []
    for (const site of ranked) {
      if (chosen.length >= count) break
      if (chosen.some(p => Math.max(Math.abs(site.x-p.x),Math.abs(site.y-p.y)) < spacing)) continue
      if (add(level,kind,site,caveIndex)) chosen.push(site)
    }
    return chosen.length
  }
  const nearby = (grid,x,y,types,radius=1) => {
    for (let dy=-radius;dy<=radius;dy++) for(let dx=-radius;dx<=radius;dx++) {
      if (!dx && !dy) continue
      if (types.includes(grid[y+dy]?.[x+dx])) return true
    }
    return false
  }
  const clearOfHuts = (x,y,distance) => villageHuts.every(h =>
    Math.max(Math.abs(x-h.x),Math.abs(y-h.y)) >= distance)
  const surface = [], wet = []
  for (let y=3;y<MAP_H-3;y++) for(let x=3;x<MAP_W-3;x++) {
    const tile = surfaceMap[y][x],site={x,y}
    if (tile==='grass' &&
        !grasslandTrees.has(keyXY(x,y)) && clearOfHuts(x,y,5) &&
        Math.max(Math.abs(x-spawnPoint.x),Math.abs(y-spawnPoint.y))>=7 &&
        (!tower || x<tower.x-2 || x>tower.x+tower.size+1 ||
          y<tower.y-2 || y>tower.y+tower.size+1)) surface.push(site)
    if (tile==='water') wet.push(site)
  }
  const dry = surface
  const nearForest = dry.filter(p=>nearby(surfaceMap,p.x,p.y,['forest','taiga','ancientForest'],2))
  const nearHills = dry.filter(p=>nearby(surfaceMap,p.x,p.y,['hill'],2))
  const nearMountains = dry.filter(p=>nearby(surfaceMap,p.x,p.y,['mountain','snowmountain'],3))
  const nearRiver = surface.filter(p=>nearby(surfaceMap,p.x,p.y,['water','river'],1))
  const hermit = npcs.find(n => n.name === FISHERMAN_NAME)
  if (hermit) {
    const water = fishermanWaterRegions()
    const target = fishermanBestTarget(hermit,
      fishermanEligibleTargets(fishermanBanks(fishermanFootReachable(),water),fishermanBlockedTiles()),water)
    if (target) {
      // The target bank is often sand, which the generic surface-decoration
      // candidate list excludes. Keep fish remains close to that shoreline.
      const clues = []
      for (let dy=-3;dy<=3;dy++) for (let dx=-3;dx<=3;dx++) {
        const x=target.x+dx,y=target.y+dy
        if (['grass','sand'].includes(surfaceMap[y]?.[x]) &&
            !grasslandTrees.has(keyXY(x,y)) &&
            nearby(surfaceMap,x,y,['water','river'],2)) clues.push({x,y})
      }
      scatter(0,'fishbone',clues,4,109,1)
    }
  }
  scatter(0,'stone-skull-altar',nearHills.length?nearHills:dry,1,11)
  const distantTrees = nearForest.filter(p=>clearOfHuts(p.x,p.y,cfg.uniqueVillageClearance))
  const distantDry = dry.filter(p=>clearOfHuts(p.x,p.y,cfg.uniqueVillageClearance))
  scatter(0,'tree-cage',distantTrees.length?distantTrees:distantDry,1,12)
  scatter(0,'trash-wood',dry,cfg.surfaceWoodTrash,13,8)
  scatter(0,'beast-skeleton-large',dry,1,14,8)
  scatter(0,'beast-skeleton-small',dry,Math.max(0,cfg.surfaceSkeletons-1),15,8)
  scatter(0,'stone-brown',dry,Math.ceil(cfg.surfaceStones/2),16,6)
  scatter(0,'stone-grey',dry,Math.floor(cfg.surfaceStones/2),17,6)
  for (const [i,kind] of ['standing-stone-blunt','standing-stone-leaning','standing-stone-split'].entries()) {
    const standing=caveDecorations.filter(d=>d.level===0&&d.kind.startsWith('standing-stone-'))
    const isolated=(nearHills.length?nearHills:dry).filter(p=>
      standing.every(d=>Math.max(Math.abs(p.x-d.x),Math.abs(p.y-d.y))>=12))
    scatter(0,kind,isolated,Math.ceil(cfg.standingStones/3),18+i,12)
  }
  scatter(0,'quarry-rocks',nearMountains.filter(p=>nearby(surfaceMap,p.x,p.y,['hill'],3)),cfg.quarries,22,10)
  scatter(0,'fallen-branch-dry',nearForest,Math.floor(cfg.fallenBranches/2),23,5)
  scatter(0,'fallen-branch-leafy',nearForest,Math.ceil(cfg.fallenBranches/2),24,5)
  scatter(0,'plant-blue-flower',nearRiver,cfg.lakesidePlantsPerKind,25,5)
  scatter(0,'plant-spiky',nearRiver,cfg.lakesidePlantsPerKind,26,5)

  // Headwaters remain mountain terrain; the special sprite replaces only the
  // visible mountain image at the source of a river.
  const springs=[]
  for(let y=2;y<MAP_H-2;y++)for(let x=2;x<MAP_W-2;x++) {
    if (!['mountain','snowmountain'].includes(surfaceMap[y][x])) continue
    if (!nearby(surfaceMap,x,y,['river','frozenriver'],1)) continue
    if (!nearby(surfaceMap,x,y,['mountain','snowmountain'],1)) continue
    springs.push({x,y})
  }
  const connected = []
  for (const site of generatedHeadwaters) {
    const outlet = mountainSpringOutlet(surfaceMap,site)
    if (!outlet) continue
    if (add(0,'mountain-water',site)) {
      caveDecorations[caveDecorations.length-1].outlet = {...outlet}
      connected.push(site)
    }
  }
  const extra = springs.filter(s => mountainSpringOutlet(surfaceMap,s) &&
    connected.every(p => Math.max(Math.abs(s.x-p.x),Math.abs(s.y-p.y)) >= 3))
  const firstExtra = caveDecorations.length
  scatter(0,'mountain-water',extra,Math.max(0,12-connected.length),27,3)
  for (const spring of caveDecorations.slice(firstExtra))
    spring.outlet = mountainSpringOutlet(surfaceMap,spring)

  // Flood-fill water only; large oceans and river channels are not lily ponds.
  const visited = new Set(), pondSites=[]
  for (const start of wet) {
    const first=keyXY(start.x,start.y)
    if (visited.has(first)) continue
    const component=[start];visited.add(first)
    for(let i=0;i<component.length;i++) for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x=component[i].x+dx,y=component[i].y+dy,k=keyXY(x,y)
      if(surfaceMap[y]?.[x]!=='water'||visited.has(k))continue
      visited.add(k);component.push({x,y})
    }
    if(component.length<3||component.length>110)continue
    pondSites.push(...component.filter(p=>nearby(surfaceMap,p.x,p.y,['grass','forest','hill','sand'],2)))
  }
  scatter(0,'lily-pads',pondSites,Math.min(12,Math.ceil(pondSites.length/7)),28,2)
  scatter(0,'lily-flowering',pondSites,Math.min(9,Math.ceil(pondSites.length/12)),29,2)

  // Cave populations are fixed before this pass, so camp clues can reflect
  // nearby goblinoids without influencing their placement or combat RNG.
  for (const layer of [
    {level:-1,descriptors:caves,maps:caveMaps,shared:undergroundMap},
    {level:-2,descriptors:deepLevels[0]?.caves||[],maps:deepLevels[0]?.caveMaps||[],shared:deepLevels[0]?.map}
  ]) {
    if (!layer.shared) continue
    for(let caveIndex=0;caveIndex<layer.maps.length;caveIndex++){
      const desc=layer.descriptors[caveIndex],cm=layer.maps[caveIndex]
      if(!desc||desc.crypt||!(desc.scenario||desc.populated))continue
      const entrances=desc.entrances||[],sites=[]
      for(let y=2;y<MAP_H-2;y++)for(let x=2;x<MAP_W-2;x++){
        if(!['cavefloor','cavefloor2','cavefloorBrown'].includes(cm[y]?.[x]) ||
           cm[y][x]!==layer.shared[y]?.[x] ||
           entrances.some(e=>Math.max(Math.abs(e.x-x),Math.abs(e.y-y))<=3))continue
        sites.push({x,y})
      }
      const salt=40+caveIndex*11+(-layer.level)*191
      scatter(layer.level,'cave-remains',sites,1,salt,0,caveIndex)
      scatter(layer.level,'debris-bones',sites,1,salt+1,0,caveIndex)
      if(roll(caveIndex+111,layer.level-13,68)<0.65)
        scatter(layer.level,'skull',sites,1,salt+2,0,caveIndex)
      if(roll(caveIndex+223,layer.level-19,69)<0.45)
        scatter(layer.level,'stone-grey',sites,1,salt+3,0,caveIndex)
      if(roll(caveIndex+227,layer.level-29,70)<0.35)
        scatter(layer.level,'beast-skeleton-small',sites,1,salt+4,0,caveIndex)
      const goblins=enemies.filter(e=>e.alive&&e.level===layer.level&&e.caveIndex===caveIndex&&
        ['Goblin','Skink','Kobold'].includes(e.baseName||e.name))
      if(goblins.length>=2 && roll(caveIndex+23,layer.level+7,71)<cfg.goblinoidCampDecorationChance){
        const nearCamp=sites.filter(p=>goblins.some(e=>Math.max(Math.abs(e.x-p.x),Math.abs(e.y-p.y))<=5))
        const names=['fishbone','debris-cloth','banana-peel','broken-sword','gnawed-bone']
        const amount=2+Math.floor(roll(caveIndex+83,layer.level-7,72)*4)
        for(let i=0;i<amount;i++){
          const kind=i===0?'fishbone':names[Math.floor(roll(caveIndex*17+i*19,layer.level-5,73)*names.length)]
          scatter(layer.level,kind,nearCamp,1,salt+10+i,0,caveIndex)
        }
      }
    }
  }

  // The inhabited fort and ruins keep dwarven furnishings; abandoned mines
  // retain only natural wall mushrooms from this decoration pass.
  for(let i=1;i<deepLevels.length;i++){
    const layer=deepLevels[i]
    if(!['dwarvenFort','dwarvenRuins','dwarvenMines'].includes(layer?.kind))continue
    const imported=!!dwarvenRuinsImportedSource(layer)
    const level=chainZForDepth(i+2),floor=layer.kind==='dwarvenMines'?'cavefloor2':'marble'
    const wall=layer.kind==='dwarvenMines'?'cavewall':'dwarvenwall'
    const floors=[],walls=[]
    const mineralWalls = layer.kind === 'dwarvenMines'
      ? new Set((layer.mineExcavations || []).filter(t => t.mineral && !t.removed)
        .map(t => keyXY(t.x, t.y))) : null
    for(let y=2;y<MAP_H-2;y++)for(let x=2;x<MAP_W-2;x++){
      if(layer.map[y][x]===floor) floors.push({x,y})
      if(layer.map[y][x]===wall&&nearby(layer.map,x,y,[floor],1)&&
         !mineralWalls?.has(keyXY(x,y)))walls.push({x,y})
    }
    if(layer.kind==='dwarvenMines') {
      scatter(level,'wall-mushrooms',walls,cfg.mineWallMushroomsPerFloor,82+i*5,4)
      continue
    }
    if(imported) {
      const excluded=objectExclusions.get(level)
      const stairBuffer=new Set((layer.caves?.[0]?.entrances||[]).flatMap(e=>dwarvenStairLandingKeys(e.x,e.y)))
      const openArea=p=>DIRS8.reduce((count,[dx,dy])=>
        count+(layer.map[p.y+dy]?.[p.x+dx]==='marble'?1:0),0)>=4
      const sites=floors.filter(p=>!excluded.has(keyXY(p.x,p.y))&&
        !stairBuffer.has(keyXY(p.x,p.y))&&openArea(p))
      scatter(level,'workshop',sites,1,80+i*5,3)
      const barrelSites=sites.filter(p=>!DIRS8.some(([dx,dy])=>
        ['dwarvenfortexit','dwarvenstairsup','dwarvenstairsdown','dwarvenminessealed']
          .includes(layer.map[p.y+dy]?.[p.x+dx])))
      scatter(level,'alcohol-barrel',barrelSites,cfg.dwarfBarrelsPerFloor,80+i*5,5)
      scatter(level,'dwarven-wall-relief',walls,cfg.dwarfReliefsPerFloor,81+i*5,5)
      const northWalls=walls.filter(({x,y})=>layer.map[y+1]?.[x]==='marble')
      scatter(level,'dwarven-wall-torch',northWalls,cfg.fortWallTorches,119+i*5,3)
      continue
    }
    const sites=workshopSites(layer,level).sort((a,b)=>a.rank-b.rank ||
      roll(a.x,a.y,level+199)-roll(b.x,b.y,level+199) || a.y-b.y || a.x-b.x)
    if (!sites.some(site=>add(level,'workshop',site,layer.kind==='dwarvenFort'?dwarvenRuin.caveIndex:-1)))
      throw Error('No safe workshop site on dwarven floor '+level)
    const excluded=objectExclusions.get(level)
    const barrelSites=floors.filter(p=>!excluded.has(keyXY(p.x,p.y)) &&
      !((layer.rooms||[]).some(r=>r.stairRoom && p.x>=r.x && p.x<r.x+r.w &&
        p.y>=r.y && p.y<r.y+r.h)) &&
      !DIRS8.some(([dx,dy])=>['dwarvenfortexit','dwarvenstairsup','dwarvenstairsdown',
        'dwarvenminessealed'].includes(layer.map[p.y+dy]?.[p.x+dx])))
    const barrels=scatter(level,'alcohol-barrel',barrelSites,cfg.dwarfBarrelsPerFloor,80+i*5,5)
    const reliefs=scatter(level,'dwarven-wall-relief',walls,cfg.dwarfReliefsPerFloor,81+i*5,5)
    if (layer.kind === 'dwarvenFort') {
      const northWalls = walls.filter(({x,y}) => layer.map[y+1][x] === 'marble')
      scatter(level,'dwarven-wall-torch',northWalls,cfg.fortWallTorches,119,5)
    }
    if(barrels<cfg.dwarfBarrelsPerFloor||reliefs<cfg.dwarfReliefsPerFloor)
      throw new Error(`Could not decorate dwarven floor ${level} with its required barrels and reliefs.`)
  }
  // The debris behind gallery bars tells a story without giving extra loot
  // or consuming a combat turn. It never obscures the guards' own squares.
  for (const {level:layer,z} of dungeonPackageLevels('dwarvenRuins')) {
    for (const room of layer.rooms || []) {
      if (!room.gallery) continue
      const sites = room.gallery.bays.flat().filter(p => layer.map[p.y]?.[p.x] === 'marble')
      for (const [i,kind] of ['fishbone','fishbone','gnawed-bone','banana-peel','debris-cloth'].entries())
        scatter(z,kind,sites,1,101+(room.cx+room.cy)*11+i,0,-1)
    }
  }
}

function spawnCaveDecorations() {
  caveDecorations = []
  const cfg = WORLD_GEN_CONFIG.caveDecorations
  const roll = worldDecorationRoll
  const used = new Set()
  for (const layer of [
    {level: -1, descriptors: caves, maps: caveMaps, shared: undergroundMap},
    {level: -2, descriptors: deepLevels[0]?.caves || [], maps: deepLevels[0]?.caveMaps || [], shared: deepLevels[0]?.map}
  ]) {
    if (!layer.shared) continue
    const entrances = layer.descriptors.flatMap(c => c.entrances || [])
    const occupiedProps = new Set([...groundItems, ...enemies.filter(e => e.alive), ...caveSpoor]
      .filter(e => e.level === layer.level).map(e => keyXY(e.x, e.y)))
    for (let caveIndex = 0; caveIndex < layer.maps.length; caveIndex++) {
      const descriptor = layer.descriptors[caveIndex], cm = layer.maps[caveIndex]
      if (!descriptor || descriptor.crypt || !(descriptor.scenario || descriptor.populated)) continue
      const variation = layer.level === -2 ? cfg.deepVariation : null
      const componentRoll = roll(caveIndex * 37 + 11, caveIndex * 13 + 29, layer.level)
      const componentFactor = variation ? Math.min(variation.maximumMultiplier,
        variation.minimumMultiplier + componentRoll * componentRoll * 3.3 + .15) : 1
      const localSpiders=variation ? enemies.filter(e=>e.alive&&e.level===-2&&
        e.caveIndex===caveIndex&&e.baseName==='Giant Spider') : []
      for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
        const floor = layer.level === -1 ? 'cavefloor' : 'cavefloor2'
        const key = `${layer.level}:${x},${y}`
        if (cm[y]?.[x] !== floor || layer.shared[y]?.[x] !== floor || used.has(key) || occupiedProps.has(keyXY(x,y))) continue
        if (entrances.some(e => Math.max(Math.abs(e.x-x), Math.abs(e.y-y)) <= cfg.entranceClearance)) continue
        const wall = (dx, dy) => layer.shared[y+dy]?.[x+dx] === 'cavewall'
        const corner = (wall(0,-1) || wall(0,1)) && (wall(-1,0) || wall(1,0))
        const r = roll(x,y,layer.level)
        const patchRoll=roll(Math.floor(x/9)*17+caveIndex*31,Math.floor(y/9)*23,layer.level)
        const localFactor=variation ? Math.max(.05,Math.min(4,componentFactor*(1+
          variation.territoryUnevenness*(patchRoll*2-1)))) : 1
        const spiderClue=variation && corner && localSpiders.some(e=>
          Math.max(Math.abs(e.x-x),Math.abs(e.y-y))<=8) ? variation.spiderCorrelation : 0
        const nearWater=variation && [[0,1],[0,-1],[1,0],[-1,0]].some(([dx,dy])=>
          layer.shared[y+dy]?.[x+dx]==='water')
        // Separate independent hashes avoid suppressing mushrooms whenever
        // a different decoration's threshold grows past its old band.
        let kind = null
        if (corner && r < Math.min(.9,cfg.webChance*localFactor*(1+spiderClue))) kind = 'web'
        else if (roll(x+751,y+199,layer.level)<cfg.stalagmiteChance*localFactor) kind = 'stalagmites'
        else if (roll(x+423,y+997,layer.level)<cfg.mushroomChance*localFactor*
          (nearWater?1+variation.wetMushroomCorrelation:1)) kind = 'mushrooms'
        if (kind) {
          caveDecorations.push({x,y,kind,level:layer.level,levelKind:'chain',caveIndex,
            ...(kind === 'web' ? {rotation: wall(0,-1) ? (wall(-1,0) ? 0 : 1) : (wall(1,0) ? 2 : 3)} : {})})
          used.add(key)
        }
      }
    }
  }

  // Dwarven Fort and deeper Ruins: webs cling to actual masonry corners.
  // Use the same coordinate hash as ordinary caves, preserving game RNG.
  for (let index = 1; index < deepLevels.length; index++) {
    const layer = deepLevels[index]
    if (!layer?.map || !['dwarvenFort','dwarvenRuins'].includes(layer.kind)) continue
    const level = chainZForDepth(index + 2)
    const excluded=dwarvenObjectPlacementExclusions(layer)
    const occupiedProps = new Set([...groundItems, ...enemies.filter(e => e.alive)]
      .filter(entity => entity.level === level).map(entity => keyXY(entity.x,entity.y)))
    const entrances = (layer.caves || []).flatMap(c => c.entrances || [])
    for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
      if (layer.map[y][x] !== 'marble') continue
      if (entrances.some(e => Math.max(Math.abs(e.x-x), Math.abs(e.y-y)) <= cfg.entranceClearance)) continue
      const wall = (dx,dy) => layer.map[y+dy]?.[x+dx] === 'dwarvenwall'
      const vertical = wall(0,-1) ? {x,y:y-1,rotation:0} : wall(0,1) ? {x,y:y+1,rotation:2} : null
      const horizontal = wall(-1,0) ? {x:x-1,y,rotation:3} : wall(1,0) ? {x:x+1,y,rotation:1} : null
      if (!vertical || !horizontal || roll(x,y,level) >= 0.35) continue
      const selected = roll(x+13,y+37,level) < 0.5 ? vertical : horizontal
      const key = `${level}:${keyXY(selected.x,selected.y)}`
      if (used.has(key) || occupiedProps.has(keyXY(selected.x,selected.y)) ||
          excluded.has(keyXY(selected.x,selected.y))) continue
      // Wall-mounted decorations must not replace or obstruct their masonry.
      if (layer.map[selected.y]?.[selected.x] !== 'dwarvenwall') continue
      caveDecorations.push({...selected,kind:'web',level,levelKind:'chain',caveIndex:-1})
      used.add(key)
    }
  }
  // Frame art is upright only in north-south corridors in the final, rotated
  // world. The center and both neighboring cells must each be one tile wide.
  for (const {level: mine, z} of dungeonPackageLevels('dwarvenMines')) {
    const cm = mine.map
    // A buried mineral pocket may contain a deceptively perfect straight
    // corridor. Only support the network reachable from the mine entrance
    // without excavating any intervening rock.
    const upstairs = mine.mineUpstairs
    const reachable = new Set(), queue = []
    if (upstairs && TILE[cm[upstairs.y]?.[upstairs.x]]?.walk) {
      reachable.add(keyXY(upstairs.x,upstairs.y));queue.push(upstairs)
    }
    for (let i=0;i<queue.length;i++)for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
      const x=queue[i].x+dx,y=queue[i].y+dy,key=keyXY(x,y)
      if(reachable.has(key)||!TILE[cm[y]?.[x]]?.walk)continue
      reachable.add(key);queue.push({x,y})
    }
    const tight = (x, y) => cm[y]?.[x] === 'cavefloor2' &&
      reachable.has(keyXY(x,y)) &&
      TILE[cm[y-1]?.[x]]?.walk === true && TILE[cm[y+1]?.[x]]?.walk === true &&
      !TILE[cm[y]?.[x-1]]?.walk && !TILE[cm[y]?.[x+1]]?.walk
    const occupied = new Set([...groundItems, ...enemies.filter(e => e.alive)]
      .filter(e => e.level === z).map(e => keyXY(e.x,e.y)))
    for (const deposit of mine.mineExcavations || [])
      if (deposit.kind === 'exposed' && !deposit.removed) occupied.add(keyXY(deposit.x,deposit.y))
    for (let x = 2; x < MAP_W - 2; x++) {
      let run = [], lastSupportY = -Infinity
      const finishRun = () => {
        if (!run.length) return
        // One frame per eight eligible cells at most, with a stable offset
        // per run so even short corridors can receive a frame.
        const start = Math.floor(roll(x,run[0],z) * Math.min(8,run.length))
        for (let i = start; i < run.length; i += 8) {
          const y = run[i], key = `${z}:${keyXY(x,y)}`
          if (y - lastSupportY < 6 || occupied.has(keyXY(x,y)) || used.has(key)) continue
          caveDecorations.push({x,y,kind:'minesupport',level:z,levelKind:'chain',caveIndex:-1})
          used.add(key)
          lastSupportY = y
        }
        run = []
      }
      for (let y = 3; y < MAP_H - 3; y++) {
        if (tight(x,y-1) && tight(x,y) && tight(x,y+1)) run.push(y)
        else finishRun()
      }
      finishRun()
    }
  }
  spawnSurfaceSpiderWebs(roll)
  spawnNaturalDecorations(roll)
}
