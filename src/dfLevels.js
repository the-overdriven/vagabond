'use strict'

// Decoded Dwarf Fortress levels are content, not procedural layouts. Startup
// reads only the catalog and symbol map; world generation fetches and
// validates just the export it actually places on its dedicated global-Z floor.
const DwarvenRuinsLevels = (() => {
  const ORIENTATION_COUNT = 8
  const DIRECTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  // Authored '+' doors are closed initially but traversable once opened;
  // stair-route planning and component bounds must see through them.
  const stairWalkable = tile => tile === 'marble' || tile === 'dwarvendoorclosed' ||
    tile === 'dwarvendooropen' || tile === 'dwarvendoorbreached'
  let symbols = null
  let stairs = null
  let entrySymbols = []
  let exitSymbols = []
  let catalog = []
  let documentReader = null
  const loadedLevels = new Map()
  const loadedIds = new Set()

  function fail(message) {
    throw new Error('Dwarf Fortress level import: ' + message)
  }

  function safeLevelFile(file) {
    if (typeof file !== 'string' || !file || /[\\?#\0]/.test(file) || file.startsWith('/'))
      return false
    return !file.split('/').some(part => !part || part === '.' || part === '..')
  }

  function validateRows(entry, document, level, levelIndex, mapping) {
    if (!document || typeof document !== 'object') fail(`${entry.file} is not a JSON object`)
    if (document.decoded !== true)
      fail(`${entry.file} must be a decoded df_roguelike.js export (decoded: true)`)
    if (!Array.isArray(document.levels)) fail(`${entry.file} has no levels array`)
    if (!level || !Array.isArray(level.tiles) || !level.tiles.length)
      fail(`${entry.file} level ${levelIndex + 1} has no tile rows`)
    if (!level.tiles.every(row => typeof row === 'string' || Array.isArray(row)))
      fail(`${entry.file} level ${levelIndex + 1} must use string rows or nested tile arrays`)
    const chars = level.tiles.map(row => {
      if (typeof row === 'string') return Array.from(row)
      return row.map(cell => {
        if (typeof cell === 'string') return cell
        if (Array.isArray(cell)) {
          // Keep compatibility with df_roguelike.js --nested exports: a tile
          // tuple can carry numeric shape/type fields next to its symbol.
          const glyph = cell.find(value => typeof value === 'string' && Object.hasOwn(mapping, value))
          if (glyph !== undefined) return glyph
        }
        fail(`${entry.file} level ${levelIndex + 1} has a nested tile without a mapped symbol`)
      })
    })
    const width = chars[0].length
    if (!width || chars.some(row => row.length !== width))
      fail(`${entry.file} level ${levelIndex + 1} has ragged tile rows`)
    for (let y = 0; y < chars.length; y++) for (let x = 0; x < width; x++) {
      if (!Object.hasOwn(mapping, chars[y][x]))
        fail(`${entry.file} level ${levelIndex + 1} uses unmapped glyph ${JSON.stringify(chars[y][x])} ` +
          `(U+${chars[y][x].codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}) at x=${x}, y=${y}`)
    }
    return {chars, width, height: chars.length}
  }

  function configure(manifest, symbolMap) {
    if (!manifest || !Array.isArray(manifest.levels) || !manifest.levels.length)
      fail('content/levels/index.json must list at least one level')
    if (!symbolMap || !symbolMap.symbols || Array.isArray(symbolMap.symbols) ||
        typeof symbolMap.symbols !== 'object')
      fail('content/levels/symbols.json must contain a symbols object')
    const mapping = symbolMap.symbols
    for (const [glyph, tile] of Object.entries(mapping)) {
      if (typeof tile !== 'string' || !TILE[tile])
        fail(`glyph ${JSON.stringify(glyph)} maps to unknown Vagabond tile ${JSON.stringify(tile)}`)
    }
    const nextStairs = {up: symbolMap.stairs?.up, down: symbolMap.stairs?.down}
    for (const [name, tile] of Object.entries(nextStairs)) {
      if (typeof tile !== 'string' || !TILE[tile]?.walk)
        fail(`stairs.${name} must name a walkable Vagabond tile`)
    }
    const nextEntrySymbols = Array.isArray(symbolMap.entrySymbols) ? symbolMap.entrySymbols.slice() : []
    const nextExitSymbols = Array.isArray(symbolMap.exitSymbols) ? symbolMap.exitSymbols.slice() : []
    for (const glyph of [...nextEntrySymbols, ...nextExitSymbols]) {
      if (typeof glyph !== 'string' || !Object.hasOwn(mapping, glyph))
        fail(`stair symbol ${JSON.stringify(glyph)} has no entry in symbols`)
    }
    if (!nextEntrySymbols.length || !nextExitSymbols.length)
      fail('symbols.json must define at least one entry and one exit symbol')

    const ids = new Set()
    const nextCatalog = []
    manifest.levels.forEach((entry, entryIndex) => {
      if (!entry || typeof entry.id !== 'string' || !entry.id.trim())
        fail(`index entry ${entryIndex + 1} needs a non-empty id`)
      if (ids.has(entry.id)) fail(`duplicate level id ${JSON.stringify(entry.id)}`)
      ids.add(entry.id)
      if (!safeLevelFile(entry.file))
        fail(`unsafe or missing file for index entry ${entry.id}`)
      nextCatalog.push({id: entry.id, label: entry.name || entry.id, file: entry.file})
    })
    symbols = mapping
    stairs = nextStairs
    entrySymbols = nextEntrySymbols
    exitSymbols = nextExitSymbols
    catalog = nextCatalog
    loadedLevels.clear()
    loadedIds.clear()
  }

  function configureFromIndex(manifest, symbolMap, readDocument) {
    if (typeof readDocument !== 'function') fail('no level document reader was supplied')
    configure(manifest, symbolMap)
    documentReader = readDocument
  }

  async function loadLevels(catalogIndex) {
    const cached = loadedLevels.get(catalogIndex)
    if (cached) return cached
    const entry = catalog[catalogIndex]
    const document = await documentReader(entry.file)
    if (!document || typeof document !== 'object')
      fail(`${entry.file} is not a JSON object`)
    if (document.decoded !== true)
      fail(`${entry.file} must be a decoded df_roguelike.js export (decoded: true)`)
    if (!Array.isArray(document.levels) || !document.levels.length)
      fail(`${entry.file} has no levels array`)
    const levels = document.levels.map((level, levelIndex) => {
      const {chars, width, height} = validateRows(entry, document, level, levelIndex, symbols)
      const id = document.levels.length > 1 ? `${entry.id}:${levelIndex + 1}` : entry.id
      return {
        id, label: entry.label, file: entry.file,
        source: document.source || entry.label || entry.file,
        sourceZ: Number.isFinite(level.z) ? level.z : null,
        levelNumber: levelIndex + 1, levelCount: document.levels.length,
        width, height, chars
      }
    })
    for (const level of levels) {
      if (loadedIds.has(level.id)) fail(`duplicate generated level id ${JSON.stringify(level.id)}`)
    }
    for (const level of levels) loadedIds.add(level.id)
    loadedLevels.set(catalogIndex, levels)
    return levels
  }

  function entrySource(level) {
    return level?.importedDungeonSource || level?.caves?.[0]?.importedDungeonSource || null
  }

  // Transformed-export metadata stays in its original frame. Return the
  // equivalent current-map tile using the two stair endpoints as an exact
  // translation plus one of the four world quarter-turns.
  function metadataPointToWorld(meta, entrances, point) {
    if (!meta?.entry || !meta?.exit || entrances.length < 2 || !point) return null
    const sdx = meta.exit.x - meta.entry.x, sdy = meta.exit.y - meta.entry.y
    const wdx = entrances[1].x - entrances[0].x, wdy = entrances[1].y - entrances[0].y
    let turns = -1
    for (let t = 0; t < 4; t++) {
      const rx = t === 0 ? sdx : t === 1 ? -sdy : t === 2 ? -sdx : sdy
      const ry = t === 0 ? sdy : t === 1 ? sdx : t === 2 ? -sdy : -sdx
      if (rx === wdx && ry === wdy) { turns = t; break }
    }
    if (turns < 0) return null
    const dx = point.x - meta.entry.x, dy = point.y - meta.entry.y
    const rx = turns === 0 ? dx : turns === 1 ? -dy : turns === 2 ? -dx : dy
    const ry = turns === 0 ? dy : turns === 1 ? dx : turns === 2 ? -dy : -dx
    return {x: entrances[0].x + rx, y: entrances[0].y + ry}
  }

  // Apply one of the eight rotations/reflections to both the mapped terrain
  // and the original symbol roles (a stair glyph may map to ordinary marble).
  function transform(level, orientation) {
    const flip = orientation >= 4
    const rotations = orientation % 4
    const source = level.chars
    const height = source.length, width = source[0].length
    const outWidth = rotations % 2 ? height : width
    const outHeight = rotations % 2 ? width : height
    const grid = Array.from({length: outHeight}, () => new Array(outWidth))
    const canEnter = Array.from({length: outHeight}, () => new Array(outWidth).fill(false))
    const canExit = Array.from({length: outHeight}, () => new Array(outWidth).fill(false))
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const glyph = source[y][x]
      let tx = flip ? width - 1 - x : x, ty = y, cw = width, ch = height
      for (let turn = 0; turn < rotations; turn++) {
        const nx = ch - 1 - ty, ny = tx
        tx = nx; ty = ny
        const swap = cw; cw = ch; ch = swap
      }
      const mapped = symbols[glyph]
      grid[ty][tx] = mapped === stairs.up || mapped === stairs.down ? 'marble' : mapped
      canEnter[ty][tx] = entrySymbols.includes(glyph)
      canExit[ty][tx] = exitSymbols.includes(glyph)
    }
    return {grid, canEnter, canExit}
  }

  function clearLanding(grid, x, y) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
      if (grid[y + dy]?.[x + dx] !== 'marble') return false
    return true
  }

  function landingCells(grid, wanted, requireClear = true) {
    const cells = []
    for (let y = 1; y < grid.length - 1; y++) for (let x = 1; x < grid[y].length - 1; x++)
      if (wanted(x, y) && (!requireClear || clearLanding(grid, x, y))) cells.push({x, y})
    return cells
  }

  function walkDistances(grid, start) {
    const width = grid[0].length, height = grid.length
    const distances = new Int32Array(width * height).fill(-1)
    const previous = new Int32Array(width * height).fill(-1)
    const queue = new Int32Array(width * height)
    let head = 0, tail = 0
    const first = start.y * width + start.x
    distances[first] = 0
    queue[tail++] = first
    while (head < tail) {
      const at = queue[head++], x = at % width, y = (at - x) / width
      for (const [dx, dy] of DIRECTIONS) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
        const next = ny * width + nx
        if (distances[next] !== -1 || !stairWalkable(grid[ny][nx])) continue
        distances[next] = distances[at] + 1
        previous[next] = at
        queue[tail++] = next
      }
    }
    return {distances, previous, width}
  }

  function validExits(grid, entryCell, exitCells, distance) {
    const walk = walkDistances(grid, entryCell)
    return exitCells.filter(cell => (cell.x !== entryCell.x || cell.y !== entryCell.y) &&
      walk.distances[cell.y * walk.width + cell.x] >= distance)
  }

  function pathBounds(walk, exit) {
    let at = exit.y * walk.width + exit.x
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    while (at >= 0) {
      const x = at % walk.width, y = (at - x) / walk.width
      minX = Math.min(minX, x); maxX = Math.max(maxX, x)
      minY = Math.min(minY, y); maxY = Math.max(maxY, y)
      at = walk.previous[at]
    }
    return {minX, maxX, minY, maxY}
  }

  // A group is one transformed entry anchor with at least one legal exit.
  // The crop and global placement are decided later, once the chosen route is
  // known, so the full exported rectangle never has to fit the world.
  function placementGroups(level, minimumDistance, stairAnchorsOnly) {
    const groups = []
    for (let orientation = 0; orientation < ORIENTATION_COUNT; orientation++) {
      const transformed = transform(level, orientation)
      const {grid, canEnter, canExit} = transformed
      // Real DF stair glyphs are anchors even when walls touch their sides;
      // only arbitrary floor fallback anchors need a roomy 3x3 landing.
      const entryCells = landingCells(grid, (x, y) =>
        stairAnchorsOnly ? canEnter[y][x] : grid[y][x] === 'marble', !stairAnchorsOnly)
      const exitCells = landingCells(grid, (x, y) =>
        stairAnchorsOnly ? canExit[y][x] : grid[y][x] === 'marble', !stairAnchorsOnly)
      if (!entryCells.length || !exitCells.length) continue
      for (const cell of entryCells) {
        const valid = validExits(grid, cell, exitCells, minimumDistance)
        if (!valid.length) continue
        const walk = walkDistances(grid, cell)
        const maxDistance = Math.max(...valid.map(exit =>
          walk.distances[exit.y * walk.width + exit.x]))
        groups.push({orientation, entry: cell, exitCount: valid.length, maxDistance})
      }
    }
    return groups
  }

  function shuffleInPlace(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = randInt(0, i)
      const swap = items[i]; items[i] = items[j]; items[j] = swap
    }
    return items
  }

  function componentBounds(grid, start) {
    const reachable = new Set([keyXY(start.x, start.y)])
    const queue = [start]
    const around = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]
    for (let head = 0; head < queue.length; head++) {
      const at = queue[head]
      for (const [dx, dy] of around) {
        const x = at.x + dx, y = at.y + dy, key = keyXY(x, y)
        if (reachable.has(key) || !stairWalkable(grid[y]?.[x])) continue
        reachable.add(key)
        queue.push({x, y})
      }
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const key of reachable) {
      const [x, y] = key.split(',').map(Number)
      minX = Math.min(minX, x); maxX = Math.max(maxX, x)
      minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    }
    return {minX, maxX, minY, maxY}
  }

  function choosePlacement(level, target, minimumDistance, stairAnchorsOnly) {
    const groups = placementGroups(level, minimumDistance, stairAnchorsOnly)
    if (!groups.length) return null
    shuffleInPlace(groups)
    // Prefer the most distant reachable stair pair, not just the first pair
    // above the minimum. Shuffle first so equal-distance candidates stay varied.
    groups.sort((a, b) => b.maxDistance - a.maxDistance)
    for (const group of groups) {
      const transformed = transform(level, group.orientation)
      const {grid, canExit} = transformed
      const height = grid.length, width = grid[0].length
      let exits = validExits(grid, group.entry,
        landingCells(grid, (x, y) => canExit[y][x], !stairAnchorsOnly), minimumDistance)
      if (!exits.length)
        exits = validExits(grid, group.entry,
          landingCells(grid, (x, y) => grid[y][x] === 'marble'), minimumDistance)
      if (!exits.length) continue
      const exitWalk = walkDistances(grid, group.entry)
      shuffleInPlace(exits)
      exits.sort((a, b) => exitWalk.distances[b.y * exitWalk.width + b.x] -
        exitWalk.distances[a.y * exitWalk.width + a.x])
      // If the whole export fits the world, keep the entire rectangle: walls,
      // side rooms and disconnected areas are part of the imported floor.
      // Only exports larger than the world fall back to the component crop.
      const fitsFullExport = width <= MAP_W && height <= MAP_H
      const bounds = fitsFullExport ? null : componentBounds(grid, group.entry)
      for (const exit of exits) {
        const walkingDistance = exitWalk.distances[exit.y * exitWalk.width + exit.x]
        let margin = 0
        let x0 = 0, y0 = 0, x1 = width - 1, y1 = height - 1
        let cropWidth = width, cropHeight = height
        if (!fitsFullExport) {
          // Cut a window around the whole playable component for an export
          // that is larger than the world. The margin is rolled per placement.
          margin = randInt(2, 6)
          x0 = Math.max(0, bounds.minX - margin); x1 = Math.min(width - 1, bounds.maxX + margin)
          y0 = Math.max(0, bounds.minY - margin); y1 = Math.min(height - 1, bounds.maxY + margin)
          cropWidth = x1 - x0 + 1; cropHeight = y1 - y0 + 1
          // A 240x240 DF export cannot fit in an XS/S/M world. Use the largest
          // world-sized window that still contains a complete entry-to-exit
          // route, centred on the component.
          if (cropWidth > MAP_W || cropHeight > MAP_H) {
            const walk = walkDistances(grid, group.entry)
            const route = pathBounds(walk, exit)
            const routeWidth = route.maxX - route.minX + 1
            const routeHeight = route.maxY - route.minY + 1
            if (routeWidth > MAP_W || routeHeight > MAP_H) continue
            cropWidth = Math.min(cropWidth, MAP_W)
            cropHeight = Math.min(cropHeight, MAP_H)
            const lowX = Math.max(0, route.maxX - cropWidth + 1)
            const highX = Math.min(route.minX, width - cropWidth)
            const lowY = Math.max(0, route.maxY - cropHeight + 1)
            const highY = Math.min(route.minY, height - cropHeight)
            if (lowX > highX || lowY > highY) continue
            const preferredX = Math.round((bounds.minX + bounds.maxX + 1) / 2 - cropWidth / 2)
            const preferredY = Math.round((bounds.minY + bounds.maxY + 1) / 2 - cropHeight / 2)
            x0 = Math.max(lowX, Math.min(highX, preferredX))
            y0 = Math.max(lowY, Math.min(highY, preferredY))
            x1 = x0 + cropWidth - 1
            y1 = y0 + cropHeight - 1
          }
        }
        const localEntry = {x: group.entry.x - x0, y: group.entry.y - y0}
        const localExit = {x: exit.x - x0, y: exit.y - y0}
        const dx = target.x - localEntry.x, dy = target.y - localEntry.y
        if (dx < 0 || dy < 0 || dx + cropWidth > MAP_W || dy + cropHeight > MAP_H) continue
        return {
          transformed, orientation: group.orientation, entry: group.entry, exit,
          sourceEntry: group.entry, sourceExit: exit,
          walkingDistance,
          x0, y0, x1, y1, cropWidth, cropHeight, margin, dx, dy,
          localEntry, localExit
        }
      }
    }
    return null
  }

  // Dwarf Fortress exports used here contain terrain only, never doors.
  // Recover doorways from openings of one or two fields in a wall. The
  // immediate wall cells on both sides of the opening must be exposed to open
  // floor on both sides and have at least three open neighbours in total.
  // Corridor side walls only have open floor on one side, so their
  // cross-sections are rejected.
  const DOOR_WALLS = new Set(['dwarvenwall', 'dwarvenfortification', 'cavewall', 'dwarvenarrowwall'])
  // A later trap pass may replace floor beside a doorway. These mechanisms are
  // still floor for door inference; the wall-mounted arrow emitter is in
  // DOOR_WALLS instead because it physically occupies a wall tile.
  const DOOR_TRAP_FLOOR = new Set(['dwarvenspikes', 'dwarvenpressureplate'])
  const DOOR_AROUND8 = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]
  const DOOR_CARDINALS = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  function placeDoors(grid, entry, exit) {
    const width = grid[0].length, height = grid.length
    const open = (x, y) => !!TILE[grid[y]?.[x]]?.walk || DOOR_TRAP_FLOOR.has(grid[y]?.[x])
    const wall = (x, y) => DOOR_WALLS.has(grid[y]?.[x])
    const clearOfStairs = leaves => leaves.every(p =>
      Math.max(Math.abs(p.x - entry.x), Math.abs(p.y - entry.y)) > 1 &&
      Math.max(Math.abs(p.x - exit.x), Math.abs(p.y - exit.y)) > 1)
    const roomyWallCell = (wx, wy, openingKeys) => {
      let count = 0
      for (const [dx, dy] of DOOR_AROUND8) {
        const x = wx + dx, y = wy + dy
        if (!openingKeys.has(keyXY(x, y)) && open(x, y)) count++
      }
      return count >= 3
    }
    // A flanking wall cell must not be surrounded by floor (cardinally): it
    // has to touch another wall in one of its four cardinal directions.
    const wallSupported = (wx, wy, openingKeys) => DOOR_CARDINALS.some(([dx, dy]) =>
      !openingKeys.has(keyXY(wx + dx, wy + dy)) && wall(wx + dx, wy + dy))
    const openings = []
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] !== 'marble') continue
      for (const length of [1, 2]) {
        const lastY = y + length - 1, lastX = x + length - 1
        const vertical = [{x, y}, ...(length === 2 ? [{x, y: lastY}] : [])]
        if (lastY < height - 1 && grid[lastY][x] === 'marble' && clearOfStairs(vertical) &&
            wall(x, y - 1) && wall(x, lastY + 1)) {
          const openingKeys = new Set(vertical.map(p => keyXY(p.x, p.y)))
          const roomy = vertical.every(p => open(x - 1, p.y) && open(x + 1, p.y)) &&
            [y - 1, lastY + 1].every(wy => open(x - 1, wy) && open(x + 1, wy) &&
              roomyWallCell(x, wy, openingKeys) && wallSupported(x, wy, openingKeys))
          if (roomy) openings.push({axis: 'vertical', leaves: vertical})
        }
        const horizontal = [{x, y}, ...(length === 2 ? [{x: lastX, y}] : [])]
        if (lastX < width - 1 && grid[y][lastX] === 'marble' && clearOfStairs(horizontal) &&
            wall(x - 1, y) && wall(lastX + 1, y)) {
          const openingKeys = new Set(horizontal.map(p => keyXY(p.x, p.y)))
          const roomy = horizontal.every(p => open(p.x, y - 1) && open(p.x, y + 1)) &&
            [x - 1, lastX + 1].every(wx => open(wx, y - 1) && open(wx, y + 1) &&
              roomyWallCell(wx, y, openingKeys) && wallSupported(wx, y, openingKeys))
          if (roomy) openings.push({axis: 'horizontal', leaves: horizontal})
        }
      }
    }
    // A two-field opening fulfills both the length-1 and length-2 test only
    // when one end happens to border another wall; keep the widest set once.
    const unique = []
    for (const opening of openings) {
      const keys = new Set(opening.leaves.map(p => keyXY(p.x, p.y)))
      const duplicate = unique.some(other => {
        if (other.axis !== opening.axis) return false
        const otherKeys = new Set(other.leaves.map(p => keyXY(p.x, p.y)))
        if (opening.leaves.length === other.leaves.length)
          return [...keys].every(key => otherKeys.has(key))
        const smaller = keys.size < otherKeys.size ? keys : otherKeys
        const larger = keys.size < otherKeys.size ? otherKeys : keys
        return [...smaller].every(key => larger.has(key))
      })
      if (!duplicate) unique.push(opening)
    }
    for (const opening of unique)
      for (const leaf of opening.leaves) grid[leaf.y][leaf.x] = 'dwarvendoorclosed'
    return unique.map(opening => ({
      kind: opening.leaves.length === 2 ? 'double' : 'single',
      leaves: opening.leaves.map(p => ({x: p.x, y: p.y}))
    }))
  }

  function sourceMetadata(level, placement) {
    return {
      id: level.id,
      name: level.label,
      file: level.file,
      source: level.source,
      sourceZ: level.sourceZ,
      levelNumber: level.levelNumber,
      levelCount: level.levelCount,
      orientation: placement.orientation,
      exportedWidth: level.width,
      exportedHeight: level.height,
      crop: {
        x: placement.x0, y: placement.y0,
        w: placement.cropWidth, h: placement.cropHeight
      },
      entry: {x: placement.sourceEntry.x, y: placement.sourceEntry.y},
      exit: {x: placement.sourceExit.x, y: placement.sourceExit.y}
    }
  }

  function pruneUnsupportedFortifications(cm) {
    const floor = (x, y) => !!TILE[cm[y]?.[x]]?.walk
    let changed = 0, removed = 0
    // Removing one half of a fortification pair can strand its neighbour.
    // Repeat until stable so load-time repair is idempotent.
    do {
      changed = 0
      for (let y = 0; y < cm.length; y++) for (let x = 0; x < cm[y].length; x++) {
        if (cm[y][x] !== 'dwarvenfortification') continue
        // There must be a usable pair across the slit: floor/floor, floor plus
        // another fortification, or two adjacent fortifications. A fortification
        // whose opposite side is plain wall is only a decorative one-sided slit
        // and must not replace that wall (including after a geomancy block).
        const across = (ax, ay) => floor(ax, ay) || cm[ay]?.[ax] === 'dwarvenfortification'
        const openVertical = across(x, y - 1) && across(x, y + 1)
        const openHorizontal = across(x - 1, y) && across(x + 1, y)
        if (openVertical || openHorizontal) continue
        cm[y][x] = 'dwarvenwall'
        changed++; removed++
      }
    } while (changed)
    return removed
  }

  function connectSeparatedAreas(cm, entry) {
    const width = cm[0].length, height = cm.length, total = width * height
    const doorTiles = new Set(['dwarvendoorclosed', 'dwarvendooropen',
      'dwarvendoorlocked', 'dwarvendoorbreached'])
    const carveTiles = new Set(['dwarvenwall', 'cavewall', 'dwarvenfortification',
      'dwarvenrubble', 'boulder'])
    const sideRubbleTiles = new Set(['dwarvenwall', 'cavewall', 'dwarvenfortification'])
    // Rubble from an earlier repair is a collapsed, mineable connection; count
    // it when deciding whether another tunnel is needed.
    const walkable = tile => !!TILE[tile]?.walk || doorTiles.has(tile) || tile === 'dwarvenrubble'
    const rubbleKeys = new Set()
    const cellIndex = (x, y) => y * width + x
    const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]]
    const nearDoor = new Set()
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++)
      if (doorTiles.has(cm[y][x])) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
        nearDoor.add(cellIndex(x + dx, y + dy))
    const components = () => {
      const ids = new Int32Array(total).fill(-1), found = []
      for (let start = 0; start < total; start++) {
        if (ids[start] !== -1) continue
        const sx = start % width, sy = (start - sx) / width
        if (!walkable(cm[sy][sx])) continue
        const id = found.length, cells = [start]
        ids[start] = id
        for (let q = 0; q < cells.length; q++) {
          const at = cells[q], x = at % width, y = (at - x) / width
          for (const [dx, dy] of dirs) {
            const nx = x + dx, ny = y + dy
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
            const next = cellIndex(nx, ny)
            if (ids[next] !== -1 || !walkable(cm[ny][nx])) continue
            ids[next] = id
            cells.push(next)
          }
        }
        found.push(cells)
      }
      return {ids, found}
    }
    const carvedCells = [], rubbleCells = []
    const initial = components()
    const initialMain = initial.ids[cellIndex(entry.x, entry.y)]
    const initialSeparated = []
    for (let id = 0; id < initial.found.length; id++)
      if (id !== initialMain && initial.found[id].length >= 4)
        initialSeparated.push(initial.found[id])
    for (let pass = 0; pass < 1000; pass++) {
      const {ids, found} = components()
      const mainId = ids[cellIndex(entry.x, entry.y)]
      const targets = new Set()
      for (let id = 0; id < found.length; id++)
        if (id !== mainId && found[id].length >= 4) targets.add(id)
      if (!targets.size) break
      // Dial's bucket queue: walking costs nothing, cutting a wall costs one.
      const distances = new Int32Array(total).fill(0x3fffffff)
      const previous = new Int32Array(total).fill(-1)
      const buckets = []
      for (const cell of found[mainId]) {
        distances[cell] = 0
        ;(buckets[0] ||= []).push(cell)
      }
      for (let distance = 0; distance < buckets.length; distance++) {
        const bucket = buckets[distance]
        while (bucket?.length) {
          const at = bucket.pop()
          if (distances[at] !== distance) continue
          const x = at % width, y = (at - x) / width
          for (const [dx, dy] of dirs) {
            const nx = x + dx, ny = y + dy
            if (nx <= 0 || ny <= 0 || nx >= width - 1 || ny >= height - 1) continue
            const tile = cm[ny][nx], next = cellIndex(nx, ny)
            const walk = walkable(tile)
            if (!walk && (!carveTiles.has(tile) || nearDoor.has(next))) continue
            const cost = distance + (walk ? 0 : 1)
            if (cost >= distances[next]) continue
            distances[next] = cost
            previous[next] = at
            ;(buckets[cost] ||= []).push(next)
          }
        }
      }
      let best = -1, bestDistance = 0x3fffffff
      for (const id of targets) for (const cell of found[id])
        if (distances[cell] < bestDistance) { best = cell; bestDistance = distances[cell] }
      if (best < 0) break
      const path = []
      for (let at = best; at !== -1; at = previous[at]) path.push(at)
      path.reverse()
      const newlyCarved = []
      for (let i = 0; i < path.length; i++) {
        const at = path[i], x = at % width, y = (at - x) / width
        if (walkable(cm[y][x])) continue
        cm[y][x] = 'marble'
        carvedCells.push({x, y})
        newlyCarved.push({index: i, at, x, y})
      }
      const carvedKeys = new Set(newlyCarved.map(cell => cell.at))
      for (let j = 0; j < newlyCarved.length; j++) {
        const cell = newlyCarved[j]
        const from = path[cell.index - 1]
        if (from === undefined) continue
        const fx = from % width, fy = (from - fx) / width
        const dx = cell.x - fx, dy = cell.y - fy
        const side = j % 2 === 0 ? 1 : -1
        for (const sign of [side, -side]) {
          const sx = cell.x - dy * sign, sy = cell.y + dx * sign
          if (sx <= 0 || sy <= 0 || sx >= width - 1 || sy >= height - 1) continue
          const sideIndex = cellIndex(sx, sy)
          if (carvedKeys.has(sideIndex) || nearDoor.has(sideIndex) ||
              !sideRubbleTiles.has(cm[sy][sx])) continue
          cm[sy][sx] = 'dwarvenrubble'
          rubbleCells.push({x: sx, y: sy})
          rubbleKeys.add(sideIndex)
          break
        }
      }
    }
    // The whole mined-out passage is a collapse, not a walkable corridor.
    // Its marble underlay lets the player clear every rubble tile with a
    // pickaxe, while the rendering background stays the floor beneath.
    for (const [index, cell] of carvedCells.entries()) {
      const at = cellIndex(cell.x, cell.y)
      cm[cell.y][cell.x] = 'dwarvenrubble'
      if (!rubbleKeys.has(at)) rubbleCells.push({x: cell.x, y: cell.y})
      rubbleKeys.add(at)
    }
    // A separated area counts as "behind our rubble connection" only when the
    // final carving pass actually joined it to the entry component. These
    // areas get family-restricted encounters and a bonus treasure roll later.
    const final = components()
    const finalMain = final.ids[cellIndex(entry.x, entry.y)]
    const separatedAreas = []
    for (const cells of initialSeparated) {
      if (final.ids[cells[0]] !== finalMain) continue
      separatedAreas.push(cells.map(at => {
        const x = at % width
        return {x, y: (at - x) / width}
      }))
    }
    return {cells: carvedCells, rubble: rubbleCells, separatedAreas}
  }

  function insertOpenAreaRooms(cm, entry, exit) {
    const width = cm[0].length, height = cm.length
    const around = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]
    const cardinals = [[0, -1], [1, 0], [0, 1], [-1, 0]]
    const key = (x, y) => keyXY(x, y)
    const reserved = new Set()
    const markAround = (cx, cy, radius) => {
      for (let y = Math.max(0, cy - radius); y <= Math.min(height - 1, cy + radius); y++)
        for (let x = Math.max(0, cx - radius); x <= Math.min(width - 1, cx + radius); x++)
          reserved.add(key(x, y))
    }
    // Keep new walls away from doors, stairs and existing carved rubble. Rock
    // edges are already excluded by the all-marble padded footprint check.
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
      if (cm[y][x] !== 'marble' && cm[y][x] !== 'dwarvenwall' && cm[y][x] !== 'cavewall')
        markAround(x, y, 1)

    const seen = new Set(), components = []
    for (let sy = 0; sy < height; sy++) for (let sx = 0; sx < width; sx++) {
      const start = key(sx, sy)
      if (seen.has(start) || cm[sy][sx] !== 'marble') continue
      const queue = [{x: sx, y: sy}]
      seen.add(start)
      let minX = sx, maxX = sx, minY = sy, maxY = sy
      for (let q = 0; q < queue.length; q++) {
        const p = queue[q]
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
        for (const [dx, dy] of cardinals) {
          const nx = p.x + dx, ny = p.y + dy, next = key(nx, ny)
          if (seen.has(next) || cm[ny]?.[nx] !== 'marble') continue
          seen.add(next)
          queue.push({x: nx, y: ny})
        }
      }
      components.push({minX, maxX, minY, maxY, area: queue.length})
    }

    const blocked = new Set(reserved), rooms = [], doors = []
    for (const component of components) {
      const componentWidth = component.maxX - component.minX + 1
      const componentHeight = component.maxY - component.minY + 1
      if (component.area < 196 || componentWidth < 14 || componentHeight < 14) continue
      const wanted = Math.max(1, Math.min(4, Math.floor(component.area / 196)))
      let built = 0, attempts = 0
      while (built < wanted && attempts < wanted * 90) {
        attempts++
        const interiorWidth = randInt(3, 6), interiorHeight = randInt(3, 6)
        let outerWidth = interiorWidth + 2, outerHeight = interiorHeight + 2
        const cutW = chance(0.45) ? randInt(1, Math.min(2, interiorWidth - 1)) : 0
        const cutH = cutW ? randInt(1, Math.min(2, interiorHeight - 1)) : 0
        const cutCorner = cutW ? randInt(0, 3) : -1
        const x0 = randInt(component.minX, component.maxX - outerWidth + 1)
        const y0 = randInt(component.minY, component.maxY - outerHeight + 1)
        if (x0 < 1 || y0 < 1 || x0 + outerWidth >= width - 1 || y0 + outerHeight >= height - 1) continue

        let fits = true
        for (let y = y0 - 1; y <= y0 + outerHeight && fits; y++)
          for (let x = x0 - 1; x <= x0 + outerWidth; x++)
            if (cm[y]?.[x] !== 'marble' || blocked.has(key(x, y))) { fits = false; break }
        if (!fits) continue

        const outer = new Set()
        for (let y = y0; y < y0 + outerHeight; y++) for (let x = x0; x < x0 + outerWidth; x++) {
          let cut = false
          if (cutW) {
            const left = cutCorner === 0 || cutCorner === 2
            const top = cutCorner === 0 || cutCorner === 1
            cut = (left ? x < x0 + cutW : x >= x0 + outerWidth - cutW) &&
              (top ? y < y0 + cutH : y >= y0 + outerHeight - cutH)
          }
          if (!cut) outer.add(key(x, y))
        }
        const interior = []
        for (const at of outer) {
          const [x, y] = at.split(',').map(Number)
          if (around.every(([dx, dy]) => outer.has(key(x + dx, y + dy)))) interior.push({x, y})
        }
        if (interior.length < 9) continue
        const interiorXs = interior.map(p => p.x), interiorYs = interior.map(p => p.y)
        const innerW = Math.max(...interiorXs) - Math.min(...interiorXs) + 1
        const innerH = Math.max(...interiorYs) - Math.min(...interiorYs) + 1
        if (innerW < 3 || innerH < 3 || innerW > 6 || innerH > 6) continue
        const interiorKeys = new Set(interior.map(p => key(p.x, p.y)))
        const wallCells = [...outer].filter(at => !interiorKeys.has(at))
          .map(at => { const [x, y] = at.split(',').map(Number); return {x, y} })
        const wallSet = new Set(wallCells.map(p => key(p.x, p.y)))
        const isOpen = (x, y) => !!TILE[cm[y]?.[x]]?.walk
        for (const wall of wallCells) cm[wall.y][wall.x] = 'dwarvenwall'
        const doorCandidates = wallCells.filter(({x, y}) => {
          const horizontal = wallSet.has(key(x - 1, y)) && wallSet.has(key(x + 1, y)) &&
            ((interiorKeys.has(key(x, y - 1)) && !outer.has(key(x, y + 1)) && isOpen(x, y + 1)) ||
             (interiorKeys.has(key(x, y + 1)) && !outer.has(key(x, y - 1)) && isOpen(x, y - 1)))
          const vertical = wallSet.has(key(x, y - 1)) && wallSet.has(key(x, y + 1)) &&
            ((interiorKeys.has(key(x - 1, y)) && !outer.has(key(x + 1, y)) && isOpen(x + 1, y)) ||
             (interiorKeys.has(key(x + 1, y)) && !outer.has(key(x - 1, y)) && isOpen(x - 1, y)))
          return horizontal || vertical
        })
        shuffleInPlace(doorCandidates)
        let placed = false
        for (const door of doorCandidates) {
          cm[door.y][door.x] = 'marble'
          const added = placeDoors(cm, entry, exit)
          if (added.some(group => group.leaves.some(leaf => leaf.x === door.x && leaf.y === door.y))) {
            doors.push(...added)
            placed = true
            break
          }
          cm[door.y][door.x] = 'dwarvenwall'
        }
        if (!placed) {
          for (const wall of wallCells) cm[wall.y][wall.x] = 'marble'
          continue
        }
        for (let y = y0 - 1; y <= y0 + outerHeight; y++)
          for (let x = x0 - 1; x <= x0 + outerWidth; x++) blocked.add(key(x, y))
        rooms.push({x: x0, y: y0, w: outerWidth, h: outerHeight, cells: interior})
        built++
      }
    }
    return {rooms, doors}
  }

  async function buildFloor(entry, floorIndex, floorCount) {
    if (!catalog.length || !symbols || !documentReader)
      fail('the level catalog is not configured')
    if (!Number.isInteger(entry?.x) || !Number.isInteger(entry?.y))
      fail('the previous floor did not provide a stair coordinate')
    const minimumDistance = WORLD_GEN_CONFIG.dungeons?.dwarvenRuins?.layout
      ?.minimumEntranceExitWalkingDistance ?? 28
    const first = randInt(0, catalog.length - 1)
    for (let offset = 0; offset < catalog.length; offset++) {
      // Only the chosen catalog file is fetched. Its other levels, when an
      // export contains several, are local alternatives for this same pick.
      const levels = await loadLevels((first + offset) % catalog.length)
      const choices = levels.length === 1 ? levels : shuffleInPlace(levels.slice())
      for (const level of choices) {
      // Prefer real DF stair glyphs. Only fall back to arbitrary clear floor
      // cells when the export has no usable, connected stair pair.
      const placement = choosePlacement(level, entry, minimumDistance, true) ||
        choosePlacement(level, entry, minimumDistance, false) ||
        // Authored doors can split a small export into landing pockets whose
        // longest walk is shorter than the usual 28-step preference. Keep the
        // farthest such pair (never adjacent) rather than rejecting the level.
        choosePlacement(level, entry, Math.min(minimumDistance, 8), false)
      if (!placement) continue
      const {transformed, x0, y0, x1, y1, dx, dy, localExit} = placement
      const exitWorld = {x: dx + localExit.x, y: dy + localExit.y}
      const cm = blankCaveMap()
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++)
        cm[dy + y - y0][dx + x - x0] = transformed.grid[y][x]
      const exportedDoorCells = []
      for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++)
        if (cm[y][x] === 'dwarvendoorclosed') exportedDoorCells.push({x, y})
      cm[entry.y][entry.x] = stairs.up
      cm[exitWorld.y][exitWorld.x] = stairs.down
      const progress = floorCount <= 1 ? 1 : floorIndex / (floorCount - 1)
      const doors = placeDoors(cm, entry, exitWorld)
      const passages = connectSeparatedAreas(cm, entry)
      pruneUnsupportedFortifications(cm)
      const inserted = insertOpenAreaRooms(cm, entry, exitWorld)
      const allDoors = doors.concat(inserted.doors)
      const meta = sourceMetadata(level, placement)
      // The authored door layout may make the configured 28-step preference
      // unattainable; validation must accept the farthest pair actually used.
      meta.stairWalkingDistance = placement.walkingDistance
      // Provenance stays in the transformed export frame (it is deliberately
      // not moved by whole-world rotation), so translate the door leaves back.
      meta.doors = allDoors.map(door => ({
        kind: door.kind,
        leaves: door.leaves.map(leaf => ({x: x0 + leaf.x - dx, y: y0 + leaf.y - dy}))
      }))
      // '+' doors are authored source terrain. Keep them separate from the
      // inferred door sets so old-save repair never classifies them as dead
      // openings and removes them; both kinds coexist in the same map.
      meta.sourceDoors = exportedDoorCells.map(cell => ({
        x: x0 + cell.x - dx, y: y0 + cell.y - dy
      }))
      meta.insertedRooms = inserted.rooms.map(room => ({
        x: x0 + room.x - dx, y: y0 + room.y - dy, w: room.w, h: room.h,
        cells: room.cells.map(p => ({x: x0 + p.x - dx, y: y0 + p.y - dy}))
      }))
      meta.carvedPassage = passages.cells.map(p => ({x: x0 + p.x - dx, y: y0 + p.y - dy}))
      meta.carvedRubble = passages.rubble.map(p => ({x: x0 + p.x - dx, y: y0 + p.y - dy}))
      // Runtime world-frame areas (before the later whole-world quarter-turn):
      // connectSeparatedAreas already returned these in this map frame.
      const separatedAreas = passages.separatedAreas.map(area =>
        area.map(p => ({x: p.x, y: p.y})))
      const descriptor = {
        x: entry.x, y: entry.y,
        entrances: [{x: entry.x, y: entry.y}, {x: exitWorld.x, y: exitWorld.y}],
        dwarvenRuins: true,
        dungeonPackage: 'dwarvenRuins',
        dungeonFloor: floorIndex + 1,
        floorCount, progress,
        rooms: [], roomGraph: null, vaults: [], landmarks: [], artifactRoomId: null,
        importedDungeonLevel: true,
        importedDungeonSource: meta
      }
        return {
          map: cm, caveMaps: [cm], caves: [descriptor],
          discovered: Array.from({length: MAP_H}, () => new Array(MAP_W).fill(false)),
          kind: 'dwarvenRuins', dungeonPackage: 'dwarvenRuins',
          dungeonFloor: floorIndex + 1, floorCount, progress,
          rooms: [], roomGraph: null, vaults: [], landmarks: [], artifactRoomId: null,
          importedDungeonLevel: true, importedDungeonSource: meta,
          importedSeparatedAreas: separatedAreas
        }
      }
    }
    return null
  }

  function repairDoors(level) {
    const cm = level?.map
    if (!cm || !level.importedDungeonLevel || !level.importedDungeonSource) return 0
    const entrances = level.caves?.[0]?.entrances || []
    if (entrances.length < 2) return 0
    const doorTiles = new Set(['dwarvendoorclosed', 'dwarvendooropen',
      'dwarvendoorlocked', 'dwarvendoorbreached'])
    const meta = level.importedDungeonSource
    const sourceDoorKeys = new Set()
    for (const sourceDoor of meta.sourceDoors || []) {
      const point = metadataPointToWorld(meta, entrances, sourceDoor)
      if (point) sourceDoorKeys.add(keyXY(point.x, point.y))
    }
    // Re-run the current doorway rule on the original terrain. Fill missing
    // marble leaves, and turn existing inferred doors that no longer qualify
    // (for example a dead-end door with solid wall behind it) back into wall.
    // Source '+' doors are authored terrain and are never removed here.
    const terrain = cm.map((row, y) => row.map((tile, x) =>
      doorTiles.has(tile) ? (sourceDoorKeys.has(keyXY(x, y)) ? 'dwarvendoorclosed' : 'marble') : tile))
    const openings = placeDoors(terrain, entrances[0], entrances[1])
    const validLeaves = new Set()
    for (const door of openings) for (const leaf of door.leaves) validLeaves.add(keyXY(leaf.x, leaf.y))
    let added = 0
    for (const door of openings) {
      if (door.leaves.some(leaf => !doorTiles.has(cm[leaf.y]?.[leaf.x]) &&
          cm[leaf.y]?.[leaf.x] !== 'marble')) continue
      let fresh = 0
      for (const leaf of door.leaves) {
        if (cm[leaf.y][leaf.x] !== 'marble') continue
        cm[leaf.y][leaf.x] = 'dwarvendoorclosed'
        fresh++
      }
      added += fresh
    }
    for (let y = 0; y < cm.length; y++) for (let x = 0; x < cm[y].length; x++)
      if (doorTiles.has(cm[y][x]) && !validLeaves.has(keyXY(x, y)) &&
          !sourceDoorKeys.has(keyXY(x, y)))
        cm[y][x] = 'dwarvenwall'
    return added
  }

  function repairPassages(level) {
    const cm = level?.map
    if (!cm || !level.importedDungeonLevel || !level.importedDungeonSource) return 0
    const entrances = level.caves?.[0]?.entrances || []
    if (entrances.length < 2) return 0
    return connectSeparatedAreas(cm, entrances[0])
  }

  function repairFortifications(level) {
    if (!level?.map || !level.importedDungeonLevel) return 0
    return pruneUnsupportedFortifications(level.map)
  }

  return {
    configureFromIndex, configure, buildFloor, entrySource, repairDoors, repairPassages,
    repairFortifications,
    get count() { return catalog.length },
    get ids() { return catalog.map(entry => entry.id) },
    get loadedCount() { return loadedLevels.size }
  }
})()
