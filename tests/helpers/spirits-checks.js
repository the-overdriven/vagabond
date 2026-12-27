// Shared Node/Cypress checks of Spirits mechanics.
async function spiritsChecks(fixture) {
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const original={log,spawnDamageNumber,chance,damageRoll,canGetExtraWeaponAttack,enemyTurn,npcTurn,resolveEnemyPhase}
  const restore=save=>{loadGameFromObject(structuredClone(save),{isReplayInit:true});replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=true}
  const sample=(id,noun='Lantern')=>makeArtifactTrinket(noun,ARTIFACT_EFFECTS.find(e=>e.tier===3),0,id)
  const place=(kind='skeleton',extra={})=>({kind,x:40,y:40,level:0,looted:false,...extra})
  const lines=[]
  restore(fixture)
  const reset=()=>{
    restore(fixture);log=m=>lines.push(m);spawnDamageNumber=()=>{};lines.length=0
    enemies=[];groundItems=[];npcs=[];occupied=new Set();player.inventory=[];player.equip={weapon:null,shield:null,armor:null};player.godMode=false;player.race='human';player.lvl=20;player.baseAtk=20;player.baseDef=20;player.baseSpd=10;player.baseMf=0;player.hp=player.maxHp=100;player.curseDebuffs=[];player.spirits=ArtifactSpirits.freshState();player.wayfaring=ArtifactWayfaring.freshState();player.omens=ArtifactOmens.freshState();currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;turnCount=12;spawnPoint={x:10,y:10};consecutiveWaitTurns=0
    for(let y=35;y<=45;y++)for(let x=35;x<=45;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));foragedTiles.delete(keyXY(x,y))}
    resetSwimming();invalidateUndergroundFov();snapCameraToPlayer();discoverPlayerSight('arrival')
  }
  try {
    reset()
    const item=noun=>({kind:'artifact',artifactSlot:'trinket',noun,tier:3})
    const enabled=['soul_vessel','command','exorcism','ancestral_spirit','soul_link','last_rites','time_shift','soul_sacrifice']
    check(ARTIFACT_ABILITIES.domains.spirits.length===8,'eight catalog powers')
    check(JSON.stringify(artifactDomains(item('Idol')))===JSON.stringify(['geomancy','omens','spirits']),'Idol keeps all three domains')
    check(JSON.stringify(artifactDomains(item('Skull')))===JSON.stringify(['omens','spirits']),'Skull keeps Omens')
    check(JSON.stringify(artifactDomains(item('Lantern')))===JSON.stringify(['spirits','cunning']),'Lantern shares Spirits and Cunning')
    const cunning=ARTIFACT_ABILITIES.domains.cunning.filter(id=>ARTIFACT_ABILITIES.abilities[id].enabled)
    check(JSON.stringify(artifactAbilityPool(item('Lantern')))===JSON.stringify([...new Set([...enabled,...cunning])]),'Lantern rolls the union of completed Spirits and Cunning powers')
    check(enabled.every(id=>artifactAbilityPool(item('Idol')).includes(id)),'union includes every enabled Spirits power')
    check(artifactAbilityPool({...item('Lantern'),tier:5}).includes('command'),'Command enemy tier cap does not affect artifact generation')
    const ancestral=sample('ancestral_spirit');ancestral.identified=false;ancestral.curse=null
    for(const [race,stat,get,expected] of [['orc','atk',()=>raceBonus('atk'),6],['dwarf','def',()=>raceBonus('def'),7],['catling','spd',()=>raceBonus('spd'),6],['leprechaun','mf',()=>raceBonus('mf'),5],['elf','grace',()=>raceGrace(),2],['halfling','aggro',()=>raceAggroMod(),-1]]){
      player.race=race;player.inventory=[];check(get()===expected,race+' baseline');player.inventory=[ancestral,ancestral];check(get()===2*expected,race+' doubles only racial component')
    }
    player.race='human';check(Math.abs(xpMultiplier()-1.4)<1e-8,'human XP')
    player.race='wyrdling';check(consumablePower(100)===150,'wyrdling amplification')
    player.race='troll';player.hp=80;tickRaceRegen();check(player.hp===82,'troll regen pulse')
    player.inventory.push(sample('endurance','Feather'));player.hp=50;player.wayfaring.enduranceSteps=artifactRule('endurance','steps')-1;ArtifactWayfaring.ordinaryStep();ArtifactWayfaring.finishTurn();check(player.hp===50+Math.floor(playerMaxHp()*artifactRule('endurance','healFraction'))+2,'Endurance uses enhanced troll pulse')
    player.inventory=[ancestral]
    player.race='merling';const permanent=playerDef(true);map[40][40]='water';const before=playerDef();player.inventory=[];check(before-playerDef()===3,'merling swimming defense');player.inventory=[ancestral];check(playerDef(true)===permanent,'swimming defense excluded from highscores');player.hp=80;ArtifactSpirits.tickRegeneration();check(player.hp===81,'merling swimming regeneration');map[40][40]='ice';check(ArtifactSpirits.swimDefense()===0,'ice is not swimming')
    reset();const ghost=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Ghost,baseName:'Ghost',x:41,y:40,level:0,alive:true,hp:500,maxHp:500,aware:true,sleeping:false}, {presentAtSpawn:true})
    check(!enemyCanReceivePlayerFear(ghost)&&!applyEnemyFear(ghost,6),'normal undead fear immunity')
    check(ArtifactSpirits.etherealBlocksWeapon(ghost,null)&&ArtifactSpirits.etherealBlocksWeapon(ghost,{kind:'weapon'}),'mundane attacks blocked')
    player.inventory=[sample('exorcism')];player.inventory[0].identified=false
    check(enemyCanReceivePlayerFear(ghost)&&applyEnemyFear(ghost,6)&&ghost.fearTurns===6,'unidentified passive bypasses Fear immunity')
    check(!ArtifactSpirits.etherealBlocksWeapon(ghost,null)&&!ArtifactSpirits.etherealBlocksWeapon(ghost,{kind:'weapon'}),'mundane attacks permitted')
    check(!lines.some(s=>s.includes('Exorcism')),'hidden passive does not leak name')
    const exorcism=player.inventory[0];ghost.abilities=['ethereal'];ghost.fearTurns=0;ghost.equipment=null;chance=()=>false;damageRoll=()=>20;canGetExtraWeaponAttack=()=>false
    player.inventory=[];let hp=ghost.hp;await playerAttackEnemy(ghost,'grace');check(ghost.hp===hp,'actual unarmed strike is blocked')
    player.inventory=[exorcism];await playerAttackEnemy(ghost,'grace');check(ghost.hp<hp,'actual unarmed strike bypasses Ethereal')
    ghost.x=44;ghost.y=40;rebuildActiveLevelOccupancy();player.equip.weapon=makeShortBowItem();player.equip.weapon.mod=null;player.inventory=[createItem('arrows',{count:3})];enemyTurn=()=>{turnCount++};npcTurn=()=>{}
    hp=ghost.hp;check(shootEnemy(ghost)&&ghost.hp===hp,'mundane bow is blocked')
    player.inventory.push(exorcism);check(shootEnemy(ghost)&&ghost.hp<hp,'actual bow shot bypasses Ethereal')
    check(!lines.some(s=>s.includes('Exorcism')),'unidentified bypass does not name power')
    ;({chance,damageRoll,canGetExtraWeaponAttack,enemyTurn,npcTurn}=original)
    reset();const rite=sample('last_rites');rite.identified=true;rite.curse=null;player.inventory=[rite]
    for (const remains of [place('skeleton',{dungeonKey:{keyId:'test',progressionKey:true}}),place('explorerremains'),place('deadbody',{gear:{kind:'weapon'}}),place('playerremains'),place('skeleton',{adaptiveEventId:'event'}),place('skeleton',{looted:true}),place('skeleton',{level:-1})]) {
      groundItems=[remains];const old=JSON.stringify(remains),turn=turnCount,seed=rngState
      check(!ArtifactSpirits.activate(0)&&JSON.stringify(remains)===old&&turnCount===turn&&rngState===seed,'protected/invalid remains preserve state and RNG')
      check(lines.at(-1)==='You cannot perform the ritual here.','one generic refusal')
    }
    groundItems=[place('skeleton',{hasLoot:false})];player.inventory[0].identified=false
    check(!ArtifactSpirits.activate(0)&&!groundItems[0].looted,'unidentified active unavailable')
    player.inventory[0].identified=true
    rngState=3242;startReplayRecording();const start=turnCount;check(ArtifactSpirits.activate(0),'ritual succeeds without ordinary loot');check(turnCount===start+1&&groundItems[0].looted&&ArtifactSpirits.blessing(),'exactly one turn and one blessing');check(activePlayerStatuses().some(s=>s.id==='spirits-last-rites'),'blessing HUD')
    finishRecordedReplayAction();const record=structuredClone(replayData)
    const snapshot=()=>JSON.stringify({turn:turnCount,blessing:ArtifactSpirits.blessing(),looted:groundItems[0].looted,hp:player.hp,atk:playerAtk(),def:playerDef(),gold:player.gold})
    const expected=snapshot(),save=structuredClone(buildSaveObject());restore(save);check(snapshot()===expected,'save preserves ritual and blessing')
    restore(record.initialState);activeReplay=record;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of record.actions)await runReplayAction(action)
    check(snapshot()===expected&&replayRngIndex===record.rng.length,'ritual replay preserves outcomes and RNG')
    restore(save);player.spirits.lastRitesBlessing='atk';check(playerAtk()-playerAtk(true)===Math.floor(playerAtk(true)*.2),'ATK blessing excluded from permanent stats');player.spirits.lastRitesBlessing='def';check(playerDef()-playerDef(true)===Math.floor(playerDef(true)*.2),'DEF blessing excluded from permanent stats');player.spirits.lastRitesBlessing='regen';player.hp=80
    for (turnCount=13;turnCount<18;turnCount++) ArtifactSpirits.tickRegeneration()
    check(player.hp===80,'Last Rites waits five intervening turns')
    ArtifactSpirits.tickRegeneration();check(player.hp===81,'Last Rites heals one HP every sixth turn')
    const second=sample('last_rites');second.identified=false;player.inventory.push(second);const removed=player.inventory.shift();ArtifactWayfaring.inventoryChanged(removed);check(ArtifactSpirits.blessing()==='regen','another copy retains blessing');const secondSave=structuredClone(buildSaveObject());restore(secondSave);check(ArtifactSpirits.blessing()==='regen','unidentified remaining copy saves correctly');const last=player.inventory.pop();ArtifactWayfaring.inventoryChanged(last);check(!player.spirits.lastRitesBlessing,'loss of last copy clears blessing');carryItem(last);check(!ArtifactSpirits.blessing(),'reacquisition does not restore blessing')
    player.spirits.lastRitesBlessing='atk';ArtifactSpirits.clearBlessing(false);check(!ArtifactSpirits.blessing(),'death hook clears blessing')
    // Sacrifice: same spell, one turn, preserved scroll, real HP cost only.
    reset();const sacrifice=sample('soul_sacrifice');sacrifice.identified=true
    const fear=createItem('scrollOfFear',{count:2}), fire=createItem('scrollOfFireball',{count:2}), shield=createItem('scrollOfDeathShield',{count:1})
    const endurance=sample('endurance','Feather');endurance.curse=null
    player.inventory=[sacrifice,fear,fire,shield,endurance];ensureReplayItemIds();player.hp=playerMaxHp()
    const choice=scroll=>({scrollReplayId:scroll.replayId})
    const cost=ArtifactSpirits.sacrificeCost(fear.kind), startHp=player.hp, turn0=turnCount
    player.wayfaring.enduranceSteps=3;player.artifactRetributionStored=0;player.artifactPainEaterHits=0
    player.hp=cost;const beforeInvalid=rngState
    check(!ArtifactSpirits.activate(0,choice(fear))&&player.hp===cost&&rngState===beforeInvalid&&turnCount===turn0,'fatal cost is rejected without RNG')
    player.hp=startHp;check(ArtifactSpirits.activate(0,choice(fear)),'Fear sacrifice succeeds')
    check(player.hp===startHp-cost&&fear.count===2&&turnCount===turn0+1,'exact HP cost, scroll retained and one tick')
    check(player.wayfaring.enduranceSteps===3&&player.artifactRetributionStored===0&&player.artifactPainEaterHits===0,'sacrifice is not reactive damage or Endurance interruption')
    player.hp=playerMaxHp();player.deathShieldReady=true
    check(!ArtifactSpirits.activate(0,choice(shield))&&shield.count===1,'already prepared Death Shield is rejected')
    player.deathShieldReady=false;const preAim={hp:player.hp,turn:turnCount,rng:rngState}
    check(ArtifactSpirits.activate(0,choice(fire))&&fireballAim?.sacrifice===sacrifice,'sacrifice uses shared targeting')
    cancelFireballTargeting();check(player.hp===preAim.hp&&turnCount===preAim.turn&&rngState===preAim.rng&&fire.count===2,'canceling aim is free')
    check(!await castFireball(2,47,40,sacrifice)&&player.hp===preAim.hp&&turnCount===preAim.turn&&rngState===preAim.rng,'invalid target is free')
    startReplayRecording();const fireCost=ArtifactSpirits.sacrificeCost(fire.kind)
    check(await castFireball(2,45,40,sacrifice),'Fireball sacrifice succeeds')
    check(player.hp===preAim.hp-fireCost&&fire.count===2&&turnCount===preAim.turn+1,'aimed sacrifice charges exactly once')
    const fireRecord=structuredClone(replayData),fireSnapshot=()=>JSON.stringify({turn:turnCount,hp:player.hp,count:player.inventory.find(i=>i.kind==='scrollOfFireball').count,endurance:player.wayfaring.enduranceSteps})
    const fireExpected=fireSnapshot();restore(fireRecord.initialState);activeReplay=fireRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of fireRecord.actions)await runReplayAction(action)
    check(fireSnapshot()===fireExpected&&replayRngIndex===fireRecord.rng.length,'sacrificed Fireball replays with the same payment and RNG')
    // Time Shift: no activation tick; stopped phases preserve prepared Wayfaring skip.
    reset();const time=sample('time_shift');time.identified=true
    const long=sample('longstrider','Feather');long.curse=null
    const weaver=sample('curseweaver','Skull');weaver.curse=null
    player.inventory=[time,long,weaver];player.wayfaring.longstriderSkip=true
    let calls=0;resolveEnemyPhase=()=>{calls++};const timeStart=turnCount
    // One native saturation fill while stopped, restoring the drawing state.
    const shadeCalls=[],shadeCtx={canvas:{width:320,height:240},globalCompositeOperation:'source-over',globalAlpha:.8,fillStyle:'#abc',
      save(){this.saved=[this.globalCompositeOperation,this.globalAlpha,this.fillStyle]},
      restore(){[this.globalCompositeOperation,this.globalAlpha,this.fillStyle]=this.saved},
      fillRect(...args){shadeCalls.push([...args,this.globalCompositeOperation,this.globalAlpha,this.fillStyle])}}
    drawTimeShiftMonochrome(shadeCtx);check(shadeCalls.length===0,'no desaturation before activation')
    check(ArtifactSpirits.activate(0)&&turnCount===timeStart&&ArtifactSpirits.timeShift().remainingActions===5,'free activation')
    const shadeRng=rngState,shadeState=JSON.stringify(ArtifactSpirits.timeShift())
    drawTimeShiftMonochrome(shadeCtx)
    check(JSON.stringify(shadeCalls)==='[[0,0,320,240,"saturation",1,"#808080"]]','one neutral saturation fill across the scene')
    check(shadeCtx.globalCompositeOperation==='source-over'&&shadeCtx.globalAlpha===.8&&shadeCtx.fillStyle==='#abc','original drawing state restored for player')
    const unsupportedCtx={canvas:shadeCtx.canvas,save(){},restore(){},get globalCompositeOperation(){return 'source-over'},set globalCompositeOperation(value){},fillRect(){throw Error('unsupported blend must not cover the scene')}}
    check(!drawTimeShiftMonochrome(unsupportedCtx),'unsupported native blend leaves the scene untouched')
    check(monochromeColor('#ff0000')==='rgb(77,77,77)'&&monochromeColor('rgba(0,255,0,0.95)')==='rgba(150,150,150,0.95)','foreground palette preserves alpha and luminance')
    // Actual canvas pixels are verified by the existing Cypress spec only.
    if (typeof CanvasRenderingContext2D !== 'undefined') {
      const layer=document.createElement('canvas');layer.width=4;layer.height=2
      const c=layer.getContext('2d',{willReadFrequently:true})
      c.fillStyle='#ff0000';c.fillRect(0,0,4,2);drawTimeShiftMonochrome(c)
      const rgb=(x,y)=>Array.from(c.getImageData(x,y,1,1).data)
      const g=rgb(0,0);check(g[0]===g[1]&&g[1]===g[2]&&Math.abs(g[0]-77)<=2&&g[3]===255,'scene grayscale preserves luminance')
      c.fillStyle='#00ff00';c.fillRect(1,0,1,1);check(rgb(1,0).join(',')==='0,255,0,255','player drawn afterward retains color')
      const source=document.createElement('canvas');source.width=2;source.height=1
      const sourceCtx=source.getContext('2d');sourceCtx.fillStyle='rgba(0,0,255,.5)';sourceCtx.fillRect(0,0,1,1)
      const mono=monochromeSprite(source),data=Array.from(mono.getContext('2d').getImageData(0,0,2,1).data)
      check(monochromeSprite(source)===mono&&data[0]===data[1]&&data[1]===data[2]&&Math.abs(data[3]-128)<=1&&data[7]===0,'gray foreground sprite is cached and retains transparency')
      c.drawImage(mono,1,0);const covered=rgb(1,0);check(covered[1]>covered[0]&&covered[0]===covered[2],'gray foreground occludes the colored player normally')
      check(sourceCtx.getImageData(0,0,1,1).data[2]===255,'original cached sprite remains colored')
    }
    check(rngState===shadeRng&&JSON.stringify(ArtifactSpirits.timeShift())===shadeState,'desaturation is presentation only')
    check(!ArtifactSpirits.activate(0)&&ArtifactWayfaring.cooldownRemaining('time_shift')===500,'duplicate activation blocked')
    const foe=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,baseName:'Goblin',x:41,y:40,level:0,alive:true,hp:500,maxHp:500,aware:true,sleeping:false,abilities:['evades']});alarmEnemy(foe)
    const reactionRng=rngState,foePosition=keyXY(foe.x,foe.y)
    check(!tryEvadePlayerAttack(foe)&&!enemyAttackPlayer(foe)&&!enemyRangedAttackPlayer(foe),'immediate active reactions are blocked')
    reactToInvisibleAttack(foe,30);check(rngState===reactionRng&&keyXY(foe.x,foe.y)===foePosition,'frozen reactions consume no RNG or movement')
    player.poisonTurns=2;const poisonedHp=player.hp
    for(let i=0;i<5;i++){check(ArtifactSpirits.blocksEnemyActions(),'all five actions frozen');enemyTurn();check(calls===0,'no enemy phase during freeze')}
    check(turnCount===timeStart+5&&player.poisonTurns===0&&player.hp===poisonedHp-2,'world turns and poison continue')
    check(ArtifactSpirits.debtOwed()===10&&player.wayfaring.longstriderSkip,'fifth action starts debt but preserves skip')
    check(activePlayerStatuses().some(s=>s.id==='spirits-temporal-debt'),'debt HUD')
    shadeCalls.length=0;drawTimeShiftMonochrome(shadeCtx);check(shadeCalls.length===0,'no desaturation during debt')
    const source=ArtifactSpirits.timeShift().curseSourceId,stackCount=ArtifactOmens.curseweaverStacks()
    check(stackCount===1,'debt and carried source count once');player.inventory.shift();ArtifactWayfaring.inventoryChanged(time)
    check(ArtifactOmens.curseweaverStacks()===stackCount&&ArtifactSpirits.timeShift().curseSourceId===source,'removed source leaves debt curse')
    const debtSave=structuredClone(buildSaveObject());restore(debtSave);check(ArtifactSpirits.debtOwed()===10&&ArtifactSpirits.timeShift().curseSourceId===source,'debt survives save/load')
    enemyTurn();check(calls===1&&ArtifactSpirits.debtOwed()===9&&!player.wayfaring.longstriderSkip,'Longstrider skip plus one debt phase')
    enemies=[];enemyTurn();check(calls===2&&ArtifactSpirits.debtOwed()===9,'no debt payment in empty area')
    resolveEnemyPhase=original.resolveEnemyPhase
    reset();const timeReplay=sample('time_shift');timeReplay.identified=true;player.inventory=[timeReplay]
    startReplayRecording();check(ArtifactSpirits.activate(0),'recorded Time Shift');await skipTurn();await skipTurn()
    const timeRecord=structuredClone(replayData),timeSnapshot=()=>JSON.stringify({turn:turnCount,state:player.spirits.timeShift,cooldown:ArtifactWayfaring.cooldownRemaining('time_shift')})
    const timeExpected=timeSnapshot(),timeSave=structuredClone(buildSaveObject());restore(timeSave);check(timeSnapshot()===timeExpected,'stopped actions survive save/load')
    restore(timeRecord.initialState);activeReplay=timeRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of timeRecord.actions)await runReplayAction(action)
    check(timeSnapshot()===timeExpected&&replayRngIndex===timeRecord.rng.length,'Time Shift activation and stopped turns replay deterministically')
    shadeCalls.length=0;shadeCtx.canvas.width=480;shadeCtx.canvas.height=360;drawTimeShiftMonochrome(shadeCtx);check(shadeCalls.length===1&&shadeCalls[0][2]===480&&shadeCalls[0][3]===360,'desaturation follows restored state and resized viewport')
    ArtifactSpirits.clearTimeShift();check(!ArtifactSpirits.blocksEnemyActions()&&!ArtifactSpirits.debtOwed()&&ArtifactWayfaring.cooldownRemaining('time_shift')>0,'death cleanup does not reset cooldown')
    shadeCalls.length=0;drawTimeShiftMonochrome(shadeCtx);check(shadeCalls.length===0,'no desaturation after cleanup')
    {
    // Soul Link: valid activation does not sample UI visibility, and invalid
    // activation must be entirely free (even with an invisible shimmer).
    reset();const linkItem=sample('soul_link');linkItem.identified=true;player.inventory=[linkItem]
    const linkedEnemy=(name,x,y,extra={})=>addEnemy({...ENEMY_TEMPLATE_BY_NAME[name],baseName:name,x,y,level:0,levelKind:'surface',alive:true,hp:100,maxHp:100,aware:true,sleeping:false,...extra}, {presentAtSpawn:true})
    const a=linkedEnemy('Boar',41,40),b=linkedEnemy('Ghost',42,40,{invisibleUntilTurn:turnCount+4})
    const invalidLink={rng:rngState,turn:turnCount}
    check(!ArtifactSpirits.activate(0)&&rngState===invalidLink.rng&&turnCount===invalidLink.turn&&!ArtifactSpirits.link(),'invisible enemy excluded; invalid link spends no RNG or turn')
    b.invisibleUntilTurn=0;resolveEnemyPhase=()=>{}
    const activateLink=(cursed=false)=>{
      const savedChance=chance;chance=p=>p===artifactRule('soul_link','curseChance')?cursed:savedChance(p)
      try{check(ArtifactSpirits.activate(0),'link activation')}finally{chance=savedChance}
    }
    activateLink();check(turnCount===invalidLink.turn+1&&ArtifactSpirits.linkRemaining()===30&&ArtifactWayfaring.cooldownRemaining('soul_link')===499,'normal link duration and shared cooldown')
    check(ArtifactSpirits.link().ids.includes(a.id)&&ArtifactSpirits.link().ids.includes(b.id)&&activePlayerStatuses().some(s=>s.id==='spirits-soul-link'),'two distinct enemy IDs and HUD')
    damageEnemyHp(a,9,{playerCredit:true});check(a.hp===91&&b.hp===95,'ceil half of actual damage, Ethereal bypass, no recursion')
    b.immunityUntilTurn=turnCount+4;damageEnemyHp(a,8,{playerCredit:true});check(a.hp===83&&b.hp===95,'immunity blocks transfer');b.immunityUntilTurn=0
    b.abilities.push('deathShield');b.hp=2;damageEnemyHp(a,8,{playerCredit:true});check(b.hp===1&&b.deathShieldUsed&&ArtifactSpirits.validLink(),'recipient death shield saves without breaking link')
    // Primary source's shield preserves one HP; damage saved by it does not transfer.
    a.abilities.push('deathShield');a.hp=3;b.hp=100;damageEnemyHp(a,80,{playerCredit:true});absorbEnemyFatalHit(a)
    check(a.hp===1&&b.hp===99&&ArtifactSpirits.validLink(),'source shield preserves one HP for transfer')
    a.hp=5;b.hp=100;const beforeKill=player.kills;damageEnemyHp(a,80,{playerCredit:true});check(b.hp===97,'overkill uses only 5 HP');killEnemy(a,true,'test');check(!ArtifactSpirits.link()&&player.kills===beforeKill+1,'primary death breaks link once')
    reset();const areaItem=sample('soul_link');areaItem.identified=true;player.inventory=[areaItem]
    const c=linkedEnemy('Boar',43,40),d=linkedEnemy('Boar',44,40);activateLink();const areaHp=[c.hp,d.hp]
    const savedRand=randInt;randInt=(lo,hi)=>lo===itemDefinition('scrollOfFireball').effect.minDamage&&hi===itemDefinition('scrollOfFireball').effect.maxDamage?10:savedRand(lo,hi)
    try{resolveFireballEffect({x:43,y:40,providedTiles:[{x:43,y:40},{x:44,y:40}],aftershock:false,includePlayer:false})}finally{randInt=savedRand}
    check(c.hp===areaHp[0]-15&&d.hp===areaHp[1]-15,'both AoE hits transfer independently')
    c.poisonTurns=1;c.poisonDamageRemaining=3;c.poisonDamagePerTurn=3;c.poisonAppliedTurn=turnCount-2
    const oldPoison=[c.hp,d.hp];tickEnemyPoison();check(c.hp===oldPoison[0]-3&&d.hp===oldPoison[1]-2,'player poison transfers independently')
    // A linked death out of sight gets ordinary kill credit and ground loot,
    // but no species name or remote loot announcement.
    d.hp=1;d.abilities.push('invisibility');d.invisibleUntilTurn=turnCount+2;d.name='Unseen linked creature';const oldKills=player.kills;lines.length=0
    damageEnemyHp(c,4,{playerCredit:true});check(!d.alive&&player.kills===oldKills+1&&!ArtifactSpirits.link(),'linked kill credited exactly once');check(!lines.some(s=>s.includes('Unseen linked creature')),'hidden linked death does not name target')
    reset();const cursedItem=sample('soul_link');cursedItem.identified=true;const disguise=sample('blessing_in_disguise','Skull'),curseWeaver=sample('curseweaver','Skull');disguise.curse=null;curseWeaver.curse=null
    player.inventory=[cursedItem,disguise,curseWeaver];const e1=linkedEnemy('Boar',41,40),e2=linkedEnemy('Boar',42,40);activateLink(true)
    const l=ArtifactSpirits.link(),foe=endpointForTest(l.ids.find(id=>id!=='player'))
    function endpointForTest(id){return enemies.find(e=>e.id===id)}
    check(l.ids.includes('player')&&ArtifactOmens.curseweaverStacks()===1,'cursed bond and carried source count once')
    const startHp=player.hp;damageEnemyHp(foe,7,{playerCredit:true});check(player.hp===startHp-4&&player.omens.blessings.length===1&&l.harmAwarded,'first cursed transfer awards one blessing')
    damageEnemyHp(foe,2,{playerCredit:true});check(player.hp===startHp-5&&player.omens.blessings.length===1,'later damage not repeated blessing')
    const beforeCost=foe.hp;artifactLosePlayerHp(5,{cost:true,voluntaryOffering:true});artifactLosePlayerHp(2,{curse:true});check(foe.hp===beforeCost,'voluntary costs and periodic curses are excluded')
    artifactLosePlayerHp(5);check(foe.hp===beforeCost-3,'player damage transfers once')
    player.hp=2;player.deathShieldReady=true;damageEnemyHp(foe,8,{playerCredit:true});check(player.hp===1&&!player.deathShieldReady&&!ArtifactSpirits.linkDeathPending(),'player Death Shield protects from transfer')
    player.hp=5;player.deathShieldReady=true;const beforeFatalSource=foe.hp;artifactLosePlayerHp(80);absorbPlayerFatalDamage();check(player.hp===1&&foe.hp===beforeFatalSource-2,'source player shield reduces actual loss')
    player.hp=40;player.inventory.shift();ArtifactWayfaring.inventoryChanged(cursedItem);check(ArtifactSpirits.validLink()&&ArtifactOmens.curseweaverStacks()===1,'lost source leaves one curse and active bond')
    const linkedSave=structuredClone(buildSaveObject()),linkExpected=JSON.stringify(player.spirits.soulLink);restore(linkedSave);check(JSON.stringify(player.spirits.soulLink)===linkExpected,'active cursed link persists across save/load')
    const malformed=structuredClone(linkedSave);malformed.player.spirits.soulLink.ids=['player','enemy_missing'];let rejected=false;try{ArtifactSpirits.validate(malformed.player.spirits,malformed.player.inventory,malformed.player.omens,malformed)}catch{rejected=true}check(rejected,'missing linked enemy rejected by save validation')
    currentZ=-1;ArtifactSpirits.syncLink();check(!ArtifactSpirits.link()&&ArtifactOmens.curseweaverStacks()===0,'global Z change clears residual curse')
    reset();const fatalLink=sample('soul_link');fatalLink.identified=true;player.inventory=[fatalLink];linkedEnemy('Boar',41,40);linkedEnemy('Boar',42,40);activateLink(true)
    const fatalFoe=endpointForTest(ArtifactSpirits.link().ids.find(id=>id!=='player'));player.hp=2;player.deathShieldReady=false;damageEnemyHp(fatalFoe,6,{playerCredit:true});check(player.hp===0&&ArtifactSpirits.linkDeathPending()&&healPlayer(100)===0,'fatal transfer cannot be undone by ordinary healing')
    const originalDie=die;let deathCause=null;die=(killer,cause)=>{deathCause=cause;ArtifactSpirits.clearLink(false)}
    try{enemyTurn();check(deathCause==='soul link'&&!ArtifactSpirits.linkDeathPending(),'action boundary finalizes fatal linked damage')}finally{die=originalDie}
    // Normal replay exercises the actual RNG stream, not the forced test roll.
    reset();const replayLink=sample('soul_link');replayLink.identified=true;player.inventory=[replayLink];linkedEnemy('Boar',41,40);linkedEnemy('Boar',42,40)
    startReplayRecording();check(ArtifactSpirits.activate(0),'recorded Soul Link activation');await skipTurn()
    const linkRecord=structuredClone(replayData),linkSnapshot=()=>JSON.stringify({turn:turnCount,bond:ArtifactSpirits.link(),cooldown:ArtifactWayfaring.cooldownRemaining('soul_link'),hp:player.hp})
    const expectedLink=linkSnapshot();restore(linkRecord.initialState);activeReplay=linkRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of linkRecord.actions)await runReplayAction(action)
    check(linkSnapshot()===expectedLink&&replayRngIndex===linkRecord.rng.length,'Soul Link replay preserves endpoints, duration and RNG');replayPlaying=false;replaySimulationMode=false;activeReplay=null
    const remainingLink=ArtifactSpirits.linkRemaining();for(let i=0;i<remainingLink;i++)enemyTurn();check(!ArtifactSpirits.link(),'link lasts exactly thirty following turns')
    resolveEnemyPhase=original.resolveEnemyPhase
    // Command: invalid pair is free, the controlled actor changes target, the victim
    // spends its own phase retaliating, and a lost trinket never breaks control.
    reset();const commandItem=sample('command');commandItem.identified=true;commandItem.curse=null;player.inventory=[commandItem]
    let cg=linkedEnemy('Ghost',41,40,{abilities:['ethereal','invisibility'],invisibleUntilTurn:turnCount+4}),ct=linkedEnemy('Cyclops',42,40)
    const invalidCommand={turn:turnCount,rng:rngState}
    check(ArtifactSpirits.commandPairReason()==='Needs a visible tier 1–3 enemy','only visible high-tier enemy is ineligible')
    check(!ArtifactSpirits.activate(0)&&turnCount===invalidCommand.turn&&rngState===invalidCommand.rng,'invisible ghost is ineligible without RNG')
    cg.invisibleUntilTurn=0;resolveEnemyPhase=()=>{}
    check(ArtifactSpirits.activate(0)&&ArtifactSpirits.commandRemaining()===20&&ArtifactWayfaring.cooldownRemaining('command')===299,'Command costs one turn, shared cooldown')
    check(ArtifactSpirits.command().ghostId===cg.id&&ArtifactSpirits.command().targetId===ct.id,'distinct selected endpoints')
    check(activePlayerStatuses().some(s=>s.id==='spirits-command'),'Command HUD')
    const commandBefore=JSON.stringify(ArtifactSpirits.command()),commandSave=structuredClone(buildSaveObject());restore(commandSave)
    check(JSON.stringify(ArtifactSpirits.command())===commandBefore,'Command saved by persistent IDs')
    cg=enemies.find(e=>e.id===ArtifactSpirits.command().ghostId);ct=enemies.find(e=>e.id===ArtifactSpirits.command().targetId)
    const commandRemoved=player.inventory.shift();ArtifactWayfaring.inventoryChanged(commandRemoved)
    check(ArtifactSpirits.isCommanded(cg),'dropping command source preserves effect')
    const preCommandHP=player.hp;chance=()=>false;damageRoll=()=>10
    check(!enemyAttackPlayer(cg)&&!enemyRangedAttackPlayer(cg)&&player.hp===preCommandHP,'controlled ghost cannot attack player')
    check(!ArtifactSpirits.commandTurn(ct)&&cg.hp===100,'no retaliation before engagement')
    check(ArtifactSpirits.commandTurn(cg)&&ct.hp===90&&cg.hp===100&&ArtifactSpirits.command().engaged,'ghost attacks target without instant retaliation')
    check(ArtifactSpirits.commandTurn(ct)&&cg.hp===90,'ordinary retaliation bypasses commanded ghost Ethereal')
    check(lines.includes('Your commanded Ghost hits the Cyclops for 10 damage.') &&
      lines.includes('The Cyclops hits your commanded Ghost for 10 damage.'),'both sides of the duel are logged')
    chance=()=>true
    check(ArtifactSpirits.commandTurn(cg)&&lines.includes('Your commanded Ghost misses the Cyclops.'),
      'a missed Command attack is logged')
    chance=()=>false
    // An obstructed ranged shot must fall back, and the shared chase must
    // target the enemy, not the player or an occupied tile.
    ct.x=44;ct.y=40;rebuildActiveLevelOccupancy()
    check(!ArtifactSpirits.commandTurn(ct),'nonadjacent melee victim falls back to normal AI')
    const previousX=cg.x;const previousY=cg.y
    for(const [dx,dy] of DIRS8)occupied.add(keyXY(cg.x+dx,cg.y+dy))
    check(ArtifactSpirits.commandTurn(cg)&&cg.x===previousX&&cg.y===previousY,'blocked ghost waits and never teleports')
    rebuildActiveLevelOccupancy()
    check(ArtifactSpirits.commandTurn(cg)&&cg.x>previousX&&occupied.has(keyXY(cg.x,cg.y)),'ghost retries target using shared occupancy')
    // Ordinary shots use ammo and a clear trajectory; the player blocks a shot
    // between two monsters just as other corporeal actors do.
    cg.x=41;cg.y=40;ct.x=43;ct.y=40;ct.shooterAbility='shooterBigStones';ct.shooterMode='ranged';ct.shotsRemaining=3
    rebuildActiveLevelOccupancy();player.x=42;player.y=40
    check(!ArtifactSpirits.commandTurn(ct)&&ct.shotsRemaining===3,'player blocks monster projectile')
    player.x=40;const ghostBeforeShot=cg.hp
    check(ArtifactSpirits.commandTurn(ct)&&ct.shotsRemaining===2&&cg.hp===ghostBeforeShot-10,'ranged retaliation consumes one shot and harms commanded Ethereal ghost')
    const duelSave=structuredClone(buildSaveObject())
    cg.hp=1;ct.x=cg.x+1;ct.y=cg.y;ct.shooterAbility=null;rebuildActiveLevelOccupancy()
    check(ArtifactSpirits.commandTurn(ct)&&!cg.alive&&!ArtifactSpirits.command()&&
      lines.includes('Your commanded Ghost falls. The command ends.'),'retaliation death is distinguished from expiry')
    restore(duelSave)
    currentZ=-1;ArtifactSpirits.syncCommand();check(!ArtifactSpirits.command(),'global Z change clears command')
    chance=original.chance;damageRoll=original.damageRoll;resolveEnemyPhase=original.resolveEnemyPhase
    // Commanded melee attacks and retaliation use the ordinary enemy lunge
    // pipeline, while all combat state still resolves before presentation.
    reset();const animCommand=sample('command');animCommand.identified=true;animCommand.curse=null
    player.inventory=[animCommand];resolveEnemyPhase=()=>{}
    const animGhost=linkedEnemy('Ghost',41,40,{abilities:['ethereal']}),animCyclops=linkedEnemy('Cyclops',42,40)
    check(ArtifactSpirits.activate(0),'animation Command activates')
    chance=()=>false;damageRoll=()=>10
    replayAnimationsDisabled=false;replaySimulationMode=false;replayPlaying=false
    spawnDamageNumber=original.spawnDamageNumber;clearEnemyAnims();damageAnims=[];projectileAnims=[]
    check(ArtifactSpirits.commandTurn(animGhost),'commanded melee attack resolves')
    const ghostStrike=animGhost.attackVisualQueue?.[0]
    check(animGhost.attackVisualQueue?.length===1 &&
      animGhost.attackVisualTargets?.get(ghostStrike)?.x===animCyclops.x &&
      animGhost.attackVisualTargets?.get(ghostStrike)?.y===animCyclops.y,
      'commanded creature queues a lunge toward its enemy')
    check(enemyAttackPresentationPending(),'command lunge occupies the attack presentation window')
    check(damageAnims.some(p=>p.x===animCyclops.x&&p.y===animCyclops.y&&p.amount==='-10'&&
      p.start+p.delay>=ghostStrike+100-2&&p.start+p.delay<=ghostStrike+100+50),
      'commanded melee damage text follows the lunge impact')
    check(ArtifactSpirits.commandTurn(animCyclops),'enemy retaliation resolves')
    const cyclopsStrike=animCyclops.attackVisualQueue?.[0]
    check(animCyclops.attackVisualQueue?.length===1 &&
      animCyclops.attackVisualTargets?.get(cyclopsStrike)?.x===animGhost.x &&
      animCyclops.attackVisualTargets?.get(cyclopsStrike)?.y===animGhost.y,
      'retaliation queues the attacker lunge toward the commanded creature')
    check(enemyAttackPresentationPending(),'retaliation also uses the shared presentation window')
    check(animGhost.hp<animGhost.maxHp&&animCyclops.hp<animCyclops.maxHp,
      'combat damage resolves synchronously in both directions')
    clearEnemyAnims();damageAnims=[];projectileAnims=[];replayAnimationsDisabled=true;spawnDamageNumber=()=>{}

    // The same command path animates ranged attacks and their impact feedback.
    reset();const rangedCommand=sample('command');rangedCommand.identified=true;rangedCommand.curse=null
    player.inventory=[rangedCommand];resolveEnemyPhase=()=>{}
    const rangedActor=linkedEnemy('Kobold',41,40,{shooterAbility:'shooterArrows',shooterMode:'ranged',shotsRemaining:3})
    const rangedTarget=linkedEnemy('Cyclops',43,40)
    check(ArtifactSpirits.activate(0)&&ArtifactSpirits.isCommanded(rangedActor),'ranged Command activates')
    chance=()=>false;damageRoll=()=>10
    replayAnimationsDisabled=false;replaySimulationMode=false;replayPlaying=false
    spawnDamageNumber=original.spawnDamageNumber;clearEnemyAnims();damageAnims=[];projectileAnims=[]
    check(ArtifactSpirits.commandTurn(rangedActor),'commanded shooter fires')
    const arrow=rangedTarget.x!==rangedActor.x&&projectileAnims.find(p=>p.projectile==='arrow'&&
      p.path[0].x===rangedActor.x&&p.path.at(-1).x===rangedTarget.x)
    check(!!arrow&&arrow.duration===RANGED_CONFIG.projectileAnimationMs&&enemyAttackPresentationPending(),
      'commanded ranged attack shows a timed projectile and blocks buffered movement')
    check(damageAnims.some(p=>p.x===rangedTarget.x&&p.amount==='-10'&&
      p.start+p.delay>=arrow.start+arrow.duration-2&&p.start+p.delay<=arrow.start+arrow.duration+50),
      'ranged damage text waits for the projectile to arrive')
    clearEnemyAnims();damageAnims=[];projectileAnims=[];replayAnimationsDisabled=true;spawnDamageNumber=()=>{}
    chance=original.chance;damageRoll=original.damageRoll;resolveEnemyPhase=original.resolveEnemyPhase
    // Any hostile tier 1–3 creature is eligible, but tier 4+ is target-only.
    reset();const generalCommand=sample('command');generalCommand.identified=true;generalCommand.curse=null;player.inventory=[generalCommand]
    linkedEnemy('Cyclops',43,40);linkedEnemy('Cyclops',44,40)
    const noEligibleRng=rngState;check(ArtifactSpirits.commandPairReason()==='Needs a visible tier 1–3 enemy'&&!ArtifactSpirits.activate(0)&&rngState===noEligibleRng,'two high tier enemies cannot be controlled')
    const archer=linkedEnemy('Kobold',41,40,{shooterAbility:'shooterArrows',shooterMode:'ranged',shotsRemaining:3});rebuildActiveLevelOccupancy();resolveEnemyPhase=()=>{}
    check(ArtifactSpirits.activate(0)&&ArtifactSpirits.isCommanded(archer),'non-ghost tier two controlled against higher tier enemy')
    const ordinaryCommandSave=structuredClone(buildSaveObject());restore(ordinaryCommandSave)
    const savedArcher=enemies.find(e=>e.id===archer.id),savedVictim=enemies.find(e=>e.id===ArtifactSpirits.command().targetId)
    check(ArtifactSpirits.isCommanded(savedArcher)&&savedVictim.tier===4,'non-ghost command persists in save')
    chance=()=>false;damageRoll=()=>10;const victimHP=savedVictim.hp
    savedVictim.x=43;savedVictim.y=40;const other=enemies.find(e=>e!==savedArcher&&e!==savedVictim);other.x=44;other.y=41;rebuildActiveLevelOccupancy()
    check(ArtifactSpirits.commandTurn(savedArcher)&&savedArcher.shotsRemaining===2&&savedVictim.hp===victimHP-10,'controlled shooter attacks enemy with ordinary ammunition')
    chance=original.chance;damageRoll=original.damageRoll;resolveEnemyPhase=original.resolveEnemyPhase
    // Actual enemy phases, lethal attack and replay. No weapon-derived Soul
    // Eater summon, even if the player is carrying that power.
    reset();const replayCommand=sample('command');replayCommand.identified=true;replayCommand.curse=null;player.inventory=[replayCommand]
    cg=linkedEnemy('Ogre',41,40,{abilities:[],atk:1000,spd:50});ct=linkedEnemy('Cyclops',42,40,{hp:1,maxHp:1,spd:1})
    const killsBefore=player.kills;startReplayRecording()
    const originalSoulEater=artifactSoulEaterOnKill;let soulEaterAttempts=0
    artifactSoulEaterOnKill=()=>{soulEaterAttempts++;return false}
    try{check(ArtifactSpirits.activate(0),'recorded Command');check(soulEaterAttempts===0,'Command kill bypasses Soul Eater hook entirely')}
    finally{artifactSoulEaterOnKill=originalSoulEater}
    const commandRecord=structuredClone(replayData),commandSnapshot=()=>JSON.stringify({turn:turnCount,state:ArtifactSpirits.command(),cooldown:ArtifactWayfaring.cooldownRemaining('command'),hp:player.hp,kills:player.kills,xp:player.totalXpEarned,enemies:enemies.map(e=>[e.id,e.hp,e.x,e.y])})
    const commandExpected=commandSnapshot();check(player.kills===killsBefore+1&&!ct.alive&&ArtifactSpirits.isCommanded(cg)&&ArtifactSpirits.command().targetId===null,'command kill awards credit and leaves actor waiting')
    restore(commandRecord.initialState);activeReplay=commandRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of commandRecord.actions)await runReplayAction(action)
    check(commandSnapshot()===commandExpected&&replayRngIndex===commandRecord.rng.length,'Command replays combat, IDs, kills and RNG');replayPlaying=false;replaySimulationMode=false;activeReplay=null
    // Targetless activation and save, later acquisition, another death, then betrayal.
    reset();const loneCommand=sample('command');loneCommand.identified=true;loneCommand.curse=null;player.inventory=[loneCommand]
    let lone=linkedEnemy('Ogre',41,40,{abilities:[]});resolveEnemyPhase=()=>{}
    check(ArtifactSpirits.activate(0)&&ArtifactSpirits.isCommanded(lone)&&ArtifactSpirits.command().targetId===null,'single enemy can be commanded')
    const idleSave=structuredClone(buildSaveObject());restore(idleSave);lone=enemies.find(e=>e.id===ArtifactSpirits.command().ghostId)
    const idleRng=rngState,idleX=lone.x,idleY=lone.y,deadline=ArtifactSpirits.command().until
    check(ArtifactSpirits.commandTurn(lone)&&rngState===idleRng&&lone.x===idleX&&lone.y===idleY,'waiting has no movement or RNG')
    check(activePlayerStatuses().some(s=>s.id==='spirits-command'&&s.detail.includes('awaiting')),'waiting HUD')
    const loneVictim=linkedEnemy('Cyclops',42,40,{hp:1,maxHp:1});rebuildActiveLevelOccupancy()
    chance=()=>false;damageRoll=()=>10
    check(ArtifactSpirits.commandTurn(lone)&&!loneVictim.alive&&ArtifactSpirits.command().targetId===null&&ArtifactSpirits.command().until===deadline,'new victim acquired and killed without refreshing command')
    const nextVictim=linkedEnemy('Cyclops',42,40);rebuildActiveLevelOccupancy()
    check(ArtifactSpirits.commandTurn(lone)&&ArtifactSpirits.command().targetId===nextVictim.id&&ArtifactSpirits.command().engaged,'acquires another enemy on later phase')
    damageEnemyHp(lone,1,{playerCredit:true,periodic:true});check(ArtifactSpirits.isCommanded(lone),'existing poison does not break control')
    chance=()=>true;await playerAttackEnemy(lone,'grace');check(!ArtifactSpirits.command()&&lone.alarmed,'player attack attempt breaks command and alarms actor')
    chance=original.chance;damageRoll=original.damageRoll;resolveEnemyPhase=original.resolveEnemyPhase
    reset();const indirectCommand=sample('command');indirectCommand.identified=true;indirectCommand.curse=null;player.inventory=[indirectCommand]
    cg=linkedEnemy('Ghost',41,40,{abilities:['ethereal']});ct=linkedEnemy('Cyclops',42,40)
    resolveEnemyPhase=()=>{};check(ArtifactSpirits.activate(0),'command before indirect kill')
    const remote=linkedEnemy('Goblin',44,40,{hp:1,maxHp:1});remote.name='Unseen command-link victim';remote.abilities.push('invisibility');remote.invisibleUntilTurn=turnCount+3
    player.spirits.soulLink={ids:[ct.id,remote.id],z:currentZ,levelKind:currentLevelKind(),until:turnCount+10,curseSourceId:null,harmAwarded:false}
    const beforeIndirect=player.kills;chance=()=>false;damageRoll=()=>10;soulEaterAttempts=0;artifactSoulEaterOnKill=()=>{soulEaterAttempts++;return false}
    lines.length=0
    try{check(ArtifactSpirits.commandTurn(cg)&&!remote.alive&&player.kills===beforeIndirect+1&&ArtifactSpirits.validCommand(),'indirect command kill keeps credit, does not end unrelated Command')
      check(soulEaterAttempts===0&&!lines.some(m=>m.includes('Unseen command-link victim')),'indirect kill suppresses Soul Eater and hidden species name')}
    finally{artifactSoulEaterOnKill=originalSoulEater;chance=original.chance;damageRoll=original.damageRoll}
    // Expiration depends on world turns, not number of scheduled phases.
    const remainingCommand=ArtifactSpirits.commandRemaining();for(let i=0;i<remainingCommand;i++)enemyTurn()
    check(!ArtifactSpirits.command(),'Command expires after remaining world turns')
    resolveEnemyPhase=original.resolveEnemyPhase
    // Vessel lifecycle is debug-only until its captured powers are complete.
    reset();resolveEnemyPhase=()=>{}
    const v1=sample('soul_vessel'),v2=sample('soul_vessel');v1.identified=false
    player.inventory=[v1,v2];check(v1.soulVessel.vesselId!==v2.soulVessel.vesselId,'independent vessel IDs')
    const beast=(name='Boar',extra={})=>linkedEnemy(name,42,40,extra)
    let victim=beast('Boar',{hp:1,maxHp:101,atk:21,def:9,spd:5,grace:3})
    const soulBefore=player.totalXpEarned,kills=player.kills
    let soulEaterCalls=0;artifactSoulEaterOnKill=()=>{soulEaterCalls++;return false}
    try {killEnemy(victim,true,'arrow');check(v1.soulVessel.state==='contained'&&v2.soulVessel.state==='empty'&&soulEaterCalls===0,'first empty vessel captures before Soul Eater');check(player.totalXpEarned>soulBefore&&player.kills===kills+1,'normal victim keeps rewards')
      check(!lines.some(m=>m.includes('Soul Vessel captures')),'unidentified capture is concealed')
      killEnemy(beast('Boar',{summonedTurn:turnCount-10}),true,'arrow');check(v2.soulVessel.state==='empty','old summons are excluded')
      killEnemy(beast('Ghost'),true,'arrow');check(v2.soulVessel.state==='empty','undead excluded')
      killEnemy(beast('Mimic'),true,'arrow');check(v2.soulVessel.state==='empty','construct excluded')
      killEnemy(beast('Boar'),true,'command');check(v2.soulVessel.state==='empty','Command cannot capture')
      killEnemy(beast('Gorgon'),true,'soul_link');check(v2.soulVessel.soul.powerId==='petrifying_gaze','ordinary credited indirect kill fills second vessel')
    } finally {artifactSoulEaterOnKill=originalSoulEater}
    check(v1.soulVessel.escapeTurnsRemaining>=100&&v1.soulVessel.escapeTurnsRemaining<=300,'capture uses configured interval')
    const snap=JSON.stringify(v1.soulVessel.soul);v1.soulVessel.escapeTurnsRemaining=1
    player.inventory.shift();merchantStock.push(v1);ArtifactSpirits.tickVessels();check(v1.soulVessel.escapeTurnsRemaining===1,'sold vessel pauses timer')
    merchantStock.pop();player.inventory.unshift(v1);const oldSpawn=spawnPoint;spawnPoint={x:40,y:40};ArtifactSpirits.tickVessels();check(v1.soulVessel.state==='contained'&&v1.soulVessel.escapeTurnsRemaining===0,'Temple defers due escape');spawnPoint=oldSpawn
    for(const [dx,dy] of DIRS8)map[40+dy][40+dx]='mountain'
    ArtifactSpirits.tickVessels();check(v1.soulVessel.state==='contained','no legal spawn defers escape')
    for(const [dx,dy] of DIRS8)map[40+dy][40+dx]='grass'
    ArtifactSpirits.tickVessels();let escaped=enemies.find(e=>e.id===v1.soulVessel.escapedEnemyId)
    check(escaped&&escaped.soulVesselGhost&&!escaped.artifactSoulGhost&&escaped.maxHp===51&&escaped.atk===11&&escaped.def===5&&escaped.spd===3&&escaped.grace===2&&onCurrentLevel(escaped),'escape uses same half stats and Z')
    const firstGhostId=escaped.id;player.inventory.shift();groundItems.push(place('playerremains',{item:v1}));const saveVessel=structuredClone(buildSaveObject());restore(saveVessel)
    let dropped=groundItems.find(g=>g.item?.soulVessel?.vesselId===v1.soulVessel.vesselId).item;escaped=enemies.find(e=>e.id===firstGhostId)
    const rewards=JSON.stringify([player.kills,player.totalXpEarned,player.artifactSoulFedExpiries,groundItems.length]);reserveMeleeHitXp(escaped,10);check(!escaped.meleeHitXpPending,'no hit XP reserve for escapee');killEnemy(escaped,false,'trap')
    check(dropped.soulVessel.state==='contained'&&JSON.stringify(dropped.soulVessel.soul)===snap,'trap death returns original snapshot to remains');check(JSON.stringify([player.kills,player.totalXpEarned,player.artifactSoulFedExpiries,groundItems.length])===rewards,'no ghost rewards')
    groundItems=groundItems.filter(g=>g.item!==dropped);dropped.identified=true;player.inventory.unshift(dropped);dropped.soulVessel.escapeTurnsRemaining=0;ArtifactSpirits.tickVessels();escaped=enemies.find(e=>e.id===dropped.soulVessel.escapedEnemyId)
    check(escaped.maxHp===51,'repeat escape does not halve again')
    // Severing keeps a rewardless independent ghost. A later escape may coexist.
    startReplayRecording();const severRecordStart=turnCount;check(ArtifactSpirits.activate(0,{vesselAction:'release'}),'sever bond');check(dropped.soulVessel.state==='empty'&&escaped.alive&&escaped.soulVesselId===null&&turnCount===severRecordStart+1,'sever leaves detached ghost and spends one turn')
    const severRecord=structuredClone(replayData),severSnapshot=()=>JSON.stringify([turnCount,player.inventory[0].soulVessel,enemies.filter(e=>e.soulVesselGhost).map(e=>[e.id,e.soulVesselId,e.hp,e.x,e.y])]);const expectedSever=severSnapshot()
    restore(severRecord.initialState);activeReplay=severRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of severRecord.actions)await runReplayAction(action)
    check(severSnapshot()===expectedSever&&replayRngIndex===severRecord.rng.length,'sever replay exact');replayPlaying=false;replaySimulationMode=false;activeReplay=null
    const oldGhost=enemies.find(e=>e.soulVesselGhost&&e.soulVesselId===null);dropped=player.inventory[0];killEnemy(beast('Boar'),true,'arrow');dropped.soulVessel.escapeTurnsRemaining=0;ArtifactSpirits.tickVessels();check(enemies.filter(e=>e.soulVesselGhost).length===2,'second escape coexists with severed ghost');killEnemy(oldGhost,true,'arrow');check(dropped.soulVessel.state==='escaped','detached ghost cannot reclaim replacement soul')
    const g2=enemies.find(e=>e.id===dropped.soulVessel.escapedEnemyId);player.inventory.shift();merchantStock.push(dropped);killEnemy(g2,true,'command');check(dropped.soulVessel.state==='contained','command death returns soul even to Merchant')
    const lastSave=structuredClone(buildSaveObject());restore(lastSave);check(merchantStock.some(i=>i.soulVessel?.vesselId===dropped.soulVessel.vesselId&&i.soulVessel.state==='contained'),'Merchant vessel round trips')
    // Actual world-turn spawn and replay, including the curse reward.
    reset();resolveEnemyPhase=()=>{};const timedVessel=sample('soul_vessel'),blessingItem=sample('blessing_in_disguise','Skull');player.inventory=[timedVessel,blessingItem]
    killEnemy(beast('Boar'),true,'arrow');timedVessel.soulVessel.escapeTurnsRemaining=1
    startReplayRecording();await skipTurn()
    const escapeRecord=structuredClone(replayData),escapeSnapshot=()=>JSON.stringify([turnCount,player.inventory[0].soulVessel,player.omens.blessings,enemies.map(e=>[e.id,e.hp,e.x,e.y,e.soulVesselId])]);const expectedEscape=escapeSnapshot()
    check(player.inventory[0].soulVessel.state==='escaped'&&player.omens.blessings.length===1,'actual world tick escapes and awards one blessing')
    restore(escapeRecord.initialState);activeReplay=escapeRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of escapeRecord.actions)await runReplayAction(action)
    check(escapeSnapshot()===expectedEscape&&replayRngIndex===escapeRecord.rng.length,'escape location, ghost ID and curse reward replay exactly');replayPlaying=false;replaySimulationMode=false;activeReplay=null
    // Captured powers: shared character cooldowns, normal status resolvers,
    // replayed target IDs, no RNG for an invalid or cancelled selection.
    reset();resolveEnemyPhase=()=>{}
    const filled=(species)=>{
      const vessel=sample('soul_vessel');vessel.identified=true
      player.inventory.push(vessel)
      const donor=linkedEnemy(species,42,40)
      check(ArtifactSpirits.captureSoul(donor),'capture '+species)
      donor.alive=false;donor.hp=0;enemies=enemies.filter(e=>e!==donor);rebuildActiveLevelOccupancy()
      vessel.soulVessel.escapeTurnsRemaining=250
      return vessel
    }
    const use=(item,target)=>ArtifactSpirits.activate(player.inventory.indexOf(item),{vesselAction:'power',...(target?{targetId:target.id}:{})})
    const venom1=filled('Scorpion'),venom2=filled('Wyvern'),rootV=filled('Dreadling'),stoneV=filled('Gorgon'),healV=filled('Nymph'),invisV=filled('Myrka')
    const target=linkedEnemy('Boar',43,40,{hp:100,maxHp:100}),out=linkedEnemy('Boar',46,40),hidden=linkedEnemy('Myrka',42,41,{invisibleUntilTurn:turnCount+4}),otherLevel=linkedEnemy('Boar',41,41,{level:-1,levelKind:'cave'})
    const startTurn=turnCount,seed=rngState
    check(!use(venom1)&&!use(venom1,out)&&!use(venom1,hidden)&&!use(venom1,otherLevel)&&turnCount===startTurn&&rngState===seed&&!ArtifactSpirits.soulCooldown('venom'),'cancel or illegal target spends nothing')
    venom1.identified=false;check(!use(venom1,target)&&turnCount===startTurn,'unidentified active power unavailable');venom1.identified=true
    player.invisibleTurns=38;startReplayRecording();check(use(venom1,target),'Venom activated')
    check(target.poisonDamageRemaining===20&&target.hp===100&&target.poisonDamagePerTurn===2,'uses ordinary poison budget without immediate damage')
    check(ArtifactSpirits.soulCooldown('venom')===149&&!use(venom2,target),'same power shares cooldown')
    check(use(rootV,target)&&ArtifactOmens.enemyRooted(target)&&target.omensRootUntil-turnCount===6,'Root gets six turns and independent cooldown')
    check(target.hp===98,'poison starts next spent turn')
    check(use(stoneV,target)&&ArtifactGeomancy.petrified(target)&&enemyImmunityActive(target)&&target.geomancyPetrifiedUntil-turnCount===10,'Petrify uses shared protection and duration')
    check(use(invisV)&&player.invisibleTurns===54,'Invisibility stacks, then normal tick')
    // Restore the state recorded before Venom and reproduce all four actions.
    const powersRecord=structuredClone(replayData)
    const powerSnapshot=()=>JSON.stringify([turnCount,player.wayfaring.cooldowns,player.inventory.map(i=>i.soulVessel),enemies.map(e=>[e.id,e.hp,e.poisonDamageRemaining,e.omensRootUntil,e.geomancyPetrifiedUntil])])
    const expectedPowers=powerSnapshot()
    restore(powersRecord.initialState);activeReplay=powersRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of powersRecord.actions)await runReplayAction(action)
    check(powerSnapshot()===expectedPowers&&replayRngIndex===powersRecord.rng.length,'soul actions replay target, cooldown and status state');replayPlaying=false;replaySimulationMode=false;activeReplay=null
    const savedPowers=structuredClone(buildSaveObject());restore(savedPowers)
    check(ArtifactSpirits.soulCooldown('venom')===146&&ArtifactSpirits.soulCooldown('root')===147,'shared cooldown survives save/load')
    const restoredVenom=player.inventory[0];player.inventory.shift();merchantStock.push(restoredVenom)
    check(!ArtifactSpirits.soulPowerReady(0)&&ArtifactSpirits.soulCooldown('venom')===146,'selling original source preserves shared cooldown')
    check(ArtifactSpirits.activate(0,{vesselAction:'release'})&&ArtifactSpirits.soulCooldown('venom')===145,'releasing soul does not reset cooldown')
    const replacement=linkedEnemy('Scorpion',42,41);check(ArtifactSpirits.captureSoul(replacement)&&!ArtifactSpirits.soulPowerReady(0),'recaptured power cannot bypass shared cooldown');replacement.alive=false;replacement.hp=0;enemies=enemies.filter(e=>e!==replacement);rebuildActiveLevelOccupancy()
    const healing=player.inventory.find(i=>ArtifactSpirits.powerId(i)==='healing');player.hp=30;player.mummyCurseTurns=8;player.invisibleTurns=0
    const max=playerMaxHp(),beforeHeal=player.hp;check(use(healing)&&player.hp===beforeHeal+Math.ceil(max*.25)&&!player.mummyCurseTurns,'Healing uses normal cap and removes eligible status')
    reset();resolveEnemyPhase=()=>{};const immunityV=filled('Scorpion'),undead=linkedEnemy('Ghost',41,40)
    check(use(immunityV,undead)&&!undead.poisonTurns&&ArtifactSpirits.soulCooldown('venom')===149,'legal immune target still spends turn and cooldown')
    reset();resolveEnemyPhase=()=>{};const healingV=filled('Nymph'),invisReplayV=filled('Myrka');player.hp=playerMaxHp();player.invisibleTurns=35;player.mummyCurseTurns=8;player.weakenTurns=8
    startReplayRecording();check(use(healingV)&&use(invisReplayV)&&player.invisibleTurns===53,'full HP Healing allowed, invisibility additive')
    const healingRecord=structuredClone(replayData),healingExpected=JSON.stringify([turnCount,player.hp,player.invisibleTurns,player.mummyCurseTurns,player.weakenTurns,player.wayfaring.cooldowns]);restore(healingRecord.initialState)
    activeReplay=healingRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of healingRecord.actions)await runReplayAction(action)
    check(JSON.stringify([turnCount,player.hp,player.invisibleTurns,player.mummyCurseTurns,player.weakenTurns,player.wayfaring.cooldowns])===healingExpected&&replayRngIndex===healingRecord.rng.length,'Healing and Invisibility replay exactly');replayPlaying=false;replaySimulationMode=false;activeReplay=null
    reset();resolveEnemyPhase=()=>{};const knockV=filled('Ogre');knockV.identified=false
    const knockTarget=linkedEnemy('Boar',41,40,{hp:500,maxHp:500,abilities:[]});rebuildActiveLevelOccupancy()
    check(ArtifactSpirits.hasSoulPower('knockback'),'unidentified Knockback works')
    chance=p=>p===playerCriticalHitChance(knockTarget,{meleeStrike:true});damageRoll=()=>10;canGetExtraWeaponAttack=()=>false
    try {await playerAttackEnemy(knockTarget);check(knockTarget.x===42,'critical melee uses soul Knockback')
      knockTarget.x=41;knockTarget.hp=500;rebuildActiveLevelOccupancy();player.equip.weapon={kind:'artifact',artifactSlot:'weapon',base:'Sword',name:'Sword',atk:5,grace:2,abilityId:'knockback',identified:true}
      await playerAttackEnemy(knockTarget);check(knockTarget.x===42,'weapon and soul Knockback do not stack')
      player.equip.weapon=null;knockV.soulVessel.escapeTurnsRemaining=0;ArtifactSpirits.tickVessels();check(!ArtifactSpirits.hasSoulPower('knockback'),'escape disables passive');const ghost=enemies.find(e=>e.id===knockV.soulVessel.escapedEnemyId);killEnemy(ghost,false,'trap');check(ArtifactSpirits.hasSoulPower('knockback'),'recovery restores passive')
    } finally {chance=original.chance;damageRoll=original.damageRoll;canGetExtraWeaponAttack=original.canGetExtraWeaponAttack}
    // Final five powers, including real action boundaries, save and replay.
    reset();resolveEnemyPhase=()=>{};const chargeV=filled('Boar'),rushTarget=linkedEnemy('Goblin',44,40,{hp:500,maxHp:500,abilities:[],equipment:null});rebuildActiveLevelOccupancy()
    const rushTurn=turnCount,rushRng=rngState
    map[40][42]='cavewall';check(!await use(chargeV,rushTarget)&&turnCount===rushTurn&&rngState===rushRng,'Charge cannot cross walls')
    map[40][42]='grass';const blocker=linkedEnemy('Boar',42,40);rebuildActiveLevelOccupancy();check(!await use(chargeV,rushTarget),'Charge cannot cross occupied tiles');blocker.alive=false;enemies=enemies.filter(e=>e!==blocker);rebuildActiveLevelOccupancy()
    player.rootTurns=2;check(!await use(chargeV,rushTarget),'rooted player cannot charge');player.rootTurns=0
    const rushRolls=[],entries=[],originalEntry=DungeonTraps.onEntry
    DungeonTraps.onEntry=(actor,x,y)=>{entries.push([actor===player,actor.x,actor.y]);originalEntry(actor,x,y)}
    chance=()=>false;damageRoll=(atk)=>{rushRolls.push(atk);return 10};canGetExtraWeaponAttack=()=>true
    try {const attack=playerAtk();check(await use(chargeV,rushTarget),'Charge succeeds');check(player.x===43&&rushTarget.x===45&&rushTarget.hp===490&&turnCount===rushTurn+1,'Charge moves, attacks and pushes exactly once');check(rushRolls.length===1&&rushRolls[0]===attack*1.75,'distance four multiplies ordinary attack by 1.75 and suppresses speed followup');check(entries.filter(e=>e[0]).map(e=>e[1]).join(',')==='41,42,43','Charge calls hazard entry for every crossed tile')}
    finally {DungeonTraps.onEntry=originalEntry;chance=original.chance;damageRoll=original.damageRoll;canGetExtraWeaponAttack=original.canGetExtraWeaponAttack}
    reset();resolveEnemyPhase=()=>{};const pullV=filled('Giant Spider'),pullTarget=linkedEnemy('Goblin',44,40,{hp:500,maxHp:500,abilities:[],equipment:null});rebuildActiveLevelOccupancy()
    map[40][42]='dwarvendoorclosed';check(!await use(pullV,pullTarget),'Web Pull cannot cross closed door');map[40][42]='grass';pullTarget.omensRootUntil=turnCount+2
    chance=()=>false;damageRoll=()=>10;canGetExtraWeaponAttack=()=>true
    try{check(await use(pullV,pullTarget)&&pullTarget.x===41&&pullTarget.hp===490&&pullTarget.omensRootUntil-turnCount===3,'Web Pull forces rooted target, strikes once and roots for three turns')}
    finally{chance=original.chance;damageRoll=original.damageRoll;canGetExtraWeaponAttack=original.canGetExtraWeaponAttack}
    reset();resolveEnemyPhase=()=>{};const jumpV=filled('Giant Toad'),jumpBlocker=linkedEnemy('Boar',41,40);rebuildActiveLevelOccupancy();const tileUse=(v,x,y)=>ArtifactSpirits.activate(player.inventory.indexOf(v),{vesselAction:'power',x,y})
    map[40][42]='dwarvencrate';map[40][44]='cavedown';map[40][45]='boulder';const jumpTurn=turnCount,jumpRng=rngState
    check(!tileUse(jumpV,42,40)&&!tileUse(jumpV,44,40)&&!tileUse(jumpV,45,40),'Jump cannot land on low obstacles, transitions or boulders')
    player.rootTurns=3;check(!tileUse(jumpV,43,40)&&turnCount===jumpTurn&&rngState===jumpRng,'rooted and invalid jump spend nothing');player.rootTurns=0
    check(tileUse(jumpV,43,40)&&player.x===43&&player.y===40&&currentZ===0&&jumpBlocker.hp===100&&turnCount===jumpTurn+1,'Jump crosses creature and low obstacle without attack or Z change')
    reset();resolveEnemyPhase=()=>{};const weakV=filled('Wyrdhag'),weakTarget=linkedEnemy('Boar',43,40,{maxHp:101,hp:101});weakTarget.omensWeakenUntil=turnCount+30
    const weakPermanent=JSON.stringify(enemyPermanentStats(weakTarget));check(use(weakV,weakTarget)&&ArtifactOmens.enemyMaxHp(weakTarget)===75&&weakTarget.hp===75&&weakTarget.spiritsWeakenUntil-turnCount===20,'Weaken uses ceil 25 percent and clamps HP')
    const weakSave=structuredClone(buildSaveObject());restore(weakSave);const weakRestored=enemies.find(e=>e.id===weakTarget.id);check(ArtifactOmens.enemyMaxHp(weakRestored)===75&&JSON.stringify(enemyPermanentStats(weakRestored))===weakPermanent,'Weaken saves without altering permanent stats');turnCount=weakRestored.spiritsWeakenUntil;check(ArtifactOmens.enemyMaxHp(weakRestored)===90&&weakRestored.hp===75,'weaker reflected effect survives stronger effect without healing');turnCount=weakRestored.omensWeakenUntil;check(ArtifactOmens.enemyMaxHp(weakRestored)===101&&weakRestored.hp===75,'expiry does not heal')
    reset();resolveEnemyPhase=()=>{};const ruptureV=filled('Duiwel'),ruptureTarget=linkedEnemy('Goblin',44,40,{hp:500,maxHp:500,abilities:[],equipment:null}),ruptureLinked=linkedEnemy('Boar',39,40,{hp:500,maxHp:500,abilities:[]}),flying=linkedEnemy('Giant Bat',44,41,{abilities:['fly']}),remoteRupture=linkedEnemy('Goblin',44,40,{level:-1,levelKind:'chain'});rebuildActiveLevelOccupancy()
    const timeV=sample('time_shift');timeV.identified=true;player.inventory.push(timeV);player.spirits.soulLink={ids:[ruptureTarget.id,ruptureLinked.id],z:0,levelKind:'surface',until:turnCount+30,curseSourceId:null,harmAwarded:false}
    const ruptureTurn=turnCount;startReplayRecording();check(ArtifactSpirits.activate(player.inventory.indexOf(timeV)),'activate Time Shift before Rupture');check(tileUse(ruptureV,44,40)&&turnCount===ruptureTurn+1&&ruptureTarget.hp===500,'Rupture warns without immediate damage')
    const ruptureSave=structuredClone(buildSaveObject()),pendingExpected=JSON.stringify(player.spirits.pendingRupture);check(ruptureMarkedTiles().has(keyXY(44,40))&&ArtifactSpirits.ruptureTiles().length===3,'shared warning overlay has three unique tiles');const malformedRupture=structuredClone(ruptureSave);malformedRupture.player.spirits.pendingRupture.tiles.push({x:44,y:40});let badRupture=false;try{ArtifactSpirits.validate(malformedRupture.player.spirits,malformedRupture.player.inventory,malformedRupture.player.omens,malformedRupture)}catch{badRupture=true}check(badRupture,'malformed Rupture state rejected')
    await skipTurn();check(!player.spirits.pendingRupture&&ruptureTarget.hp<500&&ruptureLinked.hp<500&&flying.hp===100&&remoteRupture.hp===100&&ArtifactSpirits.blocksEnemyActions(),'Rupture resolves during Time Shift, transfers linked damage, excludes flying and other Z')
    const ruptureRecord=structuredClone(replayData),ruptureSnapshot=()=>JSON.stringify([turnCount,player.spirits,player.wayfaring.cooldowns,player.hp,enemies.map(e=>[e.id,e.hp,e.x,e.y])]),ruptureExpected=ruptureSnapshot()
    restore(ruptureSave);check(JSON.stringify(player.spirits.pendingRupture)===pendingExpected,'pending eruption round trips');await skipTurn();check(ruptureSnapshot()===ruptureExpected,'eruption after save has same result')
    restore(ruptureRecord.initialState);activeReplay=ruptureRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true;for(const action of ruptureRecord.actions)await runReplayAction(action);check(ruptureSnapshot()===ruptureExpected&&replayRngIndex===ruptureRecord.rng.length,'Rupture selection, Time Shift and damage replay exactly');replayPlaying=false;replaySimulationMode=false;activeReplay=null
    restore(ruptureSave);currentZ=-1;ArtifactSpirits.syncRupture();check(!player.spirits.pendingRupture&&ArtifactSpirits.soulCooldown('rupture')>0,'changing Z cancels pending eruption without refund')
    reset();resolveEnemyPhase=()=>{};const replayCharge=filled('Boar'),replayJump=filled('Giant Toad'),replayPull=filled('Giant Spider'),replayWeak=filled('Wyrdhag'),moveTarget=linkedEnemy('Goblin',44,40,{hp:500,maxHp:500,abilities:[],equipment:null});rebuildActiveLevelOccupancy()
    startReplayRecording();check(await use(replayCharge,moveTarget),'record charge');check(tileUse(replayJump,40,40),'record jump');check(await use(replayPull,moveTarget),'record pull');check(use(replayWeak,moveTarget),'record weaken')
    const movementRecord=structuredClone(replayData),movementSnapshot=()=>JSON.stringify([turnCount,player.x,player.y,player.hp,player.wayfaring.cooldowns,enemies.map(e=>[e.id,e.x,e.y,e.hp,e.omensRootUntil,e.spiritsWeakenUntil])]),movementExpected=movementSnapshot()
    restore(movementRecord.initialState);activeReplay=movementRecord;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true;for(const action of movementRecord.actions)await runReplayAction(action);check(movementSnapshot()===movementExpected&&replayRngIndex===movementRecord.rng.length,'all movement powers and Weaken replay exactly');replayPlaying=false;replaySimulationMode=false;activeReplay=null
    resolveEnemyPhase=original.resolveEnemyPhase
    }
  } finally {({log,spawnDamageNumber,chance,damageRoll,canGetExtraWeaponAttack,enemyTurn,npcTurn,resolveEnemyPhase}=original);restore(fixture);activeReplay=null}
}
