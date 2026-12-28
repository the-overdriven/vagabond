'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const root = path.resolve(__dirname, '..')
const base = 'https://example.test/vagabond/'
const release = 'a'.repeat(40)
const next = 'b'.repeat(40)
const old = 'vagabond-v384-cache-120-precache'

function worker() {
  const stores = new Map()
  const handlers = {}
  const requests = []
  const state = {release, missing: null, clients: [], skipped: 0, claimed: 0}
  function key(req) { return typeof req === 'string' ? req : req.url }
  const caches = {
    async keys() { return [...stores.keys()] },
    async delete(name) { return stores.delete(name) },
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map())
      const store = stores.get(name)
      return {
        async match(req) { return store.get(key(req))?.clone() },
        async put(req, res) { store.set(key(req), res.clone()) },
        async keys() { return [...store.keys()].map(url => new Request(url)) }
      }
    }
  }
  const self = {
    location: {href: base + 'sw.js?release=' + release},
    addEventListener(type, fn) { handlers[type] = fn },
    clients: {matchAll: async () => state.clients, claim: async () => { state.claimed++ }},
    skipWaiting: async () => { state.skipped++ }
  }
  const context = vm.createContext({self, caches, URL, Request, Response, AbortController,
    setTimeout, clearTimeout, console: {warn() {}},
    fetch: async req => {
      const url = new URL(req.url)
      requests.push(req)
      if (state.offline) throw new TypeError('offline')
      if (url.pathname.endsWith('/release.txt')) {
        state.probes = (state.probes || 0) + 1
        return new Response(state.change && state.probes > 1 ? next : state.release)
      }
      const file = decodeURIComponent(url.pathname.slice('/vagabond/'.length))
      if (state.missing === file || !fs.existsSync(path.join(root, file))) return new Response('', {status: 404})
      if (file === 'index.html') return new Response(fs.readFileSync(path.join(root, file), 'utf8'))
      if (file === 'content/levels/index.json') return new Response(fs.readFileSync(path.join(root, file), 'utf8'))
      return new Response('current:' + file)
    }
  })
  vm.runInContext(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), context)
  async function event(type, props = {}) {
    let result
    handlers[type]({...props, waitUntil(p) { result = p }, respondWith(p) { result = p }})
    return result
  }
  return {state, caches, requests, event, context}
}

function page(current, deployed, online = true) {
  const state = {reloads: 0, registrations: [], probes: [], events: {}}
  const controller = current ? {scriptURL: base + 'sw.js?release=' + current} : null
  const sw = {
    controller,
    addEventListener() {},
    removeEventListener() {},
    async register(url, options) {
      state.registrations.push({url, options})
      const candidate = {scriptURL: url, postMessage() { sw.controller = candidate }}
      return {waiting: candidate, active: controller, installing: null}
    }
  }
  const window = {addEventListener(type, fn) { state.events[type] = fn }}
  const document = {visibilityState: 'visible', addEventListener(type, fn) { state.events[type] = fn }}
  let now = 100000
  vm.runInNewContext(fs.readFileSync(path.join(root, 'src/pwaUpdates.js'), 'utf8'), {
    window, document, navigator: {serviceWorker: sw, onLine: online},
    location: {href: base, reload() { state.reloads++ }},
    URL, AbortController, Math, console, Date: {now: () => now},
    setTimeout: (fn, ms) => setTimeout(fn, ms === 250 ? 0 : ms),
    clearTimeout, fetch: async (url, options) => {
      state.probes.push({url: String(url), options})
      return new Response(deployed || '')
    }
  })
  return {api: window.VagabondUpdates, state, advance: () => { now += 61000 }}
}

