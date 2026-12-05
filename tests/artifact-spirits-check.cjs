'use strict'
const fs=require('node:fs')
const {run,context}=require('./helpers/node-game-runtime.cjs')
context.spiritsFixture=require('./saves/Tester_start.json')
;(async()=>{
  await run('loadContent()');run('log=()=>{};sideMini.getClientRects=()=>[]')
  run(fs.readFileSync(require.resolve('./helpers/spirits-checks.js'),'utf8'))
  await run('spiritsChecks(spiritsFixture)')
  console.log('PASS Spirits: domain union, racial bonuses, Fear/Ethereal, protected remains, blessing lifecycle, Soul Sacrifice, Time Shift, Soul Link, Command, Soul Vessel lifecycle and powers, save and replay')
})().catch(err=>{console.error(err);process.exitCode=1})
