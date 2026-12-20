const fs = require('node:fs')
const vm = require('node:vm')
const assert = require('node:assert/strict')

const source = fs.readFileSync('src/worldGen.js', 'utf8')
const generation = source.slice(source.indexOf('function surfaceReachableFromTemple()'),
  source.indexOf('function isSurfacePointReachableFromTemple('))
const tiles = JSON.parse(fs.readFileSync('content/tiles.json', 'utf8'))
const config = JSON.parse(fs.readFileSync('content/world_generation.json', 'utf8'))
const mapConfig = JSON.parse(fs.readFileSync('content/map_config.json', 'utf8'))
const npcTemplates = JSON.parse(fs.readFileSync('content/npcs.json', 'utf8')).templates
const rendering = JSON.parse(fs.readFileSync('content/rendering.json', 'utf8'))
const enemies = JSON.parse(fs.readFileSync('content/enemy_templates.json', 'utf8'))
const swampTiles = new Set(['swamp', 'swamppool', 'witchhut'])
const dirs = [[1,0],[-1,0],[0,1],[0,-1]]
const key = (x, y) => `${x},${y}`
const placement = source.slice(source.indexOf('function witchSpawnSpot()'),
  source.indexOf('// Shallow caves draw')) +
  source.slice(source.indexOf('function npcCanTraverseSurface('),
    source.indexOf('// Surface spider nests'))
assert.equal(npcTemplates.filter(t=>t.name==='Witch' && t.placement==='swamp' && !t.static).length,1)

function prepareNpcContext(ctx, seed) {
  let state = seed
  const rng = () => {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  Object.assign(ctx,{
    DIRS8:[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]],
    NPC_TEMPLATES:npcTemplates,ENEMY_TEMPLATES:[],SURFACE_TILES_PER_ENEMY:400,
    BELL_GUARD_EXCLUSION_RADIUS:8,bigBellPos:null,
    occupied:new Set(),enemies:[],groundItems:[],npcs:[],
    surfaceMap:ctx.map,tileUnderlays:ctx.tileUnderlays || {},gravediggerGraveKey:null,
    isWalkable:(x,y)=>!!tiles.tiles[ctx.map[y]?.[x]]?.walk,
    ensureGravediggerGrave:()=>{},linesForNpcTemplate:t=>t.lines || [],
    rng,randInt:(a,b)=>a+Math.floor(rng()*(b-a+1))
  })
  vm.runInContext(placement,ctx)
  return ctx
}

function checkNpcPlacement(ctx, seed) {
  prepareNpcContext(ctx,seed)
  const spot=ctx.witchSpawnSpot()
  assert(spot)
  assert.equal(Math.abs(spot.x-spot.hutX)+Math.abs(spot.y-spot.hutY),1)
  assert(!ctx.occupied.has(key(spot.x,spot.y)))
  assert.throws(()=>ctx.spawnEnemies(),/reserved before spawning enemies/)
  ctx.reserveWitchSpawn()
  assert(ctx.occupied.has(key(spot.x,spot.y)), 'World generation must reserve Witch neighbour')
  const cauldron=ctx.witchCauldronSpot(spot)
  assert(cauldron,'World generation must find an unoccupied dry swamp tile for the cauldron')
  assert.equal(Math.max(Math.abs(cauldron.x-spot.x),Math.abs(cauldron.y-spot.y)),1)
  assert.equal(ctx.map[cauldron.y][cauldron.x],'swamp')
  ctx.reserveWitchCauldron()
  assert.equal(ctx.map[cauldron.y][cauldron.x],'witchcauldron')
  assert.equal(ctx.tileUnderlays[key(cauldron.x,cauldron.y)],'swamp')
  assert(ctx.occupied.has(key(cauldron.x,cauldron.y)), 'World generation must reserve the cauldron tile')
  assert(!tiles.tiles.witchcauldron.walk && ctx.npcCanTraverseSurface(cauldron.x,cauldron.y)===false)
  ctx.spawnEnemies()
  assert.equal(ctx.enemies.length,0)
  ctx.spawnNpcs()
  const witches=ctx.npcs.filter(n=>n.name==='Witch')
  assert.equal(witches.length,1)
  assert.equal(witches[0].x,spot.x)
  assert.equal(witches[0].y,spot.y)
  assert.equal(witches[0].homeX,spot.x)
  assert.equal(witches[0].homeY,spot.y)
  assert(!witches[0].static && witches[0].services)
  assert.equal(witches[0].portrait,'witch')
  assert(ctx.npcCanTraverseSurface(spot.x,spot.y))
  assert(ctx.surfaceReachableFromTemple().has(key(spot.x,spot.y)))
  assert(ctx.surfaceReachableFromTemple().has(key(spot.hutX,spot.hutY)))
  assert.equal(ctx.map[spot.hutY][spot.hutX],'witchhut')
  assert(ctx.npcs.every((npc,i)=>ctx.npcs.findIndex(other=>other.x===npc.x&&other.y===npc.y)===i))
  assert(ctx.npcs.every(npc=>ctx.occupied.has(key(npc.x,npc.y))))
  return {...spot,cauldronX:cauldron.x,cauldronY:cauldron.y}
}