;(async () => {
  const w = worker()
  const prior = await w.caches.open(old)
  await prior.put(base + 'index.html', new Response('old shell'))
  await prior.put(base + 'img/old.png', new Response('old media'))
  await w.event('install')
  const current = await w.caches.open('vagabond-' + release + '-precache')
  assert.match(await (await current.match(base + 'index.html')).text(), /pwaUpdates/)
  const levelCatalog = JSON.parse(fs.readFileSync(path.join(root, 'content/levels/index.json'), 'utf8'))
  for (const file of ['src/wrestler.js', 'src/monsterStatuses.js', 'src/playerStatus.js',
    'src/rareFlee.js', 'src/pwaUpdates.js', 'src/spellScrolls.js', 'content/artifact_nouns.json',
    'content/races.json', 'content/player_visuals.json', 'content/loot_tables.json',
    'content/levels/index.json', 'content/levels/symbols.json',
    fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/href="(css\/style\.css[^"]*)"/)[1]]) {
    assert.ok(await current.match(base + file), file + ' required offline')
  }
  const lazyLevel = 'content/levels/' + levelCatalog.levels[0].file
  assert.equal(await current.match(base + lazyLevel), undefined,
    'level documents are not precached')
  assert.ok(await current.match(base + 'img/icons/scroll-blink.svg'), 'spell scroll icon available offline')
  assert.equal(w.state.skipped, 0, 'installation must not force activation')
  assert.ok(w.requests.every(req => req.cache === 'no-store' &&
    new URL(req.url).searchParams.has('__vgb_release')))
  w.state.clients = [{url: base}, {url: base + 'index.html'}]
  await w.event('message', {data: {type:'VAGABOND_ACTIVATE'}})
  assert.equal(w.state.skipped, 0, 'do not interrupt another tab')
  w.state.clients.pop()
  await w.event('message', {data: {type:'VAGABOND_ACTIVATE'}})
  assert.equal(w.state.skipped, 1)
  await w.event('activate')
  assert.equal(w.state.claimed, 1)
  const lazyResponse = await w.event('fetch', {request: new Request(base + lazyLevel)})
  assert.equal(await lazyResponse.text(), 'current:' + lazyLevel)
  assert.ok(await (await w.caches.open('vagabond-' + release + '-runtime')).match(base + lazyLevel),
    'the chosen level document is cached on first use')
  w.state.offline = true
  const navigation = {method:'GET', url:base, mode:'navigate'}
  assert.match(await (await w.event('fetch', {request:navigation})).text(), /pwaUpdates/)
  assert.equal(await (await w.event('fetch', {request:new Request(base + 'content/races.json')})).text(), 'current:content/races.json')
  assert.equal(await (await w.event('fetch', {request:new Request(base + lazyLevel)})).text(),
    'current:' + lazyLevel, 'a previously used level stays available offline')
  const missingLevel = await w.event('fetch', {request:new Request(base + 'content/levels/' +
    levelCatalog.levels[1].file)})
  assert.equal(missingLevel.status, 0, 'unused level documents are not downloaded for offline use')
  assert.equal(await (await w.event('fetch', {request:new Request(base + 'img/old.png')})).text(), 'old media')
  await assert.rejects(w.event('fetch', {request:new Request(base + 'release.txt?unique=1')}), /offline/)
  const broken = worker()
  await broken.caches.open(old)
  broken.state.missing = 'content/races.json'
  await assert.rejects(broken.event('install'), /Required file unavailable/)
  assert.ok((await broken.caches.keys()).includes(old), 'failed installation keeps old release')
  const changing = worker()
  changing.state.change = true
  await assert.rejects(changing.event('install'), /Deployment changed during installation/)
  const upToDate = page(release, release)
  await upToDate.api.beforeStartup()
  assert.equal(upToDate.state.registrations.length, 0)
  assert.equal(upToDate.state.reloads, 0)
  assert.equal(upToDate.state.probes[0].options.cache, 'no-store')
  const noNetwork = page(release, null, false)
  await noNetwork.api.beforeStartup()
  assert.equal(noNetwork.state.probes.length, 0)
  assert.equal(noNetwork.state.registrations.length, 0, 'never downgrade while offline')
  const update = page(release, next)
  let initialized = false
  update.api.beforeStartup().then(() => { initialized = true })
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(update.state.registrations[0].url, base + 'sw.js?release=' + next)
  assert.equal(update.state.reloads, 1, 'new release is applied before old code initializes')
  assert.equal(initialized, false)
  const background = page(release, next)
  background.api.watch(() => false)
  background.advance()
  background.state.events.visibilitychange()
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(background.state.registrations.length, 1)
  assert.equal(background.state.reloads, 0, 'never reload a running game')
  const idle = page(release, next)
  const busy = []
  idle.api.watch(() => true, value => busy.push(value))
  idle.advance()
  idle.state.events.visibilitychange()
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.deepEqual(busy, [true], 'lock untouched selection before applying update')
  assert.equal(idle.state.reloads, 1)
  const edited = page(release, next)
  edited.api.watch(() => true)
  edited.state.events.input()
  edited.advance()
  edited.state.events.visibilitychange()
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(edited.state.reloads, 0, 'do not discard character setup')

  async function versionPage(controller, marker, failFetch = false) {
    const element = {textContent: ''}
    const listeners = {}
    const requests = []
    const sw = {
      controller: controller ? {scriptURL: controller} : null,
      addEventListener(type, fn) { listeners[type] = fn }
    }
    const sandbox = {
      document: {getElementById(id) { return id === 'gameBuildVersion' ? element : null }},
      navigator: {serviceWorker: sw},
      location: {href: base},
      URL, Math, Date,
      fetch: async (url, options) => {
        requests.push({url: String(url), options})
        if (failFetch) throw new Error('offline')
        return {ok: true, text: async () => marker}
      }
    }
    sandbox.self = sandbox
    vm.runInNewContext(fs.readFileSync(path.join(root, 'src/version.js'), 'utf8'), sandbox)
    const settle = () => new Promise(resolve => setTimeout(resolve, 0))
    return {sandbox, element, sw, listeners, requests, settle}
  }

  const controlled = await versionPage(base + 'sw.js?release=' + release, '')
  assert.equal(controlled.element.textContent, '| Version: aaaaaaa')
  assert.equal(controlled.sandbox.VAGABOND_BUILD_VERSION, 'aaaaaaa')
  assert.equal(controlled.requests.length, 0, 'controlled page does not probe the marker')

  const bypassed = await versionPage(null, release + '\n')
  assert.equal(bypassed.element.textContent, '| Version: unknown')
  await bypassed.settle()
  assert.equal(bypassed.element.textContent, '| Version: aaaaaaa', 'uncontrolled page uses deployed marker')
  assert.ok(bypassed.requests[0].url.includes('release.txt'))
  assert.ok(bypassed.requests[0].url.includes('__vgb_probe'))
  assert.equal(bypassed.requests[0].options.cache, 'no-store')

  const local = await versionPage(null, '---\nlayout: null\n---\n{{ site.github.build_revision }}\n')
  await local.settle()
  assert.equal(local.element.textContent, '| Version: unknown', 'unrendered local marker stays unknown')

  const slow = await versionPage(null, '', true)
  await slow.settle()
  assert.equal(slow.element.textContent, '| Version: unknown')
  slow.sw.controller = {scriptURL: base + 'sw.js?release=' + next}
  slow.listeners.controllerchange()
  assert.equal(slow.element.textContent, '| Version: bbbbbbb', 'late worker takeover updates the build')

  console.log('PASS PWA worker: complete offline shell, fresh release probes, guarded activation, offline fallback, failed deployment and build display')
})().catch(err => { console.error(err); process.exitCode = 1 })
