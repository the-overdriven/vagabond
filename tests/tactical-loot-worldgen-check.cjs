// node tests/tactical-loot-worldgen-check.cjs
const {run,context}=require('./helpers/node-game-runtime.cjs')
const assert=require('node:assert/strict')
;(async()=>{
 await run('loadContent()');run('log=()=>{};renderInventory=()=>{};replayAnimationsDisabled=true;replayRecording=false;raceOpen=false')
 for(const seed of [12345,992341]){
  run(`WORLD_SEED=${seed};rngState=WORLD_SEED;applyWorldTraits([],'XS');player.inventory=[];player.curseDebuffs=[];player.poisonTurns=0;player.berryRegenTurns=0;enemies=[];groundItems=[];occupied=new Set()`)
  await run('generateNewWorld()')
  assert(run('validateDwarvenRuinsStratum().ok'),'ruins keys, required locations, routes and safety')
  assert(run(`enemies.filter(e=>e.alive && ['prisonShooter','gallery0','gallery1'].includes(e.dungeonRole)).every(e=>e.equipment===null && !e.gearBonuses)`),'barred prison and gallery guards carry no gear')
  assert(run(`(() => {
    const ruins=deepLevels.filter(l=>l.dungeonPackage==='dwarvenRuins')
    const ruinsZs=new Set(ruins.map(l=>-(l.dungeonFloor+3)))
    return groundItems.filter(g=>g.kind==='dwarvenstove'&&g.level===-3).length===1 &&
      ruins.every(l=>{
        const z=-(l.dungeonFloor+3)
        const kitchens=l.rooms.filter(r=>r.archetype==='Kitchen')
        const stoves=groundItems.filter(g=>g.kind==='dwarvenstove'&&g.level===z)
        return l.importedDungeonLevel
          ? kitchens.length===0&&stoves.length<=1
          : kitchens.length<=1&&kitchens.length===stoves.length
      }) &&
      groundItems.filter(g=>g.kind==='dwarvenstove').every(g=>g.levelKind==='tower'||g.level===-3||ruinsZs.has(g.level))
  })()`),'one guaranteed Fort stove and at most one kitchen stove per Ruins floor')
  assert(run(`(()=>{
    const kitchen=(deepLevels[1].caves||[]).find(c=>c.kitchenRoom)?.kitchenRoom
    const workshop=caveDecorations.find(p=>p.kind==='workshop'&&p.level===-3)
    const inside=(r,p)=>!!r&&!!p&&p.x>r.x&&p.x<r.x+r.w-1&&p.y>r.y&&p.y<r.y+r.h-1
    return !!kitchen&&!!workshop&&!inside(kitchen,workshop)&&
      npcs.every(n=>!surfaceTreeCoverAt(n.x,n.y))
  })()`),'Fort workshop never shares the kitchen, and no NPC spawns under tree canopy')
  assert(run(`(()=>{
    const ruins=deepLevels.filter(l=>l.dungeonPackage==='dwarvenRuins')
    return ruins.every(layer=>{
      const z=-(layer.dungeonFloor+3)
      const patrols=enemies.filter(e=>e.alive&&e.level===z&&e.wander==='patrol')
      return patrols.length>=1&&patrols.length<=4&&patrols.every(e=>
        ENEMY_TEMPLATE_BY_NAME[e.baseName]?.humanoid===true&&
        ENEMY_TEMPLATE_BY_NAME[e.baseName]?.family!=='undead'&&
        Array.isArray(e.patrolPoints)&&e.patrolPoints.length===2)
    })
  })()`),'every Ruins floor has 1-4 living humanoid corridor patrols with two-point routes')
  run('rotateGeneratedWorld(1)')
  assert(run('validateDwarvenRuinsStratum().ok'),'kitchen positions remain valid after rotation')
  assert(run(`(()=>{
    const kitchen=(deepLevels[1].caves||[]).find(c=>c.kitchenRoom)?.kitchenRoom
    const workshop=caveDecorations.find(p=>p.kind==='workshop'&&p.level===-3)
    return !!kitchen&&!!workshop&&!(workshop.x>kitchen.x&&workshop.x<kitchen.x+kitchen.w-1&&
      workshop.y>kitchen.y&&workshop.y<kitchen.y+kitchen.h-1)&&
      npcs.every(n=>!surfaceTreeCoverAt(n.x,n.y))
  })()`),'Fort kitchen separation and NPC canopy clearance survive rotation')
  run('loadGameFromObject(JSON.parse(JSON.stringify(buildSaveObject())),{isReplayInit:true})')
  assert(run('validateDwarvenRuinsStratum().ok'),'kitchen rooms and stoves survive save/load')
  assert(run('npcs.every(n=>!surfaceTreeCoverAt(n.x,n.y))'),'NPC canopy clearance survives save/load')
  assert(run('isBigBellReachableFromTemple() && isSurfacePointReachableFromTemple(dwarvenRuin.x,dwarvenRuin.y)'),'surface quest and fort reachable')
  assert(run(`groundItems.filter(g=>g.level===undefined&&TACTICAL_CONSUMABLE_KINDS.includes(g.kind)).every(g=>TILE[surfaceMap[g.y]?.[g.x]]?.walk)`),'new loose drops valid on surface')
  console.log('PASS generated world '+seed+': ruins validation, fort/bell reachability, valid loose supplies')
 }
 for(const kitchenChance of [0,1]){
  run(`WORLD_SEED=12345;rngState=WORLD_SEED;applyWorldTraits([],'XS');
    WORLD_GEN_CONFIG.dungeons.dwarvenRuins.kitchenChance=${kitchenChance};enemies=[];groundItems=[];occupied=new Set()`)
  await run('generateNewWorld()')
  assert(run('validateDwarvenRuinsStratum().ok'),'valid floor layouts with forced kitchen probability '+kitchenChance)
  assert(run(`deepLevels.filter(l=>l.dungeonPackage==='dwarvenRuins' && !l.importedDungeonLevel).every(l=>
    l.rooms.filter(r=>r.archetype==='Kitchen').length===${kitchenChance})`),
    'forced kitchen probability '+kitchenChance+' controls every generated Ruins floor')
 }
 run('WORLD_GEN_CONFIG.dungeons.dwarvenRuins.kitchenChance=0.35')
 console.log('PASS guaranteed Fort stove and optional Ruins kitchens at 0%, 35%, and 100%')
 run(`WORLD_SEED=12345;rngState=WORLD_SEED;applyWorldTraits([],'XS');
   const lib=WORLD_GEN_CONFIG.dungeons.dwarvenRuins.loot.libraryScrolls;
   lib.chance=1;lib.identificationChance=0;lib.secondScrollChance=1;lib.thirdScrollChance=1;
   enemies=[];groundItems=[];occupied=new Set()`)
 await run('generateNewWorld()')
 assert(run(`(()=>{
   const libraries=dungeonPackageLevels('dwarvenRuins').flatMap(({level,z})=>
     (level.rooms||[]).filter(r=>r.archetype==='Library'&&!r.stairRoom&&!r.landmark&&
       !r.gallery&&!r.gasChamber&&!r.crusherReserved).map(r=>({r,z})))
   return libraries.length>0&&libraries.every(({r,z})=>
     groundItems.filter(g=>g.libraryScroll&&g.level===z&&g.dungeonRoomId===r.id).length===3)
 })()`),'forced library rolls place three loose scrolls in every ordinary Ruins Library')
 assert(run(`(()=>{
   const imported=dungeonPackageLevels('dwarvenRuins').find(({level})=>level.importedDungeonLevel)
   if(!imported)return false
   const {level,z}=imported
   const cells=(level.importedLibraryRooms||[]).flatMap(list=>list)
   const inCells=(x,y)=>cells.some(p=>p.x===x&&p.y===y)
   let shelves=0, shelfInLibrary=0
   for(let y=0;y<level.map.length;y++)for(let x=0;x<level.map[y].length;x++)
     if(level.map[y][x]==='dwarvenshelf'){shelves++;if(inCells(x,y))shelfInLibrary++}
   const scrolls=groundItems.filter(g=>g.level===z&&g.libraryScroll)
   return cells.length>0&&shelves>0&&shelves===shelfInLibrary&&scrolls.length===3&&
     new Set(scrolls.map(g=>keyXY(g.x,g.y))).size===3&&
     scrolls.every(g=>inCells(g.x,g.y)&&level.map[g.y][g.x]==='marble')
 })()`),'forced library rolls place three scrolls inside the DF bookshelf room')
 console.log('PASS forced library rolls place a second and third scroll on distinct tiles')
})().catch(e=>{console.error(e);process.exitCode=1})
