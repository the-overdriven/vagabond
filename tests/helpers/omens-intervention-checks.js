// Shared Node/Cypress checks for the last-resort fatal-hit intervention.
async function omensInterventionChecks(fixture) {
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const original={chance,damageRoll,canGetExtraWeaponAttack,resolveEnemyTurn,die,log,pick,shieldingBlockChance}
  const restore=save=>{loadGameFromObject(structuredClone(save),{isReplayInit:true});replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=true}
  const sample=(id='divine_intervention',noun='Skull')=>{const it=makeArtifactTrinket(noun,ARTIFACT_EFFECTS.find(e=>e.tier===3),0,id);it.curse=null;it.identified=true;return it}
  restore(fixture)
  const reset=()=>{
    chance=original.chance;damageRoll=original.damageRoll;canGetExtraWeaponAttack=original.canGetExtraWeaponAttack;resolveEnemyTurn=original.resolveEnemyTurn;die=original.die;pick=original.pick;shieldingBlockChance=original.shieldingBlockChance
    ArtifactOmens.endAction();enemies=[];groundItems=[];npcs=[];occupied=new Set();player.inventory=[sample()]
    player.equip={weapon:null,shield:null,armor:null};player.race='human';player.godMode=false;player.hp=player.maxHp=100;player.invisibleTurns=0;player.deathShieldReady=false
    for(const {key} of PLAYER_MONSTER_STATUS_DEFS)clearPlayerMonsterStatus(key)
    player.omens=ArtifactOmens.freshState();player.wayfaring=ArtifactWayfaring.freshState();currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;turnCount=1;consecutiveWaitTurns=0;spawnPoint={x:10,y:10};player.artifactAlchemistTempHp=0;player.artifactPainEaterHits=0
    for(let y=30;y<=50;y++)for(let x=30;x<=50;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));foragedTiles.delete(keyXY(x,y))}
    resetSwimming();invalidateUndergroundFov();snapCameraToPlayer();discoverPlayerSight('arrival')
  }
  const foe=(x=41,y=40)=>{const e=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,baseName:'Goblin',x,y,level:0,levelKind:'surface',alive:true,hp:500,maxHp:500,atk:5,spd:5,aware:true,sleeping:false,alarmed:false,equipment:null,abilities:[]});occupied.add(keyXY(x,y));return e}
  const lethal=()=>{chance=()=>false;damageRoll=()=>150;canGetExtraWeaponAttack=()=>false}
  const lines=[];log=m=>lines.push(m)
  const cd=()=>ArtifactWayfaring.cooldownRemaining('divine_intervention')
  const scroll=(kind,count=1)=>player.inventory.push(createItem(kind,{count}))
  const choose=(kind,type)=>{pick=xs=>xs.find(x=>x.kind===kind&&(!type||x.type===type))||original.pick(xs)}
  const fixed=(e)=>enemyAttackPlayer(e,true,1,null,{fixedHitChance:1})
  try {
    reset();let e=foe();lethal();scroll('scrollOfDeathShield',2);player.deathShieldReady=true
    choose('scrollOfDeathShield');fixed(e)
    check(player.hp===1&&!player.deathShieldReady&&cd()===0&&player.inventory.at(-1).count===2,'prepared shield takes precedence')
    fixed(e);check(player.hp===1&&!player.deathShieldReady&&cd()===700&&player.inventory.at(-1).count===1,'automatically spent exactly one scroll on same hit')
    const saved=structuredClone(buildSaveObject());restore(saved);check(cd()===700,'cooldown restores without extra state')
    turnCount+=699;check(cd()===1,'cooldown penultimate turn');turnCount++;check(cd()===0,'cooldown boundary')
    reset();e=foe();lethal();scroll('scrollOfDeathShield');player.inventory.push(sample('grim_bargain'))
    choose('scrollOfDeathShield');fixed(e);check(!player.omens.grimPact&&player.hp===1,'intervention precedes pact')
    reset();e=foe();lethal();scroll('scrollOfDeathShield');player.inventory.push(sample('castaway','Feather'));map[40][40]='water';player.swimming=30
    choose('scrollOfDeathShield');fixed(e);check(player.wayfaring.castawaySpent&&player.hp>0&&cd()===0&&player.inventory.some(i=>i.kind==='scrollOfDeathShield'),'Castaway precedes intervention')
    reset();e=foe();lethal();scroll('scrollOfInvisibility');choose('scrollOfInvisibility')
    player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Robe',name:'Robe',def:0,abilityId:'alchemists_vest_hp',identified:true}
    player.artifactAlchemistTempHp=20;player.inventory[0].identified=false;lines.length=0
    fixed(e);check(player.hp===100&&player.artifactAlchemistTempHp===20&&player.invisibleTurns>0&&cd()===700,'invisibility cancels HP and temporary-buffer loss')
    check(!lines.some(m=>m.includes('Divine Intervention'))&&!player.inventory.some(i=>i.kind==='scrollOfInvisibility'),'unknown power stays hidden and scroll consumed')
    reset();e=foe();lethal();scroll('scrollOfInvisibility');e.abilities=['trueSight'];player.inventory.push(sample('grim_bargain'))
    fixed(e);check(cd()===0&&player.omens.grimPact&&player.inventory.some(i=>i.kind==='scrollOfInvisibility'),'true sight disqualifies invisibility, no candidate uses no cooldown')
    reset();e=foe();lethal();scroll('scrollOfFear');choose('scrollOfFear');e.tier=1
    fixed(e);check(player.hp===100&&e.fearTurns>0&&cd()===700,'fear cancels when the attacker can flee')
    reset();e=foe();lethal();scroll('scrollOfChaos');pick=xs=>xs.find(x=>x.kind==='scrollOfChaos')||xs[0]
    fixed(e);check(currentZ===0&&cd()===700&&!player.inventory.some(i=>i.kind==='scrollOfChaos'),'Chaos uses actual same-level cast')
    reset();e=foe();lethal();choose('dodge','defense');let rolls=0;chance=()=>++rolls===3
    damageRoll=()=>150;enemyAttackPlayer(e,true,1,null,{fixedHitChance:.5})
    check(player.hp===100&&cd()===700&&rolls===3,'retry one failed dodge without rerolling damage or critical')
    reset();e=foe();lethal();choose('dodge','defense');player.inventory.push(sample('grim_bargain'));enemyAttackPlayer(e,true,1,null,{fixedHitChance:.5})
    check(player.hp===1&&cd()===700&&player.omens.grimPact,'failed retry starts cooldown then falls through to bargain')
    reset();e=foe();lethal();player.equip.shield={kind:'shield',name:'Shield',base:'Shield',def:0};shieldingBlockChance=()=>.4
    choose('block','defense');rolls=0;chance=()=>++rolls===4;player.inventory.push(sample('defiance'))
    fixed(e);check(player.hp===50&&cd()===700&&rolls===4,'retry shield block reduces the original damage once')
    reset();e=foe();lethal();player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Robe',name:'Robe',def:0,abilityId:'alchemists_vest_hp',identified:true}
    player.artifactAlchemistTempHp=20;player.hp=70;player.inventory.push(sample('defiance'));choose('glance','defense');rolls=0;chance=()=>++rolls===4
    damageRoll=()=>240;fixed(e);check(player.hp===10&&player.artifactAlchemistTempHp===0&&cd()===700&&!ArtifactOmens.defianceBonus(),'retried armor deflection commits reduced damage without Defiance')
    reset();e=foe();lethal();player.inventory.push(sample('chain_of_fate'));ArtifactOmens.beginAction()
    chance=()=>true;ArtifactOmens.proc('windwalker',.5);let odds=[];chance=p=>{odds.push(p);return odds.length===3};choose('dodge','defense')
    enemyAttackPlayer(e,true,1,null,{fixedHitChance:.5});check(player.hp===100&&Math.abs(odds[2]-.6)<1e-8,'retry participates in existing Chain of Fate')
    reset();e=foe();lethal();scroll('scrollOfInvisibility');choose('scrollOfInvisibility');player.inventory.push(sample('tides_of_fate'))
    player.omens.tideDefense=1;player.equip.weapon={kind:'artifact',artifactSlot:'weapon',base:'Dagger',name:'Dagger',atk:2,abilityId:'pain_eater',identified:true}
    fixed(e);check(player.hp===100&&player.omens.tideDefense===1&&player.artifactPainEaterHits===0,'cancelled attack does not spend Tides or charge Pain Eater')
    reset();e=foe();lethal();scroll('scrollOfDeathShield');player.hp=100;damageRoll=()=>20;fixed(e)
    check(player.hp===80&&cd()===0&&player.inventory.some(i=>i.kind==='scrollOfDeathShield'),'nonlethal hit leaves intervention ready')
    reset();e=foe(40,44);lethal();scroll('scrollOfDeathShield');choose('scrollOfDeathShield');enemyRangedAttackPlayer(e,null,DEATH_BOLT_CONFIG)
    check(player.hp===1&&cd()===700&&!player.deathShieldReady,'projectile consumes and shatters the new shield')
    reset();e=foe();lethal();scroll('scrollOfDeathShield');player.hp=0;check(!absorbPlayerFatalDamage()&&cd()===0,'environmental hit does not trigger')
    reset();e=foe();scroll('scrollOfDeathShield');damageRoll=()=>150;canGetExtraWeaponAttack=()=>false
    resolveEnemyTurn=()=>fixed(enemies[0]);rngState=3242;startReplayRecording();await skipTurn()
    const snapshot=()=>JSON.stringify({turn:turnCount,hp:player.hp,cd:cd(),scroll:player.inventory.some(i=>i.kind==='scrollOfDeathShield')})
    const expected=snapshot(),record=structuredClone(replayData)
    check(record.actions.length===1&&cd()===700&&player.hp===1,'automatic cast is not an extra recorded action')
    restore(record.initialState);activeReplay=record;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of record.actions)await runReplayAction(action)
    check(snapshot()===expected&&replayRngIndex===record.rng.length,'automatic intervention replays identically')
  } finally {({chance,damageRoll,canGetExtraWeaponAttack,resolveEnemyTurn,die,log,pick,shieldingBlockChance}=original);restore(fixture);activeReplay=null}
}
