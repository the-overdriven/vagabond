'use strict'
const assert=require('node:assert/strict')
const {run,context}=require('./helpers/node-game-runtime.cjs')
context.fixture=require('./saves/Tester_start.json')
;(async()=>{
  await run('loadContent()')
  run(`loadGameFromObject(structuredClone(fixture),{isReplayInit:true});
    replayRecording=false;replayPlaying=false;replayAnimationsDisabled=true;
    globalThis.messages=[];log=(msg)=>messages.push(msg);
    globalThis.gem=id=>makeArtifactTrinket('Spoon',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,id)
    globalThis.realRng=rng;globalThis.realTurn=enemyTurn;globalThis.realNpc=npcTurn;
    globalThis.cooldown=id=>ArtifactWayfaring.cooldownRemaining(id);
    currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;player.race='human';
    player.hp=player.maxHp=1000;player.poisonTurns=0;player.berryRegenTurns=0;
    player.inventory=[];player.equip={weapon:null,armor:null,shield:null};player.curseDebuffs=[];
    enemies=[];groundItems=[];npcs=[];occupied=new Set();
    for(let y=34;y<=46;y++)for(let x=34;x<=46;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))}
    player.wayfaring=ArtifactWayfaring.freshState();turnCount=100;
    ArtifactProfanum.restore(null);ArtifactProfanum.restoreGrease(null);
    ArtifactProfanum.resetPersona();player.profanumProneActions=0;Waterskins.clearDrunk();
    stopCameraAnimation()
    globalThis.mischiefLogs=()=>messages.filter(m=>m==='Mischief hastens your other tricks.'||m==='Your tricks recover more quickly.')`)
  assert.equal(run("ARTIFACT_ABILITIES.domains.profanum.every(id=>ARTIFACT_ABILITIES.abilities[id].enabled)"),true)
  assert.equal(run("ARTIFACT_ABILITIES.domains.profanum.filter(id=>artifactAbilityUsesButton(ARTIFACT_ABILITIES.abilities[id])).length"),10)
  assert.equal(run("artifactRule('mischief','priceBonus')"),75)
  // Every Profanum base keeps all Profanum powers even when its pool also
  // includes Craftwork. Gear and exclusive trinkets still exclude Mischief.
  assert.equal(run(`Object.keys(ARTIFACT_ABILITIES.baseDomains).filter(n=>ARTIFACT_ABILITIES.baseDomains[n].includes('profanum'))
    .every(noun=>ARTIFACT_NOUNS.includes(noun)&&[1,2,3,4,5].every(tier=>{
      const pool = artifactAbilityPool({kind:'artifact',artifactSlot:'trinket',noun,tier})
      return ARTIFACT_ABILITIES.domains.profanum.every(id=>pool.includes(id))
    }))`),true)
  assert.equal(run("artifactAbilityPool({kind:'artifact',artifactSlot:'trinket',noun:'Feather',tier:3}).includes('mischief')"),false)
  assert.equal(run("artifactAbilityPool({kind:'artifact',artifactSlot:'weapon',base:'Club',tier:3}).includes('mischief')"),false)
  assert.equal(run("itemIconPath('artifact').length>0"),true)
  console.log('PASS full Profanum domain and exclusive existing-domain pools')
  // No cooldown to reduce: no log. Copies and passive effects do not proc.
  run(`player.inventory=[{...gem('mischief'),identified:false},{...gem('mischief'),identified:false},gem('false_alarm')];
    player.wayfaring.cooldowns={rush:200};messages=[]`)
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(2,{x:42,y:40})"),true)
  assert.equal(run('mischiefLogs().length'),0)
  assert.equal(run("cooldown('false_alarm')"),99)
  assert.equal(run("cooldown('rush')"),99)
  // Test actual activations, including empty Sleep, existing cooldown of
  // a power not carried, invalid target, and replay while possessing two
  // unidentified Mischief trinkets.
  run(`player.inventory.push(gem('sleep'),gem('grease'));
    player.wayfaring.cooldowns.unbuckle=turnCount+9;
    startReplayRecording();messages=[];
    globalThis.state=()=>JSON.stringify({turn:turnCount,xy:[currentZ,player.x,player.y],
      cooldowns:player.wayfaring.cooldowns,grease:ArtifactProfanum.greaseSnapshot(),
      disguise:player.profanumDisguise,prone:player.profanumProneActions,
      inv:player.inventory.map(i=>[i.kind,i.abilityId,i.replayId,i.identified])})`)
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(3)"),true)
  assert.equal(run("cooldown('false_alarm')"),78)
  assert.equal(run("cooldown('unbuckle')"),0)
  assert.equal(run("cooldown('sleep')"),299)
  assert.equal(run("cooldown('rush')"),98)
  assert.equal(run('mischiefLogs().length'),1)
  assert.equal(run('mischiefLogs()[0]'),'Your tricks recover more quickly.')
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(4,{x:42,y:40})"),true)
  assert.equal(run("cooldown('false_alarm')"),57)
  assert.equal(run("cooldown('sleep')"),278)
  assert.equal(run("cooldown('grease')"),199)
  assert.equal(run("cooldown('rush')"),97)
  assert.equal(run('mischiefLogs().length'),2)
  run('globalThis.before=state();globalThis.beforeRng=rngState;globalThis.beforeActions=replayData.actions.length')
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(3)"),false)
  assert.equal(run('state()'),run('before'))
  assert.equal(run('rngState'),run('beforeRng'))
  assert.equal(run('replayData.actions.length'),run('beforeActions'))
  assert.equal(run('mischiefLogs().length'),2)
  run('globalThis.record=structuredClone(replayData);globalThis.expected=state();replayRecording=false;loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true})')
  assert.equal(run('state()'),run('expected'))
  run(`loadGameFromObject(record.initialState,{isReplayInit:true});activeReplay=record;replayPlaying=true;
    replaySimulationMode=true;replayAnimationsDisabled=true;replayRngIndex=0`)
  for(const action of context.record.actions){context.action=action;await run('runReplayAction(action)')}
  assert.equal(run('state()'),run('expected'))
  assert.equal(run('replayRngIndex'),context.record.rng.length)
  run('activeReplay=null;replaySimulationMode=false;replayPlaying=false;replayRecording=false')
  console.log('PASS actual Mischief activations, shared cooldowns, no duplicate proc, non-carried cooldown, unidentified UI, invalid attempt, save and replay')
  // Kleptomania can randomly select Mischief itself as bait. The player
  // carried it when the activation was committed, so the proc still occurs.
  run(`ArtifactProfanum.restoreGrease(null);player.inventory=[gem('kleptomania'),gem('mischief')];
    player.wayfaring.cooldowns={false_alarm:turnCount+85};groundItems=[];enemies=[];occupied=new Set();
    globalThis.target=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,name:'Goblin',baseName:'Goblin',
      x:43,y:40,level:0,levelKind:'surface',alive:true,hp:100,maxHp:100,equipment:null});
    messages=[];rng=()=>.99;enemyTurn=()=>{turnCount++};npcTurn=()=>{}`)
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(0)"),true)
  assert.equal(run("playerHasArtifactAbility('mischief')"),false)
  assert.equal(run("groundItems.some(g=>g.item?.abilityId==='mischief'&&g.profanumBaitId)"),true)
  assert.equal(run("cooldown('false_alarm')"),64)
  assert.equal(run("cooldown('kleptomania')"),299)
  assert.equal(run('mischiefLogs().length'),1)
  // Once the source is gone, later successful powers no longer shorten
  // any deadlines.
  run("player.inventory.push(gem('sleep'));messages=[]")
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(1)"),true)
  assert.equal(run("cooldown('false_alarm')"),63)
  assert.equal(run('mischiefLogs().length'),0)
  // A known source uses the normal identification-aware message.
  run("player.inventory.push(gem('mischief'),gem('grease'));messages=[]")
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(3,{x:42,y:40})"),true)
  assert.equal(run("mischiefLogs()[0]"),'Mischief hastens your other tricks.')
  run('rng=realRng;enemyTurn=realTurn;npcTurn=realNpc')
  console.log('PASS Mischief activation ownership, baited source, later source loss, and known message')
  run(`player.x=40;player.y=40;spawnPoint={x:5,y:5};player.godMode=false;
    enemies=[];groundItems=[];npcs=[];occupied=new Set();consecutiveWaitTurns=0;
    player.inventory=[createItem('scrollOfSleep')];player.wayfaring=ArtifactWayfaring.freshState();
    const stoneGoblin=(x,level=0)=>addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,
      x,y:40,homeX:x,homeY:40,level,levelKind:level===0?'surface':'chain',
      alive:true,aware:true,maxHp:20,shooterAbility:'shooterStones',shotsRemaining:3});
    globalThis.slinger=stoneGoblin(44);
    globalThis.farSlinger=stoneGoblin(46);
    globalThis.otherFloor=stoneGoblin(43,-1);
    globalThis.sleepTurn=turnCount;globalThis.sleepHp=player.hp;messages=[];
    rebuildActiveLevelOccupancy();startReplayRecording()`)
  assert.equal(await run("ITEM_ACTION_HANDLERS.profanumPower(0)"),true)
  assert.equal(run("ArtifactProfanum.asleep(slinger) && slinger.shotsRemaining===3"),true)
  assert.equal(run("!ArtifactProfanum.asleep(farSlinger) && !ArtifactProfanum.asleep(otherFloor)"),true)
  assert.equal(run("turnCount===sleepTurn+1 && player.inventory.length===0"),true)
  assert.equal(run("replayData.actions[0].spellKind"),'scrollOfSleep')
  run("globalThis.sleepReplay=structuredClone(replayData);loadGameFromObject(sleepReplay.initialState,{isReplayInit:true});activeReplay=sleepReplay;replayPlaying=true;replaySimulationMode=true;replayRngIndex=0")
  await run("runReplayAction(sleepReplay.actions[0])")
  assert.equal(run("ArtifactProfanum.asleep(enemies.find(e=>e.id===slinger.id))"),true)
  assert.equal(run("replayRngIndex"),context.sleepReplay.rng.length)
  run("activeReplay=null;replaySimulationMode=false;replayPlaying=false;replayRecording=false")
  console.log('PASS Sleep scroll stops nearby stone shooters and replays its effect')
  assert.equal(run('buildSaveObject().version'),run('self.VAGABOND_SAVE_VERSION'))
  assert.equal(context.fixture.version,run('self.VAGABOND_SAVE_VERSION'))
  run("globalThis.oldSave=structuredClone(buildSaveObject());oldSave.version=SAVE_VERSION-1")
  assert.throws(()=>run("loadGameFromObject(oldSave,{isReplayInit:true})"),/different game format/)
  console.log('PASS current save schema, fixture and rejection of incompatible saves')
})().catch(e=>{console.error(e);process.exitCode=1})
