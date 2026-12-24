// Noisy monsters repeatedly alarm nearby creatures through the same hearing
// and pathfinding rules as mining noise. The alarm is tied to the crier, so it
// ends when that creature dies, falls asleep, or loses the player from its aggro.
const Noisy = (() => {
  const DEFAULT_CHANCE = 0.3
  const DEFAULT_RADIUS = 30

  function screamMessage(e) {
    const verb = e.family === 'undead' ? 'wails' : e.humanoid ? 'screams' : 'howls'
    if (enemyIsVisibleOnMainView(e))
      return `The ${e.name} ${verb} loudly. This may alarm other enemies!`
    // An unseen crier must not leak its exact position or identity. Report the
    // compass direction, and name only species already recorded in the Bestiary.
    const direction = TRACK_DIRECTIONS[trackDirection(e.x - player.x, e.y - player.y)] || 'nearby'
    const species = trackSpecies(e)
    const known = (player.killsBySpecies?.[species] || 0) > 0
    return `You hear loud ${known ? species + ' ' : ''}${verb} coming from ${direction}.`
  }

  // Cheap, side-effect-free check used for the ongoing alarm. The actual
  // scream roll is made by enemy AI only after its ordinary concealment check.
  function sourceEngaged(source, ignoreConcealment = false) {
    if (!source || !source.alive || !presentOnCurrentLevel(source) || enemyIsPassive(source) ||
        naturallySleeping(source) || ArtifactProfanum.asleep(source) ||
        enemyInsideSanctuary(source) || playerInsideSanctuary() || playerHiddenFromEnemy(source))
      return false
    const distance = Math.max(Math.abs(source.x - player.x), Math.abs(source.y - player.y))
    if (distance > effectiveAggroRange(source) ||
        !(enemyHasSight(source) || source.aware || source.alarmed)) return false
    // forestHideChance is pure. Only a previously successful hide is treated
    // as active here, so alarm upkeep never consumes an extra concealment roll.
    if (!ignoreConcealment && forestCached(source) && forestHideChance(source, distance) > 0)
      return false
    return true
  }

  // Called by ordinary enemy AI when the monster is actively pursuing the
  // player. Success does not consume the monster's action.
  function tryScream(e, {ignoreConcealment = false} = {}) {
    if (!enemyHasAbility(e, 'noisy') || e.noisyRolledTurn === turnCount) return false
    if (!sourceEngaged(e, ignoreConcealment)) return false
    e.noisyRolledTurn = turnCount
    if (!chance(NOISY_CONFIG.alarmChance ?? DEFAULT_CHANCE)) return false
    e.noisyScreamTurn = turnCount
    log(screamMessage(e), 'bad')
    Mining.emitNoise(e.x, e.y, {
      radius: NOISY_CONFIG.alarmRadius ?? DEFAULT_RADIUS,
      steps: [1, 1],
      persistent: true,
      source: 'noisy',
      sourceEnemyId: e.id,
      excludeEnemyId: e.id,
    })
    return true
  }

  function releaseListener(e) {
    const job = e?.miningInvestigation
    if (!job || job.source !== 'noisy') return false
    e.miningInvestigation = null
    // Only withdraw the alarm that was keeping this listener on the move. An
    // independently aware or otherwise alarmed monster keeps its own pursuit.
    if (!e.aware && e.alarmed) {
      e.alarmed = false
      e.alarmedZ = null
      e.alarmedLevelKind = null
    }
    return true
  }

  function alarmIsActive(job, byId = null) {
    if (!job || job.source !== 'noisy' || job.sourceZ !== currentZ) return false
    const source = byId ? byId.get(job.sourceEnemyId)
      : enemies.find(e => e.id === job.sourceEnemyId)
    return !!source && source.alive && presentOnCurrentLevel(source) && sourceEngaged(source)
  }

  function updateAlarms() {
    const byId = new Map(enemies.filter(e => e.alive && presentOnCurrentLevel(e)).map(e => [e.id, e]))
    for (const listener of enemies) {
      const job = listener.miningInvestigation
      if (job?.source === 'noisy' && !alarmIsActive(job, byId)) releaseListener(listener)
    }
  }

  function onSourceDeath(source) {
    if (!source) return
    for (const listener of enemies) {
      const job = listener.miningInvestigation
      if (job?.source === 'noisy' && job.sourceEnemyId === source.id) releaseListener(listener)
    }
  }

  function isScreaming(e) {
    return !!e && e.alive && e.noisyScreamTurn === turnCount
  }

  return {tryScream, updateAlarms, alarmIsActive, releaseListener, onSourceDeath,
    sourceEngaged, isScreaming, screamMessage}
})()
