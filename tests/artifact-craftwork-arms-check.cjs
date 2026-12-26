const {test} = require('node:test')
const assert = require('node:assert/strict')
const {run,context} = require('./helpers/node-game-runtime.cjs')

async function ready() {
  await run('loadContent()')
  context.armsSave = require('./saves/Tester_start.json')
  run(`loadGameFromObject(structuredClone(armsSave),{isReplayInit:true})
    log=()=>{};replayRecording=false;replayAnimationsDisabled=true
    invOpen=false;mapOpen=false;raceOpen=false
    currentZ=0;map=surfaceMap;spawnPoint={x:101,y:101}
    player.x=50;player.y=50;player.hp=player.maxHp=1000;player.permadeath=false
    player.race='human';player.godMode=false;player.wayfaring=ArtifactWayfaring.freshState()
    player.equip={weapon:null,armor:null,shield:null}
    enemies=[];npcs=[];groundItems=[];occupied=new Set()
    for(let y=41;y<=59;y++) for(let x=41;x<=59;x++) {
      map[y][x]='cavewall';grasslandTrees.delete(keyXY(x,y));discovered[y][x]=true
    }
    globalThis.armsGear=(base='Dagger',extra={})=>({...artifactGearBase(base).base,kind:'weapon',base,...extra})
    globalThis.armsSource=makeArtifactTrinket('Mallet',ARTIFACT_EFFECTS[0],0,'call_to_arms')
    globalThis.armedFoe=(id,x,y,extra={})=>({
      id,name:'Giant Rat',baseName:'Giant Rat',x,y,level:0,
      hp:100,maxHp:100,alive:true,atk:1,def:100,spd:1,aggro:5,tier:1,
      abilities:[],wander:false,aware:false,groundingLostAbilities:[],...extra
    })
    globalThis.fly=(item,x,y)=>({item:{...item,replayId:item.replayId||'weapon-'+x+'-'+y},x,y,firstTurn:turnCount})
    globalThis.putArms=(item,x,y)=>groundItems.push({kind:'droppeditem',item,x,y,level:currentZ,levelKind:currentLevelKind()})
    player.inventory=[armsSource,armsGear(),armsGear()]
    map[50][50]='grass'
  `)
}

test('Call to Arms commits the largest legal placement, keeps gear identities and acts from the following turn', async () => {
  await ready()
  run(`map[50][51]='grass';putArms(armsGear(),51,50)
    globalThis.armsBefore=JSON.stringify([rngState,turnCount,player.inventory,groundItems])
  `)
  assert.equal(run('ArtifactCraftwork.callToArms(armsSource)'),false,'one cell cannot serve two items')
  assert.equal(run('JSON.stringify([rngState,turnCount,player.inventory,groundItems])'),run('armsBefore'))
  run(`map[50][52]='grass'
    groundItems[0].x=52
    globalThis.originalArmsTick=turnCount
    player.equip.weapon=armsGear()
  `)
  assert.equal(run('ArtifactCraftwork.callToArms(armsSource)'),true)
  assert.equal(run('turnCount-originalArmsTick'),1)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('call_to_arms')"),399)
  assert.equal(run('player.animatedWeapons.length'),2)
  assert.equal(run('ArtifactCraftwork.weaponAt(52,50).firstTurn'),run('turnCount+1'))
  assert.equal(run('player.inventory.filter(item=>item.kind==="weapon").length'),1)
  assert.equal(run('player.equip.weapon.base'),'Dagger')
  assert.equal(run('playerPathCanTraverse(51,50)'),false)
  assert.equal(run('enemyTileOpen(armedFoe("p",52,50),51,50)'),false)
  assert.equal(run('clearProjectilePath(armedFoe("p",53,50))?.length'),4)
  assert.equal(run('occupied.has(keyXY(51,50))&&occupied.has(keyXY(52,50))'),true)

  run('globalThis.expectedRecall=ArtifactCraftwork.weaponAt(51,50).item')
  await run('tryMove(1,0)')
  assert.equal(run('turnCount-originalArmsTick'),2)
  assert.equal(run('player.x'),50)
  assert.equal(run('player.inventory.includes(expectedRecall)'),true)
  assert.equal(run('player.animatedWeapons.length'),1)

  run(`ArtifactCraftwork.releaseWeapons();groundItems=[]
    player.inventory=[armsSource,armsGear(),armsGear()]
    delete player.wayfaring.cooldowns.call_to_arms
    map[49][50]=map[51][50]='grass'
    putArms(armsGear('Dagger',{name:'Ground dagger'}),51,50)`)
  assert.equal(run('ArtifactCraftwork.callToArms(armsSource)'),true)
  assert.equal(run('player.animatedWeapons.length'),3)
  assert.equal(run('ArtifactCraftwork.weaponAt(51,50).item.name'),'Ground dagger','the matching reserves this unique ground cell')
})

