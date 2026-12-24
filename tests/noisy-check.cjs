const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {run, context} = require('./helpers/node-game-runtime.cjs')

;(async () => {
  await run('loadContent()')
  context.fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'saves/Tester_start.json'), 'utf8'))
  context.fixture.version = run('SAVE_VERSION')
  run('loadGameFromObject(fixture,{isReplayInit:true})')
  assert.equal(run('NOISY_CONFIG.alarmChance'), 0.3)
  assert.equal(run('NOISY_CONFIG.alarmRadius'), 30)
  run(`(() => {
    replayAnimationsDisabled=true; replayRecording=false; replayPlaying=false
    surfaceMap=Array.from({length:MAP_H},()=>Array(MAP_W).fill('grass'))
    currentZ=0; currentCave=-1; map=surfaceMap; enemies=[]; npcs=[]; occupied=new Set(); turnCount=0
    deathTransition=null; spawnPoint={x:5,y:5}
    player.x=50; player.y=50; player.hp=5000; player.maxHp=5000
    player.invisibleTurns=0; player.race='human'; player.godMode=false
    player.equip={weapon:null,shield:null,armor:null,blackkey:null}
    player.profanumDisguise=null; player.profanumProneActions=0
    snapCameraToPlayer()
    globalThis.checkLogs=[]
    log=(message,type)=>globalThis.checkLogs.push((type||'')+'|'+message)
    globalThis.testSpawn=(name,x,y,aware=false)=>{
      const t=ENEMY_TEMPLATE_BY_NAME[name]
      const e=addEnemy({...t,name,baseName:name,abilities:[...t.abilities],x,y,homeX:x,homeY:y,
        homeTileType:'grass',hp:t.hp,maxHp:t.hp,alive:true,level:0,caveIndex:-1,
        prefix:null,equipment:null,aware})
      occupied.add(keyXY(x,y))
      return e
    }
  })()`)

  assert.equal(run(`['Schpukus','Ratling','Harpy','Ogre','Banshee']
    .every(n=>ENEMY_TEMPLATE_BY_NAME[n].abilities.includes('noisy'))`), true,
  'five natural species have noisy')
  assert.equal(run(`ENEMY_TEMPLATE_BY_NAME.Wolf.abilities.includes('noisy')`), false)
  assert.equal(run(`enemyPrefixNames(ENEMY_TEMPLATE_BY_NAME.Wolf).includes('Noisy')`), true,
    'Noisy is a random prefix option for other species')
  assert.equal(run(`enemyPrefixNames(ENEMY_TEMPLATE_BY_NAME.Ratling, true).includes('Noisy')`), false,
    'natural noisy species never roll the redundant prefix')
  assert.equal(run(`(() => {
    const e={name:'Wolf',abilities:['summon'],hp:11,maxHp:11,atk:3,def:1,spd:6,aggro:4}
    const base=prefixBaseStats(e); applyEnemyPrefix(e,'Noisy')
    return e.abilities.filter(a=>a==='noisy').length===1 && e.atk===base.atk &&
      e.maxHp===base.hp && e.aggro===base.aggro
  })()`), true, 'Noisy prefix adds exactly the noisy ability and changes no stats')

  assert.equal(run(`Noisy.screamMessage(testSpawn('Ratling',49,50))`),
    'The Ratling screams loudly. This may alarm other enemies!')
  assert.equal(run(`Noisy.screamMessage(Object.assign(testSpawn('Banshee',48,50),{nightDormant:false}))`),
    'The Banshee wails loudly. This may alarm other enemies!',
  'undead classification wins over humanoid for a Banshee')
  assert.equal(run(`Noisy.screamMessage(testSpawn('Harpy',47,50))`),
    'The Harpy howls loudly. This may alarm other enemies!')

  const result = run(`(() => {
    enemies=[]; occupied=new Set(); turnCount=0
    player.x=50; player.y=50; player.invisibleTurns=0
    const source=testSpawn('Harpy',48,50)
    const near=testSpawn('Wolf',70,50)
    const edge=testSpawn('Wolf',78,50)
    const far=testSpawn('Wolf',79,50)
    const otherLevel=testSpawn('Wolf',49,50); otherLevel.level=-1
    NOISY_CONFIG.alarmChance=1
    const outOfRange=testSpawn('Wolf',54,50)
    const outOfAggro=Noisy.tryScream(outOfRange)
    enemies=enemies.filter(e=>e!==outOfRange); occupied.delete(keyXY(54,50))
    const before=checkLogs.length
    const screamed=Noisy.tryScream(source)
    const sameTurn=Noisy.tryScream(source)
    const nonNoisy=Noisy.tryScream(near)
    const first={screamed,sameTurn,nonNoisy,outOfAggro,
      screamTurn:source.noisyScreamTurn,rolledTurn:source.noisyRolledTurn,
      icon:Noisy.isScreaming(source),
      message:checkLogs[before],
      nearJob:!!near.miningInvestigation, nearAlarmed:near.alarmed,
      edgeJob:!!edge.miningInvestigation, farJob:!!far.miningInvestigation,
      farAlarmed:!!far.alarmed, otherLevelJob:!!otherLevel.miningInvestigation,
      sourceJob:!!source.miningInvestigation,
      jobSource:near.miningInvestigation?.source,
      jobPersistent:near.miningInvestigation?.persistent,
      jobSourceId:near.miningInvestigation?.sourceEnemyId===source.id}
    return first
  })()`)
  assert.equal(result.screamed, true)
  assert.equal(result.sameTurn, false, 'only one scream roll per creature per turn')
  assert.equal(result.nonNoisy, false, 'ordinary monsters never scream')
  assert.equal(result.outOfAggro, false, 'no roll outside effective aggro')
  assert.equal(result.message, 'bad|The Harpy howls loudly. This may alarm other enemies!')
  assert.equal(result.nearJob, true)
  assert.equal(result.nearAlarmed, true)
  assert.equal(result.edgeJob, true, 'the 30-tile radius is inclusive')
  assert.equal(result.farJob, false, '33 tiles away is outside the alarm radius')
  assert.equal(result.farAlarmed, false)
  assert.equal(result.otherLevelJob, false, 'other floors are not alerted')
  assert.equal(result.sourceJob, false, 'the crier does not investigate itself')
  assert.equal(result.jobSource, 'noisy')
  assert.equal(result.jobPersistent, true)
  assert.equal(result.jobSourceId, true)
  assert.equal(result.icon, true)

  const movement = run(`(() => {
    const near=enemies.find(e=>e.name==='Wolf' && e.x===70)
    const start=[near.x,near.y]
    const firstMove=Mining.investigate(near)
    const afterFirst=[near.x,near.y]
    player.x=40; player.y=60
    const secondMove=Mining.investigate(near)
    const afterSecond=[near.x,near.y]
    return {firstMove,afterFirst,secondMove,afterSecond,still:!!near.miningInvestigation}
  })()`)
  assert.equal(movement.firstMove, true)
  assert.equal(JSON.stringify(movement.afterFirst), '[69,50]', 'one step toward the player')
  assert.equal(movement.secondMove, true)
  assert.equal(Math.max(Math.abs(movement.afterSecond[0] - 40), Math.abs(movement.afterSecond[1] - 60)),
    Math.max(Math.abs(69 - 40), Math.abs(50 - 60)) - 1,
  'the persistent alarm follows the player\'s new position')
  assert.equal(movement.still, true)

  const released = run(`(() => {
    const near=enemies.find(e=>e.name==='Wolf' && e.x>60)
    player.x=100; player.y=110
    Noisy.updateAlarms()
    const afterLeave={job:!!near.miningInvestigation,alarmed:near.alarmed}
    player.x=50; player.y=50; turnCount=2
    const source=enemies.find(e=>e.name==='Harpy' && e.x===48)
    source.noisyRolledTurn=-1
    NOISY_CONFIG.alarmChance=1
    near.x=70; near.y=50; near.aware=false
    occupied.add(keyXY(70,50))
    const again=Noisy.tryScream(source)
    const armed={job:!!near.miningInvestigation,alarmed:near.alarmed}
    killEnemy(source,false)
    const afterDeath={job:!!near.miningInvestigation,alarmed:near.alarmed}
    return {afterLeave,again,armed,afterDeath}
  })()`)
  assert.deepEqual(JSON.parse(JSON.stringify(released.afterLeave)), {job: false, alarmed: false},
    'leaving aggro ends the scream-driven pursuit')
  assert.equal(released.again, true)
  assert.deepEqual(JSON.parse(JSON.stringify(released.armed)), {job: true, alarmed: true})
  assert.deepEqual(JSON.parse(JSON.stringify(released.afterDeath)), {job: false, alarmed: false},
    'killing the crier ends the scream-driven pursuit')

  const persistence = run(`(() => {
    enemies=[]; occupied=new Set(); turnCount=4
    player.x=50; player.y=50
    const source=testSpawn('Ratling',48,50)
    const listener=testSpawn('Wolf',70,50)
    NOISY_CONFIG.alarmChance=1
    Noisy.tryScream(source)
    const save=buildSaveObject()
    const savedSource=save.enemies.find(e=>e.id===source.id)
    const savedListener=save.enemies.find(e=>e.id===listener.id)
    loadGameFromObject(JSON.parse(JSON.stringify(save)))
    const restoredSource=enemies.find(e=>e.id===source.id)
    const restoredListener=enemies.find(e=>e.id===listener.id)
    return {
      savedSource:{rolled:savedSource.noisyRolledTurn,scream:savedSource.noisyScreamTurn},
      savedListener:restoredListener?.miningInvestigation || null,
      restoredSource:{rolled:restoredSource.noisyRolledTurn,scream:restoredSource.noisyScreamTurn},
      restoredListener:restoredListener?.miningInvestigation || null,
      alarmStillActive:Noisy.alarmIsActive(restoredListener?.miningInvestigation),
    }
  })()`)
  assert.deepEqual(JSON.parse(JSON.stringify(persistence.savedSource)), {rolled: 4, scream: 4})
  assert.equal(persistence.restoredSource.rolled, 4)
  assert.equal(persistence.restoredSource.scream, 4)
  assert.equal(persistence.restoredListener?.source, 'noisy')
  assert.equal(persistence.restoredListener?.persistent, true)
  assert.equal(persistence.alarmStillActive, true)

  const ai = run(`(() => {
    enemies=[]; occupied=new Set(); turnCount=0; deathTransition=null
    surfaceMap=Array.from({length:MAP_H},()=>Array(MAP_W).fill('grass'))
    player.x=50; player.y=50; player.hp=5000; player.invisibleTurns=0; player.godMode=false
    player.equip={weapon:null,shield:null,armor:null,blackkey:null}
    log=()=>{}
    const source=testSpawn('Harpy',48,50,true)
    const listener=testSpawn('Wolf',70,50,false)
    NOISY_CONFIG.alarmChance=1
    enemyTurn()
    const firstTurn={turn:turnCount,rolled:source.noisyRolledTurn,scream:source.noisyScreamTurn,
      icon:Noisy.isScreaming(source),job:!!listener.miningInvestigation,
      listenerMoved:listener.x<70,sourceAdjacent:source.x===49}
    const sameTurn=Noisy.tryScream(source)
    player.x=150; player.y=150
    enemyTurn()
    const afterLeaving={turn:turnCount,screamTurn:source.noisyScreamTurn,job:!!listener.miningInvestigation,
      icon:Noisy.isScreaming(source)}
    return {firstTurn,sameTurn,afterLeaving}
  })()`)
  assert.equal(ai.firstTurn.rolled, 1, 'ordinary enemy AI rolls the noisy ability')
  assert.equal(ai.firstTurn.scream, 1)
  assert.equal(ai.firstTurn.icon, true)
  assert.equal(ai.firstTurn.job, true)
  assert.equal(ai.firstTurn.listenerMoved, true, 'an alerted listener advances on the same turn')
  assert.equal(ai.firstTurn.sourceAdjacent, true)
  assert.equal(ai.sameTurn, false, 'a second enemy phase cannot reroll the same creature')
  assert.equal(ai.afterLeaving.screamTurn, 1, 'leaving aggro prevents later screams')
  assert.equal(ai.afterLeaving.job, false, 'leaving aggro releases the listeners')
  assert.equal(ai.afterLeaving.icon, false)

  const wallRoute = run(`(() => {
    enemies=[]; occupied=new Set(); turnCount=0
    surfaceMap=Array.from({length:MAP_H},()=>Array(MAP_W).fill('grass'))
    currentZ=0; currentCave=-1; map=surfaceMap
    player.x=50; player.y=50; player.invisibleTurns=0; player.godMode=false
    log=()=>{}
    for(let y=45;y<=55;y++) surfaceMap[y][59]='cavewall'
    const source=testSpawn('Harpy',48,50,true)
    const listener=testSpawn('Wolf',60,50,false)
    NOISY_CONFIG.alarmChance=1
    Noisy.tryScream(source)
    const path=[]
    let adjacent=false
    for(let i=0;i<20;i++){
      const from=[listener.x,listener.y]
      const moved=Mining.investigate(listener)
      path.push({from,to:[listener.x,listener.y],moved})
      if(Math.max(Math.abs(listener.x-player.x),Math.abs(listener.y-player.y))<=1){adjacent=true;break}
    }
    return {adjacent,path}
  })()`)
  assert.equal(wallRoute.adjacent, true, 'the bounded pursuit fallback routes around a wall')
  assert(wallRoute.path.length >= 10, 'the route takes the long way around the wall')
  for (const step of wallRoute.path) {
    assert.equal(step.moved, true)
    assert.equal(Math.max(Math.abs(step.to[0] - step.from[0]), Math.abs(step.to[1] - step.from[1])), 1,
      'each alarm step is exactly one legal tile')
  }
  const wallSteps = JSON.parse(JSON.stringify(wallRoute.path))
  assert.equal(run(`(${JSON.stringify(wallSteps)}).every(s=>map[s.to[1]][s.to[0]]!=='cavewall')`), true,
    'alarm followers never walk through walls')

  console.log('noisy checks passed')
})().catch(error => {
  console.error(error)
  process.exit(1)
})
