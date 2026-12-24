// node tests/xp-curve-check.cjs
const assert = require('node:assert/strict')
const {run} = require('./helpers/node-game-runtime.cjs')

;(async () => {
  await run('loadContent()')
  const table = JSON.parse(JSON.stringify(run('XP_TO_NEXT')))
  assert.deepEqual(table, [60,120,144,250,414,580,828,1076,2070,2484,3240,3888,5832,7776])
  for (let index = 1; index < table.length; index++)
    assert.ok(table[index] > table[index - 1], 'thresholds must strictly increase at index ' + index)
  const old = [360,504,720,936,1800,2160,3600,4320,6480,8640]
  for (let level = 5; level <= 10; level++) {
    const previous = old[level - 5]
    assert.equal(table[level - 1], Math.round(previous * 1.15), 'level ' + level + ' is 15% slower')
  }
  for (let level = 11; level <= 14; level++) {
    const previous = old[level - 5]
    assert.equal(table[level - 1], Math.round(previous * 0.9), 'level ' + level + ' is 10% faster than before')
    assert.ok(table[level - 1] < previous, 'level ' + level + ' must cost less XP than originally')
  }
  for (const level of [15, 16, 20, 30]) {
    const before = Math.round(Math.round(1920 * Math.pow(level / 14, 2.2)) * 4.5)
    const expected = Math.round(Math.round(1920 * 0.9 * Math.pow(level / 14, 2.2)) * 4.5)
    assert.equal(run('xpToNext(' + level + ')'), expected,
      'level ' + level + ' onward keeps the 10% reduction')
    assert.ok(expected < before, 'level ' + level + ' onward is slightly cheaper')
    if (level === 15) assert.ok(expected > table.at(-1),
      'the open-ended curve starts above the level 14 -> 15 threshold')
  }
  console.log('PASS XP curve: levels 5-10 +15%, level 11+ -10% from original, strictly increasing thresholds')
})().catch(error => { console.error(error.stack); process.exitCode = 1 })
