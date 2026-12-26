// Run: node --test tests/artifact-gear-check.cjs
const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {run} = require('./helpers/node-game-runtime.cjs')
const root = path.resolve(__dirname, '..')
const loadJson = name => JSON.parse(fs.readFileSync(path.join(root, 'content', name), 'utf8'))
const catalogs = {weapon: loadJson('gear_weapons.json'), shield: loadJson('gear_shields.json'), armor: loadJson('gear_armors.json')}
const nouns = loadJson('artifact_nouns.json')
const fixture = JSON.parse(fs.readFileSync(path.join(root, 'tests/saves/Tester_start.json'), 'utf8'))
const clone = obj => JSON.parse(JSON.stringify(obj))

async function ready() {
  await run('loadContent()')
  run(`loadGameFromObject(${JSON.stringify(fixture)}, {isReplayInit:true})`)
}
function artifact(base, tier) {
  // Select the requested noun and effect tier without changing the generator's rules.
  return clone(run(`(() => {
    const savedPick = pick, savedRng = rng
    try {
      rng = () => .9
      pick = list => {
        if (list.includes(${JSON.stringify(base)})) return ${JSON.stringify(base)}
        if (${JSON.stringify(base)} === "Feather" && list.includes("highlander")) return "highlander"
        const effect = list.find(value => typeof value === 'object' && value.id && value.tier === ${tier})
        return effect || savedPick(list)
      }
      return makeArtifactItem(${tier})
    } finally {pick = savedPick; rng = savedRng}
  })()`))
}

test('cooldown-only artifact synergies roll a persistent MF bonus', async () => {
  await ready()
  for (const id of ['trailblazer', 'resonance', 'mischief', 'reforge']) {
    const item = JSON.parse(run(`(() => {
      const item = {kind:'artifact',artifactSlot:'trinket',bonuses:{}}
      const saved = randInt
      try {
        randInt = (lo, hi) => hi
        initializeArtifactAbility(item, null, ${JSON.stringify(id)})
        return JSON.stringify(item)
      } finally { randInt = saved }
    })()`))
    assert.equal(item.bonuses.mf, 3, id)
    assert.match(run(`itemStatLine(${JSON.stringify({...item, identified:true})})`), /MF \+3/)
    assert.equal(run(`JSON.parse(JSON.stringify(${JSON.stringify(item)})).bonuses.mf`), 3)
  }
  assert.equal(run(`initializeArtifactAbility({kind:'artifact',artifactSlot:'trinket',bonuses:{mf:4}},
    null, 'resonance').bonuses.mf >= 5`), true)
})

test('equipping a bow uses its pickup cue and removing it uses its drop cue', async () => {
  await ready()
  const cues = JSON.parse(run(`(() => {
    const oldSound=playLootSound, oldTurn=consumeItemTurn, oldLog=log
    const sounds=[]
    try {
      playLootSound=cue=>sounds.push(cue)
      consumeItemTurn=()=>{}
      log=()=>{}
      player.equip.weapon=null
      player.inventory.push(makeBowItem('Short Bow'),createItem('arrows',{count:5}))
      equipItem(player.inventory.findIndex(item=>item.rangedAtk))
      unequipItem('weapon')
      return JSON.stringify(sounds)
    } finally {playLootSound=oldSound;consumeItemTurn=oldTurn;log=oldLog}
  })()`))
  assert.deepEqual(cues,['bow','bowDrop'])
})