test('Call to Arms applies tier accuracy, immunity and crystal damage without using the hero’s weapon', async () => {
  await ready()
  run(`for(let x=51;x<=55;x++) map[50][x]='grass'
    for(let x=50;x<=53;x++) map[51][x]='grass'
    globalThis.immuneFoe=armedFoe('immune',53,50,{immunityUntilTurn:turnCount+100})
    globalThis.ordinaryFoe=armedFoe('ordinary',53,51)
    enemies=[immuneFoe]
    globalThis.markedDagger=armsGear('Dagger',{atk:7,makersMark:true,inlaidCrystal:'ruby'})
    player.animatedWeapons=[fly(markedDagger,52,50)]
    rebuildActiveLevelOccupancy()
    globalThis.beforeArmsChance=chance
    chance=()=>false
  `)
  try {
    run('ArtifactCraftwork.tickWeapons()')
    assert.equal(run('player.animatedWeapons.length'),1)
    assert.equal(run('!!player.animatedWeapons[0].skipTargetId'),false,'a miss is not a zero-damage hit')
    run('chance=()=>true;ArtifactCraftwork.tickWeapons()')
    assert.equal(run('player.animatedWeapons[0].skipTargetId'),'immune')
    assert.equal(run('immuneFoe.hp'),100)
    run(`enemies.push(ordinaryFoe);rebuildActiveLevelOccupancy()
      camX=200;camY=200;player.hp=300
      ArtifactCraftwork.tickWeapons()`)
    assert.equal(run('ordinaryFoe.hp'),74,'round (10 + 1.5 × 7) × 1.25 only once, bypassing DEF')
    assert.equal(run('player.inventory.some(item=>item.makersMark&&item.atk===7&&item.inlaidCrystal==="ruby")'),true)
    assert.equal(run('!!player.animatedWeapons'),false)

    run(`immuneFoe.immunityUntilTurn=0;immuneFoe.abilities=['evades']
      enemies=[immuneFoe];player.animatedWeapons=[fly(armsGear(),52,50)]
      rebuildActiveLevelOccupancy();ArtifactCraftwork.tickWeapons()`)
    assert.equal(run('immuneFoe.hp'),100)
    assert.equal(run('player.animatedWeapons.length'),1,'active enemy evasion leaves the weapon alive')
  } finally {run('chance=beforeArmsChance')}
})

