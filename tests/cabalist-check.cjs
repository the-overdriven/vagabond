const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {run, context} = require('./helpers/node-game-runtime.cjs')

;(async () => {
  await run('loadContent()')
  context.fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'saves/Tester_start.json'), 'utf8'))
  context.fixture.version = run('SAVE_VERSION')
  run('loadGameFromObject(fixture,{isReplayInit:true})')

  assert.equal(run('CABALIST_CONFIG.cooldownTurns'), 10)
  assert.equal(run('CABALIST_CONFIG.areaSize'), 5)
  assert.equal(run('CABALIST_CONFIG.atkMultiplier'), 0.1)
  assert.equal(run(`enemyPrefixNames(ENEMY_TEMPLATE_BY_NAME.Orc, true).includes('Cabalist')`), true)
  assert.equal(run(`enemyPrefixNames(ENEMY_TEMPLATE_BY_NAME.Wolf, true).includes('Cabalist')`), false,
    'Cabalist prefix is offered only to humanoids')
  assert.equal(run(`(() => {
    const e={name:'Orc',abilities:['enrage'],humanoid:true,hp:43,maxHp:43,atk:10,def:2,spd:5,aggro:3}
    applyEnemyPrefix(e,'Cabalist')
    return e.abilities.filter(a=>a==='cabalist').length===1 && e.atk===10
  })()`), true, 'Cabalist prefix adds its ability without changing stats')

  run(`(() => {
    replayAnimationsDisabled=true; replayRecording=false; replayPlaying=false
    surfaceMap=Array.from({length:MAP_H},()=>Array(MAP_W).fill('grass'))
    currentZ=0; currentCave=-1; map=surfaceMap; npcs=[]; deathTransition=null
    globalThis.cabalLogs=[]
    log=(message,type)=>cabalLogs.push((type||'')+'|'+message)
    globalThis.cabalReset=()=>{
      enemies=[]; occupied=new Set(); turnCount=0; deathTransition=null
      player.x=50; player.y=50; player.hp=5000; player.maxHp=5000
      player.invisibleTurns=0; player.godMode=false; player.race='human'
      player.profanumDisguise=null; player.profanumProneActions=0
      player.equip={weapon:null,shield:null,armor:null,blackkey:null}
      player.lastPositionChangeTurn=-2; player.baseAtk=10
      cabalLogs.length=0
    }
    globalThis.cabalSpawn=(name,x,y,cabalist=true)=>{
      const t=ENEMY_TEMPLATE_BY_NAME[name]
      const e=addEnemy({...t,name,baseName:name,
        abilities:cabalist?[...t.abilities,'cabalist']:[...t.abilities],
        x,y,homeX:x,homeY:y,homeTileType:'grass',hp:t.hp,maxHp:t.hp,alive:true,
        level:0,caveIndex:-1,prefix:null,equipment:null,aware:true})
      occupied.add(keyXY(x,y)); return e
    }
  })()`)

  const preconditions = run(`(() => {
    cabalReset()
    const e=cabalSpawn('Orc',47,50)
    const out={}
    out.baseline=Cabalist.tryCast(e)
    cabalReset(); const adjacent=cabalSpawn('Orc',49,50)
    out.adjacent=Cabalist.tryCast(adjacent)
    cabalReset(); const moved=cabalSpawn('Orc',47,50)
    player.lastPositionChangeTurn=turnCount
    out.moved=Cabalist.tryCast(moved)
    cabalReset(); const hidden=cabalSpawn('Orc',47,50)
    player.invisibleTurns=1
    out.hidden=Cabalist.tryCast(hidden)
    cabalReset(); const silenced=cabalSpawn('Orc',47,50)
    silenced.artifactSilencedUntilTurn=turnCount+5
    out.silenced=Cabalist.tryCast(silenced)
    return out
  })()`)
  assert.equal(preconditions.baseline, true)
  assert.equal(preconditions.adjacent, false, 'never casts on an adjacent player')
  assert.equal(preconditions.moved, false, 'player movement on the previous turn prevents casting')
  assert.equal(preconditions.hidden, false, 'invisibility prevents casting')
  assert.equal(preconditions.silenced, false, 'Silence prevents the spell')

  const curse = run(`(() => {
    cabalReset()
    const caster=cabalSpawn('Orc',47,50)
    const second=cabalSpawn('Orc',53,50)
    const baseAtk=playerAtk(), permanentAtk=playerAtk(true)
    const cast=Cabalist.tryCast(caster)
    const covered=[]
    for(const [dx,dy] of [[0,0],[2,2],[-2,-2],[-2,2],[3,0],[0,3]]){
      player.x=50+dx; player.y=50+dy
      covered.push({dx,dy,cursed:Cabalist.playerCursed(),atk:playerAtk()})
    }
    player.x=50; player.y=50
    return {cast,casterCaster:caster.cabalistCurse,secondCurse:second.cabalistCurse,
      ready:caster.cabalistReadyTurn,baseAtk,permanentAtk,atk:playerAtk(),permanentAfter:playerAtk(true),
      icon:Cabalist.hasActiveCurse(caster),covered,
      message:cabalLogs[cabalLogs.length-1]}
  })()`)
  assert.equal(curse.cast, true)
  assert.deepEqual(JSON.parse(JSON.stringify(curse.casterCaster)), {x:50, y:50, z:0, levelKind:'surface'})
  assert.equal(curse.secondCurse, null, 'another Cabalist cannot create a second curse')
  assert.equal(curse.ready, 10, 'ten-turn cooldown begins on cast')
  assert.equal(curse.baseAtk, 10)
  assert.equal(curse.atk, 1, 'effective ATK is reduced by 90%')
  assert.equal(curse.permanentAtk, 10)
  assert.equal(curse.permanentAfter, 10, 'permanent/ranking ATK is unchanged')
  assert.equal(curse.icon, true)
  assert.equal(curse.message, 'bad|The Orc curses the ground beneath you with crimson sigils!')
  for (const cell of curse.covered) {
    const inside = Math.abs(cell.dx) <= 2 && Math.abs(cell.dy) <= 2
    assert.equal(cell.cursed, inside, `5x5 coverage at offset ${cell.dx},${cell.dy}`)
    assert.equal(cell.atk, inside ? 1 : 10)
  }

  const lifecycle = run(`(() => {
    cabalReset()
    const caster=cabalSpawn('Orc',47,50)
    const other=cabalSpawn('Orc',53,50)
    Cabalist.tryCast(caster)
    player.x=60; player.y=50
    caster.x=57; occupied.delete(keyXY(47,50)); occupied.add(keyXY(57,50))
    other.x=63; occupied.delete(keyXY(53,50)); occupied.add(keyXY(63,50))
    const cooldown=[]
    for(const t of [9,10,11]){
      turnCount=t
      cooldown.push({t,cast:Cabalist.tryCast(caster)})
    }
    const recast={curse:caster.cabalistCurse,ready:caster.cabalistReadyTurn,cooldown}
    player.x=50; player.y=50
    const oldGround=Cabalist.playerCursed()
    player.x=60; player.y=50
    const newGround=Cabalist.playerCursed()
    // The other Cabalist cannot duplicate the active curse even from outside it.
    player.x=66; player.y=50; other.cabalistReadyTurn=0; turnCount=20
    const duplicate=Cabalist.tryCast(other)
    const otherCurse=other.cabalistCurse
    // Fleeing clears the stored curse permanently and restores ATK.
    caster.rareFleeTurns=1
    Cabalist.update()
    player.x=60; player.y=50
    const afterFlee={curse:caster.cabalistCurse,active:Cabalist.hasActiveCurse(caster),
      cursed:Cabalist.playerCursed(),atk:playerAtk()}
    return {recast,oldGround,newGround,duplicate,otherCurse,afterFlee}
  })()`)
  assert.equal(lifecycle.recast.cooldown[0].cast, false, 'cooldown blocks at turn 9')
  assert.equal(lifecycle.recast.cooldown[1].cast, true, 'cooldown is ready on turn 10')
  assert.equal(lifecycle.recast.cooldown[2].cast, false, 'player is already inside the new curse')
  assert.deepEqual(JSON.parse(JSON.stringify(lifecycle.recast.curse)), {x:60, y:50, z:0, levelKind:'surface'})
  assert.equal(lifecycle.recast.ready, 20)
  assert.equal(lifecycle.oldGround, false, 'the old square stops being cursed')
  assert.equal(lifecycle.newGround, true)
  assert.equal(lifecycle.duplicate, false)
  assert.equal(lifecycle.otherCurse, null)
  assert.deepEqual(JSON.parse(JSON.stringify(lifecycle.afterFlee)),
    {curse:null, active:false, cursed:false, atk:10})

  const death = run(`(() => {
    cabalReset()
    const caster=cabalSpawn('Orc',47,50)
    Cabalist.tryCast(caster)
    const beforeAtk=playerAtk()
    killEnemy(caster,false)
    return {beforeAtk,afterAtk:playerAtk(),curse:caster.cabalistCurse || null,
      active:Cabalist.hasActiveCurse(caster),cursed:Cabalist.playerCursed()}
  })()`)
  assert.deepEqual(JSON.parse(JSON.stringify(death)),
    {beforeAtk:1, afterAtk:10, curse:null, active:false, cursed:false},
  'death ends the curse and restores ATK')

  const ai = run(`(() => {
    cabalReset()
    const caster=cabalSpawn('Orc',47,50,true); caster.aware=false
    enemyTurn()
    const first={turn:turnCount,atk:playerAtk(),permanent:playerAtk(true),curse:caster.cabalistCurse,
      ready:caster.cabalistReadyTurn,position:[caster.x,caster.y],aware:caster.aware,
      icon:Cabalist.hasActiveCurse(caster),lastLog:cabalLogs[cabalLogs.length-1]}
    const saved=JSON.parse(JSON.stringify(buildSaveObject()))
    loadGameFromObject(saved)
    const restored=enemies.find(e=>e.id===caster.id)
    const restoredState={curse:restored.cabalistCurse,ready:restored.cabalistReadyTurn,
      atk:playerAtk(),cursed:Cabalist.playerCursed(),icon:Cabalist.hasActiveCurse(restored)}
    return {first,restoredState}
  })()`)
  assert.equal(ai.first.turn, 1)
  assert.equal(ai.first.atk, 1)
  assert.equal(ai.first.permanent, 10)
  assert.deepEqual(JSON.parse(JSON.stringify(ai.first.curse)), {x:50, y:50, z:0, levelKind:'surface'})
  assert.equal(ai.first.ready, 11, 'AI cast starts the ten-turn cooldown')
  assert.equal(JSON.stringify(ai.first.position), '[47,50]', 'casting consumes the action instead of moving')
  assert.equal(ai.first.aware, true)
  assert.equal(ai.first.icon, true)
  assert.equal(ai.first.lastLog, 'bad|The Orc curses the ground beneath you with crimson sigils!')
  assert.deepEqual(JSON.parse(JSON.stringify(ai.restoredState)),
    {curse:{x:50, y:50, z:0, levelKind:'surface'}, ready:11, atk:1, cursed:true, icon:true},
  'active curse, caster cooldown and ATK penalty survive save/load')

  const movedTurn = run(`(() => {
    cabalReset()
    const caster=cabalSpawn('Orc',47,50,true); caster.aware=false
    player.lastPositionChangeTurn=turnCount
    enemyTurn()
    return {curse:caster.cabalistCurse,atk:playerAtk(),moved:caster.x!==47||caster.y!==50}
  })()`)
  assert.equal(movedTurn.curse, null)
  assert.equal(movedTurn.atk, 10)
  assert.equal(movedTurn.moved, true, 'without a cast the Cabalist spends its turn on ordinary pursuit')

  const status = run(`(() => {
    cabalReset()
    player.mummyCurseTurns=0
    const caster=cabalSpawn('Orc',47,50)
    Cabalist.tryCast(caster)
    const cursedOnly=activePlayerStatuses()
    const cabalistStatus=cursedOnly.find(status=>status.id==='cabalist-curse') || null
    player.mummyCurseTurns=4
    const both=activePlayerStatuses()
    const mummyStatus=both.find(status=>status.id==='mummy-curse') || null
    player.x=60
    const outside=activePlayerStatuses()
    player.x=50
    const back=activePlayerStatuses()
    return {cabalistStatus, mummyStatus,
      mummyLabelUnchanged:mummyStatus?.label,
      noMummyWithoutCurse:!cursedOnly.some(status=>status.id==='mummy-curse'),
      outsideHasCabalist:outside.some(status=>status.id==='cabalist-curse'),
      backHasCabalist:back.some(status=>status.id==='cabalist-curse'),
      distinctIds:cabalistStatus?.id!==mummyStatus?.id}
  })()`)
  assert.equal(status.cabalistStatus?.id, 'cabalist-curse')
  assert.equal(status.cabalistStatus?.label, 'Cursed')
  assert(status.cabalistStatus?.detail.includes('Cabalist curse'), 'tooltip names the Cabalist curse')
  assert(status.cabalistStatus?.detail.includes('90%'), 'tooltip explains the ATK penalty')
  assert(status.cabalistStatus?.detail.includes('Mummy Curse'), 'tooltip distinguishes Mummy Curse')
  assert.equal(status.mummyStatus?.id, 'mummy-curse')
  assert.equal(status.mummyLabelUnchanged, 'Cursed', 'the Mummy status keeps its displayed name')
  assert.equal(status.noMummyWithoutCurse, true)
  assert.equal(status.distinctIds, true)
  assert.equal(status.outsideHasCabalist, false, 'the status disappears outside the cursed square')
  assert.equal(status.backHasCabalist, true, 'the status returns inside the cursed square')

  const mummyRanged = run(`(() => {
    cabalReset()
    const atRange=cabalSpawn('Mummy',46,50,false)
    const tinyNear=cabalSpawn('Mummy',49,50,false)
    const tooFar=cabalSpawn('Mummy',45,50,false)
    turnCount=1
    const oldChance=chance
    try {
      chance=p=>p===0.25
      const ranged=tryEnemyGazeOrWail(atRange)
      const near=tryEnemyGazeOrWail(tinyNear)
      const far=tryEnemyGazeOrWail(tooFar)
      return {ranged, near, far, turns:player.mummyCurseTurns}
    } finally {chance=oldChance}
  })()`)
  assert.equal(mummyRanged.ranged, true, 'Mummy can curse from four tiles away')
  assert.equal(mummyRanged.turns, 4)
  assert.equal(mummyRanged.near, false, 'adjacent Mummy uses its ordinary melee contact curse')
  assert.equal(mummyRanged.far, false, 'Mummy curse does not reach beyond four tiles')

  const mummyAi = run(`(() => {
    cabalReset()
    player.mummyCurseTurns=0
    const mummy=cabalSpawn('Mummy',46,50,false); mummy.aware=false; mummy.nightDormant=false
    const oldChance=chance
    try { chance=p=>p===0.25; enemyTurn() } finally {chance=oldChance}
    return {turns:player.mummyCurseTurns,aware:mummy.aware,turn:turnCount}
  })()`)
  assert.equal(mummyAi.turns, 4, 'ordinary enemy AI casts Mummy curse from outside its AGGRO')
  assert.equal(mummyAi.aware, true)

  console.log('cabalist checks passed')
})().catch(error => {
  console.error(error)
  process.exit(1)
})