test('owner inscription names the former owner rather than the artifact', async () => {
  await ready()
  const item = {kind:'artifact',artifactSlot:'trinket',name:'The Lantern of Ormund',
    noun:'Lantern',identified:true,possessor:'Ormund',
    description:"The Lantern of Ormund's name is carved into it in letters too small to have been written by human hands."}
  const fromSave = run(`artifactOwnerDescription(${JSON.stringify(item)})`)
  assert.match(fromSave, /^Ormund's name is carved into it/)
  assert.ok(!fromSave.includes("Lantern of Ormund's name"))
  const newFragment = run(`ARTIFACT_DESC.lore.find(text => text.includes('name is carved into it'))`)
  assert.ok(newFragment.includes('{possessor}'))
  assert.ok(!newFragment.includes('{name}'))
  assert.equal(run(`fillArtifactText(${JSON.stringify(newFragment)},'Lantern',
    'The Lantern of Ormund','Ormund')`),fromSave)
})

test('artifact noun catalog uses every gear base, including Short Bow', async () => {
  await ready()
  const gear = Object.values(catalogs).flat()
  for (const base of gear) {
    assert.ok(!nouns.includes(base.name), `gear noun duplicated: ${base.name}`)
    const possible = run(`([...ARTIFACT_NOUNS, ...[...WEAPONS,...SHIELDS,...ARMORS].filter(i=>i.tier<=${base.tier}).map(i=>i.name)]).includes(${JSON.stringify(base.name)})`)
    assert.ok(possible, `${base.name} must automatically be eligible at its tier`)
  }
  assert.ok(!run('ARTIFACT_NOUNS.includes("Brigandine")'))
  assert.ok(run('[...ARTIFACT_NOUNS, ...WEAPONS.map(i=>i.name)].includes("Short Bow")'),
    'Short Bow is an eligible artifact weapon base')
  assert.notEqual(artifact('Titan Warpick', 3).base, 'Titan Warpick', 'tier-3 artifact must not pick a tier-5 base')
})

test('gear artifacts are unidentified and merchant starts with three finite gambles', async () => {
  await ready()
  for (const tier of [3, 4, 5]) {
    const results = JSON.parse(run(`(() => {
      rngState = ${23009 + tier}
      return JSON.stringify(Array.from({length:24}, () => makeArtifactItem(${tier}, 0, {gearOnly:true})))
    })()`))
    for (const item of results) {
      assert.equal(item.kind, 'artifact')
      assert.ok(['weapon','shield','armor'].includes(item.artifactSlot))
      assert.equal(item.identified, false)
      assert.ok(item.abilityId, 'every guaranteed gear artifact has a real power')
      assert.ok(item.base && item.noun === item.base)
      assert.equal(run(`[...WEAPONS,...SHIELDS,...ARMORS].some(base=>base.name===${JSON.stringify(item.base)})`),true)
    }
  }
  for (const seed of [1, 23, 23009, 77777, 987654]) {
    const checkStock = () => JSON.parse(run(`(() => {
      rngState=${seed};merchantStock=[];ensureMerchantStock();initializeMerchantArtifacts()
      return JSON.stringify(merchantStock.filter(i=>i.kind==='artifact').map(item=>({
        item, category:artifactGearCategory(item.artifactSlot,item), price:itemBuyValue(item),
        base:itemBaseValue(item), physical:artifactPhysicalPrice(item)})))
    })()`))
    const stock = checkStock()
    assert.deepEqual(checkStock(),stock,'same seed yields identical artifact assortment')
    assert.equal(stock.length,3)
    assert.equal(stock.filter(entry=>entry.category==='trinket').length,1)
    assert.equal(new Set(stock.map(entry=>entry.category)).size,3)
    for (const {item,price,base,physical} of stock) {
      assert.equal(item.identified,false)
      assert.ok(item.abilityId)
      assert.ok(item.tier<=3)
      assert.equal(base,item.baseValue+physical)
      assert.equal(price,Math.min(1000,base+200)*2)
    }
  }
  const before = run('JSON.stringify(merchantStock)')
  run('ensureMerchantStock()')
  assert.equal(run('JSON.stringify(merchantStock)'),before,'stock is stable under repeated checks')
  const state = run('JSON.stringify(buildSaveObject())')
  run(`loadGameFromObject(${state},{isReplayInit:true})`)
  assert.equal(run('JSON.stringify(merchantStock)'),before,'unidentified stock survives replay restoration')
  // Buy all three with the real purchase code, then verify both load paths.
  run('window.merchantTestLog=log;log=()=>{}')
  try {
    run(`player.gold=10000;replayRecording=false;
      for(const item of merchantStock.filter(i=>i.kind==='artifact'))buyItem(item)`)
    assert.equal(run('merchantStock.filter(i=>i.kind==="artifact").length'),0)
    const depleted = run('JSON.stringify(buildSaveObject())')
    for (const isReplayInit of [true,false]) {
      run(`loadGameFromObject(${depleted},{isReplayInit:${isReplayInit}});ensureMerchantStock()`)
      assert.equal(run('merchantStock.filter(i=>i.kind==="artifact").length'),0,
        'depleted artifacts are never restocked by restoration')
    }
  } finally {run('log=merchantTestLog;delete window.merchantTestLog')}
  const dagger=artifact('Dagger',4), katana=artifact('Katana',4)
  assert.equal(dagger.base,'Dagger');assert.equal(katana.base,'Katana')
  assert.equal(dagger.baseValue,katana.baseValue)
  assert.equal(run(`itemBuyValue(${JSON.stringify(dagger)})`),820)
  assert.equal(run(`itemBuyValue(${JSON.stringify(katana)})`),1120)
  assert.equal(run(`itemBuyValue({...${JSON.stringify(katana)},merchantPrice:180})`),1120)
  assert.equal(run(`itemBuyValue({...${JSON.stringify(katana)},identified:true,abilityId:'taunt'})`),860)
  assert.equal(run(`itemBuyValue(convertEquipmentToArtifact({kind:'weapon',base:'Dagger',name:'Dagger',tier:1,baseValue:30,atk:2,grace:5}))`),460)
  // Exercise the actual replay buy handler and the same instance after a save.
  run('window.originalTradeLog=log')
  try {
    run(`log=()=>{};activeWorldTraits=[{name:'test curse',effects:[]}];AdaptivePlayerTrolling.reset();
      currentZ=0;currentCave=-1;map=surfaceMap;player.inventory=[];
      player.equip={weapon:null,shield:null,armor:null};player.gold=1000;replayRecording=false;
      window.testOwner=ARTIFACT_NAMES_DWARF[0];
      window.testRelic=()=>({kind:'artifact',artifactSlot:'trinket',name:'Relic of '+testOwner,
        noun:'Relic',identified:false,bonuses:{},tier:2,baseValue:100,possessor:testOwner,curse:null});
      merchantStock=[testRelic()];ensureReplayItemIds();`)
    await run(`runReplayAction({type:'buy',replayId:merchantStock[0].replayId})`)
    assert(run('player.inventory[0].merchantPurchased && AdaptivePlayerTrolling.eligiblePreviousOwnerArtifacts().length===0'))
    const boughtSave=run('JSON.stringify(buildSaveObject())')
    run(`loadGameFromObject(${boughtSave},{isReplayInit:true})`)
    assert(run('player.inventory[0].merchantPurchased && AdaptivePlayerTrolling.eligiblePreviousOwnerArtifacts().length===0'))
    run(`player.inventory.push(testRelic());window.foundRelic=player.inventory[1];sellItem(1);
      buyItem(merchantStock.find(i=>i.merchantSold && i.replayId===foundRelic.replayId))`)
    assert(run('AdaptivePlayerTrolling.eligiblePreviousOwnerArtifacts().length===1 && !AdaptivePlayerTrolling.eligiblePreviousOwnerArtifacts()[0].merchantPurchased'))
  } finally {
    // The VM log sink is restored before the next fixture.
    run('log=originalTradeLog')
  }
})

test('buried equipment reliably hides two seeded gear artifacts without changing the other finds', async () => {
  await ready()
  const checks = JSON.parse(run(`(() => {
    const oldOrdinary=spawnOrdinarySurfaceChests, oldSubmerged=spawnSubmergedSurfaceChests
    const oldCfg=WORLD_GEN_CONFIG.surfaceLoot, oldMap=map, oldGround=groundItems
    const supplyFields=['loosePotions','looseScrolls','looseSpeedPotions','looseHerbs','looseMushrooms']
    const savedSupplies=Object.fromEntries(supplyFields.map(key=>[key,oldCfg[key]]))
    try {
      spawnOrdinarySurfaceChests=()=>{};spawnSubmergedSurfaceChests=()=>{}
      for(const key of supplyFields)oldCfg[key]=0
      map=surfaceMap
      const checks=[]
      for(const seed of [4513,7927,19317]) {
        const generate=()=>{
          groundItems=[];occupied=new Set();rngState=seed
          spawnGroundStuff()
          const buried=groundItems.filter(g=>g.kind==='buriedgear')
          const gearArts=buried.filter(g=>g.item?.kind==='artifact')
          return {snapshot:JSON.stringify(groundItems), total:buried.length,
            artifacts:gearArts.length, normal:buried.length-gearArts.length,
            hidden:gearArts.every(g=>g.item.identified===false &&
              ['weapon','shield','armor'].includes(g.item.artifactSlot) &&
              ARTIFACT_ABILITIES.abilities[g.item.abilityId]?.enabled),
            unique:new Set(groundItems.map(g=>keyXY(g.x,g.y))).size===groundItems.length}
        }
        const first=generate(),second=generate()
        checks.push({...first,repeat:first.snapshot===second.snapshot})
      }
      return JSON.stringify(checks)
    } finally {
      spawnOrdinarySurfaceChests=oldOrdinary;spawnSubmergedSurfaceChests=oldSubmerged
      for(const key of supplyFields)oldCfg[key]=savedSupplies[key]
      map=oldMap;groundItems=oldGround
    }
  })()`))
  for (const result of checks) {
    assert.equal(result.total,5)
    assert.equal(result.artifacts,2)
    assert.equal(result.normal,3)
    assert.equal(result.hidden,true)
    assert.equal(result.unique,true)
    assert.equal(result.repeat,true,'same seed must generate identical buried loot')
  }
})

test('generated artifacts inherit the stats of every available gear base', async () => {
  await ready()
  for (const [slot, gear] of Object.entries(catalogs)) {
    for (const base of gear) {
      const item = artifact(base.name, Math.max(3, base.tier))
      assert.equal(item.kind, 'artifact')
      assert.equal(item.noun, base.name)
      assert.equal(item.artifactSlot, slot)
      assert.equal(item.base, base.name)
      assert(!/^The\s/i.test(item.name), 'generated artifact names omit the leading article')
      assert(run(`itemIconHTML(${JSON.stringify(item)})`).includes('img/icons/' + base.name + '.svg'),
        `artifact ${base.name} uses its specific gear SVG`)
      assert.equal(item.tier, Math.max(3, base.tier))
      if (slot === 'weapon') {
        assert.equal(item.atk, base.atk)
        assert.equal(item.grace, base.grace)
        assert.equal(item.twoHanded, base.twoHanded)
        if (base.rangedAtk) {
          assert.equal(item.rangedAtk, base.rangedAtk, `${base.name} keeps ranged ATK`)
          assert.equal(item.rangedRange, base.rangedRange, `${base.name} keeps ranged range`)
        }
      } else assert.equal(item.def, base.def)
      if (slot === 'armor') {
        assert.equal(item.speedPenalty, base.speedPenalty || 0)
        assert.equal(item.gracePenalty || 0, base.gracePenalty || 0)
      }
    }
  }
})

test('artifact Short Bow fires at fixed bow damage and consumes ammunition', async () => {
  await ready()
  const bow = artifact('Short Bow', 3)
  // Isolate the bow's fixed base damage from randomly rolled proc abilities.
  bow.abilityId = 'long_shot'
  assert.equal(bow.kind, 'artifact')
  assert.equal(bow.artifactSlot, 'weapon')
  assert.equal(bow.rangedAtk, 5)
  assert.equal(bow.rangedRange, 6)
  run(`(() => {
    window.artBowOriginal={chance,damageRoll,enemyTurn,npcTurn,log}
    replayAnimationsDisabled=true;currentZ=0;currentCave=-1;map=surfaceMap
    enemies=[];npcs=[];groundItems=[];occupied=new Set()
    player.x=40;player.y=40;player.godMode=false;player.invisibleTurns=0
    player.equip={weapon:${JSON.stringify(bow)},armor:null,shield:null}
    player.inventory=[createItem('arrows',{count:2})]
    for(let y=37;y<=43;y++)for(let x=37;x<=47;x++){
      map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))
    }
    const t=ENEMY_TEMPLATE_BY_NAME.Goblin
    window.artBowTarget=addEnemy({...t,id:'artifact-bow-target',name:'Goblin',baseName:'Goblin',
      x:44,y:40,level:0,alive:true,hp:100,maxHp:100,
      equipment:null,shooterAbility:null,shotsRemaining:0})
    occupied.add(keyXY(44,40))
    chance=()=>false;damageRoll=atk=>atk;enemyTurn=()=>{};npcTurn=()=>{};log=()=>{}
  })()`)
  try {
    assert.equal(run('equippedShortBow()?.kind'),'artifact')
    assert.equal(run('shootEnemy(artBowTarget)'),true)
    assert.equal(run('artBowTarget.hp'),91,'artifact bonuses do not increase boosted fixed projectile damage')
    assert.equal(run('player.inventory.find(i=>i.kind==="arrows")?.count'),1)
  } finally {
    run('chance=artBowOriginal.chance;damageRoll=artBowOriginal.damageRoll;enemyTurn=artBowOriginal.enemyTurn;npcTurn=artBowOriginal.npcTurn;log=artBowOriginal.log')
  }
})

test('non-gear artifacts keep The, equipment artifacts do not', async () => {
  await ready()
  const amulet = artifact('Feather', 3)
  assert.equal(run(`visibleItemTier(${JSON.stringify(amulet)})`),null,
    'unidentified artifacts cannot leak their tier through display colors')
  assert.equal(run(`visibleItemTierTag(${JSON.stringify(amulet)})`),'',
    'unidentified artifacts cannot leak a [T3] inventory label')
  amulet.identified = true
  assert.equal(run(`visibleItemTier(${JSON.stringify(amulet)})`),3,
    'identification reveals the tier again')
  const hauberk = artifact('Hauberk', 3)
  assert.match(amulet.name, /^The Feather of /)
  assert.doesNotMatch(hauberk.name, /^The\s/)
  assert.equal(amulet.artifactSlot, 'trinket')
  assert.equal(hauberk.artifactSlot, 'armor')
  const cursed = clone(run(`(() => {
    const savedPick = pick, savedRng = rng
    try {
      rng=()=>0
      pick=list => list.includes('Feather') ? 'Feather' : savedPick(list)
      return makeArtifactItem(3)
    } finally {pick=savedPick;rng=savedRng}
  })()`))
  assert.match(cursed.name, /^The /, 'cursed non-gear artifacts keep The as well')
  assert(cursed.curse, 'cursed non-gear artifact retains its curse')
})

test('trinkets resolve noun artwork and fall back for unillustrated nouns', async () => {
  await ready()
  const icon = run('itemIconHTML({kind:"artifact",artifactSlot:"trinket",noun:"Amulet",name:"Amulet of Ermis"})')
  assert(icon.includes('img/icons/artifact.svg'))
  assert(!icon.includes('img/icons/Amulet.svg'))
  for (const [noun, image] of Object.entries(loadJson('rendering.json').trinketIcons)) {
    assert.ok(fs.existsSync(path.join(root, image)), image)
    for (const identified of [true, false]) {
      const item = {kind:'artifact', artifactSlot:'trinket', noun, identified}
      assert.ok(run(`itemIconHTML(${JSON.stringify(item)})`).includes(image), noun)
    }
  }
})

test('artifact base stats and enchantments stack; penalties, GRACE, inventory and save/load work', async () => {
  await ready()
  const brigandine = artifact('Brigandine', 3)
  // This test covers mundane stats, not a randomly rolled Berserker conversion.
  brigandine.abilityId = 'immovable'
  delete brigandine.berserkerOathRoll
  brigandine.identified = true
  brigandine.bonuses = {def:4, atk:2, spd:3}
  const normal = {kind:'armor', base:'Brigandine', def:12, speedPenalty:2}
  run(`player.inventory=[]; player.equip={weapon:null,shield:null,armor:null}`)
  const baseline = run('playerPermanentStats()')
  run(`player.equip.armor=${JSON.stringify(normal)}`)
  const normalStats = run('playerPermanentStats()')
  run(`player.equip.armor=${JSON.stringify(brigandine)}`)
  const artifactStats = run('playerPermanentStats()')
  assert.equal(artifactStats.def - baseline.def, 16)
  assert.equal(artifactStats.def - normalStats.def, 4)
  assert.equal(artifactStats.atk - normalStats.atk, 2)
  assert.equal(artifactStats.spd - normalStats.spd, 3, 'artifact SPD bonus adds to base armor penalty')
  assert.equal(artifactStats.grace, normalStats.grace)
  assert.match(run('itemStatLine(player.equip.armor)'), /DEF 12\+4/)
  assert.doesNotMatch(run('itemStatLine(player.equip.armor)'), /SPD -|GRACE -|DEF \+4/)
  const saved = clone(run('buildSaveObject()'))
  run(`loadGameFromObject(${JSON.stringify(saved)}, {isReplayInit:true})`)
  assert.deepEqual(clone(run('player.equip.armor')), brigandine)
  assert.deepEqual(clone(run('playerPermanentStats()')), clone(artifactStats))

  const hauberk = artifact('Hauberk',3); hauberk.identified = true
  assert.doesNotMatch(run(`itemStatLine(${JSON.stringify(hauberk)})`), /SPD -|GRACE -/)

  const buckler = artifact('Buckler',3); buckler.identified = true
  const tower = artifact('Tower Shield',4); tower.identified = true
  run(`player.equip.armor=null; player.equip.weapon=${JSON.stringify(artifact('Dagger', 3))}; player.equip.shield=${JSON.stringify(buckler)}`)
  const bucklerStats = run('playerPermanentStats()')
  run(`player.equip.shield=${JSON.stringify(tower)}`)
  const towerStats = run('playerPermanentStats()')
  assert.equal(bucklerStats.spd - towerStats.spd, 1)
  assert.equal(bucklerStats.grace - towerStats.grace, 1)
  assert.doesNotMatch(run('itemStatLine(player.equip.shield)'), /SPD -|GRACE -/)

  const dagger = artifact('Dagger',3); dagger.identified = true
  const sword = artifact('Two-handed Sword',4); sword.identified = true
  run(`player.equip.shield=null; player.equip.weapon=${JSON.stringify(dagger)}`)
  assert.equal(run('weaponGrace(player.equip.weapon)'), catalogs.weapon[0].grace)
  assert.ok(Number.isFinite(run('combatDelay(player.equip.weapon, true)')))
  assert.equal(sword.twoHanded, true)
  assert.equal(dagger.twoHanded, false)
  run(`player.inventory=[${JSON.stringify(sword)},${JSON.stringify(tower)}]`)
  assert.equal(run('filterVisibleInventory().length'), 2)
  run("invTab='weapon'")
  assert.equal(run('filterVisibleInventory().length'), 1)
  run("invTab='shield'")
  assert.equal(run('filterVisibleInventory().length'), 1)
})

test('unidentified artifact gear can be equipped without exposing its secret identity', async () => {
  await ready()
  run(`player.equip={weapon:null,shield:null,armor:null,blackkey:null};player.inventory=[];
    currentZ=0;currentCave=-1;map=surfaceMap;enemies=[];npcs=[];
    unknownGear={kind:'artifact',noun:'Dagger',name:'Dagger of Durvak',artifactSlot:'weapon',
      base:'Dagger',atk:7,grace:3,bonuses:{atk:5},curse:{everyTurns:8,types:['hp']},curseTimer:0,
      identified:false,tier:4,twoHanded:false};
    player.inventory.push(unknownGear);
    consumeItemTurn=()=>{};log=()=>{}`)
  const before=run('playerAtk()')
  run("invTab='weapon'")
  assert.equal(run('filterVisibleInventory().length'),1,'unknown weapon is accessible from its equipment tab')
  run('equipItem(0)')
  assert.equal(run('player.equip.weapon.identified'),false,'equipping does not identify')
  assert.equal(run('playerAtk()-' + before),12,'hidden base ATK and bonus both apply')
  assert.equal(run('artifactDisplayName(player.equip.weapon)'),'Unidentified Dagger')
  assert.equal(run('itemStatLine(player.equip.weapon)'),'???')
  assert.equal(run('player.equip.weapon.curse.everyTurns'),8,'curse remains active and unidentified')
  const snapshot=clone(run('buildSaveObject()'))
  run(`loadGameFromObject(${JSON.stringify(snapshot)}, {isReplayInit:true})`)
  assert.equal(run('player.equip.weapon.identified'),false,'save/replay initialization keeps identity hidden')
  assert.equal(run('player.equip.weapon.name'),'Dagger of Durvak','true name remains stored but hidden')
})

test('unidentified equipment never leaks its true name in combat logs; artifact weapons hit ghosts', async () => {
  await ready()
  run(`(() => {
    replayAnimationsDisabled=true;currentZ=0;currentCave=-1;map=surfaceMap
    enemies=[];npcs=[];occupied=new Set();player.x=40;player.y=40;player.hp=1000
    map[40][40]='grass';map[40][41]='grass';player.godMode=false
    player.equip={weapon:null,armor:null,shield:null};player.inventory=[]
    window.testCombatMessages=[];log=msg=>window.testCombatMessages.push(msg)
    chance=()=>false;damageRoll=()=>7;consumeItemTurn=()=>{}
    const ghostTemplate=ENEMY_TEMPLATE_BY_NAME.Ghost
    window.testGhost=addEnemy({...ghostTemplate,id:'unknown-gear-ghost',baseName:'Ghost',name:'Ghost',
      x:41,y:40,level:0,alive:true,hp:100,maxHp:100,equipment:null})
    occupied.add(keyXY(41,40))
    window.testUnknownWeapon={kind:'artifact',artifactSlot:'weapon',name:'Dagger of Secret Flames',
      noun:'Dagger',base:'Dagger',identified:false,atk:8,grace:3,twoHanded:false}
    window.testUnknownArmor={kind:'artifact',artifactSlot:'armor',name:'Mail of Secret Flames',
      noun:'Mail',base:'Mail',identified:false,def:8,speedPenalty:0}
    window.testUnknownShield={kind:'artifact',artifactSlot:'shield',name:'Buckler of Secret Flames',
      noun:'Buckler',base:'Buckler',identified:false,def:4}
    player.inventory.push(testUnknownWeapon,testUnknownArmor,testUnknownShield)
    equipItem(0);equipItem(0);equipItem(0)
  })()`)
  assert.equal(run('player.equip.weapon?.kind'),'artifact')
  assert.equal(run('player.equip.armor?.kind'),'artifact')
  assert.equal(run('player.equip.shield?.kind'),'artifact')
  await run('playerAttackEnemy(testGhost)')
  assert.equal(run('testGhost.hp'),93,'an unprefixed artifact weapon damages an ethereal Ghost')
  const messages = run('window.testCombatMessages.join(" | ")')
  assert.match(messages,/Unidentified Dagger/)
  assert.match(messages,/Unidentified Mail/)
  assert.match(messages,/Unidentified Buckler/)
  assert.doesNotMatch(messages,/Secret Flames|of Secret/i,'actual equipment names stay secret')
  run(`player.equip.weapon={kind:'weapon',name:'Dagger',base:'Dagger',atk:4,grace:3}`)
  await run('playerAttackEnemy(testGhost)')
  assert.equal(run('testGhost.hp'),93,'a mundane unmodified weapon cannot harm the Ghost')
  run(`(() => {
    player.equip.weapon=testUnknownWeapon;player.equip.shield=null;player.equip.armor=null
    testGhost.abilities=['disarm'];testGhost.sleeping=false
    testGhost.aware=true;testGhost.summonedTurn=-1
    chance=()=>true;testCombatMessages.length=0
  })()`)
  assert.equal(run('tryEnemySpell(testGhost)'),true,'caster disarms an unknown artifact weapon')
  const disarmLog=run('window.testCombatMessages.join(" | ")')
  assert.match(disarmLog,/Unidentified Dagger/)
  assert.doesNotMatch(disarmLog,/Secret Flames/,'disarming also preserves hidden equipment names')
})

test('artifact stat summaries keep bonuses but omit equipment labels', async () => {
  await ready()
  for (const [slot, stat] of [['armor','DEF 4'],['weapon','ATK 7'],['shield','DEF 3']]) {
    const item={kind:'artifact',artifactSlot:slot,noun:'Sample',name:'Sample of Shasar',
      identified:true,def:slot==='weapon'?0:slot==='armor'?4:3,
      atk:slot==='weapon'?7:0,grace:2,bonuses:{mf:2}}
    const line=run(`itemStatLine(${JSON.stringify(item)})`)
    assert.match(line,new RegExp(stat))
    assert.match(line,/MF \+2/)
    assert.doesNotMatch(line,/\b(WEAPON|ARMOR|SHIELD)\b/)
    item.identified=false
    assert.equal(run(`itemStatLine(${JSON.stringify(item)})`),'???')
  }
})

test('domain powers are guaranteed on gear, unique across overlapping domains, and persisted', async () => {
  await ready()
  for (const [slot, gear] of Object.entries(catalogs)) for (const base of gear) {
    const item = artifact(base.name, Math.max(3, base.tier))
    const pool = clone(run(`artifactAbilityPool(${JSON.stringify(item)})`))
    assert(pool.length > 0, `${base.name} must have enabled abilities`)
    assert(pool.includes(item.abilityId), `${base.name} must roll from its own domains`)
    assert.equal(new Set(pool).size, pool.length, `${base.name} duplicate domain powers are unique`)
    assert.equal(run(`artifactAbilityDefinition(${JSON.stringify(item)})?.name`),
      loadJson('artifact_abilities.json').abilities[item.abilityId].name)
    if (base.rangedAtk) assert.deepEqual(pool, ['long_shot','deadeye','crippling_shot','ambusher','forked_shot','masterwork'], 'bows roll Archery and eligible Craftwork powers')
  }
  assert.ok(run('eligibleArtifactTrinketNouns(3).includes("Feather")'))
  assert.ok(run('eligibleArtifactTrinketNouns(3).includes("Amulet")'))
  assert.ok(run('artifactAbilityPool({kind:"artifact",artifactSlot:"trinket",noun:"Orb"}).includes("premonition")'))
  const {domains, abilities} = loadJson('artifact_abilities.json')
  assert.deepEqual(clone(run('artifactAbilityPool({kind:"artifact",artifactSlot:"trinket",noun:"Feather"})')),
    domains.wayfaring.filter(id => abilities[id].enabled))
  assert.deepEqual(clone(run(`(() => {
    const shields=ARTIFACT_ABILITIES.domains.shields
    try {
      ARTIFACT_ABILITIES.domains.shields=['brace','fleetfoot']
      return artifactAbilityPool({kind:'artifact',artifactSlot:'shield',base:'Buckler'})
    } finally {
      ARTIFACT_ABILITIES.domains.shields=shields
    }
  })()`)).filter(x => ['brace','fleetfoot'].includes(x)), ['fleetfoot','brace'],
  'abilities shared by shield and bulwark domains appear once')

  const armor=artifact('Brigandine', 3); armor.identified=true
  run(`player.equip={armor:${JSON.stringify(armor)},weapon:null,shield:null};player.inventory=[];
    player.lastPositionChangeTurn=turnCount-1`)
  assert.match(run('itemStatLine(player.equip.armor)'),
    new RegExp(loadJson('artifact_abilities.json').abilities[armor.abilityId].name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')))
  const snapshot=clone(run('buildSaveObject()'))
  run(`loadGameFromObject(${JSON.stringify(snapshot)},{isReplayInit:true})`)
  assert.equal(run('player.equip.armor.abilityId'),armor.abilityId)
  assert.equal(run('player.lastPositionChangeTurn'),snapshot.player.lastPositionChangeTurn)
  assert.match(run('artifactInspectionText(player.equip.armor)'),/\w+: /, 'inspecting reveals the ability rules')
  armor.identified=false
  assert.equal(run(`itemStatLine(${JSON.stringify(armor)})`),'???', 'ability name stays secret before identification')
})

test('conditional DEF powers use the unboosted defense and do not stack duplicate abilities', async () => {
  await ready()
  run(`(() => {
    currentZ=0;map=surfaceMap;enemies=[];npcs=[];
    player.x=40;player.y=40;player.baseDef=10;player.hp=playerMaxHp();
    player.equip={weapon:null,shield:null,armor:{kind:'artifact',artifactSlot:'armor',base:'Tunic',def:4,abilityId:null}}
    player.inventory=[];turnCount=200;player.lastPositionChangeTurn=200
  })()`)
  const base=run('playerDef()')
  run("player.equip.armor.abilityId='brace'")
  assert.equal(run('playerDef()'),base,'brace is not ready immediately after moving')
  run('player.lastPositionChangeTurn=198')
  assert.equal(run('playerDef()'),base+Math.max(2,Math.floor(base*.2)))
  run("player.equip.shield={kind:'artifact',artifactSlot:'shield',base:'Buckler',def:0,abilityId:'brace'}")
  assert.equal(run('playerDef()'),base+Math.max(2,Math.floor(base*.2)), 'two Brace artifacts give one bonus')
  run("player.equip.shield=null;player.equip.armor.abilityId='vigorplate'")
  assert.equal(run('playerDef()'),base+Math.max(3,Math.floor(base*.3)))
  run('player.hp=1')
  assert.equal(run('playerDef()'),base,'vigorplate turns off below 75% HP')
  run(`(() => {
    player.equip.armor.abilityId='hold_the_line'
    player.hp=playerMaxHp()
    const tpl=ENEMY_TEMPLATE_BY_NAME.Goblin
    enemies=[]
    for(let i=0;i<4;i++)enemies.push({...tpl,id:'hold'+i,x:40+(i%2?1:-1),y:40+(i>=2?1:0),level:0,hp:10,alive:true})
  })()`)
  assert.equal(run('playerDef()'),base+3,'hold the line caps at 3 and counts current-Z enemies')
  run('enemies.forEach(e=>e.level=-1)')
  assert.equal(run('playerDef()'),base,'monsters on another Z do not contribute')
})

test('Fleetfoot removes equipment SPD penalties and Slow; Long Shot works only with a bow', async () => {
  await ready()
  run(`(() => {
    player.equip={weapon:null,shield:{kind:'shield',base:'Buckler',def:3},
      armor:{kind:'artifact',artifactSlot:'armor',base:'Hauberk',def:9,speedPenalty:3,abilityId:null}}
    player.inventory=[];player.slowTurns=3
  })()`)
  const slowed=run('playerSpdRaw()')
  run("player.equip.armor.abilityId='fleetfoot'")
  run('player.equip.armor.identified=true;player.equip.armor.bonuses={def:3};player.equip.armor.mod="def";player.equip.armor.modAmt=2')
  assert.match(run('itemStatLine(player.equip.armor)'), /DEF 9\+5/)
  assert.doesNotMatch(run('itemStatLine(player.equip.armor)'), /SPD -|GRACE -/)
  const fleet=run('playerSpdRaw()')
  assert(fleet-slowed>=4,'removes penalties plus Slow')
  run('player.slowTurns=0')
  assert.equal(run('playerSpdRaw()'),fleet,'Slow makes no difference with Fleetfoot')
  run(`player.equip.weapon={kind:'artifact',artifactSlot:'weapon',base:'Short Bow',rangedAtk:5,
    rangedRange:6,abilityId:'long_shot'}`)
  assert.equal(run('playerBowRange()'),7)
  run('player.equip.weapon.abilityId=null')
  assert.equal(run('playerBowRange()'),6)
  run('player.equip.weapon=null')
  assert.equal(run('playerBowRange()'),0)
})

test('Dreadful Strike gives five turns of existing fear, which still respects undead immunity', async () => {
  await ready()
  assert.equal(loadJson('artifact_abilities.json').abilities.dreadful_strike.duration,5)
  run(`(() => {
    replayAnimationsDisabled=true;currentZ=0;currentCave=-1;map=surfaceMap
    enemies=[];npcs=[];occupied=new Set();player.x=40;player.y=40;player.hp=1000
    player.equip={weapon:{kind:'artifact',artifactSlot:'weapon',base:'Dagger',name:'Dagger of Dread',
      identified:true,atk:8,grace:0,abilityId:'dreadful_strike'},armor:null,shield:null}
    player.inventory=[];player.invisibleTurns=0
    map[40][40]='grass';map[40][41]='grass'
    const tpl=ENEMY_TEMPLATE_BY_NAME.Goblin
    window.dreadTarget=addEnemy({...tpl,id:'fear-target',baseName:'Goblin',name:'Goblin',
      x:41,y:40,level:0,alive:true,hp:100,maxHp:100,equipment:null})
    occupied.add(keyXY(41,40))
    window.savedDreadFns={chance,damageRoll,log}
    let count=0;chance=()=>++count===3;damageRoll=()=>5;log=()=>{}
  })()`)
  try {
    await run('playerAttackEnemy(dreadTarget)')
    assert.equal(run('dreadTarget.fearTurns'),5,'melee fear uses requested five turns')
    assert.equal(run('dreadTarget.hp'),95)
    assert.equal(run("applyEnemyFear({alive:true,hp:10,baseName:'Skeleton',name:'Skeleton'},5)"),false,
      'the shared fear application refuses undead')
  } finally {
    run('chance=savedDreadFns.chance;damageRoll=savedDreadFns.damageRoll;log=savedDreadFns.log')
  }
})

test('the single artifact RNG draw is deterministic and independent of domain order', async () => {
  await ready()
  run("rngState=897234; replayPlaying=false; replayRecording=false")
  const initial=run('rngState')
  const a=clone(run('makeArtifactItem(4)'))
  const next=run('rngState')
  run(`rngState=${initial}`)
  const b=clone(run('makeArtifactItem(4)'))
  assert.deepEqual(b,a)
  assert.equal(run('rngState'),next, 'a repeat artifact roll has the same RNG consumption')
  run(`(() => {ARTIFACT_ABILITIES.baseDomains.Buckler=['martial']})()`)
  try {
    const pool=clone(run(`artifactAbilityPool({kind:'artifact',artifactSlot:'shield',base:'Buckler'})`))
    assert(pool.includes('brace') && pool.includes('dreadful_strike'),
      'per-base domains augment slot domains instead of replacing them')
  } finally { run('delete ARTIFACT_ABILITIES.baseDomains.Buckler') }
})

test('Shadow Strike and Flurry apply only to eligible strikes and do not alter miss resolution', async () => {
  await ready()
  run(`(() => {
    replayAnimationsDisabled=true;currentZ=0;currentCave=-1;map=surfaceMap
    enemies=[];npcs=[];occupied=new Set();player.x=40;player.y=40;player.hp=1000
    player.equip={weapon:{kind:'artifact',artifactSlot:'weapon',base:'Dagger',name:'Dagger of Shadows',
      identified:true,atk:8,grace:0,abilityId:'shadow_strike'},armor:null,shield:null}
    player.inventory=[];player.godMode=false;player.invisibleTurns=3
    map[40][40]='grass';map[40][41]='grass'
    const tpl=ENEMY_TEMPLATE_BY_NAME.Goblin
    window.strikeTarget=addEnemy({...tpl,id:'strike-target',baseName:'Goblin',name:'Goblin',
      x:41,y:40,level:0,alive:true,hp:200,maxHp:200,equipment:null})
    occupied.add(keyXY(41,40))
    window.savedStrikeFns={chance,damageRoll,log};chance=()=>false;damageRoll=()=>10;log=()=>{}
  })()`)
  try {
    await run('playerAttackEnemy(strikeTarget)')
    assert.equal(run('strikeTarget.hp'),185, 'invisible Shadow Strike gives 15 instead of 10')
    run('player.invisibleTurns=0')
    await run('playerAttackEnemy(strikeTarget)')
    assert.equal(run('strikeTarget.hp'),175, 'visible hits lose the damage bonus')
    run("player.equip.weapon.abilityId='flurry'")
    await run('playerAttackEnemy(strikeTarget,true)')
    assert.equal(run('strikeTarget.hp'),160, 'the GRACE bonus strike gains 50% damage')
    await run('playerAttackEnemy(strikeTarget,false)')
    assert.equal(run('strikeTarget.hp'),150, 'normal strikes do not receive Flurry')
  } finally {run('chance=savedStrikeFns.chance;damageRoll=savedStrikeFns.damageRoll;log=savedStrikeFns.log')}
})

test('God’s Chosen prevents critical multiplier and Immovable cancels displacement', async () => {
  await ready()
  run(`(() => {
    replayAnimationsDisabled=true;currentZ=0;currentCave=-1;map=surfaceMap
    enemies=[];npcs=[];occupied=new Set();player.x=40;player.y=40;player.hp=200
    player.equip={weapon:null,shield:null,armor:null};player.inventory=[]
    const tpl=ENEMY_TEMPLATE_BY_NAME.Goblin
    window.critEnemy=addEnemy({...tpl,id:'crit-target',baseName:'Goblin',name:'Goblin',
      x:41,y:40,level:0,alive:true,hp:100,maxHp:100,equipment:null,summonedTurn:-1})
    critEnemy.shooterAbility=null;critEnemy.shooterMode=null
    window.savedCritFns={chance,damageRoll,log,playerInsideSanctuary,enemyInsideSanctuary}
    playerInsideSanctuary=()=>false;enemyInsideSanctuary=()=>false
    damageRoll=()=>10;log=()=>{}
  })()`)
  try {
    run('window.rolls=0;chance=()=>++window.rolls===2')
    run('enemyAttackPlayer(critEnemy)')
    const lostWithout=200-run('player.hp')
    assert.equal(lostWithout,20,'control attack is critical '+JSON.stringify(clone(run('({rolls:window.rolls,turn:turnCount,msg:window.testCombatMessages,passive:enemyIsPassive(critEnemy),summoned:critEnemy.summonedTurn,hp:player.hp,inside:playerInsideSanctuary(),insideEnemy:enemyInsideSanctuary(critEnemy),mode:critEnemy.shooterMode,shooter:enemyIsShooter(critEnemy)})'))))
    run(`player.hp=200;player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Tunic',def:0,abilityId:'gods_chosen'};
      window.rolls=0`)
    run('enemyAttackPlayer(critEnemy)')
    assert.equal(200-run('player.hp'),10,'the same critical is now ordinary damage')
    run(`player.equip.armor.abilityId='immovable';player.x=40;player.y=40`)
    run('enemyKnockback(critEnemy,{sx:-1,sy:0},true)')
    assert.deepEqual(clone(run('({x:player.x,y:player.y})')),{x:40,y:40})
  } finally {run('chance=savedCritFns.chance;damageRoll=savedCritFns.damageRoll;log=savedCritFns.log;playerInsideSanctuary=savedCritFns.playerInsideSanctuary;enemyInsideSanctuary=savedCritFns.enemyInsideSanctuary')}
})

// Batch 2 uses the same combat entry points as ordinary attacks. No cosmetic
// callbacks are required for these deterministic combat-rule checks.
function setupArtifactCombat(id = 'slow') {
  run(`(() => {
    replayAnimationsDisabled=true;currentZ=0;currentCave=-1;map=surfaceMap
    enemies=[];npcs=[];occupied=new Set();groundItems=[]
    player.x=40;player.y=40;player.hp=playerMaxHp();player.godMode=false
    player.invisibleTurns=0;player.artifactBraveryCharge=false
    player.equip={weapon:{kind:'artifact',artifactSlot:'weapon',base:'Dagger',
      name:'Dagger of Testing',atk:8,grace:0,identified:true,abilityId:${JSON.stringify(id)}},
      armor:null,shield:null};player.inventory=[]
    for(let y=38;y<=44;y++)for(let x=38;x<=46;x++){
      map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))
    }
    const t=ENEMY_TEMPLATE_BY_NAME.Goblin
    window.batchTarget=addEnemy({...t,id:'batch-target',baseName:'Goblin',name:'Goblin',
      x:41,y:40,level:0,alive:true,hp:200,maxHp:200,atk:8,def:10,
      spd:8,aggro:6,equipment:null,abilities:[],summonedTurn:-1})
    batchTarget.shooterAbility=null;batchTarget.shooterMode=null;batchTarget.shotsRemaining=0
    occupied.add(keyXY(41,40))
    window.batchSaved={chance,damageRoll,log,playerInsideSanctuary,enemyInsideSanctuary,enemyTurn,npcTurn}
    damageRoll=()=>10;chance=()=>false;log=()=>{}
    playerInsideSanctuary=()=>false;enemyInsideSanctuary=()=>false
  })()`)
}
function restoreArtifactCombat() {
  run(`chance=batchSaved.chance;damageRoll=batchSaved.damageRoll;log=batchSaved.log;
    playerInsideSanctuary=batchSaved.playerInsideSanctuary;
    enemyInsideSanctuary=batchSaved.enemyInsideSanctuary;enemyTurn=batchSaved.enemyTurn;
    npcTurn=batchSaved.npcTurn`)
}

test('martial Slow and archery Crippling Shot share a three-turn enemy SPD penalty', async () => {
  await ready();setupArtifactCombat('slow')
  try {
    const base=run('enemySpd(batchTarget)')
    run('chance=p=>p===0.30')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('enemySlowed(batchTarget)'),true)
    assert(run('enemySpd(batchTarget)')<base)
    const until=run('batchTarget.artifactSlowUntilTurn')
    run(`turnCount=${until-1}`)
    assert.equal(run('enemySlowed(batchTarget)'),true)
    run(`turnCount=${until}`)
    assert.equal(run('enemySpd(batchTarget)'),base)
    // A bow-only shot uses the same status, not a second poison-like status.
    run(`(() => {
      player.equip.weapon={kind:'artifact',artifactSlot:'weapon',base:'Short Bow',
        name:'Bow of Testing',rangedAtk:5,rangedRange:6,abilityId:'crippling_shot'}
      player.inventory=[createItem('arrows',{count:3})]
      batchTarget.x=44;batchTarget.y=40;batchTarget.hp=150
      occupied=new Set([keyXY(44,40)])
      chance=p=>p===0.30;enemyTurn=()=>{};npcTurn=()=>{}
    })()`)
    assert.equal(run('shootEnemy(batchTarget)'),true)
    assert.equal(run('enemySlowed(batchTarget)'),true)
    assert.equal(run('batchTarget.artifactSlowUntilTurn'),run('turnCount')+4)
  } finally {restoreArtifactCombat()}
})

test('Sunder and Blindness alter derived enemy stats without mutating base stats or doubling after save', async () => {
  await ready();setupArtifactCombat('sunder')
  try {
    const def=run('enemyDef(batchTarget)')
    for(let i=0;i<12;i++)await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.artifactSunderStacks'),10)
    assert.equal(run('enemyDef(batchTarget)'),Math.max(0,def-10))
    assert.equal(run('batchTarget.def'),10)
    run("batchTarget.artifactBlindAtkPenalty=0;batchTarget.artifactBlindAggroPenalty=false;player.equip.weapon.abilityId='blindness';chance=p=>p===.1||p===.5")
    const atk=run('enemyAtk(batchTarget)')
    const aggro=run('enemyAggroRange(batchTarget)')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('enemyAggroRange(batchTarget)'),aggro-1)
    run('chance=p=>p===.1')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('enemyAtk(batchTarget)'),atk-1)
    const saved=clone(run('buildSaveObject()'))
    assert.equal(saved.enemies.find(e=>e.id==='batch-target').aggro,aggro,'save raw AGGRO, not penalized AGGRO')
    run(`loadGameFromObject(${JSON.stringify(saved)},{isReplayInit:true})`)
    const target=run('enemies.find(e=>e.id==="batch-target")')
    assert(target)
    assert.equal(run('enemyAggroRange(enemies.find(e=>e.id==="batch-target"))'),aggro-1)
    assert.equal(run('enemyAtk(enemies.find(e=>e.id==="batch-target"))'),atk-1)
    assert.equal(run('enemyDef(enemies.find(e=>e.id==="batch-target"))'),Math.max(0,def-10))
  } finally {restoreArtifactCombat()}
})