test('Call to Arms flies over water, takes one action per turn, and pauses in Time Shift', async () => {
  await ready()
  run(`for(let x=51;x<=56;x++) map[50][x]=x===53||x===54?'water':'grass'
    enemies=[armedFoe('far',56,50)]
    player.animatedWeapons=[fly(armsGear(),51,50)]
    rebuildActiveLevelOccupancy()
    ArtifactSpirits.timeShift().remainingActions=2
    ArtifactCraftwork.tickWeapons()`)
  assert.equal(run('player.animatedWeapons[0].x'),51)
  run('ArtifactSpirits.timeShift().remainingActions=0;ArtifactCraftwork.tickWeapons()')
  assert.equal(run('player.animatedWeapons[0].x'),52)
  run('ArtifactCraftwork.tickWeapons()')
  assert.equal(run('player.animatedWeapons[0].x'),53)
  run("map[50][54]='dwarvendoorclosed';ArtifactCraftwork.tickWeapons()")
  assert.equal(run('player.animatedWeapons[0].x'),52,'closed doors cut the route; the weapon follows the player')
  assert.equal(run('enemies[0].hp'),100)

  run(`enemies=[]
    for(let x=41;x<50;x++) map[50][x]='grass'
    player.animatedWeapons=[fly(armsGear(),49,50)]
    rebuildActiveLevelOccupancy()
    globalThis.remotePathChecks=0
    const originalBlocks=Mining.blocksPathAt
    try {
      Mining.blocksPathAt=(x,y)=>{
        if(x<48)remotePathChecks++
        return originalBlocks(x,y)
      }
      ArtifactCraftwork.tickWeapons()
    } finally {Mining.blocksPathAt=originalBlocks}
  `)
  assert.equal(run('player.animatedWeapons[0].x'),49)
  assert.equal(run('remotePathChecks'),0,'a waiting weapon need not search the corridor behind it')
})

test('Call to Arms restores active weapons from save and replays activation and recovery', async () => {
  await ready()
  run(`map[50][51]=map[50][52]='grass';putArms(armsGear('Dagger',{inlaidCrystal:'amber'}),52,50)
    startReplayRecording();ArtifactCraftwork.callToArms(armsSource)
    globalThis.armsActiveSave=JSON.parse(JSON.stringify(buildSaveObject()))
    globalThis.activeArms=JSON.stringify(player.animatedWeapons)
  `)
  await run('tryMove(1,0)')
  run(`globalThis.armsRecord=structuredClone(replayData)
    globalThis.armsState=()=>JSON.stringify([player.x,player.y,turnCount,player.animatedWeapons,player.inventory])
    globalThis.armResult=armsState()
    replayRecording=false
    loadGameFromObject(structuredClone(armsActiveSave),{isReplayInit:true})
  `)
  assert.equal(run('JSON.stringify(player.animatedWeapons)'),run('activeArms'))
  assert.equal(run('occupied.has(keyXY(51,50))&&occupied.has(keyXY(52,50))'),true)
  run(`loadGameFromObject(structuredClone(armsRecord.initialState),{isReplayInit:true})
    activeReplay=armsRecord;replayPlaying=true;replaySimulationMode=true;replayAnimationsDisabled=true;replayRngIndex=0
  `)
  for (const action of context.armsRecord.actions) {
    context.armsAction = action
    await run('runReplayAction(armsAction)')
  }
  assert.equal(run('armsState()'),run('armResult'))
  assert.equal(run('replayRngIndex'),context.armsRecord.rng.length)
})