for (const name of swampTiles) {
  const code = tiles.tileCode[name]
  assert.equal(code?.length, 1)
  assert.deepEqual(Object.keys(tiles.tileCode).filter(tile => tiles.tileCode[tile] === code), [name])
}
for (const name of swampTiles) {
  assert(tiles.tiles[name]?.walk, `${name} must be walkable`)
  assert(tiles.tileDesc[name])
  const image = rendering.terrainTiles[name].image
  assert(fs.existsSync(image), `Missing ${image}`)
}
for (const name of ['Snake', 'Giant Spider', 'Dreadling']) {
  const enemy = enemies.find(entry => entry.name === name)
  assert(enemy.biomes.includes('swamp'))
}
for (const image of [
  ...rendering.specialTiles.swampDeadTree.variants,
  rendering.specialTiles.swampReeds.image,
  rendering.specialTiles.swampFungi.image,
  rendering.npc.characters.Witch.image,
  'img/npc/witch.jpg',
  'img/icons/witch-mushroom.svg'
]) assert(fs.existsSync(image), `Missing ${image}`)
assert(rendering.specialTiles.swampDeadTree.variants.every(image => /grassland-tree-dead-[123]\.png$/.test(image)))

function world(size, seed) {
  const map = Array.from({length: size}, () => Array(size).fill('grass'))
  for (let y = 0; y < Math.floor(size * .2); y++) map[y].fill('snow')
  for (let y = 14; y < 24; y++) for (let x = 9; x < 23; x++)
    map[y][x] = 'ancientForest'
  for (let y = 0; y < size; y++) {
    map[y][0] = 'water'
    map[y][size - 1] = 'water'
    if (y > 24 && y < size - 12) map[y][4] = 'river'
  }
  for (let y = 35; y < size - 35; y += 14)
    for (let x = 30; x < size - 25; x += 16) {
      if (((x * 13 + y * 7 + seed) % 5) === 0) map[y][x] = 'boulder'
      else if (((x * 7 + y * 13 + seed) % 7) === 0) map[y][x] = 'forest'
    }
  const center = size >> 1
  map[center][center] = 'temple'
  map[center + 6][center + 6] = 'village'
  map[center - 10][center - 22] = 'bigbell'
  map[center + 29][center - 14] = 'caveentrance'
  map[center - 26][center + 18] = 'dwarvengate'
  const grasslandTrees = new Set()
  for (let y = 35; y < size - 10; y += 8)
    for (let x = 29; x < size - 15; x += 9)
      if (map[y][x] === 'grass') grasslandTrees.add(key(x, y))
  const before = map.map(row => row.slice())
  const ctx = {MAP_H:size, MAP_W:size, map, spawnPoint:{x:center,y:center},
    WORLD_SEED: seed, grasslandTrees, tileUnderlays:{}, WORLD_GEN_CONFIG:config,
    TILE:tiles.tiles, keyXY:key, isLakeIce:tile => tile === 'ice',
    worldDecorationRoll:(x,y,salt) => {
      let n = seed ^ Math.imul(x,374761393) ^ Math.imul(y,668265263) ^ Math.imul(salt,1274126177)
      n = Math.imul(n ^ (n >>> 13),1274126177)
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296
    }}
  vm.createContext(ctx)
  vm.runInContext(generation, ctx)
  return {ctx, before}
}

