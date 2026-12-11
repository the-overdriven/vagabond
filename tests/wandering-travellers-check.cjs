const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {run}=require('./helpers/node-game-runtime.cjs')
;(async()=>{
  await run('loadContent()')
  const save=JSON.parse(fs.readFileSync(path.join(__dirname,'saves/Tester_start.json')))
  run('loadGameFromObject('+JSON.stringify(save)+',{isReplayInit:true})')
  for(const seed of [12345,67893,20261211]) {
    const result=run(`(()=>{
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      npcs=npcs.filter(n=>!n.traveller);rebuildActiveLevelOccupancy();rngState=${seed}
      check(WanderingTravellers.spawn(),'spawn succeeds')
      const ns=npcs.filter(n=>n.traveller),reserved=new Set([player.name,...villageHuts.map(h=>h.name),...npcs.filter(n=>!n.traveller).map(n=>n.name)].filter(Boolean).map(n=>n.toLowerCase()))
      check(ns.length>=1&&ns.length<=3,'population')
      for(const n of ns){
        check(!reserved.has(n.name.toLowerCase()),'unique name');reserved.add(n.name.toLowerCase())
        const a=[n.x,MAP_W-1-n.x,n.y,MAP_H-1-n.y],b=[n.travelTarget.x,MAP_W-1-n.travelTarget.x,n.travelTarget.y,MAP_H-1-n.travelTarget.y]
        check(a.some((v,i)=>v<Math.ceil((i<2?MAP_W:MAP_H)*.15)&&b[i^1]<Math.ceil((i<2?MAP_W:MAP_H)*.15)),'opposite edges')
        check(!WanderingTravellers.nearPlayer(n),'spawn outside visibility')
        check(occupied.has(keyXY(n.x,n.y))&&!enemies.some(e=>e.alive&&(e.level??0)===0&&e.x===n.x&&e.y===n.y),'no overlap')
        let prev=n
        for(const p of n.travelPath){check(Math.max(Math.abs(prev.x-p.x),Math.abs(prev.y-p.y))===1&&isWalkable(p.x,p.y)&&map[p.y][p.x]!=='water','valid route');prev=p}
        check(prev.x===n.travelTarget.x&&prev.y===n.travelTarget.y,'route ends at destination')
        check(npcMenuOptions(n).map(o=>o.id).join()==='greet','greet only')
      }
      const snap=JSON.parse(JSON.stringify(buildSaveObject())),before=JSON.stringify(snap.npcs)
      loadGameFromObject(snap,{isReplayInit:true})
      check(JSON.stringify(buildSaveObject().npcs)===before&&rngState===snap.rngState,'exact save/replay restoration')
      return ns.length
    })()`)
    assert(result>=1&&result<=3)
    console.log('PASS traveller spawn and save on fixed fixture, seed',seed,'count',result)
  }
  run(`(()=>{
    const check=(ok,msg)=>{if(!ok)throw Error(msg)}
    const i=npcs.findIndex(n=>n.traveller),n=npcs[i],oldAction=enemyFarWanderAction
    enemyFarWanderAction=()=> 'advance'
    try {
      turnCount=8;enemies=[];rebuildActiveLevelOccupancy()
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
  run(`(()=>{
    const n=npcs.find(n=>n.traveller),w=MAP_W,h=MAP_H,old=structuredClone(n.travelPath),target={...n.travelTarget}
    rotateGeneratedWorld(1)
    const rotate=p=>({x:h-1-p.y,y:p.x})
    if(MAP_W!==h||MAP_H!==w||JSON.stringify(n.travelPath)!==JSON.stringify(old.map(rotate))||JSON.stringify(n.travelTarget)!==JSON.stringify(rotate(target)))throw Error('traveller route rotation')
  })()`)
  console.log('PASS traveller route rotates with shared world coordinates')
  if(process.argv.includes('--worldgen')) {
    run(`CaveSilhouettes.prepare=async(seed)=>{CAVE_SILHOUETTES=[{id:CaveSilhouettes.idForSeed(seed),sourceIds:['mock-a','mock-b'],rows:Array.from({length:32},(_,y)=>Array.from({length:32},(_,x)=>((x-15)**2+(y-15)**2<212?'1':'0')).join(''))}];return CAVE_SILHOUETTES[0]};log=()=>{};renderInventory=()=>{};replayAnimationsDisabled=true;replayRecording=false;raceOpen=false`)
    for(const [seed,traits] of [[67893,[]],[12345,['things_below']]]) {
      run(`WORLD_SEED=${seed};rngState=WORLD_SEED;applyWorldTraits(${JSON.stringify(traits)}.map(name=>WORLD_TRAITS.find(t=>t.name===name)),'XS');player.inventory=[];player.curseDebuffs=[];player.poisonTurns=0;player.berryRegenTurns=0;enemies=[];groundItems=[];occupied=new Set()`)
      await run('generateNewWorld()')
      const summary=run(`(()=>{const ns=npcs.filter(n=>n.traveller);return {count:ns.length,valid:ns.every(n=>occupied.has(keyXY(n.x,n.y))&&n.travelPath.length>0&&n.travelPath.every(p=>isWalkable(p.x,p.y))&&n.travelPath.at(-1).x===n.travelTarget.x&&n.travelPath.at(-1).y===n.travelTarget.y),fort:validateDwarvenRuinsStratum().ok}})()`)
      assert(summary.count>=1&&summary.count<=3&&summary.valid&&summary.fort)
      console.log('PASS full world generation',seed,traits,summary)
    }
  }
})().catch(e=>{console.error(e);process.exitCode=1})
