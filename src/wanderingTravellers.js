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
  function generateStock(seed) {
    let state=(Math.imul(seed ^ 0x51ed270b,0x85ebca6b)) >>> 0
    const previous=travellerStockRandom
    travellerStockRandom=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
    try {
      const wealth=pickWeighted([
        {id:'poor',weight:15,min:100,max:250}, {id:'modest',weight:30,min:250,max:500},
        {id:'average',weight:35,min:500,max:900}, {id:'wealthy',weight:15,min:900,max:1500},
        {id:'rich',weight:5,min:1500,max:2500}
      ], w=>w.weight)
      const stockBudget=randInt(wealth.min,wealth.max), stock=[]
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
      if(chance(.10))add(makeArtifactItem(3,0,chance(.70)?{nonGearOnly:true}:{gearOnly:true}),true)
      const artifact=stock[0]
      const bow=!(artifact?.rangedAtk) && chance(.10)
      const flint=chance(.10)
      const pickaxe=chance(.02)
      const scrolls=Object.keys(ITEM_DEFINITIONS).filter(k=>isScrollKind(k)&&k!=='wayfaringscroll'&&itemDefinition(k).baseValue>0)
      const categories=[]
      const category=(weight,max,factory)=>{if(max>0)categories.push({weight,left:max,factory})}
      const supply=(weight,max,kinds)=>category(weight,max,()=>createItem(pick(kinds)))
      // Rare eligibility is rolled once, not once per refill attempt.
      if(bow && remaining>0)add(makeBowItem(chance(.85)?'Short Bow':'Hunting Bow',0,0,true))
      if(flint && remaining>0)add(createItem('flint'))
      if(pickaxe && remaining>=800)add(createItem('pickaxe'))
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
      category(65,2-stock.filter(it=>it.kind==='weapon'||it.artifactSlot==='weapon').length,()=>premium(makeWeaponItem(tier(),0,0,false,true)))
      category(35,2-Number(artifact?.artifactSlot==='shield'),()=>premium(makeShieldItem(tier(),0,0,true)))
      category(50,2-Number(artifact?.artifactSlot==='armor'),()=>premium(makeArmorItem(tier(),0,0,true)))
      category(40,1,()=>createItem('arrows',{count:randInt(1,2),bundleSize:MERCHANT_STOCK_CONFIG.arrows.bundleSize}))
      supply(40,2,scrolls)
      supply(40,3,['potion','speedpotion','stoneSkinPotion','berserkPotion'])
      supply(45,3,['herb']);supply(30,3,['mushroom','ediblemushroom'])
      supply(40,3,['meat','roastedMeat']);supply(30,3,['brushwood']);supply(20,3,['seashell'])
      supply(15,2,['venomGland']);supply(15,2,['waspWax']);supply(15,1,['waterskin'])
      supply(20,2,['berries','shedSkin','ironPiece','chitin','blightedRoot','spiderSilk','rareTrophy','amber','quartz','amethyst','topaz','aquamarine','emerald','sapphire','ruby'])
      // Keep drawing while there is budget and capacity. Bound unsuccessful
      // attempts per category so unaffordable random gear cannot loop forever.
      while(remaining>0 && categories.length){
        const c=pickWeighted(categories,c=>c.weight)
        if(add(c.factory())){c.left--;c.misses=0}else c.misses=(c.misses||0)+1
        if(!c.left||c.misses>=24)categories.splice(categories.indexOf(c),1)
      }
      if(!stock.length)add(createItem('herb'))
      return {wealth:wealth.id,stockBudget,stock}
    } finally {travellerStockRandom=previous}
  }
  function homeland(n) { return homelands.find(h=>h.id===n.homelandId) }

  const greeting = 'Safe travels, friend.'
  const portraits = new WeakMap()
  const distance = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
  const nearPlayer = p => distance(p,player) <= 50
  function walk(x,y) {
    const t=map[y]?.[x]
    return !!t && isWalkable(x,y) && !['water','lava','temple','village','belltower'].includes(t) && !isLakeIce(t) && !deepSwimmingWater(x,y) && !towerContains(x,y)
  }
  const forest = (x,y) => ['forest','taiga','ancientForest'].includes(map[y]?.[x])
  function threats() {
    return enemies.filter(e=>e.alive && (e.level??0)===0 && (!e.levelKind||e.levelKind==='surface') && !enemyIsPassive(e)).map(e=>({x:e.x,y:e.y,r:Math.ceil(Math.max(1,enemyAggroRange(e)+WORLD_GEN_CONFIG.environment.enemyAggroBonus+(e.alarmed?2:0)+(enemyCarrionInstinctActive(e)?CARRION_CONFIG.aggroBonus:0)))}))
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
  function search(start, blocked=false, target=null, hazards=null) {
    const w=MAP_W, h=MAP_H, prev=new Int32Array(w*h), queue=new Int32Array(w*h)
    const costs=new Int32Array(w*h), danger=hazards?dangerMap(hazards):null
    prev.fill(-1);costs.fill(2147483647)
    const first=start.y*w+start.x, buckets=Array.from({length:14},()=>[])
    prev[first]=first;costs[first]=0;buckets[0].push(first)
    let end=0,pending=1,score=0
    while(pending) {
      const bucket=buckets[score%14]
      if(!bucket.length){score++;continue}
      const p=bucket.pop();pending--
      if(costs[p]!==score)continue
      queue[end++]=p
      const x=p%w,y=Math.floor(p/w)
      if(target&&x===target.x&&y===target.y)break
      for(const [dx,dy] of DIRS8) {
        const nx=x+dx,ny=y+dy,k=ny*w+nx
        if(nx<0||ny<0||nx>=w||ny>=h||!walk(nx,ny))continue
        if(blocked&&(occupied.has(keyXY(nx,ny))||(nx===player.x&&ny===player.y)))continue
        if(danger?.[k])continue
        const cost=score+1+(target&&forest(nx,ny)?4:0)
        if(cost>=costs[k])continue
        costs[k]=cost;prev[k]=p;buckets[cost%14].push(k);pending++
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
  function route(start,target,blocked=false,hazards=null) {
    return withPathingStoves(()=>{
      const s=search(start,blocked,target,hazards)
      return pathTo(s,target.y*s.w+target.x)
    })
  }
  function recoverRoute(n,hazards,atTurn) {
    return withPathingStoves(()=>{
      const target=n.travelTarget, s=search(n,true,target,hazards)
      const exact=pathTo(s,target.y*s.w+target.x)
      if(exact)return exact
      // The failed search already contains every safely reachable tile.
      const side=[0,1,2,3].sort((a,b)=>edge(target,a)/(a<2?MAP_W:MAP_H)-edge(target,b)/(b<2?MAP_W:MAP_H))[0]
      const band=Math.ceil((side<2?MAP_W:MAP_H)*.15)
      let best=-1, bestDistance=distance(n,target), alternative=-1, alternativeDistance=Infinity
      for(let i=0;i<s.end;i++) {
        const k=s.queue[i],p={x:k%s.w,y:Math.floor(k/s.w)},d=distance(p,target)
        if(d<bestDistance){best=k;bestDistance=d}
        if(endpoint(p)&&edge(p,side)<band&&d<alternativeDistance){alternative=k;alternativeDistance=d}
      }
      if(atTurn%32===0&&alternative!==-1) {
        n.travelTarget={x:alternative%s.w,y:Math.floor(alternative/s.w)}
        return pathTo(s,alternative)
      }
      return best===-1?[]:pathTo(s,best)
    })
  }
  function endpoint(p) {
    return ["grass","sand","hill","snow","forest","taiga","ancientForest"].includes(map[p.y]?.[p.x])
  }
  function edge(p,side) {
    return [p.x,MAP_W-1-p.x,p.y,MAP_H-1-p.y][side]
  }
  let regions = [], population = new Map()
  const regionOf = p => Math.floor(p.y*3/MAP_H)*3+Math.floor(p.x*3/MAP_W)
  function initializeRegions() {
    regions=Array.from({length:9},()=>({total:0,killed:0,unlocked:false}))
    population=new Map()
    hunterEnsureIds()
    for(const e of enemies) {
      if(!e.alive || (e.level??0)!==0 || (e.levelKind && e.levelKind!=='surface') || enemyWanderMode(e)==='far')continue
      const region=regionOf(e)
      if(region<0||region>=9)continue
      regions[region].total++;population.set(e.id,region)
    }
  }
  function recordDeath(e,playerCredit) {
    const region=population.get(e.id)
    if(region===undefined)return
    population.delete(e.id)
    if(playerCredit)regions[region].killed++
  }
  function serializeRegions() {return {regions:regions.map(r=>({...r})),population:[...population]}}
  function restoreRegions(state) {regions=state.regions.map(r=>({...r}));population=new Map(state.population)}
  function regionalSpawn() {
    if(currentZ!==0 || map!==surfaceMap || turnCount%32!==0 || npcs.filter(n=>n.traveller).length>=6)return
    for(let i=0;i<regions.length;i++) {
      const r=regions[i]
      if(r.unlocked || !r.total || r.killed*10<=r.total*7)continue
      const n=make(undefined,undefined,pick,randInt,i)
      if(!n)continue
      npcs.push(n);occupied.add(keyXY(n.x,n.y));r.unlocked=true
      break
    }
  }
  function make(excludeName,excludeSeed,randomPick=pick,randomInt=randInt,region=null, initial=false, debug=false) {
    const reserved=new Set([player.name,excludeName,...villageHuts.map(h=>h.name),...npcs.map(n=>n.name),...NPC_TEMPLATES.map(n=>n.name),'Ancient Lich'].filter(Boolean).map(n=>n.toLowerCase()))
    const names=[...new Set(HUMAN_NAMES)].filter(n=>!reserved.has(n.toLowerCase()))
    if(!names.length)return null
    return withPathingStoves(()=>{
      const s=search(spawnPoint), points=[]
      for(let i=1;i<s.end;i++) {const k=s.queue[i];points.push({x:k%s.w,y:Math.floor(k/s.w)})}
      const pairs=[], hazards=threats(), danger=dangerMap(hazards)
      // Runtime arrivals require an empty 50-tile neighbourhood, including passive creatures.
      const spawnDanger=initial||debug?null:spawnExclusion([
        ...enemies.filter(e=>e.alive&&(e.level??0)===0&&(!e.levelKind||e.levelKind==='surface')),
        ...npcs.filter(n=>n.traveller),player
      ])
      const ground=new Set(groundItems.filter(g=>(g.level??0)===0).map(g=>keyXY(g.x,g.y)))
      const available=p=>endpoint(p)&&!occupied.has(keyXY(p.x,p.y))&&!ground.has(keyXY(p.x,p.y))
      for(let side=0;side<4;side++) {
        const opposite=side^1, span=side<2?MAP_W:MAP_H, band=Math.ceil(span*.15)
        const starts=points.filter(p=>available(p)&&(region===null?edge(p,side)<band:regionOf(p)===region)&&(debug||(!nearPlayer(p)&&(initial?npcs.every(n=>!n.traveller||distance(n,p)>=30):!spawnDanger[p.y*MAP_W+p.x])))&&!danger[p.y*MAP_W+p.x])
        const ends=points.filter(p=>available(p)&&edge(p,opposite)<band&&!danger[p.y*MAP_W+p.x]&&(region===null||regionOf(p)!==region))
        if(starts.length&&ends.length)pairs.push({starts,ends})
      }
      if(!pairs.length)return null
      const pair=randomPick(pairs), start=randomPick(pair.starts), target=randomPick(pair.ends)
      const path=route(start,target,false,hazards)||route(start,target)
      if(!path?.length)return null
      let portraitSeed=randomInt(0,2147483647)
      while(portraitSeed===excludeSeed||npcs.some(n=>n.traveller&&n.portraitSeed===portraitSeed))portraitSeed=(portraitSeed+1)%2147483648
      const goods=generateStock(portraitSeed)
      for(const item of goods.stock)if(item.abilityId==='soul_vessel')ArtifactSpirits.initVessel(item)
      return {traveller:true,name:randomPick(names),portraitSeed,...identity(portraitSeed),...goods,lines:[greeting],free:true,static:false,x:start.x,y:start.y,homeX:start.x,homeY:start.y,travelTarget:target,travelArrived:false,travelPath:path,talkFreezeTurns:0}
    })
  }
  function spawn() {
    resetDebugCycle()
    initializeRegions()
    const count=randInt(1,3)
    for(let i=0;i<count;i++) {
      const n=make(undefined,undefined,pick,randInt,null,true);if(!n)return false
      npcs.push(n);occupied.add(keyXY(n.x,n.y))
    }
    return true
  }
  function spawnGodTraveller() {
    if (!player.godMode || currentZ !== 0 || map !== surfaceMap) return false
    const count=npcs.filter(n=>n.traveller).length
    if(count>=6)return false
    // Debug generation has a deterministic private stream, including during replay.
    let state=(WORLD_SEED ^ Math.imul(turnCount+1,0x9e3779b9) ^ Math.imul(count+1,0x85ebca6b))>>>0
    const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
    const n=make(undefined,undefined,arr=>arr[Math.floor(random()*arr.length)],(a,b)=>a+Math.floor(random()*(b-a+1)),null,false,true)
    if(!n)return false
    npcs.push(n);occupied.add(keyXY(n.x,n.y))
    return true
  }
  function turn(n,index,atTurn=turnCount,animate=true) {
    if(!ENEMY_WANDER_ENABLED)return
    const hazards=threats()
    const open=p=>p&&distance(n,p)===1&&walk(p.x,p.y)&&!occupied.has(keyXY(p.x,p.y))&&!(p.x===player.x&&p.y===player.y)
    const adjacent=()=>DIRS8.map(([dx,dy])=>({x:n.x+dx,y:n.y+dy})).filter(open)
    const risky=p=>p&&exposure(p,hazards)>0
    const move=next=>{
      const x=n.x,y=n.y
      occupied.delete(keyXY(x,y));n.x=next.x;n.y=next.y;occupied.add(keyXY(n.x,n.y));if(animate)beginEnemyMoveAnim(n,x,y)
    }
    const markArrival=()=>{
      if(!n.travelArrived&&n.x===n.travelTarget.x&&n.y===n.travelTarget.y){n.travelArrived=true;n.travelPath=[]}
    }
    markArrival()
    // Escape takes priority over idle cadence and arrival/respawn.
    const currentExposure=exposure(n,hazards)
    if(currentExposure>0) {
      const escape=adjacent().map(p=>({p,score:exposure(p,hazards)})).filter(v=>v.score<currentExposure)
      escape.sort((a,b)=>a.score-b.score||Number(forest(a.p.x,a.p.y))-Number(forest(b.p.x,b.p.y))||distance(a.p,n.travelTarget)-distance(b.p,n.travelTarget))
      if(escape.length){move(escape[0].p);n.travelPath=[];markArrival()}
      return
    }
    if(n.travelArrived) {
      if(!nearPlayer(n)&&atTurn%8===0) {
        const replacement=make(n.name,n.portraitSeed)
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
      // Retry expensive searches on a fixed cadence; never follow an unsafe step.
      if(atTurn%8!==0)return
      n.travelPath=recoverRoute(n,hazards,atTurn)
      markArrival()
      if(n.travelArrived)return
      if(!n.travelPath.length) {
        const safe=adjacent().filter(p=>!risky(p))
        safe.sort((a,b)=>distance(a,n.travelTarget)-distance(b,n.travelTarget)||Number(forest(a.x,a.y))-Number(forest(b.x,b.y)))
        if(safe.length)move(safe[0])
        return
      }
    }
    let next=n.travelPath[0]
    if(action==='roam'&&next) {
      const detours=adjacent().filter(p=>distance(p,next)===1&&!forest(p.x,p.y)&&!risky(p))
      if(detours.length) {next=pick(detours);n.travelPath.unshift(next)}
    }
    if(!open(next)||risky(next))return
    n.travelPath.shift();move(next);markArrival()
  }
  function debugTurn() {
    if (!debugWanderers || replayPlaying || replaySimulationMode || turnCount % 20 !== 0) return
    const directions = ['north','north-east','east','south-east','south','south-west','west','north-west']
    const entries = npcs.filter(n=>n.traveller).map(n=>{
      const dx=n.x-player.x, dy=n.y-player.y
      const direction=dx||dy ? directions[(Math.round(Math.atan2(dx,-dy)/(Math.PI/4))+8)%8] : 'same coordinates'
      return `${n.name}: ${direction}, ${distance(n,player)} tiles (${n.x}, ${n.y})`
    })
    log(`[WANDERERS] ${entries.join('; ') || 'No travellers'}${currentZ!==0?' — surface positions (last synchronized)':''}`, 'wanderers-debug')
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
  return {initializeRegions,recordDeath,serializeRegions,restoreRegions,regionalSpawn,configure,identity,generateStock,homeland,spawn,spawnGodTraveller,turn,portrait,restore,renameConflicts,nearPlayer,debugTurn,debugTeleport,resetDebugCycle}
})()
