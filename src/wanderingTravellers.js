/* Neutral surface travellers. Routes and identity are gameplay state; portraits are not. */
const WanderingTravellers = (() => {
  let debugWanderers = false
  let personalityGroups, homelands
  function configure(config, groups, lands) { debugWanderers = config.debugWanderers === true; personalityGroups=groups; homelands=lands }
  function identity(seed) {
    // Separate seeded stream: dialogue identity never changes gameplay RNG.
    let state=(seed ^ 0x9e3779b9) >>> 0
    const roll=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n)}
    const homelandId=homelands[roll(homelands.length)].id
    const count=3+roll(4), groups=personalityGroups.slice(), traits=[]
    while(groups.length && traits.length<count) {
      const group=groups.splice(roll(groups.length),1)[0], trait=group[roll(group.length)]
      if(trait && !traits.includes(trait) && !(trait==='idealistic' && traits.includes('pragmatic')) && !(trait==='pragmatic' && traits.includes('idealistic')) && !(trait==='idealistic' && traits.includes('cynical')) && !(trait==='cynical' && traits.includes('idealistic'))) traits.push(trait)
    }
    if(traits.length!==count) throw Error('Insufficient NPC personality traits')
    return {homelandId,traits}
  }
  // Private synchronous stream: stock uses ordinary item factories without
  // consuming world, combat, debug or replay RNG.
  function generateStock(seed, regional = false) {
    let state=(Math.imul(seed ^ 0x51ed270b,0x85ebca6b)) >>> 0
    const previous=travellerStockRandom
    travellerStockRandom=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
    try {
      const wealth=pickWeighted([
        {id:'poor',weight:regional ? 5 : 15,min:100,max:250}, {id:'modest',weight:regional ? 20 : 30,min:250,max:500},
        {id:'average',weight:35,min:500,max:900}, {id:'wealthy',weight:regional ? 30 : 15,min:900,max:1500},
        {id:'rich',weight:regional ? 10 : 5,min:1500,max:2500}
      ], w=>w.weight)
      const stockBudget=randInt(wealth.min,wealth.max), stock=[]
      const specialty=chance(.50) ? pick(['Scrolls','Potions','Equipment','Food','Utilities']) : null
      let remaining=stockBudget
      const tier=()=>pickWeighted([1,2,3,4,5], t=>[0,20,60,15,4,1][t])
      const add=(item, exempt=false)=>{
        if(!item)return false
        const unit=travellerStockCost(item)
        if(unit<=0)return false
        if(!exempt && unit>remaining)return false
        if(!exempt && item.count>1)item.count=Math.min(item.count,Math.floor(remaining/unit))
        remaining-=unit*(item.count??1);stock.push(item);return true
      }
      const carries = category => !specialty || specialty === category
      // Identification is an independent stock roll, reserved before other goods.
      const stocksIdentification=chance(specialty==='Scrolls' ? .90 : .70)
      if (stocksIdentification) add(createItem('idscroll'))
      if (carries('Equipment') && chance(.10))
        add(makeArtifactItem(3,0,!specialty && chance(.70)?{nonGearOnly:true}:{gearOnly:true}),true)
      const artifact=stock.find(it=>it.kind==='artifact')
      const bow=!(artifact?.rangedAtk) && chance(.10)
      const flint=chance(.10)
      const pickaxe=chance(.02)
      const scrolls=Object.keys(ITEM_DEFINITIONS).filter(k=>isScrollKind(k)&&k!=='wayfaringscroll'&&k!=='idscroll'&&itemDefinition(k).baseValue>0)
      const categories=[]
      const category=(weight,max,factory)=>{if(max>0)categories.push({weight,left:max,factory})}
      const supply=(weight,max,kinds)=>category(weight,max,()=>createItem(pick(kinds)))
      // Rare eligibility is rolled once, not once per refill attempt.
      if(carries('Equipment') && bow && remaining>0)add(makeBowItem(chance(.85)?'Short Bow':'Hunting Bow',0,0,true))
      if(carries('Utilities') && flint && remaining>0)add(createItem('flint'))
      if(carries('Utilities') && pickaxe && remaining>=800)add(createItem('pickaxe'))
      // A rare premium roll supplements the ordinary modifier distribution.
      const premium=item=>{
        if(chance(.05)) {
          const base=item.base
          item.tier=({weapon:WEAPONS,shield:SHIELDS,armor:ARMORS}[item.kind]).find(b=>b.name===base).tier
          delete item.mod;delete item.modAmt;delete item.xpBonus
          applyGearModifier(base,item,pick(MODIFIERS),0,3)
          if(['atk','def','spd','mf'].includes(item.mod))item.modAmt=Math.max(item.modAmt,randInt(2,5))
        }
        return item
      }
      if (carries('Equipment')) {
        category(65,2-stock.filter(it=>it.kind==='weapon'||it.artifactSlot==='weapon').length,()=>premium(makeWeaponItem(tier(),0,0,false,true)))
        category(35,2-Number(artifact?.artifactSlot==='shield'),()=>premium(makeShieldItem(tier(),0,0,true)))
        category(50,2-Number(artifact?.artifactSlot==='armor'),()=>premium(makeArmorItem(tier(),0,0,true)))
        category(40,1,()=>createItem('arrows',{count:randInt(1,2),bundleSize:MERCHANT_STOCK_CONFIG.arrows.bundleSize}))
      }
      if (carries('Scrolls')) supply(40,2-Number(stocksIdentification),scrolls)
      if (carries('Potions')) supply(40,3,['potion','speedpotion','stoneSkinPotion','berserkPotion'])
      if (carries('Food')) {
        supply(30,3,['mushroom','ediblemushroom'])
        supply(40,3,['meat','roastedMeat'])
        if (specialty) supply(20,2,['berries'])
      }
      if (carries('Utilities')) {
        supply(45,3,['herb']);supply(30,3,['brushwood']);supply(20,3,['seashell'])
        supply(15,2,['venomGland']);supply(15,2,['waspWax']);supply(15,1,['waterskin'])
        supply(20,2,[...(specialty ? [] : ['berries']),'shedSkin','ironPiece','chitin','blightedRoot','spiderSilk','rareTrophy','amber','quartz','amethyst','topaz','aquamarine','emerald','sapphire','ruby'])
      }
      // Keep drawing while there is budget and capacity. Bound unsuccessful
      // attempts per category so unaffordable random gear cannot loop forever.
      while(remaining>0 && categories.length){
        const c=pickWeighted(categories,c=>c.weight)
        if(add(c.factory())){c.left--;c.misses=0}else c.misses=(c.misses||0)+1
        if(!c.left||c.misses>=24)categories.splice(categories.indexOf(c),1)
      }
      if (!stock.length) {
        const fallback = {Scrolls:'homecomingscroll', Potions:'potion', Equipment:'arrows', Food:'berries'}
        add(createItem(fallback[specialty] || 'herb', specialty==='Equipment'
          ? {count:1,bundleSize:MERCHANT_STOCK_CONFIG.arrows.bundleSize} : {}))
      }
      return {wealth:wealth.id,stockBudget,stock,specialty}
    } finally {travellerStockRandom=previous}
  }
  function homeland(n) { return homelands.find(h=>h.id===n.homelandId) }

  const greeting = 'Safe travels, friend.'
  const portraits = new WeakMap()
  const distance = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
  const nearPlayer = p => distance(p,player) <= 50
  const excludedTerrain = new Set(['water', 'swamppool', 'lava', 'temple', 'village', 'belltower', 'ruinedchapel'])
  function walk(x,y, allowExcluded = false) {
    const tile = map[y]?.[x]
    // The Temple and village are not valid endpoints, but their floor still
    // connects the spawn tile to ordinary terrain when buildings surround it.
    if (allowExcluded && ['temple','village','belltower','ruinedchapel'].includes(tile)) return true
    return !!tile && !excludedTerrain.has(tile) && !CAVE_TRANSITION_TILES.has(tile) &&
      !isLakeIce(tile) && !towerContains(x, y) && !grasslandTrees.has(keyXY(x, y)) && isWalkable(x, y)
  }
  const forest = (x,y) => ['forest','taiga','ancientForest'].includes(map[y]?.[x])
  function surfaceThreats() {
    const hazards = []
    for (const e of enemies) {
      if (!e.alive || e.nightDormant || !isSurfaceEnemy(e)) continue
      const aggro = enemyAggroRange(e)
      if (aggro === 0) continue
      const radius = aggro + WORLD_GEN_CONFIG.environment.enemyAggroBonus + (e.alarmed ? 2 : 0) +
        (enemyCarrionInstinctActive(e) ? CARRION_CONFIG.aggroBonus : 0)
      hazards.push({x: e.x, y: e.y, r: Math.ceil(Math.max(1, radius))})
    }
    return hazards
  }
  function dangerMap(hazards) {
    const danger=new Uint8Array(MAP_W*MAP_H)
    for(const {x,y,r} of hazards) {
      for(let ny=Math.max(0,y-r);ny<=Math.min(MAP_H-1,y+r);ny++)
        for(let nx=Math.max(0,x-r);nx<=Math.min(MAP_W-1,x+r);nx++)danger[ny*MAP_W+nx]=1
    }
    return danger
  }
  function spawnExclusion(points) {
    const w=MAP_W+1,h=MAP_H+1, diff=new Int32Array(w*h), blocked=new Uint8Array(MAP_W*MAP_H)
    for(const p of points){
      const x0=Math.max(0,p.x-50),y0=Math.max(0,p.y-50),x1=Math.min(MAP_W,p.x+51),y1=Math.min(MAP_H,p.y+51)
      diff[y0*w+x0]++;diff[y0*w+x1]--;diff[y1*w+x0]--;diff[y1*w+x1]++
    }
    for(let y=0;y<MAP_H;y++)for(let x=0;x<MAP_W;x++){
      const k=y*w+x;diff[k]+=(x?diff[k-1]:0)+(y?diff[k-w]:0)-(x&&y?diff[k-w-1]:0)
      blocked[y*MAP_W+x]=diff[k]>0
    }
    return blocked
  }
  const exposure=(p,hazards)=>hazards.reduce((sum,e)=>sum+Math.max(0,e.r+1-distance(p,e)),0)
  const blockedByActor = (x, y, playerBuffer) => occupied.has(keyXY(x, y)) ||
    Math.max(Math.abs(x - player.x), Math.abs(y - player.y)) <= playerBuffer

  function search(start, {target = null, hazards = null, playerBuffer = null,
    preferOpenTerrain = !!target, allowExcluded = false} = {}) {
    const w = MAP_W, h = MAP_H
    const prev = new Int32Array(w * h), queue = new Int32Array(w * h)
    const costs = new Int32Array(w * h), danger = hazards?.length ? dangerMap(hazards) : null
    const stepCosts = new Uint8Array(w * h)
    const impassable = 255
    prev.fill(-1)
    costs.fill(2147483647)
    const heuristic = target ? (x, y) => Math.max(Math.abs(x - target.x), Math.abs(y - target.y)) : () => 0
    const first = start.y * w + start.x
    // A step costs at most five and changes the estimate by at most one.
    // Seven buckets cover every priority reachable from the current bucket.
    const buckets = Array.from({length: 7}, () => [])
    let end = 0, pending = 1, priority = heuristic(start.x, start.y)
    prev[first] = first
    costs[first] = 0
    buckets[priority % buckets.length].push(first)
    while (pending) {
      const bucket = buckets[priority % buckets.length]
      if (!bucket.length) {
        priority++
        continue
      }
      const p = bucket.pop()
      pending--
      const x = p % w, y = Math.floor(p / w)
      if (costs[p] + heuristic(x, y) !== priority) continue
      const currentCost = costs[p]
      queue[end++] = p
      if (target && x === target.x && y === target.y) break
      for (const [dx, dy] of DIRS8) {
        const nx = x + dx, ny = y + dy, k = ny * w + nx
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || danger?.[k] || currentCost + 1 >= costs[k]) continue
        let stepCost = stepCosts[k]
        if (!stepCost) {
          const passable = walk(nx, ny, allowExcluded) &&
            (playerBuffer === null || !blockedByActor(nx, ny, playerBuffer))
          stepCost = passable ? (preferOpenTerrain && forest(nx, ny) ? 5 : 1) : impassable
          stepCosts[k] = stepCost
        }
        const cost = currentCost + stepCost
        if (stepCost === impassable || cost >= costs[k]) continue
        costs[k] = cost
        prev[k] = p
        const nextPriority = cost + heuristic(nx, ny)
        buckets[nextPriority % buckets.length].push(k)
        pending++
      }
    }
    return {prev,queue,end,w,first}
  }
  function pathTo(s,k) {
    const path=[]
    if(s.prev[k]===-1)return null
    while(k!==s.first){path.push({x:k%s.w,y:Math.floor(k/s.w)});k=s.prev[k]}
    return path.reverse()
  }
  function route(start, target, hazards = null) {
    const s = search(start, {target, hazards})
    return pathTo(s, target.y * s.w + target.x)
  }
  function recoverRoute(n, hazards, atTurn, playerBuffer, allowNewDestination = true) {
    return withPathingStoves(() => {
      const target = n.travelTarget
      const result = search(n, {target, hazards, playerBuffer})
      const exact = pathTo(result, target.y * result.w + target.x)
      if (exact) return exact
      // The failed search already contains every safely reachable tile.
      const nearestEdge = side => edge(target, side) / (side < 2 ? MAP_W : MAP_H)
      const side = [0, 1, 2, 3].sort((a, b) => nearestEdge(a) - nearestEdge(b))[0]
      const band = Math.ceil((side < 2 ? MAP_W : MAP_H) * .15)
      const ground = allowNewDestination && atTurn % 32 === 0 ? surfaceGroundTiles() : null
      let best = -1, bestDistance = distance(n, target)
      let alternative = -1, alternativeDistance = Infinity
      // Start at index 1: an alternative must actually take the traveller somewhere.
      for (let i = 1; i < result.end; i++) {
        const tile = result.queue[i]
        const p = {x: tile % result.w, y: Math.floor(tile / result.w)}
        const d = distance(p, target)
        if (d < bestDistance) {
          best = tile
          bestDistance = d
        }
        if (ground && d < alternativeDistance && edge(p, side) < band && endpoint(p) &&
            !ground.has(keyXY(p.x, p.y))) {
          alternative = tile
          alternativeDistance = d
        }
      }
      if (alternative !== -1) {
        n.travelTarget = {x: alternative % result.w, y: Math.floor(alternative / result.w)}
        return pathTo(result, alternative)
      }
      return best === -1 ? [] : pathTo(result, best)
    })
  }
  function endpoint(p) {
    return ["grass","sand","hill","snow","forest","taiga","ancientForest"].includes(map[p.y]?.[p.x]) &&
      !surfaceTreeCoverAt(p.x,p.y,map)
  }
  function surfaceGroundTiles() {
    return new Set(groundItems.filter(g => onCurrentLevel(g)).map(g => keyXY(g.x, g.y)))
  }
  function edge(p,side) {
    return [p.x,MAP_W-1-p.x,p.y,MAP_H-1-p.y][side]
  }
  let regions = [], population = new Map(), pendingEscortReplacements = []
  const regionOf = p => Math.floor(p.y*3/MAP_H)*3+Math.floor(p.x*3/MAP_W)
  const maxTravellers = 5
  const travellerCount = () => npcs.filter(n => n.traveller).length + pendingEscortReplacements.length
  function initializeRegions() {
    regions=Array.from({length:9},()=>({total:0,killed:0,unlocked:false}))
    population=new Map()
    pendingEscortReplacements = []
    hunterEnsureIds()
    for(const e of enemies) {
      if(!e.alive || (e.level??0)!==0 || (e.levelKind && e.levelKind!=='surface') || enemyWanderMode(e)==='far')continue
      const region=regionOf(e)
      if(region<0||region>=9)continue
      regions[region].total++;population.set(e.id,region)
    }
  }
  const regionCleared = r => r?.total > 0 && r.killed * 10 >= r.total * 7
  const centralRegionCleared = () => regionCleared(regions[4])

  function recordDeath(e,playerCredit) {
    const region=population.get(e.id)
    if(region===undefined)return
    population.delete(e.id)
    if (!playerCredit) return
    const r = regions[region]
    const wasCleared = regionCleared(r)
    r.killed++
    if (!wasCleared && regionCleared(r)) {
      log('Thanks to you, the roads of this land are safer. Traveling merchants may return, and the realm may yet prosper.', 'region-cleared')
      gainReputation(1)
    }
  }
  function serializeRegions() {
    const state = {regions: regions.map(r => ({...r})), population: [...population]}
    if (pendingEscortReplacements.length)
      state.pendingEscortReplacements = pendingEscortReplacements.map(request => ({...request}))
    return state
  }
  function restoreRegions(state) {
    regions = state.regions.map(r => ({...r}))
    population = new Map(state.population)
    pendingEscortReplacements = (state.pendingEscortReplacements ?? []).map(request => ({...request}))
  }
  function regionalSpawn() {
    if(currentZ!==0 || map!==surfaceMap || turnCount%32!==0 || travellerCount()>=maxTravellers)return
    for(let i=0;i<regions.length;i++) {
      const r=regions[i]
      if(r.unlocked || !regionCleared(r))continue
      const n=make({region: i})
      if(!n)continue
      npcs.push(n);occupied.add(keyXY(n.x,n.y));r.unlocked=true
      break
    }
  }
  function make({excludeName, excludeSeed, randomPick = pick, randomInt = randInt,
    region = null, initial = false, debug = false, hazards = null, departed = null}) {
    const reserved=new Set([player.name,excludeName,...villageHuts.map(h=>h.name),...npcs.map(n=>n.name),
      ...pendingEscortReplacements.map(n=>n.name),...NPC_TEMPLATES.map(n=>n.name),'Ancient Lich'].filter(Boolean).map(n=>n.toLowerCase()))
    const names=[...new Set(HUMAN_NAMES)].filter(n=>!reserved.has(n.toLowerCase()))
    if(!names.length)return null
    return withPathingStoves(()=>{
      hazards ??= surfaceThreats()
      const danger = dangerMap(hazards)
      // Runtime arrivals require an empty 50-tile neighbourhood, including passive creatures.
      const spawnDanger=initial||debug?null:spawnExclusion([
        ...enemies.filter(e=>e.alive&&!e.nightDormant&&isSurfaceEnemy(e)),
        ...npcs.filter(n=>n.traveller),player,...(departed ? [departed] : [])
      ])
      const ground=surfaceGroundTiles()
      const available=p=>endpoint(p)&&!occupied.has(keyXY(p.x,p.y))&&!ground.has(keyXY(p.x,p.y))
      const bandX = Math.ceil(MAP_W * .15), bandY = Math.ceil(MAP_H * .15)
      if (spawnDanger) {
        // All runtime spawns can fail on a populated map. Reject impossible
        // starts before searching the Temple's connected terrain.
        const hasStart = spawnDanger.some((blocked, k) => {
          if (blocked || danger[k]) return false
          const x = k % MAP_W, y = Math.floor(k / MAP_W)
          const point = {x, y}
          const inStartArea = region === null
            ? x < bandX || x >= MAP_W - bandX || y < bandY || y >= MAP_H - bandY
            : regionOf(point) === region
          return inStartArea && available(point)
        })
        if (!hasStart) return null
      }
      const initialTravellers = initial ? npcs.filter(n => n.traveller) : []
      // Classify each reachable tile once and retain the search order within
      // each band so random selection uses the same candidate ordering.
      const classify = connected => {
        const startsBySide = Array.from({length: 4}, () => [])
        const endsBySide = Array.from({length: 4}, () => [])
        const regionalStarts = []
        for (let i = 1; i < connected.end; i++) {
          const k = connected.queue[i]
          if (danger[k]) continue
          const point = {x: k % MAP_W, y: Math.floor(k / MAP_W)}
          if (!available(point)) continue
          const mayStart = debug || (initial
            ? !nearPlayer(point) && initialTravellers.every(n => distance(n, point) >= 30)
            : !spawnDanger[k])
          const inRegion = region !== null && regionOf(point) === region
          if (inRegion) {
            if (mayStart) regionalStarts.push(point)
            continue
          }
          const bands = (point.x < bandX ? 1 : 0) | (point.x >= MAP_W - bandX ? 2 : 0) |
            (point.y < bandY ? 4 : 0) | (point.y >= MAP_H - bandY ? 8 : 0)
          for (let side = 0; side < 4; side++) {
            if (!(bands & (1 << side))) continue
            endsBySide[side].push(point)
            if (region === null && mayStart) startsBySide[side].push(point)
          }
        }
        const found = []
        for (let side = 0; side < 4; side++) {
          const starts = region === null ? startsBySide[side] : regionalStarts
          const ends = endsBySide[side ^ 1]
          if (starts.length && ends.length) found.push({starts, ends})
        }
        return found
      }
      let connected = search(spawnPoint)
      let pairs = classify(connected)
      if (!pairs.length) {
        // When buildings enclose the Temple, the strict walk cannot leave its
        // tile. Retry connectivity through building floors; endpoints remain
        // restricted to ordinary terrain.
        connected = search(spawnPoint, {allowExcluded: true})
        pairs = classify(connected)
      }
      if(!pairs.length)return null
      const pair=randomPick(pairs), start=randomPick(pair.starts), target=randomPick(pair.ends)
      const path=route(start,target,hazards)||route(start,target)
      if(!path?.length)return null
      let portraitSeed=randomInt(0,2147483647)
      while(portraitSeed===excludeSeed||npcs.some(n=>n.traveller&&n.portraitSeed===portraitSeed)||
          pendingEscortReplacements.some(n=>n.portraitSeed===portraitSeed))portraitSeed=(portraitSeed+1)%2147483648
      const goods=generateStock(portraitSeed, region !== null)
      for(const item of goods.stock)if(item.abilityId==='soul_vessel')ArtifactSpirits.initVessel(item)
      return {traveller:true,name:randomPick(names),portraitSeed,...identity(portraitSeed),...goods,lines:[greeting],free:true,static:false,x:start.x,y:start.y,homeX:start.x,homeY:start.y,travelTarget:target,travelArrived:false,travelPath:path,talkFreezeTurns:0}
    })
  }
  function spawn() {
    resetDebugCycle()
    initializeRegions()
    const count=randInt(1,2)
    for(let i=0;i<count;i++) {
      const n=make({initial: true});if(!n)return false
      npcs.push(n);occupied.add(keyXY(n.x,n.y))
    }
    return true
  }
  function spawnGodTraveller() {
    if (!player.godMode || currentZ !== 0 || map !== surfaceMap) return false
    const count = travellerCount()
    if(count>=maxTravellers)return false
    // Debug generation has a deterministic private stream, including during replay.
    let state=(WORLD_SEED ^ Math.imul(turnCount+1,0x9e3779b9) ^ Math.imul(count+1,0x85ebca6b))>>>0
    const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
    const n = make({
      debug: true,
      randomPick: items => items[Math.floor(random() * items.length)],
      randomInt: (a, b) => a + Math.floor(random() * (b - a + 1))
    })
    if(!n)return false
    npcs.push(n);occupied.add(keyXY(n.x,n.y))
    return true
  }

  function retireEscortedTraveller(n) {
    occupied.delete(keyXY(n.x, n.y))
    npcs.splice(npcs.indexOf(n), 1)
    if (travellerCount() < maxTravellers)
      pendingEscortReplacements.push({name: n.name, portraitSeed: n.portraitSeed,
        x: n.x, y: n.y, nextAttempt: turnCount})
  }

  function replaceEscortedTraveller() {
    if (!pendingEscortReplacements.length || !ENEMY_WANDER_ENABLED || !escortOnSurface() ||
        player.hp <= 0 || deathTransition) return
    const index = pendingEscortReplacements.findIndex(request => turnCount >= request.nextAttempt)
    if (index === -1) return
    if (travellerCount() > maxTravellers) {
      pendingEscortReplacements.splice(index, 1)
      return
    }
    const request = pendingEscortReplacements[index]
    request.nextAttempt = turnCount + 8
    const replacement = make({departed: request})
    if (!replacement) return
    npcs.push(replacement)
    occupied.add(keyXY(replacement.x, replacement.y))
    pendingEscortReplacements.splice(index, 1)
  }

  const escortRange = 4
  const escortWaitTurns = 30
  const escortGold = {average: 100, wealthy: 150, rich: 200}
  let escort = null, escortAbsence = null, escortThanks = null, reputation = 0, merchantSpend = 0
  let lastEscortTurn = null

  function moveTraveller(n, next, animate = true) {
    const fromX = n.x, fromY = n.y
    occupied.delete(keyXY(fromX, fromY))
    n.x = next.x
    n.y = next.y
    occupied.add(keyXY(n.x, n.y))
    if (animate) beginEnemyMoveAnim(n, fromX, fromY)
  }

  function markArrival(n) {
    if (n.travelArrived || distance(n, n.travelTarget) !== 0) return
    n.travelArrived = true
    n.travelPath = []
  }

  const escorted = n => !!(escort && n.traveller && n.portraitSeed === escort.seed)
  const escortMerchant = () => npcs.find(escorted)
  const escortOnSurface = () => currentZ === 0 && map === surfaceMap

  function escortOffer(n) {
    if (escort || !ENEMY_WANDER_ENABLED || !escortOnSurface() || !n?.traveller ||
        n.travelArrived || distance(n, player) > 1 || !npcs.includes(n)) return null
    const region = regions[regionOf(n)]
    if (!region?.total || regionCleared(region)) return null
    const target = n.travelTarget
    const path = withPathingStoves(() => {
      const result = search(n, {target, preferOpenTerrain: false})
      return pathTo(result, target.y * result.w + target.x)
    })
    if (!path || path.length < 70) return null
    return TRACK_DIRECTIONS[trackDirection(target.x - n.x, target.y - n.y)]
  }

  function acceptEscort(n, record = true) {
    const direction = escortOffer(n)
    if (!direction) return false
    const scope = record ? recordReplayAction({type: 'acceptEscort', seed: n.portraitSeed}) : null
    escort = {seed: n.portraitSeed, status: 'walking', separatedAt: null, attacked: false, nextRetry: turnCount}
    n.travelPath = []
    n.talkFreezeTurns = 0
    log(`You agree to escort ${n.name} ${direction}.`, 'info')
    if (scope) finishRecordedReplayAction(scope)
    return true
  }

  function changeEscortStatus(status, n) {
    if (escort.status === status) return
    escort.status = status
    const separation = currentZ !== 0 ? 'You leave the surface' : 'You move too far away'
    const line = {
      walking: `${n.name} resumes the escort.`,
      separated: `${separation}. ${n.name} waits for you for up to ${escortWaitTurns} turns.`,
      combat: `${n.name} stops while you are under attack.`,
      blocked: `${n.name} waits for a safe way forward.`,
      waiting: `${n.name} waits for you to come closer.`
    }
    log(line[status], 'info')
    updateEscortHud()
  }

  function endEscort(reason) {
    if (!escort) return false
    const name = escortMerchant()?.name || 'the traveller'
    if (escortAbsence?.seed === escort.seed && escortAbsence.endedAt === null)
      escortAbsence.endedAt = turnCount
    escort = null
    const line = {
      abandoned: `You abandon the escort for ${name}.`,
      death: `Your death ends the escort for ${name}.`,
      expired: `The escort for ${name} expires while the traveller waits for you.`,
      missing: `The escort for ${name} has ended.`
    }
    log(line[reason], 'info')
    updateEscortHud()
    return true
  }

  function abandonEscort(record = true) {
    if (!escort) return false
    const scope = record ? recordReplayAction({type: 'abandonEscort', seed: escort.seed}) : null
    endEscort('abandoned')
    if (scope) finishRecordedReplayAction(scope)
    return true
  }

  function updateEscortProximity(n) {
    if (!escort) return
    n ??= escortMerchant()
    if (!n) return
    if (currentZ !== 0 || distance(n, player) > escortRange) {
      escort.separatedAt ??= turnCount
      changeEscortStatus('separated', n)
    } else {
      escort.separatedAt = null
      if (escort.status === 'separated' && escortOnSurface())
        changeEscortStatus(escort.attacked ? 'combat' : 'walking', n)
    }
  }

  function escortDeparted() {
    if (!escort) return
    escortAbsence = {seed: escort.seed, endedAt: null}
    updateEscortProximity()
  }

  function skipEscortCatchup(n, atTurn) {
    return escorted(n) || escortThanks?.portraitSeed === n.portraitSeed || (escortAbsence !== null && escortAbsence.seed === n.portraitSeed &&
      (escortAbsence.endedAt === null || atTurn <= escortAbsence.endedAt))
  }

  function finishEscortCatchup() {
    escortAbsence = null
    updateEscortProximity()
  }

  function escortPlayerAttacked() {
    if (!escort || !escortOnSurface()) return
    escort.attacked = true
    const n = escortMerchant()
    if (n && escort.separatedAt === null) changeEscortStatus('combat', n)
  }

  function finishEscort(n) {
    // A private, domain-separated draw keeps a merchant's reward fixed without
    // using the action RNG or coupling the result to the merchant's stock rolls.
    const roll = Math.imul(n.portraitSeed ^ 0x156c7e91, 0x9e3779b1) >>> 0
    const givesGold = n.wealth === 'wealthy' || n.wealth === 'rich' ||
      (n.wealth === 'average' && roll < 0x80000000)
    const gold = givesGold ? Math.round(escortGold[n.wealth] * travellerPriceFactor(n, false)) : 0
    if (givesGold) player.gold += gold
    else reputation++
    escort = null
    const reward = givesGold ? `${gold} gold` : '1 reputation'
    const speech = givesGold ? 'Thank you for seeing me safely through. Here, for your trouble.' :
      'Thank you for seeing me safely through. I will tell the other travellers what you did for me.'
    log(`You complete the escort for ${n.name}.`, 'good')
    log(`${n.name} says: ${speech}`, 'info')
    log(`You received ${reward}.`, 'good')
    escortThanks = {name: n.name, portraitSeed: n.portraitSeed, x: n.x, y: n.y, speech}
    clearAutoPath()
    pendingMove = null
    updateEscortHud()
  }

  function advanceEscort() {
    if (!escort || player.hp <= 0 || deathTransition || lastEscortTurn?.turn === turnCount) return
    const n = escortMerchant()
    if (!n) { endEscort('missing'); return }
    lastEscortTurn = {seed: n.portraitSeed, turn: turnCount}
    updateEscortProximity(n)
    const attacked = escort.attacked
    escort.attacked = false
    if (escort.separatedAt !== null) {
      if (turnCount - escort.separatedAt >= escortWaitTurns) endEscort('expired')
      return
    }
    if (!escortOnSurface()) return
    if (attacked) { changeEscortStatus('combat', n); return }
    if (distance(n, n.travelTarget) === 0) {
      markArrival(n)
      finishEscort(n)
      return
    }
    const hazards = surfaceThreats()
    const localHazards = hazards.filter(hazard => distance(n, hazard) <= hazard.r + 1)
    const safeStep = p => p && distance(n, p) === 1 && walk(p.x, p.y) &&
      !blockedByActor(p.x, p.y, 0) && exposure(p, localHazards) === 0
    if (!safeStep(n.travelPath[0]) && turnCount >= escort.nextRetry) {
      escort.nextRetry = turnCount + 8
      // Route recovery may find a reachable intermediate waypoint. The
      // destination itself stays fixed for the duration of the escort.
      n.travelPath = recoverRoute(n, hazards, turnCount, 0, false)
    }
    const next = n.travelPath[0]
    if (!safeStep(next)) { changeEscortStatus('blocked', n); return }
    if (distance(next, player) > escortRange) { changeEscortStatus('waiting', n); return }
    changeEscortStatus('walking', n)
    if (!chance(0.8)) return
    n.travelPath.shift()
    moveTraveller(n, next)
    markArrival(n)
    if (n.travelArrived) finishEscort(n)
  }

  const skipOrdinaryTurn = n => escorted(n) || escortThanks?.portraitSeed === n.portraitSeed ||
    (lastEscortTurn?.turn === turnCount && lastEscortTurn.seed === n.portraitSeed)
  const escortSeed = () => escort?.seed
  const reputationPoints = () => reputation
  const reputationDiscount = () => Math.min(reputation, 10) * 0.02
  const hasEscortThanks = () => escortThanks !== null
  const takeEscortThanks = () => escortThanks
  function finishEscortGoodbye(record = true) {
    if (!escortThanks) return false
    const n = npcs.find(n => n.traveller && n.portraitSeed === escortThanks.portraitSeed)
    if (!n) return false
    const scope = record ? recordReplayAction({type: 'escortGoodbye', seed: n.portraitSeed}) : null
    escortThanks = null
    retireEscortedTraveller(n)
    replaceEscortedTraveller()
    if (scope) finishRecordedReplayAction(scope)
    return true
  }
  function gainReputation(points = 1) {
    reputation += points
    log(`You received ${points} reputation.`, 'good')
  }
  function recordMerchantSpend(gold) {
    merchantSpend += gold
    const points = Math.floor(merchantSpend / 2000)
    merchantSpend %= 2000
    if (points) gainReputation(points)
  }
  function escortHud() {
    if (!escort) return null
    const name = escortMerchant()?.name || 'Traveller'
    if (escort.status === 'separated') {
      const remaining = Math.max(0, escortWaitTurns - (turnCount - escort.separatedAt))
      return `Escort ${name} · Return within ${remaining} ${remaining === 1 ? 'turn' : 'turns'}`
    }
    const status = {
      walking: 'Travelling', combat: 'Waiting for combat to end',
      blocked: 'Waiting for a safe route', waiting: 'Waiting for you nearby'
    }
    return `Escort ${name} · ${status[escort.status]}`
  }

  function serializeEscort() {
    if (!escort && !escortAbsence && !escortThanks && !reputation && !merchantSpend) return undefined
    return structuredClone({escort, escortAbsence, escortThanks, reputation, merchantSpend})
  }

  function restoreEscort(state = {}, present = true) {
    escort = state.escort ? {...state.escort} : null
    escortAbsence = state.escortAbsence ? {...state.escortAbsence} : null
    escortThanks = state.escortThanks ? {...state.escortThanks} : null
    reputation = state.reputation ?? 0
    merchantSpend = state.merchantSpend ?? 0
    lastEscortTurn = null
  }

  function turn(n, index, atTurn = turnCount, {catchingUp = false, hazards = null} = {}) {
    if (!ENEMY_WANDER_ENABLED || currentZ !== 0 || map !== surfaceMap) return
    hazards ??= surfaceThreats()
    const playerBuffer = catchingUp ? 1 : 0
    const localHazards = hazards.filter(hazard => distance(n, hazard) <= hazard.r + 1)
    const open = p => p && distance(n, p) === 1 && walk(p.x, p.y) && !blockedByActor(p.x, p.y, playerBuffer)
    const adjacent=()=>DIRS8.map(([dx,dy])=>({x:n.x+dx,y:n.y+dy})).filter(open)
    const risky = p => p && exposure(p, localHazards) > 0
    const move = next => moveTraveller(n, next, !catchingUp)
    markArrival(n)
    // Escape takes priority over idle cadence and arrival/respawn.
    const currentExposure=exposure(n,localHazards)
    if(currentExposure>0) {
      const escape=adjacent().map(p=>({p,score:exposure(p,localHazards)})).filter(v=>v.score<currentExposure)
      escape.sort((a,b)=>a.score-b.score||Number(forest(a.p.x,a.p.y))-Number(forest(b.p.x,b.p.y))||distance(a.p,n.travelTarget)-distance(b.p,n.travelTarget))
      if(escape.length){move(escape[0].p);n.travelPath=[];markArrival(n)}
      return
    }
    // Spread independent route and replacement searches across world turns.
    const retryPhase = atTurn + (n.portraitSeed & 7)
    if(n.travelArrived) {
      if(!catchingUp&&!nearPlayer(n)&&retryPhase%8===0) {
        if (travellerCount() > maxTravellers) {
          occupied.delete(keyXY(n.x, n.y))
          npcs.splice(index, 1)
          return true
        }
        const replacement = make({excludeName: n.name, excludeSeed: n.portraitSeed, hazards})
        if(replacement){occupied.delete(keyXY(n.x,n.y));npcs[index]=replacement;occupied.add(keyXY(replacement.x,replacement.y));return}
      }
      if(enemyFarWanderAction()==='idle')return
      const radius=Math.max(8,distance(n,n.travelTarget))
      const safe=adjacent().filter(p=>!risky(p)&&distance(p,n.travelTarget)<=radius)
      const away=safe.filter(p=>distance(p,n.travelTarget)>0)
      const candidates=away.length?away:safe
      const clear=candidates.filter(p=>!forest(p.x,p.y))
      if(candidates.length)move(pick(clear.length?clear:candidates))
      return
    }
    const action=enemyFarWanderAction()
    if(action==='idle')return
    if(!open(n.travelPath[0])||risky(n.travelPath[0])) {
      if(retryPhase%8!==0)return
      n.travelPath=recoverRoute(n,hazards,retryPhase,playerBuffer)
    }
    let next=n.travelPath[0]
    const following = n.travelPath[1]
    if (action === 'roam' && following) {
      // Rejoin the route after the sidestep so repeated roaming rolls still advance it.
      const detours = adjacent().filter(p => distance(p, next) > 0 && distance(p, following) === 1 &&
        !forest(p.x, p.y) && !risky(p))
      if (detours.length) next = pick(detours)
    }
    if(!open(next)||risky(next))return
    n.travelPath.shift();move(next);markArrival(n)
  }
  function debugTurn() {
    if (!debugWanderers || currentZ !== 0 || map !== surfaceMap || replayPlaying || replaySimulationMode || turnCount % 20 !== 0) return
    const directions = ['north','north-east','east','south-east','south','south-west','west','north-west']
    const entries = npcs.filter(n=>n.traveller).map(n=>{
      const dx=n.x-player.x, dy=n.y-player.y
      const direction=dx||dy ? directions[(Math.round(Math.atan2(dx,-dy)/(Math.PI/4))+8)%8] : 'same coordinates'
      return `${n.name}: ${direction}, ${distance(n,player)} tiles (${n.x}, ${n.y})`
    })
    log(`[WANDERERS] ${entries.join('; ') || 'No travellers'}`, 'wanderers-debug')
  }
  let nextDebugIndex = 0
  function resetDebugCycle() { nextDebugIndex = 0 }
  function debugTeleport(seed = null) {
    if (!player.godMode || currentZ !== 0 || map !== surfaceMap || player.hp <= 0 || deathTransition) return false
    const travellers = npcs.filter(n=>n.traveller)
    for (let i=0;i<travellers.length;i++) {
      const index=(nextDebugIndex+i)%travellers.length
      const n=seed===null ? travellers[index] : travellers.find(t=>t.portraitSeed===seed)
      if (!n) return false
      const destination=DIRS8.map(([dx,dy])=>({x:n.x+dx,y:n.y+dy})).find(p=>
        walk(p.x,p.y)&&endpoint(p)&&!occupied.has(keyXY(p.x,p.y))&& !ArtifactCraftwork.weaponAt(p.x,p.y))
      if (!destination) { if(seed!==null)return false; continue }
      const scope=recordReplayAction({type:'godWandererTravel',seed:n.portraitSeed})
      try {
        clearAutoPath();pendingMove=null;stopCameraAnimation()
        player.x=destination.x;player.y=destination.y
        player.miningArmedTarget=null
        markPlayerPositionChanged(false,true);resetSwimming()
        snapCameraToPlayer();invalidateUndergroundFov();minimapDirty=true
        discoverPlayerSight();render();updateHud();updateTooltip()
        nextDebugIndex=(travellers.indexOf(n)+1)%travellers.length
        if (!replayPlaying && !replaySimulationMode) log(`[WANDERERS] ${n.name}: ${n.traits.join(', ')}`, 'wanderers-debug')
        return true
      } finally { finishRecordedReplayAction(scope) }
    }
    return false
  }
  function portrait(n) {
    if(!portraits.has(n)){const c=document.createElement('canvas');NpcPortrait.render(c,n.portraitSeed);portraits.set(n,c.toDataURL())}
    return portraits.get(n)
  }
  function restore(n) {return {...n,stock:structuredClone(n.stock),traits:[...n.traits],travelTarget:{...n.travelTarget},travelPath:n.travelPath.map(p=>({...p})),lines:[greeting],free:true,static:false}}
  function renameConflicts() {
    for(const n of npcs.filter(n=>n.traveller&&n.name.toLowerCase()===player.name.toLowerCase())) {
      const reserved=new Set([player.name,...villageHuts.map(h=>h.name),...npcs.map(n=>n.name),...NPC_TEMPLATES.map(n=>n.name),'Ancient Lich'].filter(Boolean).map(n=>n.toLowerCase()))
      const names=HUMAN_NAMES.filter(name=>!reserved.has(name.toLowerCase()))
      if(!names.length)throw Error('No unique traveller name')
      n.name=pick(names)
    }
  }
  return {initializeRegions,recordDeath,serializeRegions,restoreRegions,regionalSpawn,centralRegionCleared,configure,identity,
    generateStock,homeland,spawn,spawnGodTraveller,turn,surfaceThreats,portrait,restore,renameConflicts,
    nearPlayer,debugTurn,debugTeleport,resetDebugCycle,escorted,escortOffer,acceptEscort,endEscort,
    abandonEscort,updateEscortProximity,escortDeparted,skipEscortCatchup,finishEscortCatchup,
    escortPlayerAttacked,advanceEscort,skipOrdinaryTurn,escortSeed,reputationPoints,reputationDiscount,hasEscortThanks,
    takeEscortThanks,finishEscortGoodbye,gainReputation,recordMerchantSpend,escortHud,serializeEscort,restoreEscort,replaceEscortedTraveller}
})()
