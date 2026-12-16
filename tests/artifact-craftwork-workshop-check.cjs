const {test} = require('node:test')
const assert = require('node:assert/strict')
const {run, context} = require('./helpers/node-game-runtime.cjs')

async function ready() {
  await run('loadContent()')
  context.craftworkSave = require('./saves/Tester_start.json')
  run(`loadGameFromObject(structuredClone(craftworkSave),{isReplayInit:true})
    log=()=>{};replayRecording=false;replayAnimationsDisabled=true;enemies=[];npcs=[];groundItems=[];occupied=new Set()
    currentZ=-3;currentCave=-1;map=deepLevels[1].map;undergroundDiscovered=deepLevels[1].discovered
    globalThis.station=caveDecorations.find(p=>p.kind==='workshop'&&p.level===-3)
    player.x=station.x;player.y=station.y;player.race='human';player.hp=player.maxHp=1000
    player.inventory=[];player.equip={weapon:null,armor:null,shield:null}
    player.wayfaring=ArtifactWayfaring.freshState()
    globalThis.gear=(name,overrides)=> {
      const {slot,base}=artifactGearBase(name)
      return {...base,kind:slot,base:name,...overrides}
    }
    globalThis.power=id=>makeArtifactTrinket('Mallet',ARTIFACT_EFFECTS[0],0,id)
    globalThis.work=(id,item,turns=5)=> {
      for(let turn=0;turn<turns;turn++) if(!Crafting.perform(station,id,item)) return false
      return true
    }
  `)
}

test('Salvage yields iron by tier, recovers the crystal and sells for 10g per piece', async () => {
  await ready()
  run(`player.inventory=[power('salvage'),gear('Brass Armor',{inlaidCrystal:'ruby'}),
    gear('Titan Warpick',{mod:'atk',modAmt:7}),gear('Spear'),gear('Lance'),gear('Kanabo Club'),gear('Bone Cleaver'),
    gear('Pelt Shield'),gear('Studded Leather'),makeBowItem('Short Bow'),gear('Tower Shield')];
    const salvageFixtureArtifact=convertEquipmentToArtifact(gear('Dagger'),0,{testAbilityId:'masterwork'})
    player.inventory.push(salvageFixtureArtifact)
    globalThis.salvageBrass = player.inventory[1]
    globalThis.salvagePick = player.inventory[2]
  `)
  assert.deepEqual(JSON.parse(run(`JSON.stringify(player.inventory.map(item=>Crafting.available(station,'salvage',item)))`)), [
    false,true,true,false,false,false,false,false,false,false,true,false,
  ])
  run(`player.inventory[0].identified=false;globalThis.beforeTurn=turnCount`)
  assert.equal(run("Crafting.perform(station,'salvage',salvageBrass)"),false)
  assert.equal(run('turnCount'),run('beforeTurn'))
  run('player.inventory[0].identified=true')
  assert.equal(run("work('salvage',salvageBrass,4)"),true)
  assert.equal(run("Campfires.count('ironPiece')"),0)
  assert.equal(run('player.inventory.includes(salvageBrass)'),true)
  assert.equal(run("Crafting.perform(station,'salvage',salvageBrass)"),true)
  assert.equal(run('turnCount-beforeTurn'),5)
  assert.equal(run("Campfires.count('ruby')"),1)
  assert.equal(run("Campfires.count('ironPiece')"),2)
  assert.equal(run("work('salvage',salvagePick)"),true)
  assert.equal(run("Campfires.count('ironPiece')"),7)
  assert.equal(run("player.inventory.filter(item=>item.kind==='ironPiece').length"),1)
  run(`const ironIndex=player.inventory.findIndex(item=>item.kind==='ironPiece')
    globalThis.goldBefore=player.gold
    sellItem(ironIndex,true)`)
  assert.equal(run('player.gold-goldBefore'),70)
})

