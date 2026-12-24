const assert = require('node:assert/strict')
const fixture = require('./saves/Tester_start.json')
const {run, context} = require('./helpers/node-game-runtime.cjs')

async function main() {
  await run('loadContent()')
  context.fixture = fixture
  const timers = new Map()
  let now = 1000
  let nextTimer = 0
  context.performance.now = () => now
  context.setTimeout = (fn, delay) => {
    const id = ++nextTimer
    timers.set(id, {fn, at: now + delay})
    return id
  }
  context.clearTimeout = id => timers.delete(id)
  const finishExchange = async () => {
    for (let i = 0; i < 20 && run('autoFightExchangePending'); i++) await Promise.resolve()
    assert.equal(run('autoFightExchangePending'), false, 'the exchange settles without waiting for the enemy animation')
  }
  const nextSwing = async () => {
    const id = run('autoFight.timer')
    const timer = timers.get(id)
    assert.ok(timer, 'next attack is scheduled')
    assert.ok(timer.at >= run('enemyAttackVisualEnd + AUTO_FIGHT_NEXT_SWING_MS'))
    now = timer.at
    timers.delete(id)
    timer.fn()
    await finishExchange()
  }

  run(`
    loadGameFromObject(fixture, {isReplayInit: true})
    log = () => {}
    animateAttackLunge = async () => {}
    currentZ = 0; currentCave = -1; map = surfaceMap
    enemies = []; npcs = []; groundItems = []; occupied = new Set()
    player.x = 50; player.y = 50
    player.hp = player.maxHp = 100
    player.baseDef = 50
    player.equip = {weapon:null, armor:null, shield:null}
    player.rootTurns = player.confusionTurns = player.berserkTurns = player.poisonTurns = 0
    turnCount = worldCycleStartTurn + 50
    for (let y = 44; y <= 56; y++) for (let x = 44; x <= 56; x++) {
      map[y][x] = 'grass'
      grasslandTrees.delete(keyXY(x, y))
    }
    snapCameraToPlayer()
    const makeAutoFightEnemy = (x, y) => addEnemy({
      ...ENEMY_TEMPLATE_BY_NAME.Goblin, name:'Goblin', baseName:'Goblin',
      x, y, level:0, homeX:x, homeY:y, homeTileType:'grass',
      hp:300, maxHp:300, alive:true, aggro:3, atk:1, def:0, abilities:[], equipment:null, shooterAbility:null
    })
    let foe = makeAutoFightEnemy(51, 50)
    rebuildActiveLevelOccupancy()
    startReplayRecording()
  `)
  const start = run('turnCount')
  assert.equal(run('startAutoFight(foe)'), true)
  await finishExchange()
  assert.equal(run('turnCount'), start + 1)
  assert.ok(run('enemyAttackVisualEnd >= performance.now() + AUTO_FIGHT_REPLY_GAP_MS'))
  assert.ok(run('autoFight.target === foe'))
  await nextSwing()
  await nextSwing()
  assert.equal(run('turnCount'), start + 3)
  assert.equal(run("replayData.actions.every(a => a.type === 'move' && a.dx === 1 && a.dy === 0)"), true)
  const canceledTimer = run('autoFight.timer')
  now = run('enemyAttackVisualEnd') + 1
  await run('tryMove(1, 0)')
  assert.equal(run('turnCount'), start + 4, 'bump attacks once and cancels repeating')
  assert.equal(run('autoFight'), null)
  assert.equal(timers.has(canceledTimer), false)

  await run(`(async () => {
    const snapshot = () => [player.x, player.y, player.hp, turnCount, enemies.find(e => e.id === foe.id)?.hp]
    const expected = JSON.stringify(snapshot())
    const tape = structuredClone(replayData)
    if (JSON.stringify(buildSaveObject()).includes('autoFight')) throw Error('automation leaked into save')
    loadGameFromObject(tape.initialState, {isReplayInit:true})
    replayPlaying = replaySimulationMode = replayAnimationsDisabled = true
    activeReplay = tape; replayRngIndex = 0
    for (const action of tape.actions) {
      await runReplayAction(action)
      if (action._rngEnd !== replayRngIndex) throw Error('replay RNG differs')
    }
    if (JSON.stringify(snapshot()) !== expected) throw Error('replay outcome differs')
    replayPlaying = replaySimulationMode = replayAnimationsDisabled = false
    activeReplay = null
    foe = enemies.find(e => e.id === foe.id)
  })()`)

  const beforeLowHp = run('turnCount')
  run('player.hp = playerMaxHp() * 0.20 - 1')
  assert.equal(run('startAutoFight(foe)'), false)
  assert.equal(run('turnCount'), beforeLowHp)

  run(`
    player.hp = playerMaxHp() * 0.20
    const ordinaryEnemyTurn = enemyTurn
    enemyTurn = () => {
      turnCount++
      const hp = player.hp
      const max = playerMaxHp()
      const response = queueEnemyAttackPresentation(ENEMY_MELEE_ANIM_MS)
      const lost = artifactLosePlayerHp(1, {directHit:true})
      recordAutoFightHealthImpact(hp, max, lost, response.start + 100)
    }
  `)
  assert.equal(run('startAutoFight(foe)'), true)
  await finishExchange()
  assert.equal(run('autoFight'), null, 'the committed response crosses the threshold and ends the sequence')
  assert.equal(run('autoFight'), null)
  assert.ok(run('playerHpIsLow(player.hp, playerMaxHp())'))
  assert.ok(run('autoFightHealthImpacts[0].impactAt > performance.now()'))
  run('updateHealthHud()')
  assert.equal(run("document.getElementById('hptext').textContent.split(' / ')[0]"), String(run('player.hp + 1')))
  now = run('autoFightHealthImpacts[0].impactAt')
  run('updateHealthHud()')
  assert.equal(run("document.getElementById('hptext').textContent.split(' / ')[0]"), String(run('player.hp')))

  now = run('enemyAttackVisualEnd') + 1
  run(`
    player.hp = playerMaxHp()
    let newcomer
    enemyTurn = () => {
      turnCount++
      newcomer = makeAutoFightEnemy(52, 50)
      newcomer.aware = false
      alarmEnemy(newcomer)
      artifactLosePlayerHp(21)
    }
  `)
  assert.equal(run('startAutoFight(foe)'), true)
  await finishExchange()
  assert.equal(run('autoFight.target === foe'), true, 'a visible, Alarmed bystander and heavy damage do not stop the sequence')
  run('enemyTurn = () => { turnCount++; newcomer.aware = true }')
  await nextSwing()
  assert.equal(run('autoFight'), null)

  // A newly aware enemy beyond the player's FOV must not reveal itself by
  // cancelling auto-fight. Once it enters the FOV it interrupts normally.
  now = run('enemyAttackVisualEnd') + 1
  run(`
    newcomer.x = 56; newcomer.y = 50; newcomer.aware = false
    occupied.delete(keyXY(52,50)); occupied.add(keyXY(56,50))
    globalThis.realTileVisible = undergroundTileVisible
    undergroundTileVisible = (x,y) => Math.max(Math.abs(x-50),Math.abs(y-50)) <= 3
    enemyTurn = () => { turnCount++; newcomer.aware = true }
  `)
  assert.equal(run('startAutoFight(foe)'), true)
  await finishExchange()
  assert.equal(run('autoFight?.target === foe'), true, 'off-FOV aggro does not interrupt auto-fight')
  await nextSwing()
  assert.equal(run('autoFight?.target === foe'), true, 'auto-fight continues while the newcomer stays beyond FOV')
  run(`enemyTurn = () => {
    turnCount++
    occupied.delete(keyXY(newcomer.x,newcomer.y))
    newcomer.x = 53; newcomer.y = 50
    occupied.add(keyXY(newcomer.x,newcomer.y))
    newcomer.aware = true
  }`)
  await nextSwing()
  assert.equal(run('autoFight'), null, 'a new attacker interrupts once it is actually inside the FOV')
  run('undergroundTileVisible = realTileVisible; delete globalThis.realTileVisible')

  now = run('enemyAttackVisualEnd') + 1
  run('enemyTurn = () => { turnCount++; enemyAttackPlayer(newcomer) }')
  run('newcomer.aware = false; newcomer.x = 50; newcomer.y = 51')
  assert.equal(run('startAutoFight(foe)'), true)
  await finishExchange()
  assert.equal(run('autoFight'), null,
    'a new attacker counts even if it attacks before its awareness flag is updated')
  run('newcomer.aware = true')

  now = run('enemyAttackVisualEnd') + 1
  run('enemyTurn = () => { turnCount++; foe.x += 2 }')
  assert.equal(run('startAutoFight(foe)'), true)
  await finishExchange()
  assert.equal(run('autoFight'), null)
  assert.equal(run('player.x'), 50)

  now = run('enemyAttackVisualEnd') + 1
  run('foe.x = 51; enemyTurn = ordinaryEnemyTurn')
  assert.equal(run('startAutoFight(foe)'), true)
  await finishExchange()
  assert.equal(run('autoFight.target === foe'), true)
  const loadTimer = run('autoFight.timer')
  run('loadGameFromObject(structuredClone(buildSaveObject()), {isReplayInit:true})')
  assert.equal(run('autoFight'), null)
  assert.equal(timers.has(loadTimer), false)

  run(`
    enemies = []; occupied = new Set()
    foe = makeAutoFightEnemy(51, 50)
    rebuildActiveLevelOccupancy()
    enemyTurn = () => { turnCount++; foe.hp = foe.maxHp }
  `)
  const beforeStall = run('turnCount')
  assert.equal(run('startAutoFight(foe)'), true)
  await finishExchange()
  for (let swing = 0; swing < 8; swing++) await nextSwing()
  assert.equal(run('turnCount'), beforeStall + 9)
  assert.equal(run('autoFight.target === foe'), true, 'no arbitrary turn cap')
  run('stopAutoFight()')

  now = run('enemyAttackVisualEnd') + 1
  run('foe.hp = 1; chance = () => false; damageRoll = () => 10; enemyTurn = () => { turnCount++ }')
  assert.equal(run('startAutoFight(foe)'), true)
  await finishExchange()
  assert.equal(run('autoFight'), null)
  assert.equal(run('foe.alive'), false)
  assert.equal(run('autoFight'), null)

  run(`
    clearEnemyAnims(); stopCameraAnimation()
    player.hp = playerMaxHp()
    player.equip.weapon = makeShortBowItem()
    foe = makeAutoFightEnemy(51, 50)
  `)
  assert.equal(run('startAutoFight(foe)'), false, 'a bow never starts auto-fight')
  run(`
    player.equip.weapon = null
    foe.x = 53; foe.y = 51
    const chaseArcher = addEnemy({...ENEMY_TEMPLATE_BY_NAME.Kobold,
      name:'Kobold', baseName:'Kobold', x:54, y:50, level:0,
      alive:true, hp:50, maxHp:50, aggro:6, shooterAbility:'shooterArrows', shotsRemaining:5})
    rebuildActiveLevelOccupancy()
    let arrowsBefore = chaseArcher.shotsRemaining
    enemyTurn = () => { turnCount++; enemyRangedAttackPlayer(chaseArcher) }
  `)
  assert.equal(run('startAutoPath(chaseArcher.x, chaseArcher.y, chaseArcher)'), true)
  assert.ok(run('chaseArcher.shotsRemaining < arrowsBefore'), 'the selected shooter fired during the first route step')
  assert.equal(run('autoPathTargetEnemy === chaseArcher'), true)
  now = run('enemyAttackVisualEnd') + 1
  run('stopCameraAnimation(); flushPendingMove()')
  assert.equal(run('player.x'), 52, 'the chase continues after the projectile')
  run('enemyAttackPlayer(foe)')
  assert.equal(run('autoPath'), null, 'an unrelated attack interrupts the chase')

  run(`
    clearEnemyAnims(); stopCameraAnimation()
    enemies = []; occupied = new Set()
    player.hp = playerMaxHp()
    player.x = 50; player.y = 50
    const movingQuarry = addEnemy({...ENEMY_TEMPLATE_BY_NAME.Fungus,
      name:'Fungus', baseName:'Fungus', x:54, y:50, level:0,
      alive:true, hp:50, maxHp:50})
    rebuildActiveLevelOccupancy()
    let pathTurns = 0
    enemyTurn = () => {
      turnCount++
      if (++pathTurns !== 1) return
      occupied.delete(keyXY(movingQuarry.x, movingQuarry.y))
      movingQuarry.x = player.x
      movingQuarry.y = player.y + 1
      occupied.add(keyXY(movingQuarry.x, movingQuarry.y))
    }
    startReplayRecording()
  `)
  run('mobileInfoPanel._inspectedEnemy = movingQuarry; updateMobileAutoFightButton()')
  assert.equal(run('mobileAutoFightButton.disabled'), false, 'the icon is enabled when the target is distant')
  run('handleMobileAutoFight()')
  assert.equal(run('autoPathTargetEnemy === movingQuarry'), true)
  assert.equal(run('autoFight'), null, 'the first input is one travel step')
  assert.equal(run('pathTurns'), 1)
  run('stopCameraAnimation(); flushPendingMove()')
  await finishExchange()
  assert.equal(run('autoFight'), null, 'approaching a target stops without initiating combat')
  assert.equal(run('autoPath'), null)
  assert.equal(run('pathTurns'), 1)
  assert.equal(run('movingQuarry.hp'), 50)
  assert.equal(run('replayData.actions.length'), 1, 'only the walking step is recorded')
  run('stopAutoFight()')

  now = run('enemyAttackVisualEnd') + 1
  run(`
    clearEnemyAnims(); stopCameraAnimation()
    enemies = []; occupied = new Set()
    player.x = 50; player.y = 50
    player.hp = playerMaxHp() * 0.20
    const lowHealthQuarry = makeAutoFightEnemy(52, 50)
    rebuildActiveLevelOccupancy()
    enemyTurn = () => { turnCount++; player.hp-- }
  `)
  const beforeApproach = run('turnCount')
  assert.equal(run('startAutoPath(lowHealthQuarry.x, lowHealthQuarry.y, lowHealthQuarry)'), true)
  run('stopCameraAnimation(); flushPendingMove()')
  assert.equal(run('autoFight'), null)
  assert.equal(run('autoPath'), null)
  assert.equal(run('turnCount'), beforeApproach + 1, 'falling below 20% during approach prevents the first attack')
  assert.equal(run('autoFight'), null)

  run(`
    clearEnemyAnims(); stopCameraAnimation(); clearAutoPath()
    player.hp=playerMaxHp(); player.x=50; player.y=50
    enemies=[]; npcs=[]; occupied=new Set();
    for(let y=48;y<=52;y++)for(let x=49;x<=57;x++) {
      map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))
    }
    const obstruction=makeAutoFightEnemy(53,50)
    npcs=[{name:'Bystander',x:54,y:50}]
    map[50][52]='dwarvendoorclosed';rebuildActiveLevelOccupancy()
  `)
  assert.equal(run(`findPlayerPath(56,50).every(p=>p.y!==50||p.x<52||p.x>54)`),true)
  assert.equal(run(`[52,53,54].every(x=>findPlayerPath(x,50)===null)`),true)
  const obstructionTurn=run('turnCount')
  run("map[50][51]='dwarvendoorclosed'")
  await run('tryMove(1,0,true)')
  run("map[50][51]='grass'")
  assert.equal(run('turnCount'),obstructionTurn,'automatic movement cannot interact with a door')
  run(`autoPath=findPlayerPath(56,50);const nextPathStep=autoPath[0];
    npcs.push({name:'Moving bystander',x:nextPathStep.x,y:nextPathStep.y});
    enemyTurn=()=>{turnCount++}; flushPendingMove()`)
  assert.equal(run('player.x===nextPathStep.x&&player.y===nextPathStep.y'),false)
  assert.equal(run('npcMenuOpen'),false)
  assert.equal(run('turnCount'),obstructionTurn+1,'an occupied next step reroutes instead of opening dialogue')
  run('clearAutoPath()')

  run(`
    clearEnemyAnims(); stopCameraAnimation(); stopAttackAnimation()
    enemies=[]; npcs=[]; occupied=new Set(); player.x=50; player.y=50
    const crab=makeAutoFightEnemy(51,49)
    crab.name=crab.baseName='Giant Crab'
    rebuildActiveLevelOccupancy()
    player.hp=playerMaxHp(); player.berserkTurns=2
    const beforeFrenzyChance = chance
    let forceFrenzy = false
    chance = odds => odds === 0.25 ? forceFrenzy : beforeFrenzyChance(odds)
  `)
  const beforeBerserk = run('turnCount')
  assert.equal(run('startAutoFight(crab)'),true,'Berserk allows auto-fight against an adjacent crab')
  await finishExchange()
  assert.equal(run('turnCount'),beforeBerserk+1)
  assert.equal(run('autoFight?.target===crab'),true,'ordinary Berserk attack keeps fighting')
  run('forceFrenzy=true')
  await nextSwing()
  assert.equal(run('turnCount'),beforeBerserk+2,'Frenzy spends one ordinary turn')
  assert.equal(run('autoFight'),null,'Frenzy stops further automatic swings')
  run(`
    clearEnemyAnims(); stopCameraAnimation(); stopAttackAnimation()
    forceFrenzy=false
    autoPath=[{x:50,y:49},{x:49,y:49}]
  `)
  await run('tryMove(0,-1,true)')
  assert.equal(run('player.y'),49,'auto-path may move past an adjacent enemy during Berserk')
  assert.ok(run('autoPath'),'an ordinary step retains the route')
  run('stopCameraAnimation(); clearEnemyAnims(); forceFrenzy=true')
  await run('tryMove(-1,0,true)')
  assert.equal(run('player.x'),50,'Frenzy attacks instead of stepping')
  assert.equal(run('autoPath'),null,'Frenzy clears the planned route')
  run('chance=beforeFrenzyChance')

  console.log('PASS auto-fight pacing, replay, low HP, aggro, Berserk and Frenzy, pursuit and safe chase completion')
}

main().catch(error => { console.error(error.stack); process.exitCode = 1 })
