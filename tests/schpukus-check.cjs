// Run with: node tests/schpukus-check.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {run, context} = require('./helpers/node-game-runtime.cjs')

context.fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'saves/Tester_start.json'), 'utf8'))
const check = (expression, message) => assert(run(expression), message)

async function main() {
  await run('loadContent()')
  run(`loadGameFromObject(structuredClone(fixture), {isReplayInit:true})
    log=()=>{}; replayRecording=false; replayPlaying=false; replayAnimationsDisabled=true
    raceOpen=false; mapOpen=false; invOpen=false; tradeOpen=false; deathTransition=null
    currentZ=chainZForDepth(4); map=deepLevels[2].map; currentCave=-1
    enemies=[]; npcs=[]; groundItems=[]; occupied=new Set()
    player.x=100; player.y=100; player.hp=1000; player.maxHp=1000
    player.equip.weapon={kind:'weapon',name:'Test Club',atk:10,grace:3}
    for(let y=97;y<=103;y++)for(let x=98;x<=107;x++)map[y][x]='dwarvenwall'
    for(let x=98;x<=107;x++)map[100][x]='marble'
    const testCrate=()=>{map[100][101]='dwarvencrate';deepLevels[2].crates=[{x:101,y:100,hp:1,lootKind:'potion'}]}
    const originalChance=chance
    let spawnRolls=0, spawnValue=0, thiefRolls=0, thiefValue=0.499
    chance=p=>p===0.15 ? (++spawnRolls, spawnValue<p) : p===0.5 ? (++thiefRolls, thiefValue<p) : false
    turnCount=worldCycleStartTurn
    testCrate()`)
  check(`ENEMY_TEMPLATE_BY_NAME.Schpukus.adaptiveOnly === undefined &&
    ENEMY_TEMPLATE_BY_NAME.Schpukus.rarity === 0 &&
    !naturalSpawnEligible(ENEMY_TEMPLATE_BY_NAME.Schpukus) &&
    !surfaceSpawnEligible(ENEMY_TEMPLATE_BY_NAME.Schpukus) &&
    !dungeonEncounterTemplatesForDepth('dwarvenRuins', -4, {nativeBiomes:['event-only'],
      minDepthByTier:{2:1}}).some(t=>t.name==='Schpukus')`,
    'zero rarity excludes Schpukus from natural spawns without an adaptive flag')
  await run('tryMove(1,0)')
  check('!enemies.length && spawnRolls===0', 'daytime never rolls for a spawn')
  run('turnCount=worldCycleStartTurn+NIGHT_TURN; spawnValue=0.15; testCrate()')
  await run('tryMove(1,0)')
  check('!enemies.length && spawnRolls===1 && thiefRolls===0', 'failed spawn checks do not roll for Thief')
  run('spawnValue=0.149; groundItems=[]; testCrate()')
  await run('tryMove(1,0)')
  check(`enemies.length===1 && spawnRolls===2 && enemies[0].name==='Schpukus' &&
    enemies[0].x===101 && enemies[0].level===currentZ && enemies[0].humanoid &&
    thiefRolls===1 && ['coward','thief','invisibility'].every(a=>enemyHasAbility(enemies[0],a)) &&
    groundItems.some(g=>g.kind==='potion')`, 'night spawn preserves crate loot and uses the intended template')
  run(`thiefValue=0.5; tryReleaseCrateSchpukus(107,100)`)
  check(`thiefRolls===2 && enemies[1]?.x===107 && enemies[1].name==='Schpukus' &&
    ['coward','invisibility'].every(a=>enemyHasAbility(enemies[1],a)) && !enemyHasAbility(enemies[1],'thief')`,
    'a roll of exactly 50% spawns a Schpukus without Thief')
  run(`const coward=enemies[0]; turnCount=worldCycleStartTurn+DAY_CYCLE_TURNS
    let fleeRolls=0, fleeValue=0.30
    chance=p=>p===0.30 ? (++fleeRolls, fleeValue<p) : false
    checkCowardDetection(coward,1,3)
    checkCowardDetection(coward,1,3)`)
  check(`presentOnCurrentLevel(coward) && fleeRolls===1 && !enemyIsFleeing(coward)`,
    'dawn leaves the monster active; a failed Coward roll is not retried in range')
  run(`checkCowardDetection(coward,4,3)
    fleeValue=0.299
    checkCowardDetection(coward,1,3)
    map[100][102]='dwarvendoorlocked'`)
  check(`fleeRolls===2 && coward.hp===coward.maxHp && enemyIsFleeing(coward)`,
    'a new encounter can trigger Coward at full HP')
  check(`!tryWoundedEnemyFlee(coward) && map[100][102]==='dwarvendoorlocked'`, 'Coward cannot open locked doors')
  run(`map[100][102]='dwarvendoorclosed'
    const nearby=[103,104].map(x=>addEnemy({...ENEMY_TEMPLATE_BY_NAME.Orc,baseName:'Orc',
      x,y:100,level:currentZ,levelKind:'chain',hp:20,maxHp:20,alive:true}))`)
  check(`tryWoundedEnemyFlee(coward) && coward.x===101 && map[100][102]==='dwarvendooropen'`,
    'opening an unlocked door costs one action')
  check(`tryWoundedEnemyFlee(coward) && coward.x===102 && nearby.every(e=>e.alarmed)`,
    'Coward flees through the open door and alarms every nearby monster on the route')
  context.saved = JSON.parse(JSON.stringify(run('buildSaveObject()')))
  run('chance=originalChance; loadGameFromObject(saved,{isReplayInit:true})')
  check(`enemies.some(e=>e.name==='Schpukus' && e.x===102 && e.cowardEncounter==='flee' && enemyHasAbility(e,'thief')) &&
    enemies.some(e=>e.name==='Schpukus' && e.x===107 && !enemyHasAbility(e,'thief'))`,
    'Coward and both Thief outcomes survive a save round trip')
  const sprite = run('RENDER_STYLE.enemies.tiles.Schpukus.image')
  const png = fs.readFileSync(path.join(__dirname, '..', sprite))
  assert.equal(png.readUInt32BE(16), 100)
  assert.equal(png.readUInt32BE(20), 100)
  assert.equal(png[25], 6, 'tile is RGBA')
  assert(fs.existsSync(path.join(__dirname, '..', run(`enemyPortraitPath('Schpukus')`))))
  console.log('PASS Schpukus spawn, art assets, Coward encounters, doors, alarms, and save state')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
