const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {run}=require('./helpers/node-game-runtime.cjs')
;(async()=>{
  await run('loadContent()')
  run('log = () => {}')
  const save=JSON.parse(fs.readFileSync(path.join(__dirname,'saves/Tester_start.json')))
  run('loadGameFromObject('+JSON.stringify(save)+',{isReplayInit:true})')
  run(`(()=>{
    const merchant=npcs.find(n=>n.name==='Merchant')
    if(!merchant || !npcMenuOptions(merchant).some(o=>o.id==='gossip'))throw Error('merchant gossip unavailable')
    const original=WanderingTravellers.serializeRegions()
    const oldChance=chance, oldPick=pick, oldLog=log, oldHint=merchantFortHintGiven, oldRuin=dwarvenRuin
    const oldTile=surfaceMap[0][0], oldDiscovered=discovered[0][0]
    const oldPosition={x:player.x,y:player.y}
    try {
      const regions=Array.from({length:9},()=>({total:10,killed:0,unlocked:false}))
      player.x=merchant.x;player.y=merchant.y
      chance=()=>true;pick=lines=>lines[0]
      merchantFortHintGiven=true
      dwarvenRuin={x:0,y:0}
      surfaceMap[0][0]='dwarvengate'
      discovered[0][0]=false
      let heard=''
      log=text=>{heard=text}
      WanderingTravellers.restoreRegions({regions,population:[]})
      if(WanderingTravellers.centralRegionCleared())throw Error('uncleared central region')
      const actualHint=tryMerchantFortHint
      try {
        tryMerchantFortHint=()=>{heard='The Merchant marks the dwarven fort ruins on your map.';return true}
        merchantFortHintGiven=false
        pick=lines=>lines[lines.length-1]
        interactNpcTopic(merchant,'gossip')
        if(!heard.includes('dwarven fort ruins'))throw Error('gossip fort hint')
      } finally {tryMerchantFortHint=actualHint}
      merchantFortHintGiven=true
      pick=lines=>lines[0]
      interactNpcTopic(merchant,'gossip')
      if(!heard.includes('Few visitors, fewer wares.'))throw Error('uncleared merchant gossip')
      regions[4].killed=6
      WanderingTravellers.restoreRegions({regions,population:[]})
      if(WanderingTravellers.centralRegionCleared())throw Error('premature central clearance')
      regions[4].killed=7
      WanderingTravellers.restoreRegions({regions,population:[]})
      if(!WanderingTravellers.centralRegionCleared())throw Error('70 percent central clearance')
      interactNpcTopic(merchant,'gossip')
      if(!heard.includes("Folk say the roads are quieter now."))throw Error('cleared merchant gossip')
      chance=()=>false
      pick=lines=>lines.find(line=>line===merchant.lines[0]) || lines[0]
      interactNpcTopic(merchant,'gossip')
      if(!heard.includes(merchant.lines[0]))throw Error('ordinary gossip fallback')
      interactNpcTopic(merchant,'rumors')
      if(!heard.includes(merchant.lines[0]))throw Error('legacy rumor topic')
    } finally {
      WanderingTravellers.restoreRegions(original)
      player.x=oldPosition.x;player.y=oldPosition.y
      chance=oldChance;pick=oldPick;log=oldLog
      merchantFortHintGiven=oldHint
      dwarvenRuin=oldRuin
      surfaceMap[0][0]=oldTile
      discovered[0][0]=oldDiscovered
    }
  })()`)
  for(const seed of [12345,67893,20261211]) {
    const result=run(`(()=>{
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      npcs=npcs.filter(n=>!n.traveller);rebuildActiveLevelOccupancy();rngState=${seed}
      check(WanderingTravellers.spawn(),'spawn succeeds')
      const ns=npcs.filter(n=>n.traveller),reserved=new Set([player.name,...villageHuts.map(h=>h.name),...npcs.filter(n=>!n.traveller).map(n=>n.name)].filter(Boolean).map(n=>n.toLowerCase()))
      check(ns.length>=1&&ns.length<=2,'population')
      for(const n of ns){
        check(!reserved.has(n.name.toLowerCase()),'unique name');reserved.add(n.name.toLowerCase())
        const a=[n.x,MAP_W-1-n.x,n.y,MAP_H-1-n.y],b=[n.travelTarget.x,MAP_W-1-n.travelTarget.x,n.travelTarget.y,MAP_H-1-n.travelTarget.y]
        check(a.some((v,i)=>v<Math.ceil((i<2?MAP_W:MAP_H)*.15)&&b[i^1]<Math.ceil((i<2?MAP_W:MAP_H)*.15)),'opposite edges')
        check(!WanderingTravellers.nearPlayer(n),'spawn outside visibility')
        check(occupied.has(keyXY(n.x,n.y))&&!enemies.some(e=>e.alive&&(e.level??0)===0&&e.x===n.x&&e.y===n.y),'no overlap')
        let prev=n
        for(const p of n.travelPath){check(Math.max(Math.abs(prev.x-p.x),Math.abs(prev.y-p.y))===1&&isWalkable(p.x,p.y)&&map[p.y][p.x]!=='water','valid route');prev=p}
        check(prev.x===n.travelTarget.x&&prev.y===n.travelTarget.y,'route ends at destination')
        check(npcMenuOptions(n).map(o=>o.id).join()==='greet,news,trade','traveller menu')
      }
      const snap=JSON.parse(JSON.stringify(buildSaveObject())),before=JSON.stringify(snap.npcs)
      loadGameFromObject(snap,{isReplayInit:true})
      check(JSON.stringify(buildSaveObject().npcs)===before&&rngState===snap.rngState,'exact save/replay restoration')
      return ns.length
    })()`)
    assert(result>=1&&result<=2)
    console.log('PASS traveller spawn and save on fixed fixture, seed',seed,'count',result)
  }
  run(`(()=>{
    const check=(ok,msg)=>{if(!ok)throw Error(msg)}
    const i=npcs.findIndex(n=>n.traveller),n=npcs[i],oldAction=enemyFarWanderAction
    enemyFarWanderAction=()=> 'advance'
    try {
      turnCount=8-(n.portraitSeed&7);enemies=[];rebuildActiveLevelOccupancy()
      const next={...n.travelPath[0]};WanderingTravellers.turn(n,i)
      check(n.x===next.x&&n.y===next.y,'offscreen advance')
      const oldName=n.name,oldSeed=n.portraitSeed
      occupied.delete(keyXY(n.x,n.y));n.x=n.travelTarget.x;n.y=n.travelTarget.y;n.travelPath=[];occupied.add(keyXY(n.x,n.y))
      player.x=n.x;player.y=n.y;WanderingTravellers.turn(n,i)
      check(npcs[i]===n,'no visible replacement')
      player.x=spawnPoint.x;player.y=spawnPoint.y;WanderingTravellers.turn(n,i)
      const replacement=npcs[i];check(replacement!==n&&replacement.name!==oldName&&replacement.portraitSeed!==oldSeed,'offscreen replacement changes identity')
      check(occupied.has(keyXY(replacement.x,replacement.y)),'replacement occupies its tile')
      replacement.talkFreezeTurns=2;const oldX=replacement.x,oldY=replacement.y
      simulateSurfaceFarWandering(1)
      check(replacement.talkFreezeTurns===1&&replacement.x===oldX&&replacement.y===oldY,'catch-up respects greeting freeze')
      simulateSurfaceFarWandering(2)
      check(replacement.talkFreezeTurns===0&&(replacement.x!==oldX||replacement.y!==oldY),'catch-up advances traveller')
      player.name=replacement.name;WanderingTravellers.renameConflicts();check(replacement.name!==player.name,'permadeath name conflict resolved')
    } finally {enemyFarWanderAction=oldAction}
  })()`)
  console.log('PASS offscreen movement, visible arrival, replacement, catch-up, name conflict')
  await run(`(async () => {
    const check = (ok, message) => { if (!ok) throw Error(message) }
    const entrance = caves.flatMap(c => c.entrances).find(p =>
      surfaceMap[p.y][p.x] === 'caveentrance' && undergroundMap[p.y][p.x] === 'caveentrance')
    check(entrance, 'matching cave entrance')
    const n = npcs.find(n => n.traveller)
    npcs = [n]
    enemies = []
    player.x = entrance.x
    player.y = entrance.y
    const farPoint = [n.travelTarget, n].find(p => !WanderingTravellers.nearPlayer(p))
    check(farPoint, 'arrived traveller is eligible for ordinary replacement')
    const distant = {x: farPoint.x, y: farPoint.y}
    n.x = distant.x
    n.y = distant.y
    n.travelTarget = {x: n.x, y: n.y}
    n.travelPath = []
    n.travelArrived = true
    n.talkFreezeTurns = 2
    turnCount = 32
    rebuildActiveLevelOccupancy()
    check(enterCave() && currentZ === -1 && surfaceDepartureTurn === 32, 'depart at the same XY')
    const before = JSON.stringify(n)
    const startRng = rngState
    for (let i = 0; i < 24; i++) {
      turnCount++
      npcTurn()
    }
    check(JSON.stringify(n) === before && rngState === startRng, 'merchant state and RNG paused underground')
    ensureReplayItemIds()
    const snapshot = structuredClone(buildSaveObject())
    const result = () => JSON.stringify({
      npcs: buildSaveObject().npcs, rngState, occupied: [...occupied], currentZ, surfaceDepartureTurn
    })
    const merchantState = () => JSON.stringify(buildSaveObject().npcs)
    const originalPaint = paintLoading, originalNow = performance.now
    let paints = 0
    try {
      const originalStock = JSON.stringify(n.stock)
      check(enterCave(), 'return from cave')
      check(currentZ === 0 && player.x === entrance.x && player.y === entrance.y, 'return keeps shared XY')
      check(npcs[0] === n && JSON.stringify(n.stock) === originalStock && n.talkFreezeTurns === 0,
        'arrived merchant keeps identity and stock through every due replacement')
      check(n.x !== distant.x || n.y !== distant.y || rngState !== startRng, 'merchant applies elapsed turns')
      const expected = result()
      const expectedMerchant = merchantState()
      loadGameFromObject(snapshot, {isReplayInit: true})
      replayAnimationsDisabled = false
      let clock = 0
      performance.now = () => (clock += 10)
      paintLoading = async () => { paints++; check(surfaceCatchupBusy, 'input locked across paint') }
      startReplayRecording()
      const returning = inspect()
      check(returning?.then, 'long return uses batched simulation')
      await returning
      check(paints > 1 && result() === expected, 'saved departure and different presentation give identical result')
      check(!updateSurfaceAbsence(-1) && result() === expected, 'catch-up cannot run twice')
      const recorded = structuredClone(replayData)
      const action = recorded.actions[0]
      check(action.type === 'inspect' && action._rngEnd === recorded.rng.length && action._rngEnd > action._rngStart,
        'merchant catch-up RNG belongs to the return action')
      loadGameFromObject(recorded.initialState, {isReplayInit: true})
      replayRecording = false
      replayPlaying = true
      replaySimulationMode = true
      replayAnimationsDisabled = true
      activeReplay = recorded
      replayRngIndex = 0
      await runReplayAction(action)
      check(replayPlaying && replayRngIndex === action._rngEnd && merchantState() === expectedMerchant &&
        currentZ === 0 && surfaceDepartureTurn === null, 'playback restores exact merchant state and consumes recorded RNG')
    } finally {
      paintLoading = originalPaint
      performance.now = originalNow
      replayPlaying = replayRecording = replaySimulationMode = replayAnimationsDisabled = false
    }
  })()`)
  console.log('PASS cave pause, arrived stock preservation, save restoration and batched return')
  run(`(() => {
    const check = (ok, message) => { if (!ok) throw Error(message) }
    const saved = {map, surfaceMap, grasslandTrees, tower, npcs, enemies, groundItems, occupied,
      enemyFarWanderAction, enemyFarWander, pick, playerX: player.x, playerY: player.y}
    try {
      map = surfaceMap = Array.from({length: MAP_H}, () => Array(MAP_W).fill('mountain'))
      tower = null
      grasslandTrees = new Set()
      enemies = []
      groundItems = []
      player.x = 90
      player.y = 90
      const n = {traveller: true, portraitSeed: 3, x: 40, y: 40, travelTarget: {x: 46, y: 40},
        travelPath: [{x: 41, y: 40}]}
      npcs = [n]
      rebuildActiveLevelOccupancy()
      enemyFarWanderAction = () => 'advance'
      for (let x = 40; x <= 46; x++) {
        map[40][x] = x === 40 || x === 46 ? 'grass' : 'forest'
        map[39][x] = 'grass'
      }
      map[40][41] = 'caveentrance'
      map[40][42] = 'grass'
      grasslandTrees.add(keyXY(42, 40))
      groundItems.push({x: 43, y: 40, kind: 'dwarvenstove', level: 0})
      WanderingTravellers.turn(n, 0, 4)
      check(n.x === 40 && n.y === 40, 'traveller waits for its own retry slot')
      WanderingTravellers.turn(n, 0, 5)
      check([n, ...n.travelPath].slice(0, -1).every(p => p.y === 39), 'safe open route around terrain and props')

      for (let x = 40; x <= 46; x++) map[40][x] = 'grass'
      grasslandTrees.clear()
      groundItems = []
      n.x = 40
      n.y = 40
      n.travelPath = Array.from({length: 6}, (_, i) => ({x: 41 + i, y: 40}))
      rebuildActiveLevelOccupancy()
      enemyFarWanderAction = () => 'roam'
      pick = options => options[0]
      for (let t = 1; t <= 6; t++) WanderingTravellers.turn(n, 0, t)
      check(n.travelArrived && n.x === 46 && n.y === 40, 'consecutive roaming rolls make progress')

      n.x = 2
      n.y = 40
      n.travelTarget = {x: 0, y: 40}
      n.travelArrived = false
      n.travelPath = []
      map[40][0] = map[40][2] = map[41][2] = 'grass'
      groundItems.push({x: 2, y: 41, kind: 'chest'})
      rebuildActiveLevelOccupancy()
      enemyFarWanderAction = () => 'advance'
      WanderingTravellers.turn(n, 0, 29)
      check(!n.travelArrived && n.x === 2 && n.y === 40 && n.travelTarget.x === 0,
        'boxed merchant cannot declare arrival on its own tile or a chest')
      groundItems = []
      WanderingTravellers.turn(n, 0, 61)
      check(n.travelArrived && n.y === 41, 'free reachable alternative is used on retry')

      n.x = 40
      n.y = 40
      n.travelTarget = {x: 46, y: 40}
      n.travelArrived = false
      n.travelPath = Array.from({length: 6}, (_, i) => ({x: 41 + i, y: 40}))
      n.talkFreezeTurns = 0
      player.x = 42
      player.y = 40
      turnCount = 7
      rebuildActiveLevelOccupancy()
      simulateSurfaceFarWandering(1)
      check(n.x === 40 && n.y === 40, 'catch-up keeps the return tile and its neighbors clear')
      npcTurn()
      check(n.x === 41 && n.y === 40, 'ordinary travel can approach the player')

      player.x = 90
      player.y = 90
      enemies = [
        {x: 39, y: 55, level: 0, alive: true, aggro: 2, wander: 'far', abilities: []},
        {x: 42, y: 40, level: -1, alive: true, aggro: 16, abilities: []}
      ]
      rebuildActiveLevelOccupancy()
      enemyFarWander = e => {
        occupied.delete(keyXY(e.x, e.y))
        e.y = 40
        occupied.add(keyXY(e.x, e.y))
      }
      enemyFarWanderAction = () => 'idle'
      simulateSurfaceFarWandering(1)
      check(n.x === 42 && n.y === 40 && n.travelPath.length === 0,
        'merchant reacts to wildlife after it moves and ignores occupants on another floor')
    } finally {
      ({map, surfaceMap, grasslandTrees, tower, npcs, enemies, groundItems, occupied,
        enemyFarWanderAction, enemyFarWander, pick} = saved)
      player.x = saved.playerX
      player.y = saved.playerY
    }
  })()`)
  console.log('PASS terrain, roaming progress, blocked destinations and return safety')
  run(`(()=>{
    const n=npcs.find(n=>n.traveller),w=MAP_W,h=MAP_H,old=structuredClone(n.travelPath),target={...n.travelTarget}
    rotateGeneratedWorld(1)
    const rotate=p=>({x:h-1-p.y,y:p.x})
    if(MAP_W!==h||MAP_H!==w||JSON.stringify(n.travelPath)!==JSON.stringify(old.map(rotate))||JSON.stringify(n.travelTarget)!==JSON.stringify(rotate(target)))throw Error('traveller route rotation')
  })()`)
  console.log('PASS traveller route rotates with shared world coordinates')
  run(`(() => {
    const check = (ok, message) => { if (!ok) throw Error(message) }
    const saved = {map, surfaceMap, npcs, enemies, occupied, isWalkable, enemyFarWanderAction,
      turnCount, playerX: player.x, playerY: player.y, godMode: player.godMode}
    const regionsBefore = WanderingTravellers.serializeRegions()
    try {
      map = surfaceMap = Array.from({length: MAP_H}, () => Array(MAP_W).fill('grass'))
      player.x = 100
      player.y = 100
      player.godMode = true
      turnCount = 7
      const arrived = {traveller: true, name: 'Arrived', portraitSeed: 1, x: 5, y: 5,
        travelArrived: true, travelTarget: {x: 5, y: 5}, travelPath: []}
      npcs = [arrived]
      enemies = []
      for (let y = 0; y < MAP_H; y += 50) for (let x = 0; x < MAP_W; x += 50)
        enemies.push({x, y, level: 0, alive: true, aggro: 0})
      rebuildActiveLevelOccupancy()
      enemyFarWanderAction = () => 'idle'
      isWalkable = () => { throw Error('failed spawn should skip terrain search') }
      const beforeRng = rngState
      WanderingTravellers.turn(arrived, 0)
      check(npcs[0] === arrived && rngState === beforeRng, 'no search or stock roll without a spawn tile')

      const fillSlots = count => {
        npcs = [arrived, ...Array.from({length: count - 1}, (_, i) => ({
          ...arrived, x: 6 + i, y: 10, portraitSeed: i + 2, name: 'Merchant ' + i,
          travelArrived: false
        }))]
        rebuildActiveLevelOccupancy()
      }
      fillSlots(5)
      check(!WanderingTravellers.spawnGodTraveller(), 'five travellers fill the world cap')
      fillSlots(4)
      WanderingTravellers.restoreRegions({...regionsBefore, pendingEscortReplacements: [
        {name: 'Departed', portraitSeed: 999, x: 110, y: 110, nextAttempt: 1000}
      ]})
      check(!WanderingTravellers.spawnGodTraveller(), 'a pending successor reserves the fifth slot')

      WanderingTravellers.restoreRegions(regionsBefore)
      fillSlots(6)
      npcTurn()
      check(npcs.length === 5 && !npcs.includes(arrived) && !occupied.has(keyXY(arrived.x, arrived.y)),
        'normal departure brings an already overfull world back to the cap')

      isWalkable = saved.isWalkable
      enemies = []
      npcs = []
      rebuildActiveLevelOccupancy()
      turnCount = 32
      const eligibleRegions = Array.from({length: 9}, (_, index) =>
        ({total: 10, killed: index === 0 ? 8 : 0, unlocked: false}))
      WanderingTravellers.restoreRegions({regions: eligibleRegions, population: []})
      WanderingTravellers.regionalSpawn()
      const regional = npcs[0]
      const inFirstRegion = p => p.x * 3 < MAP_W && p.y * 3 < MAP_H
      check(npcs.length === 1 && inFirstRegion(regional) && !inFirstRegion(regional.travelTarget) &&
        !WanderingTravellers.nearPlayer(regional), 'regional spawn retains its start and destination rules')
    } finally {
      ({map, surfaceMap, npcs, enemies, occupied, isWalkable, enemyFarWanderAction, turnCount} = saved)
      player.x = saved.playerX
      player.y = saved.playerY
      player.godMode = saved.godMode
      WanderingTravellers.restoreRegions(regionsBefore)
    }
  })()`)
  run(`(() => {
    const check = (ok, message) => {if (!ok) throw Error(message)}
    const savedRegions = WanderingTravellers.serializeRegions(), savedEscort = WanderingTravellers.serializeEscort()
    const previousLog = log
    const logs = []
    log = (msg, tone) => logs.push({msg, tone})
    try {
      const regions = [{total:10,killed:6,unlocked:false}]
      const population = [['other',0],['threshold',0],['later',0]]
      WanderingTravellers.restoreRegions({regions,population})
      const before = WanderingTravellers.reputationPoints()
      WanderingTravellers.recordDeath({id:'other'}, false)
      check(WanderingTravellers.reputationPoints() === before, 'uncredited death does not clear a region')
      WanderingTravellers.recordDeath({id:'threshold'}, true)
      check(WanderingTravellers.reputationPoints() === before+1 &&
        logs.filter(line=>line.tone==='region-cleared').length===1, 'exactly 70% clears a region and awards one point')
      WanderingTravellers.restoreRegions(WanderingTravellers.serializeRegions())
      WanderingTravellers.restoreEscort(WanderingTravellers.serializeEscort())
      WanderingTravellers.recordDeath({id:'threshold'}, true)
      WanderingTravellers.recordDeath({id:'later'}, true)
      check(WanderingTravellers.reputationPoints() === before+1 &&
        logs.filter(line=>line.tone==='region-cleared').length===1, 'restoring and killing again cannot grant another point')
      const kinds = {
        Scrolls: it => isScrollKind(it.kind),
        Potions: it => /potion/i.test(it.kind),
        Equipment: it => ['weapon','shield','armor','arrows'].includes(it.artifactSlot || it.kind),
        Food: it => ['mushroom','ediblemushroom','meat','roastedMeat','berries'].includes(it.kind)
      }
      const beforeRng = rngState
      for (let seed=0;seed<128;seed++) {
        const roll=((Math.imul(Math.imul(seed ^ 0x51ed270b,0x85ebca6b),1664525)+1013904223)>>>0)/4294967296*100
        for (const regional of [false,true]) {
          const limits=regional?[5,25,60,90,100]:[15,45,80,95,100]
          const expected=['poor','modest','average','wealthy','rich'][limits.findIndex(limit=>roll<=limit)]
          const stock=WanderingTravellers.generateStock(seed,regional)
          check(stock.wealth===expected,'merchant wealth follows its spawn distribution')
          check(JSON.stringify(stock)===JSON.stringify(WanderingTravellers.generateStock(seed,regional)),
            'merchant stock remains deterministic for both distributions')
        }
      }
      const stocks = Array.from({length:300},(_,i)=>WanderingTravellers.generateStock(i))
      const specialists = stocks.filter(s=>s.specialty)
      check(specialists.length > 110 && specialists.length < 190 &&
        new Set(specialists.map(s=>s.specialty)).size === 5, 'about half of merchants specialize across five categories')
      check(stocks.every(s=>s.stock.length) && specialists.every(s=>
        s.stock.every(it=>it.kind==='idscroll' || (kinds[s.specialty] ? kinds[s.specialty](it) : !Object.values(kinds).some(test=>test(it))))),
         'specialists start with affordable specialty stock or identification')
      for (const regional of [false,true]) {
        const sample=Array.from({length:4000},(_,i)=>WanderingTravellers.generateStock(i,regional))
        for (const specialist of [false,true]) {
          const group=sample.filter(s=>(s.specialty==='Scrolls')===specialist)
          const rate=group.filter(s=>s.stock.some(it=>it.kind==='idscroll')).length/group.length
          check(Math.abs(rate-(specialist?.9:.7))<.045,'identification stock rate '+rate)
        }
        for (const s of sample) {
          const total=items=>items.reduce((sum,it)=>sum+travellerStockCost(it)*(it.count??1),0)
          const identification=s.stock.filter(it=>it.kind==='idscroll')
          const artifacts=s.stock.filter(it=>it.kind==='artifact')
          const other=s.stock.filter(it=>it.kind!=='idscroll'&&it.kind!=='artifact')
          check(identification.length<=1 && total(identification)<=s.stockBudget,
            'identification is a single affordable reservation')
          check(s.stock.filter(it=>isScrollKind(it.kind)).reduce((sum,it)=>sum+(it.count??1),0)<=2,
            'reserved identification counts toward scroll cap')
          check(total(other)<=Math.max(0,s.stockBudget-total(identification)-total(artifacts)),
            'ordinary goods fit after identification and artifact')
        }
      }
      check(JSON.stringify(stocks[42]) === JSON.stringify(WanderingTravellers.generateStock(42)) &&
        rngState === beforeRng, 'stock and specialty use a private deterministic RNG stream')
    } finally {
      log = previousLog
      WanderingTravellers.restoreRegions(savedRegions)
      WanderingTravellers.restoreEscort(savedEscort)
    }
  })()`)
  console.log('PASS regional clearance threshold, one-time reward and deterministic specialty stock')
  console.log('PASS spawn precheck, regional routes, five slots including successors, overfull world departure')
  run(`(() => {
    const check = (ok, message) => { if (!ok) throw Error(message) }
    const saved = {map, surfaceMap, occupied, spawnPoint, enemyFarCanTraverse}
    try {
      map = surfaceMap = Array.from({length: MAP_H}, () => Array(MAP_W).fill('grass'))
      spawnPoint = {x: 2, y: 2}
      const beast = {x: 34, y: 70, level: 0, wander: 'far', abilities: []}
      const blocked = {x: 80, y: 70}
      occupied = new Set([keyXY(beast.x, beast.y), keyXY(blocked.x, blocked.y)])
      for (let y = 0; y < MAP_H; y++) map[y][180] = 'mountain'
      let visits = 0
      enemyFarCanTraverse = (...args) => { visits++; return saved.enemyFarCanTraverse(...args) }
      const before = rngState
      const direct = enemyBuildFarPath(beast, 155, 70)
      const directedVisits = visits
      visits = 0
      const breadthFirst = enemyBuildFarPath({...beast, wander: 'roam'}, 155, 70)
      check(direct?.length > 0 && direct.length === breadthFirst?.length && directedVisits < visits,
        'live far route is shortest and examines fewer tiles')
      check(direct.every((p, i) => {
        const from = direct[i - 1] || beast
        return Math.max(Math.abs(p.x - from.x), Math.abs(p.y - from.y)) === 1 && !occupied.has(keyXY(p.x, p.y))
      }), 'directed route respects live occupancy and tile steps')

      const search = enemyFarSearch()
      check(enemyBuildFarPath(beast, 190, 70, false, search) === null, 'blocked map partitions are unreachable')
      const beforeReuse = visits
      const reachable = enemyBuildFarPath(beast, 155, 70, false, search)
      check(reachable?.length === direct.length && beforeReuse === visits,
        'failed directed search supplies a shortest path to another reachable candidate')
      check(rngState === before, 'live far pathfinding consumes no RNG')
    } finally { ({map, surfaceMap, occupied, spawnPoint, enemyFarCanTraverse} = saved) }
  })()`)
  console.log('PASS live far shortest path, reduced search work, safe occupancy and exhausted search reuse')
  if(process.argv.includes('--worldgen')) {
    run(`CaveSilhouettes.prepare=async(seed)=>{CAVE_SILHOUETTES=[{id:CaveSilhouettes.idForSeed(seed),sourceIds:['mock-a','mock-b'],rows:Array.from({length:32},(_,y)=>Array.from({length:32},(_,x)=>((x-15)**2+(y-15)**2<212?'1':'0')).join(''))}];return CAVE_SILHOUETTES[0]};log=()=>{};renderInventory=()=>{};replayAnimationsDisabled=true;replayRecording=false;raceOpen=false`)
    for(const [seed,traits] of [[67893,[]],[12345,['things_below']]]) {
      run(`WORLD_SEED=${seed};rngState=WORLD_SEED;applyWorldTraits(${JSON.stringify(traits)}.map(name=>WORLD_TRAITS.find(t=>t.name===name)),'XS');player.inventory=[];player.curseDebuffs=[];player.poisonTurns=0;player.berryRegenTurns=0;enemies=[];groundItems=[];occupied=new Set()`)
      await run('generateNewWorld()')
      const summary = run(`(() => {
        const merchants = npcs.filter(n => n.traveller)
        const caveEntrances = caves.flatMap(c => c.entrances).filter(p => map[p.y][p.x] === 'caveentrance')
        return {
          count: merchants.length,
          valid: merchants.every(n => occupied.has(keyXY(n.x,n.y)) && n.travelPath.length > 0 &&
            n.travelPath.every(p => isWalkable(p.x,p.y) && !CAVE_TRANSITION_TILES.has(map[p.y][p.x]) &&
              !grasslandTrees.has(keyXY(p.x,p.y))) &&
            n.travelPath.at(-1).x === n.travelTarget.x && n.travelPath.at(-1).y === n.travelTarget.y),
          caveEntrancesPaired: caveEntrances.length > 0 &&
            caveEntrances.every(p => undergroundMap[p.y][p.x] === 'caveentrance'),
          fort: validateDwarvenRuinsStratum().ok
        }
      })()`)
      assert(summary.count >= 1 && summary.count <= 2 && summary.valid && summary.caveEntrancesPaired && summary.fort)
      console.log('PASS full world generation',seed,traits,summary)
    }
  }
})().catch(e=>{console.error(e);process.exitCode=1})
