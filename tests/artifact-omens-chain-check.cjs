'use strict'
const fs=require('node:fs')
const {run,context}=require('./helpers/node-game-runtime.cjs')
context.omensFixture=require('./saves/Tester_start.json')
;(async()=>{
  await run('loadContent()');run('log=()=>{};sideMini.getClientRects=()=>[]')
  run(fs.readFileSync(require.resolve('./helpers/omens-chain-checks.js'),'utf8'))
  await run('omensChainChecks(omensFixture)')
  console.log('PASS Chain of Fate: proc order, action scope, GRACE, cross-domain effects, save and replay')
})().catch(err=>{console.error(err);process.exitCode=1})