test('Poison uses normal venom status and lifesteal heals only from actual enemy HP removed', async () => {
  await ready();setupArtifactCombat('poison')
  try {
    run('chance=p=>p===.2')
    await run('playerAttackEnemy(batchTarget)')
    assert(run('batchTarget.poisonTurns>0'))
    assert.equal(run('batchTarget.poisonDamageRemaining'),40)
    assert.equal(run('batchTarget.poisonAppliedTurn'),run('turnCount'))
    run("player.equip.weapon.abilityId='lifesteal';batchTarget.hp=5;player.hp=10;chance=p=>p===.3")
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('player.hp'),11,'only 5 actual HP removed: floor(5 / 3) = 1 healed')
  } finally {restoreArtifactCombat()}
})

test('critical Knockback moves an enemy through legal world geometry and does not award an extra melee strike', async () => {
  await ready();setupArtifactCombat('knockback')
  try {
    run('chance=p=>p===playerCriticalHitChance(batchTarget)')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.x'),42)
    assert.equal(run('occupied.has(keyXY(42,40))'),true)
    assert.equal(run('occupied.has(keyXY(41,40))'),false)
    run("batchTarget.x=41;batchTarget.hp=100;occupied=new Set([keyXY(41,40)]);map[40][42]='cavewall'")
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.x'),41,'wall prevents the push')
  } finally {restoreArtifactCombat()}
})

test('Enrage, both Braveries and Deadeye use current HP, strength and stationary conditions', async () => {
  await ready();setupArtifactCombat('enrage')
  try {
    run('damageRoll=atk=>atk;chance=()=>false;player.baseAtk=20;player.hp=playerMaxHp()')
    const full=run('artifactMeleeDamageMultiplier(batchTarget)')
    assert.equal(full,1)
    run('player.hp=Math.floor(playerMaxHp()*.2)')
    assert.equal(run('artifactMeleeDamageMultiplier(batchTarget)'),1.25)
    run("player.equip.weapon.abilityId='martial_bravery';batchTarget.atk=100;batchTarget.def=70")
    assert.equal(run('martialBraveryActive(batchTarget)'),true)
    run("player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Tunic',def:0,abilityId:'bulwark_bravery'}")
    run('player.hp=500;player.maxHp=500;batchTarget.hp=200;batchTarget.summonedTurn=-1')
    run('enemyAttackPlayer(batchTarget)')
    assert.equal(run('player.artifactBraveryCharge'),true,'stronger enemy damage prepares next strike')
    run('damageRoll=()=>10;chance=()=>false')
    const old=run('batchTarget.hp')
    await run('playerAttackEnemy(batchTarget)')
    assert(run('batchTarget.hp')<old-10,'Bravery boosts next successful hit')
    assert.equal(run('player.artifactBraveryCharge'),false)
    run("player.equip.weapon={kind:'artifact',artifactSlot:'weapon',base:'Short Bow',rangedAtk:5,rangedRange:6,abilityId:'deadeye'}")
    run('player.inventory=[createItem("arrows",{count:2})];batchTarget.x=44;batchTarget.y=40;occupied=new Set([keyXY(44,40)])')
    const now=run('turnCount')
    run(`player.lastPositionChangeTurn=${now}`)
    assert.equal(run('playerHeldPosition()'),false)
    run('turnCount+=2')
    assert.equal(run('playerHeldPosition()'),true)
    assert.equal(run('artifactRule("deadeye","hitBonus")'),.15)
  } finally {restoreArtifactCombat()}
})

test('artifact combat RNG, enemy status and player bravery charge replay exactly from the same save', async () => {
  await ready();setupArtifactCombat('blindness')
  try {
    run('chance=batchSaved.chance;damageRoll=batchSaved.damageRoll;log=()=>{}')
    run(`(() => {
      rngState=987651;player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Tunic',def:0,
        abilityId:'bulwark_bravery'}
      player.artifactBraveryCharge=true
    })()`)
    const snapshot=clone(run('buildSaveObject()'))
    // Compare post-melee states without animation callbacks, not just damage.
    await run('playerAttackEnemy(batchTarget)')
    const first=clone(run(`({rngState,charge:player.artifactBraveryCharge,
      hp:enemies.find(e=>e.id==='batch-target')?.hp,
      blindAtk:enemies.find(e=>e.id==='batch-target')?.artifactBlindAtkPenalty,
      blindAggro:enemies.find(e=>e.id==='batch-target')?.artifactBlindAggroPenalty})`))
    run(`loadGameFromObject(${JSON.stringify(snapshot)},{isReplayInit:true})`)
    run('replayAnimationsDisabled=true;batchTarget=enemies.find(e=>e.id==="batch-target")')
    await run('playerAttackEnemy(batchTarget)')
    const second=clone(run(`({rngState,charge:player.artifactBraveryCharge,
      hp:enemies.find(e=>e.id==='batch-target')?.hp,
      blindAtk:enemies.find(e=>e.id==='batch-target')?.artifactBlindAtkPenalty,
      blindAggro:enemies.find(e=>e.id==='batch-target')?.artifactBlindAggroPenalty})`))
    assert.deepEqual(second,first)
  } finally {restoreArtifactCombat()}
})

test('Deadeye deals extra damage on an actual shot only while holding position', async () => {
  await ready();setupArtifactCombat('long_shot')
  try {
    run(`(() => {
      player.equip.weapon={kind:'artifact',artifactSlot:'weapon',base:'Short Bow',
        rangedAtk:5,rangedRange:6,abilityId:'deadeye'}
      player.inventory=[createItem('arrows',{count:3})]
      batchTarget.x=44;batchTarget.y=40;occupied=new Set([keyXY(44,40)])
      chance=()=>false;damageRoll=()=>10;enemyTurn=()=>{};npcTurn=()=>{}
      player.lastPositionChangeTurn=turnCount-3
    })()`)
    assert.equal(run('shootEnemy(batchTarget)'),true)
    assert.equal(run('batchTarget.hp'),185,'stationary Deadeye shot deals 15 instead of 10 damage')
    run('player.lastPositionChangeTurn=turnCount')
    assert.equal(run('shootEnemy(batchTarget)'),true)
    assert.equal(run('batchTarget.hp'),175,'shot after moving loses Deadeye damage')
    assert.equal(run('player.inventory.find(item=>item.kind==="arrows")?.count'),1)
  } finally {restoreArtifactCombat()}
})

test('Batch 3: shield powers extend the same block roll and bash without weapon procs', async () => {
  await ready();setupArtifactCombat('riposte')
  try {
    run(`(() => {
      player.equip.shield={kind:'artifact',artifactSlot:'shield',base:'Buckler',def:2,
        identified:true,abilityId:'shield_mastery'}
      player.equip.armor=null;player.hp=100;player.maxHp=100
      batchTarget.equipment={kind:'weapon',base:'Club',atk:2,grace:1}
      damageRoll=()=>12;chance=()=>false
    })()`)
    assert.equal(run('shieldingBlockChance(batchTarget)'),.10)
    run("player.equip.shield.abilityId='counterguard'")
    assert.equal(run('shieldingBlockChance(batchTarget)'),.15)
    run("batchTarget.equipment={...batchTarget.equipment,kind:'artifact',artifactSlot:'weapon'}")
    assert.equal(run('shieldingBlockChance(batchTarget)'),.15,'artifact weapons also count as armed')
    run('batchTarget.equipment=null')
    assert.equal(run('shieldingBlockChance(batchTarget)'),0)
    run(`(() => {
      player.equip.shield.abilityId='shield_bash'
      chance=p=>p===shieldingBlockChance(batchTarget)||p===.5
      batchTarget.hp=200;batchTarget.equipment=null
      player.combatSkills.shielding=100
    })()`)
    const hp=run('batchTarget.hp'), pHP=run('player.hp')
    run('enemyAttackPlayer(batchTarget)')
    assert(run('batchTarget.hp') < hp, 'successful block triggers shield counterattack')
    assert.equal(run('player.hp'),pHP-4,'shield block still reduces damage to a third')
    assert.equal(run('player.artifactRiposteReady'),true,'block prepares the next Riposte')
    run('chance=()=>false;damageRoll=()=>10')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('player.artifactRiposteReady'),false)
    assert.equal(run('batchTarget.hp'),hp-12-15,'Riposte improves one damaging melee hit')
  } finally {restoreArtifactCombat()}
})

test('Batch 3: HP-loss charges collect from poison and Blood Pact cost charges the next hit', async () => {
  await ready();setupArtifactCombat('blood_pact')
  try {
    run(`(() => {
      player.maxHp=100;player.hp=80;player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Robe',def:0,
        identified:true,abilityId:'blood_reservoir'}
      player.artifactBloodReservoirStored=0;player.artifactRetributionStored=0
      player.artifactPainEaterHits=0
      chance=()=>false;damageRoll=()=>10
    })()`)
    assert.equal(run('artifactLosePlayerHp(8)'),8)
    assert.equal(run('player.artifactBloodReservoirStored'),2)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.hp'),186,'base 10, stored 2 and blood pact bonus 2')
    assert.equal(run('player.hp'),70,'lost eight HP plus pact cost 2 based on enemy maximum HP')
    assert.equal(run('player.artifactBloodReservoirStored'),.5,'cost accumulates only for next strike')
    run(`(() => {player.equip.armor.abilityId='pain_eater';player.artifactPainEaterHits=0;
      player.artifactPainAttackBonus=0})()`)
    run('artifactLosePlayerHp(1);artifactLosePlayerHp(2)')
    assert.equal(run('player.artifactPainEaterHits'),2)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.hp'),172,'pain eater +2 and pact bonus +2 on first strike')
    assert.equal(run('player.artifactPainEaterHits'),1,'pact cost feeds next action')
    assert.equal(run('player.artifactPainAttackBonus'),0)
    run(`(() => {player.equip.weapon.abilityId='retribution';player.equip.armor=null;
      player.artifactRetributionStored=0})()`)
    run('artifactLosePlayerHp(10);artifactLosePlayerHp(4)')
    assert.equal(run('player.artifactRetributionStored'),14)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.hp'),155,'retribution adds floor(14/2)=7 to base 10')
    assert.equal(run('player.artifactRetributionStored'),0)
  } finally {restoreArtifactCombat()}
})

test('Batch 3: defensive wards retain cooldown after swapping and protect only eligible hits', async () => {
  await ready();setupArtifactCombat('riposte')
  try {
    run(`(() => {player.maxHp=100;player.hp=100;player.equip.armor={kind:'artifact',artifactSlot:'armor',
      base:'Robe',def:0,abilityId:'sacred_aegis',identified:true};chance=()=>false;damageRoll=()=>10})()`)
    assert.equal(run('artifactIncomingHit(10).absorbed'),true)
    assert.equal(run('player.artifactSacredReadyTurn'),run('turnCount')+10)
    assert.equal(run('artifactIncomingHit(10).damage'),10)
    const readyTurn=run('player.artifactSacredReadyTurn')
    run(`(() => {player.equip.armor=null;player.equip.armor={kind:'artifact',artifactSlot:'armor',
      base:'Jacket',def:0,abilityId:'sacred_aegis',identified:true}})()`)
    assert.equal(run('artifactIncomingHit(10).absorbed'),false,'swapping cannot recharge ward')
    run(`turnCount=${readyTurn}`)
    assert.equal(run('artifactIncomingHit(10).absorbed'),true,'ward recharges after ten world turns')
    run(`(() => {player.equip.armor.abilityId='bulwark_evasion';player.artifactEvasionPrepared=true;
      chance=p=>p===.30})()`)
    assert.equal(run('artifactIncomingHit(10).evaded'),true)
    assert.equal(run('player.artifactEvasionPrepared'),false)
    assert.equal(run('artifactIncomingHit(10).evaded'),false,'prepared dodge is one-use')
    run("player.equip.armor.abilityId='rhythm_guard';player.artifactRhythmGuardReady=true")
    assert.equal(run('artifactIncomingHit(10).damage'),5)
    assert.equal(run('player.artifactRhythmGuardReady'),false)
  } finally {restoreArtifactCombat()}
})

test('Batch 3: Last Stand triggers on surviving threshold crossing, never triggering hit', async () => {
  await ready();setupArtifactCombat('riposte')
  try {
    run(`(() => {player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Robe',def:0,
      abilityId:'last_stand',identified:true};player.maxHp=100;player.hp=30})()`)
    assert.equal(run('artifactLosePlayerHp(8)'),8)
    assert.equal(run('player.hp'),22)
    assert.equal(run('artifactLastStandActive()'),true)
    assert.equal(run('artifactLosePlayerHp(8)'),4,'periodic/non-direct damage is reduced')
    assert.equal(run('player.hp'),18)
    assert.equal(run('artifactLosePlayerHp(2,{cost:true})'),2,'HP costs bypass the reduction')
    assert.equal(run('artifactIncomingHit(10).damage'),5,'direct hit mitigated at impact')
    const expiry=run('player.artifactLastStandUntilTurn')
    const cd=run('player.artifactLastStandCooldownUntil')
    run(`turnCount=${expiry}`)
    assert.equal(run('artifactLastStandActive()'),false)
    run('player.hp=30;artifactLosePlayerHp(8)')
    assert.equal(run('player.artifactLastStandCooldownUntil'),cd,'cooldown prevents retrigger')
    run(`turnCount=${cd};player.hp=30;artifactLosePlayerHp(8)`)
    assert.equal(run('artifactLastStandActive()'),true)
    run('player.hp=5;player.artifactLastStandUntilTurn=0;player.artifactLastStandCooldownUntil=0')
    assert.equal(run('artifactLosePlayerHp(50)'),5)
    assert.equal(run('artifactLastStandActive()'),false,'lethal damage never grants Last Stand')
  } finally {restoreArtifactCombat()}
})

test('Batch 3: Boneplate and Plague Mail only count current-level nearby creatures', async () => {
  await ready();setupArtifactCombat('riposte')
  try {
    run(`(() => {player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Robe',def:0,
      abilityId:'boneplate',identified:true};batchTarget.hp=5})()`)
    const base=run('playerDef()')
    run('killEnemy(batchTarget,false,"trap")')
    assert.equal(run('artifactBoneplateStacks()'),1)
    assert.equal(run('playerDef()'),base+1)
    const snapshot=clone(run('buildSaveObject()'))
    run(`loadGameFromObject(${JSON.stringify(snapshot)},{isReplayInit:true})`)
    assert.equal(run('artifactBoneplateStacks()'),1)
    run('turnCount=player.artifactBoneplateExpiries[0]')
    assert.equal(run('playerDef()'),base,'Boneplate expires independently')
    run(`(() => {
      player.equip.armor.abilityId='plague_mail';currentZ=0;map=surfaceMap;
      const template=ENEMY_TEMPLATE_BY_NAME.Goblin
      enemies=[{...template,id:'poison-near',alive:true,hp:10,maxHp:10,x:41,y:40,
        level:0,poisonTurns:4},{...template,id:'poison-far',alive:true,hp:10,maxHp:10,
        x:43,y:40,level:0,poisonTurns:4},{...template,id:'poison-below',alive:true,hp:10,
        x:40,y:41,level:-1,poisonTurns:4}]
    })()`)
    assert.equal(run('playerDef()'),base+1)
    run(`(() => {
      const e=enemies[0]
      e.abilities=['poison']
      player.poisonTurns=0
      chance=()=>false
      applyEnemyPoison(e)
    })()`)
    assert(run('player.poisonTurns>0'),'Plague Mail makes eligible venom certain even when normal proc rolls false')
    run('enemies[0].poisonTurns=0')
    assert.equal(run('playerDef()'),base)
    run("player.equip.armor.abilityId='boneplate';enemies[0].hp=0")
    run('killEnemy(enemies[0],false,"trap")')
    assert.equal(run('artifactBoneplateStacks()'),1)
    run('enemies.forEach(e=>e.level=-1);player.artifactBoneplateExpiries=[]')
    assert.equal(run('playerDef()'),base)
  } finally {restoreArtifactCombat()}
})

