// Shared Node/Cypress scenarios for delayed Adaptive encounters.
async function omensHarbingerChecks(fixture) {
  const check=(v,msg)=>{if(!v)throw Error(msg)}
  const realChance=chance, realMessage=artifactAbilityMessage
  const warnings=[]
  const restore=save=>{loadGameFromObject(structuredClone(save),{isReplayInit:true});replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=true}
  const pending=()=>AdaptivePlayerTrolling.serialize().harbingerPending
  const actual=id=>enemies.filter(e=>e.adaptiveEventId===id)
  const setState=fn=>{const s=AdaptivePlayerTrolling.serialize();fn(s);AdaptivePlayerTrolling.restore(s)}
  const reset=(power=true)=>{
    restore(fixture);chance=realChance;warnings.length=0;enemies=[];groundItems=[];npcs=[];occupied=new Set()
    applyWorldTraits([{name:'test curse',effects:[]}],Object.keys(BASE_MAP_CONFIG.world.sizePresets).find(k=>BASE_MAP_CONFIG.world.sizePresets[k]===MAP_W))
    player.inventory=power?[makeArtifactTrinket('Skull',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,'harbinger')]:[]
    player.equip={weapon:null,shield:null,armor:null};player.godMode=false;player.hp=player.maxHp=200;player.gold=0;player.steps=0;player.killsBySpecies={}
    player.omens=ArtifactOmens.freshState();player.wayfaring=ArtifactWayfaring.freshState();currentZ=0;currentCave=-1;map=surfaceMap;player.x=55;player.y=55;turnCount=0;spawnPoint={x:5,y:5};consecutiveWaitTurns=0
    for(let y=20;y<=100;y++)for(let x=20;x<=100;x++){map[y][x]='forest';grasslandTrees.delete(keyXY(x,y));discovered[y][x]=false}
    foragedTiles=new Set();resetSwimming();invalidateUndergroundFov();snapCameraToPlayer();discoverPlayerSight('arrival')
    AdaptivePlayerTrolling.reset();setState(s=>s.ordinaryThiefChecks=[AdaptivePlayerTrolling.surfaceRegion(player.x,player.y).key])
    artifactAbilityMessage=(id,...args)=>{if(id==='harbinger')warnings.push(args);return realMessage(id,...args)}
  }
  const gold=()=>{player.gold=2000;player.steps=500}
  const forest=()=>{foragedTiles=new Set(Array.from({length:200},(_,i)=>keyXY(21+i%70,21+Math.floor(i/70))))}
  const tick=()=>enemyTurn()
  const stateOf=(includeRng=true)=>JSON.stringify({turn:turnCount,...(includeRng?{rng:rngState}:{}),pending:pending(),events:AdaptivePlayerTrolling.serialize().completed,budget:AdaptivePlayerTrolling.serialize().floorThreats,foes:enemies.filter(e=>e.adaptiveEventId).map(e=>[e.id,e.adaptiveEventId,e.x,e.y,e.level,e.hp])})
  try {
    reset();gold();forest();player.inventory[0].identified=false
    check(AdaptivePlayerTrolling.onPlayerMoved(true),'checkpoint reserves actual threats')
    check(pending().length===2&&new Set(pending().map(p=>p.id)).size===2,'two distinct pending threats')
    check(pending().every(p=>p.dueTurn===4)&&warnings.length===2,'one warning per encounter; triggering step is not a preparation turn')
    check(!warnings[0][1].includes('Harbinger')&&!/Imp|Spirit|forest/i.test(warnings[0][1]),'unidentified warning does not name power or threat')
    check(!enemies.length&&!AdaptivePlayerTrolling.completed('gold_imp')&&!AdaptivePlayerTrolling.completed('forest_spirit'),'reservations do not spawn or complete encounters')
    check(AdaptivePlayerTrolling.availableThreatSlots('surface',0,-1)===0,'both pending events reserve local budget')
    check(!AdaptivePlayerTrolling.recordThreat('blocked-test','surface',0,-1),'other events cannot overspend reserved budget')
    tick();tick();tick();check(!enemies.length&&pending().length===2,'triggering action and first two preparation turns do not spawn')
    const saved=structuredClone(buildSaveObject());const beforeWarnings=warnings.length
    restore(saved);check(warnings.length===beforeWarnings&&pending().length===2,'reload does not repeat warnings')
    tick();check(pending().length===0&&actual('gold_imp').length===1&&actual('forest_spirit').length===1,'third full preparation action spawns both exactly once')
    check(AdaptivePlayerTrolling.availableThreatSlots('surface',0,-1)===0&&AdaptivePlayerTrolling.completed('gold_imp'),'reservation commits instead of double-charging')
    const expected=stateOf();restore(saved);tick();check(stateOf()===expected,'restore produces identical outcomes and RNG')
    player.steps=1000;AdaptivePlayerTrolling.onPlayerMoved();check(!pending().length&&actual('gold_imp').length===1,'later checkpoint cannot duplicate completed event')
    // Follow the player to a different legal global Z; a surface-only spirit must wait.
    reset();gold();forest();AdaptivePlayerTrolling.onPlayerMoved();check(pending().length===2,'queue from an already-completed or free action')
    const origin=AdaptivePlayerTrolling.surfaceRegion(player.x,player.y).key
    player.inventory=[];player.gold=0 // losing the trinket and spending gold cannot erase the selected event
    currentZ=-5;currentCave=-1;map=depthUndergroundMap(5);undergroundDiscovered=depthUndergroundDiscovered(5)
    for(let y=25;y<=85;y++)for(let x=25;x<=85;x++){map[y][x]='cavefloor';undergroundDiscovered[y][x]=false}
    invalidateUndergroundFov();rebuildActiveLevelOccupancy();snapCameraToPlayer()
    tick();tick();tick()
    check(actual('gold_imp').length===1&&actual('gold_imp')[0].level===-5&&!undergroundDiscovered[actual('gold_imp')[0].y][actual('gold_imp')[0].x],'Gold Imp follows to legal undiscovered destination')
    check(pending().length===1&&pending()[0].id==='forest_spirit','surface-only threat waits on incompatible Z')
    check(!AdaptivePlayerTrolling.serialize().floorThreats[origin]&&AdaptivePlayerTrolling.availableThreatSlots('chain',-5,-1)===1,'destination pays actual slot; origin reservation transfers')
    currentZ=0;currentCave=-1;map=surfaceMap;invalidateUndergroundFov();rebuildActiveLevelOccupancy();snapCameraToPlayer();tick()
    check(!pending().length&&actual('forest_spirit').length===1&&actual('forest_spirit')[0].level===0,'deferred spirit spawns upon legal return even without trinket')
    // No legal tile: no extra draw, no warning, no lost reservation.
    reset();gold();AdaptivePlayerTrolling.onPlayerMoved();check(pending().length===1,'gold imp reserved')
    for(const row of discovered)row.fill(true)
    tick();tick();tick();check(pending().length===1&&!actual('gold_imp').length,'fully discovered habitat cannot spawn')
    check(AdaptivePlayerTrolling.availableThreatSlots('surface',0,-1)===1,'failed placement retains reservation')
    for(let y=25;y<=85;y++)for(let x=25;x<=85;x++)discovered[y][x]=false
    tick();check(!pending().length&&actual('gold_imp').length===1,'legal placement retries without a new checkpoint')
    // Action-triggered scarab is not counted twice and retains its normal exception to fog.
    reset();for(let y=45;y<=65;y++)for(let x=45;x<=65;x++){map[y][x]='sand';discovered[y][x]=true}
    setState(s=>s.dugSandCount=35);check(AdaptivePlayerTrolling.onNewSandDig(),'sand dig defers scarab')
    check(pending()[0].id==='ancient_scarab'&&pending()[0].dueTurn===3,'post-turn dig allows exactly three next turns')
    tick();tick();check(!actual('ancient_scarab').length,'scarab waits');tick()
    check(actual('ancient_scarab').length===1&&AdaptivePlayerTrolling.serialize().dugSandCount===36,'scarab fires once without recounting dig')
    // Ambush on exiting cave: the visit is cleared immediately, but the earned species survives.
    reset();const caveIndex=caves.findIndex(c=>!c.crypt);check(caveIndex>=0,'ordinary cave fixture')
    player.inventory.push(createItem('scrollOfInvisibility',{count:2}))
    setState(s=>{s.caveVisit={caveIndex,turns:100,lastTurn:0,kills:{Goblin:1,Kobold:0,Skink:0}};s.ordinaryThiefChecks=[AdaptivePlayerTrolling.surfaceRegion(player.x,player.y).key]})
    chance=()=>true;AdaptivePlayerTrolling.onFloorChanged({fromZ:-1,fromKind:'chain',fromCave:caveIndex});chance=realChance
    check(pending().some(p=>p.id==='unused_scroll_ambush')&&!AdaptivePlayerTrolling.serialize().caveVisit,'earned cave ambush survives ended visit')
    tick();tick();tick();check(actual('unused_scroll_ambush').length===3&&actual('unused_scroll_ambush').every(e=>e.baseName==='Goblin'),'already-selected ambush species and successful roll retained')
    // Normal games with no Harbinger keep immediate spawning.
    reset(false);gold();AdaptivePlayerTrolling.onPlayerMoved();check(actual('gold_imp').length===1&&!pending().length,'ordinary Adaptive behavior remains immediate')
    reset();gold();activeWorldTraits=[];AdaptivePlayerTrolling.onPlayerMoved();check(!enemies.length&&!pending().length,'ordinary worlds cannot activate Harbinger')
    // Real movement and three real wait actions replay both reservation and placement.
    reset();gold();player.steps=499;rngState=564183;startReplayRecording();await tryMove(1,0)
    check(pending().length===1&&turnCount===1,'real walking action generates warning before its own turn')
    for(let n=0;n<3;n++)await skipTurn()
    check(turnCount===4&&actual('gold_imp').length===1&&!pending().length,'real actions respect three-turn deadline')
    const record=structuredClone(replayData), replayExpected=stateOf(false);restore(record.initialState)
    activeReplay=record;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of record.actions)await runReplayAction(action)
    check(stateOf(false)===replayExpected&&replayRngIndex===record.rng.length,'recorded movement and wait actions replay identically')
  } finally {chance=realChance;artifactAbilityMessage=realMessage;restore(fixture);activeReplay=null}
}