test('Maker’s Mark completion preserves identity and existing owners across a save', async () => {
  await ready()
  run(`player.inventory=[power('makers_mark'),power('makers_mark'),
    gear('Dagger',{name:'Dagger of the Smith',possessor:'the Smith'}),gear('Dagger'),makeBowItem('Short Bow')]
    globalThis.dagger=player.inventory[2];globalThis.dagger2=player.inventory[3]
    globalThis.baseSale=itemSellValue(dagger)
    globalThis.originalEnemyTurn=enemyTurn
  `)
  assert.equal(run("work('makers_mark',dagger,4)"),true)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('makers_mark')"),0)
  run(`enemyTurn=()=>{turnCount++;artifactLosePlayerHp(1);player.hp=1000}`)
  assert.equal(run("Crafting.perform(station,'makers_mark',dagger)"),true)
  assert.equal(run('player.crafting'),null)
  assert.equal(run('!!dagger.makersMark'),false)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('makers_mark')"),0)
  run('enemyTurn=originalEnemyTurn')
  assert.equal(run("work('makers_mark',dagger,4)"),true)
  run(`globalThis.targetId=dagger.replayId;loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true})
    station=caveDecorations.find(p=>p.kind==='workshop'&&p.level===-3)
    dagger=player.inventory.find(item=>item.replayId===targetId)
    dagger2=player.inventory.find(item=>item.name==='Dagger')`)
  assert.equal(run('player.crafting.progress'),4)
  assert.equal(run("Crafting.perform(station,'makers_mark',dagger)"),true)
  assert.equal(run('dagger.replayId'),run('targetId'))
  assert.equal(run("dagger.name==='Dagger of the Smith'&&dagger.atk===4&&dagger.grace===6"),true)
  assert.equal(run('ArtifactCraftwork.isMagicalGear(dagger)'),true)
  assert.equal(run('itemSellValue(dagger)'),run('baseSale'))
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('makers_mark')"),1000)
  assert.equal(run("Crafting.perform(station,'makers_mark',dagger2)"),false,'copies share the cooldown')
  run(`player.wayfaring.cooldowns.makers_mark=turnCount`)
  assert.equal(run("Crafting.perform(station,'makers_mark',dagger)"),false,'one mark per instance')
  assert.equal(run("work('makers_mark',dagger2)"),true)
  assert.equal(run("dagger2.possessor===player.name&&dagger2.name==='Dagger of '+player.name"),true)
  run('loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true})')
  assert.equal(run('player.inventory.filter(item=>item.makersMark&&item.atk===4&&item.grace===6).length'),2)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('makers_mark')"),1000)
})

test('Gear work replays the selected instance and its output exactly once', async () => {
  await ready()
  run(`player.inventory=[power('salvage'),gear('War Hammer'),gear('War Hammer'),
    power('crystal_inlay'),createItem('ruby')];startReplayRecording()
    globalThis.leftId=player.inventory[1].replayId
    globalThis.workshopState=()=>JSON.stringify([turnCount,player.inventory,player.crafting])`)
  run(`for(let i=0;i<5;i++){
    if (!Crafting.perform(station,'crystal_inlay',player.inventory[2],'ruby')) throw Error('Inlay failed')
  }`)
  assert.equal(run("work('salvage',player.inventory[2])"),true)
  assert.equal(run("player.inventory.some(item=>item.replayId===leftId)"),true)
  run(`globalThis.workRecord=structuredClone(replayData);globalThis.expectedWorkshop=workshopState()
    replayRecording=false;loadGameFromObject(workRecord.initialState,{isReplayInit:true});
    activeReplay=workRecord;replayPlaying=true;replaySimulationMode=true;replayAnimationsDisabled=true;replayRngIndex=0`)
  for (const action of context.workRecord.actions) {
    context.workshopAction = action
    await run('runReplayAction(workshopAction)')
  }
  assert.equal(run('workshopState()'),run('expectedWorkshop'))
  assert.equal(run('replayRngIndex'),context.workRecord.rng.length)
  run('replayPlaying=false;replaySimulationMode=false;activeReplay=null')
})

