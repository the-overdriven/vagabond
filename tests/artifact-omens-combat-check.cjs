'use strict'
const fs=require('node:fs')
const {run,context}=require('./helpers/node-game-runtime.cjs')
context.omensFixture=require('./saves/Tester_start.json')
;(async()=>{
  await run('loadContent()');run('log=()=>{};sideMini.getClientRects=()=>[]')
  run(fs.readFileSync(require.resolve('./helpers/omens-combat-checks.js'),'utf8'))
  await run('omensCombatChecks(omensFixture)')
  console.log('PASS Omens combat: melee, bows, concealment, marks, save and replay')
})().catch(err=>{console.error(err);process.exitCode=1})
