const fs = require('node:fs')
const path = require('node:path')
const {run, context} = require('./helpers/node-game-runtime.cjs')

async function main() {
  await run('loadContent()')
  context.fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'saves/Tester_start.json'), 'utf8'))
  run('loadGameFromObject(fixture, {isReplayInit: true})')
  run(fs.readFileSync(path.join(__dirname, 'helpers/day-night-checks.js'), 'utf8'))
  await run('dayNightChecks()')
  run('loadGameFromObject(fixture, {isReplayInit: true})')
  await run('surfaceNightCatchupChecks()')
  console.log('PASS day/night clock, sight, balancing, dormancy, flight, sleep, save restoration and historical catch-up')
}

main().catch(error => { console.error(error.stack); process.exitCode = 1 })
