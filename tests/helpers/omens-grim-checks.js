// Shared Node/Cypress checks for the fatal-hit pact and its deadline.
async function omensGrimChecks(fixture) {
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const original={chance,damageRoll,canGetExtraWeaponAttack,resolveEnemyTurn,die,log}
  const restore=save=>{loadGameFromObject(structuredClone(save),{isReplayInit:true});replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=true}
  const sample=()=>{const it=makeArtifactTrinket('Skull',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,'grim_bargain');it.curse=null;it.identified=true;return it}
  restore(fixture)
  const reset=()=>{
    chance=original.chance;damageRoll=original.damageRoll;canGetExtraWeaponAttack=original.canGetExtraWeaponAttack;resolveEnemyTurn=original.resolveEnemyTurn;die=original.die
    ArtifactOmens.endAction();enemies=[];groundItems=[];npcs=[];occupied=new Set();player.inventory=[sample()]
    player.equip={weapon:null,shield:null,armor:null};player.race='human';player.godMode=false;player.hp=player.maxHp=100;player.invisibleTurns=0;player.deathShieldReady=false
    for(const {key} of PLAYER_MONSTER_STATUS_DEFS)clearPlayerMonsterStatus(key)
    player.omens=ArtifactOmens.freshState();player.wayfaring=ArtifactWayfaring.freshState();currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;turnCount=1;consecutiveWaitTurns=0
    for(let y=30;y<=50;y++)for(let x=30;x<=50;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));foragedTiles.delete(keyXY(x,y))}
    resetSwimming();invalidateUndergroundFov();snapCameraToPlayer();discoverPlayerSight('arrival')
  }
  const foe=(x=41,y=40)=>{const e=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,baseName:'Goblin',x,y,level:0,levelKind:'surface',alive:true,hp:500,maxHp:500,atk:5,spd:5,aware:true,sleeping:false,alarmed:false,equipment:null,abilities:[]});occupied.add(keyXY(x,y));return e}
  const lethal=()=>{chance=()=>false;damageRoll=()=>150;canGetExtraWeaponAttack=()=>false}
  const lines=[];log=m=>lines.push(m)
  const remaining=()=>ArtifactOmens.grimRemaining()
  const cd=()=>ArtifactWayfaring.cooldownRemaining('grim_bargain')
  try {
    reset();let e=foe();lethal();player.deathShieldReady=true;enemyAttackPlayer(e,true)
    check(player.hp===1&&!player.deathShieldReady&&!player.omens.grimPact,'prepared shield precedes pact')
    enemyAttackPlayer(e,true)
    check(player.hp===1&&ArtifactOmens.grimTarget(e)&&remaining()===10&&cd()===0,'lethal melee starts pact')
    check(lines.some(m=>m.includes('Grim Bargain:'))&&activePlayerStatuses().some(s=>s.id==='omens-grim-pact'&&s.counter==='10t'),'feedback and countdown')
    player.deathShieldReady=true;enemyAttackPlayer(e,true);check(player.hp===1&&ArtifactOmens.grimTarget(e)&&!player.deathShieldReady,'another shield may save during pact')
    player.hp=0;check(!absorbPlayerFatalDamage(e),'no recursive bargain');player.hp=1
    let other=foe(42,40);other.hp=0;killEnemy(other,false,'trap');check(ArtifactOmens.grimTarget(e),'unrelated death does not fulfill')
    player.inventory=[];ArtifactOmens.inventoryChanged();check(ArtifactOmens.grimTarget(e),'dropping artifact does not clear pact')
    e.hp=0;killEnemy(e,false,'poison');check(!player.omens.grimPact&&cd()===666,'non-player kill fulfills and starts cooldown')
    player.inventory=[sample()];player.hp=0;other=foe();check(!absorbPlayerFatalDamage(other),'cooldown blocks rescue');turnCount+=665;check(!absorbPlayerFatalDamage(other),'cooldown penultimate turn');turnCount++;check(absorbPlayerFatalDamage(other),'cooldown boundary');player.hp=1
    reset();e=foe(40,44);lethal();enemyRangedAttackPlayer(e,null,DEATH_BOLT_CONFIG);check(player.hp===1&&ArtifactOmens.grimTarget(e),'projectile starts pact')
    reset();e=foe();player.hp=0;check(!absorbPlayerFatalDamage(),'environmental damage cannot start pact');player.hp=100
    ArtifactOmens.beginAction();player.hp=0;check(absorbPlayerFatalDamage(e),'free opening hit starts pact');ArtifactOmens.endAction();resolveEnemyTurn=()=>{}
    enemyTurn();check(remaining()===9,'a free opening action does not grant an extra turn')
    reset();e=foe();resolveEnemyTurn=()=>{player.hp=0;check(absorbPlayerFatalDamage(e),'world phase opens pact')}
    enemyTurn();check(remaining()===10,'enemy-phase activation excludes the triggering turn')
    reset();e=foe();ArtifactOmens.beginAction();player.hp=0;check(absorbPlayerFatalDamage(e),'opening hit starts pact');resolveEnemyTurn=()=>{}
    enemyTurn();check(remaining()===10,'opening turn not charged');enemyTurn();check(remaining()===9,'first full turn counts')
    const saved=structuredClone(buildSaveObject());restore(saved);check(remaining()===9&&player.omens.grimPact.targetId===e.id,'active pact saves and restores')
    e=enemies.find(m=>m.id===e.id);resolveEnemyTurn=()=>{}
    for(let i=0;i<8;i++)enemyTurn();check(remaining()===1,'nine full turns leave final turn')
    resolveEnemyTurn=()=>{e.hp=0;killEnemy(e,false,'trap')};enemyTurn();check(player.hp>0&&!player.omens.grimPact&&cd()===666,'last enemy phase can fulfill pact')
    reset();e=foe();player.hp=0;check(absorbPlayerFatalDamage(e),'start failed pact scenario');player.hp=100;player.deathShieldReady=true
    enemies=[];occupied.clear();resolveEnemyTurn=()=>{};let deaths=0;die=(killer,cause)=>{check(!killer&&cause==='grim bargain','expiry is not another hit');deaths++}
    for(let i=0;i<9;i++)enemyTurn();check(player.hp>0&&remaining()===1,'still alive after nine turns')
    enemyTurn();check(deaths===1&&player.hp===0&&player.deathShieldReady&&!player.omens.grimPact&&cd()===666,'expiry bypasses shield and starts cooldown')
    reset();e=foe();player.hp=0;check(absorbPlayerFatalDamage(e),'start pact before actual death');player.permadeath=false
    player.hp=0;die(e)
    check(player.hp>0&&currentZ===0&&player.x===spawnPoint.x&&player.y===spawnPoint.y&&!player.omens.grimPact&&cd()===666,'ordinary death ends pact and preserves cooldown through Temple return')
    reset();e=foe();player.hp=0;check(absorbPlayerFatalDamage(e),'start replay pact');player.hp=80;enemies=[];occupied.clear()
    rngState=3242;startReplayRecording();for(let i=0;i<4;i++)await skipTurn()
    const snapshot=()=>JSON.stringify({turn:turnCount,hp:player.hp,pact:player.omens.grimPact,remaining:remaining()})
    const expected=snapshot(),record=structuredClone(replayData)
    check(record.actions.length===4&&remaining()===6,'four recorded waits advance pact')
    restore(record.initialState);activeReplay=record;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of record.actions)await runReplayAction(action)
    check(snapshot()===expected&&replayRngIndex===record.rng.length,'active pact replays deterministically')
  } finally {({chance,damageRoll,canGetExtraWeaponAttack,resolveEnemyTurn,die,log}=original);restore(fixture);activeReplay=null}
}
