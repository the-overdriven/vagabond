// The game starts only after checking the actual deployed GitHub Pages build.
// No save data is touched by this module.
(() => {
  const sw = typeof navigator !== 'undefined' && navigator.serviceWorker;
  if (!sw || window.Cypress) return;
  const root = new URL('./', location.href);
  const deadline = 36000;
  let pending = null;
  let lastCheck = 0;
  let reloading = false;
  let interacted = false;
  let locked = false;
  for (const event of ['pointerdown', 'keydown', 'input', 'change']) {
    document.addEventListener(event, () => { if (!locked) interacted = true; }, {capture: true});
  }

  function within(promise, ms) {
    let timer;
    return Promise.race([promise, new Promise(resolve => {
      timer = setTimeout(() => resolve(null), ms);
    })]).finally(() => clearTimeout(timer));
  }

  async function getRelease() {
    if (navigator.onLine === false) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const url = new URL('release.txt', root);
      url.searchParams.set('__vgb_probe', Date.now() + '-' + Math.random().toString(36).slice(2));
      const response = await fetch(url, {cache: 'no-store', signal: controller.signal});
      if (!response.ok) return null;
      const release = (await response.text()).trim();
      return /^[a-f0-9]{40}$/i.test(release) ? release : null;
    } catch { return null; }
    finally { clearTimeout(timer); }
  }

  function workerURL(worker) {
    return worker?.scriptURL || '';
  }

  // Resolve on completion/redundancy; polling also handles waiting workers
  // that were installed before the registration promise returned.
  async function waitForActivation(registration, target, canActivate, started) {
    let blocked = false;
    let requested = false;
    const onMessage = event => {
      if (event.data?.type === 'VAGABOND_ACTIVATION_BLOCKED' &&
          workerURL(event.source) === target) blocked = true;
    };
    sw.addEventListener('message', onMessage);
    try {
      while (Date.now() - started < deadline) {
        if (workerURL(sw.controller) === target) return true;
        if (blocked) return false;
        const candidate = registration.waiting;
        if (workerURL(candidate) === target && !requested) {
          if (!canActivate()) return false;
          requested = true;
          candidate.postMessage({type: 'VAGABOND_ACTIVATE'});
        }
        if (!registration.installing && !registration.waiting &&
            workerURL(registration.active) !== target) return false;
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      return false;
    } finally {
      sw.removeEventListener('message', onMessage);
    }
  }

  async function check(canActivate, onBusy) {
    lastCheck = Date.now();
    const original = workerURL(sw.controller);
    const release = await getRelease();
    // A missing/unrendered marker is normal on local development servers.
    // An offline production page must not downgrade its registered worker.
    if (!release && original.includes('?release=')) return;
    const target = new URL('sw.js', root);
    if (release) target.searchParams.set('release', release);
    if (original === target.href) {
      if (!release && navigator.onLine !== false) {
        const registration = await sw.getRegistration(root.href);
        registration?.update().catch(() => {});
      }
      return;
    }

    if (canActivate()) onBusy?.(true);
    const registration = await within(sw.register(target.href, {updateViaCache: 'none'}), 6000);
    if (!registration) return;
    if (!canActivate()) return; // download in background, never reload during play
    // A hard reload can deliberately bypass an already active worker.
    // Do not stall that page waiting for a claim that will never occur.
    if (!original && workerURL(registration.active) === target.href && !registration.installing && !registration.waiting) return;
    const activated = await waitForActivation(registration, target.href, canActivate, Date.now());
    if (activated && original !== target.href && canActivate() && !reloading) {
      reloading = true;
      location.reload();
      // Do not initialize the old HTML/JS after scheduling the reload.
      await new Promise(() => {});
    }
  }

  function run(canActivate, onBusy) {
    if (!pending) {
      pending = check(canActivate, onBusy).catch(err => console.warn('Vagabond update check failed:', err))
        .finally(() => { pending = null; onBusy?.(false); });
    }
    return pending;
  }

  window.VagabondUpdates = {
    beforeStartup: onBusy => run(() => true, onBusy),
    watch: (canActivate, onBusy) => {
      const checkOnReturn = event => {
        if (document.visibilityState !== 'visible' ||
            (event?.type !== 'online' && Date.now() - lastCheck < 5000)) return;
        // Only an untouched character-selection screen can safely reload.
        // Lock its input while applying the update so a save/import or Begin
        // cannot race the controller change. Otherwise prepare in background.
        if (pending) return;
        const safe = () => locked || (!interacted && canActivate());
        run(safe, busy => {
          if (!busy && !locked) return;
          locked = busy;
          onBusy?.(busy);
        });
      };
      document.addEventListener('visibilitychange', checkOnReturn);
      window.addEventListener('online', checkOnReturn);
      window.addEventListener('pageshow', event => { if (event.persisted) checkOnReturn(); });
    }
  };
})();