test('Batch 3: save and replay retain combat charges, independent expiries and recharges', async () => {
  await ready();setupArtifactCombat('retribution')
  try {
    run(`(() => {player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Robe',def:0,
      identified:true,abilityId:'blood_reservoir'};player.artifactRetributionStored=17;
      player.artifactBloodReservoirStored=3.25;player.artifactPainEaterHits=2;
      player.artifactRiposteReady=true;player.artifactRhythmGuardReady=true;
      player.artifactEvasionPrepared=true;player.artifactSacredReadyTurn=turnCount+7;
      player.artifactLastStandCooldownUntil=turnCount+45;
      player.artifactLastStandUntilTurn=turnCount+2;
      player.artifactBoneplateExpiries=[turnCount+4,turnCount+9]})()`)
    const snapshot=clone(run('buildSaveObject()'))
    assert.equal(snapshot.version,run('self.VAGABOND_SAVE_VERSION'))
    const fields=['artifactRetributionStored','artifactBloodReservoirStored',
      'artifactPainEaterHits','artifactRiposteReady','artifactRhythmGuardReady',
      'artifactEvasionPrepared','artifactSacredReadyTurn','artifactLastStandCooldownUntil',
      'artifactLastStandUntilTurn','artifactBoneplateExpiries']
    run(`loadGameFromObject(${JSON.stringify(snapshot)},{isReplayInit:true})`)
    run('replayAnimationsDisabled=true')
    for (const field of fields) assert.deepEqual(clone(run(`player.${field}`)),snapshot.player[field],field)
    run('chance=()=>false;damageRoll=()=>10')
    const seeded=run('rngState')
    await run('playerAttackEnemy(enemies.find(e=>e.id==="batch-target"))')
    const first=clone(run(`({hp:enemies.find(e=>e.id==='batch-target')?.hp,
      playerHp:player.hp,charge:player.artifactRetributionStored,rngState})`))
    run(`loadGameFromObject(${JSON.stringify(snapshot)},{isReplayInit:true})`)
    run('replayAnimationsDisabled=true;chance=()=>false;damageRoll=()=>10')
    assert.equal(run('rngState'),seeded)
    await run('playerAttackEnemy(enemies.find(e=>e.id==="batch-target"))')
    const second=clone(run(`({hp:enemies.find(e=>e.id==='batch-target')?.hp,
      playerHp:player.hp,charge:player.artifactRetributionStored,rngState})`))
    assert.deepEqual(second,first)
  } finally {restoreArtifactCombat()}
})

test('Batch 3: lethal Blood Pact still kills its target, prevents GRACE follow-up and kills player', async () => {
  await ready();setupArtifactCombat('blood_pact')
  try {
    run(`(() => {player.maxHp=100;player.hp=1;batchTarget.hp=4;damageRoll=()=>10;chance=()=>false;
      window.batch3SavedDie=die;window.batch3DeathCause=null;
      die=(source,cause)=>{window.batch3DeathCause=cause||'enemy'}
    })()`)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('enemies.some(e=>e.id==="batch-target")'),false,'fatal pact resolves its killing blow')
    assert.equal(run('player.hp'),0,'pact cost can kill the player')
    assert.equal(run('batch3DeathCause'),'blood_pact')
  } finally {
    run('die=batch3SavedDie')
    restoreArtifactCombat()
  }
})

test('Batch 3: two strikes charge one Rhythm Guard and do not re-charge from AoE or missed strikes', async () => {
  await ready();setupArtifactCombat('riposte')
  run(`globalThis.rhythmPresentation={spawnDamageNumber,replayAnimationsDisabled,popups:[]}
    replayAnimationsDisabled=false
    spawnDamageNumber=(x,y,label)=>rhythmPresentation.popups.push(label)`)
  try {
    run(`(() => {player.equip.armor={kind:'artifact',artifactSlot:'armor',
      base:'Robe',def:0,abilityId:'rhythm_guard',identified:true}})()`)
    run('artifactOnPlayerAttack();artifactOnDirectPlayerHit()')
    assert.equal(run('player.artifactRhythmGuardReady'),false)
    run('artifactOnDirectPlayerHit()')
    assert.equal(run('player.artifactRhythmGuardReady'),true)
    run('artifactOnPlayerAttack()')
    assert.equal(run('player.artifactRhythmGuardReady'),true,'ready guard stays active across actions')
    run('artifactOnDirectPlayerHit();artifactOnDirectPlayerHit();chance=()=>false')
    assert.equal(run('artifactIncomingHit(12).damage'),6)
    assert.deepEqual(clone(run('rhythmPresentation.popups')),['Rhythm Guard'])
    assert.equal(run('artifactIncomingHit(12).damage'),12)
    run('artifactOnDirectPlayerHit()')
    assert.equal(run('player.artifactRhythmGuardReady'),false)
  } finally {
    run('({spawnDamageNumber,replayAnimationsDisabled}=rhythmPresentation)')
    restoreArtifactCombat()
  }
})

test('Batch 4: Executioner fires only on the first threshold crossing and Flurry excludes its extra hit', async () => {
  await ready();setupArtifactCombat('executioner')
  run('window.batchExtraAttackOriginal = canGetExtraWeaponAttack')
  try {
    run(`(() => {batchTarget.maxHp=100;batchTarget.hp=26;
      chance=()=>false;damageRoll=()=>7;canGetExtraWeaponAttack=()=>false})()`)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.hp'),12,'the crossing gives one seven-damage extra strike')
    assert.equal(run('batchTarget.artifactExecutionerUsed'),true)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.hp'),5,'hitting an already weakened enemy gives no extra strike')
    run('batchTarget.hp=100;batchTarget.maxHp=100;player.equip.weapon.abilityId="flurry";damageRoll=()=>10')
    await run('playerAttackEnemy(batchTarget,"executioner")')
    assert.equal(run('batchTarget.hp'),90,'Executioner bonus strike is not a Flurry strike')
    await run('playerAttackEnemy(batchTarget,true)')
    assert.equal(run('batchTarget.hp'),75,'the original boolean GRACE API still receives Flurry')
  } finally {
    run('canGetExtraWeaponAttack = window.batchExtraAttackOriginal')
    restoreArtifactCombat()
  }
})

test('Batch 4: Cleave hits only shared adjacent targets, using individual DEF without secondary weapon procs', async () => {
  await ready();setupArtifactCombat('cleave')
  try {
    run(`(() => {
      const t=ENEMY_TEMPLATE_BY_NAME.Goblin
      for (const [id,x,y,z] of [['a',41,41,0],['b',40,41,0],['far',42,40,0],['below',40,41,-1]]) {
        const other=addEnemy({...t,id:'cleave-'+id,baseName:'Goblin',name:'Goblin',
          x,y,level:z,alive:true,hp:40,maxHp:40,def:10,equipment:null,
          summonedTurn:-1,abilities:[],meleeHitXpGranted:0})
        if(z===0)occupied.add(keyXY(x,y))
      }
      window.cleaveRolls=[]
      chance=()=>false
      damageRoll=(atk,def)=>{
        cleaveRolls.push({atk,def})
        return cleaveRolls.length===1 ? 20 : Math.round(atk*10/(10+def))
      }
    })()`)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.hp'),180)
    assert.equal(run('enemies.find(e=>e.id==="cleave-a").hp'),34)
    assert.equal(run('enemies.find(e=>e.id==="cleave-b").hp'),34)
    assert.equal(run('enemies.find(e=>e.id==="cleave-far").hp'),40)
    assert.equal(run('enemies.find(e=>e.id==="cleave-below").hp'),40)
    assert.deepEqual(clone(run('cleaveRolls.slice(1).map(r=>r.atk)')),[12,12],
      'all secondary targets receive 60% before their own DEF')
  } finally {restoreArtifactCombat()}
})

test('Batch 4: Soulburst is wall-blocked, cannot chain, and never damages the player', async () => {
  await ready();setupArtifactCombat('soulburst')
  try {
    run(`(() => {
      batchTarget.hp=5; batchTarget.maxHp=20;player.hp=40
      const t=ENEMY_TEMPLATE_BY_NAME.Goblin
      for (const [id,x,y,hp] of [['near',43,41,3],['near2',42,41,20],
          ['blocked',44,40,20],['chain',45,41,20],['below',42,40,20]]) {
        const other=addEnemy({...t,id:'burst-'+id,baseName:'Goblin',name:'Goblin',
          x,y,level:id==='below'?-1:0,alive:true,hp,maxHp:20,def:0,equipment:null,
          summonedTurn:-1,abilities:[]})
        if(id!=='below')occupied.add(keyXY(x,y))
      }
      map[40][43]='cavewall'
      window.burstRollCount=0
      chance=()=>false
      damageRoll=(atk,def)=> ++burstRollCount===1 ? 20 : Math.max(1,Math.round(atk))
    })()`)
    const hp=run('player.hp')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('enemies.some(e=>e.id==="batch-target")'),false)
    assert.equal(run('enemies.some(e=>e.id==="burst-near")'),false,'one splash victim died')
    assert.equal(run('enemies.find(e=>e.id==="burst-near2").hp'),10,'splash is 50% of finishing damage')
    assert.equal(run('enemies.find(e=>e.id==="burst-blocked").hp'),20,'wall blocks explosion')
    assert.equal(run('enemies.find(e=>e.id==="burst-chain").hp'),20,'blast kills never cause a new blast')
    assert.equal(run('enemies.find(e=>e.id==="burst-below").hp'),20,'blast cannot reach another Z')
    assert.equal(run('player.hp'),hp,'Soulburst does not hit the player')
  } finally {restoreArtifactCombat()}
})

test('Soulburst deals at least 10% of the victim maximum HP before each target DEF', async () => {
  await ready();setupArtifactCombat('soulburst')
  try {
    run(`(() => {
      batchTarget.hp=5; batchTarget.maxHp=100
      const t=ENEMY_TEMPLATE_BY_NAME.Goblin
      const near=addEnemy({...t,id:'floor-near',baseName:'Goblin',name:'Goblin',x:43,y:41,level:0,
        alive:true,hp:30,maxHp:30,def:10,equipment:null,summonedTurn:-1,abilities:[]})
      occupied.add(keyXY(43,41))
      window.floorRolls=[]
      chance=()=>false
      damageRoll=(atk,def)=>{ floorRolls.push([atk,def]); return floorRolls.length===1 ? 12 : Math.max(1,Math.round(atk)) }
    })()`)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('enemies.some(e=>e.id==="batch-target")'),false)
    assert.equal(run('enemies.find(e=>e.id==="floor-near").hp'),20,
      '50% of a 12-damage finishing blow is 6, but the 10% maximum-HP floor raises strength to 10')
    assert.equal(run('floorRolls[1][0]'),10,'floor strength is 10% of the victim max HP')
  } finally {restoreArtifactCombat()}
})

test('Batch 4: Binding suppresses flee/theft temporarily and movement clears all affected enemies', async () => {
  await ready();setupArtifactCombat('binding')
  try {
    run('batchTarget.abilities=["flee","thief"];chance=()=>false;damageRoll=()=>5')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.artifactBound'),true)
    assert.equal(run('enemyHasAbility(batchTarget,"thief")'),false)
    assert.equal(run('enemyHasAbility(batchTarget,"flee")'),false)
    assert.equal(run('enemyIsFleeing(batchTarget)'),false)
    const saved=clone(run('buildSaveObject()'))
    run(`loadGameFromObject(${JSON.stringify(saved)},{isReplayInit:true})`)
    assert.equal(run('enemies.find(e=>e.id==="batch-target").artifactBound'),true)
    run('markPlayerPositionChanged()')
    assert.equal(run('enemies.find(e=>e.id==="batch-target").artifactBound'),false)
    assert.equal(run('enemyHasAbility(enemies.find(e=>e.id==="batch-target"),"thief")'),true)
    assert.equal(run('enemyHasAbility(enemies.find(e=>e.id==="batch-target"),"flee")'),true)
  } finally {restoreArtifactCombat()}
})

test('Batch 4: Death Veil extends only existing invisibility on direct melee kills', async () => {
  await ready();setupArtifactCombat('death_veil')
  try {
    run('player.equip.weapon.abilityId="riposte";player.equip.armor={kind:"artifact",artifactSlot:"armor",base:"Robe",def:0,identified:true,abilityId:"death_veil"};batchTarget.hp=5;player.invisibleTurns=4;chance=()=>false;damageRoll=()=>10')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('player.invisibleTurns'),9)
    run('batchTarget.hp=5;batchTarget.alive=true;enemies.push(batchTarget);occupied.add(keyXY(batchTarget.x,batchTarget.y));player.invisibleTurns=0')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('player.invisibleTurns'),0,'the power cannot grant invisibility from nothing')
  } finally {restoreArtifactCombat()}
})

test('Batch 4: Martial Evasion steps after melee resolution, but Elusive grants a no-turn step', async () => {
  await ready();setupArtifactCombat('martial_evasion')
  try {
    run(`(() => {window.batch4EnemyTurns=0;enemyTurn=()=>{batch4EnemyTurns++};
      chance=p=>p===.3;damageRoll=()=>10})()`)
    await run('tryMove(1,0)')
    assert.equal(run('batchTarget.hp'),190)
    assert.notDeepEqual(clone(run('({x:player.x,y:player.y})')),{x:40,y:40},
      'Evasion moves after the attack, not before damage')
    assert.equal(run('batch4EnemyTurns'),1,'the whole attack still advances the enemy clock only once')
    assert.equal(run('player.artifactMartialEvasionPending'),false)
    run(`(() => {player.x=40;player.y=40;player.equip.weapon.abilityId='riposte';
      player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Robe',def:0,
        identified:true,abilityId:'elusive'};player.artifactElusiveReady=false;
      enemyTurn=()=>{batch4EnemyTurns++};chance=()=>true})()`)
    run('enemyAttackPlayer(batchTarget)')
    assert.equal(run('player.artifactElusiveReady'),true)
    const before=run('batch4EnemyTurns')
    await run('tryMove(0,1)')
    assert.deepEqual(clone(run('({x:player.x,y:player.y})')),{x:40,y:41})
    assert.equal(run('batch4EnemyTurns'),before,'Elusive free step consumes no enemy turn')
    assert.equal(run('player.artifactElusiveReady'),false)
    run('player.artifactElusiveReady=true;recordReplayAction({type:"skipTurn"})')
    assert.equal(run('player.artifactElusiveReady'),false,'another action forfeits the opportunity')
  } finally {restoreArtifactCombat()}
})

test('Batch 4: save and deterministic replay preserve execution markers and movement opportunities', async () => {
  await ready();setupArtifactCombat('executioner')
  try {
    run(`(() => {
      batchTarget.maxHp=100;batchTarget.hp=27;batchTarget.artifactExecutionerUsed=true
      batchTarget.artifactBound=true;player.artifactElusiveReady=true
      player.artifactMartialEvasionPending=true;rngState=91822
    })()`)
    const saved=clone(run('buildSaveObject()'))
    assert.equal(saved.version,run('self.VAGABOND_SAVE_VERSION'))
    assert.equal(saved.player.artifactElusiveReady,true)
    assert.equal(saved.player.artifactMartialEvasionPending,true)
    assert.equal(saved.enemies.find(e=>e.id==='batch-target').artifactExecutionerUsed,true)
    assert.equal(saved.enemies.find(e=>e.id==='batch-target').artifactBound,true)
    run('chance=batchSaved.chance;damageRoll=batchSaved.damageRoll')
    await run('playerAttackEnemy(batchTarget)')
    const first=clone(run(`({rngState,targetHp:batchTarget.hp,
      used:batchTarget.artifactExecutionerUsed,bound:batchTarget.artifactBound})`))
    run(`loadGameFromObject(${JSON.stringify(saved)},{isReplayInit:true})`)
    run('batchTarget=enemies.find(e=>e.id==="batch-target");replayAnimationsDisabled=true')
    assert.equal(run('player.artifactElusiveReady'),true)
    assert.equal(run('player.artifactMartialEvasionPending'),true)
    await run('playerAttackEnemy(batchTarget)')
    const second=clone(run(`({rngState,targetHp:batchTarget.hp,
      used:batchTarget.artifactExecutionerUsed,bound:batchTarget.artifactBound})`))
    assert.deepEqual(second,first)
  } finally {restoreArtifactCombat()}
})


test('Batch 5: control abilities reuse enemy action, spells and status persistence', async () => {
  await ready(); setupArtifactCombat('petrifying_strike')
  try {
    run(`(() => {chance=p=>p===0.15;damageRoll=()=>4;batchTarget.hp=200;
      batchTarget.abilities=['weaken'];batchTarget.summonedTurn=-1})()`)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.artifactPetrified'),true)
    const before=clone(run('({x:batchTarget.x,y:batchTarget.y,hp:player.hp})'))
    run('enemyTurn()')
    assert.equal(run('batchTarget.artifactPetrified'),false,'next opportunity is spent')
    assert.deepEqual(clone(run('({x:batchTarget.x,y:batchTarget.y,hp:player.hp})')),before,
      'the petrified enemy cannot attack or move')
    run('player.equip.weapon.abilityId="silence";chance=p=>p===0.30')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.artifactSilencedUntilTurn>turnCount'),true)
    assert.equal(run('tryEnemySpell(batchTarget)'),false,'silence blocks ordinary spellcasting')
    run(`(() => {batchTarget.abilities=['summon','healSelf'];batchTarget.hp=1;batchTarget.healSelfUsed=false;
      batchTarget.summonUsed=false;window.silenceRolls=0;chance=()=>{silenceRolls++;return true}})()`)
    assert.equal(run('tryEnemyHealSelf(batchTarget)'),false,'silence blocks healing magic')
    assert.equal(run('tryEnemySummon(batchTarget)'),false,'silence blocks summoning')
    assert.equal(run('silenceRolls'),0,'silence suppresses magic before RNG')
    const snapshot=clone(run('buildSaveObject()'))
    assert.equal(snapshot.enemies.find(e=>e.id==='batch-target').artifactSilencedUntilTurn,
      run('batchTarget.artifactSilencedUntilTurn'))
    run(`loadGameFromObject(${JSON.stringify(snapshot)},{isReplayInit:true})`)
    assert.equal(run('enemies.find(e=>e.id==="batch-target").artifactSilencedUntilTurn>turnCount'),true)
  } finally {restoreArtifactCombat()}
})

test('Batch 5: confused enemies have 50/25/25 action outcomes with no cross-level attacks', async () => {
  await ready();setupArtifactCombat('confusion')
  try {
    run(`(() => {batchTarget.artifactConfusedUntilTurn=turnCount+4
      window.friend=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,
        id:'confusion-friend',name:'Goblin',baseName:'Goblin',x:42,y:40,level:0,
        alive:true,hp:40,maxHp:40,equipment:null,abilities:[],summonedTurn:-1})
      friend.shooterAbility=null;friend.shooterMode=null;friend.shotsRemaining=0
      occupied.add(keyXY(42,40));window.oldConfusionRng=rng
      rng=()=>.9;damageRoll=()=>8})()`)
    assert.equal(run('artifactConfusedEnemyAction(batchTarget)'),true)
    assert.equal(run('friend.hp'),32)
    run('friend.level=-1;friend.hp=40')
    assert.equal(run('artifactConfusedEnemyAction(batchTarget)'),true,'no enemy target consumes the action')
    assert.equal(run('friend.hp'),40,'the effect never crosses Z')
    run('rng=()=>.1')
    assert.equal(run('artifactConfusedEnemyAction(batchTarget)'),false,'50% preserves normal action')
    const snapshot=clone(run('buildSaveObject()'))
    assert.equal(snapshot.enemies.find(e=>e.id==='batch-target').artifactConfusedUntilTurn,
      run('batchTarget.artifactConfusedUntilTurn'))
  } finally {run('rng=oldConfusionRng');restoreArtifactCombat()}
})

test('Batch 5: disarm drops the exact weapon once and removes equipment stats', async () => {
  await ready();setupArtifactCombat('disarm')
  try {
    run(`(() => {const weapon={kind:'weapon',base:'Club',name:'Heavy Club',tier:2,atk:9,mod:'atk',modAmt:2}
      applyEnemyEquipment(batchTarget,weapon);window.disarmedWeapon=weapon;
      chance=p=>p===0.10;damageRoll=()=>2})()`)
    const before=run('enemyAtk(batchTarget)')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.artifactDisarmed'),true)
    assert.equal(run('batchTarget.equipment'),null)
    assert.ok(run('enemyAtk(batchTarget)') < before)
    assert.equal(run('groundItems.filter(g=>g.item===disarmedWeapon).length'),1)
    assert.equal(run('groundItems.filter(g=>g.item===disarmedWeapon)[0].level'),0)
    assert.equal(run('batchTarget.artifactDisarmed'),true)
    run('chance=()=>false;killEnemy(batchTarget)')
    assert.equal(run('groundItems.filter(g=>g.item===disarmedWeapon).length'),1,
      'ordinary enemy loot cannot duplicate the dropped weapon')
    const item=clone(run('groundItems.find(g=>g.item===disarmedWeapon).item'))
    assert.equal(item.name,'Heavy Club')
  } finally {restoreArtifactCombat()}
})

