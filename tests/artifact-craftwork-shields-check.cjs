const {test} = require('node:test')
const assert = require('node:assert/strict')
const {run,context} = require('./helpers/node-game-runtime.cjs')

async function ready() {
  await run('loadContent()')
  context.shieldsSave = require('./saves/Tester_start.json')
  run(`loadGameFromObject(structuredClone(shieldsSave),{isReplayInit:true})
    log=()=>{};replayRecording=false;replayAnimationsDisabled=true
    enemies=[];npcs=[];groundItems=[];occupied=new Set()
    player.race='human';player.hp=player.maxHp=1000;player.permadeath=false;player.godMode=false
    player.wayfaring=ArtifactWayfaring.freshState()
    globalThis.shieldGear=(name,overrides)=> {
      const {base}=artifactGearBase(name)
      return {...base,kind:'shield',base:name,...overrides}
    }
    globalThis.shieldSource=()=>makeArtifactTrinket('Mallet',ARTIFACT_EFFECTS[0],0,'shields_up')
  `)
}

test('Shields Up raises and recalls actual items, including after a save or loss of the trinket', async () => {
  await ready()
  run(`
    globalThis.shieldA=shieldGear('Tower Shield',{inlaidCrystal:'aquamarine'})
    globalThis.shieldB=shieldGear('Buckler')
    globalThis.source=shieldSource()
    player.inventory=[source,shieldA]
    player.equip={weapon:null,armor:null,shield:shieldGear('Tower Shield')}
    globalThis.beforeShields=turnCount
  `)
  assert.equal(run('ArtifactCraftwork.raiseShields(source)'),false)
  assert.equal(run('turnCount'),run('beforeShields'))
  run('player.inventory.push(shieldB);source.identified=false')
  assert.equal(run('ArtifactCraftwork.raiseShields(source)'),false)
  run('source.identified=true;startReplayRecording()')
  assert.equal(run('ArtifactCraftwork.raiseShields(source)'),true)
  assert.equal(run('turnCount-beforeShields'),1)
  assert.equal(run("ArtifactWayfaring.cooldownRemaining('shields_up')"),399)
  assert.equal(run('player.inventory.length===1&&player.equip.shield!==shieldA'),true)
  assert.equal(run('ArtifactCraftwork.orbitingShields().includes(shieldA)'),true)
  assert.equal(run('ArtifactCraftwork.recallShield(shieldB)'),true)
  assert.equal(run('player.inventory.includes(shieldB)'),true)
  run(`globalThis.shieldsRecord=structuredClone(replayData)
    globalThis.shieldState=()=>JSON.stringify([turnCount,player.inventory,player.orbitingShields])
    globalThis.expectedShields=shieldState()
    replayRecording=false
    loadGameFromObject(shieldsRecord.initialState,{isReplayInit:true})
    activeReplay=shieldsRecord;replayPlaying=true;replaySimulationMode=true;replayRngIndex=0
  `)
  for (const action of context.shieldsRecord.actions) {
    context.shieldAction = action
    await run('runReplayAction(shieldAction)')
  }
  assert.equal(run('shieldState()'),run('expectedShields'))
  assert.equal(run('replayRngIndex'),context.shieldsRecord.rng.length)
  run(`replayPlaying=false;replaySimulationMode=false;activeReplay=null
    globalThis.orbitSave=JSON.parse(JSON.stringify(buildSaveObject()))
    orbitSave.player.inventory=orbitSave.player.inventory.filter(item=>item.abilityId!=='shields_up')
    loadGameFromObject(orbitSave,{isReplayInit:true})
    globalThis.restoredShield=ArtifactCraftwork.orbitingShields()[0]
  `)
  assert.equal(run("restoredShield.inlaidCrystal==='aquamarine'"),true)
  assert.throws(()=>run(`ArtifactCraftwork.validateShields({player:{...orbitSave.player,
    orbitingShields:[restoredShield,restoredShield]}})`),/Invalid saved Shields Up/)
  assert.equal(run('ArtifactCraftwork.recallShield(restoredShield)'),true)
  assert.equal(run('player.inventory.includes(restoredShield)&&!player.orbitingShields'),true)

  run(`player.inventory=[shieldSource(),shieldSource(),...Array.from({length:6},()=>shieldGear('Buckler'))]
    delete player.wayfaring.cooldowns.shields_up
  `)
  assert.equal(run('ArtifactCraftwork.raiseShields(player.inventory[0])'),true)
  assert.equal(run('player.orbitingShields.length'),4)
  assert.equal(run('ArtifactCraftwork.raiseShields(player.inventory[1])'),false)
  run('delete player.wayfaring.cooldowns.shields_up;ArtifactCraftwork.recallShield(player.orbitingShields[0])')
  assert.equal(run('ArtifactCraftwork.raiseShields(player.inventory[1])'),false)
  run('ArtifactCraftwork.recallShield(player.orbitingShields[0])')
  assert.equal(run('ArtifactCraftwork.raiseShields(player.inventory[1])'),true)
  assert.equal(run('player.orbitingShields.length'),4)
  run(`currentZ=0;currentCave=-1;map=surfaceMap
    player.y=map.findIndex(row=>row.includes('dwarvengate'));player.x=map[player.y].indexOf('dwarvengate')
    globalThis.beforeDescent=JSON.stringify([player.x,player.y,player.orbitingShields])
    enterCave()
  `)
  assert.equal(run('currentZ'),-3)
  assert.equal(run('JSON.stringify([player.x,player.y,player.orbitingShields])'),run('beforeDescent'))
  run(`
    globalThis.shieldDrop={x:player.x,y:player.y,level:currentZ,kind:currentLevelKind(),
      ids:player.orbitingShields.map(item=>item.replayId)}
    replayAnimationsDisabled=true;player.hp=0;die()
  `)
  assert.equal(run('currentZ'),0)
  assert.equal(run('!!player.orbitingShields'),false)
  assert.equal(run(`groundItems.filter(g=>shieldDrop.ids.includes(g.item?.replayId)&&g.x===shieldDrop.x&&
    g.y===shieldDrop.y&&g.level===shieldDrop.level&&g.levelKind===shieldDrop.kind).length`),4)
})