test('Call to Arms animates the step and strike after committing movement and damage', async () => {
  await ready()
  run(`clearEnemyAnims();damageAnims=[];fxAnims=[]
    for(let x=51;x<=53;x++) map[50][x]='grass'
    globalThis.visualPrey=armedFoe('visual-prey',53,50,{hp:1})
    globalThis.visualWeapon=fly(armsGear(),51,50)
    enemies=[visualPrey];player.animatedWeapons=[visualWeapon]
    rebuildActiveLevelOccupancy();replayAnimationsDisabled=false;replaySimulationMode=false
    ArtifactCraftwork.tickWeapons()`)
  assert.equal(run('visualWeapon.x'),52)
  assert.equal(run('occupied.has(keyXY(52,50))&&!occupied.has(keyXY(51,50))'),true)
  assert.equal(run('flyingWeaponFrames(0)[0].x'),51)
  assert.equal(run('flyingWeaponFrames(MOVE_ANIM_MS/2)[0].x'),51.875,'same easing as an NPC step')
  assert.equal(run('flyingWeaponFrames(MOVE_ANIM_MS)[0].x'),52)
  assert.deepEqual(JSON.parse(run('JSON.stringify(buildSaveObject().player.animatedWeapons[0])')),
    {item:JSON.parse(run('JSON.stringify(visualWeapon.item)')), x:52, y:50, firstTurn:run('visualWeapon.firstTurn')})

  const originalNow = context.performance.now
  try {
    context.performance.now=()=>200
    run(`globalThis.visualChance=chance
      chance=()=>false
      ArtifactCraftwork.tickWeapons()
      chance=visualChance`)
    assert.equal(run('flyingWeaponFrames(200+ENEMY_MELEE_ANIM_MS/2)[0].x'),52.35)
    assert.equal(run('damageAnims.at(-1).amount'), 'Miss!')
    assert.equal(run('layoutDamageNumbers(200);damageAnims.at(-1).displayY'),undefined)
    assert.equal(run('flyingWeaponFrames(200+ENEMY_MELEE_ANIM_MS)[0].x'),52,'a miss returns to its tile')

    context.performance.now=()=>400
    run(`damageAnims=[]
      chance=p=>p===0.6
      try {ArtifactCraftwork.tickWeapons()} finally {chance=visualChance}`)
    assert.equal(run('visualPrey.alive'),false)
    assert.equal(run('ArtifactCraftwork.animatedWeapons().length'),0)
    assert.equal(run('occupied.has(keyXY(52,50))'),false,'the lunge sprite does not occupy its tile')
    assert.equal(run('flyingWeaponFrames(400)[0].x'),52,'consumed weapon is still drawn before impact')
    assert.equal(run('flyingWeaponFrames(400+ENEMY_MELEE_ANIM_MS/2)[0].x'),52.35)
    assert.equal(run('layoutDamageNumbers(400+ENEMY_MELEE_ANIM_MS/2-1);damageAnims.at(-1).displayY'),undefined)
    assert.equal(run('layoutDamageNumbers(400+ENEMY_MELEE_ANIM_MS/2);Number.isFinite(damageAnims.at(-1).displayY)'),true)
    assert.equal(run('fxAnims.some(anim=>anim.holdUntilImpact&&anim.start===400+ENEMY_MELEE_ANIM_MS/2)'),true)
    assert.equal(run(`(() => {
      const drawGlyph=drawCreature, drawImage=drawImageVisualWithShadow, drawMap=renderMinimap, tileMode=USE_TILE_IMAGES
      const image=specificItemIconPath(visualWeapon.item) || itemIconPath('weapon')
      const previousImage=preloadedImages.get(image)
      const previousAlpha=ctx.globalAlpha
      const modes=[]
      snapCameraToPlayer()
      preloadedImages.set(image,{})
      renderMinimap=()=>{}
      drawCreature=(x,y,glyph,...rest)=>glyph==='⚔' ? modes.push('ascii='+ctx.globalAlpha) : drawGlyph(x,y,glyph,...rest)
      drawImageVisualWithShadow=(x,y,visual,...rest)=>USE_TILE_IMAGES && visual?.image===image && visual.scale===0.72
        ? modes.push('tiles='+ctx.globalAlpha) : drawImage(x,y,visual,...rest)
      try {
        for(const tiles of [false,true]) {
          USE_TILE_IMAGES=tiles
          ctx.globalAlpha=0.4
          renderScene(400+ENEMY_MELEE_ANIM_MS/2,null,null,false)
        }
        return modes.join(',')
      } finally {
        drawCreature=drawGlyph;drawImageVisualWithShadow=drawImage;renderMinimap=drawMap;USE_TILE_IMAGES=tileMode
        ctx.globalAlpha=previousAlpha
        if(previousImage) preloadedImages.set(image,previousImage)
        else preloadedImages.delete(image)
      }
    })()`),'ascii=1,tiles=1')
    assert.equal(run('flyingWeaponFrames(400+ENEMY_MELEE_ANIM_MS).length'),0)
  } finally {context.performance.now=originalNow}
})

