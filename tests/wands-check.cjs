const assert = require('node:assert/strict')
const fs = require('node:fs')
const {test} = require('node:test')
const {run, context} = require('./helpers/node-game-runtime.cjs')

const fixture = JSON.parse(fs.readFileSync('tests/saves/Tester_start.json', 'utf8'))
context.wandFixture = fixture
const plain = value => JSON.parse(JSON.stringify(value))

async function setup() {
  await run('loadContent()')
  run(`loadGameFromObject(structuredClone(wandFixture),{isReplayInit:true})
    replayPlaying=false;replayRecording=false;replaySimulationMode=false;replayAnimationsDisabled=true
    replayData=null;activeReplay=null;replayRngIndex=0
    currentZ=0;currentCave=-1;map=surfaceMap;spawnPoint={x:110,y:110}
    player.x=40;player.y=40;player.lvl=1;player.godMode=false;player.invisibleTurns=0
    player.equip={weapon:null,shield:null,armor:null}
    log=()=>{}
    enemies=[];groundItems=[];npcs=[];occupied=new Set()
    for(let y=30;y<=50;y++)for(let x=30;x<=50;x++){
      map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));discovered[y][x]=true
    }
    player.inventory=[];player.hp=200;player.maxHp=200;turnCount=0
    deathTransition=null;attackAnim=null;cameraAnimating=false
    invOpen=false;tradeOpen=false;mapOpen=false;npcMenuOpen=false;raceOpen=false
    player.berserkTurns=0;player.rootTurns=0;player.slowTurns=0;player.weakenTurns=0
    player.omens=ArtifactOmens.freshState();player.wayfaring=ArtifactWayfaring.freshState()
    ArtifactCunning.reset();ArtifactGeomancy.resetWorld()
    ArtifactProfanum.restore(null);ArtifactProfanum.restoreGrease(null)
  `)
}

function findCharacter(kind, spellId) {
  const id = run(`(() => {
    for (let i = 0; i < 200000; i++) {
      player.characterId = 'wands-${spellId}-' + i
      if (Wands.spellFor('${kind}') === '${spellId}') return player.characterId
    }
    return null
  })()`)
  assert.ok(id, 'find a deterministic character id for ' + spellId)
  return id
}

function savedState() {
  return JSON.parse(JSON.stringify(run('buildSaveObject()')))
}

async function replaySaved(saved) {
  const savedLiteral = JSON.stringify(saved)
  return run(`(async () => {
    const saved = ${savedLiteral}
    const record = structuredClone(saved.replay)
    const summary = list => (list || []).map(e => ({id:e.id,hp:e.hp,x:e.x,y:e.y,
      slow:e.artifactSlowUntilTurn || 0}))
      .sort((a,b) => String(a.id).localeCompare(String(b.id)))
    const expected = JSON.stringify({
      inventory: structuredClone(saved.player.inventory),
      omens: structuredClone(saved.player.omens),
      turnCount: saved.turnCount,
      enemyState: summary(saved.enemies)
    })
    loadGameFromObject(record.initialState,{isReplayInit:true})
    replayPlaying=false;replayRecording=false;replaySimulationMode=false;replayAnimationsDisabled=true
    activeReplay=record;replayPlaying=true;replaySimulationMode=true;replayRecording=false;replayRngIndex=0
    try {
      for (const action of record.actions) await runReplayAction(action)
      return {
        same:JSON.stringify({inventory:player.inventory,omens:player.omens,
          turnCount,enemyState:summary(enemies)})===expected,
        allRngUsed:replayRngIndex===record.rng.length,
        actions:record.actions.map(action=>({type:action.type,action:action.action,spellKind:action.spellKind}))
      }
    } finally {
      activeReplay=null;replayPlaying=false;replaySimulationMode=false
    }
  })()`)
}

function addGoblin(x, y, hp = 100, extra = {}) {
  return run(`(() => {
    const template=ENEMY_TEMPLATE_BY_NAME.Goblin
    return addEnemy({...template,name:'Goblin',baseName:'Goblin',level:0,levelKind:'surface',
      caveIndex:-1,x:${x},y:${y},homeX:${x},homeY:${y},homeTileType:'grass',
      alive:true,hp:${hp},maxHp:${hp},abilities:[],equipment:null,aware:true,tier:1,
      ...${JSON.stringify(extra)}})
  })()`)
}