test('Shields Up intercepts physical blows before personal defenses and checks the selected shield crystal', async () => {
  await ready()
  run(`currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40;player.hp=1000
    for(let x=37;x<=41;x++){map[40][x]='grass';grasslandTrees.delete(keyXY(x,40))}
    spawnPoint={x:100,y:100};enemies=[];npcs=[];groundItems=[];occupied=new Set()
    player.inventory=[makeArtifactTrinket('Mallet',ARTIFACT_EFFECTS[0],0,'reforge')]
    player.wayfaring=ArtifactWayfaring.freshState();ArtifactWayfaring.startCooldown('shields_up')
    player.equip={weapon:null,armor:null,shield:shieldGear('Tower Shield',{def:100})}
    globalThis.attackWithShields=(name,x,overrides={})=> {
      const base=ENEMY_TEMPLATE_BY_NAME[name]
      const e={...base,baseName:name,x,y:40,level:0,hp:100,maxHp:100,alive:true,aware:true,
        shooterMode:'ranged',shotsRemaining:10,groundingLostAbilities:[],...overrides}
      enemies.push(e)
      return e
    }
    globalThis.biter=attackWithShields('Giant Rat',39,{abilities:['poison']})
    globalThis.shooter=attackWithShields('Skeleton',37,{shooterAbility:'shooterArrows'})
    globalThis.originalDamageRoll=damageRoll;globalThis.originalShieldChance=chance
    globalThis.attackDefense=undefined;globalThis.orbitOnHit=0
    damageRoll=(_atk,def)=>{attackDefense=def;return 9}
    chance=p=>p===0.1
    player.orbitingShields=[shieldGear('Tower Shield',{def:9,inlaidCrystal:'amethyst'})]
    enemyAttackPlayer(biter,true,1,null,{onHit:()=>{orbitOnHit++}})
  `)
  try {
    assert.equal(run('attackDefense'),0)
    assert.equal(run('player.hp'),1000)
    assert.equal(run('orbitOnHit'),0)
    assert.equal(run('!!player.poisonTurns'),false)
    assert.equal(run("ArtifactWayfaring.cooldownRemaining('shields_up')"),400)
    assert.equal(run('!!player.orbitingShields'),false,'equal damage shatters the shield')
    assert.equal(run('biter.artifactConfusedUntilTurn-turnCount'),4,'selected shield still reacts when it breaks')
    run(`enemies=[shooter];chance=()=>false
      player.orbitingShields=[shieldGear('Tower Shield',{def:7,mod:'def',modAmt:1,inlaidCrystal:'aquamarine'})]
      globalThis.aquamarineShield=player.orbitingShields[0]
      map[40][39]='cavewall';enemyRangedAttackPlayer(shooter)
    `)
    assert.equal(run('shooter.shotsRemaining'),10,'an obstructed shot cannot hit the shield')
    run("map[40][39]='grass';enemyRangedAttackPlayer(shooter)")
    assert.equal(run('shooter.shotsRemaining'),9)
    assert.equal(run('player.orbitingShields[0]===aquamarineShield'),true,'9 × 0.85 < 8 DEF')
    assert.equal(run('player.hp'),1000)
    run('enemyRangedAttackPlayer(shooter,null,DEATH_BOLT_CONFIG)')
    assert.equal(run('shooter.shotsRemaining'),9)
    assert.equal(run('player.orbitingShields[0]===aquamarineShield'),true)
    assert.equal(run('player.hp'),991,'magical attacks bypass Shields Up')
  } finally {run('damageRoll=originalDamageRoll;chance=originalShieldChance')}
})

