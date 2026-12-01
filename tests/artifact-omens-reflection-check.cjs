'use strict'
const fs=require('node:fs')
const {run,context}=require('./helpers/node-game-runtime.cjs')
context.omensFixture=require('./saves/Tester_start.json')
;(async()=>{
  await run('loadContent()');run('log=()=>{};sideMini.getClientRects=()=>[]')
  run(fs.readFileSync(require.resolve('./helpers/omens-reflection-checks.js'),'utf8'))
  await run('omensReflectionChecks(omensFixture)')
  console.log('PASS Cursed Reflection: seven statuses, immunity, root, HP cap, save and replay')
})().catch(err=>{console.error(err);process.exitCode=1})