function stopTurns() {
  run(`window.savedEnemyTurn=enemyTurn;window.savedNpcTurn=npcTurn
    window.savedRng=rng;enemyTurn=()=>{turnCount++};npcTurn=()=>{}`)
}

function restoreTurns() {
  run(`enemyTurn=savedEnemyTurn;npcTurn=savedNpcTurn;rng=savedRng;fireballAim=null`)
}

function armWand(kind, spellId, uses = 2) {
  const character = findCharacter(kind, spellId)
  run(`player.characterId=${JSON.stringify(character)}
    addInventoryItem('${kind}',{uses:${uses}})`)
}

test('assigns five distinct spells from a pool of at least ten and rerolls per game', async () => {
  await run('loadContent()')
  const result = run(`(() => {
    const kinds=Wands.kinds(),pool=Wands.spellPool(),originalSeed=WORLD_SEED,rows=[]
    for(let i=0;i<80;i++){
      WORLD_SEED=700000+i;player.characterId='identity-'+i
      const assignment=Wands.assignment()
      rows.push(kinds.map(kind=>assignment[kind]))
    }
    WORLD_SEED=12345;player.characterId='same'
    const first=JSON.stringify(Wands.assignment())
    player.characterId='other'
    const second=JSON.stringify(Wands.assignment())
    player.characterId='same'
    const again=JSON.stringify(Wands.assignment())
    WORLD_SEED=originalSeed
    return {kinds,pool,rows,first,second,again,
      featured:pool.filter(id=>WandSpells.has(id)),
      featuredInRows:rows.map(row=>row.filter(id=>WandSpells.has(id)).length)}
  })()`)
  assert.equal(result.kinds.length, 5)
  assert.ok(result.pool.length >= 10)
  assert.ok(result.featured.length > 0)
  assert.ok(result.featuredInRows.every(count => count > 0),
    'every game includes at least one new damage spell')
  assert.ok(result.rows.every(row => row.length === 5 && new Set(row).size === 5 &&
    row.every(id => result.pool.includes(id))))
  assert.ok(new Set(result.rows.map(JSON.stringify)).size > 1)
  assert.equal(result.first, result.again)
  assert.notEqual(result.first, result.second)
})

test('creates unidentified wands with 5-10 uses and hides the spell until identified', async () => {
  await setup()
  const character = findCharacter('gnarledWand', 'borrowed_luck')
  run(`player.characterId=${JSON.stringify(character)}`)
  const result = run(`(() => {
    const wand=addInventoryItem('gnarledWand',{uses:7})
    const many=Array.from({length:40},()=>createItem('rubyWand'))
    const identified=structuredClone(wand);identified.identified=true
    const id=SpellScrolls.power(wand),ability=ARTIFACT_ABILITIES.abilities[id]
    return {
      wand:{...wand,replayId:undefined},name:artifactDisplayName(wand),
      identifiedName:artifactDisplayName(identified),line:itemStatLine(wand),
      description:Wands.description(identified),unidentifiedDescription:Wands.description(wand),
      id,abilityName:ability.name,powerDescription:SpellScrolls.powerDescription(id),
      action:SpellScrolls.actionForItem(wand),scrollAction:SpellScrolls.actionForPower(id),
      isScroll:SpellScrolls.isKind(wand.kind),poolHas:Wands.spellPool().includes(id),
      uses:many.map(item=>item.uses),maxUses:many.map(item=>item.maxUses),
      allUnidentified:many.every(item=>!item.identified),
      publicRecord:OnlineRecordDetails.publicItem(structuredClone(wand)),
      graveyardRecord:Graveyard.snapshotItem(wand,itemStatLine)
    }
  })()`)
  assert.equal(result.wand.identified, false)
  assert.equal(result.wand.uses, 7)
  assert.equal(result.wand.maxUses, 7)
  assert.equal(result.name, 'Unidentified Gnarled Wand')
  assert.ok(!result.name.includes(result.abilityName))
  assert.equal(result.line, 'Uses 7/7')
  assert.equal(result.identifiedName, `Gnarled Wand of ${result.abilityName}`)
  assert.ok(result.description.includes(result.powerDescription))
  assert.ok(result.description.includes('Uses remaining: 7 of 7.'))
  assert.ok(!result.unidentifiedDescription.includes(result.powerDescription))
  assert.ok(result.action && result.action === result.scrollAction)
  assert.equal(result.isScroll, false)
  assert.equal(result.poolHas, true)
  assert.ok(result.uses.every(uses => uses >= 5 && uses <= 10))
  assert.deepEqual(result.uses, result.maxUses)
  assert.equal(result.allUnidentified, true)
  assert.equal(result.publicRecord.kind, 'gnarledWand')
  assert.equal(result.publicRecord.name, 'Unidentified Gnarled Wand')
  assert.equal(result.publicRecord.stat_line, '???')
  assert.ok(!JSON.stringify(result.publicRecord).includes(result.id))
  assert.equal(result.graveyardRecord.kind, 'gnarledWand')
  assert.equal(result.graveyardRecord.name, 'Unidentified Gnarled Wand')
})

