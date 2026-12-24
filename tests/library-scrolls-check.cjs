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
  console.log('PASS library scrolls: 90% first, 50% second, 25% third, each with its own kind roll')
})().catch(error => { console.error(error.stack); process.exitCode = 1 })
