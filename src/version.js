// Central version source. Bump the game version for significant new gameplay features.
// Cosmetic updates, minor balance changes and bug fixes do not bump it.
// Bump the save version only for incompatible save or replay formats.
self.VAGABOND_GAME_VERSION = 'v432'
self.VAGABOND_SAVE_VERSION = 238

// Pin the identity of the worker serving this page, not a pending deployment.
// Uncontrolled/local pages have no trustworthy deployed commit identity.
self.VAGABOND_BUILD_VERSION = (() => {
  const scriptURL = navigator.serviceWorker?.controller?.scriptURL
  const release = scriptURL && new URL(scriptURL).searchParams.get('release')
  return /^[a-f0-9]{40}$/i.test(release || '') ? release.slice(0, 7) : 'unknown'
})()
document.getElementById('gameBuildVersion').textContent = `| Version: ${self.VAGABOND_BUILD_VERSION}`