test('uses an unidentified wand, identifies it, preserves its state, and replays the action', async () => {
  await setup()
  const character = findCharacter('amethystWand', 'borrowed_luck')
  run(`player.characterId=${JSON.stringify(character)}
    window.wand=addInventoryItem('amethystWand',{uses:2})
    window.wandLogs=[];const baseLog=log;log=(message,tone)=>wandLogs.push(String(message))
    startReplayRecording()`)
  const before = run('turnCount')
  const used = await run('ITEM_ACTION_HANDLERS.useWand(0)')
  assert.equal(used, true)
  const after = plain(run(`({
    turnCount,identified:player.inventory[0]?.identified,uses:player.inventory[0]?.uses,
    maxUses:player.inventory[0]?.maxUses,luck:player.omens.borrowedLuck,
    name:artifactDisplayName(player.inventory[0]),logs:wandLogs,
    action:replayData.actions.at(-1)
  })`))
  assert.equal(after.turnCount, before + 1)
  assert.equal(after.identified, true)
  assert.equal(after.uses, 1)
  assert.equal(after.maxUses, 2)
  assert.ok(after.luck > 0)
  assert.equal(after.name, 'Amethyst Wand of Borrowed Luck')
  assert.ok(after.logs.some(message => message.includes('awakens: Borrowed Luck')))
  assert.equal(after.action.action, 'omensPower')
  assert.equal(after.action.spellKind, 'amethystWand')

  const saved = savedState()
  assert.equal(saved.version, run('SAVE_VERSION'))
  assert.equal(saved.replay.version, run('REPLAY_VERSION'))
  run(`loadGameFromObject(${JSON.stringify(saved)},{isReplayInit:true})
    replayPlaying=false;replayRecording=false;replaySimulationMode=false;replayAnimationsDisabled=true`)
  const restored = plain(run(`({
    identified:player.inventory[0]?.identified,uses:player.inventory[0]?.uses,
    maxUses:player.inventory[0]?.maxUses,luck:player.omens.borrowedLuck,
    name:artifactDisplayName(player.inventory[0])
  })`))
  assert.deepEqual(restored, {
    identified:true,uses:1,maxUses:2,luck:after.luck,
    name:'Amethyst Wand of Borrowed Luck'
  })
  const replay = plain(await replaySaved(saved))
  assert.equal(replay.same, true)
  assert.equal(replay.allRngUsed, true)
  assert.deepEqual(replay.actions, [{type:'useItem',action:'omensPower',spellKind:'amethystWand'}])

  run(`loadGameFromObject(${JSON.stringify(saved)},{isReplayInit:true})
    replayPlaying=false;replayRecording=false;replaySimulationMode=false;replayAnimationsDisabled=true
    player.inventory[0].uses=1;player.omens.borrowedLuck=0
    window.wandLogs=[];log=(message)=>wandLogs.push(String(message))`)
  assert.equal(await run('ITEM_ACTION_HANDLERS.useWand(0)'), true)
  assert.equal(run('player.inventory.length'), 0)
  assert.ok(run('wandLogs.some(message=>message.includes("last charge"))'))
})

