// ---------------------------------------------------------------------------
// HOW TO SHIP AN UPDATE
//   1. Deploy your new files (images, JSON, index.html ...).
//   2. Increment CACHE_REVISION to refresh offline files when the displayed
//      game version stays the same. Bump the game version only for major features.
//
// The phone notices the updated worker, deletes the old cache and downloads
// fresh files. Even if you forget step 2,
// images are re-checked against the server on every use (see the image
// handler at the bottom), so they catch up on the next launch.
// ---------------------------------------------------------------------------
importScripts('./src/version.js');
const CACHE_PREFIX = 'vagabond-';
// Independent from the displayed game version; increment for cache refreshes.
const CACHE_REVISION = 120;
const CACHE_VERSION = `${CACHE_PREFIX}${self.VAGABOND_GAME_VERSION}-cache-${CACHE_REVISION}`;
const PRECACHE = CACHE_VERSION + '-precache';
const RUNTIME = CACHE_VERSION + '-runtime';

// Core shell + the fixed set of content files the game always loads on boot
// (see loadContent() in index.html). Avatar/enemy/npc images are NOT known
// ahead of time (their filenames come from the JSON), so those are cached
// at runtime instead, below.
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './src/worldGen.js',
  './src/tower.js',
  './src/towerMaze.js',
  './src/mimics.js',
  './img/tiles/tower-entrance.png',
  './img/tiles/tower-entrance-open.png',
  './img/tiles/tower-window.png',
  './img/tiles/tower-battlement.png',
  './img/tiles/tower-battlement-corner.png',
  './src/dwarvenMines.js',
  './src/mining.js',
  './src/caveSilhouettes.js',
  './src/dungeonTraps.js',
  './src/dungeonHazards.js',
  './src/charge.js',
  './src/enemySupport.js',
  './src/enemyDefenses.js',
  './src/enemyTelegraphs.js',
  './src/collectiveMind.js',
  './src/enemySpells.js',
  './src/enemyInvisibility.js',
  './src/spiderWeb.js',
  './src/swimming.js',
  './src/ice.js',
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
  './src/npcFisherman.js',
  './src/fov.js',
  './src/replay.js',
  './src/saveLoad.js',
  './src/combatSkills.js',
  './src/lootAudio.js',
  './src/musicAudio.js',
  './audio/music/dark-fantasy-gothic-dungeon.mp3',
  './audio/loot/gear-drop.wav',
  './audio/loot/rare-drop.wav',
  './audio/loot/exceptional-prefix-drop.wav',
  './audio/loot/artifact-drop.wav',
  './src/tracking.js',
  './src/version.js',
  './src/artifactWayfaring.js',
  './src/artifactGeomancy.js',
  './src/artifactOmens.js',
  './src/artifactSpirits.js',
  './src/artifactProfanum.js',
  './src/artifactCraftwork.js',
  './src/artifactCunning.js',
  './img/tiles/boulder-underground-1.png',
  './img/tiles/boulder-underground-2.png',
  './img/tiles/boulder-underground-3.png',
  './img/tiles/boulder-underground-4.png',
  './src/supabase.js',
  './src/onlineRecordDetails.js',
  './src/graveyard.js',
  './src/highscores.js',
  './src/consumables.js',
  './src/camping.js',
  './src/crafting.js',
  './src/waterskins.js',
  './content/crafting.json',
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
  './src/adaptivePlayerTrolling.js',
  './img/tiles/npc-uninvited-guest.png',
  './img/tiles/guardian-of-the-deep.png',
  './img/tiles/strange-green-potion.png',
  './img/tiles/dwarven-stove.svg',
  './img/tiles/dwarven-hole.svg',
  './img/icons/flint.svg',
  './img/icons/wayfaringscroll.svg',
  './img/icons/brushwood.svg',
  './src/fireball.js',
  './img/icons/scroll-of-fireball.svg',
  './css/style.css?v=20261206-herbalist-icons',
  './img/icons/life-potion.png',
  './content/starting_weapons.json',
  './content/gear_weapons.json',
  './content/artifact_abilities.json',
  './content/artifact_desc_fragments.json',
  './content/ranged_weapons.json',
  './content/gear_shields.json',
  './content/gear_armors.json',
  './content/item_modifiers.json',
  './content/enemy_templates.json',
  './content/enemy_config.json',
  './content/monster_xp_weights.json',
  './content/enemy_default_biomes.json',
  './content/enemy_prefixes.json',
  './content/world_generation.json',
  './content/mining_config.json',
  './content/cave_silhouettes.json',
  './content/world_traits.json',
  './content/adaptive_player_trolling.json',
  './content/monster_names.json',
  './content/tiles.json',
  './content/rendering.json',
  './content/items.json',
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
  './img/ui/race-landscape-4.webp',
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

