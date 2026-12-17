(() => {
  if (navigator.userAgentData?.platform !== 'Android' && !/\bAndroid\b/i.test(navigator.userAgent)) return

  const dialog = document.getElementById('pwaInstallDialog')
  if (typeof dialog.showModal !== 'function') return
  const installButton = document.getElementById('btnPwaInstall')
  const modes = ['fullscreen', 'standalone', 'minimal-ui']
    .map(mode => window.matchMedia(`(display-mode: ${mode})`))
  const isApp = () => modes.some(mode => mode.matches)
  let deferredPrompt = null
  let installed = false
  let finished = false
  let resumeStartup
  let offerTimer

  function finish() {
    finished = true
    clearTimeout(offerTimer)
    deferredPrompt = null
    if (dialog.open) dialog.close()
    resumeStartup?.()
  }

  function showOffer() {
    clearTimeout(offerTimer)
    try {
      dialog.showModal()
    } catch (err) {
      console.warn('Could not open the Vagabond install modal:', err)
      finish()
    }
  }

  window.addEventListener('beforeinstallprompt', event => {
    if (installed || isApp()) return
    event.preventDefault()
    if (finished || deferredPrompt || dialog.open) return
    deferredPrompt = event
    if (resumeStartup) showOffer()
  })

  installButton.addEventListener('click', async () => {
    const prompt = deferredPrompt
    if (!prompt) return
    deferredPrompt = null
    installButton.disabled = true
    try {
      await prompt.prompt()
    } catch (err) {
      console.warn('Could not open the Vagabond install prompt:', err)
    } finally {
      finish()
    }
  })

  document.getElementById('btnPwaInstallDismiss').addEventListener('click', finish)
  dialog.addEventListener('cancel', event => {
    event.preventDefault()
    finish()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    finish()
  })
  for (const mode of modes) {
    mode.addEventListener('change', () => {
      if (isApp()) finish()
    })
  }

  window.VagabondInstall = {
    beforeAssets() {
      if (finished || isApp() || (!deferredPrompt && !('onbeforeinstallprompt' in window))) {
        finish()
        return
      }
      return new Promise(resolve => {
        resumeStartup = resolve
        if (deferredPrompt) showOffer()
        // On browsers that support the event, allow a short window for the offer,
        // but never hold up startup indefinitely or show the modal mid-game.
        else offerTimer = setTimeout(finish, 2000)
      })
    }
  }
})()