test('identifies a wand with a scroll without spending a use, and replays identification', async () => {
  await setup()
  const character = findCharacter('rubyWand', 'false_alarm')
  run(`player.characterId=${JSON.stringify(character)}
    addInventoryItem('idscroll',{count:2})
    window.wand=addInventoryItem('rubyWand',{uses:5})
    window.wandLogs=[];log=(message)=>wandLogs.push(String(message))
    startReplayRecording()`)
  const result = plain(await run(`(async()=>{
    const ok=await ITEM_ACTION_HANDLERS.identifyWand(1)
    return {ok,identified:wand.identified,uses:wand.uses,scrolls:
      player.inventory.filter(item=>item.kind==='idscroll').map(item=>item.count),
      name:artifactDisplayName(wand),logs:wandLogs,turnCount,
      action:replayData.actions.at(-1)}
  })()`))
  assert.equal(result.ok, true)
  assert.equal(result.identified, true)
  assert.equal(result.uses, 5)
  assert.deepEqual(result.scrolls, [1])
  assert.equal(result.name, 'Ruby Wand of False Alarm')
  assert.ok(result.logs.some(message => message.includes('wand of False Alarm')))
  assert.equal(result.turnCount, 1)
  assert.equal(result.action.action, 'identifyWand')
  assert.equal(result.action.spellKind, undefined)

  const saved = savedState()
  const replay = plain(await replaySaved(saved))
  assert.equal(replay.same, true)
  assert.equal(replay.allRngUsed, true)
  assert.deepEqual(replay.actions, [{type:'useItem',action:'identifyWand'}])

  await setup()
  run(`window.wand=addInventoryItem('gnarledWand',{uses:5})
    window.wandLogs=[];log=(message)=>wandLogs.push(String(message))
    startReplayRecording()`)
  const blocked = plain(await run(`(async()=>{
    const ok=await ITEM_ACTION_HANDLERS.identifyWand(0)
    return {ok,identified:wand.identified,turnCount,actions:replayData.actions.length,
      logs:wandLogs.slice()}
  })()`))
  assert.equal(blocked.ok, false)
  assert.equal(blocked.identified, false)
  assert.equal(blocked.turnCount, 0)
  assert.equal(blocked.actions, 0)
  assert.ok(blocked.logs.some(message => message.includes('Scroll of Identification')))
})

test('only spellcasting monsters roll a caster wand drop, for both award paths', async () => {
  await setup()
  const result = plain(run(`(() => {
    const caster={name:'Test Caster',baseName:'Test Caster',tier:4,humanoid:false,
      abilities:['deathBolt'],x:player.x+5,y:player.y,level:0,levelKind:'surface',caveIndex:-1}
    const summoner={...caster,name:'Test Summoner',abilities:['summon']}
    const oldRng=rng
    try {
      rng=()=>0
      player.inventory=[]
      lootFromEnemy(caster,false,false)
      const awarded=player.inventory.filter(item=>Wands.isKind(item.kind))
      player.inventory=[]
      lootFromEnemy(summoner,false,false)
      const excluded=player.inventory.filter(item=>Wands.isKind(item.kind))
      player.inventory=[];groundItems=[]
      lootFromEnemy(caster,true,false)
      const ground=groundItems.filter(entry=>entry.kind==='droppeditem' &&
        Wands.isKind(entry.item?.kind))
      return {
        awarded:awarded.map(item=>({kind:item.kind,identified:item.identified,
          uses:item.uses,maxUses:item.maxUses})),
        excluded:excluded.length,
        ground:ground.map(entry=>({kind:entry.item.kind,identified:entry.item.identified})),
        lich:Wands.isCaster(ENEMY_TEMPLATE_BY_NAME.Lich),
        wyrdhag:Wands.isCaster(ENEMY_TEMPLATE_BY_NAME.Wyrdhag),
        wolf:Wands.isCaster(ENEMY_TEMPLATE_BY_NAME.Wolf),
        serpentQueen:Wands.isCaster(ENEMY_TEMPLATE_BY_NAME['Serpent Queen']),
        chance:Wands.casterDropChance()
      }
    } finally {rng=oldRng}
  })()`))
  assert.equal(result.chance, 0.15)
  assert.equal(result.awarded.length, 1)
  assert.equal(result.awarded[0].kind, 'gnarledWand')
  assert.equal(result.awarded[0].identified, false)
  assert.equal(result.awarded[0].uses, 5)
  assert.equal(result.awarded[0].maxUses, 5)
  assert.equal(result.excluded, 0)
  assert.deepEqual(result.ground, [{kind:'gnarledWand',identified:false}])
  assert.equal(result.lich, true)
  assert.equal(result.wyrdhag, true)
  assert.equal(result.wolf, false)
  assert.equal(result.serpentQueen, false)
})

