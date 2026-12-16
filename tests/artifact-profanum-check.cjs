'use strict'
const assert = require('node:assert/strict')
const {run, context} = require('./helpers/node-game-runtime.cjs')
context.fixture = require('./saves/Tester_start.json')

;(async () => {
  await run('loadContent()')
  run(`loadGameFromObject(structuredClone(fixture),{isReplayInit:true});
    replayRecording=false;replayPlaying=false;replayAnimationsDisabled=true;
    log=()=>{}; player.inventory=[];player.equip={weapon:null,armor:null,shield:null};
    player.wayfaring=ArtifactWayfaring.freshState();turnCount=100;
    globalThis.originalRng=rng;globalThis.gem=id=>makeArtifactTrinket('Spoon',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,id)`)
  assert.deepEqual(JSON.parse(run("JSON.stringify(ARTIFACT_ABILITIES.domains.profanum)")),
    ['tripwire','false_alarm','arrow_catcher','feast','drunken_courage','playing_dead','impersonation','chameleon',
      'grease','kleptomania','leaky_quiver','sleep','unbuckle','mischief','juggler'])
  assert.equal(run("Object.values(ARTIFACT_ABILITIES.baseDomains).filter(d=>d.includes('profanum')).length"),40)
  assert.equal(run(`Object.entries(ARTIFACT_ABILITIES.baseDomains).filter(([,d])=>d.includes('profanum'))
    .every(([noun])=>ARTIFACT_NOUNS.includes(noun)&&[1,2,3,4,5].every(tier=>
      ARTIFACT_ABILITIES.domains.profanum.every(id=>artifactAbilityPool({kind:'artifact',artifactSlot:'trinket',noun,tier}).includes(id))))`),true)
  assert.equal(run("artifactAbilityPool({kind:'artifact',artifactSlot:'weapon',base:'Club'}).includes('arrow_catcher')"),false)
  assert.equal(run("artifactRule('trailblazer','priceBonus')"),100)
  assert.equal(run("artifactRule('resonance','priceBonus')"),100)
  assert.equal(run("artifactRule('burst_bending','priceBonus')"),150)
  assert.equal(run("artifactRule('aftershock','priceBonus')"),200)

  run(`globalThis.draws=0; rng=()=>{draws++;return .249999};
    player.inventory=[{...gem('arrow_catcher'),identified:false},{...gem('arrow_catcher'),identified:false}]`)
  assert.equal(run("ArtifactProfanum.catchArrow('stone')"),false)
  assert.equal(run("ArtifactProfanum.catchArrow('arrow',{})"),false)
  assert.equal(run('draws'),0)
  assert.equal(run("ArtifactProfanum.catchArrow('arrow')"),true)
  assert.equal(run("player.inventory.find(i=>i.kind==='arrows').count"),1)
  assert.equal(run('draws'),1)
  run('rng=()=>.25')
  assert.equal(run("ArtifactProfanum.catchArrow('arrow')"),false)
  run('player.inventory=[];rng=()=>{throw Error("unexpected RNG")}')
  assert.equal(run("ArtifactProfanum.catchArrow('arrow')"),false)

  // Exercise the normal projectile resolver as well as the passive hook.
  run(`currentZ=0;map=surfaceMap;player.x=40;player.y=40;player.hp=1000;player.maxHp=1000;
    spawnPoint={x:120,y:120};enemies=[];npcs=[];groundItems=[];occupied=new Set();
    for(let x=40;x<=43;x++){map[40][x]='grass';grasslandTrees.delete(keyXY(x,40))}
    player.inventory=[{...gem('arrow_catcher'),identified:false}];
    player.baseSpd=100;player.invisibleTurns=0;
    rng=()=>.5; globalThis.shooter=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Skeleton,name:'Skeleton',
      baseName:'Skeleton',level:0,levelKind:'surface',x:43,y:40,hp:100,maxHp:100,alive:true,
      shooterAbility:'shooterArrows',shotsRemaining:2,shooterMode:'ranged'});
    rng=()=>0; enemyRangedAttackPlayer(shooter,clearProjectilePath(shooter))`)
  assert.equal(run('shooter.shotsRemaining'),1)
  assert.equal(run("player.inventory.find(i=>i.kind==='arrows')?.count"),1)
  assert.equal(run('player.hp'),1000)

  // Feast shares food duration, racial rules and the existing rest rate.
  run(`enemies=[];occupied=new Set();player.race='human';player.maxHp=200;player.hp=20;
    player.inventory=[{...gem('feast'),identified:false},gem('feast')];
    groundItems=[{kind:'campfire',x:41,y:40,level:0,burnUntil:turnCount+100}];
    player.berryRegenTurns=0;player.baseSpd=3;`)
  assert.equal(run("Campfires.foodRecovery('roastedMeat')"),24)
  assert.equal(run("ArtifactProfanum.feastRecovery('ediblemushroom',10)"),10)
  assert.equal(run("ArtifactProfanum.feastRecovery('waterskin',100)"),100)
  run("applyBerryRegeneration('berries')")
  assert.equal(run('player.berryRegenTurns'),150)
  run("player.race='wyrdling';player.berryRegenTurns=0;applyBerryRegeneration('fish')")
  assert.equal(run('player.berryRegenTurns'),188)
  run("player.race='troll';player.berryRegenTurns=0;applyBerryRegeneration('fish')")
  assert.equal(run('player.berryRegenTurns'),0)
  assert.equal(run("Campfires.foodRecovery('roastedMeat')"),24)
  run("player.race='human';groundItems[0].burnUntil=turnCount")
  assert.equal(run("Campfires.foodRecovery('roastedMeat')"),16)
  run("groundItems[0].kind='dwarvenstove';groundItems[0].burnUntil=turnCount+10;addInventoryItem('roastedMeat');player.berryRegenTurns=0")
  assert.equal(run("Campfires.eat(player.inventory.findIndex(i=>i.kind==='roastedMeat'))"),true)
  assert.equal(run('player.berryRegenTurns'),119)
  run("player.inventory=[]")
  assert.equal(run('player.berryRegenTurns'),119,'food remains after losing the source')
  run('globalThis.mealHp=player.hp;for(let i=0;i<4;i++) Campfires.perform(groundItems[0],"rest")')
  assert.equal(run('player.hp-mealHp'),24)
  assert.equal(run('player.berryRegenTurns'),0)

  // Exhaust both kinds of shooter, exclude large boulders and preserve exact
  // ground ammunition and the existing cooldown through save/load.
  run(`currentZ=0;map=surfaceMap;player.x=40;player.y=40;player.hp=1000;
    player.inventory=[gem('leaky_quiver')];player.wayfaring=ArtifactWayfaring.freshState();
    enemies=[];groundItems=[];occupied=new Set();turnCount=100;
    for(let y=34;y<=46;y++)for(let x=34;x<=46;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))}
    rng=()=>.9;
    globalThis.makeShooter=(name,x,y,ability,shots)=>addEnemy({...ENEMY_TEMPLATE_BY_NAME[name],name,baseName:name,
      x,y,level:0,levelKind:'surface',alive:true,hp:100,maxHp:100,shooterAbility:ability,shotsRemaining:shots,shooterMode:'ranged'});
    globalThis.archer=makeShooter('Skeleton',43,40,'shooterArrows',7);
    globalThis.stones=makeShooter('Goblin',40,43,'shooterStones',4);
    globalThis.boulders=makeShooter('Cyclops',37,40,'shooterBigStones',5);
    globalThis.far=makeShooter('Skeleton',46,40,'shooterArrows',8);
    globalThis.hidden=makeShooter('Skeleton',40,37,'shooterArrows',6);hidden.wallAmbushHidden=true;
    globalThis.blocked=makeShooter('Skeleton',43,43,'shooterArrows',3);map[42][42]='mountain';
    player.inventory[0].identified=false;
    globalThis.originalTurn=enemyTurn;globalThis.originalNpc=npcTurn;
    enemyTurn=()=>{turnCount++};npcTurn=()=>{};`)
  assert.equal(run('ArtifactProfanum.activate(0)'),false)
  assert.equal(run('turnCount'),100)
  run('player.inventory[0].identified=true')
  assert.equal(run('ArtifactProfanum.activate(0)'),true)
  assert.equal(run('turnCount'),101)
  assert.equal(run('archer.shotsRemaining'),0)
  assert.equal(run('stones.shotsRemaining'),0)
  assert.equal(run("archer.shooterMode"),'melee')
  assert.equal(run('archer.artifactRangedDisarmed'),false)
  assert.equal(run('boulders.shotsRemaining'),5)
  assert.equal(run('far.shotsRemaining'),8)
  assert.equal(run('hidden.shotsRemaining'),6)
  assert.equal(run('blocked.shotsRemaining'),3)
  assert.equal(run("groundItems.find(g=>g.item?.kind==='arrows').item.count"),7)
  assert.equal(run('ArtifactWayfaring.cooldownRemaining("leaky_quiver")'),299)
  assert.equal(run('ArtifactProfanum.activate(0)'),false)
  run('enemyTurn=originalTurn;npcTurn=originalNpc')
  run(`globalThis.archerId=archer.id;globalThis.saved=structuredClone(buildSaveObject());
    loadGameFromObject(saved,{isReplayInit:true});globalThis.archer=enemies.find(e=>e.id===archerId)`)
  assert.equal(run('archer.shotsRemaining'),0)
  assert.equal(run('ArtifactWayfaring.cooldownRemaining("leaky_quiver")'),299)
  assert.equal(run("groundItems.find(g=>g.item?.kind==='arrows').item.count"),7)
  // A later death cannot duplicate the previously spilled ammunition.
  run("player.inventory=[];rng=()=>.999;lootFromEnemy(archer,true)")
  assert.equal(run("groundItems.filter(g=>g.item?.kind==='arrows').reduce((sum,g)=>sum+g.item.count,0)"),7)

  // Record a fresh activation through the actual inventory action and replay.
  run(`player.inventory=[gem('leaky_quiver')];player.wayfaring=ArtifactWayfaring.freshState();
    enemies=[];groundItems=[];occupied=new Set();
    rng=originalRng;player.invisibleTurns=0;player.godMode=false;
    globalThis.replayArcher=makeShooter('Skeleton',43,40,'shooterArrows',7);
    startReplayRecording();
    globalThis.snapshot=()=>JSON.stringify({turn:turnCount,
      ammo:enemies.map(e=>[e.id,e.shotsRemaining,e.shooterMode,e.x,e.y]),
      loot:groundItems.filter(g=>g.item?.kind==='arrows'),
      cooldown:ArtifactWayfaring.cooldownRemaining('leaky_quiver')})`)
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(0)"),true)
  run(`globalThis.record=structuredClone(replayData);globalThis.expected=snapshot();
    replayRecording=false;loadGameFromObject(record.initialState,{isReplayInit:true});
    activeReplay=record;replayPlaying=true;replaySimulationMode=true;replayRngIndex=0`)
  for(const action of context.record.actions){context.action=action;await run('runReplayAction(action)')}
  assert.equal(run('snapshot()'),run('expected'))
  assert.equal(run('replayRngIndex'),context.record.rng.length)
  run('replayPlaying=false;replaySimulationMode=false;activeReplay=null;replayRecording=false')

  run(`player.inventory=[gem('juggler'),{kind:'weapon',name:'Dagger',base:'Dagger'},
    createItem('berries'),{kind:'weapon',name:'Mace',base:'Mace'}];
    player.equip.weapon={kind:'weapon',name:'Rapier',base:'Rapier'};
    player.equip.shield=null`)
  assert.equal(run('ArtifactProfanum.jugglerGrace()'),1)
  for (const weapon of ['Dagger','Mace','Rapier','Dagger']) {
    assert.equal(run('ArtifactProfanum.rotateWeapon()'),true)
    assert.equal(run('player.equip.weapon.name'),weapon)
    assert.equal(run('player.inventory[2].kind'),'berries')
  }
  run(`player.equip.shield={kind:'shield',base:'Buckler'};
    player.inventory=[gem('juggler'),{kind:'weapon',base:'Great Axe',twoHanded:true}]`)
  assert.equal(run('ArtifactProfanum.jugglerGrace()'),0)
  assert.equal(run('ArtifactProfanum.rotateWeapon()'),false)

  run(`player.equip={};player.inventory=[gem('unbuckle')];enemies=[];groundItems=[];occupied=new Set();
    rng=()=>.999;globalThis.armored=makeShooter('Goblin',43,40,'shooterStones',7);
    armored.humanoid=true;armored.tier=2;globalThis.normalDef=armored.def;
    applyEnemyEquipment(armored,{...ARMORS[0],name:ARMORS[0].name,base:ARMORS[0].name,kind:'armor'});
    enemyTurn=()=>{turnCount++};npcTurn=()=>{};`)
  assert.equal(run('ArtifactProfanum.activate(0)'),true)
  assert.equal(run('armored.def'),run('normalDef'))
  assert.equal(run('armored.equipment'),null)
  assert.equal(run('armored.shotsRemaining'),7)
  assert.equal(run("groundItems.filter(g=>g.item?.kind==='armor').length"),1)
  assert.equal(run("groundItems.some(g=>g.item?.kind==='armor' && g.x===armored.x && g.y===armored.y && g.level===armored.level)"),true)
  run('enemyTurn=originalTurn;npcTurn=originalNpc')

  run(`currentZ=0;map=surfaceMap;player.x=40;player.y=40;player.hp=1000;
    player.inventory=[gem('tripwire'),gem('false_alarm')];
    player.wayfaring=ArtifactWayfaring.freshState();
    enemies=[];groundItems=[];occupied=new Set();
    for(let y=35;y<=55;y++)for(let x=35;x<=70;x++){
      map[y][x]='grass';discovered[y][x]=true;grasslandTrees.delete(keyXY(x,y))
    }
    map[42][38]='boulder';map[42][43]='boulder';
    globalThis.wireOption={x:43,y:42,anchor:{x:38,y:42}};
    enemyTurn=()=>{turnCount++};npcTurn=()=>{}`)
  assert.equal(run('ArtifactProfanum.activate(0,{...wireOption,y:43})'),false)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('tripwire')"),0)
  assert.equal(run('ArtifactProfanum.activate(0,wireOption)'),true)
  assert.equal(run('ArtifactProfanum.targetCells("tripwire",43,42,{x:38,y:42}).length'),4)
  run(`globalThis.wireSave=structuredClone(buildSaveObject());
    loadGameFromObject(wireSave,{isReplayInit:true})`)
  assert.equal(run('ArtifactProfanum.snapshot().supports[1].x'),43)
  run(`currentZ=0;map=surfaceMap;enemies=[];occupied=new Set();rng=()=>.99;
    globalThis.walker=makeShooter('Goblin',40,43,'shooterStones',5);
    walker.level=-1;walker.levelKind='chain'`)
  assert.equal(run('ArtifactProfanum.wireAt(walker,40,42)'),false,'same x/y on a different level')
  run("walker.level=0;walker.levelKind='surface';walker.abilities=['fly']")
  assert.equal(run('ArtifactProfanum.wireAt(walker,40,42)'),false)
  run("walker.abilities=['ethereal']")
  assert.equal(run('ArtifactProfanum.wireAt(walker,40,42)'),false)
  run("walker.abilities=[];walker.y=42;finishEnemyMove(walker,40,43,true)")
  assert.equal(run('ArtifactProfanum.snapshot()'),null)
  assert.equal(run('walker.profanumProneActions'),2)
  assert.equal(run('enemyRangedAttackPlayer(walker)'),false)
  assert.equal(run('walker.shotsRemaining'),5)
  run(`globalThis.walkerId=walker.id;
    loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true});
    globalThis.walker=enemies.find(e=>e.id===walkerId)`)
  assert.equal(run('walker.profanumProneActions'),2)
  run('resolveEnemyPhase(null,null,false)')
  assert.equal(run('walker.profanumProneActions'),1)
  run('resolveEnemyPhase(null,null,false)')
  assert.equal(run('walker.profanumProneActions'),0)
  run(`enemies=[];occupied=new Set();player.wayfaring=ArtifactWayfaring.freshState();
    enemyTurn=()=>{turnCount++};npcTurn=()=>{}`)
  assert.equal(run('ArtifactProfanum.activate(0,wireOption)'),true)
  run("mutateGeomancyTile({x:43,y:42,z:0,levelKind:'surface'},'boulder','grass')")
  assert.equal(run('ArtifactProfanum.snapshot()'),null)
  run(`globalThis.listener=makeShooter('Goblin',58,41,'shooterStones',5);
    globalThis.tooFar=makeShooter('Goblin',59,41,'shooterStones',5);
    globalThis.listenerDraws=0;rng=()=>{listenerDraws++;return 0}`)
  assert.equal(run('ArtifactProfanum.activate(1,{x:42,y:41})'),true)
  assert.equal(run('listenerDraws'),1,'one duration roll for one listener')
  assert.equal(run('listener.miningInvestigation.steps'),2)
  assert.equal(run('listener.miningInvestigation.size'),2)
  assert.equal(run('tooFar.miningInvestigation ?? null'),null)
  assert.equal(run('!!listener.aware'),false)
  assert.equal(run('!!listener.alarmed'),false)
  assert.equal(run("ArtifactProfanum.targetCells('false_alarm',49,40).length"),4)
  assert.equal(run("ArtifactProfanum.targetCells('false_alarm',50,40).length"),0)
  assert.equal(run('validFireballTarget(49,40)'),false)
  run('rng=()=>.9;resolveEnemyPhase(null,null,false,null)')
  assert.equal(run('listener.x'),57,'surface listener moves toward sound without invisibility')
  run('enemyTurn=originalTurn;npcTurn=originalNpc;rng=originalRng')

  run(`player.inventory=[gem('tripwire'),gem('false_alarm')];player.wayfaring=ArtifactWayfaring.freshState();
    enemies=[];occupied=new Set();map[42][43]='boulder';player.invisibleTurns=50;
    makeShooter('Goblin',56,41,'shooterStones',5);
    startReplayRecording();
    globalThis.spatialState=()=>JSON.stringify({wire:ArtifactProfanum.snapshot(),
      jobs:enemies.map(e=>[e.x,e.y,e.miningInvestigation]),turn:turnCount,
      cooldowns:player.wayfaring.cooldowns})`)
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(0,wireOption)"),true)
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(1,{x:42,y:38})"),true)
  run(`globalThis.spatialRecord=structuredClone(replayData);globalThis.expectedSpatial=spatialState();
    replayRecording=false;loadGameFromObject(spatialRecord.initialState,{isReplayInit:true});
    activeReplay=spatialRecord;replayPlaying=true;replaySimulationMode=true;replayRngIndex=0`)
  for(const action of context.spatialRecord.actions){context.action=action;await run('runReplayAction(action)')}
  assert.equal(run('spatialState()'),run('expectedSpatial'))
  assert.equal(run('replayRngIndex'),context.spatialRecord.rng.length)
  run('replayPlaying=false;replaySimulationMode=false;activeReplay=null;replayRecording=false')

  run(`currentZ=0;map=surfaceMap;player.x=40;player.y=40;
    player.hp=1000;player.profanumProneActions=0;player.invisibleTurns=0;
    player.inventory=[gem('grease')];player.wayfaring=ArtifactWayfaring.freshState();
    enemies=[];occupied=new Set();groundItems=[];npcs=[];
    for(let y=36;y<=46;y++)for(let x=36;x<=48;x++){
      map[y][x]='grass';discovered[y][x]=true;grasslandTrees.delete(keyXY(x,y))
    }
    globalThis.greaseOption={x:42,y:40};
    enemyTurn=()=>{turnCount++};npcTurn=()=>{};
    globalThis.greaseDraws=0;rng=()=>{greaseDraws++;return 0}`)
  assert.equal(run("ArtifactProfanum.targetCells('grease',42,40).length"),21)
  run("player.inventory.push(makeArtifactTrinket('Flint',ARTIFACT_EFFECTS[0],0,'burst_bending'))")
  assert.equal(run("ArtifactProfanum.targetCells('grease',42,40).length"),17)
  run("map[40][43]='boulder';map[41][42]='river'")
  assert.equal(run("ArtifactProfanum.targetCells('grease',42,40).some(p=>p.x>42||p.x===42&&p.y===41)"),false)
  run("player.inventory.pop();map[40][43]='grass';map[41][42]='grass'")
  assert.equal(run("ArtifactProfanum.activate(0,greaseOption)"),true)
  assert.equal(run("greaseDraws"),0,'placement under the player does not roll')
  assert.equal(run("ArtifactProfanum.greaseSnapshot().until-turnCount"),50)
  assert.equal(run("ArtifactProfanum.prone(player)"),false)
  assert.equal(run("ArtifactProfanum.playerEntered(40,40)"),false)
  assert.equal(run("greaseDraws"),0,'standing does not roll')
  run(`globalThis.undead=makeShooter('Skeleton',42,40,'shooterArrows',5);
    undead.family='undead';greaseDraws=0`)
  assert.equal(run("ArtifactProfanum.enemyEntered(undead,43,40)"),false)
  assert.equal(run("greaseDraws"),0)
  run("undead.family='beast';undead.abilities=['fly']")
  assert.equal(run("ArtifactProfanum.enemyEntered(undead,43,40)"),false)
  run("undead.sleeping=true")
  assert.equal(run("ArtifactProfanum.enemyEntered(undead,43,40)"),true)
  assert.equal(run("ArtifactProfanum.enemyEntered(undead,43,40)"),false)
  assert.equal(run("greaseDraws"),1)
  run("enemies=[];occupied=new Set();autoPath=[{x:41,y:40},{x:42,y:40}];pendingMove={dx:1,dy:0}")
  assert.equal(run("finishPlayerStep(41,40)"),true)
  assert.equal(run("player.profanumProneActions"),2)
  assert.equal(run("!autoPath && !pendingMove && !canUseItemsWhileSwimming()"),true)
  assert.equal(run("greaseDraws"),2)
  run(`loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true});
    invOpen=false;raceOpen=false;mapOpen=false;cameraAnimating=false`)
  assert.equal(run("player.profanumProneActions"),2)
  assert.equal(run("ArtifactProfanum.greaseSnapshot().z"),0)
  await run("tryMove(1,0)")
  assert.equal(run("player.profanumProneActions"),1)
  assert.equal(run("player.x"),41)
  await run("skipTurn()")
  assert.equal(run("player.profanumProneActions"),0)
  assert.equal(run("player.x"),41)
  assert.equal(run("!autoPath && !pendingMove"),true)
  run(`globalThis.areaBefore=ArtifactProfanum.greaseSnapshot();
    ArtifactProfanum.restoreGrease({...areaBefore,z:-1,levelKind:'chain'},MAP_W,MAP_H);
    greaseDraws=0;forcePlayerPosition(42,40)`)
  assert.equal(run("greaseDraws"),0,'same XY on another Z does not roll')
  assert.equal(run("ArtifactProfanum.prone(player)"),false)
  run("ArtifactProfanum.restoreGrease(areaBefore,MAP_W,MAP_H);forcePlayerPosition(43,40)")
  assert.equal(run("greaseDraws"),1,'forced movement rolls')
  assert.equal(run("player.profanumProneActions"),2)
  run("player.profanumProneActions=0")
  run("turnCount=ArtifactProfanum.greaseSnapshot().until")
  assert.equal(run("ArtifactProfanum.greaseSnapshot()"),null)
  run('enemyTurn=originalTurn;npcTurn=originalNpc;rng=originalRng')

  // A slip from an ordinary move and its two waits must replay from seeded RNG.
  run(`player.x=40;player.y=40;turnCount=200;rngState=7;stopCameraAnimation();snapCameraToPlayer();
    player.inventory=[gem('grease')];player.wayfaring=ArtifactWayfaring.freshState();
    replayRecording=false;replayPlaying=false;replaySimulationMode=false;
    globalThis.greaseState=()=>JSON.stringify({area:ArtifactProfanum.greaseSnapshot(),
      x:player.x,y:player.y,prone:player.profanumProneActions,turn:turnCount});
    startReplayRecording()`)
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(0,greaseOption)"),true)
  await run("tryMove(1,0)")
  assert.equal(run("player.profanumProneActions"),2)
  await run("skipTurn()")
  await run("skipTurn()")
  run(`globalThis.greaseRecord=structuredClone(replayData);globalThis.expectedGrease=greaseState();
    replayRecording=false;loadGameFromObject(greaseRecord.initialState,{isReplayInit:true});
    activeReplay=greaseRecord;replayPlaying=true;replaySimulationMode=true;replayRngIndex=0`)
  for(const action of context.greaseRecord.actions){context.action=action;await run('runReplayAction(action)')}
  assert.equal(run('greaseState()'),run('expectedGrease'))
  assert.equal(run('replayRngIndex'),context.greaseRecord.rng.length)
  run('replayPlaying=false;replaySimulationMode=false;activeReplay=null;replayRecording=false')

  // The three personas share perception, not invisibility, race or movement.
  run(`player.x=40;player.y=40;currentZ=0;map=surfaceMap;player.hp=1000;
    turnCount=300;player.profanumProneActions=0;player.godMode=false;player.godInvisible=false;player.invisibleTurns=0;
    player.killsBySpecies={Goblin:1,'Giant Rat':2,Skeleton:1};
    player.inventory=[gem('playing_dead'),gem('impersonation'),gem('chameleon')];
    player.wayfaring=ArtifactWayfaring.freshState();ArtifactProfanum.resetPersona();
    enemies=[];occupied=new Set();groundItems=[];npcs=[];stopCameraAnimation();
    globalThis.beast=makeShooter('Giant Rat',43,40,'shooterStones',0);
    globalThis.guard=makeShooter('Goblin',44,40,'shooterStones',0);
    globalThis.skeleton=makeShooter('Skeleton',45,40,'shooterArrows',0);
    beast.wander='homeReanchored';guard.wander='homeReturn';skeleton.wander='homeReanchored';
    beast.aware=true;beast.alarmed=true;beast.alarmedZ=0;beast.alarmedLevelKind='surface';
    enemyTurn=()=>{turnCount++;ArtifactProfanum.tickPersona()};npcTurn=()=>{};
    rng=()=>{throw Error('unexpected persona RNG')}`)
  assert.equal(run("ArtifactProfanum.knownHumanoids().join(',')"),'Goblin,Skeleton')
  assert.equal(run("ArtifactProfanum.activate(1,{species:'Orc'})"),false)
  assert.equal(run("turnCount"),300)
  assert.equal(run("ArtifactProfanum.activate(0)"),true)
  assert.equal(run("ArtifactProfanum.playingDead() && ArtifactProfanum.cannotDodge() && !playerIsInvisible()"),true)
  assert.equal(run("!beast.aware && beast.alarmed && playerHiddenFromEnemy(beast)"),true)
  assert.equal(run("playerHiddenFromEnemy(guard) && !playerHiddenFromEnemy(skeleton)"),true)
  run("beast.abilities.push('trueSight')")
  assert.equal(run("ArtifactProfanum.hidesFrom(beast)"),false)
  run("beast.abilities.pop();consecutiveWaitTurns=10")
  await run("skipTurn()")
  assert.equal(run("turnCount"),302,'Playing Dead can wait past ordinary cap')
  assert.equal(run("ArtifactProfanum.playingDead()"),true)
  run("artifactLosePlayerHp(1)")
  assert.equal(run("ArtifactProfanum.playingDead()"),false)
  assert.equal(run("ArtifactProfanum.activate(1,{species:'Goblin'})"),true)
  assert.equal(run("ArtifactProfanum.formName()"),'Goblin')
  assert.equal(run("ArtifactProfanum.hidesFrom(guard)"),true)
  assert.equal(run("ArtifactProfanum.hidesFrom(skeleton)"),false)
  run("guard.alarmed=true")
  assert.equal(run("ArtifactProfanum.hidesFrom(guard)"),false)
  run("guard.alarmed=false;guard.aware=true")
  assert.equal(run("ArtifactProfanum.hidesFrom(guard)"),false)
  run("guard.aware=false;guard.x=41;guard.y=40;ArtifactProfanum.observe(guard);globalThis.guardId=guard.id;guard.x=44")
  assert.equal(run("ArtifactProfanum.disguise().recognized.includes(guardId)"),true)
  assert.equal(run("ArtifactProfanum.hidesFrom(guard)"),false)
  run(`player.inventory.push(createItem('meat',{count:40}),createItem('meat',{count:1}));
    globalThis.meatForms=ArtifactProfanum.chameleonForms().filter(f=>f.kind==='meat');
    rng=()=>.999999`)
  assert.equal(run("meatForms.length"),1,'uniform distinct base kinds rather than quantities')
  assert.equal(run("ArtifactProfanum.activate(2)"),true)
  assert.equal(run("ArtifactProfanum.formName()"),'Meat')
  assert.equal(run("ArtifactProfanum.hidesFrom(beast)"),false,'base loot table includes meat')
  assert.equal(run("ArtifactProfanum.hidesFrom(guard)"),true,'ordinary random gear not considered')
  run("player.inventory=player.inventory.filter(it=>it.kind!=='meat');ArtifactProfanum.observe(guard)")
  assert.equal(run("ArtifactProfanum.formName()"),'Meat','form is a snapshot')
  run("guard.x=42;map[40][41]='grass';ArtifactProfanum.observe(guard)")
  assert.equal(run("ArtifactProfanum.hidesFrom(guard)"),true,'Chameleon hides from unalerted foes two tiles away')
  assert.equal(run("ArtifactProfanum.disguise().recognized.includes(guardId)"),false)
  run("guard.aware=true")
  assert.equal(run("ArtifactProfanum.hidesFrom(guard)"),false,'already aware enemies still ignore Chameleon')
  run("guard.aware=false;guard.x=41;guard.y=41;ArtifactProfanum.observe(guard);guard.x=44;guard.y=40")
  assert.equal(run("ArtifactProfanum.hidesFrom(guard)"),false)
  run("loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true})")
  assert.equal(run("ArtifactProfanum.disguise().recognized.includes(guardId)"),true)
  assert.equal(run("ArtifactProfanum.formName()"),'Meat')
  run("ArtifactProfanum.onAction({type:'useItem',action:'berries'});ArtifactProfanum.onAction({type:'useItem',action:'profanumPower',idx:0})")
  assert.equal(run("!!ArtifactProfanum.disguise()"),true)
  run("ArtifactProfanum.onAction({type:'castFireball'})")
  assert.equal(run("ArtifactProfanum.disguise()"),null)
  run("enemyTurn=originalTurn;npcTurn=originalNpc;rng=originalRng")

  // Real AI keeps the alarm but abandons pursuit; an immune pursuer may
  // deal damage, cannot be dodged, and ends the pose.
  run(`turnCount=400;player.x=40;player.y=40;spawnPoint={x:120,y:120};
    player.inventory=[gem('playing_dead')];player.wayfaring=ArtifactWayfaring.freshState();
    player.hp=1000;player.maxHp=1000;player.baseSpd=100;player.equip={weapon:null,armor:null,shield:null};
    enemies=[];occupied=new Set();groundItems=[];npcs=[];player.invisibleTurns=0;
    globalThis.rat=makeShooter('Giant Rat',41,40,'shooterStones',0);
    rat.wander='homeReanchored';rat.aware=true;rat.alarmed=true;rat.alarmedZ=0;rat.alarmedLevelKind='surface';
    rng=()=>.99;replayAnimationsDisabled=true;stopCameraAnimation()`)
  assert.equal(run("ArtifactProfanum.activate(0)"),true)
  assert.equal(run("!rat.aware && rat.alarmed && ArtifactProfanum.playingDead()"),true)
  run("globalThis.bone=makeShooter('Skeleton',40,41,'shooterArrows',0);bone.wander='homeReanchored';bone.atk=30;bone.shooterMode='melee';globalThis.hpBeforePose=player.hp;rng=()=>0;enemyAttackPlayer(bone)")
  assert.equal(run("player.hp<hpBeforePose"),true,'immune attacker lands a hit despite player speed')
  assert.equal(run("ArtifactProfanum.playingDead()"),false)
  run(`enemies=[];occupied=new Set();player.wayfaring=ArtifactWayfaring.freshState();rng=originalRng;
    player.hp=1000;stopCameraAnimation()`)
  assert.equal(run("ArtifactProfanum.activate(0)"),true)
  for(let i=0;i<19;i++) {
    assert.equal(run("ArtifactProfanum.playingDead()"),true)
    await run("skipTurn()")
  }
  assert.equal(run("ArtifactProfanum.playingDead()"),false,'activation is the first of 20 turns')

  // Replay an actual selected form, movement, a replacement, and cancellation.
  run(`player.x=40;player.y=40;turnCount=500;rngState=17;stopCameraAnimation();
    enemies=[];occupied=new Set();npcs=[];player.killsBySpecies={Goblin:1};
    player.inventory=[gem('playing_dead'),gem('impersonation'),gem('chameleon'),createItem('meat')];
    player.wayfaring=ArtifactWayfaring.freshState();player.hp=1000;
    invOpen=false;raceOpen=false;mapOpen=false;replayRecording=false;replayAnimationsDisabled=true;
    globalThis.personaState=()=>JSON.stringify({pose:player.profanumPlayingDeadUntil,
      form:player.profanumDisguise,x:player.x,y:player.y,turn:turnCount,cooldown:player.wayfaring.cooldowns});
    startReplayRecording()`)
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(1,{species:'Goblin'})"),true)
  await run("tryMove(1,0)")
  assert.equal(run("player.x"),41)
  assert.equal(run("ArtifactProfanum.formName()"),'Goblin')
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(2)"),true)
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(0)"),true)
  run("stopCameraAnimation()")
  await run("skipTurn()")
  assert.equal(run("ArtifactProfanum.playingDead()"),true)
  await run("tryMove(1,0)")
  assert.equal(run("ArtifactProfanum.playingDead()"),false)
  run(`globalThis.personaRecord=structuredClone(replayData);globalThis.expectedPersona=personaState();
    replayRecording=false;loadGameFromObject(personaRecord.initialState,{isReplayInit:true});
    activeReplay=personaRecord;replayAnimationsDisabled=true;replayPlaying=true;replaySimulationMode=true;replayRngIndex=0`)
  for(const action of context.personaRecord.actions){context.action=action;await run('runReplayAction(action)')}
  assert.equal(run('personaState()'),run('expectedPersona'))
  assert.equal(run('replayRngIndex'),context.personaRecord.rng.length)
  run('replayPlaying=false;replaySimulationMode=false;activeReplay=null;replayRecording=false')

  // Spell sleep is independent of natural sleep, including hidden and flying targets.
  run(`turnCount=600;worldCycleStartTurn=600;player.x=40;player.y=40;player.race='human';player.hp=1000;
    player.inventory=[gem('sleep')];player.wayfaring=ArtifactWayfaring.freshState();
    enemies=[];occupied=new Set();groundItems=[];npcs=[];
    for(let y=34;y<=46;y++)for(let x=34;x<=46;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));discovered[y][x]=true}
    rng=()=>.99;globalThis.sleeper=makeShooter('Goblin',42,40,'shooterStones',5);
    sleeper.tier=2;sleeper.abilities.push('fly');
    globalThis.natural=makeShooter('Wyvern',42,41,'shooterStones',0);natural.sleeping=true;natural.tier=3;
    globalThis.bones=makeShooter('Skeleton',41,40,'shooterArrows',5);
    globalThis.hiddenSleeper=makeShooter('Giant Rat',45,45,'shooterStones',0);
    hiddenSleeper.tier=1;map[44][44]='mountain';
    globalThis.outside=makeShooter('Giant Rat',46,40,'shooterStones',0);outside.tier=1;
    globalThis.strong=makeShooter('Goblin',41,42,'shooterStones',0);strong.tier=4;
    enemyTurn=()=>{turnCount++};npcTurn=()=>{};
    rng=()=>{throw Error('sleep must not roll')}`)
  assert.equal(run("ArtifactProfanum.activate(0)"),true)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('sleep')"),299)
  assert.equal(run("sleeper.profanumSleepUntil-turnCount"),20)
  assert.equal(run("ArtifactProfanum.asleep(hiddenSleeper) && !ArtifactProfanum.asleep(outside) && !ArtifactProfanum.asleep(strong)"),true)
  assert.equal(run("natural.sleeping && !ArtifactProfanum.asleep(natural) && !ArtifactProfanum.asleep(bones)"),true)
  assert.equal(run("!enemyHasAbility(sleeper,'fly') && sleeper.abilities.includes('fly')"),true)
  run("alarmEnemy(sleeper);damageEnemyHp(sleeper,0);enemyRangedAttackPlayer(sleeper);tryEnemyRush(sleeper)")
  assert.equal(run("ArtifactProfanum.asleep(sleeper) && sleeper.shotsRemaining===5"),true)
  run("damageEnemyHp(sleeper,1)")
  assert.equal(run("!ArtifactProfanum.asleep(sleeper) && enemyHasAbility(sleeper,'fly')"),true)
  run("alarmEnemiesNearHit(hiddenSleeper)") // the target itself is not awakened by its own alarm
  assert.equal(run("ArtifactProfanum.asleep(hiddenSleeper)"),true)
  run("alarmEnemiesNearHit(bones)")
  assert.equal(run("ArtifactProfanum.asleep(hiddenSleeper)"),false)
  run("hiddenSleeper.profanumSleepUntil=turnCount+20")
  run("globalThis.hiddenSleepId=hiddenSleeper.id;loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true});replayAnimationsDisabled=true;hiddenSleeper=enemies.find(e=>e.id===hiddenSleepId)")
  assert.equal(run("ArtifactProfanum.asleep(hiddenSleeper)"),true)
  run("turnCount=hiddenSleeper.profanumSleepUntil-1;ArtifactProfanum.tickEnemies()")
  assert.equal(run("hiddenSleeper.profanumSleepUntil"),0)
  run("player.race='wyrdling';player.wayfaring=ArtifactWayfaring.freshState();rng=()=>.9;enemyTurn=()=>{turnCount++};npcTurn=()=>{}")
  assert.equal(run("ArtifactProfanum.activate(0)"),true)
  assert.equal(run("hiddenSleeper.profanumSleepUntil-turnCount"),25)
  run("enemies=[];occupied=new Set();player.wayfaring=ArtifactWayfaring.freshState()")
  assert.equal(run("ArtifactProfanum.activate(0)"),true,'empty cast')

  // Exact bait identity survives save/load, temporary congestion, and repeated theft.
  run(`player.race='human';turnCount=700;player.x=40;player.y=40;map[44][44]='grass';
    player.inventory=[gem('kleptomania'),createItem('meat',{count:3})];player.wayfaring=ArtifactWayfaring.freshState();
    groundItems=[];enemies=[];occupied=new Set();rng=()=>.9999;
    globalThis.lured=makeShooter('Goblin',43,40,'shooterStones',0);lured.humanoid=true;lured.tier=2;lured.equipment=null;
    occupied.add(keyXY(lured.x,lured.y));
    globalThis.luredId=lured.id;enemyTurn=()=>{turnCount++};npcTurn=()=>{}`)
  assert.equal(run("ArtifactProfanum.activate(0)"),true)
  assert.equal(run("player.inventory[1].count"),2)
  assert.equal(run("ArtifactProfanum.baitFor(lured).item.count"),1)
  assert.equal(run("ArtifactProfanum.baitFor(lured).x===player.x && ArtifactProfanum.baitFor(lured).y===player.y"),true)
  run("globalThis.baitId=lured.profanumBaitId;loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true});replayAnimationsDisabled=true;lured=enemies.find(e=>e.id===luredId)")
  assert.equal(run("ArtifactProfanum.baitFor(lured).profanumBaitId"),run('baitId'))
  run("player.x=39;player.y=40;for(let i=0;i<4&&lured.profanumBaitId;i++) ArtifactProfanum.baitTurn(lured)")
  assert.equal(run("lured.stolenItem.kind"),'meat')
  assert.equal(run("lured.theftEscapeSteps"),0)
  assert.equal(run("ArtifactProfanum.baitFor(lured)"),null)
  run(`player.wayfaring=ArtifactWayfaring.freshState();lured.theftEscapeSteps=40;
    player.inventory=[gem('kleptomania'),{...ARMORS[0],kind:'armor',base:ARMORS[0].name,name:ARMORS[0].name}];rng=()=>.9999;
    enemyTurn=()=>{turnCount++};npcTurn=()=>{}`)
  assert.equal(run("ArtifactProfanum.activate(0)"),true)
  run("player.x=38;for(let i=0;i<4&&lured.profanumBaitId;i++) ArtifactProfanum.baitTurn(lured)")
  assert.equal(run("lured.stolenItem.kind"),'armor')
  assert.equal(run("lured.stolenItemEquipped && lured.stolenExtraItems[0].kind==='meat'"),true)
  run("loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true});replayAnimationsDisabled=true;lured=enemies.find(e=>e.id===luredId)")
  assert.equal(run("lured.stolenExtraItems[0].kind"),'meat')
  run("detachEnemyEquipment(lured,lured.equipment)")
  assert.equal(run("lured.stolenItem.kind"),'meat')
  assert.equal(run("lured.stolenExtraItems.length"),0)
  run(`lured.theftEscapeSteps=40;player.wayfaring=ArtifactWayfaring.freshState();
    player.inventory=[gem('kleptomania'),createItem('berries',{count:2})];rng=()=>.9999;
    player.x=37;enemyTurn=()=>{turnCount++};npcTurn=()=>{}`)
  assert.equal(run("ArtifactProfanum.activate(0)"),true)
  run("player.x=36;for(let i=0;i<4&&lured.profanumBaitId;i++) ArtifactProfanum.baitTurn(lured)")
  assert.equal(run("lured.stolenExtraItems[0].kind"),'berries')
  run("rng=()=>.99;killEnemy(lured)")
  assert.equal(run("groundItems.filter(g=>g.kind==='stolenloot').length"),2)
  assert.equal(run("groundItems.filter(g=>g.kind==='stolenloot').map(g=>g.item.kind).sort().join(',')"),'berries,meat')
  run("enemyTurn=originalTurn;npcTurn=originalNpc;rng=originalRng")

  // A temporarily crowded route is not mistaken for a disconnected target.
  run(`player.x=40;player.y=40;turnCount=800;player.inventory=[gem('kleptomania'),createItem('meat')];
    player.wayfaring=ArtifactWayfaring.freshState();enemies=[];groundItems=[];occupied=new Set();
    rng=()=>.9999;lured=makeShooter('Goblin',43,40,'shooterStones',0);lured.humanoid=true;lured.tier=2;
    enemyTurn=()=>{turnCount++};npcTurn=()=>{};`)
  assert.equal(run("ArtifactProfanum.activate(0)"),true)
  run(`player.x=39;globalThis.blockingKeys=DIRS8.map(([dx,dy])=>keyXY(lured.x+dx,lured.y+dy));
    for(const key of blockingKeys)occupied.add(key);ArtifactProfanum.baitTurn(lured)`)
  assert.equal(run("!!ArtifactProfanum.baitFor(lured)"),true)
  run("for(const key of blockingKeys)occupied.delete(key);for(const [dx,dy] of DIRS8)map[lured.y+dy][lured.x+dx]='mountain';")
  assert.equal(run("ArtifactProfanum.baitTurn(lured)"),false)
  assert.equal(run("lured.profanumBaitId"),null)
  assert.equal(run("groundItems[0].profanumBaitId"),undefined)
  run("for(const [dx,dy] of DIRS8)map[lured.y+dy][lured.x+dx]='grass'")
  run(`groundItems=[];player.x=40;player.wayfaring=ArtifactWayfaring.freshState();
    player.inventory=[gem('kleptomania'),createItem('meat')]`)
  assert.equal(run("ArtifactProfanum.activate(0)"),true)
  run("ArtifactProfanum.baitRemoved(groundItems[0])")
  assert.equal(run("lured.profanumBaitId"),null)
  run(`groundItems=[];player.wayfaring=ArtifactWayfaring.freshState();
    player.inventory=[gem('kleptomania'),createItem('meat')]`)
  assert.equal(run("ArtifactProfanum.activate(0)"),true)
  run("ArtifactWayfaring.playerAggression(lured)")
  assert.equal(run("lured.profanumBaitId"),null)
  run("enemyTurn=originalTurn;npcTurn=originalNpc;rng=originalRng")

  // Record actual activations, then run the same actions from the snapshot.
  run(`turnCount=900;player.x=40;player.y=40;player.hp=1000;player.invisibleTurns=0;player.baseDef=100;
    enemies=[];occupied=new Set();npcs=[];groundItems=[];player.wayfaring=ArtifactWayfaring.freshState();
    player.inventory=[gem('kleptomania'),gem('sleep'),createItem('meat',{count:3})];
    lured=makeShooter('Goblin',43,40,'shooterStones',0);lured.humanoid=true;lured.tier=2;
    lured.wander=false;lured.aware=false;lured.shooterMode='melee';
    rngState=19;replayRecording=false;replayAnimationsDisabled=true;stopCameraAnimation();
    globalThis.gState=()=>JSON.stringify({turn:turnCount,x:player.x,y:player.y,inv:player.inventory,
      loot:groundItems.map(g=>[g.kind,g.x,g.y,g.profanumBaitId,g.item]),
      actors:enemies.map(e=>[e.id,e.x,e.y,e.profanumSleepUntil,e.profanumBaitId,e.stolenItem,e.theftEscapeSteps])});
    startReplayRecording()`)
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(0)"),true)
  await run("tryMove(-1,0)")
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(player.inventory.findIndex(i=>i.abilityId==='sleep'))"),true)
  await run("skipTurn()")
  run(`globalThis.gRecord=structuredClone(replayData);globalThis.gExpected=gState();
    replayRecording=false;loadGameFromObject(gRecord.initialState,{isReplayInit:true});
    activeReplay=gRecord;replayAnimationsDisabled=true;replayPlaying=true;replaySimulationMode=true;replayRngIndex=0`)
  for(const action of context.gRecord.actions){context.action=action;await run('runReplayAction(action)')}
  assert.equal(run('gState()'),run('gExpected'))
  assert.equal(run('replayRngIndex'),context.gRecord.rng.length)
  run('replayPlaying=false;replaySimulationMode=false;activeReplay=null;replayRecording=false')

  // Exercise the enabled Mischief hook with actual catalog powers.
  run(`turnCount=100;player.inventory=[gem('mischief'),gem('mischief')];
    player.wayfaring.cooldowns={false_alarm:185,sleep:110,rush:200}`)
  assert.equal(run("ArtifactProfanum.commitCooldown('tripwire')"),true)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('tripwire')"),100)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('false_alarm')"),65)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('sleep')"),0)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('rush')"),100)
  assert.equal(run("ArtifactProfanum.commitCooldown('tripwire')"),false)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('false_alarm')"),65)
  console.log('PASS Profanum catalog, pricing, Arrow Catcher, Feast, Leaky Quiver, Unbuckle, Juggler, Tripwire, False Alarm, Grease, Playing Dead, Impersonation, Chameleon, Sleep, Kleptomania and shared Mischief cooldowns')
})().catch(err=>{console.error(err);process.exitCode=1})