test('credited melee Disarm converts prefixed equipment only once', async () => {
  await ready();setupArtifactCombat('disarm')
  try {
    run(`(() => {
      batchTarget.prefix='Brutal';batchTarget.name='Brutal Goblin';batchTarget.gearScale=.5
      const weapon={kind:'weapon',base:'Club',name:'Mighty Club',tier:2,baseValue:50,atk:9,mod:'atk',modAmt:2}
      applyEnemyEquipment(batchTarget,weapon);window.disarmedWeapon=weapon
      const probability=enemyGearArtifactChance(monsterLootStrength(enemyPermanentStats(batchTarget)),playerMf())
      chance=p=>p===artifactRule('disarm','chance')||p===probability;damageRoll=()=>2
    })()`)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.gearArtifactConversionChecked'),true)
    assert.equal(run('batchTarget.equipment'),null)
    assert.equal(run('disarmedWeapon.kind'), 'artifact')
    assert.equal(run('disarmedWeapon.modAmt'),2)
    assert.equal(run('groundItems.filter(g=>g.item===disarmedWeapon).length'),1)
    run(`applyEnemyEquipment(batchTarget,{kind:'shield',base:'Buckler',name:'Buckler',tier:1,baseValue:30,def:3})
      chance=()=>true;batchTarget.hp=0;killEnemy(batchTarget,true,'melee')`)
    assert.equal(run('player.inventory.some(i=>i.kind==="shield"&&i.base==="Buckler")'),true)
    assert.equal(run('groundItems.filter(g=>g.item===disarmedWeapon).length'),1)
  } finally {restoreArtifactCombat()}
})

test('Batch 5: Fear Aura spreads once per turn without chains and Fear Eater boosts ATK', async () => {
  await ready();setupArtifactCombat('dreadful_strike')
  try {
    run(`(() => {player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Tunic',
      def:0,identified:true,abilityId:'fear_aura'}
      window.fearNeighbor=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,id:'fear-neighbor',
      name:'Goblin',baseName:'Goblin',x:42,y:40,level:0,alive:true,hp:50,maxHp:50,
      equipment:null,summonedTurn:-1,abilities:[]})
      fearNeighbor.shooterAbility=null;fearNeighbor.shotsRemaining=0
      occupied.add(keyXY(42,40));batchTarget.fearTurns=3;chance=()=>true})()`)
    run('takeFearTurn(batchTarget)')
    assert.equal(run('fearNeighbor.fearTurns'),3)
    assert.equal(run('fearNeighbor.artifactFearAuraOnly'),true)
    assert.equal(run('fearNeighbor.artifactFearAuraCheckedTurn'),run('turnCount'))
    const checked=run('fearNeighbor.artifactFearAuraCheckedTurn')
    run('artifactFearAuraOnFleeStep(fearNeighbor)')
    assert.equal(run('fearNeighbor.artifactFearAuraCheckedTurn'),checked)
    run('player.equip.armor.abilityId="fear_eater"')
    // Visibility uses the actual viewport and underground FOV.
    run('camX=30;camY=30')
    const atk0=run('playerAtk()')
    assert.ok(atk0 >= run('playerAtk(true)')+1)
    run('fearNeighbor.level=-1;batchTarget.fearTurns=0')
    const atk1=run('playerAtk()')
    assert.ok(atk1<atk0,'fear on other levels gives no boost')
  } finally {restoreArtifactCombat()}
})

test('Batch 5: Taunt expands detection without overriding fear, and full-health execution frightens witnesses', async () => {
  await ready();setupArtifactCombat('executioner')
  try {
    run(`(() => {player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Tunic',
      def:0,abilityId:'taunt'};batchTarget.aggro=6})()`)
    const boosted=run('effectiveAggroRange(batchTarget)')
    run('player.equip.armor=null')
    assert.equal(boosted-run('effectiveAggroRange(batchTarget)'),3)
    run('player.equip.armor={kind:"artifact",artifactSlot:"armor",base:"Tunic",def:0,abilityId:"executioners_aura"}')
    run(`(() => {window.witness=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,id:'aura-witness',
      name:'Goblin',baseName:'Goblin',x:42,y:40,level:0,alive:true,hp:80,maxHp:80,
      equipment:null,abilities:[],summonedTurn:-1})
      witness.shooterAbility=null;witness.shotsRemaining=0;occupied.add(keyXY(42,40))
      batchTarget.maxHp=10;batchTarget.hp=10;damageRoll=()=>20;chance=p=>p===0.5})()`)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.alive'),false)
    assert.equal(run('witness.fearTurns'),3,'single-strike kill from full HP triggers aura')
    const snapshot=clone(run('buildSaveObject()'))
    assert.equal(snapshot.enemies.find(e=>e.id==='aura-witness').fearTurns,3)
  } finally {restoreArtifactCombat()}
})


test('Batch 5: Disarm removes real shields, their bonuses and duplicate death loot', async () => {
  await ready();setupArtifactCombat('disarm')
  try {
    run(`(() => {const shield={kind:'shield',base:'Buckler',name:'Resilient Buckler',tier:2,
      def:8,mod:'def',modAmt:2}; applyEnemyEquipment(batchTarget,shield);
      window.disarmedShield=shield;chance=p=>p===0.10;damageRoll=()=>2})()`)
    const defBefore=run('enemyDef(batchTarget)')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.artifactDisarmed'),true)
    assert.equal(run('batchTarget.equipment'),null)
    assert.ok(run('enemyDef(batchTarget)')<defBefore,'losing a shield lowers DEF')
    assert.equal(run('groundItems.filter(g=>g.item===disarmedShield).length'),1)
    const save=clone(run('buildSaveObject()'))
    assert.equal(save.enemies.find(e=>e.id==='batch-target').artifactRangedDisarmed,false)
    run('chance=()=>false;killEnemy(batchTarget)')
    assert.equal(run('groundItems.filter(g=>g.item===disarmedShield).length'),1)
  } finally {restoreArtifactCombat()}
})

test('Batch 5: a shielded archer can lose either shield or modeled bow without losing both', async () => {
  await ready();setupArtifactCombat('disarm')
  try {
    run(`(() => {const shield={kind:'shield',base:'Tower Shield',name:'Tower Shield',tier:3,def:9};
      applyEnemyEquipment(batchTarget,shield);window.disarmedShield=shield;
      batchTarget.humanoid=true;batchTarget.shooterAbility='shooterArrows';
      batchTarget.shooterMode='ranged';batchTarget.shotsRemaining=7;
      chance=p=>p===0.10;damageRoll=()=>2;window.oldPick=pick;
      pick=list=>list.find(value=>value?.modeledBow===false)||oldPick(list)})()`)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.equipment'),null)
    assert.equal(run('batchTarget.artifactRangedDisarmed'),false)
    assert.equal(run('enemyIsShooter(batchTarget)'),true,'shield loss preserves a separate bow')
    assert.equal(run('groundItems.filter(g=>g.item===disarmedShield).length'),1)
    run('pick=list=>list.find(value=>value?.modeledBow===true)||oldPick(list)')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.artifactRangedDisarmed'),true)
    assert.equal(run('enemyIsShooter(batchTarget)'),false)
    assert.equal(run('groundItems.filter(g=>g.item?.base==="Short Bow").length'),1)
    const snapshot=clone(run('buildSaveObject()'))
    assert.equal(snapshot.enemies.find(e=>e.id==='batch-target').artifactRangedDisarmed,true)
    run(`loadGameFromObject(${JSON.stringify(snapshot)},{isReplayInit:true})`)
    assert.equal(run('enemies.find(e=>e.id==="batch-target").artifactRangedDisarmed'),true)
    run('batchTarget=enemies.find(e=>e.id==="batch-target")')
    run('chance=()=>false;killEnemy(batchTarget,false)')
    assert.equal(run('groundItems.filter(g=>g.item?.base==="Short Bow").length'),1,
      'a dropped modeled bow cannot also drop as normal shooter loot')
  } finally {run('pick=oldPick');restoreArtifactCombat()}
})


test('Batch 5: shields implemented as artifacts can also be disarmed', async () => {
  await ready();setupArtifactCombat('disarm')
  try {
    run(`(() => {const shield={kind:'artifact',artifactSlot:'shield',base:'Buckler',
      name:'Buckler of Kindred',tier:3,def:11,mod:'def',modAmt:2};
      applyEnemyEquipment(batchTarget,shield);window.artifactShield=shield;
      chance=p=>p===0.10;damageRoll=()=>3})()`)
    const defBefore=run('enemyDef(batchTarget)')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.equipment'),null)
    assert.ok(run('enemyDef(batchTarget)')<defBefore)
    assert.equal(run('groundItems.filter(g=>g.item===artifactShield).length'),1)
  } finally {restoreArtifactCombat()}
})

test('Batch 5: disarm selection, drops and RNG reproduce after save restoration', async () => {
  await ready();setupArtifactCombat('disarm')
  try {
    run(`(() => {const shield={kind:'shield',base:'Buckler',name:'Buckler',tier:1,def:4};
      applyEnemyEquipment(batchTarget,shield);
      batchTarget.humanoid=true;batchTarget.shooterAbility='shooterArrows';
      batchTarget.shotsRemaining=5;batchTarget.shooterMode='ranged';
      chance=p=>p===0.10;damageRoll=()=>2})()`)
    const snapshot=clone(run('buildSaveObject()'))
    await run('playerAttackEnemy(batchTarget)')
    const outcome=clone(run(`({rngState,eq:batchTarget.equipment,
      ranged:batchTarget.artifactRangedDisarmed,ground:groundItems.map(g=>({x:g.x,y:g.y,
        level:g.level,item:g.item?.base}))})`))
    run(`loadGameFromObject(${JSON.stringify(snapshot)},{isReplayInit:true})`)
    run('replayAnimationsDisabled=true;batchTarget=enemies.find(e=>e.id==="batch-target")')
    await run('playerAttackEnemy(batchTarget)')
    const replayed=clone(run(`({rngState,eq:batchTarget.equipment,
      ranged:batchTarget.artifactRangedDisarmed,ground:groundItems.map(g=>({x:g.x,y:g.y,
        level:g.level,item:g.item?.base}))})`))
    assert.deepEqual(replayed,outcome,'same selected gear, ground location and RNG state')
  } finally {restoreArtifactCombat()}
})

// Soul Eater uses the same summoning and enemy lifecycle paths as monsters.
function soulEaterArena() {
  run(`(() => {
    replayAnimationsDisabled=true; replayRecording=false; replayPlaying=false
    currentZ=0;currentCave=-1;map=surfaceMap
    enemies=[];npcs=[];groundItems=[];occupied=new Set()
    player.x=40;player.y=40;player.hp=playerMaxHp()
    player.artifactSoulFedExpiries=[]
    player.equip={weapon:{kind:'artifact',artifactSlot:'weapon',base:'Dagger',name:'Dagger of Spirits',
      identified:true,atk:2,grace:0,abilityId:'soul_eater'},armor:null,shield:null}
    for(let y=35;y<=45;y++)for(let x=35;x<=45;x++){
      surfaceMap[y][x]='grass';grasslandTrees.delete(keyXY(x,y))
    }
  })()`)
}
function soulVictim(id,x=41,y=40) {
  return run(`addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,
    id:${JSON.stringify(id)},name:'Wounded Goblin',baseName:'Goblin',
    level:0,levelKind:currentLevelKind(),caveIndex:currentCave,
    x:${x},y:${y},hp:0,maxHp:81,atk:19,def:7,spd:5,grace:3,
    humanoid:true,equipment:null,alive:true})`)
}

test('Batch 6: Soul Eater creates one hostile named ghost with half victim stats and Ghost abilities', async () => {
  await ready()
  soulEaterArena()
  soulVictim('soul-victim')
  run(`(() => {window.soulOriginal={chance,randInt,lootFromEnemy};
    chance=()=>true;randInt=()=>0;lootFromEnemy=()=>{}
  })()`)
  try {
    run(`killEnemy(enemies.find(e=>e.id==='soul-victim'),true,'test')`)
    const ghost=clone(run(`enemies.find(e=>e.artifactSoulGhost)`))
    assert(ghost,'a qualifying humanoid kill can summon a ghost')
    assert.equal(ghost.name,'ghost of Wounded Goblin')
    assert.equal(ghost.baseName,'Ghost')
    assert.equal(ghost.family,'undead')
    assert.deepEqual([ghost.maxHp,ghost.hp,ghost.atk,ghost.def,ghost.spd,ghost.grace],[41,41,10,4,3,2])
    assert(ghost.abilities.includes('ethereal') && ghost.abilities.includes('invisibility'))
    assert(!ghost.abilities.includes('summon') && !ghost.abilities.includes('thief'))
    assert.equal(ghost.level,0)
    assert.equal(ghost.summonedTurn,run('turnCount'))
    assert.equal(ghost.aware,true)
    assert.equal(ghost.alive,true)
    assert.equal(run(`isWalkable(${ghost.x},${ghost.y})`),true)
    assert.equal(run(`occupied.has(keyXY(${ghost.x},${ghost.y}))`),true)
    assert.notDeepEqual([ghost.x,ghost.y],[40,40])
    soulVictim('soul-victim-2',42,40)
    run(`killEnemy(enemies.find(e=>e.id==='soul-victim-2'),true,'test')`)
    assert.equal(run('enemies.filter(e=>e.artifactSoulGhost).length'),1,'only one ghost survives worldwide')
    const xpBefore=run('player.totalXpEarned')
    const inventoryBefore=run('player.inventory.length')
    const goldBefore=run('player.gold')
    run(`(() => {const ghost=enemies.find(e=>e.artifactSoulGhost);ghost.hp=0;killEnemy(ghost,true,'test')})()`)
    assert.equal(run('enemies.filter(e=>e.artifactSoulGhost).length'),0)
    assert.equal(run('artifactSoulFedStacks()'),1)
    assert.equal(run('player.artifactSoulFedExpiries[0]'),run('turnCount+301'))
    assert(run('player.totalXpEarned')>xpBefore,'ghost death grants regular XP')
    assert.equal(run('player.inventory.length'),inventoryBefore,'ghost carries no loot')
    assert.equal(run('player.gold'),goldBefore,'ghost carries no gold')
    assert.equal(run('enemies.filter(e=>e.artifactSoulGhost).length'),0,'ghost death cannot spawn another')
  } finally {
    run('chance=soulOriginal.chance;randInt=soulOriginal.randInt;lootFromEnemy=soulOriginal.lootFromEnemy')
  }
})

test('Batch 6: Soul Eater respects safe global-Z placement and exhausted space', async () => {
  await ready()
  soulEaterArena()
  soulVictim('no-space-victim')
  run(`(() => {
    for(const [dx,dy] of DIRS8) surfaceMap[40+dy][41+dx]='mountain'
    // The player occupies the only ordinary walkable neighboring tile.
    surfaceMap[40][40]='grass'
    window.soulOriginal={chance,randInt,lootFromEnemy}
    chance=()=>true;randInt=()=>0;lootFromEnemy=()=>{}
  })()`)
  try {
    run("killEnemy(enemies.find(e=>e.id==='no-space-victim'),true,'test')")
    assert.equal(run('enemies.filter(e=>e.artifactSoulGhost).length'),0,'no ghost spawns in rock or on the player')
    const differentZ=run(`artifactSoulEaterOnKill({
      name:'Lost Orc',baseName:'Orc',humanoid:true,alive:false,
      x:41,y:40,level:-1,levelKind:'cave',maxHp:80,atk:12,def:2,spd:4,grace:2})`)
    assert.equal(differentZ,false,'off-level deaths cannot spawn ghosts on the player level')
    assert.equal(run('enemies.length'),0)
  } finally {
    run('chance=soulOriginal.chance;randInt=soulOriginal.randInt;lootFromEnemy=soulOriginal.lootFromEnemy')
  }
})

test('Batch 6: Soul Fed gives independent uncapped 300-turn boosts, expires and survives unequipping', async () => {
  await ready()
  soulEaterArena()
  const base=run('playerAtk()')
  const moment=run('turnCount')
  run(`player.artifactSoulFedExpiries=[turnCount+2,turnCount+20,turnCount+301]`)
  assert.equal(run('artifactSoulFedStacks()'),3)
  assert.equal(run('playerAtk()'),base+3)
  assert.equal(run('playerAtk(true)'),run('player.baseAtk + raceBonus("atk") + 2'),
    'temporary Soul Fed never enters permanent ATK')
  run('player.equip.weapon=null')
  assert.equal(run('playerAtk()'),base+1,'already-earned stacks do not vanish when Soul Eater is removed')
  run(`turnCount=${moment+2}`)
  assert.equal(run('artifactSoulFedStacks()'),2)
  run(`turnCount=${moment+20}`)
  assert.equal(run('artifactSoulFedStacks()'),1)
  run(`turnCount=${moment+301}`)
  assert.equal(run('artifactSoulFedStacks()'),0)
  run(`player.artifactSoulFedExpiries=Array.from({length:12},(_,i)=>turnCount+20+i)`)
  assert.equal(run('artifactSoulFedStacks()'),12,'Soul Fed stacks have no cap')
})

test('Batch 6: save and replay restore ghost provenance and independent Soul Fed expiries', async () => {
  await ready()
  soulEaterArena()
  soulVictim('persist-soul')
  run(`(() => {window.soulOriginal={chance,randInt,lootFromEnemy};
    chance=()=>true;randInt=()=>0;lootFromEnemy=()=>{}
  })()`)
  try {
    run(`killEnemy(enemies.find(e=>e.id==='persist-soul'),true,'test')`)
    run(`player.artifactSoulFedExpiries=[turnCount+2,turnCount+300]`)
    const snapshot=clone(run('buildSaveObject()'))
    assert.equal(snapshot.version,run('self.VAGABOND_SAVE_VERSION'))
    assert.deepEqual(snapshot.player.artifactSoulFedExpiries,[run('turnCount+2'),run('turnCount+300')])
    assert.equal(snapshot.enemies.filter(e=>e.artifactSoulGhost).length,1)
    const ghost=snapshot.enemies.find(e=>e.artifactSoulGhost)
    run(`loadGameFromObject(${JSON.stringify(snapshot)},{isReplayInit:true})`)
    assert.equal(run('artifactSoulFedStacks()'),2)
    assert.equal(run('player.artifactSoulFedExpiries.length'),2)
    assert.deepEqual(clone(run(`enemies.find(e=>e.id===${JSON.stringify(ghost.id)})`)).artifactSoulGhost,true)
    assert.deepEqual(clone(run('buildSaveObject()')).player.artifactSoulFedExpiries,snapshot.player.artifactSoulFedExpiries)
    run(`turnCount=${snapshot.turnCount+3}`)
    assert.equal(run('artifactSoulFedStacks()'),1)
    run('player.artifactSoulFedExpiries=player.artifactSoulFedExpiries.filter(expiry=>expiry>turnCount)')
    assert.equal(run('player.artifactSoulFedExpiries.length'),1)
  } finally {
    run('chance=soulOriginal.chance;randInt=soulOriginal.randInt;lootFromEnemy=soulOriginal.lootFromEnemy')
  }
})

test('Batch 6: ghost summoning consumes the same deterministic RNG after save restoration', async () => {
  await ready()
  soulEaterArena()
  soulVictim('deterministic-soul')
  run(`(() => {
    player.xp=0;player.lvl=50
    enemies.find(e=>e.id==='deterministic-soul').hp=1
    rngState=4921847
    window.soulRngOriginal={lootFromEnemy,probability:ARTIFACT_ABILITIES.abilities.soul_eater.chance}
    lootFromEnemy=()=>{}
    ARTIFACT_ABILITIES.abilities.soul_eater.chance=1
  })()`)
  try {
    const initial=clone(run('buildSaveObject()'))
    const kill=()=>{
      run(`(() => {const victim=enemies.find(e=>e.id==='deterministic-soul');victim.hp=0;
        killEnemy(victim,true,'test')})()`)
      return {ghost:clone(run('enemies.find(e=>e.artifactSoulGhost)')),
        rng:run('rngState'),nextId:run('nextEnemyId')}
    }
    const first=kill()
    assert(first.ghost,'100% configured summon should create a ghost')
    run(`loadGameFromObject(${JSON.stringify(initial)},{isReplayInit:true})`)
    const second=kill()
    assert.deepEqual(second,first,'save restoration must replay the same summon location and RNG consumption')
  } finally {
    run('lootFromEnemy=soulRngOriginal.lootFromEnemy;ARTIFACT_ABILITIES.abilities.soul_eater.chance=soulRngOriginal.probability')
  }
})

test('Batch 6: ordinary monster summons retain the shared pre-existing rules', async () => {
  await ready()
  soulEaterArena()
  run(`(() => {
    const wolf=ENEMY_TEMPLATE_BY_NAME.Wolf
    window.summonWolf=addEnemy({...wolf,id:'original-summoner',name:'Wolf',baseName:'Wolf',
      x:43,y:42,level:0,levelKind:currentLevelKind(),caveIndex:currentCave,
      hp:wolf.hp,maxHp:wolf.hp,alive:true})
    occupied.add(keyXY(43,42))
    window.summonOriginal={chance,randInt}
    chance=()=>true;randInt=(low,high)=>low
  })()`)
  try {
    assert.equal(run('tryEnemySummon(summonWolf)'),true)
    const all=clone(run('enemies'))
    const summoned=all.filter(e=>e.id!=='original-summoner')
    assert.equal(summoned.length,1)
    assert.equal(summoned[0].baseName,'Wolf')
    assert.equal(summoned[0].maxHp,Math.max(1,Math.round(run('ENEMY_TEMPLATE_BY_NAME.Wolf.hp')*.5)))
    assert.equal(summoned[0].artifactSoulGhost,false)
    assert.equal(summoned[0].summonedTurn,run('turnCount'))
    assert.equal(run('summonWolf.summonUsed'),true)
    assert.equal(run('tryEnemySummon(summonWolf)'),false,'a monster can summon only once')
  } finally {
    run('chance=summonOriginal.chance;randInt=summonOriginal.randInt')
  }
})

