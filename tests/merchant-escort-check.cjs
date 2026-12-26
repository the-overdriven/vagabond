const fs = require('node:fs')
const path = require('node:path')
const {run, context} = require('./helpers/node-game-runtime.cjs')

;(async () => {
  await run('loadContent()')
  context.escortFixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'saves/Tester_start.json')))
  run(`
    const escortLogs = []
    const checkEscort = (condition, message) => { if (!condition) throw Error(message) }
    log = message => escortLogs.push(message)
    WanderingTravellers.portrait = () => ''

    function prepareEscort({wealth = 'rich', traits = [], seed = 42, goal = 130, killed = 6} = {}) {
      loadGameFromObject(structuredClone(escortFixture), {isReplayInit: true})
      replayPlaying = replayRecording = replaySimulationMode = false
      replayAnimationsDisabled = true
      raceOpen = false
      consecutiveWaitTurns = 0
      turnCount = 100
      rngState = 1
      currentZ = 0
      currentCave = -1
      map = surfaceMap = Array.from({length: MAP_H}, () => Array(MAP_W).fill('mountain'))
      for (let x = 26; x <= 136; x++) map[40][x] = 'grass'
      grasslandTrees = new Set()
      tower = null
      enemies = []
      groundItems = []
      caveDecorations = []
      player.x = 29
      player.y = 40
      player.hp = 50
      player.gold = 0
      player.godMode = false
      player.permadeath = false
      player.deathShieldReady = false
      const merchant = {traveller: true, name: 'Escort Merchant', x: 30, y: 40, homeX: 30, homeY: 40,
        portraitSeed: seed, homelandId: 'vagabond', wealth, traits, stockBudget: 500,
        stock: [{kind: 'homecomingscroll', count: 1}], travelTarget: {x: goal, y: 40},
        travelArrived: false, travelPath: [], talkFreezeTurns: 0}
      npcs = [merchant]
      const region = Math.floor(40 * 3 / MAP_H) * 3 + Math.floor(30 * 3 / MAP_W)
      const regions = Array.from({length: 9}, () => ({total: 0, killed: 0, unlocked: false}))
      regions[region] = {total: 10, killed, unlocked: false}
      WanderingTravellers.restoreRegions({regions, population: []})
      rebuildActiveLevelOccupancy()
      escortLogs.length = 0
      return merchant
    }

    function nearEscortGoal(merchant) {
      merchant.x = merchant.travelTarget.x - 1
      merchant.y = merchant.travelTarget.y
      merchant.travelPath = [{...merchant.travelTarget}]
      player.x = merchant.x - 1
      player.y = merchant.y
      rebuildActiveLevelOccupancy()
    }

    function escortTick() {
      turnCount++
      WanderingTravellers.advanceEscort()
      npcTurn()
    }

    function reputationStat() {
      const grid = document.getElementById('statGrid')
      const createElement = document.createElement, appendRow = grid.appendChild
      let value
      try {
        document.createElement = tag => {
          const element = createElement(tag)
          element.children = []
          element.appendChild = child => { element.children.push(child); return child }
          return element
        }
        grid.appendChild = row => {
          const [label, stat] = row.children
          if (label.textContent === '🤝 Reputation') value = String(stat.textContent)
        }
        renderInventory()
        return value
      } finally {
        document.createElement = createElement
        grid.appendChild = appendRow
      }
    }
  `)

  run(`(() => {
    let merchant = prepareEscort({goal: 99})
    checkEscort(!WanderingTravellers.escortOffer(merchant), '69 steps is too short')
    merchant = prepareEscort({killed: 7})
    checkEscort(!WanderingTravellers.escortOffer(merchant), 'cleared region cannot offer escort')
    merchant = prepareEscort({goal: 100})
    const initialRng = rngState
    checkEscort(openNpcMenu(merchant), 'open existing traveller menu')
    const speech = document.getElementById('npcSpeech').textContent
    checkEscort(speech.includes('east') && !/gold|reputation|rich/i.test(speech), 'offer tells direction and keeps reward secret')
    checkEscort(npcMenuOptions(merchant).some(option => option.id === 'acceptEscort'), '70 steps and 60 percent qualifies')
    selectNpcMenuOption('acceptEscort')
    checkEscort(!npcMenuOpen && WanderingTravellers.escorted(merchant), 'accept from the NPC menu')
    checkEscort(turnCount === 100 && rngState === initialRng, 'acceptance uses neither turns nor RNG')

    const realRng = rng
    try {
      rng = () => .8
      escortTick()
      checkEscort(merchant.x === 30, 'roll .8 waits')
      rng = () => .799
      escortTick()
      checkEscort(merchant.x === 31, 'roll below .8 advances exactly once')
      WanderingTravellers.advanceEscort()
      checkEscort(merchant.x === 31, 'another update in the same world turn cannot move the merchant')
      player.x = 28
      escortTick()
      checkEscort(merchant.x === 32, 'step can reach four tiles')
      escortTick()
      checkEscort(merchant.x === 32 && WanderingTravellers.escortHud().includes('Waiting for you nearby'),
        'merchant waits before stepping out of range')

      player.x = 31
      map[40][33] = 'mountain'
      escortTick()
      checkEscort(merchant.travelTarget.x === 100 && !merchant.travelArrived, 'blocked route does not change the destination')
      const logs = escortLogs.length
      escortTick()
      checkEscort(escortLogs.length === logs, 'continued route blockage logs once')
    } finally { rng = realRng }
  })()`)
  console.log('PASS offer thresholds, secret reward, menu entry, movement cadence, range and blockage')

  run(`(() => {
    const merchant = prepareEscort()
    WanderingTravellers.restoreEscort({reputation: 3})
    checkEscort(WanderingTravellers.acceptEscort(merchant, false), 'accept combat fixture')
    const wolf = {name: 'Wolf', baseName: 'Wolf', hp: 20, maxHp: 20, x: 28, y: 40, level: 0,
      alive: true, abilities: [], atk: 4, def: 1, spd: 4, tier: 1, aggro: 1}
    const oldDefense = ArtifactOmens.defenseRoll
    const realRng = rng
    try {
      ArtifactOmens.defenseRoll = () => true
      enemyAttackPlayer(wolf)
      checkEscort(escortLogs.some(line => line.includes('misses you')), 'real melee miss')
      rng = () => 0
      escortTick()
      checkEscort(merchant.x === 30 && WanderingTravellers.escortHud().includes('combat'), 'miss stops merchant')
      escortTick()
      checkEscort(merchant.x === 31, 'a completed calm turn permits movement')

      const spell = {projectile: 'arrow', animationMs: 0, atk: 3, range: 6}
      enemyRangedAttackPlayer(wolf, null, spell)
      checkEscort(escortLogs.some(line => line.includes('You dodge')), 'real ranged dodge')
      escortTick()
      checkEscort(merchant.x === 31, 'dodge also stops merchant')
      escortTick()
      checkEscort(merchant.x === 32, 'second calm turn permits movement')

      wolf.abilities = ['wail']
      wolf.wailReadyTurn = 0
      checkEscort(tryEnemyGazeOrWail(wolf), 'hostile status spell was cast')
      escortTick()
      checkEscort(merchant.x === 32, 'hostile spell also stops merchant')

      nearEscortGoal(merchant)
      player.hp = 1
      player.poisonTurns = 2
      enemyTurn()
      npcTurn()
      checkEscort(!WanderingTravellers.escortSeed() && player.gold === 0 && !WanderingTravellers.hasEscortThanks(),
        'death before final step ends escort without payment')
      checkEscort(WanderingTravellers.reputationDiscount() === .06, 'reputation survives resurrection')
      checkEscort(escortLogs.some(line => line.includes('death ends the escort')), 'death is logged')
    } finally {
      rng = realRng
      ArtifactOmens.defenseRoll = oldDefense
    }
  })()`)
  console.log('PASS melee miss, ranged dodge, hostile spell, calm turns and fatal last turn')

  run(`(() => {
    let merchant = prepareEscort()
    checkEscort(WanderingTravellers.acceptEscort(merchant, false), 'accept deadline fixture')
    player.x = 25
    WanderingTravellers.updateEscortProximity()
    for (let i = 0; i < 29; i++) escortTick()
    checkEscort(WanderingTravellers.escortHud().endsWith('Return within 1 turn'), 'one turn remains')
    player.x = 26
    WanderingTravellers.updateEscortProximity()
    escortTick()
    checkEscort(WanderingTravellers.escorted(merchant), 'reuniting on the last turn preserves escort')

    merchant = prepareEscort()
    checkEscort(WanderingTravellers.acceptEscort(merchant, false), 'accept absence fixture')
    // Keep an ordinary route after expiry so the number of catch-up steps is observable.
    merchant.travelPath = Array.from({length: 100}, (_, i) => ({x: 31 + i, y: 40}))
    const entrance = {x: player.x, y: player.y}
    caves.find(c => !c.crypt).entrances.push(entrance)
    surfaceMap[entrance.y][entrance.x] = 'caveentrance'
    undergroundMap[entrance.y][entrance.x] = 'caveentrance'
    checkEscort(enterCave() && currentZ === -1, 'real cave departure')
    for (let i = 0; i < 29; i++) escortTick()
    const saved = structuredClone(buildSaveObject())
    loadGameFromObject(saved, {isReplayInit: true})
    merchant = npcs[0]
    checkEscort(merchant.x === 30 && WanderingTravellers.escorted(merchant) &&
      WanderingTravellers.escortHud().endsWith('Return within 1 turn'), 'saved separation resumes with the same deadline')
    for (let i = 0; i < 4; i++) escortTick()
    const oldFarAction = enemyFarWanderAction
    try {
      enemyFarWanderAction = () => 'advance'
      checkEscort(enterCave() && currentZ === 0, 'real cave return')
      checkEscort(!WanderingTravellers.escortSeed() && merchant.x === 33,
        'merchant catches up only the three ordinary turns after expiry')
      checkEscort(player.x === entrance.x && player.y === entrance.y, 'cave return preserves shared coordinates')
    } finally { enemyFarWanderAction = oldFarAction }
  })()`)
  console.log('PASS last-turn return, saved separation, timeout and ordinary catch-up after expiry')

  await run(`(async () => {
    const merchant = prepareEscort({wealth: 'poor'})
    startReplayRecording()
    checkEscort(WanderingTravellers.acceptEscort(merchant), 'record acceptance')
    checkEscort(WanderingTravellers.abandonEscort(), 'record abandonment')
    const decisions = structuredClone(replayData)
    loadGameFromObject(decisions.initialState, {isReplayInit: true})
    activeReplay = decisions
    replayPlaying = replaySimulationMode = true
    replayRngIndex = 0
    replayRecording = false
    try {
      await runReplayAction(decisions.actions[0])
      checkEscort(WanderingTravellers.escorted(npcs[0]), 'replay accepts the same merchant')
      await runReplayAction(decisions.actions[1])
      checkEscort(!WanderingTravellers.escortSeed() && replayRngIndex === 0, 'replay abandons without RNG')
    } finally { replayPlaying = replaySimulationMode = false }

    const lastMerchant = prepareEscort({wealth: 'modest'})
    checkEscort(reputationStat() === '0', 'character stats show zero reputation before the first reward')
    WanderingTravellers.acceptEscort(lastMerchant, false)
    nearEscortGoal(lastMerchant)
    startReplayRecording()
    for (let i = 0; i < 5 && WanderingTravellers.escorted(lastMerchant); i++) await skipTurn()
    checkEscort(player.gold === 0 && WanderingTravellers.reputationDiscount() === .02, 'one reputation reward')
    checkEscort(npcs.includes(lastMerchant) && occupied.has(keyXY(lastMerchant.x, lastMerchant.y)),
      'completed escort keeps the merchant until Goodbye')
    checkEscort(!WanderingTravellers.serializeRegions().pendingEscortReplacements,
      'replacement waits for Goodbye')
    const recording = structuredClone(replayData)
    const completed = structuredClone(buildSaveObject())
    checkEscort(WanderingTravellers.hasEscortThanks(), 'completion queues automatic thanks')
    loadGameFromObject(completed)
    checkEscort(reputationStat() === '1', 'character stats show the earned reputation after load')
    checkEscort(WanderingTravellers.hasEscortThanks(), 'a saved pending dialogue is restored')
    flushPendingMove()
    const speech = document.getElementById('npcSpeech').textContent
    checkEscort(npcMenuOpen && speech.includes('Thank you for seeing me safely through') && !speech.includes('reputation'),
      'queued dialogue opens automatically with the merchant’s thanks')
    checkEscort(speech.includes('I will tell the others what you did for me.') && !speech.includes('other travellers'),
      'the reputation thanks refers to the others, not the other travellers')
    checkEscort(escortLogs.filter(line => line === 'You received 1 reputation.').length === 1,
      'reputation appears once in its own system message')
    checkEscort(WanderingTravellers.hasEscortThanks(), 'thanks remains pending until Goodbye')
    document.getElementById('btnNpcGoodbye').click()
    await skipTurn()
    checkEscort(WanderingTravellers.reputationDiscount() === .02, 'completed escort cannot pay a second time')

    loadGameFromObject(recording.initialState, {isReplayInit: true})
    activeReplay = recording
    replayPlaying = replaySimulationMode = true
    replayRecording = false
    replayRngIndex = 0
    try {
      for (const action of recording.actions) await runReplayAction(action)
      checkEscort(replayPlaying && replayRngIndex === recording.rng.length && npcs.length === 1 &&
        WanderingTravellers.reputationDiscount() === .02 && WanderingTravellers.hasEscortThanks(),
        'automatic reward is deterministic without replay dialogue')
    } finally { replayPlaying = replaySimulationMode = false }
  })()`)
  console.log('PASS replay acceptance, cancellation and arrival, one payment and automatic thanks after load')

  await run(`(async () => {
    const immediate = prepareEscort()
    checkEscort(WanderingTravellers.acceptEscort(immediate, false), 'accept immediate replacement fixture')
    nearEscortGoal(immediate)
    map = surfaceMap = Array.from({length: MAP_H}, () => Array(MAP_W).fill('grass'))
    const originalRng = rng
    try { rng = () => 0; escortTick(); WanderingTravellers.finishEscortGoodbye(false) } finally { rng = originalRng }
    checkEscort(npcs.length === 1 && npcs[0] !== immediate && !WanderingTravellers.serializeRegions().pendingEscortReplacements,
      'available successor spawns on the same turn')

    const retired = prepareEscort()
    checkEscort(WanderingTravellers.acceptEscort(retired, false), 'accept replacement fixture')
    nearEscortGoal(retired)
    const oldRng = rng
    try { rng = () => 0; escortTick(); WanderingTravellers.finishEscortGoodbye(false) } finally { rng = oldRng }
    const departed = WanderingTravellers.serializeRegions().pendingEscortReplacements[0]
    checkEscort(npcs.length === 0 && departed.nextAttempt === turnCount + 8, 'failed spawn schedules a retry')

    map = surfaceMap = Array.from({length: MAP_H}, () => Array(MAP_W).fill('grass'))
    spawnPoint = {x: Math.floor(MAP_W / 2), y: Math.floor(MAP_H / 2)}
    turnCount = departed.nextAttempt - 2
    const saved = structuredClone(buildSaveObject())
    loadGameFromObject(saved, {isReplayInit: true})
    checkEscort(WanderingTravellers.serializeRegions().pendingEscortReplacements[0].nextAttempt === departed.nextAttempt,
      'pending replacement deadline survives saving')
    startReplayRecording()
    await skipTurn()
    checkEscort(npcs.length === 0, 'replacement respects the retry cadence')
    await skipTurn()
    const successor = npcs[0]
    const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
    checkEscort(npcs.length === 1 && successor.name !== retired.name && successor.portraitSeed !== retired.portraitSeed &&
      distance(successor, player) > 50 && distance(successor, departed) > 50 &&
      occupied.has(keyXY(successor.x, successor.y)) && successor.travelPath.length > 0,
      'successor has a new identity and a safe distant start with a route')
    checkEscort(!WanderingTravellers.serializeRegions().pendingEscortReplacements, 'successful replacement frees the pending slot')
    const expected = JSON.stringify(buildSaveObject().npcs)
    const recording = structuredClone(replayData)
    loadGameFromObject(recording.initialState, {isReplayInit: true})
    activeReplay = recording
    replayPlaying = replaySimulationMode = true
    replayRecording = false
    replayRngIndex = 0
    try {
      for (const action of recording.actions) await runReplayAction(action)
      checkEscort(replayPlaying && replayRngIndex === recording.rng.length &&
        JSON.stringify(buildSaveObject().npcs) === expected && !WanderingTravellers.serializeRegions().pendingEscortReplacements,
        'same successor and stock appear at the same replay turn')
    } finally { replayPlaying = replaySimulationMode = false }
  })()`)
  console.log('PASS immediate and delayed replacement, saved deadline, safe spawn and deterministic successor')

  run(`(() => {
    const cases = [
      {wealth: 'poor', seed: 0, gold: 0, rep: 1},
      {wealth: 'average', seed: 1, gold: 100, rep: 0},
      {wealth: 'average', seed: 0, gold: 0, rep: 1},
      {wealth: 'wealthy', traits: ['generous', 'honest'], gold: 173, rep: 0},
      {wealth: 'rich', traits: ['greedy'], gold: 160, rep: 0},
      {wealth: 'rich', gold: 200, rep: 0}
    ]
    for (const {gold, rep, ...fixture} of cases) {
      const merchant = prepareEscort(fixture)
      checkEscort(WanderingTravellers.acceptEscort(merchant, false), 'accept reward fixture')
      nearEscortGoal(merchant)
      const oldRng = rng
      try { rng = () => 0; escortTick() } finally { rng = oldRng }
      checkEscort(player.gold === gold && (WanderingTravellers.serializeEscort()?.reputation || 0) === rep,
        'correct exclusive reward for ' + JSON.stringify(fixture))
      const received = gold ? gold + ' gold' : '1 reputation'
      checkEscort(escortLogs.filter(line => line === 'You received ' + received + '.').length === 1,
        'reward appears once as a separate log entry')
      checkEscort(!WanderingTravellers.takeEscortThanks().speech.includes(received),
        'reward amount stays out of the merchant’s speech')
    }
    const merchant = prepareEscort({traits: ['honest', 'generous']})
    spawnPoint = {x: merchant.x, y: merchant.y}
    serviceNpc = merchant
    const scroll = merchant.stock[0]
    const potion = createItem('potion')
    checkEscort(tradeBuyValue(scroll) === 50 && tradeBuyValue(potion) === 72, 'ordinary reputation-free prices')
    WanderingTravellers.restoreEscort({reputation: 14})
    checkEscort(WanderingTravellers.reputationDiscount() === .2 && tradeBuyValue(potion) === 58, 'discount caps at twenty percent')
    checkEscort(tradeBuyValue(scroll) === 50, 'discount cannot make village resale profitable')
    checkEscort(tradeSellValue(scroll) <= Math.round(70 * .72 * .8), 'wandering resale ceiling includes reputation')
    serviceNpc = null
    checkEscort(tradeBuyValue(scroll) === 70 && tradeSellValue(scroll) === 50, 'ordinary village prices')
    resetForNewCharacter()
    checkEscort(WanderingTravellers.reputationDiscount() === 0, 'a new character starts without reputation')
  })()`)
  console.log('PASS all reward tiers, personality, twenty percent cap and resale guards')
})().catch(error => { console.error(error); process.exitCode = 1 })