test('Shields Up paints only its own layer at rest and stops scheduling frames when hidden or empty', async () => {
  await ready()
  const samples = JSON.parse(run(`(() => {
    currentZ=0;map=surfaceMap;player.x=40;player.y=40;player.invisibleTurns=10
    clearEnemyAnims();damageAnims=[];fxAnims=[];projectileAnims=[];moveAnim=null
    cameraAnimating=false;attackAnim=null;deathTransition=null
    player.orbitingShields=[shieldGear('Buckler')]
    const icon=specificItemIconPath(player.orbitingShields[0])
    const previousIcon=preloadedImages.get(icon)
    const image={}, sprite={width:20,height:20}
    preloadedImages.set(icon,image)
    const original={render,renderMinimap,visibleAnimatedTerrainPresent,
      outlinedVisualCanvas,requestAnimationFrame,cancelAnimationFrame,
      fillText:shieldOrbitCtx.fillText,drawImage:shieldOrbitCtx.drawImage,
      clearRect:shieldOrbitCtx.clearRect,alpha:shieldOrbitCtx.globalAlpha,tileMode:USE_TILE_IMAGES,hidden:document.hidden}
    let worldPaints=0, nextFrame=0
    const pending=new Map(), paints=[], clears=[]
    const advanceOrbit=now=>{
      if(pending.size!==1) throw Error('expected exactly one pending orbit frame')
      const [id,frame]=pending.entries().next().value
      pending.delete(id)
      frame(now)
    }
    try {
      visibleAnimatedTerrainPresent=()=>false
      renderMinimap=()=>{}
      render=()=>{worldPaints++}
      requestAnimationFrame=callback=>{pending.set(++nextFrame,callback);return nextFrame}
      cancelAnimationFrame=id=>pending.delete(id)
      outlinedVisualCanvas=(source,scale)=>source===image ? sprite : original.outlinedVisualCanvas(source,scale)
      shieldOrbitCtx.drawImage=(source,x,y,...rest)=>{
        if(source===sprite) paints.push(['tiles',shieldOrbitCtx.globalAlpha,x,y])
        else original.drawImage(source,x,y,...rest)
      }
      shieldOrbitCtx.fillText=(text,x,y)=>{
        if(text==='⬟') paints.push(['ascii',shieldOrbitCtx.globalAlpha,x,y])
        else original.fillText(text,x,y)
      }
      shieldOrbitCtx.clearRect=(x,y,width,height)=>{
        if(width===shieldOrbitCanvas.width && height===shieldOrbitCanvas.height) clears.push([x,y,width,height])
      }
      shieldOrbitView.hidden=true
      USE_TILE_IMAGES=false
      renderScene(100,null,null,false)
      const anchoredOnHero=shieldOrbitAnchor.x===Math.round((player.x-camX)*TILE_PX)+TILE_PX/2 &&
        shieldOrbitAnchor.y===Math.round((player.y-camY)*TILE_PX)+TILE_PX/2
      advanceOrbit(116)
      renderAmbientTerrain(120)
      advanceOrbit(132)
      USE_TILE_IMAGES=true
      currentZ=chainZForDepth(4);map=deepLevels[2].map;undergroundDiscovered=deepLevels[2].discovered
      invalidateUndergroundFov()
      renderScene(140,null,null,false)
      renderAmbientTerrain(142)
      advanceOrbit(148)
      document.hidden=true
      advanceOrbit(164)
      const stoppedWhileHidden=shieldOrbitView.hidden&&pending.size===0
      document.hidden=false
      renderScene(180,null,null,false)
      ArtifactCraftwork.clearOrbitingShields()
      advanceOrbit(196)
      const stoppedWhenEmpty=shieldOrbitView.hidden&&pending.size===0
      return JSON.stringify({worldPaints,paints,clears,anchoredOnHero,stoppedWhileHidden,stoppedWhenEmpty,
        expectedSize:TILE_PX*2+4})
    } finally {
      stopShieldOrbit()
      render=original.render;renderMinimap=original.renderMinimap
      visibleAnimatedTerrainPresent=original.visibleAnimatedTerrainPresent
      outlinedVisualCanvas=original.outlinedVisualCanvas
      requestAnimationFrame=original.requestAnimationFrame;cancelAnimationFrame=original.cancelAnimationFrame
      shieldOrbitCtx.fillText=original.fillText;shieldOrbitCtx.drawImage=original.drawImage
      shieldOrbitCtx.clearRect=original.clearRect;shieldOrbitCtx.globalAlpha=original.alpha
      USE_TILE_IMAGES=original.tileMode;document.hidden=original.hidden
      if(previousIcon) preloadedImages.set(icon,previousIcon)
      else preloadedImages.delete(icon)
    }
  })()`))
  assert.equal(samples.worldPaints,0,'the orbit does not repaint the terrain on either floor')
  assert.equal(samples.anchoredOnHero,true)
  assert.equal(samples.stoppedWhileHidden,true)
  assert.equal(samples.stoppedWhenEmpty,true)
  assert.deepEqual(samples.paints.map(sample=>sample.slice(0,2)),
    [['ascii',1],['ascii',1],['ascii',1],['tiles',1],['tiles',1]])
  assert.notDeepEqual(samples.paints[0].slice(2),samples.paints[1].slice(2))
  assert.deepEqual(samples.clears,Array.from({length:5},()=>[0,0,samples.expectedSize,samples.expectedSize]))
})
