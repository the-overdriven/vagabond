'use strict'
const assert = require('node:assert/strict')
const {run,context}=require('./helpers/node-game-runtime.cjs')
context.fixture=require('./saves/Tester_start.json')

;(async()=>{
  await run('loadContent()')
  run(`loadGameFromObject(structuredClone(fixture),{isReplayInit:true});
    replayAnimationsDisabled=true;log=()=>{};renderInventory=()=>{};
    currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;
    player.hp=player.maxHp=1000;player.equip={weapon:null,armor:null,shield:null,blackkey:null};
    player.inventory=[];groundItems=[];enemies=[];npcs=[];occupied=new Set();
    map[40][40]='grass';grasslandTrees.delete(keyXY(40,40));
    enemyTurn=()=>{turnCount++};npcTurn=()=>{};
    player.inventory=[createItem('waspWax',{count:3})];
    startReplayRecording();globalThis.initialTurn=turnCount`)
  assert.deepEqual(JSON.parse(run("JSON.stringify(Object.keys(ITEM_DEFINITIONS).filter(k=>ITEM_DEFINITIONS[k].droppable===false).sort())")),
    ['bigbell','dwarvenTradeLedger','wayfaringscroll','wheelbarrow'])
  run('dropInventoryItem(0);dropInventoryItem(0)')
  assert.equal(run('player.inventory[0].count'),1)
  assert.equal(run('groundItems[0].kind'),'droppeditem')
  assert.equal(run('groundItems[0].item.count'),2)
  assert.equal(run('groundItems.length'),1)
  assert.equal(run('JSON.parse(JSON.stringify(groundItems))[0].item.count'),2)
  run('lootSkeletonOrForage()')
  assert.equal(run('groundItems.length'),0)
  assert.equal(run('player.inventory[0].count'),3)
  assert.equal(run('turnCount-initialTurn'),3)
  assert.deepEqual(JSON.parse(run('JSON.stringify(replayData.actions.map(a=>a.action||a.type))')),['dropItem','dropItem','forage'])
  // Artifacts are transferred without rerolling, revealing, or replacing IDs.
  run(`globalThis.art={...makeArtifactTrinket('Spoon',ARTIFACT_EFFECTS[0],0,'mischief'),identified:false};
    player.inventory=[art];ensureReplayItemIds();globalThis.original=JSON.stringify(art);dropInventoryItem(0)`)
  assert.equal(run('player.inventory.length'),0)
  assert.equal(run('JSON.stringify(groundItems[0].item)'),run('original'))
  run('lootSkeletonOrForage()')
  assert.equal(run('JSON.stringify(player.inventory[0])'),run('original'))
  run("player.inventory=[createItem('blackkey')];player.equip.blackkey=player.inventory[0];dropInventoryItem(0)")
  assert.equal(run('player.equip.blackkey'),null)
  assert.equal(run('groundItems[0].item.kind'),'blackkey')
  run(`player.inventory=['bigbell','wheelbarrow','wayfaringscroll','dwarvenTradeLedger'].map(k=>createItem(k));
    groundItems=[];globalThis.before=turnCount;
    for(let i=0;i<player.inventory.length;i++)dropInventoryItem(i)`)
  assert.equal(run('turnCount'),run('before'))
  assert.equal(run('groundItems.length'),0)
  assert.equal(run("canDropInventoryItem({kind:'waspWax',name:'Wasp Wax',droppable:false})"),false)
  run("player.inventory=[createItem('herb')];groundItems=[{kind:'chest',x:40,y:40,level:0,levelKind:'surface'}];dropInventoryItem(0)")
  assert.equal(run('turnCount'),run('before'))
  assert.equal(run('player.inventory.length'),1)
  // Separate full and empty containers never merge at the same location.
  run(`groundItems=[];player.inventory=[createItem('waterskin',{liquid:'ale',portions:2}),createItem('waterskin')];
    ensureReplayItemIds();globalThis.filled=JSON.stringify(player.inventory[0]);dropInventoryItem(0);
    globalThis.dropTurn=turnCount;dropInventoryItem(0)`)
  assert.equal(run('turnCount'),run('dropTurn'))
  assert.equal(run('groundItems.length'),1)
  run('lootSkeletonOrForage()')
  assert.equal(run('player.inventory.length'),2)
  assert.equal(run('JSON.stringify(player.inventory[1])'),run('filled'))
  console.log('PASS actual inventory ground-drop, pickup, serialization, item restrictions and occupied-tile rules')
})().catch(e=>{console.error(e);process.exitCode=1})
