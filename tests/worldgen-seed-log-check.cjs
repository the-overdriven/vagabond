const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const root=path.resolve(__dirname,'..')
// Exercise global browser buffering and terminal forwarding without a browser.
let before,after,listen,taskArgs;const commandLog=[]
const support={beforeEach:fn=>before=fn,afterEach:fn=>after=fn,Cypress:{spec:{relative:'tests/e2e/example.cy.js'},on:(name,fn)=>{assert.equal(name,'window:before:load');listen=fn},log:entry=>commandLog.push(entry)},cy:{task:(name,data)=>{assert.equal(name,'logWorldGenerationSeeds');taskArgs=data;return null}}}
vm.runInNewContext(fs.readFileSync(path.join(root,'tests/support/e2e.js'),'utf8'),support)
before();const listeners={};const browser={HTMLMediaElement:{prototype:{play(){throw Error('audio played')}}},
  AudioContext:class{},webkitAudioContext:class{},addEventListener:(name,fn)=>listeners[name]=fn}
listen(browser)
assert.equal(typeof browser.HTMLMediaElement.prototype.play().then,'function')
assert.equal(browser.AudioContext,undefined);assert.equal(browser.webkitAudioContext,undefined)
listeners['vagabond:world-generation']({detail:{seed:-1,width:184,height:184,traits:['hollow_world']}})
listeners['vagabond:world-generation-rejection']({detail:{message:'discarded first layout'}})
listeners['vagabond:world-generation']({detail:{seed:12345,width:184,height:184,traits:['hollow_world']}})
listeners['vagabond:world-generation-rejection']({detail:{message:'no safe supply positions'}})
listeners['vagabond:world-generation-failure']({detail:{message:'expected failure',stack:'Error: expected failure\n at generateNewWorld'}})
after.call({currentTest:{fullTitle:()=> 'startup fails',state:'failed'}})
assert.deepEqual(Array.from(taskArgs.generations,g=>g.seed),[-1,12345]);assert.equal(taskArgs.state,'failed');assert.equal(commandLog.length,2)
assert.equal(taskArgs.generations[0].rejections[0],'discarded first layout')
assert.equal(taskArgs.generations[0].error,undefined)
assert.equal(taskArgs.generations[1].rejections[0],'no safe supply positions')
assert.equal(taskArgs.generations[1].error.message,'expected failure')
assert.match(taskArgs.generations[1].error.stack,/generateNewWorld/)
before();taskArgs=null;listeners['vagabond:world-generation-failure']({detail:{message:'stale',stack:''}});after.call({});assert.equal(taskArgs,null,'tests without generation do not repeat old seeds')
// Exercise the actual config task and verify its output is useful in CI.
const output=[];let config,tasks,launch
vm.runInNewContext(fs.readFileSync(path.join(root,'cypress.config.js'),'utf8'),{require:name=>{assert.equal(name,'cypress');return {defineConfig:c=>{config=c;return c}}},module:{exports:{}},console:{log:s=>output.push(s)}})
config.e2e.setupNodeEvents((name,handlers)=>{
 if(name==='task')tasks=handlers
 else if(name==='before:browser:launch')launch=handlers
 else throw Error(`unexpected Cypress event: ${name}`)
})
const launchOptions={args:[]}
assert.equal(launch({family:'chromium',name:'chrome'},launchOptions),launchOptions)
assert(launchOptions.args.includes('--mute-audio'))
const electronOptions={args:[]}
assert.equal(launch({family:'chromium',name:'electron'},electronOptions),electronOptions)
assert.equal(electronOptions.args.length,0)
assert.equal(tasks.logWorldGenerationSeeds({spec:'example.cy.js',test:'startup',state:'failed',generations:[{seed:12345,width:184,height:184,traits:[],rejections:['no safe supply positions'],error:{message:'expected failure',stack:'Error: expected failure'}}]}),null)
assert(output[0].includes('[worldgen]')&&output[0].includes('"seed":12345')&&output[0].includes('"state":"failed"')&&output[0].includes('no safe supply positions')&&output[0].includes('expected failure'))
// Exercise the real game entry point with image preparation forced to fail.
const {run,context}=require('./helpers/node-game-runtime.cjs')
;(async()=>{
 await run('loadContent()')
 const events=[];context.Cypress={};context.CustomEvent=class{constructor(type,options){this.type=type;this.detail=options.detail}};context.dispatchEvent=e=>events.push(e)
 const beforeRng=run('rngState');run("WORLD_SEED=-12345;CaveSilhouettes.prepare=async()=>{throw Error('expected preparation failure')}")
 await assert.rejects(run('generateNewWorld()'),/expected preparation failure/)
 assert.equal(events.length,2);assert.equal(events[0].detail.seed,-12345);assert.equal(run('rngState'),beforeRng)
 assert.equal(events[1].type,'vagabond:world-generation-failure');assert.equal(events[1].detail.message,'expected preparation failure');assert.match(events[1].detail.stack,/expected preparation failure/)
 run("reportWorldGenerationRejection('rejected layout')")
 assert.equal(events[2].type,'vagabond:world-generation-rejection');assert.equal(events[2].detail.message,'rejected layout')
 context.Cypress=undefined
 await assert.rejects(run('generateNewWorld()'),/expected preparation failure/)
 assert.equal(events.length,3,'normal gameplay emits no diagnostic events')
 console.log('PASS seed captured before failure, unchanged RNG, multiple seeds, failed-test CI output, buffer reset, no gameplay notification')
})().catch(e=>{console.error(e);process.exitCode=1})
