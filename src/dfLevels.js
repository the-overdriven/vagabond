'use strict'

// Decoded Dwarf Fortress levels are content, not procedural layouts. The
// catalog is loaded once at startup; world generation only translates/rotates
// an already validated export into one dedicated global-Z floor.
const DwarvenRuinsLevels = (() => {
  const ORIENTATION_COUNT = 8
  const DIRECTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  let symbols = null
  let stairs = null
  let entrySymbols = []
  let exitSymbols = []
  let entries = []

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

  function configure(manifest, symbolMap, documents) {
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
    if (!Array.isArray(documents) || documents.length !== manifest.levels.length)
      fail('the number of loaded level documents does not match index.json')

    const ids = new Set()
    const nextEntries = []
    manifest.levels.forEach((entry, entryIndex) => {
      if (!entry || typeof entry.id !== 'string' || !entry.id.trim())
        fail(`index entry ${entryIndex + 1} needs a non-empty id`)
      if (ids.has(entry.id)) fail(`duplicate level id ${JSON.stringify(entry.id)}`)
      ids.add(entry.id)
      if (!safeLevelFile(entry.file))
        fail(`unsafe or missing file for index entry ${entry.id}`)
      const document = documents[entryIndex]
      if (!document || !Array.isArray(document.levels) || !document.levels.length)
        fail(`${entry.file} has no levels array`)
      if (document.decoded !== true)
        fail(`${entry.file} must be a decoded df_roguelike.js export (decoded: true)`)
      document.levels.forEach((level, levelIndex) => {
        const {chars, width, height} = validateRows(entry, document, level, levelIndex, mapping)
        const id = document.levels.length > 1 ? `${entry.id}:${levelIndex + 1}` : entry.id
        if (ids.has(id) && id !== entry.id)
          fail(`duplicate generated level id ${JSON.stringify(id)}`)
        ids.add(id)
        nextEntries.push({
          id, label: entry.name || entry.id, file: entry.file,
          source: document.source || entry.name || entry.file,
          sourceZ: Number.isFinite(level.z) ? level.z : null,
          levelNumber: levelIndex + 1, levelCount: document.levels.length,
          width, height, chars
        })
      })
    })
    symbols = mapping
    stairs = nextStairs
    entrySymbols = nextEntrySymbols
    exitSymbols = nextExitSymbols
    entries = nextEntries
  }

  async function configureFromIndex(manifest, symbolMap, readDocument) {
    if (!manifest || !Array.isArray(manifest.levels) || !manifest.levels.length)
      fail('content/levels/index.json must list at least one level')
    if (typeof readDocument !== 'function') fail('no level document reader was supplied')
    const documents = []
    for (const entry of manifest.levels) {
      if (!entry || !safeLevelFile(entry.file)) fail('unsafe or missing file in content/levels/index.json')
      documents.push(await readDocument(entry.file))
    }
    configure(manifest, symbolMap, documents)
  }

  function entrySource(level) {
    return level?.importedDungeonSource || level?.caves?.[0]?.importedDungeonSource || null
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

  function landingCells(grid, wanted) {
    const cells = []
    for (let y = 1; y < grid.length - 1; y++) for (let x = 1; x < grid[y].length - 1; x++)
      if (wanted(x, y) && clearLanding(grid, x, y)) cells.push({x, y})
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
        if (distances[next] !== -1 || grid[ny][nx] !== 'marble') continue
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
      const entryCells = landingCells(grid, (x, y) =>
        stairAnchorsOnly ? canEnter[y][x] : grid[y][x] === 'marble')
      const exitCells = landingCells(grid, (x, y) =>
        stairAnchorsOnly ? canExit[y][x] : grid[y][x] === 'marble')
      if (!entryCells.length || !exitCells.length) continue
      for (const cell of entryCells) {
        const exitCount = validExits(grid, cell, exitCells, minimumDistance).length
        if (exitCount) groups.push({orientation, entry: cell, exitCount})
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
        if (reachable.has(key) || !TILE[grid[y]?.[x]]?.walk) continue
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
    for (const group of groups) {
      const transformed = transform(level, group.orientation)
      const {grid, canExit} = transformed
      const height = grid.length, width = grid[0].length
      let exits = validExits(grid, group.entry,
        landingCells(grid, (x, y) => canExit[y][x]), minimumDistance)
      if (!exits.length)
        exits = validExits(grid, group.entry,
          landingCells(grid, (x, y) => grid[y][x] === 'marble'), minimumDistance)
      if (!exits.length) continue
      const bounds = componentBounds(grid, group.entry)
      shuffleInPlace(exits)
      for (const exit of exits) {
        // Cut a window around the whole playable component, not just the
        // entry-to-exit route. This keeps the exported halls and side branches
        // together while still discarding disconnected margins and surface
        // strips. The margin is rolled per placement so the same export can
        // yield a slightly different edge trim.
        const margin = randInt(2, 6)
        let x0 = Math.max(0, bounds.minX - margin), x1 = Math.min(width - 1, bounds.maxX + margin)
        let y0 = Math.max(0, bounds.minY - margin), y1 = Math.min(height - 1, bounds.maxY + margin)
        let cropWidth = x1 - x0 + 1, cropHeight = y1 - y0 + 1
        // A 240x240 DF export cannot fit in an XS/S/M world. Use the largest
        // world-sized window that still contains a complete entry-to-exit
        // route, centred on the component; smaller exports keep the full
        // component crop above.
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
        const localEntry = {x: group.entry.x - x0, y: group.entry.y - y0}
        const localExit = {x: exit.x - x0, y: exit.y - y0}
        const dx = target.x - localEntry.x, dy = target.y - localEntry.y
        if (dx < 0 || dy < 0 || dx + cropWidth > MAP_W || dy + cropHeight > MAP_H) continue
        return {
          transformed, orientation: group.orientation, entry: group.entry, exit,
          sourceEntry: group.entry, sourceExit: exit,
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
  const DOOR_WALLS = new Set(['dwarvenwall', 'dwarvenfortification', 'cavewall'])
  const DOOR_AROUND8 = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]
  const DOOR_CARDINALS = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  function placeDoors(grid, entry, exit) {
    const width = grid[0].length, height = grid.length
    const open = (x, y) => !!TILE[grid[y]?.[x]]?.walk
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
    let changed = 0
    for (let y = 0; y < cm.length; y++) for (let x = 0; x < cm[y].length; x++) {
      if (cm[y][x] !== 'dwarvenfortification') continue
      const openVertical = floor(x, y - 1) && floor(x, y + 1)
      const openHorizontal = floor(x - 1, y) && floor(x + 1, y)
      if (openVertical || openHorizontal) continue
      cm[y][x] = 'dwarvenwall'
      changed++
    }
    return changed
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
    return {cells: carvedCells, rubble: rubbleCells}
  }

  function buildFloor(entry, floorIndex, floorCount) {
    if (!entries.length || !symbols) fail('the level catalog is not configured')
    if (!Number.isInteger(entry?.x) || !Number.isInteger(entry?.y))
      fail('the previous floor did not provide a stair coordinate')
    const minimumDistance = WORLD_GEN_CONFIG.dungeons?.dwarvenRuins?.layout
      ?.minimumEntranceExitWalkingDistance ?? 28
    const first = randInt(0, entries.length - 1)
    for (let offset = 0; offset < entries.length; offset++) {
      const level = entries[(first + offset) % entries.length]
      // Prefer real DF stair glyphs. Only fall back to arbitrary clear floor
      // cells when the export has no usable, connected stair pair.
      const placement = choosePlacement(level, entry, minimumDistance, true) ||
        choosePlacement(level, entry, minimumDistance, false)
      if (!placement) continue
      const {transformed, x0, y0, x1, y1, dx, dy, localExit} = placement
      const exitWorld = {x: dx + localExit.x, y: dy + localExit.y}
      const cm = blankCaveMap()
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++)
        cm[dy + y - y0][dx + x - x0] = transformed.grid[y][x]
      cm[entry.y][entry.x] = stairs.up
      cm[exitWorld.y][exitWorld.x] = stairs.down
      const progress = floorCount <= 1 ? 1 : floorIndex / (floorCount - 1)
      const doors = placeDoors(cm, entry, exitWorld)
      const passages = connectSeparatedAreas(cm, entry)
      pruneUnsupportedFortifications(cm)
      const meta = sourceMetadata(level, placement)
      // Provenance stays in the transformed export frame (it is deliberately
      // not moved by whole-world rotation), so translate the door leaves back.
      meta.doors = doors.map(door => ({
        kind: door.kind,
        leaves: door.leaves.map(leaf => ({x: x0 + leaf.x - dx, y: y0 + leaf.y - dy}))
      }))
      meta.carvedPassage = passages.cells.map(p => ({x: x0 + p.x - dx, y: y0 + p.y - dy}))
      meta.carvedRubble = passages.rubble.map(p => ({x: x0 + p.x - dx, y: y0 + p.y - dy}))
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
        importedDungeonLevel: true, importedDungeonSource: meta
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
    // Re-run the current doorway rule on the original terrain. Fill missing
    // marble leaves, and turn existing doors that no longer qualify (for
    // example a dead-end door with solid wall behind it) back into wall.
    const terrain = cm.map(row => row.map(tile => doorTiles.has(tile) ? 'marble' : tile))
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
      if (doorTiles.has(cm[y][x]) && !validLeaves.has(keyXY(x, y)))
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
    get count() { return entries.length },
    get ids() { return entries.map(entry => entry.id) }
  }
})()