test('Reforge shortens Craftwork cooldowns once after an ordinary equipped shield block', async () => {
  await ready()
  run(`player.equip.shield=gear('Buckler')
    player.inventory=[power('reforge'),power('reforge')]
    player.inventory[0].identified=false
    player.inventory[1].identified=false
    Object.assign(player.wayfaring.cooldowns,{makers_mark:turnCount+10,call_to_arms:turnCount+2,twist_of_fate:turnCount+20})
    ArtifactOmens.defenseRoll=(_prob,_ctx,_id,kind)=>kind==='block'
    shieldingBlockChance=()=>1
    globalThis.attacker=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,id:'reforge-test',name:'Goblin',
      baseName:'Goblin',x:player.x+1,y:player.y,level:currentZ,levelKind:currentLevelKind(),
      alive:true,hp:20,maxHp:20,equipment:null,shooterAbility:null})
    enemyAttackPlayer(attacker)`)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('makers_mark')"),5)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('call_to_arms')"),0)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('twist_of_fate')"),20)
})

test('Crystal Inlay uses one selected crystal after five turns and keeps the gear identity', async () => {
  await ready()
  run(`player.inventory=[power('crystal_inlay'),power('makers_mark'),makeBowItem('Short Bow'),
    gear('Dagger'),gear('Dagger',{mod:'atk',modAmt:3}),
    createItem('quartz',{count:2}),createItem('amber')]
    globalThis.inlayBow=player.inventory[2];globalThis.inlayDagger=player.inventory[3]
    globalThis.bowValue=itemSellValue(inlayBow)
    globalThis.bowBuyValue=itemBuyValue(inlayBow)
    globalThis.craftCrystal=(item,kind,turns=5)=>{
      for(let turn=0;turn<turns;turn++) if(!Crafting.perform(station,'crystal_inlay',item,kind)) return false
      return true
    }`)
  assert.equal(run("craftCrystal(inlayBow,'ironPiece')"),false)
  assert.equal(run("craftCrystal(player.inventory[4],'quartz')"),false)
  assert.equal(run("craftCrystal(inlayBow,'quartz',4)"),true)
  assert.equal(run("Campfires.count('quartz')"),2)
  run(`globalThis.bowId=inlayBow.replayId
    loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true})
    station=caveDecorations.find(p=>p.kind==='workshop'&&p.level===-3)
    inlayBow=player.inventory.find(i=>i.replayId===bowId)
    inlayDagger=player.inventory.find(i=>i.kind==='weapon'&&i.base==='Dagger'&&!i.mod)`)
  assert.equal(run('player.crafting.material'), 'quartz')
  assert.equal(run("craftCrystal(inlayBow,'quartz',1)"),true)
  assert.equal(run("Campfires.count('quartz')"),1)
  assert.equal(run('inlayBow.replayId'),run('bowId'))
  assert.equal(run('inlayBow.atk'),1)
  assert.equal(run('bowRangedAtk(inlayBow)'),6)
  assert.equal(run('itemSellValue(inlayBow)-bowValue'),8)
  assert.equal(run('itemBuyValue(inlayBow)-bowBuyValue'),8)
  assert.equal(run("craftCrystal(inlayBow,'amber',1)"),false)
  assert.equal(run("craftCrystal(inlayDagger,'amber')"),true)
  assert.equal(run("work('makers_mark',inlayDagger)"),true,'marking accepts inlaid melee weapons')
  assert.equal(run("inlayDagger.inlaidCrystal==='amber'&&inlayDagger.makersMark"),true)
  assert.equal(run("player.inventory.some(item=>item.kind==='ironPiece')"),false)
  assert.match(run('itemStatLine(inlayDagger)'), /Amber inlay/)
})

