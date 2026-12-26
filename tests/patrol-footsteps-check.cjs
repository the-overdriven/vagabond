'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {run,context} = require('./helpers/node-game-runtime.cjs')

async function ready() {
  await run('loadContent()')
  context.patrolSave = require('./saves/Tester_start.json')
  run(`loadGameFromObject(structuredClone(patrolSave),{isReplayInit:true})
    log=()=>{};replayRecording=false;replayAnimationsDisabled=false;replaySimulationMode=false;replayPlaying=false
    invOpen=false;mapOpen=false;raceOpen=false;currentZ=0;map=surfaceMap;spawnPoint={x:101,y:101}
    player.x=40;player.y=40;player.hp=player.maxHp=1000;player.permadeath=false
    player.race='human';player.godMode=false;player.wayfaring=ArtifactWayfaring.freshState()
    player.equip={weapon:null,armor:null,shield:null}
    enemies=[];npcs=[];groundItems=[];occupied=new Set();turnCount=0;consecutiveWaitTurns=0
    for(let y=15;y<=65;y++) for(let x=15;x<=65;x++) {
      map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));discovered[y][x]=true
    }
    globalThis.patrolLogs=[];globalThis.patrolSounds=[]
    globalThis.patrolOriginalLog=log;globalThis.patrolOriginalPlay=LootAudio.play
    log=(msg,cls)=>patrolLogs.push([msg,cls])
    LootAudio.play=(cue,delay)=>patrolSounds.push([cue,delay])
    globalThis.patrolGuardAt=(x,y,extra={})=>({id:'guard-'+x+'-'+y,name:'Goblin',baseName:'Goblin',x,y,
      level:0,hp:50,maxHp:50,alive:true,atk:1,def:1,spd:1,aggro:5,tier:1,
      abilities:[],wander:'patrol',patrolPoints:[{x,y},{x:x+1,y}],patrolGoal:1,patrolPath:null,
      aware:false,alarmed:false,alarmedZ:null,alarmedLevelKind:null,groundingLostAbilities:[],
      poisonTurns:0,poisonDamageRemaining:0,poisonDamagePerTurn:0,poisonAppliedTurn:-1,
      bleedDamageRemaining:0,bleedDamagePerTurn:0,bleedAppliedTurn:-1,
      invisibleUntilTurn:0,invisibilityReadyTurn:0,
      omensRootUntil:0,omensCurseUntil:0,omensWeakenUntil:0,spiritsWeakenUntil:0,
      humanoid:true,...extra})
    globalThis.patrolHide=()=>{camX=200;camY=200}
    globalThis.patrolShow=()=>{camX=player.x-Math.floor(VIEW_W/2);camY=player.y-Math.floor(VIEW_H/2)}
  `)
}

test('an unseen patrol guard within 30 tiles logs footsteps and plays the cue on a 15-turn cooldown', async () => {
  await ready()
  run(`patrolHide();enemies=[patrolGuardAt(65,40)];rebuildActiveLevelOccupancy();turnCount=100
    updatePatrolFootsteps()`)
  assert.deepEqual(JSON.parse(run('JSON.stringify(patrolLogs)')), [["You hear someone's footsteps.",'info']])
  assert.deepEqual(JSON.parse(run('JSON.stringify(patrolSounds)')), [['patrolFootsteps',0]])
  assert.equal(run('player.nextPatrolFootstepTurn'),115)
  assert.equal(run('JSON.parse(JSON.stringify(buildSaveObject())).player.nextPatrolFootstepTurn'),115,
    'the cooldown turn is part of the saved player state')

  run('turnCount=114;updatePatrolFootsteps()')
  assert.equal(run('patrolLogs.length'),1,'the cue stays silent before the cooldown ends')
  run('turnCount=115;updatePatrolFootsteps()')
  assert.equal(run('patrolLogs.length'),2,'the cue returns exactly 15 turns after the last one')
  assert.equal(run('player.nextPatrolFootstepTurn'),130)
})