test('Call to Arms awards XP and ground loot without applying player kill powers', async () => {
  await ready()
  run(`for(let x=51;x<=53;x++) map[50][x]='grass'
    globalThis.armsPrey=armedFoe('prey',53,50,{hp:1,humanoid:true,equipment:armsGear()})
    enemies=[armsPrey]
    player.animatedWeapons=[fly(armsGear(),52,50)]
    rebuildActiveLevelOccupancy()
    globalThis.originalArmsKill=artifactOnEnemyDeath;globalThis.armsKillPowers=0
    globalThis.originalArmsRoll=chance
    globalThis.armsXpBefore=player.totalXpEarned
    globalThis.armsXpExpected=Math.round(xpForEnemy(armsPrey)*xpMultiplier())
    artifactOnEnemyDeath=()=>{armsKillPowers++};chance=p=>p===0.6
  `)
  try {
    run('ArtifactCraftwork.tickWeapons()')
    assert.equal(run('armsPrey.alive'),false)
    assert.equal(run('player.totalXpEarned-armsXpBefore'),run('armsXpExpected'))
    assert.equal(run('armsKillPowers'),0)
    assert.equal(run('!!player.animatedWeapons'),false)
    assert.equal(run('groundItems.some(g=>g.x===53&&g.y===50&&g.item===armsPrey.equipment)'),true)
  } finally {run('artifactOnEnemyDeath=originalArmsKill;chance=originalArmsRoll')}
})

test('Call to Arms leaves dry weapons behind and loses submerged weapons when entering the Fort', async () => {
  await ready()
  run(`globalThis.armsGateY=map.findIndex(row=>row.includes('dwarvengate'))
    player.x=map[armsGateY].indexOf('dwarvengate');player.y=armsGateY
    map[player.y][player.x+1]='grass'
    map[player.y][player.x-1]='water'
    player.animatedWeapons=[
      fly(armsGear('Dagger',{replayId:'dry'}),player.x+1,player.y),
      fly(armsGear('Dagger',{replayId:'wet'}),player.x-1,player.y)
    ]
    rebuildActiveLevelOccupancy();enterCave()`)
  assert.equal(run('currentZ'),-3)
  assert.equal(run('player.y'),run('armsGateY'))
  assert.equal(run('!!player.animatedWeapons'),false)
  assert.equal(run('groundItems.some(g=>g.item?.replayId==="dry"&&g.x===player.x+1&&g.y===player.y&&g.level===0)'),true)
  assert.equal(run('groundItems.some(g=>g.item?.replayId==="wet")'),false)
})

test('Call to Arms can fly off the existing tower roof and falls to the surface on floor change', async () => {
  await ready()
  run(`currentZ=4;map=towerLevels[3].map;undergroundDiscovered=towerLevels[3].discovered
    // Find a real side opening at a roof corner with a clear column to the surface.
    globalThis.roofEdge=DIRS8.flatMap(([dx,dy])=>{
      if(dx&&dy)return []
      return [0,tower.size-1].flatMap(ox=>[0,tower.size-1].flatMap(oy=>{
        const x=tower.x+ox,y=tower.y+oy,airX=x+dx,airY=y+dy
        return TILE[map[y]?.[x]]?.walk&&towerLevels.every(level=>level.map[airY]?.[airX]==='towervoid')&&
          TILE[surfaceMap[airY]?.[airX]]?.walk&&surfaceMap[airY][airX]!=='water'?[{x,y,airX,airY}]:[]
      }))
    })[0]
    if(!roofEdge)throw Error('Expected an open roof corner in the fixture')
    player.x=roofEdge.x;player.y=roofEdge.y
    const originalPick=pick
    try {
      pick=choices=>choices.find(p=>p.x===roofEdge.airX&&p.y===roofEdge.airY) || choices[0]
      if(!ArtifactCraftwork.callToArms(armsSource))throw Error('Call to Arms failed at the roof edge')
    } finally {pick=originalPick}
    globalThis.roofWeaponId=ArtifactCraftwork.weaponAt(roofEdge.airX,roofEdge.airY)?.item.replayId
  `)
  assert.equal(run('!!roofWeaponId'),true)
  run(`Object.assign(player,towerStair(4,false));enterCave()`)
  assert.equal(run('currentZ'),3)
  assert.equal(run('groundItems.some(g=>g.item?.replayId===roofWeaponId&&g.level===0&&g.levelKind==="surface"&&g.x===roofEdge.airX&&g.y===roofEdge.airY)'),true)

  run(`currentZ=4;map=towerLevels[3].map
    towerLevels[2].map[roofEdge.airY][roofEdge.airX]='dwarvenwall'
    player.animatedWeapons=[fly(armsGear('Dagger',{replayId:'wall-case'}),roofEdge.airX,roofEdge.airY)]
    rebuildActiveLevelOccupancy();ArtifactCraftwork.releaseWeapons()
  `)
  assert.equal(run('groundItems.some(g=>g.item?.replayId==="wall-case")'),false,'solid masonry stops the drop before it reaches the surface')
})

