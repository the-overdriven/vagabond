const assert = require('node:assert/strict')
const {run} = require('./helpers/node-game-runtime.cjs')

;(async () => {
  await run('loadContent()')
  run(`CaveSilhouettes.prepare = async seed => {
    CAVE_SILHOUETTES = [{id:CaveSilhouettes.idForSeed(seed),sourceIds:['test-a','test-b'],
      rows:Array.from({length:32},(_,y)=>Array.from({length:32},(_,x)=>
        ((x-15)**2+(y-15)**2<212?'1':'0')).join(''))}]
    return CAVE_SILHOUETTES[0]
  }; log=()=>{};renderInventory=()=>{};replayAnimationsDisabled=true;
  replayRecording=false;raceOpen=false`)

  for (const [seed, traits, size] of [
    [67893, [], 'XS'],
    [12345, ['ancient_wilderness', 'drought'], 'S']
  ]) {
    run(`WORLD_SEED=${seed};rngState=WORLD_SEED;
      applyWorldTraits(${JSON.stringify(traits)}.map(name=>WORLD_TRAITS.find(t=>t.name===name)),${JSON.stringify(size)});
      player.inventory=[];player.curseDebuffs=[];player.poisonTurns=0;
      enemies=[];groundItems=[];occupied=new Set()`)
    await run('generateNewWorld()')
    const result = run(`(() => {
      const huts=[]
      for (let y=0;y<MAP_H;y++) for (let x=0;x<MAP_W;x++)
        if (surfaceMap[y][x]==='witchhut') huts.push({x,y})
      const witch=npcs.filter(n=>n.name==='Witch'), hut=huts[0]
      const cauldrons=[]
      for (let y=0;y<MAP_H;y++) for (let x=0;x<MAP_W;x++)
        if (surfaceMap[y][x]==='witchcauldron') cauldrons.push({x,y})
      const cauldron=cauldrons[0]
      const points=[[1,0],[-1,0],[0,1],[0,-1]]
      return {hutCount:huts.length,witchCount:witch.length,static:!!witch[0]?.static,
        adjacent:hut && witch[0] && points.some(([dx,dy])=>
          witch[0].x===hut.x+dx && witch[0].y===hut.y+dy),
        standing:witch[0] && surfaceMap[witch[0].y][witch[0].x],
        reachable:hut && surfaceReachableFromTemple().has(keyXY(hut.x,hut.y)),
        ordinaryCount:enemies.filter(e=>e.alive && e.level===0 && e.ordinarySurface).length,
        ordinaryTooClose:hut && enemies.filter(e=>e.alive && e.level===0 && e.ordinarySurface)
          .filter(e=>Math.max(Math.abs(e.x-hut.x),Math.abs(e.y-hut.y))<=15).length,
        enemyOverlap:witch[0] && enemies.some(e=>e.alive && e.level===0 &&
          e.x===witch[0].x && e.y===witch[0].y),
        itemOverlap:witch[0] && groundItems.some(g=>g.level===0 &&
          g.x===witch[0].x && g.y===witch[0].y),
        otherNpcOverlap:witch[0] && npcs.some(n=>n!==witch[0] &&
          n.x===witch[0].x && n.y===witch[0].y),
        cauldronCount:cauldrons.length,
        cauldronAdjacent:hut && cauldron && witch[0] &&
          Math.max(Math.abs(cauldron.x-witch[0].x),Math.abs(cauldron.y-witch[0].y))===1,
        cauldronGround:cauldron && tileUnderlays[keyXY(cauldron.x,cauldron.y)],
        cauldronBlocks:cauldron && TILE.witchcauldron.walk===false &&
          !isWalkable(cauldron.x,cauldron.y) && !npcCanTraverseSurface(cauldron.x,cauldron.y),
        cauldronUnoccupied:cauldron && !enemies.some(e=>e.alive && e.level===0 &&
          e.x===cauldron.x && e.y===cauldron.y) && !groundItems.some(g=>
          (g.level??0)===0 && g.x===cauldron.x && g.y===cauldron.y) && !npcs.some(n=>
          n.x===cauldron.x && n.y===cauldron.y) && !caveDecorations.some(p=>
          (p.level??0)===0 && p.x===cauldron.x && p.y===cauldron.y),
        cauldronPosition:cauldron && [cauldron.x,cauldron.y],
        hutPosition:hut && [hut.x,hut.y],
        cauldronRoutesIntact:witch[0] &&
          surfaceReachableFromTemple().has(keyXY(witch[0].x,witch[0].y)),
        hasCave:surfaceMap.some(row=>row.includes('caveentrance')),
        hasFort:surfaceMap.some(row=>row.includes('dwarvengate')),
        hasBell:surfaceMap.some(row=>row.includes('bigbell')),
        ruinsValid:validateDwarvenRuinsStratum().ok,
        rng:rngState,position:witch[0] && [witch[0].x,witch[0].y]}
    })()`)
    assert.equal(result.hutCount,1,'one mushroom house')
    assert.equal(result.witchCount,1,'one Witch')
    assert.equal(result.static,false,'Witch is not static')
    assert.equal(result.adjacent,true,'Witch stands beside the house')
    assert(['swamp','swamppool'].includes(result.standing),'walkable swamp spawn')
    assert.equal(result.reachable,true,'house remains reachable from Temple')
    assert(result.ordinaryCount>0,'surface population is not emptied by Witch clearance')
    assert.equal(result.ordinaryTooClose,0,'initial surface enemies stay beyond 15 tiles')
    assert.equal(result.enemyOverlap,false,'no enemy on Witch')
    assert.equal(result.itemOverlap,false,'no ground item on Witch')
    assert.equal(result.otherNpcOverlap,false,'no NPC on Witch')
    assert.equal(result.cauldronCount,1,'one Witch cauldron')
    assert.equal(result.cauldronAdjacent,true,'cauldron stands next to the Witch')
    assert.equal(result.cauldronGround,'swamp','cauldron replacement records dry swamp ground')
    assert.equal(result.cauldronBlocks,true,'cauldron blocks movement and NPC pathing')
    assert.equal(result.cauldronUnoccupied,true,'cauldron does not overlap another surface object')
    assert.equal(result.cauldronRoutesIntact,true,'mandatory surface routes remain intact past the cauldron')
    assert.equal(result.hasCave,true,'cave entrance survives')
    assert.equal(result.hasFort,true,'Dwarven Fort gate survives')
    assert.equal(result.hasBell,true,'Big Bell survives')
    assert.equal(result.ruinsValid,true,'shared underground geometry remains valid')
    if (seed === 67893) {
      run('window.savedWitchWorld=buildSaveObject();loadGameFromObject(savedWitchWorld,{isReplayInit:true})')
      assert.equal(run('rngState'),result.rng,'load preserves RNG')
      assert.equal(run('JSON.stringify(npcs.filter(n=>n.name==="Witch").map(n=>[n.x,n.y]))'),
        JSON.stringify([result.position]),
        'load preserves the same Witch position')
      assert.equal(run(`JSON.stringify((()=>{const c=[],h=[];for(let y=0;y<MAP_H;y++)for(let x=0;x<MAP_W;x++){if(surfaceMap[y][x]==='witchcauldron')c.push([x,y]);if(surfaceMap[y][x]==='witchhut')h.push([x,y])}return {cauldron:c,hut:h}})())`),
        JSON.stringify({cauldron:[result.cauldronPosition],hut:[result.hutPosition]}),
        'load preserves the adjacent cauldron and house')
      run('delete window.savedWitchWorld')
    }
    console.log(`PASS world ${size}/${seed} (${traits.join(',') || 'no traits'}): Witch at ${result.position}`)
  }

  const boundary = run(`(() => {
    const saved={map,surfaceMap,spawnPoint,enemies,occupied,grasslandTrees,
      templates:ENEMY_TEMPLATES,config:WORLD_GEN_CONFIG,tilesPerEnemy:SURFACE_TILES_PER_ENEMY,
      bigBellPos}
    try {
      const x=Math.floor(MAP_W/2),y=Math.floor(MAP_H/2)
      map=Array.from({length:MAP_H},()=>Array(MAP_W).fill('water'))
      surfaceMap=map;map[y][x]='witchhut';map[y-1][x]='swamp'
      map[y][x+15]='swamp';map[y][x+16]='swamp'
      spawnPoint={x:2,y:2};enemies=[];occupied=new Set();grasslandTrees=new Set()
      bigBellPos=null;ENEMY_TEMPLATES=[saved.templates.find(t=>t.name==='Snake')]
      SURFACE_TILES_PER_ENEMY=1
      WORLD_GEN_CONFIG={...saved.config,surfaceEnemies:{...saved.config.surfaceEnemies,
        tierWeights:[1],groupChanceByTier:{},prefixChance:0}}
      reserveWitchSpawn();spawnEnemies()
      return {clearance:WORLD_GEN_CONFIG.swamp.enemyClearance,
        positions:enemies.map(e=>[e.x,e.y]),expected:[x+16,y]}
    } finally {
      map=saved.map;surfaceMap=saved.surfaceMap;spawnPoint=saved.spawnPoint
      enemies=saved.enemies;occupied=saved.occupied;grasslandTrees=saved.grasslandTrees
      ENEMY_TEMPLATES=saved.templates;WORLD_GEN_CONFIG=saved.config
      SURFACE_TILES_PER_ENEMY=saved.tilesPerEnemy;bigBellPos=saved.bigBellPos
    }
  })()`)
  assert.equal(boundary.clearance,15,'Witch clearance is 15 tiles')
  assert.equal(JSON.stringify(boundary.positions),JSON.stringify([boundary.expected]),
    'distance 15 is excluded while distance 16 permits a natural spawn')
})().catch(error => {console.error(error);process.exitCode=1})
