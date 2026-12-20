// Shared Node/Cypress checks for the action-local Chain of Fate proc pipeline.
async function omensChainChecks(fixture) {
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const equal=(a,b)=>Math.abs(a-b)<1e-8
  const realChance=chance, realDamage=damageRoll, realGrace=canGetExtraWeaponAttack, realLog=log
  const restore=save=>{loadGameFromObject(structuredClone(save),{isReplayInit:true});replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=true}
  const sample=(id,noun='Skull')=>{const it=makeArtifactTrinket(noun,ARTIFACT_EFFECTS.find(e=>e.tier===3),0,id);it.curse=null;it.identified=true;return it}
  const reset=()=>{
    chance=realChance;damageRoll=realDamage;canGetExtraWeaponAttack=realGrace;restore(fixture)
    enemies=[];groundItems=[];npcs=[];occupied=new Set();player.inventory=[sample('chain_of_fate')]
    player.equip={weapon:null,shield:null,armor:null};player.race='human';player.godMode=false;player.hp=player.maxHp=500;player.invisibleTurns=0
    for(const {key} of PLAYER_MONSTER_STATUS_DEFS)clearPlayerMonsterStatus(key)
    player.omens=ArtifactOmens.freshState();player.wayfaring=ArtifactWayfaring.freshState();currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;turnCount=1;spawnPoint={x:10,y:10}
    for(let y=30;y<=50;y++)for(let x=30;x<=50;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));foragedTiles.delete(keyXY(x,y))}
    resetSwimming();invalidateUndergroundFov();snapCameraToPlayer();discoverPlayerSight('arrival')
  }
  const foe=(extra={})=>{const e=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,baseName:'Goblin',x:41,y:40,level:0,levelKind:'surface',alive:true,hp:500,maxHp:500,atk:5,spd:5,aware:true,sleeping:false,alarmed:false,equipment:null,abilities:[],...extra});occupied.add(keyXY(e.x,e.y));return e}
  const gear=(id,slot='weapon')=>slot==='weapon'?{kind:'artifact',artifactSlot:'weapon',base:'Dagger',name:'Dagger',atk:4,grace:3,abilityId:id,identified:true}:
    {kind:'artifact',artifactSlot:'armor',base:'Robe',name:'Robe',def:0,abilityId:id,identified:true}
  const calls=[];let outcomes=[]
  const script=(...results)=>{calls.length=0;outcomes=results;chance=p=>{calls.push(p);return outcomes.shift()??false}}
  const proc=ArtifactOmens.proc
  const lines=[]
  try {
    reset();log=m=>lines.push(m)
    player.inventory.push(sample('chain_of_fate'))
    const scope=recordReplayAction({type:'move',dx:1,dy:0})
    script(true,true,true,true,false,true,true,true,true)
    check(proc('second_chance',.5),'first success')
    check(chance(.05),'ordinary roll stays independent')
    check(proc('lifesteal',.3,null,false),'legacy ineligible roll is unboosted and ignored')
    check(proc('poison',.2),'second power succeeds')
    check(!proc('slow',.3),'failure breaks chain')
    check(proc('windwalker',.4),'new ordinary success restarts chain')
    check(!proc('blindness',.1,()=>false),'successful roll without effect is not a successful activation')
    check(proc('petrify',.1),'another unboosted success')
    check(proc('cursed_reflection',.95),'cap at 100%')
    const expected=[.5,.05,.3,.3,.4,.4,.2,.1,1]
    check(calls.length===expected.length&&calls.every((v,i)=>equal(v,expected[i])),`correct chain odds: ${calls}`)
    check(lines.filter(m=>m.includes('Chain of Fate empowers')).length===1,'one meaningful chain message per action, even with duplicates')
    check(ArtifactOmens.pendingChainAction(),'partially resolved chain cannot be exported')
    finishRecordedReplayAction(scope);check(!ArtifactOmens.pendingChainAction(),'no-turn scope closes without recording')
    const oldScope=recordReplayAction({type:'move',dx:1,dy:0});script(true,true)
    proc('poison',.2)
    const nextScope=recordReplayAction({type:'move',dx:0,dy:1})
    finishRecordedReplayAction(oldScope)
    proc('poison',.2)
    check(calls.every(p=>equal(p,.2))&&ArtifactOmens.pendingChainAction(),'new action resets bonus and older finally cannot close it')
    finishRecordedReplayAction(nextScope)
    ArtifactOmens.beginAction();script(true,false,true)
    proc('poison',.2);check(proc('earthmaw',.1,null,true,true),'boost lowers resistance to zero')
    proc('windwalker',.4);check(equal(calls[1],0)&&equal(calls[2],.5),'Earthmaw transfers successful resistance check')
    player.inventory=[];ArtifactOmens.inventoryChanged();script(true,true);proc('poison',.2);proc('windwalker',.4)
    check(equal(calls[0],.2)&&equal(calls[1],.4),'without chain all probabilities stay unchanged')
    player.inventory=[sample('chain_of_fate')];player.inventory[0].identified=false;lines.length=0
    ArtifactOmens.beginAction();script(true,true);proc('poison',.2);proc('windwalker',.4)
    check(lines.some(m=>m.includes('strange magic'))&&!lines.some(m=>m.includes('Chain of Fate')),'unidentified power is not spoiled')
    ArtifactOmens.endAction()
    // Real melee and GRACE paths: Second Chance grants a retry, Cruel Destiny
    // doubles the first Poison roll, then the chain adds 10 percentage points.
    reset();player.inventory.push(sample('second_chance'),sample('cruel_destiny'));player.equip.weapon=gear('poison')
    let a=foe();player.omens.cruelDestiny=[a.id]
    damageRoll=()=>20;canGetExtraWeaponAttack=()=>true
    ArtifactOmens.beginAction();script(true,true,false,false,false,true,false,false,false,false)
    check(await playerAttackEnemy(a),'ordinary strike succeeds after retry')
    check(a.hp===460&&a.poisonTurns>0&&!player.omens.cruelDestiny.length,'GRACE and poison resolved')
    check(equal(calls[5],.5)&&equal(calls[9],.3),`Cruel Destiny + Chain then GRACE chain: ${calls}`)
    player.inventory.push(sample('cursed_reflection'),sample('windwalker','Feather'))
    a.abilities=['root'];ArtifactOmens.beginAction();script(true,true,true)
    applyEnemyContactStatuses(a);ArtifactWayfaring.onDodge()
    check(ArtifactOmens.enemyRooted(a)&&player.wayfaring.windwalkerReady&&equal(calls[1],.4)&&equal(calls[2],.5),'root proc stays ordinary, reflection links to Windwalker')
    ArtifactOmens.endAction()
    // A real Blindness proc has an incidental second roll, not a new proc.
    player.equip.weapon=gear('blindness');a.artifactBlindAggroPenalty=false;a.artifactBlindAtkPenalty=0;a.atk=5
    ArtifactOmens.beginAction();script(true,true,true,true)
    proc('second_chance',.5);applyArtifactMeleeStatuses(a,20);proc('windwalker',.4)
    check(a.artifactBlindAggroPenalty&&calls.length===4&&equal(calls[1],.2)&&equal(calls[2],.5)&&equal(calls[3],.5),'Blindness variant is an unmodified secondary roll')
    // A full-HP Lifesteal cannot consume a pending chain or start a new one.
    player.hp=playerMaxHp();ArtifactOmens.beginAction();script(true,true,true)
    proc('second_chance',.5);check(!applyLifesteal({attacker:player,effectiveDamage:30,source:'player'}),'full HP cannot benefit from Lifesteal');proc('windwalker',.4)
    check(equal(calls[1],.3)&&equal(calls[2],.5),'ineligible Lifesteal leaves the next boost intact')
    // Bulwark Evasion is an artifact defense, but ordinary defense rolls are not.
    player.equip.armor=gear('bulwark_evasion','armor');player.artifactEvasionPrepared=true
    ArtifactOmens.beginAction();script(true,false,true)
    proc('second_chance',.5);check(!ArtifactOmens.defenseRoll(.25,{}),'ordinary dodge failed')
    check(artifactIncomingHit(10,a,{}).evaded&&equal(calls[2],.4),'Bulwark takes the bonus after ordinary defense roll')
    ArtifactOmens.endAction()
    // Fixed-seed real action sequence, save/restore and exact replay comparison.
    reset();player.inventory.push(sample('second_chance'),sample('cursed_reflection'),sample('windwalker','Feather'))
    player.equip.weapon=gear('poison');player.equip.armor=gear('bulwark_evasion','armor');a=foe({abilities:['root']})
    rngState=3242;lines.length=0;startReplayRecording()
    for(let i=0;i<8;i++)await tryMove(1,0)
    const snapshot=()=>JSON.stringify({turn:turnCount,hp:player.hp,root:player.rootTurns,xy:[player.x,player.y],omens:player.omens,wayfaring:player.wayfaring,foes:enemies.map(e=>[e.id,e.hp,e.x,e.y,e.poisonTurns,e.omensRootUntil,e.rootReadyTurn])})
    const expectedState=snapshot(),record=structuredClone(replayData),saved=structuredClone(buildSaveObject())
    check(record.actions.length===8&&lines.some(m=>m.includes('Chain of Fate empowers')),'seeded gameplay actually triggers a successful linked proc')
    check(!ArtifactOmens.pendingChainAction(),'completed turns leave no pending chain')
    restore(saved);check(snapshot()===expectedState&&!ArtifactOmens.pendingChainAction(),'stable save restores all state, not an expired chain')
    restore(record.initialState);activeReplay=record;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of record.actions)await runReplayAction(action)
    check(snapshot()===expectedState&&replayRngIndex===record.rng.length,'chain replay has identical results and RNG consumption')
  } finally {chance=realChance;damageRoll=realDamage;canGetExtraWeaponAttack=realGrace;log=realLog;restore(fixture);activeReplay=null}
}