test('Call to Arms impact, miss and evade cues follow the flying weapon', async () => {
  await ready()
  run(`for(let x=51;x<=53;x++) map[50][x]='grass'
    map[51][53]=map[51][52]='grass'
    globalThis.armsSounds=[];globalThis.armsPlay=LootAudio.play
    LootAudio.play=(cue,delay)=>armsSounds.push([cue,delay])
    replayAnimationsDisabled=false;replaySimulationMode=false;replayPlaying=false
    globalThis.armsSoundChance=chance
  `)
  try {
    for (const [base, cue] of [['Dagger','combatPierce'],['Short Sword','combatSlash'],['Club','combatBlunt']]) {
      run(`clearEnemyAnims();enemies=[armedFoe('sound-${base}',53,50)]
        player.animatedWeapons=[fly(armsGear(${JSON.stringify(base)}),52,50)]
        rebuildActiveLevelOccupancy();armsSounds.length=0;chance=p=>p===0.6
        ArtifactCraftwork.tickWeapons()`)
      assert.deepEqual(JSON.parse(run('JSON.stringify(armsSounds)')),[[cue,run('ENEMY_MELEE_ANIM_MS/2')]],
        base+' uses its weapon-type impact cue at the lunge impact')
    }
    run(`clearEnemyAnims();enemies=[armedFoe('sound-miss',53,50)]
      player.animatedWeapons=[fly(armsGear('Dagger'),52,50)]
      rebuildActiveLevelOccupancy();armsSounds.length=0;chance=()=>false
      ArtifactCraftwork.tickWeapons()`)
    assert.deepEqual(JSON.parse(run('JSON.stringify(armsSounds)')),
      [['combatMiss',run('ENEMY_MELEE_ANIM_MS/2')]],'a miss uses the ordinary miss cue')

    run(`clearEnemyAnims();enemies=[armedFoe('sound-evade',53,50,{abilities:['evades']})]
      player.animatedWeapons=[fly(armsGear('Dagger'),52,50)]
      rebuildActiveLevelOccupancy();armsSounds.length=0;chance=()=>true
      ArtifactCraftwork.tickWeapons()`)
    assert.equal(run('enemies[0].hp'),100)
    assert.deepEqual(JSON.parse(run('JSON.stringify(armsSounds)')),
      [['combatMiss',run('ENEMY_MELEE_ANIM_MS/2')]],'an evaded flying strike uses the miss cue')
  } finally {
    run('LootAudio.play=armsPlay;chance=armsSoundChance;clearEnemyAnims()')
  }
})

test('animated weapon inspection shows its name without revealing an unidentified artifact', async () => {
  await ready()
  run(`discovered[50][51]=true;invalidateUndergroundFov()
    player.animatedWeapons=[fly(armsGear('Dagger',{name:'Sharpened Dagger'}),51,50)]`)
  assert.match(run('tileInspectInfo(51,50).html'), /Sharpened Dagger/,
    'ordinary animated weapons use their actual item name')
  run(`player.animatedWeapons=[fly({kind:'artifact',artifactSlot:'weapon',noun:'Blade',
    name:'Secret Ascendant Name',identified:false,tier:3},51,50)]`)
  const hidden = run('tileInspectInfo(51,50).html')
  assert.match(hidden, /Unidentified Blade/, 'unidentified artifacts show their public noun')
  assert.doesNotMatch(hidden, /Secret Ascendant Name/, 'the hidden artifact name is not revealed')
  assert.doesNotMatch(hidden, /Animated Weapon/, 'the generic placeholder is gone')
})