test('Equipped crystals use direct-hit damage, ordinary status deadlines and independent resistance rolls', async () => {
  await ready()
  run(`globalThis.inlayTarget=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,id:'inlay-target',name:'Goblin',
    x:player.x+1,y:player.y,level:currentZ,levelKind:currentLevelKind(),alive:true,hp:200,maxHp:200,
    equipment:null,shooterAbility:null})
    globalThis.setArmorCrystal=kind=>player.equip.armor=gear('Brass Armor',{inlaidCrystal:kind})
    globalThis.setShieldCrystal=kind=>player.equip.shield=gear('Buckler',{inlaidCrystal:kind})
    globalThis.setWeaponCrystal=kind=>player.equip.weapon=gear('Dagger',{inlaidCrystal:kind})
    globalThis.originalChance=chance`)
  assert.equal(run("setWeaponCrystal('sapphire');ArtifactCraftwork.targetDefense(player.equip.weapon,20)"),15)
  assert.equal(run("setWeaponCrystal('emerald');ArtifactCraftwork.strikeMultiplier(player.equip.weapon,inlayTarget)"),1)
  assert.equal(run("inlayTarget.poisonTurns=1;ArtifactCraftwork.strikeMultiplier(player.equip.weapon,inlayTarget)"),1.25)
  assert.equal(run("setWeaponCrystal('aquamarine');map[player.y][player.x]='river';map[inlayTarget.y][inlayTarget.x]='water';ArtifactCraftwork.strikeMultiplier(player.equip.weapon,inlayTarget)"),1.25)
  assert.equal(run("setArmorCrystal('sapphire');setShieldCrystal('sapphire');artifactIncomingHit(100,inlayTarget,null,false,'magic').damage"),70)
  assert.equal(run("artifactIncomingHit(100,inlayTarget,null,false,'projectile').damage"),100)
  assert.equal(run("setArmorCrystal('aquamarine');setShieldCrystal('ruby');player.hp=300;artifactIncomingHit(100,inlayTarget,null,false,'projectile').damage"),75)
  assert.equal(run("player.hp=301;artifactIncomingHit(100,inlayTarget,null,false,'projectile').damage"),85)
  assert.equal(run("setWeaponCrystal('ruby');player.hp=300;ArtifactCraftwork.strikeMultiplier(player.equip.weapon,inlayTarget)"),1.25)
  assert.equal(run("player.hp=301;ArtifactCraftwork.strikeMultiplier(player.equip.weapon,inlayTarget)"),1)
  for (const [stone, field, duration] of [
    ['amethyst','artifactConfusedUntilTurn',3],
    ['topaz','artifactSlowUntilTurn',4],
    ['amber','omensRootUntil',1],
  ]) {
    assert.equal(run(`(() => {
      chance=()=>true;setWeaponCrystal('${stone}')
      const beforeStatus=inlayTarget.${field}
      ArtifactCraftwork.offensiveHit(player.equip.weapon,inlayTarget,0)
      if (beforeStatus!==inlayTarget.${field}) throw Error('Zero damage applied a status')
      ArtifactCraftwork.offensiveHit(player.equip.weapon,inlayTarget,1)
      return inlayTarget.${field}-turnCount-1
    })()`),duration)
  }
  for (const [stone,status,rate] of [
    ['emerald','poison',.25],['topaz','slow',.50],['amber','root',.50],
  ]) {
    run(`setArmorCrystal('${stone}');setShieldCrystal('${stone}');
      globalThis.resistanceChecks=[]
      chance=probability=>{resistanceChecks.push(probability);return resistanceChecks.length===1}`)
    assert.equal(run(`ArtifactCraftwork.resists('${status}')`),true)
    assert.deepEqual(JSON.parse(run('JSON.stringify(resistanceChecks)')),[rate,rate])
  }
  run('chance=originalChance')
})