const sizes = [184,210,235,260,290,320]
const seeds = [1,11,101]
const cases = sizes.flatMap(size=>seeds.map(seed=>[size,seed]))
  .concat([[184,67893],[210,12345]])
const sizeMultiplier = ctx => {
  const [min, max] = config.swamp.sizeMultiplierRange
  return min + ctx.worldDecorationRoll(0,0,604) * (max-min)
}
const swampTarget = (ctx, ancient) =>
  Math.round(ancient * config.swamp.ancientForestAreaRatio * sizeMultiplier(ctx))
const observedSizes = new Set()

for (const [size,seed] of cases) {
  const {ctx,before} = world(size,seed)
  assert(ctx.placeSwamp(), `No swamp at ${size}/${seed}`)
  const originalForest = before.flat().filter(tile => tile === 'ancientForest').length
  const snow = before.flat().filter(tile => tile === 'snow' || tile === 'taiga').length
  const points = []
  let landCount = 0
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const tile = ctx.map[y][x], was = before[y][x]
    if (!swampTiles.has(tile)) {
      assert.equal(tile, was, `Altered protected/non-swamp terrain at ${x},${y}`)
      continue
    }
    assert(['grass','forest','sand','water'].includes(was))
    if (was === 'water') assert.equal(tile,'swamppool')
    else landCount++
    assert(!ctx.grasslandTrees.has(key(x,y)))
    points.push({x,y})
  }
  const baseline = Math.round(originalForest * config.swamp.ancientForestAreaRatio)
  assert.equal(landCount,swampTarget(ctx,originalForest))
  assert(landCount >= baseline * 3 - 2 && landCount <= baseline * 4 + 2)
  observedSizes.add(landCount)
  assert(points.length > originalForest && points.length < snow)
  assert.equal(ctx.enclosedSwampLakes(points,new Set(points.map(p=>key(p.x,p.y)))).length,0,
    'every fully surrounded water component becomes a shallow pool')
  const huts = points.filter(p => ctx.map[p.y][p.x] === 'witchhut')
  assert.equal(huts.length,1)
  const hut = huts[0]
  assert(dirs.every(([dx,dy]) => ['swamp','swamppool'].includes(ctx.map[hut.y+dy][hut.x+dx])))
  const connected = new Set([key(hut.x,hut.y)]), queue = [hut]
  for (let i=0;i<queue.length;i++) for (const [dx,dy] of dirs) {
    const x=queue[i].x+dx,y=queue[i].y+dy,k=key(x,y)
    if (swampTiles.has(ctx.map[y]?.[x]) && !connected.has(k)) {
      connected.add(k);queue.push({x,y})
    }
  }
  assert.equal(connected.size, points.length)
  assert(ctx.surfaceReachableFromTemple().has(key(hut.x,hut.y)))
  const repeat = world(size,seed).ctx
  assert(repeat.placeSwamp())
  assert.deepEqual(ctx.map,repeat.map)
  const spot = checkNpcPlacement(ctx,seed)
  const repeatSpot = checkNpcPlacement(repeat,seed)
  assert.deepEqual([spot.x,spot.y,spot.cauldronX,spot.cauldronY],
    [repeatSpot.x,repeatSpot.y,repeatSpot.cauldronX,repeatSpot.cauldronY])
  console.log(`PASS ${size} seed ${seed}: ${points.length} connected, reachable swamp tiles`)
}
assert(observedSizes.size > 1,'different seeds must produce different swamp areas')