test('patrol footsteps require a guard within 30 tiles and no visible guard', async () => {
  await ready()
  run(`patrolHide();enemies=[patrolGuardAt(71,40)];turnCount=50;updatePatrolFootsteps()`)
  assert.equal(run('patrolLogs.length'),0,'31 tiles away is out of earshot')
  run(`enemies=[patrolGuardAt(70,40)];updatePatrolFootsteps()`)
  assert.equal(run('patrolLogs.length'),1,'exactly 30 tiles away can be heard')

  await ready()
  run(`patrolShow();enemies=[patrolGuardAt(43,40)];turnCount=50;updatePatrolFootsteps()`)
  assert.equal(run('enemyIsVisibleOnMainView(enemies[0])'),true)
  assert.equal(run('patrolLogs.length'),0,'a visible patrolling guard makes no unseen footstep cue')

  await ready()
  run(`patrolShow();enemies=[patrolGuardAt(55,40),patrolGuardAt(43,40,{id:'other-guard'})]
    turnCount=50;updatePatrolFootsteps()`)
  assert.equal(run('enemyIsVisibleOnMainView(enemies[0])'),false)
  assert.equal(run('enemyIsVisibleOnMainView(enemies[1])'),true)
  assert.equal(run('patrolLogs.length'),0,'seeing any other guard also suppresses the cue')
})

test('busy fights suppress patrol footsteps, while passive or non-patrol creatures do not count as guards', async () => {
  await ready()
  run(`patrolHide();enemies=[patrolGuardAt(55,40),patrolGuardAt(56,40,{id:'wolf',name:'Wolf',
    baseName:'Wolf',wander:false,aware:true})];turnCount=50;updatePatrolFootsteps()`)
  assert.equal(run('patrolLogs.length'),0,'an aware enemy keeps the player busy fighting')

  await ready()
  run(`patrolHide();enemies=[patrolGuardAt(55,40),patrolGuardAt(56,40,{id:'wolf',name:'Wolf',
    baseName:'Wolf',wander:false,lastHitTurn:50})];turnCount=50;updatePatrolFootsteps()`)
  assert.equal(run('patrolLogs.length'),0,'an enemy damaged this turn is still an active fight')

  await ready()
  run(`patrolShow();enemies=[patrolGuardAt(55,40),patrolGuardAt(43,40,{id:'wolf',name:'Wolf',
    baseName:'Wolf',wander:false,aggro:0})];turnCount=50;updatePatrolFootsteps()`)
  assert.equal(run('patrolLogs.length'),1,'a passive visible creature is not a fight')

  await ready()
  run(`patrolShow();enemies=[patrolGuardAt(55,40),patrolGuardAt(43,40,{id:'wolf',name:'Wolf',
    baseName:'Wolf',wander:false})];turnCount=50;updatePatrolFootsteps()`)
  assert.equal(run('patrolLogs.length'),1,'an unaware creature that is not fighting does not suppress the cue')

  await ready()
  run(`patrolHide();enemies=[patrolGuardAt(45,40,{id:'wanderer',wander:'roam'})]
    turnCount=50;updatePatrolFootsteps()`)
  assert.equal(run('patrolLogs.length'),0,'ordinary wanderers are not patrolling guards')
})

test('a consumed world turn checks patrol footsteps after enemy actions', async () => {
  await ready()
  run(`patrolHide();enemies=[patrolGuardAt(55,40)];rebuildActiveLevelOccupancy()`)
  await run('skipTurn()')
  assert.equal(run('turnCount'),1)
  assert.equal(run("patrolLogs.some(([msg])=>msg===\"You hear someone's footsteps.\")"),true)
  assert.equal(run('patrolSounds.some(([cue])=>cue==="patrolFootsteps")'),true)
  assert.equal(run('player.nextPatrolFootstepTurn'),16)
})

test('an alerted patrol guard abandons its route and hunts beyond normal aggro', async () => {
  await ready()
  run(`patrolHide();enemies=[patrolGuardAt(48,40)];rebuildActiveLevelOccupancy();turnCount=10`)
  await run('skipTurn()')
  assert.equal(run('enemies[0].x'),49,'a calm guard keeps walking its patrol route')

  await ready()
  run(`patrolHide();enemies=[patrolGuardAt(48,40,{alarmed:true,alarmedZ:0,
    alarmedLevelKind:currentLevelKind()})];rebuildActiveLevelOccupancy();turnCount=10`)
  await run('skipTurn()')
  assert.equal(run('enemies[0].x'),47,
    'alarm pulls the guard toward the player instead of along its patrol route')
  assert.equal(run('enemies[0].aware && enemies[0].alarmed'),true)
})