test('marks ordinary chests, places three loose wands, and stocks one merchant wand', async () => {
  await setup()
  const marks = run(`(() => {
    const chests=[]
    for(let i=0;i<500;i++)chests.push({kind:'chest',tier:i%5+1,levelKind:'surface',
      level:0,x:10+i%80,y:10+Math.floor(i/80),opened:false})
    const protectedChest={kind:'chest',tier:5,levelKind:'surface',level:0,x:10,y:10,
      opened:false,artifactGuaranteed:true}
    const openedChest={...chests[0],opened:true}
    chests.push(protectedChest,openedChest)
    const first=Wands.markGeneratedChests(chests)
    const second=Wands.markGeneratedChests(chests)
    const marked=chests.filter(chest=>chest.wandKind)
    return {first,second,marked:marked.map(chest=>chest.wandKind),
      allValid:marked.every(chest=>Wands.isKind(chest.wandKind)),
      protectedChest:!!protectedChest.wandKind,openedChest:!!openedChest.wandKind}
  })()`)
  assert.ok(marks.first > 0)
  assert.equal(marks.second, 0)
  assert.ok(marks.marked.every(kind => marks.allValid))
  assert.equal(marks.protectedChest, false)
  assert.equal(marks.openedChest, false)

  const loose = run(`(() => {
    const candidates=Array.from({length:24},(_,i)=>({x:100+i,y:100}))
    const first=Wands.looseWandDrops(candidates)
    const second=Wands.looseWandDrops(candidates)
    return {first,second,count:Wands.looseCount(),
      valid:first.every(drop=>Wands.isKind(drop.kind)),
      unique:new Set(first.map(drop=>keyXY(drop.x,drop.y))).size}
  })()`)
  assert.equal(loose.count, 3)
  assert.equal(loose.first.length, 3)
  assert.deepEqual(loose.first, loose.second)
  assert.equal(loose.valid, true)
  assert.equal(loose.unique, 3)

  const chestOpen = run(`(() => {
    player.inventory=[];groundItems=[{kind:'chest',tier:2,opened:false,level:currentZ,
      levelKind:currentLevelKind(),caveIndex:currentCave,x:player.x,y:player.y,
      wandKind:'amethystWand'}]
    const oldRng=rng
    try {
      rng=()=>.999
      checkGroundAt(player.x,player.y)
      const wand=player.inventory.find(item=>Wands.isKind(item.kind))
      return {wand:wand&&{kind:wand.kind,identified:wand.identified,uses:wand.uses,
        maxUses:wand.maxUses},lastLootResult,remaining:groundItems.length}
    } finally {rng=oldRng}
  })()`)
  assert.equal(chestOpen.wand.kind, 'amethystWand')
  assert.equal(chestOpen.wand.identified, false)
  assert.equal(chestOpen.wand.uses, 10)
  assert.equal(chestOpen.wand.maxUses, 10)
  assert.ok(chestOpen.lastLootResult.includes('Beside it lies Unidentified Amethyst Wand.'))
  assert.equal(chestOpen.remaining, 0)

  await setup()
  const merchant = run(`(() => {
    merchantStock=[];initializeMerchantWands()
    return {count:MERCHANT_STOCK_CONFIG.wands.count,stock:merchantStock.length,
      wands:merchantStock.filter(item=>Wands.isKind(item.kind)).map(item=>({
        kind:item.kind,identified:item.identified,uses:item.uses,maxUses:item.maxUses}))}
  })()`)
  assert.equal(merchant.count, 1)
  assert.equal(merchant.stock, 1)
  assert.equal(merchant.wands.length, 1)
  assert.equal(merchant.wands[0].identified, false)
  assert.ok(merchant.wands[0].uses >= 5 && merchant.wands[0].uses <= 10)
})