test('artifact pricing is identification-dependent, capped and non-profitable on immediate resale', async () => {
  await ready()
  const result = run(`(() => {
    const powers = ARTIFACT_ABILITIES.abilities
    const cfg = ARTIFACT_ABILITIES.pricing
    const items = ARTIFACT_EFFECTS.flatMap(effect => Object.keys(powers).map(abilityId => ({
      kind:'artifact',tier:effect.tier,baseValue:effect.baseValue,merchantPrice:effect.baseValue,
      effectId:effect.id,base:'Dagger',artifactSlot:'weapon',abilityId,identified:false,curse:null
    })))
    let examined = 0
    for (const item of items) {
      const hiddenBuy = itemBuyValue(item)
      const hiddenSell = itemSellValue(item)
      if (hiddenBuy !== Math.min(cfg.maxBuyPrice, item.baseValue + 30 + 200) * 2) throw Error('hidden buy')
      if (hiddenSell > hiddenBuy) throw Error('hidden resale profit')
      item.identified = true
      const premium = powers[item.abilityId].priceBonus
      const identifiedBuy = itemBuyValue(item)
      const identifiedSell = itemSellValue(item)
      if (identifiedBuy !== Math.min(cfg.maxBuyPrice, item.baseValue + 30 + premium) * 2) throw Error('identified buy')
      if (identifiedSell !== ((powers[item.abilityId].intrinsicCurse ? Math.floor(SELL_VALUE_BY_TIER[item.tier] / 4) : SELL_VALUE_BY_TIER[item.tier]) + Math.floor(premium * .25)) * 2)
        throw Error('identified sale')
      if (identifiedSell > identifiedBuy) throw Error('identified resale profit')
      item.curse={everyTurns:10,types:['hp']}
      if (itemSellValue(item) !== (Math.floor(SELL_VALUE_BY_TIER[item.tier] / 4) + Math.floor(premium * .25)) * 2)
        throw Error('cursed identified sale')
      if (item.merchantPrice !== item.baseValue) throw Error('base price mutated')
      examined++
    }
    const empty = {kind:'artifact',artifactSlot:'trinket',baseValue:280,identified:false}
    if (itemBuyValue(empty) !== 560) throw Error('trinket gambling surcharge')
    return {examined, powerCount:Object.keys(powers).length}
  })()`)
  const powerCount=Object.keys(loadJson('artifact_abilities.json').abilities).length
  assert.equal(result.powerCount,powerCount)
  assert.equal(result.examined,powerCount*loadJson('artifact_effects.json').length)
})

test('artifact activations log and animate while concealing unidentified powers', async () => {
  await ready()
  const feedback = run(`(() => {
    player.equip={weapon:{kind:'artifact',artifactSlot:'weapon',abilityId:'shadow_strike',identified:true},
      shield:null,armor:null}
    replayAnimationsDisabled=false;replaySimulationMode=false
    damageAnims=[]
    const previousLog=log, messages=[]
    try {
      log=(message,cls)=>messages.push({message,cls})
      artifactAbilityMessage('shadow_strike','Shadow Strike awakens!','Your weapon stirs!')
      const known={message:messages.at(-1).message,popup:damageAnims.at(-1)?.amount}
      player.equip.weapon.identified=false
      artifactAbilityMessage('shadow_strike','Shadow Strike awakens!','Your weapon stirs!')
      const hidden={message:messages.at(-1).message,popup:damageAnims.at(-1)?.amount}
      return {known,hidden}
    } finally {log=previousLog}
  })()`)
  assert.deepEqual(JSON.parse(JSON.stringify(feedback)), {
    known: {message:'Shadow Strike awakens!',popup:'Shadow Strike'},
    hidden: {message:'Your weapon stirs!',popup:'Shadow Strike'}
  })
})

test('god mode activation includes the 5000-gold grant', () => {
  // Browser-driven activation is covered by the existing god-mode E2E spec.
  assert.match(run('useGodModeKey.toString()'), /player\.gold\s*=\s*5000/)
})

test('ability selection follows domains and filters weapon classes before rolling', async () => {
  await ready()
  const result = run(`(() => {
    const config = ARTIFACT_ABILITIES
    const abilityId = '__restricted_test__'
    config.abilities[abilityId]={enabled:true,passive:true,priceBonus:100,itemCategories:['twoHandedMelee']}
    config.domains.martial.push(abilityId,abilityId)
    const artifact = values => ({kind:'artifact',base:'Test Base',...values})
    try {
      const twoHanded=artifactAbilityPool(artifact({artifactSlot:'weapon',twoHanded:true}))
      const oneHanded=artifactAbilityPool(artifact({artifactSlot:'weapon',twoHanded:false}))
      const bow=artifactAbilityPool(artifact({artifactSlot:'weapon',twoHanded:true,rangedAtk:5}))
      const armor=artifactAbilityPool(artifact({artifactSlot:'armor'}))
      config.abilities[abilityId].enabled=false
      const disabled=artifactAbilityPool(artifact({artifactSlot:'weapon',twoHanded:true}))
      return {count:twoHanded.filter(id=>id===abilityId).length,
        oneHanded:oneHanded.includes(abilityId),bow:bow.includes(abilityId),
        armor:armor.includes(abilityId),disabled:disabled.includes(abilityId)}
    } finally {
      for(const list of Object.values(config.domains))
        for(let i=list.length-1;i>=0;i--)if(list[i]===abilityId)list.splice(i,1)
      delete config.abilities[abilityId]
    }
  })()`)
  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    count:1,oneHanded:false,bow:false,armor:false,disabled:false
  })
})

test('armor remains unchanged while shields also roll eligible Craftwork powers', async () => {
  await ready()
  const result=clone(run(`(() => {
    const domains=ARTIFACT_ABILITIES.domains
    const armor={kind:'artifact',artifactSlot:'armor',base:'Tunic'}
    const shield={kind:'artifact',artifactSlot:'shield',base:'Buckler'}
    const powerList=Object.values(ARTIFACT_ABILITIES.abilities)
    return {armorDomains:artifactDomains(armor),shieldDomains:artifactDomains(shield),
      armorPool:artifactAbilityPool(armor),shieldPool:artifactAbilityPool(shield),
      bulwark:domains.bulwark,armors:domains.armors,shields:domains.shields,
      hasLegacySlotOverrides:powerList.some(power=>Array.isArray(power.slots))}
  })()`))
  assert.deepEqual(result.armorDomains,['bulwark','armors'])
  assert.deepEqual(result.shieldDomains,['bulwark','shields','craftwork'])
  assert.deepEqual(result.armorPool,[...result.bulwark,...result.armors],
    'armor receives shared and exclusive powers once, in the original selection order')
  assert.deepEqual(result.shieldPool,[...result.bulwark,...result.shields,'anvil_echo','masterwork','reforge'],
    'shields receive shared, shield-exclusive and eligible Craftwork powers')
  assert.equal(result.hasLegacySlotOverrides,false,'equipment eligibility uses domains and item categories')
  assert.deepEqual(result.armors, ['veteran_xp','veteran_level','berserkers_oath',
    'duelist','weaponmaster','dancer','alchemists_vest_hp','alchemists_vest_guard'])
  assert(result.armors.every(id=>!result.bulwark.includes(id)))
  assert(result.armors.every(id=>!result.shieldPool.includes(id)))
  for(const id of ['veteran_xp','veteran_level']) {
    assert(result.armorPool.includes(id))
    assert(run(`ARTIFACT_ABILITIES.domains.martial.includes(${JSON.stringify(id)})`))
  }
})

// Batch 2: ordinary derived-stat and combat paths must resolve all percentages
// without extra RNG calls or animation-dependent decisions.
test('Batch 2: new artifact definitions follow domain unions and weapon classes', async () => {
  await ready()
  const result=clone(run(`(() => {
    const item=(slot,base,twoHanded=false,rangedAtk=0)=>({kind:'artifact',artifactSlot:slot,
      base, twoHanded, rangedAtk})
    const types={one:artifactAbilityPool(item('weapon','Dagger')),
      two:artifactAbilityPool(item('weapon','Two-handed Sword',true)),
      bow:artifactAbilityPool(item('weapon','Short Bow',true,5)),
      armor:artifactAbilityPool(item('armor','Tunic')),
      shield:artifactAbilityPool(item('shield','Buckler'))}
    return {count:Object.keys(ARTIFACT_ABILITIES.abilities).length,types}
  })()`))
  assert.equal(result.count,71)
  for (const type of Object.values(result.types)) assert.equal(new Set(type).size,type.length)
  for (const type of ['one','two','bow']) assert(result.types[type].includes('ambusher'))
  for (const type of ['one','two']) {
    assert(result.types[type].includes('fortunes_fang'))
    assert(result.types[type].includes('veteran_xp'))
    assert(result.types[type].includes('veteran_level'))
  }
  for (const id of ['fortunes_fang','veteran_level','veteran_xp','duelist','weaponmaster'])
    assert(!result.types.bow.includes(id), 'bows must exclude '+id)
  for (const id of ['tideguard','berserkers_oath','duelist','weaponmaster','veteran_xp','veteran_level'])
    assert(result.types.armor.includes(id), 'armor must allow '+id)
  assert(result.types.shield.includes('tideguard'))
  for (const id of ['veteran_xp','veteran_level','berserkers_oath','duelist','weaponmaster'])
    assert(!result.types.shield.includes(id), 'shield must exclude '+id)
})

test('Batch 2: Ambusher snapshots effective AGGRO independently for each melee hit and bow shot', async () => {
  await ready();setupArtifactCombat('ambusher')
  try {
    run(`(() => {
      player.race='human';player.godMode=false;player.invisibleTurns=0
      batchTarget.aggro=4;batchTarget.aware=false;batchTarget.alarmed=false
      batchTarget.abilities=[];damageRoll=()=>10;chance=()=>false
    })()`)
    const first=run('artifactAmbusherDamageBonus(batchTarget)')
    assert(first>0 && first<=.50)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.hp'),200-Math.round(10*(1+first)))
    const second=run('artifactAmbusherDamageBonus(batchTarget)')
    assert(second>0 && second<first, 'alarm after opening strike changes the next hit')
    const hp=run('batchTarget.hp')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.hp'),hp-Math.round(10*(1+second)))
    run('batchTarget.aware=true')
    assert.equal(run('artifactAmbusherDamageBonus(batchTarget)'),0)
    const hp2=run('batchTarget.hp')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.hp'),hp2-10)
    // Ranged attacks alert the victim before resolving damage, but the opener
    // must still receive the bonus sampled before this mandatory alert.
    run(`(() => {
      player.equip.weapon={kind:'artifact',artifactSlot:'weapon',base:'Short Bow',
        rangedAtk:5,rangedRange:6,abilityId:'ambusher',identified:true}
      player.inventory=[createItem('arrows',{count:2})]
      batchTarget.aware=false;batchTarget.alarmed=false;batchTarget.hp=200
      batchTarget.x=44;batchTarget.y=40;occupied=new Set([keyXY(44,40)])
      enemyTurn=()=>{};npcTurn=()=>{}
    })()`)
    const bowBonus=run('artifactAmbusherDamageBonus(batchTarget)')
    assert.equal(run('shootEnemy(batchTarget)'),true)
    assert.equal(run('batchTarget.hp'),200-Math.round(10*(1+bowBonus)))
    assert.equal(run('batchTarget.aware'),true)
    assert.equal(run('player.inventory.find(i=>i.kind==="arrows").count'),1)
  } finally {restoreArtifactCombat()}
})

test('Batch 2: Tideguard uses only current unfrozen terrain and both allowed slots', async () => {
  await ready();setupArtifactCombat('slow')
  try {
    run(`(() => {
      player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Tunic',def:0,abilityId:null}
      player.baseDef=20;player.combatSkills.shielding=100
      player.equip.shield={kind:'artifact',artifactSlot:'shield',base:'Buckler',def:0,abilityId:null}
      map[40][40]='river'
    })()`)
    const base=run('playerDef()')
    assert.equal(run('shieldingBlockChance(batchTarget)'),.20)
    run("player.equip.armor.abilityId='tideguard'")
    assert.equal(run('playerDef()'),base+Math.floor(Math.max(0,base)*.20))
    run("player.equip.shield.abilityId='tideguard'")
    assert.equal(run('shieldingBlockChance(batchTarget)'),.35)
    run("map[40][40]='frozenriver'")
    assert.equal(run('shieldingBlockChance(batchTarget)'),.20)
    run("player.equip.armor.abilityId=null")
    const frozenBase=run('playerDef()')
    run("player.equip.armor.abilityId='tideguard'")
    assert.equal(run('playerDef()'),frozenBase)
    run("map[40][40]='water'")
    assert.equal(run('shieldingBlockChance(batchTarget)'),.35)
    run("map[40][40]='ice'")
    assert.equal(run('shieldingBlockChance(batchTarget)'),.20)
    run("player.equip.shield.abilityId='shield_mastery'")
    assert(Math.abs(run('shieldingBlockChance(batchTarget)')-.30)<1e-12)
    run("player.equip.shield.abilityId='counterguard';batchTarget.equipment={kind:'weapon',base:'Club',atk:2}")
    assert.equal(run('shieldingBlockChance(batchTarget)'),.35)
    run('batchTarget.equipment=null')
    assert.equal(run('shieldingBlockChance(batchTarget)'),.20)
  } finally {restoreArtifactCombat()}
})

test('Batch 2: Fortune’s Fang uses MF thresholds and Berserker armor modifies ordinary critical chance', async () => {
  await ready();setupArtifactCombat('fortunes_fang')
  try {
    run(`player.race='human';player.baseMf=23;player.invisibleTurns=0;batchTarget.alarmed=false;
      player.equip.armor=null`)
    assert.equal(run('playerCriticalHitChance(batchTarget)'),run('BASE_CRIT_CHANCE')+.07)
    run('player.baseMf=24')
    assert.equal(run('playerCriticalHitChance(batchTarget)'),run('BASE_CRIT_CHANCE')+.08)
    run("player.equip.weapon.rangedAtk=5;player.equip.weapon.base='Short Bow'")
    assert.equal(run('playerCriticalHitChance(batchTarget)'),run('BASE_CRIT_CHANCE'))
    run(`player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Tunic',def:0,
        abilityId:'berserkers_oath',berserkerOathRoll:2}`)
    const expected=run(`BASE_CRIT_CHANCE + Math.min(15,
      Math.floor(Math.max(0,playerAtk()-playerDef())/2))/100`)
    assert.equal(run('playerCriticalHitChance(batchTarget)'),expected)
    run('player.equip.armor=null')
  } finally {restoreArtifactCombat()}
})

test('Batch 2: Veteran XP and level modifiers share damage and flat defense calculations', async () => {
  await ready();setupArtifactCombat('veteran_xp')
  try {
    run(`player.race='human';player.lvl=12;player.equip.weapon.mod='xp';
      player.equip.weapon.xpBonus=30;chance=()=>false;damageRoll=()=>10`)
    const before=run('batchTarget.hp')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('artifactXpBonusPP()'),50,'racial and equipment XP bonuses both count')
    assert.equal(run('batchTarget.hp'),before-13,'50% XP boost gives +25% damage')
    run('player.equip.weapon.abilityId="veteran_level"')
    const now=run('batchTarget.hp')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('batchTarget.hp'),now-11,'level 12 gives +12% damage')
    run(`player.equip.weapon.abilityId=null
      player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Tunic',def:0,abilityId:null}`)
    const base=run('playerDef()')
    run("player.equip.armor.abilityId='veteran_xp'")
    assert.equal(run('playerDef()'),base+10,'50% XP boost grants +10 DEF')
    run("player.equip.armor.abilityId='veteran_level'")
    assert.equal(run('playerDef()'),base+4,'level 12 gives +4 DEF')
    run('player.lvl=15')
    assert.equal(run('playerDef()'),base+6,'level 15 gives +6 DEF')
  } finally {restoreArtifactCombat()}
})

test('character damage range uses ordinary roll bounds, Veteran and bow attack without mutating state', async () => {
  await ready();setupArtifactCombat('veteran_level')
  try {
    run(`player.race='human';player.lvl=11;player.baseAtk=5;
      player.equip.weapon.atk=14;damageRoll=batchSaved.damageRoll;
      globalThis.previewRng=rng;globalThis.previewState=()=>JSON.stringify({
        player,turnCount,rngState,enemies
      });globalThis.beforePreview=previewState();rng=()=>{throw Error('preview used RNG')}`)
    assert.equal(run('playerAtk()'),19)
    assert.deepEqual(clone(run('characterDamageRange()')),{min:14,max:26})
    assert.equal(run('previewState()'),run('beforePreview'),'preview changes no rule state')
    run('rng=()=>0')
    assert.equal(run('Math.round(damageRoll(playerAtk(),0)*1.11)'),14)
    run('rng=()=>1-Number.EPSILON')
    assert.equal(run('Math.round(damageRoll(playerAtk(),0)*1.11)'),26)
    run('rng=previewRng;player.equip.weapon.abilityId="sunder";player.equip.weapon.atk=19')
    assert.deepEqual(clone(run('characterDamageRange()')),{min:17,max:29})
    run(`player.equip.weapon={kind:'weapon',base:'Short Bow',rangedAtk:5,mod:'atk',modAmt:3}`)
    assert.deepEqual(clone(run('characterDamageRange()')),{min:6,max:10},'bow uses ranged ATK, not character ATK')
    run('player.equip.weapon=null')
    assert.deepEqual(clone(run('characterDamageRange()')),{min:4,max:7},'bare fists')
  } finally {run('rng=previewRng');restoreArtifactCombat()}
})

test('Batch 2: Berserker rolls once, changes stats and saves without consuming RNG in queries', async () => {
  await ready()
  const item=clone(run(`(() => {
    const oldPick=pick,oldRng=rng
    try {
      rng=()=>0.5
      pick=pool=>pool.includes('Tunic')?'Tunic':pool.includes('berserkers_oath')?
        'berserkers_oath':oldPick(pool)
      return makeArtifactItem(3)
    } finally {pick=oldPick;rng=oldRng}
  })()`))
  assert.equal(item.abilityId,'berserkers_oath')
  assert.equal(item.berserkerOathRoll,2)
  run(`(() => {
    player.equip={weapon:null,shield:null,armor:${JSON.stringify(item)}}
    player.equip.armor.identified=true
    player.inventory=[];player.race='human';player.invisibleTurns=0
  })()`)
  const stats=clone(run(`(() => {
    const id=player.equip.armor.abilityId
    player.equip.armor.abilityId=null
    const baseline={atk:playerAtk(),def:playerDef()}
    player.equip.armor.abilityId=id
    return {baseline,active:{atk:playerAtk(),def:playerDef()},text:itemStatLine(player.equip.armor)}
  })()`))
  assert.equal(stats.active.atk,stats.baseline.atk+2)
  assert.equal(stats.active.def,stats.baseline.def-2)
  assert.match(stats.text,/ATK \+2.*DEF -2/)
  const save=clone(run('buildSaveObject()'))
  run(`rngState=1117;loadGameFromObject(${JSON.stringify(save)},{isReplayInit:true})`)
  assert.equal(run('player.equip.armor.berserkerOathRoll'),2)
  const seed=run('rngState')
  run('playerCriticalHitChance(enemies.find(e=>e.alive&&onCurrentLevel(e)) || {alarmed:true})')
  run('playerAtk();playerDef();itemStatLine(player.equip.armor)')
  assert.equal(run('rngState'),seed,'derived queries are RNG-free')
})

