// Presentation only: no game RNG, turn processing, save fields or replay actions.
const LootAudio = (() => {
  const files = new Map([
    [1, ['gear-drop.wav']],
    ['gearPickup', ['872675_19311584-lq.mp3']],
    [2, ['rare-drop.wav']],
    [3, ['exceptional-prefix-drop.wav']],
    [4, ['artifact-drop.wav']],
    ['gold', [
      'alexzavesa-clinking-coins-1-468432.mp3',
      'alexzavesa-clinking-coins-5-468425.mp3',
      'alexzavesa-clinking-coins-8-468434.mp3',
      'freesound_gamestudio-drop-coin-384921.mp3',
      'yodguard-coin-collect-3-540190.mp3'
    ]],
    ['paper', [
      'freesound_community-paper-98966.mp3',
      'makigai_maimai-paper-245786.mp3'
    ]],
    ['fallback', [
      'floraphonic-slime-splatter-3-220268.mp3',
      'floraphonic-slime-splatter-8-220266.mp3'
    ]],
    ['arrows', ['arrow-pickup.wav']],
    ['bow', ['bow-pickup.wav']],
    ['potion', ['freesound_community-085594_potion-35983.mp3']],
    ['key', ['freesound_community-key-get-39925.mp3']],
    ['gem', ['freesound_community-diamond-slot-35963.mp3']],
    ['plants', ['freesound_community-rustling-grass-1-101282.mp3']],
    ['bowDrop', ['bow-drop.wav']],
    ['crateBreak', ['freesound_community-crate-break-1-93926.mp3', 'freesound_community-box-crash-106687.mp3']],
    ['pickaxe', ['creatorshome-pickaxe-blow-333695.mp3']],
    ['waterFill', ['freesound_community-water-drop-3-84577.mp3']],
    ['theft', ['lesiakower-coin-collect-retro-8-bit-sound-effect-145251.mp3']],
    ['doorClose', ['dragon-studio-door-slam-478362.mp3']],
    ['doorBash', ['soundreality-door-slam-172171-quieter.mp3', 'universfield-impact-cinematic-boom-02-487858.mp3']],
    ['bellRing', ['freesound_community-old-church-bell-6298.mp3']],
    ['doorBreach', ['universfield-door-slam-229310.mp3']],
    ['doorUnlock', ['freesound_community-unlock-the-door-1-46012.mp3']],
    ['doorOpen', ['dragon-studio-door-opening-397990.mp3', 'soundreality-opening-door-411632.mp3']],
    ['doorLocked', ['dragon-studio-door-closed-382707.mp3']],
    ['corpseLoot', ['tommasomotteran-item-pickup-game-ui-collect-sfx-553942.mp3']],
    ['combatHit', ['620354_13732472-lq.mp3']],
    ['combatBlunt', [
      'dragon-studio-bone-breaking-effect-393836.mp3',
      'khoamthanh-punch-knuckle-blunt-medium-503895.mp3',
      'universfield-punch-impact-hit-567196.mp3'
    ]],
    ['projectileMiss', ['djartmusic-arrow-swish_03-306040.mp3']],
    ['arrowHit', ['djartmusic-arrow-twang_01-306041.mp3']],
    ['combatGlance', ['54427377-sword-slash-476148.mp3']],
    ['combatPierce', ['435238_5523662-hq.mp3']],
    ['combatSlash', [
      'freesound_community-slash1-94367.mp3',
      '718259_5670014-lq.mp3',
      '733887_6703998-lq.mp3',
      '574821_10771194-lq.mp3'
    ]],
    ['combatCritical', ['universfield-punch-impact-hit-567196.mp3']],
    ['combatSlashCritical', [
      'universfield-punch-impact-hit-567196.mp3',
      'dragon-studio-violent-sword-slice-393839.mp3'
    ]],
    ['disarm', ['dragon-studio-sword-clattering-to-the-ground-393838.mp3']],
    ['combatBlock', [
      'daviddumaisaudio-sword-slash-with-metal-shield-impact-185433.mp3',
      'dragon-studio-armor-impact-from-sword-393843.mp3',
      'dragon-studio-sword-clashhit-393837.mp3',
      'dragon-studio-sword-breaking-sound-effect-393840.mp3',
      'voicebosch-sword-block-the-ballad-of-blades-257226.mp3',
      'yodguard-shield_impact-6-382409.mp3'
    ]],
    ['fireball', [
      'dragon-studio-fire-spell-impact-393921.mp3',
      'dragon-studio-flame-spell-impact-393919.mp3'
    ]],
    ['geomancy', ['dragon-studio-earth-spell-393923.mp3']],
    ['magic', ['freesound_community-magic-strike-5856.mp3']],
    ['drink', ['yodguard-potion-drink-3-540167.mp3']],
    ['eat', ['freesound_community-eating-sound-effect-36186.mp3']],
    ['armorChange', ['yodguard-inventory-open_close-3-540173.mp3']],
    ['weaponChange', ['freesound_community-quick-sword-draw-100618.mp3']],
    ['combatMiss', ['universfield-fast-swoosh-383967.mp3']],
    ['workshopComplete', ['freesound_community-bing1-91919.mp3']],
    ['wolfHowl', ['dragon-studio-wolf-howl-2-631469.mp3']],
    ['questStart', ['freesound_community-writingpensignaturepaper-102967s.mp3']],
    ['questComplete', ['freesound_community-army-rank-up-2-84543.mp3']],
    ['levelUp', ['bryansantosbreton-segments-logos-gong-single-chime-176440s.mp3']],
    ['campfireLight', ['spinopel-chop-wood-chips-411606s.mp3']],
    ['spiderPull', ['yodguard-spider-attack-1-482542.mp3']],
    ['crusherMove', ['freesound_community-sliding-noise-v2-83483.mp3']],
    ['patrolFootsteps', [
      'freesound_community-concrete-footsteps-1-6265.mp3',
      'freesound_community-footsteps-in-a-hallway-47842.mp3',
      'freesound_community-footsteps-with-floor-creak-81239.mp3',
      'freesound_community-male-foot-walk-marble-stereo-107845.mp3',
      'freesound_community-footsteps-in-a-hallway-47842 (1).mp3'
    ]],
    ['enemyDeath', [
      'universfield-character-fall-impact-352287.mp3',
      'universfield-fatal-body-fall-thud-352716.mp3',
      'ragecore29-htf-flesh-impact-1-480118.mp3'
    ]],
    ['playerDeath', ['tommasomotteran-game-over-orchestral-stinger-cartoon-defeat-546515.mp3']],
  ])
  // Trades share the gold clips and variant history, not the loot priority lane.
  files.set('tradeGold', files.get('gold'))
  // The two supplied hallway footstep files are byte-identical. Treat them as
  // one recording for repeat avoidance while keeping both files as variants.
  const sameClip = new Map([
    ['freesound_community-footsteps-in-a-hallway-47842 (1).mp3',
      'freesound_community-footsteps-in-a-hallway-47842.mp3']
  ])
  const lootCues = new Set([1, 2, 3, 4, 'gearPickup', 'gold', 'tradeGold', 'paper', 'fallback',
    'arrows', 'bow', 'potion', 'key', 'gem', 'plants', 'corpseLoot'])
  const allFiles = new Map([...files].flatMap(([cue, names]) =>
    names.map(name => [name, lootCues.has(cue) ? `audio/sounds/loot/${name}` : `audio/sounds/${name}`])))
  const actionCues = new Set([
    'bowDrop', 'crateBreak', 'pickaxe', 'waterFill', 'drink', 'eat', 'armorChange', 'weaponChange',
    'doorClose', 'doorBash', 'doorBreach', 'doorUnlock', 'doorOpen', 'doorLocked', 'bellRing', 'corpseLoot',
    'workshopComplete', 'campfireLight', 'patrolFootsteps'
  ])
  const lastVariant = new Map()
  const combatCues = new Set([
    'combatHit', 'combatBlunt', 'combatPierce', 'combatSlash', 'combatGlance', 'combatBlock',
    'combatCritical', 'combatSlashCritical', 'disarm', 'combatMiss',
    'arrowHit', 'projectileMiss', 'fireball', 'geomancy', 'magic', 'wolfHowl', 'spiderPull'
  ])
  const active = new Map()
  const activeCombat = new Set()
  const scheduled = new Set()
  const laneGain = {loot:0.45, action:0.30, theft:0.25, combat:0.38, death:0.42,
    quest:0.40, level:0.38, hazard:0.80, trade:0.45}
  const storageKey = 'vagabond_sound_muted'
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  const button = document.getElementById('btnSound')
  const controls = document.getElementById('audioControls')
  const muteButton = document.getElementById('btnMute')
  const musicVolume = document.getElementById('musicVolume')
  const musicVolumeKey = 'vagabond_music_volume'
  const buffers = new Map()
  let muted = false
  let context = null
  let nextLoadAt = 0
  try { muted = localStorage.getItem(storageKey) === '1' } catch { /* Storage is optional. */ }

  if (musicVolume) {
    try {
      const saved = localStorage.getItem(musicVolumeKey)
      if (saved !== null && /^(?:100|[0-9]{1,2})$/.test(saved)) musicVolume.value = saved
    } catch { /* Storage is optional. */ }
    MusicAudio.setVolume(Number(musicVolume.value) / 100)
    musicVolume.addEventListener('input', () => {
      MusicAudio.setVolume(Number(musicVolume.value) / 100)
      try { localStorage.setItem(musicVolumeKey, musicVolume.value) } catch { /* Optional. */ }
    })
  }

  function updateButton() {
    button.textContent = muted ? '🔇' : '🔊'
    muteButton.textContent = muted ? 'Unmute sound' : 'Mute sound'
  }

  function showControls(open) {
    controls.hidden = !open
    button.setAttribute('aria-expanded', String(open))
  }

  function stopLane(lane) {
    const previous = active.get(lane)
    active.delete(lane)
    if (previous) {
      try { previous.source.stop() } catch { /* Already ended. */ }
    }
  }

  function stop() {
    for (const timer of scheduled) clearTimeout(timer)
    scheduled.clear()
    for (const lane of active.keys()) stopLane(lane)
    for (const source of activeCombat) {
      try { source.stop() } catch { /* Already ended. */ }
    }
    activeCombat.clear()
  }

  function unlock(event) {
    if (!controls.hidden && event?.type === 'keydown' && event.key === 'Escape') {
      showControls(false)
      button.focus()
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (!controls.hidden && event?.type === 'pointerdown' && !event.target?.closest?.('.audio-menu'))
      showControls(false)
    // Avoid starting playback just before a mute click.
    if (event?.target?.closest?.('#btnMute')) return
    unlockEffects()
    MusicAudio.sync(!muted, true)
  }

  function unlockEffects() {
    if (muted || !AudioContextClass) return
    try {
      if (!context) context = new AudioContextClass()
      MusicAudio.useContext(context)
      if (context.state !== 'running') context.resume().catch(() => {})
      if (Date.now() < nextLoadAt || buffers.size === allFiles.size) return
      nextLoadAt = Infinity
      // Begin on the first gesture. Back off before retrying missing files so
      // offline games do not issue a new request for each missing clip per move.
      Promise.all([...allFiles].map(async ([name, path]) => {
        if (buffers.has(name)) return
        try {
          const response = await fetch(path)
          if (response.ok) buffers.set(name, await context.decodeAudioData(await response.arrayBuffer()))
        } catch { /* Audio failures must never interrupt the game. */ }
      })).finally(() => { nextLoadAt = Date.now() + 15_000 })
    } catch { /* Audio may be unavailable or blocked by the browser. */ }
  }

  function priority(cue) {
    if (typeof cue === 'number') return cue
    if (cue === 'fallback') return 0.5
    if (cue === 'gold') return 0.75
    return cue === 'bow' || cue === 'gearPickup' ? 1 : 0.9
  }

  function preferred(first, second) {
    return priority(second) > priority(first) ? second : first
  }

  function play(cue, delay = 0) {
    const variants = files.get(cue)
    if (muted || document.hidden || !variants || context?.state !== 'running') return
    if (delay > 0) {
      const level = currentZ, levelMap = map
      const timer = setTimeout(() => {
        scheduled.delete(timer)
        if (currentZ === level && map === levelMap) play(cue)
      }, delay)
      scheduled.add(timer)
      return
    }
    const lane = cue === 'playerDeath' || cue === 'enemyDeath' ? 'death' :
      cue === 'questStart' || cue === 'questComplete' ? 'quest' :
      cue === 'levelUp' ? 'level' : cue === 'crusherMove' ? 'hazard' : cue === 'tradeGold' ? 'trade' :
      combatCues.has(cue) ? 'combat' : cue === 'theft' ? 'theft' : actionCues.has(cue) ? 'action' : 'loot'
    // For simultaneous loot, rarity matters. Common sounds from successive
    // actions may replace one another regardless of the reward type.
    const strength = typeof cue === 'number' ? cue : cue === 'playerDeath' ? 2 : 1
    if (active.get(lane)?.priority > strength) return
    const available = variants.filter(name => buffers.has(name))
    if (!available.length) return
    const variantCue = cue === 'tradeGold' ? 'gold' : cue
    const last = lastVariant.get(variantCue)
    const lastClip = sameClip.get(last) || last
    let choices = available.length > 1
      ? available.filter(name => (sameClip.get(name) || name) !== lastClip) : available
    if (!choices.length) choices = available
    // Variant selection belongs to presentation, never the replay RNG.
    const name = choices.length === 1 ? choices[0] : choices[Math.floor(Math.random() * choices.length)]
    const overlaps = lane === 'combat'
    if (!overlaps) stopLane(lane)
    try {
      const source = context.createBufferSource()
      const gain = context.createGain()
      source.buffer = buffers.get(name)
      // Shield impacts are reduced; the quiet pen scratch needs a little boost.
      gain.gain.value = cue === 'combatBlock' ? laneGain.combat * 0.708 :
        cue === 'questStart' ? 0.70 : laneGain[lane]
      source.connect(gain)
      gain.connect(context.destination)
      source.onended = () => {
        if (overlaps) activeCombat.delete(source)
        else if (active.get(lane)?.source === source) active.delete(lane)
        source.disconnect()
        gain.disconnect()
      }
      source.start()
      if (overlaps) activeCombat.add(source)
      else active.set(lane, {source, priority: strength})
      lastVariant.set(variantCue, name)
    } catch { /* A failed cue does not affect loot. */ }
  }

  function toggle() {
    muted = !muted
    try { localStorage.setItem(storageKey, muted ? '1' : '0') } catch { /* Optional. */ }
    updateButton()
    if (muted) stop()
    else unlockEffects()
    MusicAudio.sync(!muted, true)
  }

  updateButton()
  button.addEventListener('click', () => showControls(controls.hidden))
  muteButton.addEventListener('click', toggle)
  // Touch browsers may require pointerup or click instead of pointerdown.
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'click'])
    document.addEventListener(type, unlock, {capture:true, passive:type!=='keydown'})
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
    MusicAudio.sync(!muted)
  })
  return {play, preferred, stop, syncMusic: () => MusicAudio.sync(!muted)}
})()
