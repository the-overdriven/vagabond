// node tests/library-scrolls-check.cjs
const assert = require('node:assert/strict')
const {run} = require('./helpers/node-game-runtime.cjs')

;(async () => {
  await run('loadContent()')
  const cfg = run('WORLD_GEN_CONFIG.dungeons.dwarvenRuins.loot.libraryScrolls')
  assert.equal(cfg.secondScrollChance, 0.5)
  assert.equal(cfg.thirdScrollChance, 0.25)

  const results = JSON.parse(JSON.stringify(run(`(() => {
    const savedRng = rng
    const lib = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.loot.libraryScrolls
    const rolls = values => {
      let index = 0
      rng = () => values[index++] ?? .5
      return SpellScrolls.libraryScrollKinds(lib).map(kind => kind === 'idscroll' ? 'id' : 'spell')
    }
    try {
      return {
        none: rolls([.99]),
        one: rolls([.5,.5,.5,.5]),
        two: rolls([.5,.5,.5,.49,.5,.5,.25]),
        three: rolls([.5,.5,.5,.49,.5,.5,.24,.5,.5]),
        identifiedExtras: rolls([.5,.04,.49,.04,.24,.04])
      }
    } finally { rng = savedRng }
  })()`)))
  assert.deepEqual(results.none, [], 'a failed library roll places no scroll')
  assert.deepEqual(results.one, ['spell'], 'a failed second-scroll roll stops at one')
  assert.deepEqual(results.two, ['spell','spell'], 'the 50% second scroll can appear without a third')
  assert.deepEqual(results.three, ['spell','spell','spell'], '50% then 25% can place three scrolls')
  assert.deepEqual(results.identifiedExtras, ['id','id','id'], 'Identification applies to each scroll independently')

  const weight = JSON.parse(JSON.stringify(run(`(() => {
    const lib = {...WORLD_GEN_CONFIG.dungeons.dwarvenRuins.loot.libraryScrolls, identificationChance: 0}
    const geo = new Set(ARTIFACT_ABILITIES.domains.geomancy.map(id =>
      'scrollOf' + id.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join('')))
    const counts = {}
    const savedState = rngState
    try {
      rngState = 123456789
      for (let i = 0; i < 200000; i++) {
        const kind = SpellScrolls.libraryScrollKind(lib)
        counts[kind] = (counts[kind] || 0) + 1
      }
    } finally { rngState = savedState }
    const kinds = Object.keys(counts)
    const geoKinds = kinds.filter(kind => geo.has(kind))
    const otherKinds = kinds.filter(kind => !geo.has(kind))
    const average = list => list.reduce((sum, kind) => sum + counts[kind], 0) / list.length
    return {geoKinds: geoKinds.length, otherKinds: otherKinds.length,
      ratio: average(geoKinds) / average(otherKinds)}
  })()`)))
  assert.equal(weight.geoKinds, 7, 'all seven Geomancy spell scrolls are in the library pool')
  assert.equal(weight.otherKinds, 30, 'the other scroll kinds remain in the library pool')
  assert.ok(Math.abs(weight.ratio - 1.5) < 0.06, 'each Geomancy scroll is rolled 1.5x as often as other scrolls')
  console.log('PASS library scrolls: 90% first, 50% second, 25% third, each with its own kind roll; Geomancy rolls 1.5x as often')
})().catch(error => { console.error(error.stack); process.exitCode = 1 })