test('Batch 2: Duelist requires an empty shield slot; Weaponmaster rewards both melee skills', async () => {
  await ready();setupArtifactCombat('slow')
  try {
    run(`(() => {
      player.race='human';player.combatSkills.oneHanded=80;player.combatSkills.twoHanded=40
      player.equip.weapon={kind:'weapon',base:'Dagger',twoHanded:false,atk:2,grace:5}
      player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Tunic',def:0,
        abilityId:'duelist'}
    })()`)
    assert.equal(run('artifactDuelistBonus()'),.60)
    assert.equal(run('artifactPlayerStrikeMultiplier({melee:true})'),1.6)
    assert.equal(run('artifactPlayerStrikeMultiplier({melee:false})'),1)
    for (const [skill,bonus] of [[0,0],[20,.15],[50,.375],[100,.75]]) {
      run(`player.combatSkills.oneHanded=${skill}`)
      assert.equal(run('artifactDuelistBonus()'),bonus)
    }
    run('player.combatSkills.oneHanded=80')
    run("player.equip.shield={kind:'shield',base:'Buckler',def:1}")
    assert.equal(run('artifactDuelistBonus()'),0)
    run('player.equip.shield=null;player.equip.weapon.twoHanded=true')
    assert.equal(run('artifactDuelistBonus()'),0)
    run("player.equip.weapon.base='Short Bow';player.equip.weapon.rangedAtk=5;player.equip.weapon.twoHanded=false")
    assert.equal(run('artifactDuelistBonus()'),0)
    run('player.equip.weapon=null')
    assert.equal(run('artifactDuelistBonus()'),0)
    run("player.equip.weapon={kind:'weapon',base:'Dagger',twoHanded:false,atk:2,grace:5};player.equip.armor.abilityId=null")
    const before=run('playerGraceBonus()')
    run("player.equip.armor.abilityId='weaponmaster'")
    assert.equal(run('playerGraceBonus()'),before+2)
    run('player.combatSkills.twoHanded=60')
    assert.equal(run('playerGraceBonus()'),before+3)
    run("player.equip.weapon.base='Short Bow';player.equip.weapon.rangedAtk=5")
    assert.equal(run('playerGraceBonus()'),before-2,
      'changing to a bow removes the One-Handed GRACE and Weaponmaster bonuses')
  } finally {restoreArtifactCombat()}
})

test('Batch 2: Blood Pact separately calculates both rates from the greater maximum HP', async () => {
  await ready();setupArtifactCombat('blood_pact')
  try {
    run(`(() => {
      player.maxHp=100;player.hp=100;batchTarget.maxHp=252;batchTarget.hp=252
      chance=()=>false;damageRoll=()=>10
    })()`)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('player.hp'),97,'maximum enemy HP determines the cost: 3')
    assert.equal(run('batchTarget.hp'),239,'ten ordinary damage plus 3 pact damage')
    run(`(() => {
      player.maxHp=500;player.hp=500;batchTarget.maxHp=100;batchTarget.hp=100
      ARTIFACT_ABILITIES.abilities.blood_pact.hpCostRate=.01
      ARTIFACT_ABILITIES.abilities.blood_pact.bonusDamageRate=.02
    })()`)
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('player.hp'),495,'independent cost rate still costs 5')
    assert.equal(run('batchTarget.hp'),80,'independent damage rate adds 10')
  } finally {
    run('ARTIFACT_ABILITIES.abilities.blood_pact.bonusDamageRate=.01')
    restoreArtifactCombat()
  }
})

// Batch 3: these focus on the existing strike, movement and save paths.
test('Batch 3: new combat-state powers preserve equipment restrictions and JSON price order', async () => {
  await ready()
  const powers=clone(run(`(() => {
    const item=(slot,handed=false,rangedAtk=0)=>({kind:'artifact',artifactSlot:slot,
      base:'Test',twoHanded:handed,rangedAtk})
    return {count:Object.keys(ARTIFACT_ABILITIES.abilities).length,
      prices:Object.entries(ARTIFACT_ABILITIES.abilities).every(([id,obj])=>
        Object.keys(obj).at(-1)==='priceBonus'),
      one:artifactAbilityPool(item('weapon')),
      two:artifactAbilityPool(item('weapon',true)),
      bow:artifactAbilityPool(item('weapon',true,5)),
      armor:artifactAbilityPool(item('armor')),
      shield:artifactAbilityPool(item('shield'))}
  })()`))
  assert.equal(powers.count,71)
  assert(powers.prices,'every ability ends with priceBonus')
  assert(powers.one.includes('growing_malice') && !powers.one.includes('reaper'))
  assert(powers.two.includes('growing_malice') && powers.two.includes('reaper'))
  assert(!powers.bow.includes('growing_malice') && !powers.bow.includes('reaper'))
  assert(powers.armor.includes('dancer') && !powers.shield.includes('dancer'))
  assert(powers.shield.includes('vengeful_precision') && !powers.armor.includes('vengeful_precision'))
})

test('Batch 3: Dancer uses the existing DEF basis and consumed-world-turn timing', async () => {
  await ready();setupArtifactCombat('slow')
  try {
    run(`(() => {
      player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Tunic',def:0,
        identified:true,abilityId:'dancer'}
      player.baseDef=12;player.artifactDancerUntilTurn=0
      player.artifactVengefulPrecisionReady=false
    })()`)
    const base=run('playerDef()'), turn=run('turnCount')
    run('markPlayerPositionChanged(false)')
    assert.equal(run('playerDef()'),base,'forced relocation cannot activate')
    run('markPlayerPositionChanged(true)')
    assert.equal(run('playerDef()'),base+Math.floor(base*.20))
    run(`turnCount=${turn+1}`)
    assert.equal(run('artifactDancerActive()'),true,'first enemy response is protected')
    run('markPlayerPositionChanged(true)')
    run(`turnCount=${turn+2}`)
    assert.equal(run('artifactDancerActive()'),true,'a second voluntary move refreshes defense')
    run(`turnCount=${turn+3}`)
    assert.equal(run('artifactDancerActive()'),false,'an action without moving expires before reaction')
    assert.equal(run('playerDef()'),base)
    run('markPlayerPositionChanged(true);player.equip.armor=null')
    assert.equal(run('artifactDancerActive()'),false,'armor removal cancels defense')
  } finally {restoreArtifactCombat()}
})

test('Batch 3: Growing Malice scales each landed hit, resets on miss and target change', async () => {
  await ready();setupArtifactCombat('growing_malice')
  try {
    run(`(() => {player.invisibleTurns=0;player.godMode=false;batchTarget.abilities=[];
      player.artifactMaliceHits=0;player.artifactMaliceTargetId=null
      damageRoll=()=>10;chance=()=>false})()`)
    const base=run('playerCriticalHitChance(batchTarget,{meleeStrike:true})')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('player.artifactMaliceHits'),1)
    assert(Math.abs(run('playerCriticalHitChance(batchTarget,{meleeStrike:true})')-base-.02)<1e-9)
    for (let i=0;i<5;i++) await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('player.artifactMaliceHits'),6)
    assert(Math.abs(run('playerCriticalHitChance(batchTarget,{meleeStrike:true})')-base-.10)<1e-9)
    run(`artifactGrowingMaliceTarget({id:'another'})`)
    assert.equal(run('player.artifactMaliceHits'),0)
    assert.equal(run('playerCriticalHitChance(batchTarget,{meleeStrike:true})'),base)
    await run('playerAttackEnemy(batchTarget)')
    run('chance=()=>true')
    await run('playerAttackEnemy(batchTarget)')
    assert.equal(run('player.artifactMaliceHits'),0,'miss resets uninterrupted series')
  } finally {restoreArtifactCombat()}
})

test('Batch 3: Vengeful Precision spends one strike, never boosts arrows or Shield Bash', async () => {
  await ready();setupArtifactCombat('slow')
  try {
    run(`(() => {
      player.equip.shield={kind:'artifact',artifactSlot:'shield',base:'Buckler',def:2,
        identified:true,abilityId:'vengeful_precision'}
      player.artifactVengefulPrecisionReady=true
    })()`)
    assert.equal(run('artifactTakeVengefulPrecision()'),.08)
    assert.equal(run('player.artifactVengefulPrecisionReady'),false)
    assert.equal(run('artifactTakeVengefulPrecision()'),0)
    run(`player.artifactVengefulPrecisionReady=true;player.equip.weapon.rangedAtk=5`)
    assert.equal(run('artifactTakeVengefulPrecision()'),0)
    assert.equal(run('player.artifactVengefulPrecisionReady'),true,'bow never spends melee charge')
    run('player.equip.weapon.rangedAtk=0;player.equip.shield=null')
    assert.equal(run('artifactTakeVengefulPrecision()'),0,'removed shield never grants bonus')
  } finally {restoreArtifactCombat()}
})

test('Batch 3: Reaper caps overkill, consumes after mitigation and never recycles prior reserve', async () => {
  await ready();setupArtifactCombat('reaper')
  try {
    run(`(() => {
      player.equip.weapon.twoHanded=true;player.combatSkills.twoHanded=60
      player.artifactReaperStored=0;player.artifactReaperOriginId=null
      player.invisibleTurns=0;player.godMode=false;batchTarget.hp=4;
      damageRoll=()=>24;chance=()=>false
      // Prevent rare secondary sources and skill progression from interfering.
      player.lvl=1;player.xp=0
    })()`)
    await run('playerAttackEnemy(batchTarget)')
    const reserved=run('player.artifactReaperStored')
    assert(reserved>0 && reserved<=Math.floor(run('playerAtk()')*.5),'bounded reserve')
    assert.equal(run('player.artifactReaperOriginId'), 'batch-target')
    run(`(() => {const template=ENEMY_TEMPLATE_BY_NAME.Goblin;
      window.reaperSecond=addEnemy({...template,id:'reaper-second',name:'Goblin',baseName:'Goblin',
        x:41,y:40,level:0,alive:true,hp:25,maxHp:25,def:0,spd:8,
        equipment:null,abilities:[],summonedTurn:-1});damageRoll=()=>24
    })()`)
    await run('playerAttackEnemy(reaperSecond)')
    assert.equal(run('reaperSecond.alive'),false)
    assert.equal(run('player.artifactReaperStored'),0,
      'a previous reserve must not create the next one if own damage did not overkill')
  } finally {restoreArtifactCombat()}
})

test('Batch 3: combat state is serialised exactly and cleared on equipment replacement', async () => {
  await ready();setupArtifactCombat('growing_malice')
  try {
    run(`(() => {
      player.equip.armor={kind:'artifact',artifactSlot:'armor',base:'Tunic',def:1,abilityId:'dancer'}
      player.equip.shield={kind:'artifact',artifactSlot:'shield',base:'Buckler',def:1,abilityId:'vengeful_precision'}
      player.artifactDancerUntilTurn=turnCount+2
      player.artifactMaliceTargetId='batch-target';player.artifactMaliceHits=4
      player.artifactVengefulPrecisionReady=true
      player.artifactReaperStored=4;player.artifactReaperOriginId='former-enemy'
    })()`)
    const saved=clone(run('buildSaveObject()'))
    assert.equal(saved.version,run('self.VAGABOND_SAVE_VERSION'))
    assert.equal(saved.player.artifactMaliceHits,4)
    run(`loadGameFromObject(${JSON.stringify(saved)},{isReplayInit:true})`)
    assert.equal(run('player.artifactMaliceHits'),4)
    assert.equal(run('player.artifactDancerUntilTurn'),saved.player.artifactDancerUntilTurn)
    assert.equal(run('player.artifactVengefulPrecisionReady'),true)
    assert.equal(run('player.artifactReaperStored'),4)
    run('artifactClearWeaponCombatState();player.artifactVengefulPrecisionReady=false;player.artifactDancerUntilTurn=0')
    assert.equal(run('player.artifactMaliceHits'),0)
    assert.equal(run('player.artifactReaperStored'),0)
    assert.equal(run('player.artifactVengefulPrecisionReady'),false)
  } finally {restoreArtifactCombat()}
})


// Node's inert DOM cannot animate the message log; silence only its
// presentation sink while checking deterministic game rules.
async function alchemistReady() {
  await ready()
  run('log = () => {}')
}

// Batch 4: healing conversion must be computed exactly once, after racial
// consumable modifiers, before ordinary HP clipping, and outside animation.
test('Alchemist: both Alchemist variants are armor-only and preserve catalog price order', async () => {
  await alchemistReady()
  const powers=clone(run(`(() => {
    const item=(slot)=>({kind:'artifact',artifactSlot:slot,base:'Tunic'})
    return {abilities:Object.entries(ARTIFACT_ABILITIES.abilities).map(([id,o])=>[id,Object.keys(o).at(-1)]),
      armor:artifactAbilityPool(item('armor')),shield:artifactAbilityPool(item('shield'))}
  })()`))
  assert.equal(powers.abilities.length,71)
  assert(powers.abilities.every(([,last])=>last==='priceBonus'))
  for (const id of ['alchemists_vest_hp','alchemists_vest_guard']) {
    assert(powers.armor.includes(id),id+' must roll on armor')
    assert(!powers.shield.includes(id),id+' must not roll on shields')
    assert.equal(run(`ARTIFACT_ABILITIES.abilities.${id}.priceBonus`),
      id.endsWith('_hp')?540:380)
  }
})

test('Alchemist: Vitality captures only excess healing, replaces rather than stacks, and spends after mitigation', async () => {
  await alchemistReady()
  const result=clone(run(`(() => {
    replayAnimationsDisabled=true;replaySimulationMode=true
    player.race='human';player.maxHp=100;player.hp=80
    player.equip={weapon:null,shield:null,armor:{kind:'artifact',artifactSlot:'armor',
      base:'Tunic',def:0,identified:true,abilityId:'alchemists_vest_hp'}}
    player.artifactAlchemistTempHp=0;artifactAlchemistClamp()
    const recovered=healWithAlchemist(100)
    const initially={hp:player.hp,temp:player.artifactAlchemistTempHp,recovered}
    const firstDamage=artifactLosePlayerHp(30,{directHit:true})
    const afterFirst={hp:player.hp,temp:player.artifactAlchemistTempHp,firstDamage}
    healWithAlchemist(10) // Smaller healing cannot weaken or increase reserve.
    const afterSmaller=player.artifactAlchemistTempHp
    const secondDamage=artifactLosePlayerHp(50,{directHit:true})
    const afterSecond={hp:player.hp,temp:player.artifactAlchemistTempHp,secondDamage}
    const maxBefore=playerMaxHp()
    player.weakenTurns=3;artifactAlchemistClamp()
    const afterWeaken=player.artifactAlchemistTempHp
    player.weakenTurns=0
    return {initially,afterFirst,afterSmaller,afterSecond,maxBefore,afterWeaken}
  })()`))
  assert.deepEqual(result.initially,{hp:100,temp:50,recovered:20})
  assert.deepEqual(result.afterFirst,{hp:100,temp:20,firstDamage:0})
  assert.equal(result.afterSmaller,20)
  assert.deepEqual(result.afterSecond,{hp:70,temp:0,secondDamage:30})
})

test('Alchemist: Blood Pact and mining HP costs bypass Vitality; HP-loss reactions observe only actual loss', async () => {
  await alchemistReady()
  const result=clone(run(`(() => {
    replayAnimationsDisabled=true;replaySimulationMode=true
    player.maxHp=100;player.hp=60
    player.equip={weapon:{kind:'artifact',artifactSlot:'weapon',abilityId:'retribution'},
      shield:null,armor:{kind:'artifact',artifactSlot:'armor',def:0,base:'Tunic',abilityId:'alchemists_vest_hp'}}
    player.artifactAlchemistTempHp=20;player.artifactRetributionStored=0
    const damage1=artifactLosePlayerHp(10,{directHit:true})
    const afterDamage={hp:player.hp,temp:player.artifactAlchemistTempHp,
      retribution:player.artifactRetributionStored,damage1}
    const cost=artifactLosePlayerHp(7,{cost:true})
    const afterCost={hp:player.hp,temp:player.artifactAlchemistTempHp,
      retribution:player.artifactRetributionStored,cost}
    artifactLosePlayerHp(15)
    const afterEnvironmental={hp:player.hp,temp:player.artifactAlchemistTempHp,
      retribution:player.artifactRetributionStored}
    const trapDamage=artifactLosePlayerHp(4,{trap:true})
    return {afterDamage,afterCost,afterEnvironmental,afterTrap:{hp:player.hp,
      temp:player.artifactAlchemistTempHp,retribution:player.artifactRetributionStored,trapDamage}}
  })()`))
  assert.deepEqual(result.afterDamage,{hp:60,temp:10,retribution:0,damage1:0})
  assert.deepEqual(result.afterCost,{hp:53,temp:10,retribution:7,cost:7})
  assert.deepEqual(result.afterEnvironmental,{hp:48,temp:0,retribution:12})
  assert.deepEqual(result.afterTrap,{hp:44,temp:0,retribution:12,trapDamage:4})
})

test('Alchemist: Guard uses eight landed hits, never refreshes on smaller/equal conversion', async () => {
  await alchemistReady()
  const result=clone(run(`(() => {
    replayAnimationsDisabled=true;replaySimulationMode=true
    player.race='human';player.maxHp=100;player.hp=80
    player.equip={weapon:null,shield:null,armor:{kind:'artifact',artifactSlot:'armor',
      base:'Tunic',def:0,abilityId:'alchemists_vest_guard',identified:true}}
    player.artifactAlchemistGuardDef=0;player.artifactAlchemistGuardHits=0
    const basicDef=playerDef()
    healWithAlchemist(100) // 20 normal, 80 excess -> capped to 50 -> +10 DEF.
    const first={strength:player.artifactAlchemistGuardDef,until:player.artifactAlchemistGuardHits,
      def:playerDef()-basicDef}
    healWithAlchemist(20)
    const lesser={strength:player.artifactAlchemistGuardDef,until:player.artifactAlchemistGuardHits}
    healWithAlchemist(100)
    const equal={strength:player.artifactAlchemistGuardDef,until:player.artifactAlchemistGuardHits}
    turnCount+=100
    artifactAlchemistSpendGuardHit(true)
    for(let i=0;i<7;i++) artifactAlchemistSpendGuardHit()
    const finalProtected=playerDef()-basicDef
    artifactAlchemistSpendGuardHit()
    const expired=playerDef()-basicDef
    healWithAlchemist(20)
    const renewed={strength:player.artifactAlchemistGuardDef,until:player.artifactAlchemistGuardHits,
      active:playerDef()-basicDef}
    return {first,lesser,equal,finalProtected,expired,renewed,now:turnCount}
  })()`))
  assert.equal(result.first.strength,10)
  assert.equal(result.first.def,10)
  assert.equal(result.first.until,8)
  assert.deepEqual(result.lesser,{strength:10,until:result.first.until})
  assert.deepEqual(result.equal,{strength:10,until:result.first.until})
  assert.equal(result.finalProtected,10)
  assert.equal(result.expired,0)
  assert.equal(result.renewed.strength,4)
  assert.equal(result.renewed.active,4)
  assert.equal(result.renewed.until,8)
})

test('Alchemist: actual melee hits spend Guard but misses do not', async () => {
  await alchemistReady()
  run(`(() => {
    replayAnimationsDisabled=true;currentZ=0;currentCave=-1;map=surfaceMap
    enemies=[];npcs=[];occupied=new Set();player.x=40;player.y=40
    player.race='human';player.maxHp=100;player.hp=100;player.inventory=[]
    player.equip={weapon:null,shield:null,armor:{kind:'artifact',artifactSlot:'armor',
      base:'Tunic',def:0,abilityId:'alchemists_vest_guard',identified:true}}
    healWithAlchemist(100)
    window.guardEnemy=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,id:'guard-target',
      baseName:'Goblin',name:'Goblin',x:41,y:40,level:0,alive:true,hp:100,maxHp:100,
      equipment:null,summonedTurn:-1})
    guardEnemy.shooterAbility=null;guardEnemy.shooterMode=null
    window.guardFns={chance,damageRoll,playerInsideSanctuary,enemyInsideSanctuary}
    playerInsideSanctuary=()=>false;enemyInsideSanctuary=()=>false
    damageRoll=()=>1
  })()`)
  try {
    run('chance=()=>true;enemyAttackPlayer(guardEnemy,true)')
    assert.equal(run('player.artifactAlchemistGuardHits'),8)
    run('chance=()=>false;enemyAttackPlayer(guardEnemy,true)')
    assert.equal(run('player.artifactAlchemistGuardHits'),7)
  } finally {run('chance=guardFns.chance;damageRoll=guardFns.damageRoll;playerInsideSanctuary=guardFns.playerInsideSanctuary;enemyInsideSanctuary=guardFns.enemyInsideSanctuary')}
})

test('Alchemist: full-health Life Potions and Wyrdling healing produce correct excess', async () => {
  await alchemistReady()
  const result=clone(run(`(() => {
    replayAnimationsDisabled=true;replaySimulationMode=true
    const outcomes=[]
    for(const race of ['human','wyrdling']){
      player.race=race;player.maxHp=100;player.hp=100
      player.equip={weapon:null,shield:null,armor:{kind:'artifact',artifactSlot:'armor',
        def:0,base:'Tunic',abilityId:'alchemists_vest_hp'}}
      player.artifactAlchemistTempHp=0
      const fullPotionNominal=consumablePower(playerMaxHp())
      healWithAlchemist(fullPotionNominal)
      outcomes.push({race,nominal:fullPotionNominal,normalHp:player.hp,temp:player.artifactAlchemistTempHp})
    }
    return outcomes
  })()`))
  assert.deepEqual(result,[
    {race:'human',nominal:100,normalHp:100,temp:50},
    {race:'wyrdling',nominal:125,normalHp:100,temp:50}])
})