{
  const ctx=world(184,13).ctx
  for (const row of ctx.map) row.fill('water')
  for(let y=0;y<10;y++)ctx.map[y].fill('snow')
  for(let y=15;y<17;y++)for(let x=15;x<18;x++)ctx.map[y][x]='ancientForest'
  ctx.map[92][92]='temple'
  for(let i=93;i<130;i++)ctx.map[i][i]='hill'
  for(let y=130;y<135;y++)for(let x=130;x<135;x++)ctx.map[y][x]='grass'
  ctx.map[132][132]=ctx.map[133][132]='water'
  ctx.WORLD_GEN_CONFIG={...config,swamp:{...config.swamp,sizeMultiplierRange:[3,3]}}
  assert(ctx.placeSwamp(),'the connected swamp encloses a two-tile lake')
  assert.equal(ctx.map[132][132],'swamppool')
  assert.equal(ctx.map[133][132],'swamppool')
  assert.equal(ctx.map[132][135],'water','open water outside the swamp stays deep')
  assert.equal(ctx.map.flat().filter(tile=>swampTiles.has(tile)).length,25)
  const selected=new Set()
  const ring=[]
  for(let y=130;y<135;y++)for(let x=130;x<135;x++) {
    if(x===132 && (y===132 || y===133))continue
    ring.push({x,y});selected.add(key(x,y))
  }
  ctx.map[132][132]=ctx.map[133][132]='water'
  assert.equal(ctx.enclosedSwampLakes(ring,selected).length,2)
  ctx.map[132][131]='boulder'
  ctx.tileUnderlays[key(131,132)]='sand'
  selected.delete(key(131,132))
  assert.equal(ctx.enclosedSwampLakes(ring,selected).length,2,
    'a swamp-side boulder encloses the same lake as ordinary swamp ground')
  ctx.tileUnderlays[key(131,132)]='snow'
  assert.equal(ctx.enclosedSwampLakes(ring,selected).length,0,
    'a snow-covered rock does not count as a swamp shore')
  ctx.map[132][131]='river'
  assert.equal(ctx.enclosedSwampLakes(ring,selected).length,0,
    'a lake joined to a river is not enclosed')
  console.log('PASS fully enclosed lake becomes one contiguous shallow swamp pool')
}

{
  const constrained = world(184,13).ctx
  const before = constrained.map.map(row=>row.slice())
  const trees = new Set(constrained.grasslandTrees)
  constrained.WORLD_GEN_CONFIG = {...config,swamp:{...config.swamp,sizeMultiplierRange:[100,100]}}
  assert.equal(constrained.placeSwamp(),false,'reject swamp larger than the snow biome')
  assert.deepEqual(constrained.map,before,'rejection must not alter protected terrain')
  assert.deepEqual(constrained.grasslandTrees,trees,'rejection must not remove trees')

  const blocked = world(184,13).ctx
  assert(blocked.placeSwamp())
  prepareNpcContext(blocked,13)
  const spot=blocked.witchSpawnSpot()
  blocked.occupied.add(key(spot.x,spot.y))
  assert.throws(()=>blocked.reserveWitchSpawn(),/reserve for the Witch/)
  blocked.occupied.clear()
  blocked.reserveWitchSpawn()
  blocked.spawnEnemies()
  blocked.enemies.push({x:spot.x,y:spot.y,level:0,alive:true})
  assert.throws(()=>blocked.spawnNpcs(),/reserved swamp neighbour/)

  const loot = world(184,14).ctx
  assert(loot.placeSwamp())
  prepareNpcContext(loot,14)
  loot.reserveWitchSpawn()
  loot.spawnEnemies()
  const lootSpot=loot.witchSpawnSpot()
  loot.groundItems.push({x:lootSpot.x,y:lootSpot.y,level:0,kind:'chest'})
  assert.throws(()=>loot.spawnNpcs(),/reserved swamp neighbour/)
  console.log('PASS Witch reservation rejects occupied enemy/loot tiles')
}

