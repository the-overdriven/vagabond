// Central version source. Bump the game version for significant new gameplay features.
// Cosmetic updates, minor balance changes and bug fixes do not bump it.
// Bump the save version only for incompatible save or replay formats.
self.VAGABOND_GAME_VERSION = 'v471'
self.VAGABOND_SAVE_VERSION = 238;

// Pin the identity of the worker serving this page, not a pending deployment.
(() => {
  const versionElement = document.getElementById('gameBuildVersion')

  function releaseHash(scriptURL) {
    const release = scriptURL && new URL(scriptURL).searchParams.get('release')
    return /^[a-f0-9]{40}$/i.test(release || '') ? release.slice(0, 7) : null
  }

  function render() {
    versionElement.textContent = `| Version: ${self.VAGABOND_BUILD_VERSION}`
  }

  self.VAGABOND_BUILD_VERSION = releaseHash(navigator.serviceWorker?.controller?.scriptURL) || 'unknown'
  render()

  // The page can become controlled after this script ran (for example while a
  // slow first install finishes). Show the worker that took over.
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    const build = releaseHash(navigator.serviceWorker.controller?.scriptURL)
    if (!build) return
    self.VAGABOND_BUILD_VERSION = build
    render()
  })

  if (!navigator.serviceWorker?.controller) {
    // A hard reload can bypass the worker, and some browsers never register one.
    // The deployed marker still identifies the release whose files this page
    // loaded. Local static servers leave the marker unrendered -> unknown.
    const url = new URL('release.txt', location.href)
    url.searchParams.set('__vgb_probe', Date.now() + '-' + Math.random().toString(36).slice(2))
    fetch(url, {cache: 'no-store'})
      .then(response => response.ok ? response.text() : '')
      .then(release => {
        const build = /^[a-f0-9]{40}$/i.test(release.trim()) ? release.trim().slice(0, 7) : null
        if (!build || self.VAGABOND_BUILD_VERSION !== 'unknown') return
        self.VAGABOND_BUILD_VERSION = build
        render()
      })
      .catch(() => {})
  }
})()
