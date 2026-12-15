// Presentation-only soundtrack. Keep the filenames in sync with CREDITS.md.
// Tracks beyond the service worker's offline warmup are fetched on demand.
const MusicAudio = (() => {
  const audio = typeof window.Audio === 'function' ? new window.Audio() : null
  if (!audio) return {sync() {}, syncPlaylist() {}, suspend() {}, setVolume() {}, useContext() {}}
  const overworld = createPlaylist([
    "012_Sirens_in_Darkness.mp3",
    "RPG - Misty Mountains.mp3",
    "RPG - The Enchanted Forest of Min.mp3",
    "RPG - The Great Collapse.mp3",
    "RPG The Lost Town.mp3",
    "rpg_ambience_-_exploration.mp3",
    "sunset_plains.mp3",
  ])
  const overworldNight = createPlaylist([
    "rising-moon.mp3",
    "midnight-creeping-in-the-alchemy-lab.mp3",
    "midnight-creeping.mp3",
    "exploration-theme.mp3",
  ])
  const underworld = createPlaylist([
    "A Darkness Opus.mp3",
    "dark-fantasy-gothic-dungeon.mp3",
    "GameMusic_ForestTheme_24.mp3",
    "devilish-design.mp3",
    "Kokopelli's Labyrinth Theme ~ Full.mp3",
    "lonely_mournful_tune.mp3",
    "RPG - Dungeon Exploration Music (The Black Temple).mp3",
    "RPG - The Cave (Ambient).mp3",
    "RPG_Lost_In_Time.mp3",
    "Temple%20of%20the%20Manes.mp3",
    "below-1.mp3",
    "dungeon-1.mp3",
    "dungeon-2.mp3",
    "dungeon-3.mp3",
    "exploration-theme.mp3",
  ])
  const failureRetryMs = 120_000
  let playlist = null, loadedTrack = null, timer = null
  let enabled = false, unlocked = false, pending = null
  audio.preload = 'none'
  let volume = 0.12, volumeGain = null
  audio.volume = volume

  function setVolume(value) {
    if (!Number.isFinite(value)) return
    volume = Math.max(0, Math.min(1, value))
    if (volumeGain) volumeGain.gain.value = volume
    else audio.volume = volume
  }

  function useContext(context) {
    if (volumeGain || !context.createMediaElementSource) return
    try {
      const gain = context.createGain()
      gain.gain.value = volume
      gain.connect(context.destination)
      context.createMediaElementSource(audio).connect(gain)
      volumeGain = gain
      audio.volume = 1
    } catch { /* Native media volume is the fallback. */ }
  }

  function createPlaylist(filenames) {
    const tracks = filenames.map(filename => `audio/music/${encodeURIComponent(filename)}`)
    shuffle(tracks)
    return {tracks, index: 0, nextAt: 0, failedInRow: 0}
  }

  // Use presentation randomness, never the seeded gameplay RNG. Each round
  // plays every track once; avoid repeating the last track across rounds.
  function shuffle(tracks, last = null) {
    for (let i = tracks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const track = tracks[i]
      tracks[i] = tracks[j]
      tracks[j] = track
    }
    if (tracks.length > 1 && tracks[0] === last) {
      const j = 1 + Math.floor(Math.random() * (tracks.length - 1))
      const track = tracks[0]
      tracks[0] = tracks[j]
      tracks[j] = track
    }
  }

  function currentPlaylist() {
    if (currentZ < 0) return underworld
    return (worldIsNight() || worldIsDawn()) ? overworldNight : overworld
  }

  function allowed() {
    return enabled && unlocked && !document.hidden &&
      !replayPlaying && !replaySimulationMode && !replayAnimationsDisabled
  }

  function suspend() {
    if (timer !== null) clearTimeout(timer)
    timer = null
    pending = null
    audio.pause()
  }

  function advance(failed = false) {
    if (loadedTrack === null) return
    const last = loadedTrack
    loadedTrack = null
    pending = null
    const {tracks} = playlist
    if (++playlist.index === tracks.length) {
      shuffle(tracks, last)
      playlist.index = 0
    }
    // Offline, try other tracks from the same playlist before backing off.
    playlist.failedInRow = failed ? playlist.failedInRow + 1 : 0
    const backoff = playlist.failedInRow >= tracks.length
    if (backoff) playlist.failedInRow = 0
    playlist.nextAt = backoff ? Date.now() + failureRetryMs : 0
    sync(enabled)
  }

  function syncPlaylist() {
    if (playlist !== currentPlaylist()) sync(enabled)
  }

  function sync(soundEnabled, gesture = false) {
    enabled = soundEnabled
    if (gesture) unlocked = true
    const nextPlaylist = currentPlaylist()
    if (playlist !== nextPlaylist) {
      suspend()
      playlist = nextPlaylist
      loadedTrack = null
    }
    if (!allowed()) { suspend(); return }
    if (playlist.nextAt > Date.now()) {
      if (timer === null) timer = setTimeout(() => {
        timer = null
        sync(enabled)
      }, playlist.nextAt - Date.now())
      return
    }
    if (timer !== null) clearTimeout(timer)
    timer = null
    const track = playlist.tracks[playlist.index]
    if (pending || (!audio.paused && loadedTrack === track)) return
    if (loadedTrack !== track) {
      loadedTrack = track
      audio.src = track
    }
    // Autoplay can be rejected on touch browsers. A later gesture retries the
    // same track; a media error skips to another available track.
    const attempt = {}
    pending = attempt
    try {
      Promise.resolve(audio.play()).catch(() => {}).finally(() => {
        if (pending === attempt) pending = null
      })
    } catch {
      if (pending === attempt) pending = null
    }
  }

  audio.addEventListener('ended', () => advance())
  audio.addEventListener('error', () => advance(true))
  return {sync, syncPlaylist, suspend, setVolume, useContext}
})()
