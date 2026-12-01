// Shared Node/Cypress checks for Defiance's hit thresholds and turn lifetime.
async function omensDefianceChecks(fixture) {
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const realChance=chance, realDamage=damageRoll, realGrace=canGetExtraWeaponAttack, realLog=log
  const restore=save=>{loadGameFromObject(structuredClone(save),{isReplayInit:true});replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=true}
  const sample=()=>{const it=makeArtifactTrinket('Skull',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,'defiance');it.curse=null;it.identified=true;return it}
  const reset=()=>{
    chance=realChance;damageRoll=realDamage;canGetExtraWeaponAttack=realGrace;restore(fixture)
    enemies=[];groundItems=[];npcs=[];occupied=new Set();player.inventory=[sample()]
    player.equip={weapon:null,shield:null,armor:null};player.race='human';player.godMode=false;player.hp=player.maxHp=200;player.invisibleTurns=0
    for(const {key} of PLAYER_MONSTER_STATUS_DEFS)clearPlayerMonsterStatus(key)
    player.omens=ArtifactOmens.freshState();player.wayfaring=ArtifactWayfaring.freshState();currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;turnCount=1;spawnPoint={x:10,y:10}
    for(let y=30;y<=50;y++)for(let x=30;x<=50;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));foragedTiles.delete(keyXY(x,y))}
    resetSwimming();invalidateUndergroundFov();snapCameraToPlayer();discoverPlayerSight('arrival')
  }
  const foe=(x=41,y=40)=>{const e=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,baseName:'Goblin',x,y,level:0,levelKind:'surface',alive:true,hp:500,maxHp:500,atk:5,spd:5,aware:true,sleeping:false,alarmed:false,equipment:null,abilities:[]});occupied.add(keyXY(x,y));return e}
  const lines=[]
  try {
    reset();log=m=>lines.push(m);let a=foe();chance=()=>false;canGetExtraWeaponAttack=()=>false
    damageRoll=()=>60;player.hp=110;enemyAttackPlayer(a,true)
    check(player.hp===50&&!ArtifactOmens.defianceBonus(),'exactly 25% HP does not qualify')
    player.hp=100;damageRoll=()=>59;enemyAttackPlayer(a,true)
    check(player.hp===41&&!ArtifactOmens.defianceBonus(),'one HP below the loss threshold does not qualify')
    player.hp=100;damageRoll=()=>60;const baseDef=playerDef(),permanent=playerDef(true)
    enemyAttackPlayer(a,true)
    check(player.hp===40&&ArtifactOmens.defianceBonus()===10&&playerDef()===baseDef+10&&playerDef(true)===permanent,'exactly 30% HP loss activates flat current DEF')
    check(lines.some(m=>m.includes('Defiance:'))&&activePlayerStatuses().some(s=>s.id==='omens-defiance'&&s.counter.includes('+10 DEF')),'activation and status visible')
    const first=player.omens.defianceUntil;turnCount++;player.hp=100;enemyAttackPlayer(a,true)
    check(player.omens.defianceUntil===first+1&&playerDef()===baseDef+10,'qualifying hit refreshes without stacking')
    const saved=structuredClone(buildSaveObject());restore(saved)
    check(ArtifactOmens.defianceBonus()===10&&player.omens.defianceUntil===first+1,'save restores remaining buff')
    player.inventory=[];ArtifactOmens.inventoryChanged();check(ArtifactOmens.defianceBonus()===10,'already granted protection lasts without trinket')
    const until=player.omens.defianceUntil;turnCount=until-1;ArtifactOmens.tickDefiance();check(ArtifactOmens.defianceBonus()===10,'fifth future turn protected')
    turnCount=until;ArtifactOmens.tickDefiance();check(!ArtifactOmens.defianceBonus()&&player.omens.defianceUntil===0,'expires on following turn')
    reset();a=foe();chance=()=>false;player.hp=100;player.deathShieldReady=true;damageRoll=()=>120;enemyAttackPlayer(a,true)
    check(player.hp===1&&!player.deathShieldReady&&!ArtifactOmens.defianceBonus(),'Death Shield rescue cannot trigger Defiance')
    player.hp=100;artifactLosePlayerHp(60);check(player.hp===40&&!ArtifactOmens.defianceBonus(),'environmental damage never qualifies')
    reset();a=foe();chance=()=>false;player.hp=100
    player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Robe',name:'Robe',def:0,abilityId:'alchemists_vest_hp',identified:true}
    player.artifactAlchemistTempHp=20;damageRoll=()=>60;enemyAttackPlayer(a,true)
    check(player.hp===60&&!ArtifactOmens.defianceBonus()&&player.artifactAlchemistTempHp===0,'temporary HP does not count towards the loss threshold')
    reset();a=foe(40,44);chance=()=>false;damageRoll=()=>60;player.hp=100;player.inventory[0].identified=false;lines.length=0
    enemyRangedAttackPlayer(a,null,DEATH_BOLT_CONFIG)
    check(player.hp===40&&ArtifactOmens.defianceBonus()===10,'projectile activates Defiance')
    check(!lines.some(m=>m.includes('Defiance'))&&activePlayerStatuses().find(s=>s.id==='omens-defiance').label==='Magic','unknown ability remains concealed')
    reset();a=foe();chance=()=>false;player.hp=100;player.equip.weapon=makeImprovisedWeapon('Stick');canGetExtraWeaponAttack=()=>true
    const observed=[];damageRoll=(atk,def)=>{observed.push(def);return observed.length===1?60:1}
    enemyAttackPlayer(a)
    check(observed.length===2&&observed[1]===observed[0]+10&&player.hp===39,'GRACE follow-up sees protection immediately')
    // Record a real wait with an active protection, then replay its expiry.
    reset();player.hp=40;check(ArtifactOmens.defianceAfterHit(60,200),'prepare active buff')
    rngState=3242;startReplayRecording();for(let i=0;i<6;i++)await skipTurn()
    const snapshot=()=>JSON.stringify({turn:turnCount,hp:player.hp,def:playerDef(),until:player.omens.defianceUntil})
    const expected=snapshot(),record=structuredClone(replayData),finalSave=structuredClone(buildSaveObject())
    check(record.actions.length===6&&!ArtifactOmens.defianceBonus(),'six recorded waits expire the buff')
    restore(finalSave);check(snapshot()===expected,'save preserves resolved combat state')
    restore(record.initialState);activeReplay=record;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of record.actions)await runReplayAction(action)
    check(snapshot()===expected&&replayRngIndex===record.rng.length,'seeded wait with Defiance replays exactly')
  } finally {chance=realChance;damageRoll=realDamage;canGetExtraWeaponAttack=realGrace;log=realLog;restore(fixture);activeReplay=null}
}