test('Maker’s Madness counts shared carry turns and expires in world time', async () => {
  await ready()
  run(`player.inventory=[power('makers_madness'),power('makers_madness')]
    player.inventory.forEach(item=>item.identified=false)
    globalThis.madnessLogs=[]
    log=message=>madnessLogs.push(message)
    globalThis.nextMadnessTurn=()=>{turnCount++;ArtifactCraftwork.tickMadness()}
    globalThis.source=player.inventory[0];globalThis.realMadnessRandInt=randInt
    globalThis.madnessRolls=0
    randInt=(min,max)=>{if(min!==600||max!==1000)throw Error('Wrong range');madnessRolls++;return min}`)
  run('nextMadnessTurn()')
  assert.equal(run('player.makersMadness.remaining'),599)
  run('player.inventory=[];nextMadnessTurn()')
  assert.equal(run('player.makersMadness.remaining'),599)
  run('player.inventory=[source];for(let i=0;i<599;i++)nextMadnessTurn();randInt=realMadnessRandInt')
  assert.equal(run('madnessRolls'),1)
  assert.equal(run('player.makersMadness.until-turnCount'),400)
  assert.equal(run("activePlayerStatuses().find(s=>s.id==='makers-madness').counter"),'400t')
  assert.equal(run("activePlayerStatuses().find(s=>s.id==='makers-madness').label"),'Restlessness')
  run('source.identified=true')
  assert.equal(run("activePlayerStatuses().find(s=>s.id==='makers-madness').label"),'Maker’s Madness')
  run('source.identified=false')
  const beforeStatusRead=run('JSON.stringify([player.makersMadness,turnCount,rngState])')
  run('activePlayerStatuses();activePlayerStatuses()')
  assert.equal(run('JSON.stringify([player.makersMadness,turnCount,rngState])'),beforeStatusRead)
  assert.deepEqual(JSON.parse(run('JSON.stringify(madnessLogs)')),['Something stirs in your backpack.'])
  run("player.inventory.push(gear('Buckler'));globalThis.untouchedTurn=turnCount")
  assert.equal(run("Crafting.perform(station,'makers_madness',player.inventory[1])"),false)
  assert.equal(run('turnCount'),run('untouchedTurn'))
  run('player.inventory=[];nextMadnessTurn()')
  assert.equal(run("activePlayerStatuses().find(s=>s.id==='makers-madness').counter"),'399t')
  run('for(let i=0;i<399;i++)nextMadnessTurn()')
  assert.equal(run('player.makersMadness'),undefined)
  assert.equal(run("activePlayerStatuses().some(s=>s.id==='makers-madness')"),false)
})

test('Maker’s Madness saves the anvil, keeps its tier, and spends escalating costs on success', async () => {
  await ready()
  run(`globalThis.offering=gear('Royal Armor',{inlaidCrystal:'ruby'})
    player.inventory=[power('makers_madness'),offering,createItem('ironPiece',{count:4})]
    player.makersMadness={stage:'awake',until:turnCount+1}`)
  assert.equal(run("Crafting.perform(station,'makers_madness',offering)"),true)
  assert.equal(run('player.makersMadness.stage'),'workshop')
  assert.equal(run("activePlayerStatuses().find(s=>s.id==='makers-madness').counter"),'Workshop')
  run(`globalThis.madnessEnemyTurn=enemyTurn
    enemyTurn=()=>{turnCount++;artifactLosePlayerHp(1);player.hp=1000}`)
  assert.equal(run("Crafting.perform(station,'makers_madness',offering)"),true)
  assert.equal(run('player.crafting'),null)
  assert.equal(run('player.inventory.includes(offering)'),true)
  assert.equal(run('player.makersMadness.stage'),'workshop')
  run('enemyTurn=madnessEnemyTurn')
  assert.equal(run("work('makers_madness',offering)"),true)
  assert.equal(run('player.inventory.includes(offering)'),false)
  assert.equal(run("Campfires.count('ruby')"),0)
  assert.equal(run("Campfires.count('ironPiece')"),4)
  assert.equal(run("!!ArtifactCraftwork.madnessResult().mod&&ArtifactCraftwork.madnessResult().tier===5"),true)
  assert.equal(run('player.inventory.includes(ArtifactCraftwork.madnessResult())'),false)
  run(`globalThis.firstResult=ArtifactCraftwork.madnessResult()
    globalThis.anvilBefore=JSON.stringify(firstResult)
    loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true})
    station=caveDecorations.find(p=>p.kind==='workshop'&&p.level===-3)`)
  assert.equal(run('JSON.stringify(ArtifactCraftwork.madnessResult())'),run('anvilBefore'))
  assert.equal(run("work('makers_madness',undefined)"),true)
  assert.equal(run("Campfires.count('ironPiece')"),3)
  assert.equal(run("ArtifactCraftwork.madnessResult().tier"),5)
  assert.equal(run("ArtifactCraftwork.madnessResult().name===firstResult.name"),false)
  assert.equal(run("work('makers_madness',undefined)"),true)
  assert.equal(run("Campfires.count('ironPiece')"),1)
  assert.equal(run("Crafting.perform(station,'makers_madness')"),false)
  run(`addInventoryItem('ironPiece',{count:2})
    globalThis.lastResult=ArtifactCraftwork.madnessResult()
    enemyTurn=()=>{turnCount++;artifactLosePlayerHp(1);player.hp=1000}`)
  assert.equal(run("Crafting.perform(station,'makers_madness')"),true)
  assert.equal(run("Campfires.count('ironPiece')"),3)
  assert.equal(run('player.makersMadness'),undefined)
  assert.equal(run('player.inventory.filter(item=>item===lastResult).length'),1)
  run('enemyTurn=madnessEnemyTurn')
})