test('a new single-target damage spell aims, cancels freely, ignores armor and replays', async () => {
  await setup()
  stopTurns()
  armWand('amethystWand', 'arcane_missiles', 2)
  try {
    assert.equal(run('WandSpells.activate(0)'), true, 'Use opens the aiming mode')
    assert.equal(run('fireballAim.wandSpell'), 'arcane_missiles')
    assert.equal(run(`WandSpells.targetHint('arcane_missiles',false,true)`),
      'Choose a visible enemy.', 'unidentified targeting hint does not name the spell')
    assert.equal(run('WandSpells.canActivate(player.inventory[0])'), false,
      'an aim spell with no valid target is disabled')
    run('cancelFireballTargeting()')
    assert.equal(run('fireballAim'), null)
    assert.equal(run('player.inventory[0].uses'), 2)
    assert.equal(run('player.inventory[0].identified'), false)
    assert.equal(run('turnCount'), 0)

    const enemy = addGoblin(43, 40, 100, {def:999})
    run('rng=()=>0;startReplayRecording()')
    assert.equal(run(`WandSpells.validTarget('arcane_missiles',43,40)`), true)
    assert.equal(run(`WandSpells.validTarget('arcane_missiles',44,40)`), false)
    assert.equal(run('WandSpells.activate(0)'), true, 'Use opens target confirmation')
    assert.equal(run(`setFireballTarget(43,40);document.getElementById('fireballCast').disabled`), false)
    assert.equal(await run('castAimedFireball()'), true, 'confirming the target casts the wand')
    const after = plain(run(`({
      hp:enemies.find(e=>e.id===${JSON.stringify(enemy.id)})?.hp,
      identified:player.inventory[0].identified,uses:player.inventory[0].uses,
      name:artifactDisplayName(player.inventory[0]),turnCount,
      action:replayData.actions.at(-1),animating:WandSpells.animating()
    })`))
    assert.equal(after.hp, 88, 'minimum 12 damage ignores 999 DEF')
    assert.equal(after.identified, true)
    assert.equal(after.uses, 1)
    assert.equal(after.name, 'Amethyst Wand of Arcane Missiles')
    assert.equal(after.turnCount, 1)
    assert.equal(after.action.action, 'wandSpell')
    assert.equal(after.action.spellKind, 'amethystWand')
    assert.deepEqual(after.action.option, {x:43, y:40})
    assert.equal(after.animating, false, 'disabled-animation/replay-simulation mode queues no animation')
    run('rng=savedRng')

    const saved = savedState()
    const replay = plain(await replaySaved(saved))
    assert.equal(replay.same, true, 'replay restores inventory, enemy HP, status and turn')
    assert.equal(replay.allRngUsed, true)
    assert.deepEqual(replay.actions, [{
      type:'useItem', action:'wandSpell', spellKind:'amethystWand'
    }])
  } finally { restoreTurns() }
})

test('the chain damage spell jumps to nearby targets and rewards water', async () => {
  await setup()
  stopTurns()
  armWand('rubyWand', 'chain_lightning', 2)
  try {
    const primary = addGoblin(43, 40, 100, {def:999})
    const firstJump = addGoblin(44, 40, 100)
    const secondJump = addGoblin(44, 42, 100)
    const far = addGoblin(39, 45, 100)
    run(`map[40][43]='water';rng=()=>0`)
    assert.equal(await run(`ITEM_ACTION_HANDLERS.wandSpell(0,{x:43,y:40})`), true)
    const after = plain(run(`({
      primary:enemies.find(e=>e.id===${JSON.stringify(primary.id)})?.hp,
      first:enemies.find(e=>e.id===${JSON.stringify(firstJump.id)})?.hp,
      second:enemies.find(e=>e.id===${JSON.stringify(secondJump.id)})?.hp,
      far:enemies.find(e=>e.id===${JSON.stringify(far.id)})?.hp,
      uses:player.inventory[0].uses,turnCount
    })`))
    assert.equal(after.primary, 88, '8 x 1.5 water bonus on the primary target')
    assert.equal(after.first, 95, 'first jump takes rounded 60% damage')
    assert.equal(after.second, 95, 'second jump takes rounded 60% damage')
    assert.equal(after.far, 100, 'a distant enemy is not chained')
    assert.equal(after.uses, 1)
    assert.equal(after.turnCount, 1)
    run('rng=savedRng')
  } finally { restoreTurns() }
})

