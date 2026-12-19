'use strict'
// Game-rule checks use the real saved 3D world and seeded dungeon generation;
// no viewport, canvas rendering or external silhouette image dependency.
const assert=require('node:assert/strict')
const {run,context}=require('./helpers/node-game-runtime.cjs')
context.fixture=require('./saves/Tester_start.json')
;(async()=>{
  await run('loadContent()')
  run(`loadGameFromObject(structuredClone(fixture),{isReplayInit:true});
    log=()=>{};renderInventory=()=>{};renderTrade=()=>{};replayAnimationsDisabled=true;
    replayRecording=false;replayPlaying=false;replaySimulationMode=false;
    globalThis.realTurn=enemyTurn;globalThis.realNpcTurn=npcTurn;globalThis.realRng=rng
    globalThis.assertWorkshops=()=>{
      for(const [i,layer] of deepLevels.entries()){
        const z=chainZForDepth(i+2),props=caveDecorations.filter(p=>p.level===z&&p.kind==='workshop')
        if(!['dwarvenFort','dwarvenRuins'].includes(layer.kind)){if(props.length)throw Error('unexpected Workshop');continue}
        if(props.length!==1)throw Error('Workshop count '+z)
        const sites=workshopSites(layer,z)
        const p=props[0],found=sites.find(s=>s.x===p.x&&s.y===p.y)
        if (!found || p.levelKind!=='chain')throw Error('unsafe workshop '+z)
        if(!furnitureSiteKeepsRoutes(layer.map,p.x,p.y))throw Error('workshop blocks passage')
        if (caveDecorations.some(d=>d!==p&&d.level===z&&d.x===p.x&&d.y===p.y))throw Error('overlapping workshop')
        if (sites.some(s=>s.rank===0) && found.rank!==0)throw Error('missed safe Workshop archetype')
      }
      if(!validateWorkshopCandidates())throw Error('placement preflight')
      return true
    }`)
  // Existing saves keep their original workshop positions. Assert the new
  // placement rules after regenerating scenery on the test fixture.
  // Test the actual decoration pass on the restored global maps, not just
  // a handcrafted candidate list. Hash selection must not consume RNG.
  run('globalThis.genRng=rngState;spawnCaveDecorations();globalThis.firstProps=JSON.stringify(caveDecorations.filter(p=>p.kind==="workshop"));spawnCaveDecorations()')
  assert.equal(run('assertWorkshops()'),true)
  assert.equal(run('rngState'),run('genRng'))
  assert.equal(run('JSON.stringify(caveDecorations.filter(p=>p.kind==="workshop"))'),run('firstProps'))
  run('rotateGeneratedWorld(1)')
  assert.equal(run('assertWorkshops()'),true)
  run('loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true})')
  assert.equal(run('assertWorkshops()'),true)
  console.log('PASS Workshop placement in existing Fortress/Ruins, rotation, save, deterministic decoration')
  for(const seed of [1729,2718,8086]){
    run(`(()=>{WORLD_SEED=${seed};rngState=WORLD_SEED;groundItems=[];enemies=[];caveSpoor=[];npcs=[];
      let result=null
      for(let attempt=0;attempt<WORLD_GEN_CONFIG.dungeons.dwarvenRuins.floorGenerationRetries&&!result;attempt++)
        result=createDwarvenRuinsFloor({x:Math.floor(MAP_W/2),y:Math.floor(MAP_H/2)},0,4,${seed!==2718});
      globalThis.testFloor=result})()`)
    assert.equal(run('!!testFloor'),true,'generated floor '+seed)
    assert.equal(run('workshopSites(testFloor,-4).length>0'),true,'safe workshop candidate '+seed)
    run('globalThis.originalGeometry=JSON.stringify(testFloor.map);globalThis.beforeSitesRng=rngState;workshopSites(testFloor,-4)')
    assert.equal(run('JSON.stringify(testFloor.map)'),run('originalGeometry'))
    assert.equal(run('rngState'),run('beforeSitesRng'))
  }
  console.log('PASS three fixed-seed procedural Ruins layouts: Workshop candidates without geometry/RNG changes')

  run(`loadGameFromObject(structuredClone(fixture),{isReplayInit:true});
    replayAnimationsDisabled=true;enemies=[];npcs=[];groundItems=[];occupied=new Set();
    currentZ=-3;currentCave=-1;map=deepLevels[1].map;undergroundDiscovered=deepLevels[1].discovered;
    globalThis.station=caveDecorations.find(p=>p.kind==='workshop'&&p.level===-3);
    globalThis.approach=DIRS8.map(([dx,dy])=>({x:station.x+dx,y:station.y+dy})).find(p=>isWalkableForPlayer(p.x,p.y));
    if(!approach)throw Error('workshop has no approach');
    player.x=approach.x;player.y=approach.y;player.race='human';player.hp=player.maxHp=1000;
    player.inventory=[createItem('shedSkin',{count:2}),createItem('waspWax',{count:2})];
    player.equip={weapon:null,armor:null,shield:null};player.curseDebuffs=[];player.poisonTurns=0;
    player.berryRegenTurns=0;player.wayfaring=ArtifactWayfaring.freshState();
    player.crafting=null;stopCameraAnimation();replayAnimationsDisabled=true;
    globalThis.materials=()=>[Campfires.count('shedSkin'),Campfires.count('waspWax')].join(',');
    globalThis.craftCount=()=>player.inventory.filter(i=>i.kind==='waterskin').length
    globalThis.craftStartTurn=turnCount;globalThis.origXp=player.xp`)
  assert.equal(run('isWalkableForPlayer(station.x,station.y)'),false,'Workshop tile is solid')
  assert.equal(run('isWalkable(station.x,station.y)'),false,'enemies cannot traverse Workshop')
  assert.equal(run("tileInspectInfo(station.x,station.y).html.includes('Dwarven Workshop')"),true)
  for(let i=0;i<4;i++){
    assert.equal(run("Crafting.perform(station,'waterskin')"),true)
    assert.equal(run('player.crafting.progress'),i+1)
    assert.equal(run('materials()'),'2,2')
    assert.equal(run('craftCount()'),0)
  }
  assert.equal(run('turnCount-craftStartTurn'),4)
  run(`globalThis.craftSave=structuredClone(buildSaveObject());loadGameFromObject(craftSave,{isReplayInit:true});
    replayAnimationsDisabled=true;station=caveDecorations.find(p=>p.kind==='workshop'&&p.level===-3)`)
  assert.equal(run('player.crafting.progress'),4)
  assert.equal(run("Crafting.perform(station,'waterskin')"),true)
  assert.equal(run('materials()'),'1,1')
  assert.equal(run('craftCount()'),1)
  assert.equal(run('player.crafting'),null)
  assert.equal(run('player.xp'),run('origXp'))
  assert.equal(run('turnCount-craftStartTurn'),5)
  // Damage still interrupts if ordinary healing restores the lost HP.
  run("enemyTurn=()=>{turnCount++;artifactLosePlayerHp(1);player.hp=1000};npcTurn=()=>{}")
  assert.equal(run("Crafting.perform(station,'waterskin')"),true)
  assert.equal(run('player.crafting'),null)
  assert.equal(run('materials()'),'1,1')
  run("enemyTurn=()=>{turnCount++;markPlayerPositionChanged()}")
  assert.equal(run("Crafting.perform(station,'waterskin')"),true)
  assert.equal(run('player.crafting'),null)
  assert.equal(run('materials()'),'1,1')
  run("enemyTurn=()=>{turnCount++};Crafting.perform(station,'waterskin');Crafting.cancel()")
  assert.equal(run('player.crafting'),null)
  assert.equal(run('materials()'),'1,1')
  run("player.inventory=player.inventory.filter(i=>i.kind!=='waspWax')")
  assert.equal(run("Crafting.perform(station,'waterskin')"),false)
  // Same coordinates on a different Z cannot use the workshop.
  run("currentZ=-4")
  assert.equal(run("Crafting.reachable(station)"),false)
  run("currentZ=-3;addInventoryItem('waspWax');player.inventory.push(...Array.from({length:30},()=>createItem('waterskin')))")
  for(let i=0;i<5;i++)assert.equal(run("Crafting.perform(station,'waterskin')"),true)
  assert.equal(run('craftCount()'),32)
  assert.equal(run('materials()'),'0,0')
  run("enemyTurn=realTurn;npcTurn=realNpcTurn")
  console.log('PASS five actual crafting turns, mid-job save, cancellation, damage, displacement, exact Z, unlimited pack')

  // Replay every work turn, a cancelled attempt, and the completed craft.
  run(`player.inventory=[createItem('shedSkin'),createItem('waspWax')];player.crafting=null;
    replayRecording=false;replayAnimationsDisabled=true;stopCameraAnimation();startReplayRecording()
    globalThis.craftState=()=>JSON.stringify({turn:turnCount,job:player.crafting,inv:player.inventory,xy:[player.x,player.y,currentZ]})`)
  assert.equal(run("Crafting.perform(station,'waterskin')"),true)
  assert.equal(run('Crafting.cancel()'),true)
  for(let i=0;i<5;i++) assert.equal(run("Crafting.perform(station,'waterskin')"),true)
  run(`globalThis.record=structuredClone(replayData);globalThis.expected=craftState();
    replayRecording=false;loadGameFromObject(record.initialState,{isReplayInit:true});
    activeReplay=record;replayPlaying=true;replaySimulationMode=true;replayAnimationsDisabled=true;replayRngIndex=0`)
  for(const action of context.record.actions){context.action=action;await run('runReplayAction(action)')}
  assert.equal(run('craftState()'),run('expected'))
  assert.equal(run('replayRngIndex'),context.record.rng.length)
  run('replayPlaying=false;replaySimulationMode=false;activeReplay=null;replayRecording=false')

  // Wasp's normal loot roll, distinct nonstackable containers, and finite stock.
  run(`currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;enemies=[];npcs=[];groundItems=[];
    for(let y=38;y<=42;y++)for(let x=38;x<=42;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))}
    player.inventory=[];player.gold=2000;merchantStock=[];initializeMerchantFiniteItems();ensureMerchantStock()`)
  assert.equal(run("merchantStock.filter(i=>i.kind==='waterskin').length"),1)
  assert.equal(run("itemBuyValue(merchantStock.find(i=>i.kind==='waterskin'))"),500)
  run("buyItem(merchantStock.find(i=>i.kind==='waterskin'));ensureMerchantStock()")
  assert.equal(run("merchantStock.some(i=>i.kind==='waterskin')"),false)
  assert.equal(run('player.gold'),1500)
  assert.equal(run("itemSellValue(player.inventory[0])"),50)
  assert.equal(run("ENEMY_TEMPLATE_BY_NAME.Wasp.lootTable[0].chance"),.5)
  assert.equal(run("ENEMY_TEMPLATE_BY_NAME.Wasp.lootTable[0].count"),1)
  assert.equal(run("itemSellValue(createItem('waspWax'))"),10)
  run("addInventoryItem('waspWax');addInventoryItem('waspWax');addInventoryItem('waterskin');consolidateConsumableStacks()")
  assert.equal(run("player.inventory.find(i=>i.kind==='waspWax').count"),2)
  assert.equal(run("player.inventory.filter(i=>i.kind==='waterskin').length"),2)

  // The real enemy loot resolver must add exactly one wax at 49.99%,
  // and no wax at 50%; trap deaths must leave it on the death tile.
  run(`globalThis.wasp={...ENEMY_TEMPLATE_BY_NAME.Wasp,name:'Wasp',baseName:'Wasp',
    x:42,y:40,level:0,levelKind:'surface',alive:false,hp:0,maxHp:10};
    rng=()=>.4999;lootFromEnemy(wasp,false)`)
  assert.equal(run("Campfires.count('waspWax')"),3)
  run("rng=()=>.5;lootFromEnemy(wasp,false)")
  assert.equal(run("Campfires.count('waspWax')"),3)
  run("rng=()=>.4999;lootFromEnemy(wasp,true);rng=realRng")
  assert.equal(run("groundItems.some(g=>g.x===42&&g.y===40&&g.level===0&&g.item?.kind==='waspWax'&&g.item.count===1)"),true)
  run("groundItems=[]")

  // Deterministic invalid actions don't advance time, RNG or portions.
  run(`player.inventory=player.inventory.filter(i=>i.kind==='waterskin');
    globalThis.first=player.inventory[0];globalThis.second=player.inventory[1];
    map[40][41]='water';map[39][40]='frozenriver';globalThis.noFillTurn=turnCount;globalThis.noFillRng=rngState`)
  assert.equal(run('Waterskins.fill(0)'),false)
  assert.equal(run('turnCount'),run('noFillTurn'))
  assert.equal(run('rngState'),run('noFillRng'))
  run("map[40][40]='river';map[40][41]='grass';player.race='human';player.berryRegenTurns=0;player.hp=100;stopCameraAnimation()")
  assert.equal(run('Waterskins.fill(0)'),true)
  assert.equal(run('first.portions'),5)
  assert.equal(run('second.portions'),0)
  assert.equal(run('Waterskins.fill(0)'),false)
  assert.equal(run('artifactDisplayName(first)'),'Waterskin (Water)')
  assert.equal(run('specificItemIconPath(first)'),'img/icons/waterskinWater.svg')
  assert.equal(run("isStackableKind('waterskin')"),false)
  run("player.berryRegenTurns=299")
  assert.equal(run('Waterskins.drink(0)'),true)
  assert.equal(run('player.berryRegenTurns'),398)
  assert.equal(run('first.portions'),4)
  run("player.berryRegenTurns=300;globalThis.beforeFull=turnCount")
  assert.equal(run('Waterskins.drink(0)'),false)
  assert.equal(run('turnCount'),run('beforeFull'))
  assert.equal(run('first.portions'),4)
  run("player.race='wyrdling';player.berryRegenTurns=0")
  assert.equal(run('Waterskins.drink(0)'),true)
  assert.equal(run('player.berryRegenTurns'),124)
  run("player.race='troll';player.berryRegenTurns=0")
  assert.equal(run('Waterskins.drink(0)'),true)
  assert.equal(run('player.berryRegenTurns'),0)
  run('player.race="human";player.berryRegenTurns=0')
  assert.equal(run('Waterskins.drink(0)'),true)
  run('player.berryRegenTurns=0')
  assert.equal(run('Waterskins.drink(0)'),true)
  assert.equal(run('first.liquid'),'empty')
  assert.equal(run('first.portions'),0)
  run("player.race='human';player.inventory.push(makeArtifactTrinket('Spoon',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,'feast'));groundItems=[{kind:'campfire',x:41,y:40,level:0,burnUntil:turnCount+100}]")
  assert.equal(run('Waterskins.fill(1)'),true)
  run('player.berryRegenTurns=0')
  assert.equal(run('Waterskins.drink(1)'),true)
  assert.equal(run('player.berryRegenTurns'),99,'Feast excludes water')
  run("map[40][40]='grass';globalThis.preRest=player.berryRegenTurns;player.hp=50;Campfires.perform(groundItems[0],'rest')")
  assert.equal(run('player.berryRegenTurns<preRest-1'),true,'water uses same accelerated food timer')
  assert.equal(run('Waterskins.empty(1)'),true)
  assert.equal(run('second.portions'),0)
  assert.equal(run('Waterskins.empty(1)'),false)
  // Off-floor river source cannot fill; partially used incompatible liquid cannot mix.
  run("groundItems=[];map[40][40]='river';second.liquid='ale';second.portions=1")
  assert.equal(run('Waterskins.fill(1)'),false)
  assert.equal(run('Waterskins.empty(1)'),true)
  console.log('PASS water source, portions, pricing, 299/300 cap, racial rules, Feast and accelerated rest')

  // Two separate skins, save and replay; each identity remains stable.
  run(`player.inventory=player.inventory.filter(i=>i.kind==='waterskin');player.berryRegenTurns=0;
    player.race='human';replayRecording=false;replayAnimationsDisabled=true;stopCameraAnimation();startReplayRecording()
    globalThis.skinState=()=>JSON.stringify({turn:turnCount,regen:player.berryRegenTurns,
      skins:player.inventory.filter(i=>i.kind==='waterskin').map(i=>[i.replayId,i.liquid,i.portions])})`)
  assert.equal(run("Waterskins.canFill(createItem('waspWax'))"),false,'only real Waterskins accept Fill')
  run('lootSkeletonOrForage()')
  assert.equal(run('player.inventory[0].portions'),5,'Forage fills the first available Waterskin from river')
  assert.equal(run("replayData.actions.at(-1).type"),'useItem','Forage fills with one replayable action')
  assert.equal(await run("ITEM_ACTION_HANDLERS.fillWaterskin(1)"),true)
  assert.equal(await run("ITEM_ACTION_HANDLERS.drinkWaterskin(1)"),true)
  assert.equal(await run("ITEM_ACTION_HANDLERS.emptyWaterskin(0)"),true)
  run(`globalThis.waterRecord=structuredClone(replayData);globalThis.expectedWater=skinState();
    replayRecording=false;loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true})`)
  assert.equal(run('skinState()'),run('expectedWater'))
  run(`loadGameFromObject(waterRecord.initialState,{isReplayInit:true});
    activeReplay=waterRecord;replayPlaying=true;replaySimulationMode=true;replayAnimationsDisabled=true;replayRngIndex=0`)
  for(const action of context.waterRecord.actions){context.action=action;await run('runReplayAction(action)')}
  assert.equal(run('skinState()'),run('expectedWater'))
  assert.equal(run('replayRngIndex'),context.waterRecord.rng.length)
  run(`replayPlaying=false;replaySimulationMode=false;activeReplay=null;replayRecording=false;
    map[40][40]='grass';groundItems=[];player.inventory=player.inventory.filter(i=>i.kind==='waterskin');
    globalThis.filled=player.inventory.find(i=>i.portions===4);
    globalThis.filledId=filled.replayId;globalThis.beforeTrade=player.gold;
    dropInventoryItem(player.inventory.indexOf(filled))`)
  assert.equal(run("groundItems.some(g=>g.item?.replayId===filledId&&g.item.liquid==='water'&&g.item.portions===4)"),true)
  run("lootSkeletonOrForage();globalThis.recovered=player.inventory.find(i=>i.replayId===filledId)")
  assert.equal(run('recovered.portions'),4)
  run("sellItem(player.inventory.indexOf(recovered))")
  assert.equal(run('player.gold-beforeTrade'),50)
  assert.equal(run("merchantStock.some(i=>i.replayId===filledId&&i.liquid==='water'&&i.portions===4)"),true)
  run("buyItem(merchantStock.find(i=>i.replayId===filledId))")
  assert.equal(run("player.inventory.some(i=>i.replayId===filledId&&i.liquid==='water'&&i.portions===4)"),true)
  console.log('PASS deterministic crafting and two independent waterskin replay identities, drop, pickup and buyback')
})().catch(e=>{console.error(e);process.exitCode=1})
