'use strict'
const fs=require('node:fs')
const {run,context}=require('./helpers/node-game-runtime.cjs')
context.omensFixture=require('./saves/Tester_start.json')
;(async()=>{
  await run('loadContent()');run('log=()=>{};sideMini.getClientRects=()=>[]')
  run(fs.readFileSync(require.resolve('./helpers/omens-intervention-checks.js'),'utf8'))
  await run('omensInterventionChecks(omensFixture)')
  console.log('PASS Divine Intervention: fatal-hit priority, retry, scrolls, HP buffer, cooldown, save and replay')
})().catch(err=>{console.error(err);process.exitCode=1})
