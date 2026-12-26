'use strict'
const assert=require('node:assert/strict')
const {run,context}=require('./helpers/node-game-runtime.cjs')
context.fixture=require('./saves/Tester_start.json')
;(async()=>{
  await run('loadContent()')
  run(`loadGameFromObject(structuredClone(fixture),{isReplayInit:true});
    log=()=>{};renderInventory=()=>{};renderTrade=()=>{};replayAnimationsDisabled=true;
    replayRecording=false;replayPlaying=false;replaySimulationMode=false;
    globalThis.realRng=rng;globalThis.realTurn=enemyTurn;globalThis.realNpc=npcTurn;
    globalThis.gem=()=>makeArtifactTrinket('Goblet',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,'drunken_courage');
    globalThis.barrels=()=>caveDecorations.filter(Waterskins.isBarrel);
    globalThis.snapshot=()=>JSON.stringify({turn:turnCount,drunk:player.drunkTurns,mode:player.drunkMode,
      skins:player.inventory.filter(Waterskins.isSkin).map(i=>[i.replayId,i.liquid,i.portions]),
      barrels:barrels().map(p=>[p.level,p.x,p.y,p.alePortions]),position:[currentZ,player.x,player.y]})`)
  assert.equal(run("ARTIFACT_ABILITIES.abilities.drunken_courage.enabled"),true)
  assert.equal(run("artifactRule('drunken_courage','priceBonus')"),100)
  assert.equal(run('barrels().length'),10)
  assert.equal(run('barrels().every(p=>p.alePortions===5)'),true,'the older fixture retains its saved stock')
  assert.equal(run("caveDecorationRenderVisual({kind:'alcohol-barrel',alePortions:10}).quarterTurns || 0"),0,
    'a full ale barrel renders upright')
  assert.equal(run("caveDecorationRenderVisual({kind:'alcohol-barrel',alePortions:1}).quarterTurns || 0"),0,
    'a partially used ale barrel renders upright')
  assert.equal(run("caveDecorationRenderVisual({kind:'alcohol-barrel',alePortions:0}).quarterTurns"),1,
    'only an empty ale barrel rotates onto its side')
  run('globalThis.beforeRng=rngState;spawnCaveDecorations();globalThis.generated=JSON.stringify(barrels());spawnCaveDecorations()')
  assert.equal(run('JSON.stringify(barrels())'),run('generated'))
  assert.equal(run('rngState'),run('beforeRng'))
  assert.equal(run('barrels().every(p=>p.alePortions===10 && deepLevels[-p.level-2].map[p.y][p.x]==="marble")'),true)
  assert.equal(run("barrels().every(p=>['dwarvenFort','dwarvenRuins'].includes(deepLevels[-p.level-2].kind))"),true)
  console.log('PASS existing deterministic barrel generation and ten-portion stock')
  run(`currentZ=-3;currentCave=-1;map=deepLevels[1].map;undergroundDiscovered=deepLevels[1].discovered;
    enemies=[];npcs=[];groundItems=[];occupied=new Set();
    globalThis.barrel=barrels().find(p=>p.level===-3);globalThis.approach=DIRS8.map(([dx,dy])=>({x:barrel.x+dx,y:barrel.y+dy})).find(p=>isWalkableForPlayer(p.x,p.y));
    player.x=approach.x;player.y=approach.y;
    player.race='human';player.hp=player.maxHp=1000;player.poisonTurns=0;
    player.inventory=[createItem('waterskin'),createItem('waterskin'),createItem('waterskin')];
    player.equip={weapon:null,armor:null,shield:null};player.berryRegenTurns=302;
    player.curseDebuffs=[];player.confusionTurns=0;player.confusionSourceId=null;
    stopCameraAnimation();replayAnimationsDisabled=true;globalThis.originalTurn=turnCount;
    startReplayRecording()`)
  assert.equal(run('isWalkableForPlayer(barrel.x,barrel.y)'),false)
  assert.equal(run('isWalkable(barrel.x,barrel.y)'),false)
  assert.equal(run("tileInspectInfo(barrel.x,barrel.y).html.includes('Dwarven Ale Barrel')"),true)
  assert.equal(run("describeSurroundings.call(null)"),undefined)
  assert.equal(await run("ITEM_ACTION_HANDLERS.fillWaterskin(0)"),true)
  assert.equal(run('barrel.alePortions'),5)
  assert.equal(run('player.inventory[0].portions'),5)
  assert.equal(run('turnCount-originalTurn'),1)
  run('lootSkeletonOrForage()')
  assert.equal(run("replayData.actions.at(-1).type"),'useItem')
  assert.equal(run('barrel.alePortions'),0)
  assert.equal(run('player.inventory[1].portions'),5)
  run('globalThis.invalidTurn=turnCount;globalThis.invalidRng=rngState')
  assert.equal(await run("ITEM_ACTION_HANDLERS.fillWaterskin(2)"),false)
  assert.equal(run('turnCount'),run('invalidTurn'))
  assert.equal(run('rngState'),run('invalidRng'))
  assert.equal(run("artifactDisplayName(player.inventory[0])"),'Dwarven Ale')
  assert.equal(run("specificItemIconPath(player.inventory[0])"),'img/icons/waterskinAle.svg')
  // With sufficient food already in the timer, ale is still drinkable and
  // only the ordinary world turn changes the regeneration timer.
  assert.equal(run('player.berryRegenTurns'),300)
  assert.equal(await run("ITEM_ACTION_HANDLERS.drinkWaterskin(0)"),true)
  assert.equal(run('player.drunkTurns'),24)
  assert.equal(run('player.drunkMode'),'unsteady')
  assert.equal(run('player.berryRegenTurns'),299)
  assert.equal(run('player.inventory[0].portions'),4)
  assert.equal(run("activePlayerStatuses().some(s=>s.id==='drunk'&&s.counter==='24t')"),true)
  assert.equal(await run("ITEM_ACTION_HANDLERS.drinkWaterskin(1)"),true)
  assert.equal(run('player.drunkTurns'),48)
  assert.equal(await run("ITEM_ACTION_HANDLERS.emptyWaterskin(1)"),true)
  assert.equal(run('barrel.alePortions'),0)
  run(`globalThis.record=structuredClone(replayData);globalThis.expected=snapshot();
    replayRecording=false;loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true})`)
  assert.equal(run('snapshot()'),run('expected'))
  run(`loadGameFromObject(record.initialState,{isReplayInit:true});activeReplay=record;
    replayPlaying=true;replaySimulationMode=true;replayAnimationsDisabled=true;replayRngIndex=0`)
  for(const action of context.record.actions){context.action=action;await run('runReplayAction(action)')}
  assert.equal(run('snapshot()'),run('expected'))
  assert.equal(run('replayRngIndex'),context.record.rng.length)
  run('replayPlaying=false;replaySimulationMode=false;activeReplay=null;replayRecording=false')
  console.log('PASS finite shared stock, independent containers, invalid actions, save/load and replay')
  // Partial top-up and cross-floor prevention use the actual decoration list.
  run(`globalThis.other=barrels().filter(p=>p.level===-3)[1];globalThis.otherApproach=DIRS8.map(([dx,dy])=>({x:other.x+dx,y:other.y+dy})).find(p=>isWalkableForPlayer(p.x,p.y));
    player.x=otherApproach.x;player.y=otherApproach.y;
    globalThis.skin=player.inventory[0];globalThis.oldPortions=skin.portions;
    currentZ=-4;map=deepLevels[2].map`)
  assert.equal(run("Waterskins.canFill(skin)"),false)
  run('currentZ=-3;map=deepLevels[1].map')
  assert.equal(run('Waterskins.fill(0)'),true)
  assert.equal(run('skin.portions'),5)
  assert.equal(run('other.alePortions'),9)
  run("player.inventory[1].liquid='water';player.inventory[1].portions=1")
  assert.equal(run('Waterskins.fill(1)'),false)
  assert.equal(run('other.alePortions'),9)
  // Courage is decided at the moment of drinking, not by ownership later.
  run(`globalThis.baseAtk=playerAtk();globalThis.permanentAtk=playerAtk(true);
    player.inventory.push({...gem(),identified:false},gem());
    globalThis.statusBefore=player.drunkTurns`)
  assert.equal(run('Waterskins.unsteady()'),true)
  assert.equal(run('playerAtk()'),run('baseAtk'))
  assert.equal(run('Waterskins.drink(0)'),true)
  assert.equal(run('player.drunkTurns'),run('statusBefore')+24)
  assert.equal(run('player.drunkMode'),'courage')
  assert.equal(run('playerAtk()'),run('baseAtk')+2)
  assert.equal(run('playerAtk(true)'),run('permanentAtk'))
  assert.equal(run('Waterskins.adjustMiss(.2)'),.35)
  assert.equal(run('Waterskins.adjustMiss(.95)'),1)
  assert.ok(Math.abs(run('Waterskins.adjustMiss(-.05)')-.10)<1e-9)
  run("player.inventory=player.inventory.filter(i=>i.abilityId!=='drunken_courage')")
  assert.equal(run('Waterskins.courageous()'),true)
  assert.equal(run('playerAtk()'),run('baseAtk')+2)
  assert.equal(run('Waterskins.drink(0)'),true)
  assert.equal(run('Waterskins.unsteady()'),true)
  assert.equal(run('playerAtk()'),run('baseAtk'))
  console.log('PASS stacking duration, latest drink mode, passive unidentified, loss of source, effective stat and clamp')

  // Natural Confusion and drunkenness share one roll. Banshee death does not
  // end drunkenness; rooting and intentional melee attacks bypass redirection.
  run(`currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;
    for(let y=38;y<=42;y++)for(let x=38;x<=42;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))}
    player.rootTurns=0;enemies=[];npcs=[];
    player.confusionTurns=5;player.confusionSourceId='banshee';
    globalThis.draws=0;rng=()=>{draws++;return .4}`)
  assert.equal(run('JSON.stringify(confusionDirection(1,0))'),'{"dx":1,"dy":0}')
  assert.equal(run('draws'),1)
  run("draws=0;rng=()=>{draws++;return .3999}")
  assert.notEqual(run('JSON.stringify(confusionDirection(1,0))'),'{"dx":1,"dy":0}')
  assert.equal(run('draws'),2,'one chance and one destination draw')
  run("clearBansheeConfusion({id:'banshee'})")
  assert.equal(run('player.confusionTurns'),0)
  assert.equal(run('Waterskins.unsteady()'),true)
  run('draws=0;player.rootTurns=1;confusionDirection(1,0)')
  assert.equal(run('draws'),0)
  run('player.rootTurns=0;enemies=[{alive:true,x:41,y:40,level:0}];confusionDirection(1,0)')
  assert.equal(run('draws'),0)
  run('enemies=[];player.drunkMode="courage";confusionDirection(1,0)')
  assert.equal(run('draws'),0)
  run('player.confusionTurns=2;confusionDirection(1,0)')
  assert.equal(run('draws'),2,'natural confusion still redirects with Courage')
  run(`player.confusionTurns=0;rng=realRng;player.drunkTurns=1;player.drunkMode='courage';
    enemyTurn();npcTurn()`)
  assert.equal(run('player.drunkTurns'),0)
  assert.equal(run('player.drunkMode'),null)
  run("player.drunkTurns=20;player.drunkMode='unsteady';player.poisonTurns=0;player.rootTurns=0;player.gazeTurns=0;player.mummyCurseTurns=0;player.weakenTurns=0;player.slowTurns=0;player.curseDebuffs=[];cureStrangePotionDebuff()")
  assert.equal(run('player.drunkTurns'),0)
  run("player.drunkTurns=20;player.drunkMode='courage';tryTempleHeal()")
  assert.equal(run('player.drunkMode'),null)
  console.log('PASS single confusion roll, rooting, intentional attack, source death, expiry and cleansing')

  // Exercise ordinary melee and bow attack resolution rather than testing
  // the accuracy helper alone. Capture the exact probability passed to Omens.
  run(`player.hp=1000;player.baseSpd=8;player.race='human';player.inventory=[];
    player.equip={weapon:null,armor:null,shield:null};player.drunkTurns=20;player.drunkMode='courage';
    enemies=[];occupied=new Set();npcs=[];groundItems=[];replayAnimationsDisabled=true;
    globalThis.target=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,name:'Goblin',baseName:'Goblin',
      x:41,y:40,level:0,levelKind:'surface',alive:true,hp:1000,maxHp:1000,equipment:null});
    globalThis.chances=[];globalThis.originalMiss=ArtifactOmens.playerMiss;
    ArtifactOmens.playerMiss=p=>{chances.push(p);return true}
    enemyTurn=()=>{turnCount++};npcTurn=()=>{};rng=()=>.99`)
  await run("playerAttackEnemy(target,null,{single:true})")
  assert.ok(Math.abs(run('chances[0]')-run('Waterskins.adjustMiss(Math.max(0,missChance(playerSpd(),enemySpd(target))-oneHandedMissReduction()))'))<1e-9)
  run(`player.equip.weapon=makeBowItem('Short Bow');player.inventory=[createItem('arrows',{count:3})];
    target.x=43;target.y=40;undergroundDiscovered=undergroundDiscoveredL1;chances=[]`)
  assert.equal(run('shootEnemy(target)'),true)
  assert.ok(Math.abs(run('chances[0]')-run('Waterskins.adjustMiss(marksmanshipMissChance(missChance(playerSpd(),enemySpd(target))))'))<1e-9)
  run("Waterskins.clearDrunk();chances=[]")
  assert.equal(run('shootEnemy(target)'),true)
  assert.ok(Math.abs(run('chances[0]')-run('marksmanshipMissChance(missChance(playerSpd(),enemySpd(target)))'))<1e-9)
  run('ArtifactOmens.playerMiss=originalMiss;enemyTurn=realTurn;npcTurn=realNpc;rng=realRng')
  console.log('PASS ordinary melee and bow accuracy hooks with inactive control case')
  // Real movement and dropping the Courage trinket must replay exactly,
  // including the change from Courage to unsteady when drinking again.
  run(`player.inventory=[createItem('waterskin',{liquid:'ale',portions:2}),{...gem(),identified:false}];
    player.equip={weapon:null,armor:null,shield:null};player.x=40;player.y=40;
    player.hp=player.maxHp=1000;player.confusionTurns=0;player.berryRegenTurns=0;
    player.curseDebuffs=[];enemies=[];groundItems=[];npcs=[];occupied=new Set();
    for(let y=36;y<=44;y++)for(let x=36;x<=44;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))}
    replayRecording=false;replayAnimationsDisabled=true;stopCameraAnimation();startReplayRecording()`)
  assert.equal(await run("ITEM_ACTION_HANDLERS.drinkWaterskin(0)"),true)
  assert.equal(run('player.drunkMode'),'courage')
  await run('tryMove(1,0,false,false)')
  assert.equal(run('player.x'),41)
  await run('ITEM_ACTION_HANDLERS.dropItem(1)')
  assert.equal(run('Waterskins.courageous()'),true)
  assert.equal(run("playerHasArtifactAbility('drunken_courage')"),false)
  assert.equal(await run("ITEM_ACTION_HANDLERS.drinkWaterskin(0)"),true)
  assert.equal(run('player.drunkMode'),'unsteady')
  await run('tryMove(1,0,false,false)')
  run(`globalThis.courageRecord=structuredClone(replayData);globalThis.courageExpected=snapshot();
    replayRecording=false;loadGameFromObject(courageRecord.initialState,{isReplayInit:true});
    activeReplay=courageRecord;replayPlaying=true;replaySimulationMode=true;replayAnimationsDisabled=true;replayRngIndex=0`)
  for(const action of context.courageRecord.actions){context.action=action;await run('runReplayAction(action)')}
  assert.equal(run('snapshot()'),run('courageExpected'))
  assert.equal(run('replayRngIndex'),context.courageRecord.rng.length)
  assert.equal(run("playerHasArtifactAbility('drunken_courage')"),false)
  run('activeReplay=null;replayPlaying=false;replaySimulationMode=false;replayRecording=false')
  console.log('PASS Courage drinking, movement, dropping the source and switching mode in replay')
  // Corrupt saved fields must not be silently accepted.
  run('globalThis.bad=structuredClone(buildSaveObject());bad.player.drunkTurns=5;bad.player.drunkMode=null')
  assert.throws(()=>run('Waterskins.validateSaved(bad)'),/Invalid saved Drunk/)
  run("bad.player.drunkTurns=0;bad.caveDecorations.find(Waterskins.isBarrel).alePortions=11")
  assert.throws(()=>run('Waterskins.validateSaved(bad)'),/Invalid saved alcohol barrel/)
})().catch(e=>{console.error(e);process.exitCode=1})