// Ask the server every time (cheap conditional request, 304 if unchanged)
// instead of letting the phone's own HTTP cache hand back a stale file.
// Without this, a freshly bumped service worker could re-download the OLD
// images straight out of the HTTP cache.
const fresh = (req) => fetch(req, { cache: 'no-cache' });

// Write to a cache without racing the worker being shut down.
const stash = (event, cacheName, key, res) =>
  event.waitUntil(caches.open(cacheName).then((cache) => cache.put(key, res)));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PRECACHE).then((cache) =>
      // Cache items individually so one missing/renamed file doesn't fail
      // the whole install step. `reload` skips the HTTP cache so the new
      // version never precaches stale copies.
      Promise.all(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' }))
            .catch((err) => console.warn('Precache skip:', url, err))
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          // Only touch our own caches, and drop every previous version
          // (this is what wipes the old images).
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== PRECACHE && key !== RUNTIME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Page navigations: network first (so updates show up), fall back to the
  // cached shell when offline. Every successful load refreshes the offline
  // copy, so the fallback is never older than the last time you were online.
  if (req.mode === 'navigate') {
    event.respondWith(
      fresh(req).then((res) => {
        if (res && res.ok) stash(event, PRECACHE, './index.html', res.clone());
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Game scripts and content JSON must match the current index.html. Fetch
  // them from the network first, then fall back to the cached copy offline.
  if (url.pathname.includes('/src/') || url.pathname.includes('/content/')) {
    event.respondWith(
      fresh(req).then((res) => {
        if (res && res.ok) stash(event, RUNTIME, req, res.clone());
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // Media elements often request byte ranges, including when offline on Safari.
  // Cache only full audio responses; never overwrite them with partial ones.
  if (url.pathname.includes('/audio/music/') || url.pathname.includes('/audio/loot/')) {
    event.respondWith(audioResponse(req));
    return;
  }

  // Everything else (avatars/enemies/npc images, icons): stale-while-revalidate.
  // Serve the cached copy instantly (fast + works offline), but ALWAYS
  // re-check the server in the background and overwrite the cache if the file
  // changed. Old cache-first behaviour never looked at the server again,
  // which is why updated images never showed up.
  event.respondWith(
    caches.open(RUNTIME).then(async (cache) => {
      // All precached assets must be available before their first runtime use.
      const cached = await cache.match(req) ||
        await caches.open(PRECACHE).then((precache) => precache.match(req));

      const refresh = fresh(req).then((res) => {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => null);

      if (cached) {
        event.waitUntil(refresh); // keep the worker alive until the refresh lands
        return cached;
      }
      return (await refresh) || Response.error();
    })
  );
});

async function audioResponse(req) {
  const cache = await caches.open(PRECACHE);
  const fullRequest = new Request(req.url);
  let full = await cache.match(fullRequest);
  if (!full) {
    try {
      full = await fresh(fullRequest);
      if (full.status !== 200) return full;
      // A full cache or denied storage should not interrupt online playback.
      try { await cache.put(fullRequest, full.clone()); } catch { /* Best effort. */ }
    } catch { return Response.error(); }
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