test('Maker’s Madness replays forging, reforging and taking the weapon', async () => {
  await ready()
  run(`player.inventory=[power('makers_madness'),gear('Pelt Shield'),createItem('ironPiece')]
    globalThis.offering=player.inventory[1]
    player.makersMadness={stage:'waiting',remaining:1}
    consecutiveWaitTurns=0
    startReplayRecording()
    globalThis.madnessSnapshot=()=>JSON.stringify([turnCount,player.inventory,player.crafting,player.makersMadness])`)
  await run('skipTurn()')
  assert.equal(run('player.makersMadness.until-turnCount'),400)
  assert.equal(run("work('makers_madness',offering)"),true)
  assert.equal(run("ArtifactCraftwork.madnessResult().tier"),3)
  assert.equal(run("work('makers_madness',undefined)"),true)
  assert.equal(run("ArtifactCraftwork.takeMadnessResult(station)"),true)
  assert.equal(run("ArtifactCraftwork.takeMadnessResult(station)"),false)
  run(`globalThis.madnessRecord=structuredClone(replayData)
    globalThis.madnessExpected=madnessSnapshot()
    replayRecording=false;loadGameFromObject(madnessRecord.initialState,{isReplayInit:true})
    activeReplay=madnessRecord;replayPlaying=true;replaySimulationMode=true;replayAnimationsDisabled=true;replayRngIndex=0`)
  for (const action of context.madnessRecord.actions) {
    context.madnessAction=action
    await run('runReplayAction(madnessAction)')
  }
  assert.equal(run('madnessSnapshot()'),run('madnessExpected'))
  assert.equal(run('replayRngIndex'),context.madnessRecord.rng.length)
  run('replayPlaying=false;replaySimulationMode=false;activeReplay=null')
  run(`station=caveDecorations.find(p=>p.kind==='workshop'&&p.level===-3)
    player.makersMadness={stage:'awake',until:turnCount+10}
    globalThis.anotherOffering=gear('Brass Armor');player.inventory.push(anotherOffering)`)
  assert.equal(run("work('makers_madness',anotherOffering)"),true)
  run(`globalThis.movingResult=ArtifactCraftwork.madnessResult()
    player.x=station.x+2
    markPlayerPositionChanged(true)
    ArtifactCraftwork.syncMadnessWorkshop()`)
  assert.equal(run('player.makersMadness'),undefined)
  assert.equal(run('player.inventory.filter(item=>item===movingResult).length'),1)
})
