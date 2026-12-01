// Shared Node/Cypress scenarios for Omens signs, dreaming and replay.
async function omensSignsChecks(fixture) {
  const check=(v,msg)=>{if(!v)throw Error(msg)}
  const restore=save=>{loadGameFromObject(structuredClone(save),{isReplayInit:true});replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=true}
  const sample=id=>makeArtifactTrinket('Skull',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,id)
  const reset=()=>{
    restore(fixture);enemies=[];groundItems=[];npcs=[];occupied=new Set();
    player.inventory=['premonition','death_omen','fortune_seeker','prophetic_dreams'].map(sample)
    player.equip={weapon:null,shield:null,armor:null};player.race='human';player.baseMf=0;player.godMode=false;
    player.hp=player.maxHp=200;player.invisibleTurns=0;player.poisonTurns=0;player.berryRegenTurns=0;
    player.omens=ArtifactOmens.freshState();player.wayfaring=ArtifactWayfaring.freshState();
    currentZ=-1;currentCave=0;map=undergroundMap;undergroundDiscovered=undergroundDiscoveredL1;player.x=40;player.y=40;turnCount=0;
    for(const row of map)row.fill('cavewall');for(const row of undergroundDiscovered)row.fill(true)
    for(let x=40;x<60;x++)map[40][x]='cavefloor'
    for(let y=40;y<44;y++)for(let x=56;x<60;x++){map[y][x]='cavefloor';undergroundDiscovered[y][x]=false}
    invalidateUndergroundFov();resetSwimming();snapCameraToPlayer();rebuildMinimapBases()
  }
  const foe=(x,y,extra={})=>addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,baseName:'Goblin',x,y,level:currentZ,levelKind:currentLevelKind(),alive:true,hp:100,maxHp:100,atk:80,aggro:10,aware:true,alarmed:false,equipment:null,...extra})
  const hasSign=id=>ArtifactOmens.signs().some(s=>s.id===id)
  try {
    reset();map[40][42]='cavewall';map[41][41]=map[41][42]=map[41][43]='cavefloor';invalidateUndergroundFov();
    const e=foe(44,40);check(hasSign('premonition')&&hasSign('death_omen'),'unseen pursuing strong enemy behind a wall')
    e.aware=false;check(!hasSign('premonition')&&hasSign('death_omen'),'alarm alone is not pursuit')
    e.aware=true;e.fearTurns=2;check(!hasSign('premonition'),'fleeing in fear is not pursuit');e.fearTurns=0
    player.wayfaring.phantom={x:41,y:40,z:-1,kind:'chain',until:10};ArtifactOmens.markPhantomTarget(e)
    check(!hasSign('premonition'),'enemy distracted by phantom is not pursuing the player')
    ArtifactOmens.clearPhantomTarget(e);player.wayfaring.phantom=null;check(hasSign('premonition'),'pursuit resumes')
    e.level=-2;check(!hasSign('premonition')&&!hasSign('death_omen'),'another Z excluded');e.level=-1
    const chest={kind:'chest',x:46,y:40,level:-1,levelKind:'chain',opened:false};groundItems=[chest]
    const normal=JSON.stringify(ArtifactOmens.signs());chest.isMimic=true
    const rngBefore=rngState;camX=100;camY=100;check(JSON.stringify(ArtifactOmens.signs())===normal&&rngState===rngBefore,'mimic flag and camera do not alter signs or RNG')
    chest.opened=true;check(!hasSign('fortune_seeker'),'opened chests excluded')
    // Invisible enemy on visible terrain.
    map[40][42]='cavefloor';invalidateUndergroundFov();e.abilities=['invisibility'];e.invisibleUntilTurn=10
    check(hasSign('premonition'),'invisible pursuer still detected')
    e.invisibleUntilTurn=0;check(!hasSign('premonition'),'visible pursuer no longer warns')
    // No repeat notifications for an unchanged condition.
    const originalMessage=artifactAbilityMessage, seen=[];try {
      artifactAbilityMessage=(id,...args)=>seen.push(id)
      ArtifactOmens.syncSigns();const n=seen.length;ArtifactOmens.syncSigns();check(seen.length===n,'unchanged signs do not spam')
    } finally {artifactAbilityMessage=originalMessage}
    reset();
    const baseNames=Object.keys(ARTIFACT_ABILITIES.baseDomains).filter(n=>ARTIFACT_ABILITIES.baseDomains[n].includes('omens'))
    check(baseNames.length===25&&baseNames.every(n=>ARTIFACT_NOUNS.includes(n)&&ARTIFACT_ABILITIES.domains.omens.every(id=>artifactAbilityPool({kind:'artifact',artifactSlot:'trinket',noun:n,tier:3}).includes(id))),'25 real trinket bases use Omens')
    const fire={kind:'campfire',x:41,y:40,level:-1,levelKind:'chain',burnUntil:100,searched:false};groundItems=[fire]
    check(player.hp===playerMaxHp()&&ArtifactOmens.canDream(),'full HP allows an eligible dream')
    const realTurn=enemyTurn;
    try {enemyTurn=(...args)=>{realTurn(...args);player.hp--};check(Campfires.perform(fire,'rest')&&!player.omens.dreamedZ.length&&!ArtifactOmens.dreamRegion(),'interrupted rest cannot consume a dream')}finally{enemyTurn=realTurn}
    player.hp=playerMaxHp();startReplayRecording();check(Campfires.perform(fire,'rest'),'rest succeeds at full HP')
    const dream=ArtifactOmens.dreamRegion();check(dream?.z===-1&&dream.x===56&&dream.y===40&&dream.size===4,'connected unknown region is revealed')
    check(currentZ===-1&&player.x===40&&player.y===40&&undergroundDiscovered[43][59]&&!undergroundTileVisible(57,41),'dream changes discovery but not position or FOV')
    check(!ArtifactOmens.canDream()&&!Campfires.perform(fire,'rest'),'same sleeping Z cannot be farmed')
    const expected=JSON.stringify(player.omens),save=structuredClone(buildSaveObject()),record=structuredClone(replayData)
    toggleMap(false);restore(save);check(JSON.stringify(player.omens)===expected&&ArtifactOmens.dreamRegion(),'save retains vision and allowance')
    restore(record.initialState);activeReplay=record;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of record.actions)await runReplayAction(action)
    check(JSON.stringify(player.omens)===expected&&replayRngIndex===record.rng.length,'rest replay reproduces dream')
    replayPlaying=false;replaySimulationMode=false;
    const live=foe(57,41,{aware:false}),other=foe(57,41,{level:-2}),dead=foe(58,41,{alive:false})
    check(ArtifactOmens.dreamEnemies().length===1&&ArtifactOmens.dreamEnemies()[0]===live,'dream reveals live monsters only on its target level')
    const renderMode=USE_TILE_IMAGES, originalDraw=drawEnemyVisual, actors=[];
    try {
      drawEnemyVisual=(px,py,e)=>actors.push(e.id)
      for(const mode of [false,true]){USE_TILE_IMAGES=mode;actors.length=0;const r=rngState,t=turnCount,m=map,z=currentZ;
        renderFarsightView(ArtifactOmens.dreamRegion());check(actors.length===1&&actors[0]===live.id&&map===m&&currentZ===z&&rngState===r&&turnCount===t,'dream rendering is read-only in both modes')}
    } finally {USE_TILE_IMAGES=renderMode;drawEnemyVisual=originalDraw}
    turnCount++;check(!ArtifactOmens.dreamRegion()&&undergroundDiscovered[43][59],'vision expires but map remains discovered')
    // Tower dream uses the real surface grid, never a projected tower cell.
    reset();currentZ=1;map=towerLevels[0].map;undergroundDiscovered=towerLevels[0].discovered;
    for(const row of discovered)row.fill(true)
    for(let y=70;y<74;y++)for(let x=70;x<74;x++){surfaceMap[y][x]='grass';discovered[y][x]=false}
    const towerMap=map;check(ArtifactOmens.dream(),'tower dream succeeds');const surface=ArtifactOmens.dreamRegion()
    check(surface.z===0&&surface.x===70&&surface.y===70&&map===towerMap&&currentZ===1&&discovered[73][73],'tower dream uses true surface')
    const surfaceEnemy=foe(71,71,{level:0,levelKind:'surface'});foe(71,71,{level:1,levelKind:'tower'})
    check(ArtifactOmens.dreamEnemies().length===1&&ArtifactOmens.dreamEnemies()[0]===surfaceEnemy,'surface vision excludes same XY on tower floor')
    const oldRng=rngState;renderFarsightView(surface);check(map===towerMap&&currentZ===1&&rngState===oldRng,'surface scene renders without swapping gameplay maps')
    currentZ=0;map=surfaceMap;check(!ArtifactOmens.canDream(),'surface rest has no dream')
  } finally {toggleMap(false);restore(fixture);activeReplay=null}
}