test('the piercing ice spell hits the whole line, slows survivors and rejects off-line aims', async () => {
  await setup()
  stopTurns()
  armWand('sapphireWand', 'frost_lance', 2)
  try {
    const first = addGoblin(42, 40, 100, {def:999})
    const second = addGoblin(44, 40, 100)
    const offLine = addGoblin(45, 41, 100)
    run('rng=()=>0')
    assert.equal(run(`WandSpells.validTarget('frost_lance',44,40)`), true)
    assert.equal(run(`WandSpells.validTarget('frost_lance',43,41)`), false)
    assert.equal(run(`WandSpells.targetHint('frost_lance',false,true)`),
      'Choose a line.', 'unidentified line aim does not name the spell')
    assert.equal(await run(`ITEM_ACTION_HANDLERS.wandSpell(0,{x:44,y:40})`), true)
    const after = plain(run(`({
      first:{hp:enemies.find(e=>e.id===${JSON.stringify(first.id)})?.hp,
        slow:enemies.find(e=>e.id===${JSON.stringify(first.id)})?.artifactSlowUntilTurn},
      second:{hp:enemies.find(e=>e.id===${JSON.stringify(second.id)})?.hp,
        slow:enemies.find(e=>e.id===${JSON.stringify(second.id)})?.artifactSlowUntilTurn},
      off:{hp:enemies.find(e=>e.id===${JSON.stringify(offLine.id)})?.hp,
        slow:enemies.find(e=>e.id===${JSON.stringify(offLine.id)})?.artifactSlowUntilTurn},
      uses:player.inventory[0].uses,turnCount,slowed:enemies.filter(e=>enemySlowed(e)).length
    })`))
    assert.equal(after.first.hp, 92)
    assert.equal(after.second.hp, 92)
    assert.equal(after.off.hp, 100)
    assert.equal(after.first.slow, 4)
    assert.equal(after.second.slow, 4)
    assert.equal(after.off.slow, 0)
    assert.equal(after.slowed, 2)
    assert.equal(after.uses, 1)
    assert.equal(after.turnCount, 1)
    run('rng=savedRng')
  } finally { restoreTurns() }
})

test('the life-drain spell heals half the actual HP it removes', async () => {
  await setup()
  stopTurns()
  armWand('emeraldWand', 'crimson_siphon', 2)
  try {
    const enemy = addGoblin(44, 40, 100, {def:999})
    run('player.hp=50;rng=()=>0')
    assert.equal(await run(`ITEM_ACTION_HANDLERS.wandSpell(0,{x:44,y:40})`), true)
    const after = plain(run(`({
      enemyHp:enemies.find(e=>e.id===${JSON.stringify(enemy.id)})?.hp,
      hp:player.hp,maxHp:player.maxHp,uses:player.inventory[0].uses,turnCount
    })`))
    assert.equal(after.enemyHp, 92)
    assert.equal(after.hp, 54)
    assert.equal(after.maxHp, 200)
    assert.equal(after.uses, 1)
    assert.equal(after.turnCount, 1)
    run('rng=savedRng')
  } finally { restoreTurns() }
})

test('the self-centered thunder spell hits nearby enemies immediately without harming the caster', async () => {
  await setup()
  stopTurns()
  armWand('gnarledWand', 'thunderclap', 2)
  try {
    assert.equal(run('WandSpells.canActivate(player.inventory[0])'), false,
      'the self-centered burst is disabled when no enemy is in range')
    assert.equal(await run('ITEM_ACTION_HANDLERS.wandSpell(0)'), false)
    assert.equal(run('player.inventory[0].uses'), 2)
    assert.equal(run('player.inventory[0].identified'), false)
    const near = addGoblin(41, 40, 100, {def:999})
    const diagonal = addGoblin(42, 41, 100)
    const outside = addGoblin(43, 40, 100)
    run('player.hp=50;rng=()=>0;startReplayRecording()')
    assert.equal(run('WandSpells.canActivate(player.inventory[0])'), true)
    assert.equal(await run('ITEM_ACTION_HANDLERS.wandSpell(0)'), true)
    const after = plain(run(`({
      near:enemies.find(e=>e.id===${JSON.stringify(near.id)})?.hp,
      diagonal:enemies.find(e=>e.id===${JSON.stringify(diagonal.id)})?.hp,
      outside:enemies.find(e=>e.id===${JSON.stringify(outside.id)})?.hp,
      hp:player.hp,uses:player.inventory[0].uses,turnCount,
      action:replayData.actions.at(-1)
    })`))
    assert.equal(after.near, 92)
    assert.equal(after.diagonal, 92)
    assert.equal(after.outside, 100, 'a target beyond radius 2 is untouched')
    assert.equal(after.hp, 50, 'the caster is not damaged')
    assert.equal(after.uses, 1)
    assert.equal(after.turnCount, 1)
    assert.equal(after.action.action, 'wandSpell')
    assert.equal(after.action.option, undefined)
    assert.equal(run('fireballAim'), null, 'the self-centered cast never opens aiming mode')
    run('rng=savedRng')
  } finally { restoreTurns() }
})