const realSurface = source.slice(source.indexOf('function makeNoise('),source.indexOf('let map = []')) +
  source.slice(source.indexOf('function generateSurface('),source.indexOf('// A temple walled in')) +
  generation +
  source.slice(source.indexOf('function placeAncientForest('),
    source.indexOf('/* ============================== ENEMIES / ITEMS ON MAP'))
for (const [size,seed] of cases) {
  let state = seed
  const rng = () => {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const ctx = {MAP_H:size,MAP_W:size,WORLD_SEED:seed,WORLD_GEN_CONFIG:config,
    ANCIENT_FOREST_SIZE:mapConfig.landmarks.ancientForestSize,
    ANCIENT_FOREST_MIN_VILLAGE_DIST:mapConfig.landmarks.ancientForestMinVillageDistance,
    TOMBSTONE_INSCRIPTIONS:[],map:[],tileUnderlays:{},grasslandTrees:new Set(),
    villageHuts:[],villageCenter:null,mausoleumMap:null,mausoleumHutPos:null,
    TILE:tiles.tiles,DIRS8:[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]],
    keyXY:key,rng,chance:p=>rng()<p,randInt:(a,b)=>a+Math.floor(rng()*(b-a+1)),
    pick:a=>a[Math.floor(rng()*a.length)],shuffleTombstoneOrder:()=>{},
    placeBlackPillar:()=>{},placeVillage:()=>{},placeCemetery:()=>{},
    assignVillageHutNames:()=>{},syncMausoleumHutToOddTombstone:()=>{},
    placeBigBell:()=>{},isLakeIce:()=>false,worldDecorationRoll:(x,y,salt)=>{
      let n=seed ^ Math.imul(x,374761393) ^ Math.imul(y,668265263) ^ Math.imul(salt,1274126177)
      n=Math.imul(n^(n>>>13),1274126177)
      return ((n^(n>>>16))>>>0)/4294967296
    }}
  vm.createContext(ctx)
  vm.runInContext(realSurface,ctx)
  ctx.generateSurface()
  const before = ctx.map.map(row=>row.slice())
  const ancient = before.flat().filter(tile=>tile==='ancientForest').length
  assert(ancient > 0)
  assert(ctx.placeSwamp(),`No swamp on real ${size}/${seed} terrain`)
  const swamp = ctx.map.flat().filter(tile=>swampTiles.has(tile)).length
  const converted = ctx.map.flat().filter((tile,i)=>
    tile==='swamppool' && before[Math.floor(i/size)][i%size]==='water').length
  const snow = before.flat().filter(tile=>tile==='snow'||tile==='taiga').length
  const baseline = Math.round(ancient * config.swamp.ancientForestAreaRatio)
  assert.equal(swamp-converted,swampTarget(ctx,ancient))
  assert(swamp-converted >= baseline * 3 - 2 && swamp-converted <= baseline * 4 + 2)
  assert(snow > swamp)
  const huts = []
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    if (ctx.map[y][x]==='witchhut') huts.push({x,y})
    if (!swampTiles.has(ctx.map[y][x])) assert.equal(ctx.map[y][x],before[y][x])
  }
  assert.equal(huts.length,1)
  const hut = huts[0]
  assert(ctx.surfaceReachableFromTemple().has(key(hut.x,hut.y)))
  assert(dirs.every(([dx,dy])=>['swamp','swamppool'].includes(ctx.map[hut.y+dy][hut.x+dx])))
  const connected=new Set([key(hut.x,hut.y)]),queue=[hut]
  for(let i=0;i<queue.length;i++)for(const [dx,dy] of dirs){
    const x=queue[i].x+dx,y=queue[i].y+dy,k=key(x,y)
    if(swampTiles.has(ctx.map[y]?.[x])&&!connected.has(k)){connected.add(k);queue.push({x,y})}
  }
  assert.equal(connected.size,swamp)
  assert.equal(ctx.enclosedSwampLakes(queue,new Set(queue.map(p=>key(p.x,p.y)))).length,0)
  checkNpcPlacement(ctx,seed)
  console.log(`PASS real ${size} seed ${seed}: ${ancient} forest / ${swamp} swamp / ${snow} snow`)
}
