(() => {
  if (navigator.userAgentData?.platform !== 'Android' && !/\bAndroid\b/i.test(navigator.userAgent)) return
  if (typeof window.CloseWatcher !== 'function') return
  const appMode = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone), (display-mode: minimal-ui)')
  if (!appMode.matches) return

  const dialog = document.getElementById('pwaExitDialog')
  const notice = document.getElementById('pwaExitNotice')
  let watcher
  let playing = false

  function watch() {
    if (!playing || !appMode.matches || watcher || dialog.open || document.hidden) return
    watcher = new window.CloseWatcher()
    watcher.addEventListener('close', () => {
      // Consume one Back request. Let Android handle the next one unless play resumes.
      watcher = null
      dialog.showModal()
    })
  }

  function keepPlaying() {
    dialog.close()
    notice.hidden = true
    watch()
  }

  function disarm() {
    watcher?.destroy()
    watcher = null
    if (dialog.open) dialog.close()
    notice.hidden = true
  }

  document.getElementById('btnPwaKeepPlaying').addEventListener('click', keepPlaying)
  document.getElementById('btnPwaAllowExit').addEventListener('click', () => {
    dialog.close()
    notice.hidden = false
  })
  dialog.addEventListener('cancel', event => {
    event.preventDefault()
    keepPlaying()
  })
  dialog.addEventListener('keydown', event => {
    event.stopPropagation()
    if (event.key === 'Escape') {
      event.preventDefault()
      keepPlaying()
    }
  })

  // A new interaction cancels "Leave anyway"; an app Android only backgrounded
  // also gets its warning back when it returns to the foreground.
  for (const type of ['pointerdown', 'keydown']) {
    document.addEventListener(type, () => {
      if (!notice.hidden) keepPlaying()
    }, {capture: true})
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) keepPlaying()
  })
  appMode.addEventListener('change', () => {
    if (appMode.matches) watch()
    else disarm()
  })

  window.VagabondExit = {
    arm() {
      playing = true
      watch()
    },
    disarm() {
      playing = false
      disarm()
    }
  }
})()