test('Alchemist: save/load preserves buffers and expiry and equipment removal clears them', async () => {
  await alchemistReady()
  const saved=clone(run(`(() => {
    player.maxHp=100;player.hp=90
    player.equip.armor={kind:'artifact',base:'Tunic',def:0,artifactSlot:'armor',
      abilityId:'alchemists_vest_hp',identified:true}
    player.artifactAlchemistTempHp=35;player.artifactAlchemistGuardDef=0
    player.artifactAlchemistGuardHits=0
    return buildSaveObject()
  })()`))
  assert.equal(saved.version,run('self.VAGABOND_SAVE_VERSION'))
  assert.equal(saved.player.artifactAlchemistTempHp,35)
  run(`loadGameFromObject(${JSON.stringify(saved)},{isReplayInit:true})`)
  assert.equal(run('player.artifactAlchemistTempHp'),35)
  run(`(() => {
    player.equip.armor={kind:'artifact',base:'Tunic',def:0,artifactSlot:'armor',
      abilityId:'alchemists_vest_guard',identified:true}
    player.artifactAlchemistTempHp=0;player.artifactAlchemistGuardDef=6
    player.artifactAlchemistGuardHits=5
  })()`)
  const guardSave=clone(run('buildSaveObject()'))
  run(`loadGameFromObject(${JSON.stringify(guardSave)},{isReplayInit:true})`)
  assert.equal(run('artifactAlchemistGuardBonus()'),6)
  assert.equal(run('player.artifactAlchemistGuardHits'),5)
  run('player.equip.armor=null;artifactAlchemistClamp()')
  assert.equal(run('player.artifactAlchemistGuardDef'),0)
  assert.equal(run('player.artifactAlchemistTempHp'),0)
})

test('Alchemist: all ordinary HP damage paths use the same absorption hook', () => {
  const paths=['src/dungeonTraps.js','src/dungeonHazards.js','src/enemyTelegraphs.js',
    'src/fireball.js','src/swimming.js','src/mining.js']
  for(const file of paths){
    const code=fs.readFileSync(path.join(root,file),'utf8')
    assert.match(code,/artifactLosePlayerHp\(/,`${file} must resolve via shared HP accounting`)
  }
  const mining=fs.readFileSync(path.join(root,'src/mining.js'),'utf8')
  assert.match(mining,/artifactLosePlayerHp\(strain,\{cost:true\}\)/,
    'mining remains an explicit cost, not shieldable ordinary damage')
})


test('Alchemist: real consumables use the same healing conversion and poisonous mushrooms never heal', async () => {
  await alchemistReady()
  const result=clone(run(`(() => {
    replayAnimationsDisabled=true;replaySimulationMode=true
    const oldEnemy=enemyTurn,oldNpc=npcTurn,oldChance=chance
    try {
      enemyTurn=()=>{};npcTurn=()=>{}
      player.race='human';player.maxHp=100;player.hp=50
      player.equip={weapon:null,shield:null,armor:{kind:'artifact',artifactSlot:'armor',
        base:'Tunic',def:0,abilityId:'alchemists_vest_hp'}}
      player.inventory=[{kind:'potion',count:1}]
      player.artifactAlchemistTempHp=0
      usePotion(0)
      const potion={hp:player.hp,temp:player.artifactAlchemistTempHp}
      artifactLosePlayerHp(40,{directHit:true})
      player.inventory=[{kind:'herb',count:1}]
      useHerb(0)
      const herb={hp:player.hp,temp:player.artifactAlchemistTempHp}
      player.race='wyrdling'
      player.inventory=[{kind:'ediblemushroom',count:1}]
      useEdibleMushroom(0)
      const edible={hp:player.hp,temp:player.artifactAlchemistTempHp}
      player.inventory=[{kind:'mushroom',count:1}]
      chance=()=>false // poisonous result; it cannot feed excess healing
      useMushroom(0)
      const poisonous={hp:player.hp,temp:player.artifactAlchemistTempHp}
      return {potion,herb,edible,poisonous}
    } finally { enemyTurn=oldEnemy;npcTurn=oldNpc;chance=oldChance }
  })()`))
  assert.deepEqual(result.potion,{hp:100,temp:50})
  assert.deepEqual(result.herb,{hp:100,temp:25})
  assert.deepEqual(result.edible,{hp:100,temp:31})
  assert.deepEqual(result.poisonous,{hp:100,temp:6})
})


test('ordinary chest artifact chances and reward categories', async () => {
  await ready()
  run(`(() => {
    const check = (ok, msg) => {if (!ok) throw Error(msg)}
    const old = {rng, inventory:player.inventory, groundItems, baseMf:player.baseMf,
      gold:player.gold, equip:player.equip, resolver:rollOrdinaryChestMainReward, log}
    try {
      log=()=>{} // Stub presentation only in the non-browser runtime.
      const rates = [.0015,.0035,.013,.024,.045]
      for (let tier=1; tier<=5; tier++) {
        for (const mf of [0,10,20,40]) {
          const expected = rates[tier-1]*(1+mf*.05)
          check(Math.abs(ordinaryChestArtifactChance(tier,mf)-expected)<1e-12,'tier and MF')
          let draws=0; rng=()=>draws++===0?expected:.999
          check(rollOrdinaryChestMainReward(tier,mf).result==='idscroll','strict chance boundary')
          for (const gear of [true,false]) {
            draws=0; rng=()=>{const i=draws++;return i===0?expected-1e-9:i===1?(gear ? .499999 : .5):.999}
            const reward=rollOrdinaryChestMainReward(tier,mf)
            check(reward.result==='artifact'&&!reward.item.identified,'artifact below boundary')
            check((reward.item.artifactSlot!=='trinket')===gear,'explicit 50/50 category')
            if (gear) check(!!reward.item.abilityId,'gear artifact has an eligible ability')
          }
        }
      }
      check(ordinaryChestArtifactChance(5,1000)===1,'clamp')
      let invalid=false;try {ordinaryChestArtifactChance(0,0)} catch {invalid=true}
      check(invalid,'invalid tier rejected')
      player.inventory=[];player.baseMf=0;player.equip={weapon:null,shield:null,armor:null}
      const gold=player.gold
      let draws=0; rng=()=>draws++<2?0:.999
      groundItems=[{kind:'chest',tier:5,x:player.x,y:player.y,level:currentZ}]
      checkGroundAt(player.x,player.y);checkGroundAt(player.x,player.y)
      check(player.inventory.length===1&&player.inventory[0].kind==='artifact'&&
        player.gold===gold&&!player.equip.weapon&&!groundItems.length,'artifact replaces main reward without autoequip or duplicate')
      for (const flag of ['artifactGuaranteed','royalThroneChest','towerMazeTreasure']) {
        rollOrdinaryChestMainReward=()=>{throw Error('special chest used ordinary roll')}
        player.inventory=[];rng=()=>.999
        groundItems=[{kind:'chest',tier:5,[flag]:true,x:player.x,y:player.y,level:currentZ}]
        checkGroundAt(player.x,player.y)
        check(!groundItems.length&&player.inventory.length>0,'special chest reward preserved')
      }
    } finally {
      rng=old.rng;player.inventory=old.inventory;groundItems=old.groundItems
      player.baseMf=old.baseMf;player.gold=old.gold;player.equip=old.equip
      rollOrdinaryChestMainReward=old.resolver;log=old.log
    }
  })()`)
})


test('royal treasury awards prefixed gear or an artifact and its full gold range', async () => {
  await ready()
  run(`(() => {
    const old={rng,log,chance,randInt,pick}
    try {
      log=()=>{}
      chance=probability=>rng()<probability
      randInt=(min,max)=>min+Math.floor(rng()*(max-min+1))
      pick=items=>items[randInt(0,items.length-1)]
      const cfg=WORLD_GEN_CONFIG.dungeons.dwarvenRuins.landmarks.throneHall.royalTreasury
      for (const [firstDraw,artifact] of [[cfg.artifactChance-0.01,true],[cfg.artifactChance,false]]) {
        let rolls=0
        rng=()=>rolls++===0 ? firstDraw : .999
        player.inventory=[];player.equip.weapon=null
        const startGold=player.gold
        groundItems=[{kind:'chest',royalThroneChest:true,tier:5,x:player.x,y:player.y,level:currentZ}]
        checkGroundAt(player.x,player.y)
        const item=player.inventory[0] || player.equip.weapon
        if (!item || (item.kind==='artifact')!==artifact || (!artifact && (!item.mod || item.tier<4)))
          throw Error('royal treasury gear quality: '+JSON.stringify({artifact,item}))
        if (player.gold-startGold!==Math.round(900*WORLD_GEN_CONFIG.lootRules.worldGoldMultiplier))
          throw Error('royal treasury gold')
      }
    } finally {({rng,log,chance,randInt,pick}=old)}
  })()`)
})

test('ordinary chest reward is deterministic across saved starting state and replay RNG', async () => {
  await ready()
  run(`(() => {
    player.inventory=[];player.baseMf=20;player.equip={weapon:null,shield:null,armor:null,blackkey:null}
    groundItems=[{kind:'chest',tier:5,x:player.x,y:player.y,level:currentZ}]
    // Find a deterministic seed whose first draw succeeds at the real chance.
    for(let seed=1;seed<10000;seed++) {
      rngState=seed
      if(rng()<ordinaryChestArtifactChance(5,playerMf())) {rngState=seed;break}
    }
  })()`)
  const before=clone(run('buildSaveObject()'))
  run('window.chestOriginalLog=log;log=()=>{}')
  try {
    const open=()=>clone(run(`(() => {checkGroundAt(player.x,player.y);return {
      items:player.inventory, gold:player.gold, rng:rngState, remaining:groundItems.length}})()`))
    const first=open()
    assert.equal(first.items[0].kind,'artifact')
    assert.equal(first.remaining,0)
    run(`loadGameFromObject(${JSON.stringify(before)},{isReplayInit:true})`)
    assert.deepEqual(open(),first)
    // Recording/playback use the same rng() choke point, not an animation callback.
    run(`loadGameFromObject(${JSON.stringify(before)},{isReplayInit:true});startReplayRecording()`)
    const recorded=open()
    const tape=clone(run('replayData.rng'))
    assert.deepEqual(recorded.items,first.items)
    run(`loadGameFromObject(${JSON.stringify(before)},{isReplayInit:true});
      activeReplay={rng:${JSON.stringify(tape)}};replayPlaying=true;replayRngIndex=0`)
    const played=open()
    assert.deepEqual(played.items,first.items)
    assert.equal(run('replayRngIndex'),tape.length)
  } finally {
    run('replayPlaying=false;activeReplay=null;replayRecording=false;log=chestOriginalLog')
  }
})

test('converted equipment preserves physical stats, modifiers, tiers, identity, pricing and eligible powers', async () => {
  await ready()
  run(`(() => {
    const check=(ok,msg)=>{if(!ok)throw Error(msg)}
    const old={rng,pick,rollArtifactBonuses,makeArtifactItem,equip:player.equip,inventory:player.inventory}
    const stats=()=>({atk:playerAtk(true),def:playerDef(true),spd:playerSpdRaw(true),grace:playerGrace(true),
      hp:playerMaxHp(),mf:playerMf(),xp:xpMultiplier(),ranged:bowRangedAtk(player.equip.weapon),
      range:player.equip.weapon?.rangedRange||0})
    try {
      rng=()=>.999
      // Select powers without passive numeric changes; still use the real eligibility pool.
      pick=pool=>['ambusher','immovable'].find(id=>pool.includes(id)) || old.pick(pool)
      rollArtifactBonuses=()=>{throw Error('conversion rolled natural bonuses')}
      makeArtifactItem=()=>{throw Error('conversion generated unrelated artifact')}
      let n=0
      const mods=['atk','def','spd','hp','mf','xp','grace']
      for(const [slot,catalog] of [['weapon',WEAPONS],['shield',SHIELDS],['armor',ARMORS]]) {
        for(const base of catalog) {
          const mod=mods[n++%mods.length], amount=mod==='hp'?100:20
          const item={...base,kind:slot,base:base.name,name:'Modified '+base.name,mod,modAmt:amount,
            ...(mod==='xp'?{xpBonus:30}:{}),replayId:'conversion_'+n}
          const original=structuredClone(item)
          player.inventory=[];player.equip={weapon:null,shield:null,armor:null,blackkey:null}
          player.equip[slot]=item
          const before=stats(), beforeScore=equipmentSortValues(item).sum
          const enemy={humanoid:true,atk:10,def:5,spd:5,grace:3,maxHp:50,hp:50,gearScale:.5,
            shooterAbility:base.rangedAtk?'shooterArrows':null}
          applyEnemyEquipment(enemy,original)
          const beforeEnemy=enemyPermanentStats(enemy)
          check(convertEquipmentToArtifact(item,40)===item,'instance identity '+base.name)
          check(item.kind==='artifact'&&item.artifactSlot===slot&&item.tier===base.tier,'slot/tier '+base.name)
          for(const [key,value] of Object.entries(original)) {
            if(key==='name'||key==='kind')continue
            check(JSON.stringify(item[key])===JSON.stringify(value),'lost '+key+' on '+base.name)
          }
          check(item.originalGearName===original.name,'original modifier name')
          check(item.effectId==='gear_ability_only'&&Object.keys(item.bonuses).length===0&&item.maxHpPct===0,'no natural effect')
          check(!ARTIFACT_EFFECTS.some(effect=>effect.id===item.effectId),'natural pool unchanged')
          check(artifactAbilityPool(item).includes(item.abilityId),'eligible power '+base.name)
          check(itemStatLine(item)==='???'&&visibleItemTier(item)===null,'unidentified')
          check(!('mod' in Graveyard.snapshotItem(item,itemStatLine)),'public unidentified modifier hidden')
          check(JSON.stringify(stats())===JSON.stringify(before),'physical stats preserved '+base.name+' '+mod)
          check(equipmentSortValues(item).sum===beforeScore,'sorting preserved '+base.name)
          applyEnemyEquipment(enemy,item)
          check(JSON.stringify(enemyPermanentStats(enemy))===JSON.stringify(beforeEnemy),'enemy physical stats preserved '+base.name)
          check(!!equippedArmor(item)===(slot==='armor'),'glancing armor behavior '+base.name)
          const sellBase=SELL_VALUE_BY_TIER[item.tier]+item.modAmt*5
          check(itemSellValue(item)===Math.floor(sellBase/2)*2,'unidentified sale '+base.name)
          check(itemBuyValue(item)===Math.min(ARTIFACT_ABILITIES.pricing.maxBuyPrice,itemBaseValue(item)+200)*2,'unidentified price')
          item.identified=true
          check(visibleItemTier(item)===item.tier,'identified tier')
          const line=itemStatLine(item)
          check(physicalGearStatParts(original).every(part=>line.includes(part))&&line.includes(artifactAbilityDefinition(item).name),'visible modifier and power')
           check(!line.includes('Original:')&&!line.includes(original.name),'no redundant original name')
          check(itemSellValue(item)===(sellBase+Math.floor(artifactPriceBonus(item)*.25))*2,'identified sale')
          const publicItem=Graveyard.snapshotItem(item,itemStatLine)
          check(publicItem.abilityId===item.abilityId&&publicItem.modAmt===item.modAmt&&publicItem.rangedAtk===original.rangedAtk,'online gear data')
          if(base.rangedAtk&&mod==='atk')check(bowRangedAtk(item)===bowBaseRangedAtk(base)+amount,'bow Mighty applies once')
          check(convertEquipmentToArtifact(item,40)===null,'existing artifact cannot reconvert')
        }
      }
      const bow=makeBowItem('Hunting Bow');Object.assign(bow,{name:'Mighty Hunting Bow',mod:'atk',modAmt:20,tier:5})
      convertEquipmentToArtifact(bow,20);bow.identified=true
      check(bowRangedAtk(bow)===31.9 && bow.atk===2 &&
        itemStatLine(bow).includes('RANGED ATK 11.9+20'),'exceptional bow')
      const mighty={kind:'weapon',base:'Sabre',name:'Mighty Sabre',atk:6,grace:5,tier:5,baseValue:110,mod:'atk',modAmt:20}
      convertEquipmentToArtifact(mighty,0);mighty.identified=true
      check(itemStatLine(mighty).includes('ATK 6+20'),'exceptional melee base retained')
      rng=()=>0
      const cursed=makeBowItem('Short Bow');convertEquipmentToArtifact(cursed,0)
      check(cursed.curse&&cursed.possessor===null&&cursed.tier===1,'normal curse generation')
      cursed.identified=true
      check(itemSellValue(cursed)===(Math.floor(SELL_VALUE_BY_TIER[1]/4)+Math.floor(artifactPriceBonus(cursed)*.25))*2,'curse and explicit bow sellValue')
      const noPool={kind:'weapon',base:'Dagger',name:'Dagger',tier:1,baseValue:30,atk:2,grace:5}
      const original=JSON.stringify(noPool), domains=ARTIFACT_ABILITIES.itemDomains.meleeWeapon
      ARTIFACT_ABILITIES.itemDomains.meleeWeapon=[]
      try {check(convertEquipmentToArtifact(noPool)===null&&JSON.stringify(noPool)===original,'missing ability pool is atomic')}
      finally {ARTIFACT_ABILITIES.itemDomains.meleeWeapon=domains}
    } finally {rng=old.rng;pick=old.pick;rollArtifactBonuses=old.rollArtifactBonuses;makeArtifactItem=old.makeArtifactItem;
      player.equip=old.equip;player.inventory=old.inventory}
  })()`)
})

test('converted equipment persists through save, identification and seeded replay', async () => {
  await ready()
  const make=()=>clone(run(`(() => {
    const item=makeBowItem('Hunting Bow');Object.assign(item,{name:'Mighty Hunting Bow',mod:'atk',modAmt:20,tier:5,replayId:'converted_test'})
    return convertEquipmentToArtifact(item,10)
  })()`))
  const seed=run('rngState'), first=make(), firstEnd=run('rngState')
  run(`rngState=${seed};startReplayRecording()`)
  assert.deepEqual(make(),first)
  assert.equal(run('rngState'),firstEnd)
  const tape=clone(run('replayData.rng'))
  try {
    run(`activeReplay={rng:${JSON.stringify(tape)}};replayPlaying=true;replayRngIndex=0`)
    assert.deepEqual(make(),first)
    assert.equal(run('replayRngIndex'),tape.length)
  } finally {run('replayPlaying=false;activeReplay=null;replayRecording=false')}
  run(`player.inventory=[${JSON.stringify(first)}];player.equip={weapon:null,shield:null,armor:null,blackkey:null};
    merchantStock.push({...player.inventory[0],replayId:'merchant_converted'});
    groundItems.push({kind:'droppeditem',item:{...player.inventory[0],replayId:'ground_converted'},x:player.x,y:player.y,level:currentZ});
    globalThis.conversionOwner=enemies.find(e=>e.alive&&e.humanoid&&e.equipment);
    conversionOwner.stolenItem={...player.inventory[0],replayId:'stolen_converted'};
    globalThis.conversionOwnerId=conversionOwner.id`)
  const saved=clone(run('buildSaveObject()'))
  run(`loadGameFromObject(${JSON.stringify(saved)},{isReplayInit:true})`)
  assert.deepEqual(clone(run('player.inventory[0]')),first)
  assert.deepEqual(clone(run("merchantStock.find(i=>i.replayId==='merchant_converted')")),{...first,replayId:'merchant_converted'})
  assert.deepEqual(clone(run("groundItems.find(g=>g.item?.replayId==='ground_converted').item")),{...first,replayId:'ground_converted'})
  assert.deepEqual(clone(run('enemies.find(e=>e.id===conversionOwnerId).stolenItem')),{...first,replayId:'stolen_converted'})
  run(`globalThis.identifyTestLog=log;log=()=>{};player.godMode=true;
    globalThis.identifyTestTurn=consumeItemTurn;consumeItemTurn=()=>{};`)
  try {
    const before=run('rngState')
    run('identifyArtifact(0)')
    assert.equal(run('rngState'),before,'identification consumes no artifact RNG')
    assert.deepEqual(clone(run('player.inventory[0]')),{...first,identified:true})
  } finally {run('consumeItemTurn=identifyTestTurn;log=identifyTestLog;player.godMode=false')}
  run(`globalThis.conversionTradeSinks={renderTrade,renderInventory,log};renderTrade=()=>{};renderInventory=()=>{};log=()=>{};player.gold=3000`)
  try {
    const sell=run('itemSellValue(player.inventory[0])')
    run('sellItem(0)')
    assert.equal(run('player.gold'),3000+sell)
    const buy=run("itemBuyValue(merchantStock.find(i=>i.replayId==='converted_test'))")
    run("buyItem(merchantStock.find(i=>i.replayId==='converted_test'))")
    assert.equal(run('player.gold'),3000+sell-buy)
    assert.deepEqual(clone(run('player.inventory[0]')),{...first,identified:true})
  } finally {run('renderTrade=conversionTradeSinks.renderTrade;renderInventory=conversionTradeSinks.renderInventory;log=conversionTradeSinks.log')}
})

test('converted armor uses the normal glancing-hit branch during enemy melee', async () => {
  await ready();setupArtifactCombat('slow')
  try {
    run(`(() => {
      player.equip.armor={kind:'armor',name:'Sturdy Tunic',base:'Tunic',tier:1,baseValue:30,def:4,mod:'def',modAmt:2}
      const oldPick=pick
      try {pick=pool=>pool.includes('immovable')?'immovable':oldPick(pool);convertEquipmentToArtifact(player.equip.armor,20)}
      finally {pick=oldPick}
      player.hp=playerMaxHp();damageRoll=()=>12
      let draws=0;chance=()=>++draws===2
    })()`)
    const hp=run('player.hp')
    run('enemyAttackPlayer(batchTarget)')
    assert.equal(run('player.hp'),hp-4,'second hit check glances instead of receiving full damage')
  } finally {restoreArtifactCombat()}
})
