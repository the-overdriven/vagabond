// Shared Node/Cypress checks for hostile status reflection.
async function omensReflectionChecks(fixture) {
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const realChance=chance, realPick=pick
  const restore=save=>{loadGameFromObject(structuredClone(save),{isReplayInit:true});replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=true}
  const sample=id=>{const it=makeArtifactTrinket(id==='troglodyte'?'Feather':'Skull',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,id);it.curse=null;it.identified=true;return it}
  const reset=()=>{
    chance=realChance;pick=realPick;restore(fixture);enemies=[];groundItems=[];npcs=[];occupied=new Set();player.inventory=[sample('cursed_reflection')]
    player.equip={weapon:null,shield:null,armor:null};player.race='human';player.godMode=false;player.hp=player.maxHp=500;player.invisibleTurns=0
    for(const {key} of PLAYER_MONSTER_STATUS_DEFS)clearPlayerMonsterStatus(key)
    player.omens=ArtifactOmens.freshState();player.wayfaring=ArtifactWayfaring.freshState();currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;turnCount=1;spawnPoint={x:10,y:10}
    for(let y=30;y<=50;y++)for(let x=30;x<=50;x++){map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));foragedTiles.delete(keyXY(x,y))}
    resetSwimming();invalidateUndergroundFov();snapCameraToPlayer();discoverPlayerSight('arrival')
  }
  const foe=(name,ability,x=41,y=40,extra={})=>{const e=addEnemy({...ENEMY_TEMPLATE_BY_NAME[name],baseName:name,x,y,level:0,levelKind:'surface',alive:true,hp:100,maxHp:100,aware:true,sleeping:false,alarmed:false,equipment:null,abilities:[ability],...extra}, {presentAtSpawn:true});occupied.add(keyXY(x,y));return e}
  try {
    reset();check(ArtifactOmens.reflectionChance()===.4,'base reflection chance')
    player.inventory.push(sample('troglodyte'),sample('blessing_in_disguise'))
    const penalty=ArtifactWayfaring.positionStats();currentZ=1;ArtifactWayfaring.syncHealth()
    check(ArtifactWayfaring.positionStats()<penalty&&!player.omens.blessings.length,'Troglodyte intrinsic penalty never grants a blessing')
    currentZ=0;ArtifactWayfaring.syncHealth();player.inventory.splice(1)
    const curseItems=Array.from({length:7},()=>sample('premonition'));curseItems.forEach(it=>it.curse={everyTurns:100,types:['gold']});player.inventory.push(...curseItems)
    check(ArtifactOmens.reflectionChance()===.7,'reflection cap, identical curses count separately')
    player.inventory.splice(3);check(ArtifactOmens.reflectionChance()===.5,'two cursed items add 10 pp')
    player.inventory.push(sample('troglodyte'));check(Math.abs(ArtifactOmens.reflectionChance()-.55)<1e-8,'intrinsic curse counts for reflection')
    player.inventory.splice(1)
    let a=foe('Dreadling','root',41,40,{abilities:['root','evades']}), other=foe('Goblin','root',42,40)
    const rolls=[];chance=p=>{rolls.push(p);return true};applyEnemyContactStatuses(a)
    check(rolls.length===2&&rolls[0]===(ROOT_CONFIG.hitChance??.25)&&rolls[1]===.4,'reflection rolls only after root proc')
    check(player.rootTurns===0&&ArtifactOmens.enemyRooted(a)&&!ArtifactOmens.enemyRooted(other),'root reflects only to source')
    check(a.rootReadyTurn===turnCount+(ROOT_CONFIG.cooldownTurns??5)+1,'root cast cooldown remains')
    const rootX=a.x;chance=()=>false;check(!tryEvadePlayerAttack(a),'root blocks active evasion');player.x=38
    takeRootedEnemyTurn(a);check(a.x===rootX,'rooted enemy cannot pursue')
    const before=player.hp;player.x=40;takeRootedEnemyTurn(a);check(player.hp<before,'rooted enemy can attack adjacent player')
    chance=p=>p===.25;applyEnemyContactStatuses(other);check(player.rootTurns>0&&player.rootSourceId===other.id,'failed reflection leaves ordinary debuff')
    player.rootTurns=0;player.rootSourceId=null;player.rootFlavor=null
    enemies=[];occupied=new Set();a=foe('Gorgon','petrifyingGaze',42,40);chance=()=>true
    check(tryEnemyGazeOrWail(a)&&player.gazeTurns===0&&ArtifactGeomancy.petrified(a),'gaze reflects into temporary petrification')
    check(a.geomancyPetrifiedUntil===turnCount+4&&a.gazeReadyTurn===turnCount+6,'gaze duration and cooldown')
    let b=foe('Banshee','wail',40,42);check(tryEnemyGazeOrWail(b)&&player.confusionTurns===0&&b.artifactConfusedUntilTurn===turnCount+6,'wail reflects into monster confusion')
    let c=foe('Mummy','mummyCurse',40,41);const atk=enemyAtk(c);applyEnemyContactStatuses(c)
    check(player.mummyCurseTurns===0&&enemyAtk(c)===Math.max(1,atk-2)&&c.omensCurseUntil===turnCount+5,'curse lowers only monster combat ATK')
    // Deliberately use an undead attacker: reflected poison bypasses its venom resistance.
    let d=foe('Mummy','poison',39,40);applyEnemyPoison(d)
    check(player.poisonTurns===0&&d.poisonTurns>0&&d.poisonDamageRemaining===monsterPoisonBudget(d.maxHp),'poison bypasses undead immunity')
    const poisonHp=d.hp;turnCount+=2;tickEnemyPoison();check(d.hp<poisonHp,'reflected poison ticks normally')
    // Real spell path, not a direct call of the reflection helper.
    let w=foe('Goblin','weaken',41,41);const max=w.maxHp,permanent=enemyPermanentStats(w)
    pick=arr=>arr[0];check(tryEnemySpell(w)&&player.weakenTurns===0&&ArtifactOmens.enemyMaxHp(w)===90&&w.hp===90,'weakness reflects and clamps HP')
    check(w.maxHp===max&&JSON.stringify(enemyPermanentStats(w))===JSON.stringify(permanent),'temporary weakening preserves permanent stats')
    let s=foe('Goblin','slow',42,41);const spd=enemySpd(s);check(tryEnemySpell(s)&&player.slowTurns===0&&enemySpd(s)===slowedCombatSpeed(spd),'slow reflects')
    const beforeSave=JSON.stringify(enemies.map(e=>[e.id,e.hp,e.omensRootUntil,e.omensCurseUntil,e.omensWeakenUntil,e.artifactSlowUntilTurn,e.geomancyPetrifiedUntil,e.poisonTurns]))
    const saved=buildSaveObject();restore(saved)
    check(JSON.stringify(enemies.map(e=>[e.id,e.hp,e.omensRootUntil,e.omensCurseUntil,e.omensWeakenUntil,e.artifactSlowUntilTurn,e.geomancyPetrifiedUntil,e.poisonTurns]))===beforeSave,'all reflected statuses survive save')
    w=enemies.find(e=>e.id===w.id);turnCount=w.omensWeakenUntil;check(ArtifactOmens.enemyMaxHp(w)===max&&w.hp===90,'expiry restores cap, does not heal')
    check(!ArtifactOmens.enemyRooted(enemies[0]),'root expires with game time')
    reset();a=foe('Dreadling','root');player.inventory=[];chance=p=>{if(p!==.25)throw Error('unexpected reflection roll');return true};applyEnemyContactStatuses(a)
    check(player.rootTurns>0&&!ArtifactOmens.enemyRooted(a),'no artifact preserves original proc RNG')
    // Unidentified effect does not name its hidden power.
    reset();a=foe('Mummy','mummyCurse');player.inventory[0].identified=false;const oldLog=log,lines=[]
    try {log=m=>lines.push(m);chance=()=>true;applyEnemyContactStatuses(a)} finally {log=oldLog}
    check(lines.some(m=>m.includes('strange magic'))&&!lines.some(m=>m.includes('Cursed Reflection')),'unidentified power remains secret')
    // A real seeded combat turn with the reflected status recorded in replay.
    reset();a=foe('Dreadling','root',41,40,{atk:20,spd:5});player.inventory.push(...curseItems.map(it=>structuredClone(it)))
    rngState=3242;startReplayRecording();for(let i=0;i<8;i++)await skipTurn()
    const snapshot=()=>JSON.stringify({turn:turnCount,hp:player.hp,root:player.rootTurns,foes:enemies.map(e=>[e.id,e.hp,e.x,e.y,e.omensRootUntil,e.rootReadyTurn])})
    const expected=snapshot(),record=structuredClone(replayData)
    check(enemies.some(e=>e.omensRootUntil>0),'seeded scenario actually reflects root')
    restore(record.initialState);activeReplay=record;replayRngIndex=0;replayPlaying=true;replaySimulationMode=true
    for(const action of record.actions)await runReplayAction(action)
    check(snapshot()===expected&&replayRngIndex===record.rng.length,'reflection replays exactly')
  } finally {chance=realChance;pick=realPick;restore(fixture);activeReplay=null}
}
