// Shared Node/Cypress checks for Omens combat and concealment.
async function omensCombatChecks(fixture) {
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const realChance=chance, realDamage=damageRoll, realTurn=enemyTurn, realNpc=npcTurn, realGrace=canGetExtraWeaponAttack
  const restore=save=>{loadGameFromObject(structuredClone(save),{isReplayInit:true});replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=true}
  const sample=id=>makeArtifactTrinket('Skull',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,id)
  const reset=(...ids)=>{
    chance=realChance;damageRoll=realDamage;enemyTurn=realTurn;npcTurn=realNpc;canGetExtraWeaponAttack=realGrace
    restore(fixture);enemies=[];groundItems=[];npcs=[];occupied=new Set();player.inventory=ids.map(sample)
    player.equip={weapon:null,shield:null,armor:null};player.race='human';player.godMode=false;player.hp=player.maxHp=200;player.invisibleTurns=0;player.poisonTurns=0;player.rootTurns=0
    player.omens=ArtifactOmens.freshState();player.wayfaring=ArtifactWayfaring.freshState();currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;turnCount=0;spawnPoint={x:10,y:10}
    for(let y=30;y<=50;y++)for(let x=30;x<=50;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));foragedTiles.delete(keyXY(x,y))}
    resetSwimming();invalidateUndergroundFov();snapCameraToPlayer();discoverPlayerSight('arrival')
  }
  const foe=(x,y,extra={})=>{const e=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,baseName:'Goblin',x,y,level:0,levelKind:'surface',alive:true,hp:300,maxHp:300,aware:true,alarmed:false,equipment:null,abilities:[],...extra});occupied.add(keyXY(x,y));return e}
  const rolls=(...outcomes)=>{const odds=[];chance=p=>{odds.push(p);return outcomes.length?outcomes.shift():false};return odds}
  try {
    reset('second_chance','foresight','cruel_destiny');let a=foe(41,40),b=foe(40,42)
    let odds=rolls(true,true,false);check(await playerAttackEnemy(a,'grace'),'Second Chance rescues GRACE attack')
    check(odds[0]===odds[2]&&odds[1]===.5&&!player.omens.foresight.length&&!player.omens.cruelDestiny.length,'retry uses identical odds, not a final miss')
    rolls(true,true,true);check(!await playerAttackEnemy(a,'grace'),'final GRACE miss')
    check(player.omens.foresight.includes(a.id)&&player.omens.cruelDestiny.includes(a.id),'both powers mark ordinary foe')
    rolls(true,false);await playerAttackEnemy(b,'grace');check(player.omens.foresight.length===2&&player.omens.cruelDestiny.length===2,'multiple independent targets')
    rolls(true,false);await playerAttackEnemy(b,'grace');check(player.omens.foresight.length===2,'same target does not stack')
    let hp=player.hp;chance=()=>{throw Error('Foresight must not roll accuracy')};enemyAttackPlayer(a,true)
    check(player.hp===hp&&!player.omens.foresight.includes(a.id)&&player.omens.foresight.includes(b.id),'melee consumes only matching Foresight')
    enemyRangedAttackPlayer(b,null,DEATH_BOLT_CONFIG);check(player.hp===hp&&!player.omens.foresight.includes(b.id),'direct ranged attack also misses')
    // Ordinary weapons preserve the mark; Poison weapon rolls 40% instead of 20%.
    damageRoll=()=>20;chance=()=>false;await playerAttackEnemy(a,'grace');check(player.omens.cruelDestiny.includes(a.id),'ordinary weapon preserves mark')
    player.equip.weapon={kind:'artifact',artifactSlot:'weapon',base:'Dagger',name:'Dagger',atk:4,grace:3,abilityId:'poison',identified:true}
    odds=rolls(false,false);await playerAttackEnemy(a,'grace')
    check(odds.some(p=>Math.abs(p-.4)<1e-9)&&!player.omens.cruelDestiny.includes(a.id)&&player.omens.cruelDestiny.includes(b.id),'only target weapon proc is doubled and consumed even on failed proc')
    check(ArtifactOmens.weaponProcChance('poison',{id:'poison',used:true},.8)===1&&ArtifactOmens.weaponProcChance('slow',{id:'poison',used:true},.3)===.3,'cap and unrelated power')
    player.equip.weapon={kind:'artifact',artifactSlot:'weapon',base:'Dagger',name:'Dagger',atk:4,grace:3,abilityId:'disarm',identified:true}
    chance=()=>false;await playerAttackEnemy(b,'grace');check(player.omens.cruelDestiny.includes(b.id),'no eligible Disarm roll preserves mark')
    player.equip.weapon=null
    const pending=structuredClone(buildSaveObject());restore(pending);b=enemies.find(e=>e.id===b.id)
    check(player.omens.cruelDestiny.includes(b.id),'saved mark survives load')
    b.level=-1;check(player.omens.cruelDestiny.includes(b.id),'off-level mark survives');b.level=0
    const duplicate=sample('cruel_destiny');carryItem(duplicate)
    let i=player.inventory.findIndex(it=>it.abilityId==='cruel_destiny');player.inventory.splice(i,1);ArtifactWayfaring.inventoryChanged()
    check(player.omens.cruelDestiny.includes(b.id),'another copy keeps mark')
    i=player.inventory.indexOf(duplicate);player.inventory.splice(i,1);ArtifactWayfaring.inventoryChanged();check(!player.omens.cruelDestiny.length,'last copy removed clears marks')
    reset('second_chance','foresight','cruel_destiny');a=foe(41,40,{abilities:['evades']})
    odds=rolls(true);check(!await playerAttackEnemy(a,'grace'),'active evasion ends attack')
    check(!player.omens.foresight.length&&player.omens.cruelDestiny.includes(a.id)&&odds.length===1,'active evasion marks Cruel Destiny but never rerolls or marks Foresight')
    reset('second_chance','cruel_destiny');a=foe(44,40);player.equip.weapon=makeShortBowItem();player.inventory.push(createItem('arrows',{count:3}));enemyTurn=()=>{turnCount++};npcTurn=()=>{};damageRoll=()=>20
    odds=rolls(true,true,false);check(shootEnemy(a)&&a.hp===280,'bow retry hits')
    check(odds[0]===odds[2]&&player.inventory.find(i=>i.kind==='arrows').count===2&&turnCount===1,'one arrow, one turn, same accuracy')
    rolls(true,false);shootEnemy(a);check(player.omens.cruelDestiny.includes(a.id),'ordinary bow miss marks')
    player.equip.weapon=convertEquipmentToArtifact(makeShortBowItem(),0,{testAbilityId:'crippling_shot'});odds=rolls(false,false);shootEnemy(a)
    check(odds.some(p=>Math.abs(p-.6)<1e-9)&&!player.omens.cruelDestiny.includes(a.id),'Crippling Shot doubled, mark spent')
    reset('second_chance','fortunes_veil');map[40][40]='forest';a=foe(44,40,{aware:false});b=foe(45,40,{aware:false})
    odds=rolls(false,true,true,true);check(forestConcealsPlayer(a,4)&&forestConcealsPlayer(b,5),'fresh concealment retry and second observer succeed')
    check(odds[0]===odds[2]&&odds.length===4&&player.omens.veilStacks===1,'same concealment odds and only one charge per turn')
    turnCount++;chance=()=>{throw Error('cached concealment must not roll')};check(forestConcealsPlayer(a,4)&&player.omens.veilStacks===1,'cached success does not charge')
    chance=()=>true
    for(let n=0;n<6;n++){turnCount++;a.forestConcealX=null;a.forestConcealY=null;forestConcealsPlayer(a,4)}
    check(ArtifactOmens.veilBonus()===.5,'Veil caps at +50%')
    a.x=41;damageRoll=()=>20;chance=()=>false;await playerAttackEnemy(a,'grace');check(a.hp===270&&!player.omens.veilStacks,'surprise damage consumes full Veil bonus')
    turnCount++;ArtifactOmens.concealmentSuccess();b.x=41;rolls(true,false);await playerAttackEnemy(b,'grace');check(!player.omens.veilStacks,'missed surprise attack spends all charges')
    // Borrowed Luck snapshots the phase per direct attempt, including retries
    // and immunity, but not a refused action. The debt persists without gear.
    reset('borrowed_luck','second_chance');a=foe(41,40);b=foe(40,44)
    player.inventory[0].identified=true
    enemyTurn=()=>{turnCount++};npcTurn=()=>{}
    check(ArtifactOmens.activate(0)&&turnCount===1&&player.omens.borrowedLuck===40,'activation costs one turn, starts 20+20 attempts')
    check(ArtifactWayfaring.cooldownRemaining('borrowed_luck')===499&&!ArtifactOmens.canActivate(0),'independent cooldown')
    const baseCrit=playerCriticalHitChance(a,{meleeStrike:true})
    player.omens.borrowedLuck=21;damageRoll=()=>20;odds=rolls(true,true,false,false)
    check(await playerAttackEnemy(a,'grace')&&player.omens.borrowedLuck===20,'last Luck attempt includes the retry')
    check(Math.abs(odds[3]-baseCrit-.1)<1e-8,'attempt 20 still uses Luck for its critical roll')
    odds=rolls(false,false);await playerAttackEnemy(a,'grace')
    check(Math.abs(odds[1]-Math.max(0,baseCrit-.05))<1e-8&&player.omens.borrowedLuck===19,'attempt 21 uses Unlucky')
    player.inventory.splice(0,1);ArtifactWayfaring.inventoryChanged()
    check(player.omens.borrowedLuck===19,'removing the trinket retains the debt')
    player.omens.borrowedLuck=2;odds=rolls(true);enemyAttackPlayer(a,true)
    check(Math.abs(odds[0]-Math.max(0,missChance(enemySpd(a),playerSpd())-.05))<1e-8&&player.omens.borrowedLuck===1,'melee defense uses debt modifier')
    odds=rolls(true);enemyRangedAttackPlayer(b,null,DEATH_BOLT_CONFIG)
    check(Math.abs(odds[0]-Math.max(0,rangedDodgeChance(b)-.05))<1e-8&&!ArtifactOmens.luckStatus(),'last debt attempt applies to ranged defense')
    player.omens.borrowedLuck=21;player.equip.weapon=makeShortBowItem();player.inventory.push(createItem('arrows',{count:3}));odds=rolls(false,false,false)
    const bowCrit=playerCriticalHitChance(b)
    // The second roll is the piercing defense roll; the third is the critical roll.
    check(shootEnemy(b)&&player.omens.borrowedLuck===20&&Math.abs(odds[1]-.2)<1e-8&&Math.abs(odds[2]-bowCrit-.1)<1e-8,'bow uses and spends the final Luck attempt')
    a.immunityUntilTurn=turnCount+5;const immuneHp=a.hp
    chance=()=>{throw Error('immunity must not roll accuracy')}
    check(!await playerAttackEnemy(a,'grace')&&a.hp===immuneHp&&player.omens.borrowedLuck===19,'immunity consumes one direct attempt without any combat RNG')
    const midDebt=structuredClone(buildSaveObject());restore(midDebt)
    check(player.omens.borrowedLuck===19&&ArtifactOmens.luckStatus().phase==='unlucky','debt survives save/load without the trinket')
    reset('tempting_fate');a=foe(41,40);const mf=playerMf(),crit=playerCriticalHitChance(a)
    for (const [hp,tier] of [[100,0],[99,1],[50,1],[49,2],[200,0]]) {
      player.hp=hp;ArtifactOmens.syncTemptingFate()
      check(ArtifactOmens.temptingTier()===tier&&playerMf()===mf&&ArtifactOmens.temptingMf()===2*tier&&
        Math.abs(playerCriticalHitChance(a)-crit-.05*tier)<1e-8,'Tempting Fate threshold '+hp)
    }
    player.hp=49;ArtifactOmens.syncTemptingFate()
    const originalLoot=lootFromEnemy;let capturedMf=null
    try {
      lootFromEnemy=(enemy,onGround,visible,delay,context)=>{capturedMf=context.mf}
      killEnemy(a,true,'melee');check(capturedMf===mf+4,'only kill loot receives the bonus MF')
      b=foe(42,40);killEnemy(b,false,'trap');check(capturedMf===mf,'non-player kill does not get bonus MF')
    } finally {lootFromEnemy=originalLoot}
    // Twist only steals a real critical, not a blocked/glancing or absorbed roll.
    reset();
    const twistStatus=()=>activePlayerStatuses().find(s=>s.id==='omens-twist')
    player.omens.twist='scrollArmed'
    check(twistStatus()?.label==='Twist of Fate'&&twistStatus()?.counter==='Armed','consumed Twist scroll shows armed status')
    player.omens.twist='scrollStolen'
    check(twistStatus()?.counter==='Critical ready','consumed Twist scroll shows stored critical')
    player.omens.twist='idle'
    check(!twistStatus(),'spent Twist scroll has no status')
    reset('twist_of_fate');a=foe(41,40);b=foe(40,44);player.inventory[0].identified=true
    enemyTurn=()=>{turnCount++};npcTurn=()=>{};damageRoll=()=>20
    check(ArtifactOmens.activate(0)&&player.omens.twist==='armed'&&ArtifactWayfaring.cooldownRemaining('twist_of_fate')===399,'Twist arms and starts its own cooldown')
    player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Robe',def:0,abilityId:'sacred_aegis',identified:true};player.artifactSacredReadyTurn=0
    hp=player.hp;rolls(false,false,true);enemyAttackPlayer(a,true)
    check(player.hp===hp&&player.omens.twist==='armed','Sacred Aegis prevents stealing an absorbed critical')
    rolls(false,true,true);enemyAttackPlayer(a,true)
    check(player.omens.twist==='armed','glancing critical roll cannot be stolen')
    player.equip.armor=null;hp=player.hp;rolls(false,true);enemyAttackPlayer(a,true)
    check(player.hp===hp-20&&player.omens.twist==='stolen','enemy melee critical becomes normal damage')
    rolls(true);await playerAttackEnemy(a,'grace');check(player.omens.twist==='stolen','miss preserves stolen critical')
    const stored=structuredClone(buildSaveObject());restore(stored);a=enemies.find(e=>e.id===a.id);b=enemies.find(e=>e.id===b.id)
    check(player.omens.twist==='stolen','stolen critical survives save')
    a.equipment={kind:'armor',base:'Robe',def:0};let foeHp=a.hp;rolls(false,true,true);await playerAttackEnemy(a,'grace')
    check(a.hp===foeHp-6&&player.omens.twist==='stolen','glancing own hit preserves stored critical')
    a.equipment=null;foeHp=a.hp;rolls(false,false);await playerAttackEnemy(a,'grace')
    check(a.hp===foeHp-40&&player.omens.twist==='idle','eligible melee hit spends stolen critical')
    player.omens.twist='armed';hp=player.hp;rolls(false,true);enemyRangedAttackPlayer(b,null,DEATH_BOLT_CONFIG)
    check(player.hp===hp-20&&player.omens.twist==='stolen','ranged critical is also stolen')
    player.equip.weapon=makeShortBowItem();player.inventory.push(createItem('arrows',{count:3}));enemyTurn=()=>{turnCount++};npcTurn=()=>{}
    foeHp=b.hp;rolls(false,false);shootEnemy(b);check(b.hp===foeHp-40&&player.omens.twist==='idle','bow uses stolen critical')
    player.omens.twist='armed';player.inventory.splice(0,1);ArtifactWayfaring.inventoryChanged()
    check(player.omens.twist==='idle'&&ArtifactWayfaring.cooldownRemaining('twist_of_fate')>0,'dropping Twist clears state, not cooldown')
    // Patient Fortune counts final misses and failed defenses at most once per blow.
    reset('patient_fortune','second_chance');a=foe(41,40);b=foe(40,44);player.inventory[0].identified=true
    rolls(true,true,false);await playerAttackEnemy(a,'grace');check(player.omens.patientFailures===0,'successful retry does not charge Patient Fortune')
    rolls(true,false);await playerAttackEnemy(a,'grace');check(player.omens.patientFailures===1,'final miss counts')
    player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Robe',def:0,abilityId:'bulwark_evasion',identified:true};player.artifactEvasionPrepared=true
    rolls(false,false,false,false);enemyAttackPlayer(a,true)
    check(player.omens.patientFailures===2,'multiple failed defensive rolls count once')
    player.equip.armor=null;rolls(true);enemyAttackPlayer(a,true);check(player.omens.patientFailures===2,'successful dodge does not charge')
    a.abilities=['evades'];rolls(true);await playerAttackEnemy(a,'grace');check(player.omens.patientFailures===3,'active enemy evasion counts')
    a.abilities=[];a.immunityUntilTurn=turnCount+5;await playerAttackEnemy(a,'grace');check(player.omens.patientFailures===3,'immunity is not a failure')
    a.immunityUntilTurn=0;rolls(true,false);await playerAttackEnemy(a,'grace');rolls(true,false);await playerAttackEnemy(a,'grace')
    check(player.omens.patientFailures===5&&ArtifactOmens.canActivate(0),'five failures unlock power')
    enemyTurn=()=>{turnCount++};npcTurn=()=>{};check(ArtifactOmens.activate(0)&&player.omens.patientArmed&&!player.omens.patientFailures,'arming spends five failures')
    a.immunityUntilTurn=turnCount+5;await playerAttackEnemy(a,'grace');check(player.omens.patientArmed,'immunity preserves armed power');a.immunityUntilTurn=0
    a.abilities=['evades'];rolls(true);await playerAttackEnemy(a,'grace');check(player.omens.patientArmed,'active evasion preserves armed power');a.abilities=[]
    damageRoll=()=>20;odds=rolls(false);check(await playerAttackEnemy(a,'grace')&&!player.omens.patientArmed&&odds.length===1,'armed attack skips accuracy but still rolls critical')
    player.omens.patientFailures=5;ArtifactOmens.activate(0);player.equip.weapon=makeShortBowItem();player.inventory.push(createItem('arrows',{count:3}));odds=rolls(false,false)
    check(shootEnemy(b)&&!player.omens.patientArmed&&odds.length===2&&Math.abs(odds[0]-.2)<1e-8,
      'bow also skips ordinary accuracy and only rolls piercing defense and critical')
    // Record both active powers and a shot with a real RNG stream.
    reset('twist_of_fate','patient_fortune');for(const item of player.inventory)item.identified=true
    a=foe(44,40,{aware:false,spd:15});player.omens.patientFailures=5;player.equip.weapon=makeShortBowItem();player.inventory.push(createItem('arrows',{count:4}));rngState=894321
    startReplayRecording();check(await ITEM_ACTION_HANDLERS.omensPower(0),'recorded Twist activation');check(await ITEM_ACTION_HANDLERS.omensPower(1),'recorded Patient activation');check(shootEnemy(a),'recorded prepared shot')
    const fateSnapshot=()=>JSON.stringify({omens:player.omens,wayfaring:player.wayfaring,hp:player.hp,turn:turnCount,foes:enemies.map(e=>[e.id,e.hp,e.x,e.y])})
    const fateExpected=fateSnapshot(),fateRecord=structuredClone(replayData)
    restore(fateRecord.initialState);activeReplay=fateRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of fateRecord.actions)await runReplayAction(action)
    check(fateSnapshot()===fateExpected&&replayRngIndex===fateRecord.rng.length,'Twist and Patient replay deterministically')
    reset('borrowed_luck');player.inventory[0].identified=true;a=foe(44,40,{aware:false,spd:15})
    player.equip.weapon=makeShortBowItem();player.inventory.push(createItem('arrows',{count:4}));rngState=654321
    startReplayRecording();check(await ITEM_ACTION_HANDLERS.omensPower(0),'recorded Borrowed Luck activation');check(shootEnemy(a),'recorded attack after activation')
    const luckSnapshot=()=>JSON.stringify({omens:player.omens,wayfaring:player.wayfaring,hp:player.hp,turn:turnCount,foes:enemies.map(e=>[e.id,e.hp,e.x,e.y])})
    const luckExpected=luckSnapshot(),luckRecord=structuredClone(replayData)
    check(luckRecord.actions.some(action=>action.action==='omensPower'),'replay records Omens use')
    restore(luckRecord.initialState);activeReplay=luckRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of luckRecord.actions)await runReplayAction(action)
    check(luckSnapshot()===luckExpected&&replayRngIndex===luckRecord.rng.length,'Borrowed Luck activation and attacks replay deterministically')
    // Tides uses actual swimming, not simply water terrain or repeated tiles.
    reset('tides_of_fate');player.race='merling';player.inventory[0].identified=true
    for(let y=39;y<=46;y++)for(let x=40;x<=57;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))}
    for(let x=41;x<=54;x++)map[40][x]='water'
    const swimStep=(x,y=40,moved=true)=>{const from={x:player.x,y:player.y};player.x=x;player.y=y;advanceSwimming(moved,from)}
    for(let x=41;x<=46;x++)swimStep(x)
    swimStep(45);swimStep(46);advanceSwimming(false)
    check(player.omens.tideTiles.length===6&&!player.omens.tideAttack,'revisited tiles and waiting do not count')
    swimStep(47);check(player.omens.tideAttack===1&&player.omens.tideDefense===1,'seven tiles award both charges')
    const wet=structuredClone(buildSaveObject());restore(wet)
    check(player.omens.tideTiles.length===7&&player.omens.tideAttack===1,'swimming progress survives save')
    for(let x=48;x<=54;x++)swimStep(x)
    check(player.omens.tideAttack===2&&player.omens.tideDefense===2,'fourteen distinct tiles give two pairs')
    check(ArtifactOmens.tideDamage(20)===20&&ArtifactOmens.tideDamage(20,true)===20,'no charge spent in water')
    swimStep(54,41);check(!player.omens.tideTiles.length,'leaving water resets only visited tiles')
    swimStep(54);swimStep(54,41);check(player.omens.tideAttack===2&&player.omens.tideDefense===2,'re-entering retains unused charges')
    a=foe(55,41);b=foe(54,45);damageRoll=()=>20;chance=()=>false
    await playerAttackEnemy(a,'grace');check(a.hp===276&&player.omens.tideAttack===1&&player.omens.tideDefense===2,'melee spends only offensive charge')
    hp=player.hp;enemyAttackPlayer(a,true);check(player.hp===hp-15&&player.omens.tideDefense===1,'melee incoming spends only defense')
    player.equip.weapon=makeShortBowItem();player.inventory.push(createItem('arrows',{count:3}));enemyTurn=()=>{turnCount++};npcTurn=()=>{}
    shootEnemy(b);check(b.hp===276&&!player.omens.tideAttack,'bow spends second offensive charge')
    hp=player.hp;enemyRangedAttackPlayer(b,null,DEATH_BOLT_CONFIG);check(player.hp===hp-15&&!player.omens.tideDefense,'projectile spends second defense')
    player.omens.tideAttack=1;player.omens.tideDefense=1
    rolls(true);shootEnemy(b);check(player.omens.tideAttack===1,'miss preserves charge')
    player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Robe',def:0,abilityId:'sacred_aegis',identified:true};player.artifactSacredReadyTurn=0
    chance=()=>false;enemyAttackPlayer(a,true);check(player.omens.tideDefense===1,'absorbed hit preserves charge')
    artifactLosePlayerHp(1);check(player.omens.tideDefense===1,'periodic HP loss preserves charge')
    player.inventory=player.inventory.filter(it=>it.abilityId!=='tides_of_fate');ArtifactWayfaring.inventoryChanged()
    check(!player.omens.tideAttack&&!player.omens.tideDefense,'losing last Tides clears stored charges')
    reset('tides_of_fate');player.inventory.push(makeArtifactTrinket('Feather',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,'water_walking'));map[40][41]='water';swimStep(41)
    check(!player.omens.tideTiles.length,'Water Walking does not count as swimming')
    reset('tides_of_fate');player.race='merling';player.inventory[0].identified=true
    for(let x=41;x<=47;x++)map[40][x]='water'
    rngState=843222;startReplayRecording()
    for(let n=0;n<7;n++)await tryMove(1,0)
    check(player.x===47&&player.omens.tideAttack===1&&player.omens.tideDefense===1,'real swimming movement awards charges')
    const tideSnapshot=()=>JSON.stringify({omens:player.omens,swim:player.swimPosition,hp:player.hp,x:player.x,y:player.y,turn:turnCount})
    const tideExpected=tideSnapshot(),tideRecord=structuredClone(replayData)
    restore(tideRecord.initialState);activeReplay=tideRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of tideRecord.actions)await runReplayAction(action)
    check(tideSnapshot()===tideExpected&&replayRngIndex===tideRecord.rng.length,'swimming tiles and charges replay identically')
    // Prophecy tracks awarded XP, has a fixed cap and excludes non-enemy effects.
    reset('destinys_chosen');player.inventory[0].identified=true;player.equip.weapon={kind:'weapon',base:'Dagger',atk:2,grace:3,mod:'xp',xpBonus:25}
    const awarded=Math.round(200*xpMultiplier());gainXp(200,false);check(awarded>200&&player.omens.prophecyXp===awarded,'prophecy uses awarded XP after bonuses')
    gainXp(200,false);gainXp(400,false);check(player.omens.prophecyXp===400,'prophecy caps at one; excess XP is discarded')
    player.poisonTurns=5;ArtifactOmens.setEnemyPoison(false);player.confusionTurns=4;player.confusionSourceId=null
    check(!ArtifactOmens.canActivate(0),'potion poison and confusion are excluded')
    player.rootTurns=3;player.rootSourceId='test-root';player.rootFlavor='generic'
    let t=turnCount;check(ArtifactOmens.activate(0)&&turnCount===t&&!player.rootTurns&&!player.rootSourceId&&!player.rootFlavor&&!player.omens.prophecyXp,'free use while rooted clears dependent state')
    check(player.poisonTurns===5&&player.confusionTurns===4,'excluded potion effects survive prophecy')
    player.omens.prophecyXp=400;player.gazeTurns=3;player.confusionTurns=5;player.confusionSourceId='test-wail';a=foe(41,40,{abilities:['poison']})
    chance=()=>true;applyEnemyPoison(a);chance=realChance
    check(player.omens.enemyPoison,'enemy venom refresh sets provenance')
    rngState=745123;startReplayRecording();t=turnCount;check(await ITEM_ACTION_HANDLERS.omensPower(0),'random prophecy activation recorded')
    const prophecySnapshot=()=>JSON.stringify({omens:player.omens,turn:turnCount,root:player.rootTurns,poison:player.poisonTurns,gaze:player.gazeTurns,confusion:player.confusionTurns,source:player.confusionSourceId})
    const prophecyExpected=prophecySnapshot(),prophecyRecord=structuredClone(replayData)
    check(turnCount===t&&[player.poisonTurns,player.gazeTurns,player.confusionTurns].filter(n=>n===0).length===1,'exactly one random enemy debuff cleared, no turn')
    restore(prophecyRecord.initialState);check(player.omens.enemyPoison&&player.omens.prophecyXp===400,'source and ready prophecy survive save')
    activeReplay=prophecyRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of prophecyRecord.actions)await runReplayAction(action)
    check(prophecySnapshot()===prophecyExpected&&replayRngIndex===prophecyRecord.rng.length,'random free prophecy replays identically')
    player.omens.prophecyXp=200;player.inventory=[];ArtifactWayfaring.inventoryChanged();check(!player.omens.prophecyXp,'losing prophecy clears XP progress')
    // Marked by Fate uses actual visible targets, independent of camera; the
    // mark changes only artifact loot odds, including the sole disarm roll.
    reset('marked_by_fate','tempting_fate');player.inventory[0].identified=true
    enemyTurn=()=>{turnCount++};npcTurn=()=>{}
    const initialRng=rngState, initialTurn=turnCount
    check(!ArtifactOmens.activate(0)&&rngState===initialRng&&turnCount===initialTurn,'no target spends no RNG or turn')
    a=foe(41,40,{tier:3,humanoid:true,atk:10,def:5,spd:5,grace:3,maxHp:100,hp:100});b=foe(42,40)
    const hidden=foe(43,40,{wallAmbushHidden:true,abilities:['wallAmbush']}), remote=foe(45,40,{level:-1,levelKind:'chain'})
    rngState=19557;startReplayRecording();check(await ITEM_ACTION_HANDLERS.omensPower(0),'marked fate recorded activation')
    check(player.omens.markedByFate.length===1&&[a.id,b.id].includes(player.omens.markedByFate[0])&&turnCount===initialTurn+1,'only visible current-level target and one turn')
    const markSnapshot=()=>JSON.stringify({marks:player.omens.markedByFate,cooldown:ArtifactWayfaring.cooldownRemaining('marked_by_fate'),turn:turnCount})
    const markedExpected=markSnapshot(),markedRecord=structuredClone(replayData)
    restore(markedRecord.initialState);enemyTurn=()=>{turnCount++};npcTurn=()=>{}
    activeReplay=markedRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of markedRecord.actions)await runReplayAction(action)
    check(markSnapshot()===markedExpected&&replayRngIndex===markedRecord.rng.length,'random target and cooldown replay identically')
    restore(buildSaveObject());check(markSnapshot()===markedExpected,'mark survives save')
    a=enemies.find(e=>e.id===a.id);b=enemies.find(e=>e.id===b.id)
    turnCount+=500;enemyTurn=()=>{turnCount++};npcTurn=()=>{};check(ArtifactOmens.activate(0)&&player.omens.markedByFate.length===2,'second activation excludes previous marked foe')
    check(ArtifactOmens.markedLootStrength(a,33)===50&&ArtifactOmens.markedLootStrength(remote,33)===33,'loot-only strength uses rounded 150 percent')
    a.level=-1;check(ArtifactOmens.isMarked(a),'mark persists across levels');a.level=0
    player.equip.weapon={kind:'artifact',artifactSlot:'weapon',base:'Dagger',name:'Dagger',atk:4,grace:3,abilityId:'disarm',identified:true}
    applyEnemyEquipment(a,{kind:'weapon',base:'Dagger',name:'Dagger',tier:1,baseValue:30,atk:2,grace:5})
    const disarmStrength=monsterLootStrength(enemyPermanentStats(a)), disarmMf=playerMf()
    odds=rolls(true,false);check(artifactDisarmEnemy(a),'marked disarm succeeds')
    check(a.gearArtifactConversionChecked&&Math.abs(odds[1]-enemyGearArtifactChance(Math.round(disarmStrength*1.5),disarmMf))<1e-10,'disarm uses increased strength and ordinary MF, spends sole conversion attempt')
    check(ArtifactOmens.isMarked(a),'disarm preserves mark for trinket loot')
    player.strongestEnemyKilled=null;player.hp=20;const actualStrength=monsterLootStrength(enemyPermanentStats(a)), killMf=playerMf()+ArtifactOmens.temptingMf()
    const xpBefore=player.totalXpEarned, expectedXp=Math.round(xpForEnemy(a)*xpMultiplier())
    odds=rolls();killEnemy(a,true,'melee')
    check(!ArtifactOmens.isMarked(a)&&ArtifactOmens.isMarked(b)&&player.strongestEnemyKilled.strength===actualStrength,'death removes only own mark; actual strength recorded')
    check(odds.some(p=>Math.abs(p-enemyTrinketArtifactChance(Math.round(actualStrength*1.5),killMf))<1e-10),'death roll combines marked strength with kill MF')
    check(player.totalXpEarned===xpBefore+expectedXp,'mark does not modify kill XP')
    check(a.gearArtifactConversionChecked,'death does not reset spent Disarm attempt')
    player.inventory=player.inventory.filter(i=>i.abilityId!=='marked_by_fate');ArtifactWayfaring.inventoryChanged()
    check(!player.omens.markedByFate.length&&ArtifactWayfaring.cooldownRemaining('marked_by_fate')>0,'removing last trinket clears marks without clearing cooldown')
    // Wheel: equal first-stage odds, legal outcomes, independent counters and replay.
    const realPick=pick
    const wheelSetup=()=>{
      reset('wheel_of_fortune','borrowed_luck','destinys_chosen');player.inventory[0].identified=true
      player.baseAtk=1;player.baseDef=1;player.baseSpd=1;player.hp=100;player.deathShieldReady=false
      enemyTurn=()=>{turnCount++;ArtifactOmens.tickWheel()};npcTurn=()=>{}
    }
    const forceWheel=(good,outcome)=>{
      const probs=[];chance=p=>{probs.push(p);return good};pick=arr=>arr.includes(outcome)?outcome:arr[0]
      try {check(ArtifactOmens.activate(0),'wheel activates '+outcome);check(probs[0]===.5,'fair side rolled before effect '+outcome)}
      finally {chance=realChance;pick=realPick}
    }
    wheelSetup();const wheelRng=rngState
    check(ArtifactOmens.canActivate(0)&&ArtifactOmens.wheelOutcomes().good.includes('heal')&&rngState===wheelRng,'wheel eligibility is pure')
    forceWheel(true,'heal');check(player.hp===200&&turnCount===1&&ArtifactWayfaring.cooldownRemaining('wheel_of_fortune')===299,'healing and one turn cooldown')
    wheelSetup();forceWheel(true,'shield');check(player.deathShieldReady,'wheel prepares ordinary Death Shield')
    player.hp=0;check(absorbPlayerFatalDamage()&&player.hp===1&&!player.deathShieldReady,'wheel shield protects one fatal event')
    wheelSetup();player.omens.borrowedLuck=40;forceWheel(true,'luck')
    check(player.omens.wheelLuck===20&&player.omens.borrowedLuck===40,'wheel Luck does not change debt')
    let attempt=ArtifactOmens.beginAttempt();check(Math.abs(ArtifactOmens.adjustChance(.2,attempt)-.4)<1e-8,'positive modifiers stack');ArtifactOmens.finishAttempt(attempt)
    player.omens.borrowedLuck=21;player.omens.wheelLuck=1;player.omens.wheelUnlucky=1
    attempt=ArtifactOmens.beginAttempt();check(Math.abs(ArtifactOmens.adjustChance(.2,attempt)-.35)<1e-8,'last attempt uses all three old modifiers');ArtifactOmens.finishAttempt(attempt)
    check(player.omens.borrowedLuck===20&&!player.omens.wheelLuck&&!player.omens.wheelUnlucky,'each counter transitions independently')
    attempt=ArtifactOmens.beginAttempt();check(Math.abs(ArtifactOmens.adjustChance(.2,attempt)-.15)<1e-8,'following attempt pays the original debt');ArtifactOmens.finishAttempt(attempt)
    wheelSetup();player.omens.borrowedLuck=20;forceWheel(false,'unlucky')
    attempt=ArtifactOmens.beginAttempt();check(Math.abs(ArtifactOmens.adjustChance(.2,attempt)-.1)<1e-8,'Unlucky stacks with borrowed debt');ArtifactOmens.finishAttempt(attempt)
    player.inventory=[];ArtifactWayfaring.inventoryChanged();check(player.omens.wheelUnlucky===29&&player.omens.borrowedLuck===19,'removal preserves both effects')
    wheelSetup();const baseAtk=playerAtk(),baseDef=playerDef(),permanentAtk=playerAtk(true),permanentDef=playerDef(true)
    forceWheel(false,'weakness');check(playerAtk()===baseAtk-3&&playerDef()===baseDef-3&&playerAtk(true)===permanentAtk&&playerDef(true)===permanentDef,'weakness affects only current combat stats')
    player.omens.prophecyXp=400;check(!ArtifactOmens.canActivate(2),'prophecy cannot remove wheel weakness')
    for(let n=0;n<19;n++)enemyTurn();check(ArtifactOmens.wheelWeakness()===3,'weakness lasts through its twentieth turn')
    enemyTurn();check(!ArtifactOmens.wheelWeakness(),'weakness expires on deadline')
    wheelSetup();player.hp=playerMaxHp();player.deathShieldReady=true;player.omens.wheelLuck=20
    const unavailableRng=rngState;check(!ArtifactOmens.activate(0)&&turnCount===0&&rngState===unavailableRng&&!ArtifactWayfaring.cooldownRemaining('wheel_of_fortune'),'empty good side preserves readiness')
    wheelSetup();player.omens.wheelUnlucky=30;player.omens.wheelWeaknessUntil=20
    for(const [dx,dy] of DIRS8)map[player.y+dy][player.x+dx]='mountain'
    check(!ArtifactOmens.wheelOutcomes().bad.length&&!ArtifactOmens.activate(0)&&turnCount===0,'empty bad side preserves readiness')
    wheelSetup();player.baseAtk=500;check(!ArtifactOmens.wheelOutcomes().summons.length,'weaker monsters never qualify')
    wheelSetup();map[40][41]='caveentrance';groundItems.push({x:39,y:40,kind:'chest',level:0});a=foe(40,39)
    const options=ArtifactOmens.wheelOutcomes().summons
    check(options.length>0&&options.every(o=>o.spots.every(p=>!(p.x===41&&p.y===40)&&!(p.x===39&&p.y===40)&&!(p.x===40&&p.y===39))),'summon excludes stairs, loot and actors')
    forceWheel(false,'summon');const spawned=enemies.find(e=>e!==a)
    check(spawned&&spawned.aware&&spawned.alarmed&&onCurrentLevel(spawned)&&artifactStrongEnemy(spawned)&&spawned.summonedTurn===turnCount,'summoned enemy is hostile, stronger and cannot attack on activation turn')
    // Habitat selection uses the real shared map, not the current screen or Z alone.
    wheelSetup();currentZ=-4;map=deepLevels[2].map;currentCave=-1
    let site=null
    for(let y=1;y<MAP_H-1&&!site;y++)for(let x=1;x<MAP_W-1;x++)if(map[y][x]==='marble'&&DIRS8.some(([dx,dy])=>map[y+dy][x+dx]==='marble')){site={x,y};break}
    check(!!site,'fixture has a ruins floor');Object.assign(player,site)
    let habitatOptions=ArtifactOmens.wheelOutcomes().summons
    const nativeRuins=dungeonEncounterTemplatesForDepth('dwarvenRuins',-4,dungeonPackageConfig('dwarvenRuins').encounters)
    check(habitatOptions.length>0&&habitatOptions.every(o=>nativeRuins.includes(o.template)),'ruins wheel uses actual dungeon encounter roster')
    wheelSetup();currentZ=2;map=towerLevels[1].map;currentCave=-1;site=null
    for(let y=tower.y;y<tower.y+tower.size&&!site;y++)for(let x=tower.x;x<tower.x+tower.size;x++)if(map[y][x]==='marble'&&DIRS8.some(([dx,dy])=>map[y+dy]?.[x+dx]==='marble')){site={x,y};break}
    check(!!site,'fixture has a tower floor');Object.assign(player,site)
    habitatOptions=ArtifactOmens.wheelOutcomes().summons
    check(habitatOptions.length>0&&habitatOptions.every(o=>towerEncounterRoster(2).includes(o.template.name)&&o.spots.every(p=>towerInterior(p.x,p.y))),'tower wheel cannot pick a surface species or tile')
    wheelSetup();const cfg=minePackageConfig();currentZ=dwarvenMinesFirstZ()-1;currentCave=-1
    map=Array.from({length:MAP_H},()=>Array(MAP_W).fill('cavewall'))
    for(let y=38;y<=42;y++)for(let x=38;x<=42;x++)map[y][x]='cavefloor2'
    deepLevels[chainDepthForZ(currentZ)-2]={map,caves:[],dungeonPackage:'dwarvenMines'}
    habitatOptions=ArtifactOmens.wheelOutcomes().summons
    const nativeMines=[...cfg.encounters.groups.early,...cfg.encounters.deeperRespiteSpecies]
    check(habitatOptions.length>0&&habitatOptions.every(o=>nativeMines.includes(o.template.name)),'first dangerous mine uses its own floor-indexed roster')
    wheelSetup();player.omens.borrowedLuck=25;rngState=314159;startReplayRecording()
    check(await ITEM_ACTION_HANDLERS.omensPower(0),'seeded wheel activation records')
    const wheelSnapshot=()=>JSON.stringify({omens:player.omens,hp:player.hp,shield:player.deathShieldReady,turn:turnCount,cooldown:ArtifactWayfaring.cooldownRemaining('wheel_of_fortune'),foes:enemies.map(e=>[e.id,e.name,e.x,e.y,e.hp,e.summonedTurn])})
    const wheelExpected=wheelSnapshot(),wheelRecord=structuredClone(replayData)
    restore(buildSaveObject());check(wheelSnapshot()===wheelExpected,'wheel and summon survive save/load')
    restore(wheelRecord.initialState);enemyTurn=()=>{turnCount++;ArtifactOmens.tickWheel()};npcTurn=()=>{}
    activeReplay=wheelRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of wheelRecord.actions)await runReplayAction(action)
    check(wheelSnapshot()===wheelExpected&&replayRngIndex===wheelRecord.rng.length,'wheel outcome replays with identical RNG')
    // Curseweaver: active item identity, residual penalties and actual combat.
    reset('curseweaver');player.inventory.push(...[1,2].map(()=>makeArtifactTrinket('Feather',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,'drifter')));player.inventory.forEach(i=>i.curse=null)
    player.inventory[0].identified=true
    check(ArtifactOmens.curseweaverStacks()===2,'two identical intrinsic curses count independently')
    const cursed=sample('premonition');cursed.curse={everyTurns:1,types:['atk_debuff']};carryItem(cursed)
    triggerArtifactCurse(cursed);triggerArtifactCurse(cursed)
    check(ArtifactOmens.curseweaverStacks()===3&&player.curseDebuffs.length===2,'same curse penalties do not double count')
    const source=cursed.curseSourceId
    check(player.curseDebuffs.every(d=>d.curseSourceId===source),'penalties share stable origin')
    player.inventory.splice(player.inventory.indexOf(cursed),1);ArtifactWayfaring.inventoryChanged()
    check(ArtifactOmens.curseweaverStacks()===3,'residual curse penalties count once after item loss')
    carryItem(cursed);check(ArtifactOmens.curseweaverStacks()===3,'reacquiring curse does not duplicate its source')
    player.rootTurns=3;player.poisonTurns=3;player.omens.wheelUnlucky=5
    check(ArtifactOmens.curseweaverStats()===5&&ArtifactOmens.curseweaverDamage()===.25,'all three bonuses capped')
    const curseReadRng=rngState,curseReadState=JSON.stringify(player.omens)
    check(activePlayerStatuses().some(s=>s.id==='omens-curseweaver'&&s.counter.includes('+25%')),'status displays actual damage bonus')
    check(rngState===curseReadRng&&JSON.stringify(player.omens)===curseReadState,'status is read-only')
    const curseAtk=playerAtk(),curseDef=playerDef(),cursePermanent=playerAtk(true)
    const weaver=player.inventory.shift();check(playerAtk()===curseAtk-5&&playerDef()===curseDef-5&&playerAtk(true)===cursePermanent,'current ATK/DEF only')
    player.inventory.unshift(weaver);check(artifactPlayerStrikeMultiplier()===1.25,'direct damage multiplier')
    player.inventory[0].identified=false;check(activePlayerStatuses().find(s=>s.id==='omens-curseweaver').label==='Magic','unidentified status conceals power')
    player.inventory[0].identified=true;player.rootTurns=0;player.poisonTurns=0;player.omens.wheelUnlucky=0
    const savedCurse=structuredClone(buildSaveObject());restore(savedCurse)
    check(ArtifactOmens.curseweaverStacks()===3&&player.curseDebuffs.every(d=>d.curseSourceId===source),'curse source and bonus survive load')
    reset('curseweaver');player.inventory[0].curse=null;player.rootTurns=2
    a=foe(41,40);damageRoll=()=>20;chance=()=>false
    await playerAttackEnemy(a,'grace');check(a.hp===279,'Curseweaver boosts direct melee damage')
    reset('curseweaver');player.inventory[0].curse=null;player.rootTurns=2
    a=foe(44,40);player.equip.weapon=makeShortBowItem();player.inventory.push(createItem('arrows',{count:3}));enemyTurn=()=>{turnCount++};npcTurn=()=>{};damageRoll=()=>20;chance=()=>false
    check(shootEnemy(a)&&a.hp===279,'Curseweaver boosts direct bow damage')
    reset('curseweaver','premonition');player.inventory.forEach(i=>i.curse=null);player.inventory[1].curse={everyTurns:1,types:['atk_debuff']}
    rngState=12345;startReplayRecording();await skipTurn();await skipTurn()
    const curseSnapshot=()=>JSON.stringify({omens:player.omens,debuffs:player.curseDebuffs,items:player.inventory.map(i=>[i.curseSourceId,i.curseTimer]),atk:playerAtk(),def:playerDef(),turn:turnCount})
    const curseExpected=curseSnapshot(),curseRecord=structuredClone(replayData)
    restore(curseRecord.initialState);activeReplay=curseRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of curseRecord.actions)await runReplayAction(action)
    check(curseSnapshot()===curseExpected&&replayRngIndex===curseRecord.rng.length,'curse provenance replays exactly')
    // Blessing in Disguise: real harm, independent expiry, and intrinsic effects.
    reset('blessing_in_disguise','premonition');player.inventory.forEach(i=>{i.curse=null;i.identified=true})
    const curseItem=player.inventory[1];curseItem.curse={everyTurns:1,types:['gold']};player.gold=0
    triggerArtifactCurse(curseItem);check(!player.omens.blessings.length,'no blessing for zero gold')
    curseItem.curse.types=['hp'];player.hp=1;triggerArtifactCurse(curseItem);check(!player.omens.blessings.length,'no blessing for zero HP loss')
    player.hp=100;curseItem.curse.types=['gold'];player.gold=100
    const originalRng=rng
    try {
      rng=()=>0;triggerArtifactCurse(curseItem);check(ArtifactOmens.blessingBonus('atk')===2,'actual gold loss grants ATK')
      turnCount=1;triggerArtifactCurse(curseItem);check(ArtifactOmens.blessingBonus('atk')===4,'identical grants stack')
      rng=()=>.4;curseItem.curse.types=['def_debuff'];triggerArtifactCurse(curseItem);check(ArtifactOmens.blessingBonus('def')===2,'curse debuff grants DEF')
      rng=()=>.9;curseItem.curse.types=['hp'];triggerArtifactCurse(curseItem);check(ArtifactOmens.blessingBonus('crit')===.1,'actual HP loss grants critical chance')
    } finally {rng=originalRng}
    check(playerAtk()-playerAtk(true)===4,'blessing adds current ATK only')
    const blessingDef=playerDef(), blessingCrit=playerCriticalHitChance(foe(41,40)), savedBlessings=player.omens.blessings
    player.omens.blessings=[]
    check(playerDef()===blessingDef-2&&Math.abs(playerCriticalHitChance(enemies[0])-blessingCrit+.1)<1e-8,'DEF and critical blessings enter combat formulas')
    player.omens.blessings=savedBlessings
    const beforeBlessingRead=rngState;playerAtk();playerDef();activePlayerStatuses();check(rngState===beforeBlessingRead,'stat and HUD reads never roll blessings')
    check(activePlayerStatuses().some(s=>s.id==='omens-blessings'&&s.counter.includes('+4 ATK')&&s.counter.includes('+10% crit')),'combined blessing status')
    player.inventory[0].identified=false;check(activePlayerStatuses().find(s=>s.id==='omens-blessings').label==='Magic','hidden blessing stays unidentified')
    const blessingState=JSON.stringify(player.omens.blessings);restore(buildSaveObject());check(JSON.stringify(player.omens.blessings)===blessingState,'staggered blessings survive load')
    player.inventory=player.inventory.filter(i=>i.abilityId!=='blessing_in_disguise');ArtifactWayfaring.inventoryChanged();check(!ArtifactOmens.curseHarm()&&ArtifactOmens.blessingBonus('atk')===4,'losing power blocks new grants but keeps timed buffs')
    turnCount=4;ArtifactOmens.tickBlessings();check(ArtifactOmens.blessingBonus('atk')===2&&ArtifactOmens.blessingBonus('def')===2,'first grant expires independently')
    turnCount=5;ArtifactOmens.tickBlessings();check(!player.omens.blessings.length,'later grants expire')
    reset('blessing_in_disguise');player.inventory.push(...['nomads_curse','never_look_back','ashen_wanderer'].map(id=>makeArtifactTrinket('Feather',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,id)));player.inventory.forEach(i=>i.curse=null)
    player.hp=playerMaxHp();ArtifactWayfaring.healRegeneration(1);check(!player.omens.blessings.length,'no blocked healing at full HP')
    player.hp-=10;ArtifactWayfaring.healRegeneration(1);check(player.omens.blessings.length===1,'blocked regeneration grants blessing')
    player.wayfaring.discoveredPrevious=true;ArtifactWayfaring.healRegeneration(1);check(player.omens.blessings.length===1,'successful healing grants nothing')
    player.wayfaring.discoveredPrevious=false;rolls(true);check(ArtifactWayfaring.enemyPhases()===2&&player.omens.blessings.length===2,'extra enemy phase grants blessing')
    map[40][40]='water';const ashHp=player.hp;ArtifactWayfaring.finishTurn();check(player.hp<ashHp&&player.omens.blessings.length===3,'Ashen swimming damage grants blessing')
    map[40][40]='grass';ArtifactWayfaring.finishTurn();check(player.omens.blessings.length===3,'land does not grant swimming blessing')
    reset('blessing_in_disguise','premonition');player.inventory.forEach(i=>i.curse=null);player.inventory[1].curse={everyTurns:1,types:['atk_debuff']}
    rngState=3242;startReplayRecording();await skipTurn();await skipTurn();await skipTurn();await skipTurn();await skipTurn()
    const blessingSnapshot=()=>JSON.stringify({omens:player.omens,debuffs:player.curseDebuffs,turn:turnCount,atk:playerAtk(),def:playerDef()})
    const blessingExpected=blessingSnapshot(),blessingRecord=structuredClone(replayData)
    restore(blessingRecord.initialState);activeReplay=blessingRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of blessingRecord.actions)await runReplayAction(action)
    check(blessingSnapshot()===blessingExpected&&replayRngIndex===blessingRecord.rng.length,'blessing rolls and staggered expiry replay exactly')
    // Actual seeded input, RNG recording and replay with pending marks and Veil.
    reset('second_chance','foresight','cruel_destiny','fortunes_veil');a=foe(44,40,{aware:false,spd:15});b=foe(45,40)
    player.equip.weapon=convertEquipmentToArtifact(makeShortBowItem(),0,{testAbilityId:'crippling_shot'});player.inventory.push(createItem('arrows',{count:4}));
    ArtifactOmens.missed(a,'ordinary');ArtifactOmens.missed(b,'ordinary','grace');ArtifactOmens.concealmentSuccess();rngState=123456
    startReplayRecording();check(shootEnemy(a),'real recorded bow shot');await skipTurn()
    const snapshot=()=>JSON.stringify({omens:player.omens,hp:player.hp,turn:turnCount,arrows:player.inventory.find(i=>i.kind==='arrows')?.count,foes:enemies.map(e=>[e.id,e.hp,e.x,e.y,e.artifactSlowUntilTurn])})
    const expected=snapshot(),record=structuredClone(replayData),finalSave=structuredClone(buildSaveObject());check(record.actions.length===2,'two recorded actions')
    restore(finalSave);check(snapshot()===expected,'save preserves full combat fate state')
    restore(record.initialState);activeReplay=record;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of record.actions)await runReplayAction(action)
    check(snapshot()===expected&&replayRngIndex===record.rng.length,'seeded combat replay reproduces counters, damage and RNG')
  } finally {chance=realChance;damageRoll=realDamage;enemyTurn=realTurn;npcTurn=realNpc;canGetExtraWeaponAttack=realGrace;restore(fixture);activeReplay=null}
}
