// GitHub Pages renders release.txt with the deployed commit SHA.
// The registration URL carries that SHA, independently of the game/save version.
const CACHE_PREFIX = 'vagabond-';
const RELEASE = new URL(self.location.href).searchParams.get('release');
const RELEASE_ID = /^[a-f0-9]{40}$/i.test(RELEASE || '') ? RELEASE : null;
const CACHE_REVISION = 295;
const CACHE_VERSION = CACHE_PREFIX + (RELEASE_ID || 'local-' + CACHE_REVISION);
const PRECACHE = CACHE_VERSION + '-precache';
const RUNTIME = CACHE_VERSION + '-runtime';
const ROOT = new URL('./', self.location.href);
const scoped = path => new URL(path, ROOT).href;
const shell = scoped('index.html');

// Core dependencies are discovered from the actual HTML at installation.
// Retain the existing optional offline warmup list for graphics and audio.
const PRECACHE_URLS = [
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './img/enemies/schpukus.jpg',
  './img/enemies-tiles/schpukus.png',
  './img/tiles/tower-entrance.png',
  './img/tiles/tower-entrance-open.png',
  './img/tiles/tower-window.png',
  './img/tiles/tower-battlement.png',
  './img/tiles/tower-battlement-corner.png',
  './img/tiles/ice.png',
  './img/tiles/grease.png',
  './img/tiles/cracking-ice-overlay.svg',
  './img/tiles/terrain-corner-grass.png',
  './img/tiles/terrain-corner-sand.png',
  './img/tiles/terrain-corner-snow.png',
  './img/tiles/terrain-river-diagonal-mask.png',
  './img/tiles/hill-snow.png',
  './img/tiles/rock-snow-left.png',
  './img/tiles/rock-snow-middle.png',
  './img/tiles/rock-snow-right.png',
  './img/tiles/hill-snow-left.png',
  './img/tiles/hill-snow-middle.png',
  './img/tiles/hill-snow-right.png',
  './img/tiles/dwarven-gas-valve.png',
  './img/tiles/dwarven-gas-vent.png',
  './audio/music/dark-fantasy-gothic-dungeon.mp3',
  './audio/music/rpg_ambience_-_exploration.mp3',
  './audio/music/midnight-creeping.mp3',
  './audio/sounds/loot/gear-drop.wav',
  './audio/sounds/loot/872675_19311584-lq.mp3',
  './audio/sounds/loot/rare-drop.wav',
  './audio/sounds/loot/exceptional-prefix-drop.wav',
  './audio/sounds/loot/artifact-drop.wav',
  './audio/sounds/loot/alexzavesa-clinking-coins-1-468432.mp3',
  './audio/sounds/loot/alexzavesa-clinking-coins-5-468425.mp3',
  './audio/sounds/loot/alexzavesa-clinking-coins-8-468434.mp3',
  './audio/sounds/loot/freesound_gamestudio-drop-coin-384921.mp3',
  './audio/sounds/loot/yodguard-coin-collect-3-540190.mp3',
  './audio/sounds/loot/freesound_community-paper-98966.mp3',
  './audio/sounds/loot/makigai_maimai-paper-245786.mp3',
  './audio/sounds/loot/floraphonic-slime-splatter-3-220268.mp3',
  './audio/sounds/loot/floraphonic-slime-splatter-8-220266.mp3',
  './audio/sounds/loot/arrow-pickup.wav',
  './audio/sounds/loot/bow-pickup.wav',
  './audio/sounds/loot/freesound_community-085594_potion-35983.mp3',
  './audio/sounds/loot/freesound_community-key-get-39925.mp3',
  './audio/sounds/loot/freesound_community-diamond-slot-35963.mp3',
  './audio/sounds/loot/freesound_community-rustling-grass-1-101282.mp3',
  './audio/sounds/bow-drop.wav',
  './audio/sounds/freesound_community-crate-break-1-93926.mp3',
  './audio/sounds/creatorshome-pickaxe-blow-333695.mp3',
  './audio/sounds/freesound_community-water-drop-3-84577.mp3',
  './audio/sounds/lesiakower-coin-collect-retro-8-bit-sound-effect-145251.mp3',
  './audio/sounds/dragon-studio-door-slam-478362.mp3',
  './audio/sounds/soundreality-door-slam-172171-quieter.mp3',
  './audio/sounds/freesound_community-old-church-bell-6298.mp3',
  './audio/sounds/universfield-door-slam-229310.mp3',
  './audio/sounds/freesound_community-unlock-the-door-1-46012.mp3',
  './audio/sounds/dragon-studio-door-opening-397990.mp3',
  './audio/sounds/soundreality-opening-door-411632.mp3',
  './audio/sounds/dragon-studio-door-closed-382707.mp3',
  './audio/sounds/loot/tommasomotteran-item-pickup-game-ui-collect-sfx-553942.mp3',
  './audio/sounds/620354_13732472-lq.mp3',
  './audio/sounds/djartmusic-arrow-twang_01-306041.mp3',
  './audio/sounds/djartmusic-arrow-swish_03-306040.mp3',
  './audio/sounds/54427377-sword-slash-476148.mp3',
  './audio/sounds/daviddumaisaudio-sword-slash-with-metal-shield-impact-185433.mp3',
  './audio/sounds/universfield-punch-impact-hit-567196.mp3',
  './audio/sounds/freesound_community-slash1-94367.mp3',
  './audio/sounds/718259_5670014-lq.mp3',
  './audio/sounds/733887_6703998-lq.mp3',
  './audio/sounds/574821_10771194-lq.mp3',
  './audio/sounds/dragon-studio-violent-sword-slice-393839.mp3',
  './audio/sounds/435238_5523662-hq.mp3',
  './audio/sounds/universfield-impact-cinematic-boom-02-487858.mp3',
  './audio/sounds/dragon-studio-bone-breaking-effect-393836.mp3',
  './audio/sounds/khoamthanh-punch-knuckle-blunt-medium-503895.mp3',
  './audio/sounds/dragon-studio-sword-clattering-to-the-ground-393838.mp3',
  './audio/sounds/dragon-studio-armor-impact-from-sword-393843.mp3',
  './audio/sounds/dragon-studio-sword-clashhit-393837.mp3',
  './audio/sounds/dragon-studio-sword-breaking-sound-effect-393840.mp3',
  './audio/sounds/voicebosch-sword-block-the-ballad-of-blades-257226.mp3',
  './audio/sounds/yodguard-shield_impact-6-382409.mp3',
  './audio/sounds/yodguard-inventory-open_close-3-540173.mp3',
  './audio/sounds/freesound_community-quick-sword-draw-100618.mp3',
  './audio/sounds/dragon-studio-fire-spell-impact-393921.mp3',
  './audio/sounds/dragon-studio-flame-spell-impact-393919.mp3',
  './audio/sounds/dragon-studio-earth-spell-393923.mp3',
  './audio/sounds/freesound_community-magic-strike-5856.mp3',
  './audio/sounds/yodguard-potion-drink-3-540167.mp3',
  './audio/sounds/freesound_community-eating-sound-effect-36186.mp3',
  './audio/sounds/universfield-fast-swoosh-383967.mp3',
  './audio/sounds/universfield-character-fall-impact-352287.mp3',
  './audio/sounds/universfield-fatal-body-fall-thud-352716.mp3',
  './audio/sounds/ragecore29-htf-flesh-impact-1-480118.mp3',
  './audio/sounds/freesound_community-bing1-91919.mp3',
  './audio/sounds/dragon-studio-wolf-howl-2-631469.mp3',
  './audio/sounds/freesound_community-army-rank-up-2-84543.mp3',
  './audio/sounds/bryansantosbreton-segments-logos-gong-single-chime-176440s.mp3',
  './audio/sounds/yodguard-spider-attack-1-482542.mp3',
  './audio/sounds/spinopel-chop-wood-chips-411606s.mp3',
  './audio/sounds/freesound_community-sliding-noise-v2-83483.mp3',
  './audio/sounds/freesound_community-concrete-footsteps-1-6265.mp3',
  './audio/sounds/freesound_community-footsteps-in-a-hallway-47842.mp3',
  './audio/sounds/freesound_community-footsteps-with-floor-creak-81239.mp3',
  './audio/sounds/freesound_community-male-foot-walk-marble-stereo-107845.mp3',
  './audio/sounds/freesound_community-footsteps-in-a-hallway-47842 (1).mp3',
  './audio/sounds/freesound_community-writingpensignaturepaper-102967s.mp3',
  './audio/sounds/tommasomotteran-game-over-orchestral-stinger-cartoon-defeat-546515.mp3',
  './audio/sounds/freesound_community-box-crash-106687.mp3',
  './img/tiles/boulder-underground-1.png',
  './img/tiles/boulder-underground-2.png',
  './img/tiles/boulder-underground-3.png',
  './img/tiles/boulder-underground-4.png',
  './img/tiles/workshop.png',
  './img/tiles/whirling-razor.png',
  './img/tiles/cunning-springplate.png',
  './img/tiles/cunning-backtrail.png',
  './img/tiles/alcohol-barrel.png',
  './img/icons/waspWax.svg',
  './img/icons/ironPiece.svg',
  './img/icons/waterskin.svg',
  './img/icons/waterskinWater.svg',
  './img/icons/waterskinAle.svg',
  './img/tiles/npc-uninvited-guest.png',
  './img/tiles/guardian-of-the-deep.png',
  './img/tiles/strange-green-potion.png',
  './img/tiles/dwarven-stove.svg',
  './img/tiles/dwarven-hole.svg',
  './img/icons/flint.svg',
  './img/icons/wayfaringscroll.svg',
  './img/icons/brushwood.svg',
  './img/icons/scroll-of-fireball.svg',
  './img/icons/scroll-backtrack.svg',
  './img/icons/scroll-blink.svg',
  './img/icons/scroll-borrowed-luck.svg',
  './img/icons/scroll-call-to-arms.svg',
  './img/icons/scroll-chameleon.svg',
  './img/icons/scroll-command.svg',
  './img/icons/scroll-cragbowl.svg',
  './img/icons/scroll-destinys-chosen.svg',
  './img/icons/scroll-earthmaw.svg',
  './img/icons/scroll-false-alarm.svg',
  './img/icons/scroll-farsight.svg',
  './img/icons/scroll-grease.svg',
  './img/icons/scroll-grounding.svg',
  './img/icons/scroll-impersonation.svg',
  './img/icons/scroll-kleptomania.svg',
  './img/icons/scroll-leaky-quiver.svg',
  './img/icons/scroll-phantom-trail.svg',
  './img/icons/scroll-playing-dead.svg',
  './img/icons/scroll-rush.svg',
  './img/icons/scroll-shields-up.svg',
  './img/icons/scroll-sleep.svg',
  './img/icons/scroll-soul-link.svg',
  './img/icons/scroll-sounding-stone.svg',
  './img/icons/scroll-springplate.svg',
  './img/icons/scroll-stone-circle.svg',
  './img/icons/scroll-stonemaker.svg',
  './img/icons/scroll-stonepress.svg',
  './img/icons/scroll-time-shift.svg',
  './img/icons/scroll-tripwire.svg',
  './img/icons/scroll-twist-of-fate.svg',
  './img/icons/scroll-unbuckle.svg',
  './img/icons/scroll-wheel-of-fortune.svg',
  './img/icons/scroll-whirling-razor.svg',
  './img/icons/wand-gnarled.png',
  './img/icons/wand-amethyst.png',
  './img/icons/wand-sapphire.png',
  './img/icons/wand-emerald.png',
  './img/icons/wand-ruby.png',
  './img/icons/life-potion.png',
  './img/cursors/red-sword.svg',
  './img/cursors/red-arrow.svg?v=20261107-slim-nock',
  './img/icons/Short Bow.svg',
  './img/icons/Hunting Bow.svg',
  './img/icons/arrows.svg',
  './img/tiles/dwarven-key.png',
  './img/tiles/pickaxe.png',
  './img/tiles/haulage-cage.png',
  './img/tiles/haulage-cage-upper.png',
  './img/tiles/haulage-cage-lower.png',
  './img/tiles/mine-shaft-rope.svg',
  './img/tiles/mine-support.png',
  './img/tiles/rupture-warning.png',
  './img/ui/race-landscape-1.webp',
  './img/ui/race-landscape-2.webp',
  './img/ui/race-landscape-3.webp',
  './img/ui/race-landscape-5.webp',
  './img/ui/race-landscape-6.webp',
  './img/ui/race-landscape-7.webp',
  './img/ui/race-landscape-8.webp',
  './img/tiles/burrow-warning.png',
  './img/tiles/wall-ambush-warning.png',
  './img/tiles/dwarven-gate-open.png',
  './img/tiles/dwarven-lever-pulled.png',
  './img/tiles/dwarven-bed.png',
  './img/tiles/dwarven-bed-barricade.png',
  './img/tiles/dwarven-bookshelf.png',
  './img/tiles/dwarven-table.png',
  './img/tiles/dwarven-crate.png',
  './img/tiles/dwarven-crate-pieces.png',
  './img/tiles/dwarven-prison-bars.png',
  './img/tiles/dwarven-throne-north.png',
  './img/tiles/dwarven-throne-east.png',
  './img/tiles/dwarven-throne-south.png',
  './img/tiles/dwarven-throne-west.png',
  './img/tiles/dwarven-dais.png',
  './img/tiles/dwarven-prison-door-locked.png',
  './img/tiles/dwarven-prison-door-locked-breached.png',
  './img/tiles/dwarven-mineshaft-cleaned.png',
  './img/tiles/marble-floor-cracked.png',
  './img/tiles/npc-uninvited-guest.png',
  './img/tiles/guardian-of-the-deep.png',
  './img/tiles/strange-green-potion.png',
  './img/tiles/dwarven-floor-trap-0.png',
  './img/tiles/dwarven-floor-trap-1.png',
  './img/tiles/dwarven-traps-atlas.png',
  './img/tiles/dwarven-pressure-plate.png',
  './img/tiles/dwarven-crusher-track.png',
  './img/projectiles/death-bolt.png',
  './img/projectiles/stone.png',
  './img/projectiles/big-stone.png'
];

