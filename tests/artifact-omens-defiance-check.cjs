'use strict'
const fs=require('node:fs')
const {run,context}=require('./helpers/node-game-runtime.cjs')
context.omensFixture=require('./saves/Tester_start.json')
;(async()=>{
  await run('loadContent()');run('log=()=>{};sideMini.getClientRects=()=>[]')
  run(fs.readFileSync(require.resolve('./helpers/omens-defiance-checks.js'),'utf8'))
  await run('omensDefianceChecks(omensFixture)')
  console.log('PASS Defiance: real HP thresholds, GRACE, projectiles, duration, save and replay')
})().catch(err=>{console.error(err);process.exitCode=1})
