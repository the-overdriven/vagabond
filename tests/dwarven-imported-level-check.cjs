const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {run,context} = require('./helpers/node-game-runtime.cjs')
const plain = value => JSON.parse(JSON.stringify(value))

;(async () => {
  await run('loadContent()')
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../content/levels/index.json'), 'utf8'))
  const mapping = JSON.parse(fs.readFileSync(path.join(__dirname, '../content/levels/symbols.json'), 'utf8'))
  assert.deepEqual(plain(run('DwarvenRuinsLevels.ids')), catalog.levels.map(entry => entry.id))
  assert(catalog.levels.length >= 1, 'at least one imported DF level is listed')
  assert.equal(run('DwarvenRuinsLevels.loadedCount'), 0, 'startup loads no level document')
  assert.equal(run('TILE.dwarvenfortification.walk'), false)
  assert.equal(run('TILE.dwarvenfortification.blocksSight'), false)
  assert.equal(run('TILE.dwarvenfortification.projectileBlock'), false)
  assert.equal(run('TILE_CODE.dwarvenfortification'), 'Θ')
  const fortificationCounts = {}
  for (const entry of catalog.levels) {
    const document = JSON.parse(fs.readFileSync(path.join(__dirname, '../content/levels', entry.file), 'utf8'))
    const glyphRows = document.levels.flatMap(level => level.tiles.map(row =>
      typeof row === 'string' ? [...row] : row.map(cell => Array.isArray(cell)
        ? cell.find(value => typeof value === 'string' && Object.hasOwn(mapping.symbols, value)) : cell)))
    for (const glyph of new Set(glyphRows.flat()))
      assert(Object.hasOwn(mapping.symbols, glyph), 'every source glyph has a mapping: ' + JSON.stringify(glyph))
    fortificationCounts[entry.file] = glyphRows.flat().filter(glyph => glyph === '╬').length
  }

  run(`log=()=>{};renderInventory=()=>{};replayAnimationsDisabled=true;replayRecording=false;raceOpen=false;
    WORLD_SEED=610061;rngState=WORLD_SEED;applyWorldTraits([],'XS');
    WORLD_GEN_CONFIG.dungeons.dwarvenRuins.levelCountRange=[3,3];
    player.inventory=[];player.curseDebuffs=[];player.poisonTurns=0;player.berryRegenTurns=0;
    enemies=[];groundItems=[];occupied=new Set()`)
  await run('generateNewWorld()')
  assert(run('DwarvenRuinsLevels.loadedCount') < catalog.levels.length,
    'generating a world fetches only the documents its own attempts choose')
  const ruins = plain(run(`dungeonPackageLevels('dwarvenRuins').map(({level,z,index})=>({
    z,index,entry:level.caves[0].entrances[0],exit:level.caves[0].entrances[1],
    imported:!!level.importedDungeonLevel,source:level.importedDungeonSource,
    rooms:(level.rooms||[]).length,graph:!!level.roomGraph,traps:(level.traps||[]).length,
    hazards:(level.hazards||[]).length,champions:level.expectedChampions,
    dungeonFloor:level.dungeonFloor,floorCount:level.floorCount,progress:level.progress,
    landmarks:(level.landmarks||[]).length,
    enemies:enemies.filter(e=>e.alive&&e.level===z).length
  }))`))
  assert.equal(ruins.length, 4, 'three generated floors plus the imported DF floor')
  assert.deepEqual(ruins.map(floor => floor.imported), [false, false, true, false])
  assert.deepEqual(ruins.map(floor => floor.dungeonFloor), [1, 2, 3, 4])
  assert(ruins.every(floor => floor.floorCount === 4))
  for (let i = 0; i < ruins.length; i++) {
    assert.equal(ruins[i].progress, i / 3, 'floor progress includes the imported level')
    if (i < ruins.length - 1) assert.deepEqual(ruins[i].exit, ruins[i + 1].entry,
      'global stair coordinates match across every pair of adjacent floors')
  }
  assert(catalog.levels.some(entry => entry.id === ruins[2].source.id && entry.file === ruins[2].source.file),
    'the imported floor comes from a listed catalog entry')
  assert(Number.isInteger(ruins[2].source.sourceZ), 'the source DF z-level is retained')
  assert.equal(ruins[2].rooms, 0, 'no procedural rooms are generated on the DF floor')
  assert.equal(ruins[2].graph, false)
  assert.equal(ruins[2].hazards, 0, 'gas chambers and crushers remain optional per floor')
  assert(ruins[2].traps >= 4 && ruins[2].traps <= 10, 'ordinary corridor traps still use their configured count')
  assert(ruins[2].enemies > 0, 'the imported floor receives Ruins encounters')
  assert(ruins[2].champions >= 1, 'the imported floor rolls an expected Champion count')
  assert.equal(ruins[3].landmarks, 1, 'the generated final floor retains its throne hall')

  const imported = plain(run(`(()=>{
    const {level,z}=dungeonPackageLevels('dwarvenRuins')[2]
    return {
      map:level.map, entrances:level.caves[0].entrances,
      stairTiles:level.map.flatMap((row,y)=>row.map((tile,x)=>
        ['dwarvenstairsup','dwarvenstairsdown'].includes(tile)?{x,y,tile}:null).filter(Boolean)),
      doorTiles:level.map.flatMap((row,y)=>row.map((tile,x)=>
        tile==='dwarvendoorclosed'?{x,y}:null).filter(Boolean)),
      rubbleTiles:level.map.flatMap((row,y)=>row.map((tile,x)=>tile==='dwarvenrubble'
        ?{x,y,underlay:tileUnderlays[tileUnderlayKey(x,y,z)]}:null).filter(Boolean)),
      doors:level.importedDungeonSource.doors,
      sourceDoors:level.importedDungeonSource.sourceDoors || [],
      carvedPassage:level.importedDungeonSource.carvedPassage || [],
      carvedRubble:level.importedDungeonSource.carvedRubble || [],
      insertedRooms:level.importedDungeonSource.insertedRooms || [],
      mapCounts:Object.fromEntries(['dwarvenbed','dwarventable','dwarvenshelf','dwarvencrate']
        .map(kind=>[kind,level.map.flat().filter(tile=>tile===kind).length])),
      crateData:(level.crates||[]).length,
      itemCounts:Object.fromEntries(['chest','dwarvenstove','anvil','dwarvenremains','skeleton']
        .map(kind=>[kind,groundItems.filter(item=>item.level===z&&item.kind===kind).length])),
      gemCount:groundItems.filter(item=>item.level===z&&
        ['quartz','amethyst','topaz','aquamarine','emerald','sapphire','ruby','amber'].includes(item.kind)).length,
      decorations:Object.fromEntries(['workshop','alcohol-barrel','dwarven-wall-torch','dwarven-wall-relief']
        .map(kind=>[kind,caveDecorations.filter(prop=>prop.level===z&&prop.kind===kind).length])),
      fortifications:level.map.flat().filter(tile=>tile==='dwarvenfortification').length,
      boulders:level.map.flat().filter(tile=>tile==='boulder').length,
      missingBoulderUnderlays:level.map.reduce((count,row,y)=>count+row.filter((tile,x)=>
        tile==='boulder'&&!tileUnderlays[tileUnderlayKey(x,y,z)]).length,0),
      trapSafe:DungeonTraps.safeReachable(level.map,level.caves[0].entrances[0],
        new Set((level.traps||[]).map(t=>keyXY(t.trigger.x,t.trigger.y))))
        .has(keyXY(level.caves[0].entrances[1].x,level.caves[0].entrances[1].y))
    }
  })()`))
  assert.equal(imported.entrances.length, 2)
  assert.deepEqual(imported.stairTiles.map(s => s.tile).sort(),
    ['dwarvenstairsdown', 'dwarvenstairsup'], 'only the two connected endpoints are active stairs')
  assert(imported.stairTiles.some(s => s.tile === 'dwarvenstairsup' &&
    s.x === imported.entrances[0].x && s.y === imported.entrances[0].y))
  assert(imported.stairTiles.some(s => s.tile === 'dwarvenstairsdown' &&
    s.x === imported.entrances[1].x && s.y === imported.entrances[1].y))
  assert(Array.isArray(imported.doors), 'the imported floor records inferred door sets')
  if (['edil-bjor-z253', 'lunamud-z131-viewport.json'].includes(ruins[2].source.id))
    assert(imported.doors.length > 10, 'every qualifying wall opening receives a door set')
  assert.equal(imported.doorTiles.length,
    imported.doors.reduce((count, door) => count + door.leaves.length, 0) + imported.sourceDoors.length,
    'every recorded inferred or exported door leaf exists as a closed but unlocked door tile')
  const sourceDoorsWorld = plain(run(`(()=>{
    const {level}=dungeonPackageLevels('dwarvenRuins')[2]
    const meta=level.importedDungeonSource, entrances=level.caves[0].entrances
    return meta.sourceDoors || []
  })()`))
  const metaPointToWorld = (meta, entrances, point) => {
    const sdx = meta.exit.x - meta.entry.x, sdy = meta.exit.y - meta.entry.y
    const wdx = entrances[1].x - entrances[0].x, wdy = entrances[1].y - entrances[0].y
    let turns = -1
    for (let t = 0; t < 4; t++) {
      const rx = t === 0 ? sdx : t === 1 ? -sdy : t === 2 ? -sdx : sdy
      const ry = t === 0 ? sdy : t === 1 ? sdx : t === 2 ? -sdy : -sdx
      if (rx === wdx && ry === wdy) { turns = t; break }
    }
    const dx = point.x - meta.entry.x, dy = point.y - meta.entry.y
    const rx = turns === 0 ? dx : turns === 1 ? -dy : turns === 2 ? -dx : dy
    const ry = turns === 0 ? dy : turns === 1 ? dx : turns === 2 ? -dy : -dx
    return {x: entrances[0].x + rx, y: entrances[0].y + ry}
  }
  const sourceDoorWorldKeys = new Set(imported.sourceDoors.map(p => {
    const q = metaPointToWorld(ruins[2].source, imported.entrances, p)
    return q.x + ',' + q.y
  }))
  assert(sourceDoorsWorld.length === imported.sourceDoors.length &&
    [...sourceDoorWorldKeys].every(k => imported.doorTiles.some(p => p.x + ',' + p.y === k)),
    'every exported plus door is materialised as a door tile in the final map')
  const wallTypes = new Set(['dwarvenwall', 'dwarvenfortification', 'cavewall', 'dwarvenarrowwall'])
  const walkable = plain(run(`Object.fromEntries(Object.entries(TILE).map(([key, tile]) => [key, !!tile.walk]))`))
  // A trap mechanism may be installed on the floor beside a valid doorway
  // later in world generation; it does not change the inferred door geometry.
  const trapFloor = new Set(['dwarvenspikes', 'dwarvenpressureplate'])
  const openOrDoor = tile => !!walkable[tile] || tile === 'dwarvendoorclosed' || trapFloor.has(tile)
  // The persisted source metadata keeps its export-frame coordinates; read
  // actual door sets back from the world-rotated tile grid for geometry tests.
  const inferredDoorTiles = imported.doorTiles.filter(p =>
    !sourceDoorWorldKeys.has(p.x + ',' + p.y))
  const doorKeys = new Set(inferredDoorTiles.map(p => p.x + ',' + p.y))
  const seenDoors = new Set(), worldDoors = []
  for (const tile of inferredDoorTiles) {
    const {x, y} = tile
    if (seenDoors.has(x + ',' + y)) continue
    let horizontal = doorKeys.has((x - 1) + ',' + y) || doorKeys.has((x + 1) + ',' + y)
    let vertical = doorKeys.has(x + ',' + (y - 1)) || doorKeys.has(x + ',' + (y + 1))
    const leaves = []
    if (horizontal) {
      let first = x, last = x
      while (doorKeys.has((first - 1) + ',' + y)) first--
      while (doorKeys.has((last + 1) + ',' + y)) last++
      for (let xx = first; xx <= last; xx++) {
        leaves.push({x: xx, y})
        seenDoors.add(xx + ',' + y)
      }
    } else if (vertical) {
      let first = y, last = y
      while (doorKeys.has(x + ',' + (first - 1))) first--
      while (doorKeys.has(x + ',' + (last + 1))) last++
      for (let yy = first; yy <= last; yy++) {
        leaves.push({x, y: yy})
        seenDoors.add(x + ',' + yy)
      }
    } else {
      leaves.push({x, y})
      seenDoors.add(x + ',' + y)
    }
    worldDoors.push({kind: leaves.length === 2 ? 'double' : 'single', leaves})
  }
  assert.equal(worldDoors.length, imported.doors.length, 'every inferred door set is materialised once')
  assert.deepEqual(worldDoors.map(door => door.kind).sort(), imported.doors.map(door => door.kind).sort())
  for (const door of worldDoors) {
    assert(door.leaves.length === 1 || door.leaves.length === 2)
    const xs = door.leaves.map(p => p.x), ys = door.leaves.map(p => p.y)
    const minX = Math.min(...xs), maxX = Math.max(...xs)
    const minY = Math.min(...ys), maxY = Math.max(...ys)
    const verticalWall = maxX === minX && maxY - minY === door.leaves.length - 1
    const horizontalWall = maxY === minY && maxX - minX === door.leaves.length - 1
    const leafKeys = new Set(door.leaves.map(p => p.x + ',' + p.y))
    const around8 = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]
    const roomyWallCell = (wx, wy) => around8.filter(([dx, dy]) =>
      !leafKeys.has((wx + dx) + ',' + (wy + dy)) &&
      openOrDoor(imported.map[wy + dy]?.[wx + dx])).length >= 3
    const wallSupported = (wx, wy) => [[0, -1], [1, 0], [0, 1], [-1, 0]].some(([dx, dy]) =>
      !leafKeys.has((wx + dx) + ',' + (wy + dy)) &&
      wallTypes.has(imported.map[wy + dy]?.[wx + dx]))
    let wallOpening = false
    if (verticalWall && wallTypes.has(imported.map[minY - 1][minX]) &&
        wallTypes.has(imported.map[maxY + 1][minX]) &&
        door.leaves.every(leaf => openOrDoor(imported.map[leaf.y][leaf.x - 1]) &&
          openOrDoor(imported.map[leaf.y][leaf.x + 1])) &&
        [minY - 1, maxY + 1].every(wallY => openOrDoor(imported.map[wallY][minX - 1]) &&
          openOrDoor(imported.map[wallY][minX + 1]) && roomyWallCell(minX, wallY) &&
          wallSupported(minX, wallY))) wallOpening = true
    if (horizontalWall && wallTypes.has(imported.map[minY][minX - 1]) &&
        wallTypes.has(imported.map[minY][maxX + 1]) &&
        door.leaves.every(leaf => openOrDoor(imported.map[leaf.y - 1][leaf.x]) &&
          openOrDoor(imported.map[leaf.y + 1][leaf.x])) &&
        [minX - 1, maxX + 1].every(wallX => openOrDoor(imported.map[minY - 1][wallX]) &&
          openOrDoor(imported.map[minY + 1][wallX]) && roomyWallCell(wallX, minY) &&
          wallSupported(wallX, minY))) wallOpening = true
    assert(wallOpening, 'every door is a 1-2 field wall opening whose flanking wall cells ' +
      'are open on both sides, have at least three open neighbours and connect to another wall: ' +
      JSON.stringify({
        door, area: imported.map.slice(Math.max(0, minY - 3), maxY + 4)
          .map(row => row.slice(Math.max(0, minX - 3), maxX + 4))
      }))
    for (const leaf of door.leaves) {
      assert.equal(imported.map[leaf.y][leaf.x], 'dwarvendoorclosed')
      for (const stair of imported.entrances)
        assert(Math.max(Math.abs(leaf.x - stair.x), Math.abs(leaf.y - stair.y)) > 1,
          'inferred doors never encroach on a 3x3 stair landing')
    }
  }
  let invalidFortifications = 0
  for (let y = 0; y < imported.map.length; y++) for (let x = 0; x < imported.map[y].length; x++) {
    if (imported.map[y][x] !== 'dwarvenfortification') continue
    const usableAcross = (ax, ay) => !!walkable[imported.map[ay]?.[ax]] ||
      imported.map[ay]?.[ax] === 'dwarvenfortification'
    const vertical = usableAcross(x, y - 1) && usableAcross(x, y + 1)
    const horizontal = usableAcross(x - 1, y) && usableAcross(x + 1, y)
    if (!vertical && !horizontal) invalidFortifications++
  }
  assert.equal(invalidFortifications, 0,
    'every fortification has floor or another fortification on both opposite sides')
  assert.equal(imported.missingBoulderUnderlays, 0,
    'every imported boulder has the floor underlay needed for its transparent rock sprite')
  const passableTile = tile => typeof tile === 'string' &&
    (!!walkable[tile] || tile.startsWith('dwarvendoor') || tile === 'dwarvenrubble')
  const startKey = imported.entrances[0].x + ',' + imported.entrances[0].y
  const reachableKeys = new Set([startKey])
  const reachQueue = [imported.entrances[0]]
  for (let q = 0; q < reachQueue.length; q++) {
    const {x, y} = reachQueue[q]
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + dx, ny = y + dy, key = nx + ',' + ny
      if (reachableKeys.has(key) || !passableTile(imported.map[ny]?.[nx])) continue
      reachableKeys.add(key)
      reachQueue.push({x: nx, y: ny})
    }
  }
  const outsideSeen = new Set(reachableKeys)
  let largeUnreachableArea = 0
  for (let y = 0; y < imported.map.length; y++) for (let x = 0; x < imported.map[0].length; x++) {
    const key = x + ',' + y
    if (outsideSeen.has(key) || !passableTile(imported.map[y][x])) continue
    const queue = [{x, y}]
    outsideSeen.add(key)
    for (let q = 0; q < queue.length; q++) for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = queue[q].x + dx, ny = queue[q].y + dy, nextKey = nx + ',' + ny
      if (outsideSeen.has(nextKey) || !passableTile(imported.map[ny]?.[nx])) continue
      outsideSeen.add(nextKey)
      queue.push({x: nx, y: ny})
    }
    if (queue.length >= 4) largeUnreachableArea = queue.length
  }
  assert.equal(largeUnreachableArea, 0, 'every separated area of four or more floor tiles is reachable')
  if (ruins[2].source.id === 'lunamud-z131-viewport.json') {
    assert(imported.carvedPassage.length > 0 && imported.carvedRubble.length > 0,
      'separated rooms receive a carved connection with rubble along it')
    assert(imported.rubbleTiles.length >= imported.carvedRubble.length &&
      imported.rubbleTiles.every(tile => tile.underlay === 'marble'),
      'every carved passage tile is mineable rubble over a visible marble floor underlay')
  }
  if (ruins[2].source.id === 'zulbanunal-z53.json')
    assert(imported.insertedRooms.length > 0, 'vast open areas receive inserted small rooms')
  for (const room of imported.insertedRooms) {
    const xs = room.cells.map(p => p.x), ys = room.cells.map(p => p.y)
    const roomWidth = Math.max(...xs) - Math.min(...xs) + 1
    const roomHeight = Math.max(...ys) - Math.min(...ys) + 1
    assert(room.cells.length >= 9 &&
      roomWidth >= 3 && roomHeight >= 3 && roomWidth <= 6 && roomHeight <= 6,
      'each inserted room interior is between 3x3 and 6x6')
  }
  assert(imported.fortifications <= fortificationCounts[ruins[2].source.file],
    'only fortifications inside the chosen crop are materialised')
  if (fortificationCounts[ruins[2].source.file] > 0)
    assert(imported.fortifications > 0, 'exported fortifications next to floor are kept instead of becoming plain wall')
  assert(imported.mapCounts.dwarvencrate >= 1,
    'imported floor is dressed with smashable crates')
  if (imported.insertedRooms.length)
    assert(imported.mapCounts.dwarvenbed >= 1 && imported.mapCounts.dwarventable >= 1 &&
      imported.mapCounts.dwarvenshelf >= 1,
      'small closed rooms receive beds, tables and bookshelves')
  assert.equal(imported.crateData, imported.mapCounts.dwarvencrate,
    'the shared crate initializer registers every smashable crate on the imported floor')
  assert(imported.itemCounts.chest >= 1 && imported.gemCount >= 1 &&
    imported.itemCounts.dwarvenstove >= 1 && imported.itemCounts.anvil >= 1 &&
    imported.itemCounts.dwarvenremains >= 1 && imported.itemCounts.skeleton >= 1,
    'imported floor contains treasure, a stove, an anvil and both kinds of remains')
  assert(imported.decorations.workshop >= 1 && imported.decorations['alcohol-barrel'] >= 1 &&
    imported.decorations['dwarven-wall-torch'] >= 1 && imported.decorations['dwarven-wall-relief'] >= 1,
    'imported floor receives a workshop, barrels, wall torches and wall reliefs')
  const crop = ruins[2].source.crop
  const exportedWidth = ruins[2].source.exportedWidth, exportedHeight = ruins[2].source.exportedHeight
  const exportedMax = Math.max(exportedWidth, exportedHeight)
  assert(crop.w >= 20 && crop.h >= 20 && crop.w <= exportedMax && crop.h <= exportedMax,
    'crop metadata is usable in the orientation-transformed export frame: ' +
    JSON.stringify({crop, exportedWidth, exportedHeight}))
  if (exportedWidth <= plain(run('MAP_W')) && exportedHeight <= plain(run('MAP_H')))
    assert((crop.w === exportedWidth && crop.h === exportedHeight) ||
      (crop.w === exportedHeight && crop.h === exportedWidth),
      'a DF export that fits the world is kept as its full rectangle')
  assert(crop.w * crop.h >= 800,
    'the crop keeps a usable connected hall network instead of a narrow route strip')
  assert(crop.x >= 0 && crop.y >= 0 &&
    crop.x + crop.w <= exportedMax && crop.y + crop.h <= exportedMax,
    'source crop metadata stays in the immutable export frame')
  assert.equal(imported.trapSafe, true, 'traps leave a route from the imported entrance to its exit')

  const minesZ = plain(run('dwarvenMinesFirstZ()'))
  assert.equal(minesZ, Math.min(-9, ruins.at(-1).z - 1))
  assert.deepEqual(plain(run(`dungeonPackageLevels('dwarvenMines').map(({z})=>z)`)),
    Array.from({length: plain(run(`dungeonPackageLevels('dwarvenMines').length`))}, (_, i) => minesZ - i))

  await run(`(async()=>{
    rngState=97531
    const first=await DwarvenRuinsLevels.buildFloor({x:Math.floor(MAP_W/2),y:Math.floor(MAP_H/2)},2,4)
    rngState=97531
    const second=await DwarvenRuinsLevels.buildFloor({x:Math.floor(MAP_W/2),y:Math.floor(MAP_H/2)},2,4)
    if(first.importedDungeonSource.id!==second.importedDungeonSource.id ||
      JSON.stringify(first.importedDungeonSource)!==JSON.stringify(second.importedDungeonSource) ||
      first.map.join('\\n')!==second.map.join('\\n') ||
      JSON.stringify(first.caves[0].entrances)!==JSON.stringify(second.caves[0].entrances))
      throw Error('imported build is not deterministic')
  })()`)
  const placements = plain(await run(`(async()=>{
    const out=[]
    for(let seed=1;seed<=8;seed++){
      rngState=seed*7919
      const floor=await DwarvenRuinsLevels.buildFloor({x:Math.floor(MAP_W/2),y:Math.floor(MAP_H/2)},2,5)
      if(!floor)throw Error('no placement for variety seed '+seed)
      out.push(floor.importedDungeonSource)
    }
    return out
  })()`))
  assert(new Set(placements.map(source => source.orientation + ':' + source.crop.x + ',' +
    source.crop.y + ':' + source.exit.x + ',' + source.exit.y)).size > 1,
    'the seeded RNG varies at least the orientation, crop or stair pair between worlds')

  const before = plain(run(`dungeonPackageLevels('dwarvenRuins')
    .map(({level,z})=>({z,map:level.map,source:level.importedDungeonSource||null,
      imported:!!level.importedDungeonLevel,traps:level.traps,rooms:level.rooms,roomGraph:level.roomGraph}))`))
  context.importedSnapshot = plain(run('buildSaveObject()'))
  const rngBeforeLoad = run('rngState')
  run('loadGameFromObject(importedSnapshot,{isReplayInit:true})')
  assert.equal(run('rngState'), rngBeforeLoad, 'save restoration consumes no gameplay RNG')
  const after = plain(run(`dungeonPackageLevels('dwarvenRuins')
    .map(({level,z})=>({z,map:level.map,source:level.importedDungeonSource||null,
      imported:!!level.importedDungeonLevel,traps:level.traps,rooms:level.rooms,roomGraph:level.roomGraph}))`))
  assert.deepEqual(after, before, 'imported terrain, source metadata, traps and empty room metadata survive save/load')
  console.log('PASS imported DF Dwarven Ruins floor:', JSON.stringify({
    floors: ruins.length, importedFloor: 3, fortifications: imported.fortifications,
    traps: ruins[2].traps, enemies: ruins[2].enemies, firstMineZ: minesZ
  }))
})().catch(err => { console.error(err.stack); process.exitCode = 1 })