// Bypass both the browser HTTP cache and CDN entries for earlier releases.
// Probe URLs are unique; asset URLs are stable within one deployed release.
function fresh(req, probe = false, signal) {
  const url = new URL(typeof req === 'string' ? scoped(req) : req.url);
  url.searchParams.set('__vgb_release', probe
    ? Date.now() + '-' + Math.random().toString(36).slice(2)
    : RELEASE_ID || 'local-' + CACHE_REVISION);
  return fetch(new Request(url, {cache: 'no-store', signal,
    credentials: 'same-origin'}));
}

async function deployedRelease(signal) {
  const res = await fresh('./release.txt', true, signal);
  if (!res.ok) throw new Error('Release check failed: ' + res.status);
  return (await res.text()).trim();
}

async function checkedResponse(path, signal) {
  const res = await fresh(path, false, signal);
  if (!res.ok) throw new Error('Required file unavailable: ' + path + ' (' + res.status + ')');
  return res;
}

// No hand-maintained list of JS/JSON files: derive required dependencies from
// index.html, including new scripts and entries in loadContent's file map.
function requiredFiles(html) {
  const files = new Set(['./manifest.json', './LORE.md', './TRIVIA.md']);
  for (const match of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
    if (match[1].startsWith('src/')) files.add('./' + match[1]);
  }
  for (const match of html.matchAll(/<link\b[^>]*\bhref=["'](css\/[^"']+)["']/gi)) {
    files.add('./' + match[1]);
  }
  if (files.has('./src/localAI.js')) files.add('./src/localAIWorker.js');
  const content = html.match(/async function loadContent\(\)\s*\{[\s\S]*?const files = \{([\s\S]*?)\n\s*\}/);
  if (!content) throw new Error('Cannot identify startup content');
  for (const match of content[1].matchAll(/['"]([^'"]+\.json)['"]/g)) {
    files.add('./content/' + match[1]);
  }
  if (!files.has('./src/version.js') || !files.has('./content/races.json'))
    throw new Error('Incomplete startup dependency list');
  return [...files];
}

async function pool(values, fn) {
  let next = 0;
  await Promise.all(Array.from({length: Math.min(8, values.length)}, async () => {
    while (next < values.length) await fn(values[next++]);
  }));
}

async function installRelease() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    if (RELEASE_ID && await deployedRelease(controller.signal) !== RELEASE_ID)
      throw new Error('Deployment changed before installation');
    const cache = await caches.open(PRECACHE);
    const response = await checkedResponse('./index.html', controller.signal);
    const html = await response.clone().text();
    const core = requiredFiles(html);
    await cache.put(shell, response);
    await pool(core, async path => {
      const res = await checkedResponse(path, controller.signal);
      await cache.put(scoped(path), res);
    });
    if (RELEASE_ID && await deployedRelease(controller.signal) !== RELEASE_ID)
      throw new Error('Deployment changed during installation');
    // Optional assets cannot prevent a complete game shell from installing.
    // Fetch only the previously enumerated media, not duplicate code/data.
    const optional = [...new Set(PRECACHE_URLS)].filter(path => !core.includes(path));
    const mediaController = new AbortController();
    const mediaTimeout = setTimeout(() => mediaController.abort(), 5000);
    try {
      await pool(optional, async path => {
        if (mediaController.signal.aborted) return;
        try { await cache.put(scoped(path), await checkedResponse(path, mediaController.signal)); }
        catch (err) { console.warn('Optional offline asset skipped:', path, err); }
      });
    } finally { clearTimeout(mediaTimeout); }
  } finally { clearTimeout(timeout); }
}