test('new-world generation seeds loose, chest and merchant wand sources', async () => {
  await run('loadContent()')
  run(`CaveSilhouettes.prepare = async seed => {
      CAVE_SILHOUETTES = [{id:CaveSilhouettes.idForSeed(seed),sourceIds:['mock-a','mock-b'],
        rows:Array.from({length:32},(_,y)=>Array.from({length:32},(_,x)=>
          ((x-15)**2+(y-15)**2<212?'1':'0')).join(''))}]
      return CAVE_SILHOUETTES[0]
    }
    log=()=>{};renderInventory=()=>{};replayAnimationsDisabled=true;replayRecording=false;raceOpen=false
    WORLD_SEED=67893;rngState=WORLD_SEED;player.characterId='world-wands-check'
    applyWorldTraits([],'XS')
    player.inventory=[];player.curseDebuffs=[];player.poisonTurns=0;player.berryRegenTurns=0
    enemies=[];groundItems=[];occupied=new Set()`)
  await run('generateNewWorld()')
  const result = run(`(() => {
    const loose=groundItems.filter(item=>(item.level??0)===0 && Wands.isKind(item.kind))
    const marked=groundItems.filter(item=>item.wandKind).map(item=>item.wandKind)
    const merchant=merchantStock.filter(item=>Wands.isKind(item.kind))
    const saved=buildSaveObject()
    return {loose:loose.map(item=>({kind:item.kind,x:item.x,y:item.y})),
      looseValid:loose.every(item=>Wands.isKind(item.kind)),
      looseUnique:new Set(loose.map(item=>keyXY(item.x,item.y))).size,
      markedCount:marked.length,markedValid:marked.every(kind=>Wands.isKind(kind)),
      merchant:merchant.map(item=>({kind:item.kind,identified:item.identified,uses:item.uses})),
      saveMerchant:JSON.parse(JSON.stringify(saved.merchantStock)).filter(item=>Wands.isKind(item.kind)).length,
      saveLoose:JSON.parse(JSON.stringify(saved.groundItems)).filter(item=>Wands.isKind(item.kind)).length}
  })()`)
  assert.equal(result.loose.length, 3)
  assert.equal(result.looseValid, true)
  assert.equal(result.looseUnique, 3)
  assert.ok(result.markedCount > 0)
  assert.equal(result.markedValid, true)
  assert.equal(result.merchant.length, 1)
  assert.equal(result.merchant[0].identified, false)
  assert.equal(result.saveMerchant, 1)
  assert.equal(result.saveLoose, 3)
})

test('wand base and resale prices scale with remaining charges', async () => {
  await setup()
  const result = run(`(() => {
    const sample = uses => {
      const wand = createItem('gnarledWand', {uses})
      return {uses, base: itemBaseValue(wand), buy: itemBuyValue(wand), sell: itemSellValue(wand)}
    }
    const held = addInventoryItem('rubyWand', {uses: 5})
    const before = {base: itemBaseValue(held), sell: itemSellValue(held)}
    held.uses = 4
    return {rows: [1, 4, 5, 6, 10].map(sample), before,
      afterSpend: {base: itemBaseValue(held), sell: itemSellValue(held)}}
  })()`)
  const byUses = Object.fromEntries(result.rows.map(row => [row.uses, row]))
  assert.deepEqual({base: byUses[5].base, buy: byUses[5].buy, sell: byUses[5].sell},
    {base: 300, buy: 300, sell: 120},
    'five charges are worth 300g and resell for 120g')
  assert.equal(byUses[1].base, 100, 'four charges below five remove 200g')
  assert.equal(byUses[4].base, 250)
  assert.equal(byUses[6].base, 350)
  assert.equal(byUses[10].base, 550, 'five charges above five add 250g')
  assert.equal(byUses[1].sell, 40)
  assert.equal(byUses[10].sell, 220)
  assert.equal(result.before.base, 300)
  assert.equal(result.before.sell, 120)
  assert.equal(result.afterSpend.base, 250)
  assert.equal(result.afterSpend.sell, 100,
    'spending a charge immediately lowers buy and resale value')
})
