const assert = require('node:assert/strict')
const {run,context}=require('./helpers/node-game-runtime.cjs')
;(async()=>{
 await run('loadContent()')
 // This export lacks the pre-existing cave portrait artwork; supply a stable
 // silhouette so the real generator can be exercised without the browser.
 run(`CaveSilhouettes.prepare=async seed=>{
   CAVE_SILHOUETTES=[{id:CaveSilhouettes.idForSeed(seed),sourceIds:['mock-a','mock-b'],
     rows:Array.from({length:32},(_,y)=>Array.from({length:32},(_,x)=>
       ((x-15)**2+(y-15)**2<212?'1':'0')).join(''))}]
   return CAVE_SILHOUETTES[0]
 }; log=()=>{};renderInventory=()=>{};replayAnimationsDisabled=true;replayRecording=false;raceOpen=false`)
 // A corridor touching the existing entrance wall must not create another
 // port there; the same room may open onto a corridor on its opposite wall.
 run(`(()=>{
   const cm=blankCaveMap(),room={id:'fixture',x:16,y:12,w:12,h:12,cx:22,cy:18,
     archetype:'Barracks',doorways:[[{x:20,y:23},{x:21,y:23}]]}
   for(let y=12;y<24;y++)for(let x=16;x<28;x++)
     cm[y][x]=x===16||x===27||y===12||y===23?'dwarvenwall':'marble'
   for(let x=5;x<=45;x++)cm[5][x]='marble'
   for(let y=5;y<=24;y++)cm[y][5]='marble'
   for(let x=5;x<=25;x++)cm[24][x]='marble'
   for(const p of room.doorways[0])cm[p.y][p.x]='marble'
   const entry={x:5,y:5},exit={x:45,y:5}
   if(openOrdinaryDwarvenRoomPassages(cm,[room],entry,exit,null,-4,false,{}).length)
     throw Error('same-wall entrance accepted')
   for(let x=5;x<=22;x++)cm[11][x]='marble'
   const added=openOrdinaryDwarvenRoomPassages(cm,[room],entry,exit,null,-4,false,{})
   if(added.length!==1||!added[0].leaves.every(p=>p.y===12))
     throw Error('opposite wall entrance rejected')
 })()`)
 // The reported save had an east entrance and a two-tile corridor ending
 // against the north wall of a 10x10 Library Archive.
 run(`(()=>{
   const entry={x:100,y:75},exit={x:150,y:107}
   const check=(ok,msg)=>{if(!ok)throw Error(msg)}
   for (const [archetype,vaultType,canOpen] of [
       ['Library','libraryArchive',true],['Barracks','fortifiedBarracks',true],
       ['Storage','treasury',false],['Prison','prisonBlock',false]]) {
     const cm=blankCaveMap(),room={id:'reported-room',x:113,y:101,w:10,h:10,
       cx:117,cy:106,archetype,vaultType,doorways:[[{x:122,y:106},{x:122,y:107}]]}
     for(let y=101;y<=110;y++)for(let x=113;x<=122;x++)
       cm[y][x]=x===113||x===122||y===101||y===110?'dwarvenwall':'marble'
     for(let x=100;x<=130;x++)cm[75][x]='marble'
     for(let y=75;y<=107;y++)cm[y][130]='marble'
     for(let x=122;x<=150;x++)for(let y=106;y<=107;y++)cm[y][x]='marble'
     for(let y=75;y<=100;y++)for(let x=118;x<=119;x++)cm[y][x]='marble'
     const opened=openOrdinaryDwarvenRoomPassages(cm,[room],entry,exit,null,-5,true,{})
     check(opened.length===Number(canOpen),vaultType+' incorrect through-room eligibility')
     if(!canOpen)continue
     check(opened[0].leaves.length===2&&opened[0].leaves.every(p=>p.y===101&&p.x>=118&&p.x<=119),
       'north dead end must open at the existing two-tile corridor')
     const vault={roomId:room.id,doorRequirement:'closed'}
     closeDwarvenThroughVaultEntrances(cm,[room],[vault],null)
     check(room.doorways.flat().every(p=>cm[p.y][p.x]==='dwarvendoorclosed'),
       'both vault entrances are real closed doors but require no key')
   }
 })()`)
 let openings=0,hidden=0,rubble=0,levers=0
 for(const [seed,traits] of [[12345,[]],[67893,['things_below']]]) {
   run(`WORLD_SEED=${seed};rngState=WORLD_SEED;
     applyWorldTraits(${JSON.stringify(traits)}.map(name=>WORLD_TRAITS.find(t=>t.name===name)),'XS');
     player.inventory=[];player.curseDebuffs=[];player.poisonTurns=0;
     enemies=[];groundItems=[];occupied=new Set()`)
   await run('generateNewWorld()')
   const summary=run(`(()=>{
     const result=validateDwarvenRuinsStratum()
     if(!result.ok)throw Error(result.issues.join('; '))
     const floors=dungeonPackageLevels('dwarvenRuins'),last=floors.at(-1),{level,z}=last
     const rooms=floors.flatMap(({level})=>level.rooms)
     if(WORLD_GEN_CONFIG.dungeons.dwarvenRuins.doors.ordinaryDoorChance!==0.9 ||
        WORLD_GEN_CONFIG.dungeons.dwarvenRuins.doors.ordinaryLockedDoorChance!==0.05)
       throw Error('ordinary door and lock rates must be 90% and 5%')
     for(const [i,floor] of deepLevels.entries()) {
       if(!['dwarvenFort','dwarvenRuins'].includes(floor.kind))continue
       if(dwarvenRuinsImportedSource(floor))continue
       const floorZ=chainZForDepth(i+2), buffer=dwarvenDoorwayBuffer(floor)
       const props=caveDecorations.filter(p=>p.level===floorZ&&['workshop','alcohol-barrel'].includes(p.kind))
       const excluded=dwarvenObjectPlacementExclusions(floor)
       const misplaced=[...caveDecorations,...groundItems].filter(p=>p.level===floorZ&&excluded.has(keyXY(p.x,p.y)))
       if(misplaced.length)throw Error('Object in doorway or Crusher exclusion zone: '+JSON.stringify(misplaced.map(p=>({kind:p.kind,x:p.x,y:p.y,z:floorZ}))))
       const furniture=['dwarvenbed','dwarvenbedbarricade','dwarvenshelf','dwarventable',
         'dwarvencrate','dwarvencratepieces','dwarvenstatue','dwarventhrone','dwarvenlever','dwarvengasvalve','dwarvengasvent']
       for(const xy of buffer){
         const [x,y]=xy.split(',').map(Number)
         if(furniture.includes(floor.map[y]?.[x]))throw Error('Furniture beside doorway: '+floor.map[y][x]+' '+xy+' on '+floorZ)
       }
       const workshop=props.find(p=>p.kind==='workshop')
       if(!workshop||!workshopSites(floor,floorZ).some(p=>p.x===workshop.x&&p.y===workshop.y))
         throw Error('Workshop outside eligible room')
       for(const stove of groundItems.filter(g=>g.kind==='dwarvenstove'&&g.level===floorZ)){
         if(!dwarvenWallAdjacent(floor.map,stove.x,stove.y)||buffer.has(keyXY(stove.x,stove.y)))
           throw Error('stove not against a wall or too near a door')
       }
     }
     for(const {level:floor} of floors.filter(({level})=>!dwarvenRuinsImportedSource(level))) {
       const entry=floor.caves[0].entrances[0]
       const stairRoom=floor.rooms.find(r=>r.archetype==='Stair Hall')
       if(!stairRoom||stairRoom.w>6||stairRoom.h>6)throw Error('oversized descent hall')
       for(const room of floor.rooms.filter(r=>r.doorways?.length>1)){
         const walls=room.doorways.map(leaves=>{
           const p=leaves[0]
           return p.x===room.x?'W':p.x===room.x+room.w-1?'E':p.y===room.y?'N':'S'
         })
         if(new Set(walls).size!==walls.length)throw Error('multiple entrances on one room wall')
         if(room.doorways.flat().some(p=>floor.map[p.y][p.x]==='dwarvendoorlocked'))
           throw Error('through room got a lock')
       }
       for(const room of floor.rooms)for(const leaves of room.doorways||[]){
         if(!leaves.some(p=>floor.map[p.y][p.x]==='dwarvendoorlocked'))continue
         const blocked=new Set(leaves.map(p=>keyXY(p.x,p.y)))
         const reach=dungeonWalkDistancesWithDoorTraversal(floor.map,entry,blocked,true)
         if(dwarvenRoomInterior(room).some(p=>reach.has(keyXY(p.x,p.y))))
           throw Error('lock fails to isolate the room')
       }
       for(const room of floor.rooms) {
         if(room.archetype==='Dormitory'&&room.doorways.flat().some(p=>floor.map[p.y][p.x]==='marble'))
           throw Error('Dormitory has a bare entrance')
         if(room.stairRoom||room.gallery||room.landmark||room.gasChamber||room.crusherReserved||room.vaultType||room.archetype==='Prison')continue
         const bedroom=['Barracks','Dormitory'].includes(room.archetype) ||
           dwarvenRoomInterior(room).some(p=>['dwarvenbed','dwarvenbedbarricade'].includes(floor.map[p.y]?.[p.x]))
         if(bedroom&&room.doorways.flat().some(p=>floor.map[p.y][p.x]==='marble'))
           throw Error('bedroom has bare doorway')
       }
       for(const room of floor.rooms.filter(r=>r.doorways?.length>1&&r.vaultType)){
         const def=WORLD_GEN_CONFIG.dungeons.dwarvenRuins.vaults.definitions[room.vaultType]
         if(def.doorRequirement==='closed'&&room.doorways.flat().some(p=>floor.map[p.y][p.x]!=='dwarvendoorclosed'))
           throw Error('through vault has an unclosed entrance')
       }
       for(const h of floor.hazards.filter(h=>h.type==='crusher')) {
         const room=floor.rooms.find(r=>r.id===h.roomId)
         if(h.geometry.dangerTiles.some(p=>room.doorways.flat().some(d=>Math.max(Math.abs(p.x-d.x),Math.abs(p.y-d.y))<3)))
           throw Error('Crusher too near doors')
       }
     }
     const multiple=rooms.filter(room=>room.doorways?.length>1)
     if(multiple.some(r=>!dwarvenOrdinaryThroughRoom(r,null)))
       throw Error('protected room gained a port')
     const doors=Object.entries(tileUnderlays).filter(([k,v])=>k.startsWith(z+':')&&v==='marble')
       .map(([k])=>k.split(':')[1].split(',').map(Number))
       .filter(([x,y])=>['dwarvenwall','dwarvenrubble'].includes(level.map[y]?.[x]))
     const secrets=doors.filter(([x,y])=>level.map[y][x]==='dwarvenwall')
     const links=structuredClone(level.treasureLevers || [])
     const chests=groundItems.filter(g=>g.ruinsTreasurePocket&&g.level===z)
     const reachable=dungeonWalkDistancesWithDoorTraversal(level.map,level.caves[0].entrances[0],null,true)
     if(chests.some(c=>reachable.has(keyXY(c.x,c.y))))throw Error('cache accessible without opening')
     if(!chests.length)throw Error('no optional treasure generated')
     if(chests.some(c=>c.isMimic || !c.ruinsTreasureEntrance ||
       !['dwarvenwall','dwarvenrubble'].includes(level.map[c.ruinsTreasureEntrance.y]?.[c.ruinsTreasureEntrance.x])))
       throw Error('chest has no matching sealed entrance or was replaced by a Mimic')
     for(const {lever,entrance} of links){
       if(level.rooms.flatMap(r=>(r.doorways||[]).flat()).some(d=>Math.max(Math.abs(d.x-lever.x),Math.abs(d.y-lever.y))<3))
         throw Error('treasure lever too close to a doorway')
       if(!chests.some(c=>c.ruinsTreasureEntrance.x===entrance.x&&c.ruinsTreasureEntrance.y===entrance.y))
         throw Error('lever does not point to a treasure cache')
     }
     if(links.length){
       const link=links[0],{lever,entrance}=link
       currentZ=z;currentCave=-1;map=level.map
       player.inventory=[{kind:'pickaxe'}]
       if(isRuinsFalseWall(entrance.x,entrance.y)||clearRubbleAt(entrance.x,entrance.y))
         throw Error('lever-only wall can be excavated')
       const cache=chests.find(c=>c.ruinsTreasureEntrance.x===entrance.x&&c.ruinsTreasureEntrance.y===entrance.y)
       const adjacent=DIRS8.map(([dx,dy])=>({x:lever.x+dx,y:lever.y+dy})).find(p=>map[p.y]?.[p.x]==='marble'&&reachable.has(keyXY(p.x,p.y)))
       if(!cache||!adjacent)throw Error('missing reachable lever or associated chest')
       player.x=adjacent.x;player.y=adjacent.y
       const snapshot=JSON.parse(JSON.stringify(buildSaveObject()))
       loadGameFromObject(snapshot,{isReplayInit:true})
       const beforeTurn=turnCount
       if(!activateRuinsTreasureLeverAt(lever.x,lever.y)||turnCount!==beforeTurn+1||
          map[entrance.y][entrance.x]!=='marble'||map[lever.y][lever.x]!=='dwarvenleverpulled')
         throw Error('lever did not open linked wall in one player turn')
       if(!dungeonWalkDistancesWithDoorTraversal(map,level.caves[0].entrances[0],null,true).has(keyXY(cache.x,cache.y)))
         throw Error('lever opened no route to cache')
       const pulled=JSON.parse(JSON.stringify(buildSaveObject()))
       loadGameFromObject(pulled,{isReplayInit:true})
       const afterTurn=turnCount
       if(!activateRuinsTreasureLeverAt(lever.x,lever.y)||turnCount!==afterTurn||
          map[entrance.y][entrance.x]!=='marble'||map[lever.y][lever.x]!=='dwarvenleverpulled')
         throw Error('pulled lever failed to persist or consumed another turn')
     }
     if(secrets.length){
       const [x,y]=secrets[0]
       const cache=chests.find(c=>c.ruinsTreasureEntrance.x===x&&c.ruinsTreasureEntrance.y===y)
       if(!cache)throw Error('secret entrance missing associated loot')
       currentZ=z;currentCave=-1;map=deepLevels[chainDepthForZ(z)-2].map
       player.inventory=[{kind:'pickaxe'}]
       if(!isRuinsFalseWall(x,y))throw Error('secret wall not recognized')
       const hits=rubbleStrikesRequired(x,y)
       if(clearRubbleAt(x,y)!==1)throw Error('first strike did not persist')
       const snap=JSON.parse(JSON.stringify(buildSaveObject()))
       loadGameFromObject(snap,{isReplayInit:true})
       if(map[y][x]!=='dwarvenwall'||rubbleStrikes[rubbleStrikeKey(x,y)]!==1)
         throw Error('secret wall partial strike lost after save')
       for(let n=1;n<hits;n++)clearRubbleAt(x,y)
       if(map[y][x]!=='marble'||deepLevels[chainDepthForZ(z)-2].caveMaps.some(m=>m[y][x]!=='marble'))
         throw Error('authoritative map/mask not updated')
       const after=dungeonWalkDistancesWithDoorTraversal(map,level.caves[0].entrances[0],null,true)
       if(!after.has(keyXY(cache.x,cache.y)))throw Error('opening does not reach treasure')
     }
     return {openings:multiple.length,hidden:secrets.length,rubble:chests.length-secrets.length-links.length,levers:links.length}
   })()`)
   openings+=summary.openings;hidden+=summary.hidden;rubble+=summary.rubble;levers+=summary.levers
   console.log('PASS',seed,JSON.stringify(summary))
 }
 assert(openings>0,'sample must generate through rooms')
 assert(hidden>0,'sample must generate an excavatable false wall')
 assert(levers>0,'sample must generate a functioning lever')
 assert(rubble>0,'sample must generate rubble-blocked chamber')
})().catch(err=>{console.error(err.stack);process.exitCode=1})