self.addEventListener('install', event => {
  // Reject an incomplete core install; the active worker remains usable.
  // Do not automatically take over other open game tabs.
  event.waitUntil(installRelease());
});

self.addEventListener('message', event => {
  if (event.data?.type !== 'VAGABOND_ACTIVATE') return;
  // A single launching client can safely switch. Other active tabs must
  // finish first; their old code must not be mixed with the new cache.
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    if (clients.filter(client => client.url.startsWith(ROOT.href)).length <= 1) {
      await self.skipWaiting();
    } else {
      event.source?.postMessage({type: 'VAGABOND_ACTIVATION_BLOCKED', release: RELEASE_ID});
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Retain the preceding release's media for offline fallback without
    // copying tens of megabytes during activation. Core never falls back
    // across releases. Keep at most one previous cache pair.
    const keys = (await caches.keys()).filter(key => key.startsWith(CACHE_PREFIX));
    const previous = [...new Set(keys.filter(key => key !== PRECACHE && key !== RUNTIME)
      .map(key => key.replace(/-(precache|runtime)$/, '')))].slice(-1);
    for (const key of keys) {
      if (key !== PRECACHE && key !== RUNTIME &&
          !previous.includes(key.replace(/-(precache|runtime)$/, ''))) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

async function offlineMedia(req) {
  const keys = await caches.keys();
  for (const name of keys.reverse()) {
    if (!name.startsWith(CACHE_PREFIX) || name === PRECACHE || name === RUNTIME) continue;
    const response = await (await caches.open(name)).match(req, {ignoreVary: true});
    if (response) return response;
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || !url.href.startsWith(ROOT.href)) return;
  if (url.pathname === new URL('release.txt', ROOT).pathname) {
    // The release marker must never be stored or answered from offline cache.
    event.respondWith(fetch(req, {cache: 'no-store'}));
    return;
  }
  if (req.mode === 'navigate') {
    if (url.pathname !== ROOT.pathname && url.pathname !== new URL(shell).pathname) return;
    event.respondWith((async () => {
      const cache = await caches.open(PRECACHE);
      // Published builds are immutable until the page's startup gate switches
      // to the next complete worker. Local HTTP servers remain network-first.
      if (!RELEASE_ID) {
        try { const res = await fresh(req, true); if (res.ok) return res; } catch {}
      }
      return await cache.match(shell, {ignoreVary: true}) || Response.error();
    })());
    return;
  }
  // Level exports are large and only one is chosen per generated world.
  // Cache a document on first use instead of precaching the whole catalog.
  if (url.pathname.startsWith(new URL('content/levels/', ROOT).pathname)) {
    event.respondWith((async () => {
      const cached = await (await caches.open(PRECACHE)).match(req, {ignoreVary: true});
      if (cached) return cached;
      const runtime = await caches.open(RUNTIME);
      const previous = await runtime.match(req, {ignoreVary: true});
      if (previous && RELEASE_ID) return previous;
      if (!RELEASE_ID) {
        try { const res = await fresh(req, true); if (res.ok) return res; } catch {}
      }
      try {
        const res = await fresh(req);
        if (res.ok) {
          try { await runtime.put(req, res.clone()); } catch {}
          return res;
        }
        if (res.status < 500) return res;
      } catch {}
      return previous || Response.error();
    })());
    return;
  }
  if (/\/(src|content|css)\//.test(url.pathname) || (url.pathname.endsWith('/manifest.json') || url.pathname.endsWith('/LORE.md'))) {
    event.respondWith((async () => {
      if (!RELEASE_ID) {
        try { const res = await fresh(req, true); if (res.ok) return res; } catch {}
      }
      // Never mix critical files from different releases.
      return await (await caches.open(PRECACHE)).match(req, {ignoreVary: true}) || Response.error();
    })());
    return;
  }
  if (url.pathname.includes('/audio/music/') || url.pathname.includes('/audio/sounds/')) {
    event.respondWith(audioResponse(req));
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(RUNTIME);
    const current = await cache.match(req, {ignoreVary: true}) || await (await caches.open(PRECACHE)).match(req, {ignoreVary: true});
    if (current && RELEASE_ID) return current;
    try {
      const response = await fresh(req, !RELEASE_ID);
      if (response.ok) {
        try { await cache.put(req, response.clone()); } catch {}
        return response;
      }
      // A removed asset is not a network outage. Don't revive it from an old release.
      if (response.status < 500) return response;
    } catch {}
    // Cave silhouettes feed deterministic world generation, not just rendering.
    // Never substitute a different release's silhouette on a cache miss.
    const oldMedia = url.pathname.includes('/img/enemies-no-bg/') ? null : await offlineMedia(req);
    return current || oldMedia || Response.error();
  })());
});

async function audioResponse(req) {
  const cache = await caches.open(PRECACHE);
  const fullRequest = new Request(req.url);
  let full = await cache.match(fullRequest);
  if (!full) {
    try {
      full = await fresh(fullRequest);
      if (full.status === 200) {
        // A full cache or denied storage should not interrupt online playback.
        try { await cache.put(fullRequest, full.clone()); } catch { /* Best effort. */ }
      } else {
        if (full.status < 500) return full;
        const fallback = await offlineMedia(fullRequest);
        if (!fallback) return full;
        full = fallback;
      }
    } catch {
      full = await offlineMedia(fullRequest);
      if (!full) return Response.error();
    }
  }
  const range = req.headers.get('Range');
  if (!range) return full;
  const bytes = await full.arrayBuffer();
  const size = bytes.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  let start = 0, end = size - 1;
  if (match && (match[1] || match[2])) {
    if (match[1]) {
      start = Number(match[1]);
      if (match[2]) end = Math.min(end, Number(match[2]));
    } else {
      start = Math.max(0, size - Number(match[2]));
    }
  } else { start = size; }
  if (start >= size || end < start) {
    return new Response(null, {status: 416, headers: {'Content-Range': `bytes */${size}`}});
  }
  return new Response(bytes.slice(start, end + 1), {status: 206, headers: {
    'Content-Type': full.headers.get('Content-Type') ||
      (new URL(req.url).pathname.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg'),
    'Accept-Ranges': 'bytes',
    'Content-Length': String(end - start + 1),
    'Content-Range': `bytes ${start}-${end}/${size}`
  }});
}
