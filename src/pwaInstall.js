(() => {
  if (navigator.userAgentData?.platform !== 'Android' && !/\bAndroid\b/i.test(navigator.userAgent)) return

  const banner = document.getElementById('pwaInstallBanner')
  const modes = ['fullscreen', 'standalone', 'minimal-ui']
    .map(mode => window.matchMedia(`(display-mode: ${mode})`))
  const isApp = () => modes.some(mode => mode.matches)
  let deferredPrompt = null
  let installed = false
  let dismissed = false

  function hideBanner() {
    deferredPrompt = null
    banner.hidden = true
  }

  function dismiss() {
    dismissed = true
    hideBanner()
  }

  window.addEventListener('beforeinstallprompt', event => {
    if (installed || isApp()) return
    event.preventDefault()
    if (dismissed) return
    deferredPrompt = event
    banner.hidden = false
  })

  document.getElementById('btnPwaInstall').addEventListener('click', async () => {
    const prompt = deferredPrompt
    hideBanner()
    if (!prompt || installed || isApp()) return
    try {
      const result = await prompt.prompt()
      if (result.outcome === 'dismissed') dismiss()
    } catch (err) {
      console.warn('Could not open the Vagabond install prompt:', err)
    }
  })

  document.getElementById('btnPwaInstallDismiss').addEventListener('click', dismiss)
  window.addEventListener('appinstalled', () => {
    installed = true
    hideBanner()
  })
  for (const mode of modes) {
    mode.addEventListener('change', () => {
      if (isApp()) hideBanner()
    })
  }
})()
