const {test} = require('node:test')
const assert = require('node:assert/strict')
const {run} = require('./helpers/node-game-runtime.cjs')
const fixture = require('./saves/Tester_start.json')

async function ready() {
  await run('loadContent()')
  run(`loadGameFromObject(${JSON.stringify(fixture)},{isReplayInit:true});
    currentZ=0;map=surfaceMap;player.x=40;player.y=40;map[40][40]='grass';
    player.equip={weapon:null,shield:null,armor:null};player.inventory=[];
    player.witchMet=false;player.witchUnlocked=false;player.witchFreeService=false;
    player.witchWardTurns=0;player.poisonTurns=0;player.curseDebuffs=[];
    player.hp=player.maxHp=100;enemies=[];occupied=new Set();
    npcs=[{name:'Witch',x:41,y:40,homeX:41,homeY:40,free:false}];
    replayRecording=false;replayPlaying=false;log=()=>{};
    window.baseWitchGear=(base,kind)=>({...artifactGearBase(base).base,kind,base});`)
}

test('ale opens Witch services once, consuming the skin and granting a free working', async () => {
  await ready()
  assert.equal(run("npcMenuOptions(npcs[0]).some(option=>option.id==='witchAle')"),false)
  run("player.inventory=[createItem('waterskin',{liquid:'water',portions:2})]")
  assert.equal(run("npcMenuOptions(npcs[0]).some(option=>option.id==='witchAle')"),false)
  run(`player.inventory=[createItem('waterskin',{liquid:'ale',portions:2})];
    window.firstWitchLine=witchGreeting();window.secondWitchLine=witchGreeting();
    window.canOffer=npcMenuOptions(npcs[0]).some(option=>option.id==='witchAle');
    witchOfferAle();`)
  assert.equal(run('canOffer'),true)
  assert.ok(run('WITCH_LINES.first.includes(firstWitchLine)'))
  assert.ok(run('WITCH_LINES.repeat.includes(secondWitchLine)'))
  assert.equal(run('player.witchUnlocked&&player.witchFreeService&&player.witchMet'), true)
  assert.equal(run('player.inventory.length'),0)
  assert.equal(run('player.drunkTurns'), 0)
  run(`window.cursedWitchGear={...baseWitchGear('Dagger','weapon'),kind:'artifact',
    artifactSlot:'weapon',curse:{everyTurns:10,types:['def_debuff']},curseSourceId:1};
    player.omens.curseSourceSerial=1;player.equip.weapon=cursedWitchGear;
    player.curseDebuffs=[{stat:'def',amt:-2,turnsLeft:4,curseSourceId:1}];
    ensureReplayItemIds();window.beforeWitchTurn=turnCount;
    unequipItem('weapon');`)
  assert.equal(run('player.equip.weapon===cursedWitchGear&&turnCount===beforeWitchTurn'), true)
  assert.equal(run("playerDisarmSlots().includes('weapon')"), false)
  assert.equal(run("witchService('witchCleanse','weapon',cursedWitchGear.replayId)"), true)
  assert.equal(run('!cursedWitchGear.curse&&player.curseDebuffs.length===0&&!player.witchFreeService'), true)
  assert.equal(run('player.inventory.length'), 0)
  const saved = run('JSON.stringify(buildSaveObject())')
  run(`loadGameFromObject(${saved},{isReplayInit:true})`)
  assert.equal(run('player.witchUnlocked&&!player.witchFreeService&&npcs.some(n=>n.name==="Witch")'), true)
})

test('Witch lifts a carried trinket curse without binding the trinket or changing its power', async () => {
  await ready()
  run(`player.witchMet=true;player.witchUnlocked=true;player.witchFreeService=false;
    window.doomedTooth={kind:'artifact',artifactSlot:'trinket',noun:'Tooth',
      name:'The Doomed Tooth',identified:true,abilityId:'wheel_of_fortune',
      curse:{everyTurns:7,types:['gold','gold']},curseTimer:3};
    player.inventory=[doomedTooth,createItem('blightedRoot'),createItem('seashell')];
    ensureReplayItemIds();`)
  assert.equal(run('witchCleanseTarget(doomedTooth)&&canDropInventoryItem(doomedTooth)'), true)
  assert.equal(run("witchService('witchCleanse','inventory',doomedTooth.replayId)"), true)
  assert.equal(run(`player.inventory.length===1 && player.inventory[0]===doomedTooth &&
    doomedTooth.curse===null && doomedTooth.curseTimer===0 &&
    doomedTooth.abilityId==='wheel_of_fortune' && !player.witchFreeService`), true)
  const saved = run('JSON.stringify(buildSaveObject())')
  run(`loadGameFromObject(${saved},{isReplayInit:true})`)
  assert.equal(run("player.inventory[0].name==='The Doomed Tooth' && player.inventory[0].curse===null"), true)
})

test('enchantments use the existing artifact powers across domains without random curses', async () => {
  await ready()
  run(`player.witchMet=true;player.witchUnlocked=true;player.witchFreeService=true;
    window.freeWitchGear=baseWitchGear('Dagger','weapon');
    player.inventory=[freeWitchGear];ensureReplayItemIds();
    window.freeId=freeWitchGear.replayId;window.startMaxHp=player.maxHp;
    window.startRng=rngState;`)
  assert.equal(run("witchService('witchEnchant','inventory',freeId)"), true)
  assert.equal(run(`freeWitchGear.kind==='artifact'&&freeWitchGear.identified&&freeWitchGear.curse===null&&
    ARTIFACT_ABILITIES.domains[freeWitchGear.witchDomain].includes(freeWitchGear.abilityId)&&
    ARTIFACT_ABILITIES.abilities[freeWitchGear.abilityId].passive===true&&player.maxHp===startMaxHp&&
    freeWitchGear.description===freeWitchGear.noun+' enchanted by the witch bears '+
      ARTIFACT_ABILITIES.abilities[freeWitchGear.abilityId].name+'.'&&
    artifactInspectionText(freeWitchGear).split(ARTIFACT_ABILITIES.abilities[freeWitchGear.abilityId].description).length===2`), true)
  assert.equal(run('player.witchFreeService'), false)

  run(`window.paidWitchGear=baseWitchGear('Buckler','shield');
    window.scroll=createItem('scrollOfFireball');
    player.inventory.push(paidWitchGear,createItem('chitin'),createItem('spiderSilk'),scroll);
    ensureReplayItemIds();window.paidId=paidWitchGear.replayId;
    window.scrollId=scroll.replayId;`)
  assert.equal(run("witchService('witchEnchant','inventory',paidId,scrollId)"), true)
  assert.equal(run(`paidWitchGear.kind==='artifact'&&paidWitchGear.identified&&paidWitchGear.curse===null&&
    ARTIFACT_ABILITIES.domains[paidWitchGear.witchDomain].includes(paidWitchGear.abilityId)&&
    player.maxHp===95&&!player.inventory.includes(scroll)&&
    !player.inventory.some(i=>i.kind==='chitin'||i.kind==='spiderSilk')`), true)
  const saved = run('JSON.stringify(buildSaveObject())')
  run(`loadGameFromObject(${saved},{isReplayInit:true})`)
  assert.equal(run('player.inventory.some(i=>i.witchDomain&&artifactAbilityDomain(i)===i.witchDomain)'), true)
})

test('a free first enchantment lets the player pick a scroll to choose its domain', async () => {
  await ready()
  run(`player.witchMet=true;player.witchUnlocked=true;player.witchFreeService=true;
    window.freeScrollGear=baseWitchGear('Dagger','weapon');
    window.freeScroll=createItem('scrollOfSleep');
    player.inventory=[freeScrollGear,freeScroll];ensureReplayItemIds();
    window.freeScrollGearId=freeScrollGear.replayId;window.freeScrollId=freeScroll.replayId;
    window.freeScrollDomain=Object.keys(ARTIFACT_ABILITIES.domains).find(domain=>
      ARTIFACT_ABILITIES.domains[domain].includes(SpellScrolls.power(freeScroll)));
    window.freeScrollStartHp=player.maxHp;`)
  assert.equal(run("witchService('witchEnchant','inventory',freeScrollGearId,freeScrollId)"), true)
  assert.equal(run(`freeScrollGear.kind==='artifact'&&freeScrollGear.identified&&
    freeScrollGear.witchDomain===freeScrollDomain&&
    ARTIFACT_ABILITIES.domains[freeScrollDomain].includes(freeScrollGear.abilityId)&&
    player.maxHp===freeScrollStartHp&&!player.witchFreeService&&
    player.inventory.includes(freeScroll)&&player.inventory.includes(freeScrollGear)`), true)
})

test('strong venom preserves its budget against weaker refreshes; ward protects but does not cure', async () => {
  await ready()
  run(`player.witchMet=true;player.witchUnlocked=true;player.witchFreeService=false;
    player.inventory=[createItem('venomGland'),createItem('waterskin',{liquid:'ale',portions:2}),
      createItem('shedSkin')];`)
  assert.equal(run("witchService('witchPoison')"), true)
  assert.equal(run(`player.inventory.some(i=>i.kind==='witchVenom')&&
    player.inventory.some(i=>i.kind==='waterskin'&&i.portions===1)`), true)
  run(`window.victim=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,id:'witch-victim',
    x:45,y:40,hp:200,maxHp:200,level:0,alive:true,equipment:null});
    applyPlayerVenomToEnemy(victim,'witch');window.poisonBefore=victim.poisonDamageRemaining;`)
  assert.equal(run("victim.poisonDamageRemaining===60&&victim.poisonStrength==='witch'"), true)
  run('applyPlayerVenomToEnemy(victim)')
  assert.equal(run("victim.poisonDamageRemaining===poisonBefore&&victim.poisonStrength==='witch'"), true)
  run('turnCount=victim.poisonAppliedTurn+2;tickEnemyPoison()')
  assert.ok(run('victim.poisonDamageRemaining<=57&&victim.poisonDamageRemaining>=54'))
  const poisonSave = run('JSON.stringify(buildSaveObject())')
  run(`loadGameFromObject(${poisonSave},{isReplayInit:true})`)
  assert.equal(run("enemies.find(e=>e.id==='witch-victim').poisonStrength"), 'witch')
  const baseDef = run('playerDef()'), before = run('turnCount')
  assert.equal(run("witchService('witchWard')"), true)
  assert.equal(run('player.witchWardTurns'), 0)
  assert.equal(run('playerDef()'), baseDef)
  assert.equal(run('turnCount'),before)
  assert.equal(run("player.inventory.some(i=>i.kind==='venomWardPotion'&&i.count===1)"),true)
  assert.equal(run("player.inventory.some(i=>i.kind==='shedSkin')"),false)
  const vialSave = run('JSON.stringify(buildSaveObject())')
  run(`loadGameFromObject(${vialSave},{isReplayInit:true});
    enemies=[];player.inventory.push(createItem('venomWardPotion'));
    consolidateConsumableStacks();`)
  assert.equal(run("player.inventory.find(i=>i.kind==='venomWardPotion').count"),2)
  await run("ITEM_ACTION_HANDLERS.venomWardPotion(player.inventory.findIndex(i=>i.kind==='venomWardPotion'))")
  assert.equal(run('player.witchWardTurns'), 99)
  assert.equal(run('playerDef()'), baseDef - 2)
  assert.equal(run('turnCount'),before+1)
  assert.equal(run("player.inventory.find(i=>i.kind==='venomWardPotion').count"),1)
  await run("ITEM_ACTION_HANDLERS.venomWardPotion(player.inventory.findIndex(i=>i.kind==='venomWardPotion'))")
  assert.equal(run('player.witchWardTurns'),99,'another dose refreshes instead of stacking')
  assert.equal(run("player.inventory.some(i=>i.kind==='venomWardPotion')"),false)
  run(`player.witchWardTurns=100;player.poisonTurns=3;
    window.oldChance=chance;chance=()=>true;
    try {applyEnemyPoison({name:'Scorpion',abilities:['poison']})}
    finally {chance=oldChance};`)
  assert.equal(run('player.poisonTurns'), 3)
  run('tickPlayerPoison()')
  assert.equal(run('player.poisonTurns'), 2)
})

test('bound shields cannot be displaced, and Witch vials coat existing weapons', async () => {
  await ready()
  run(`window.boundShield={...baseWitchGear('Buckler','shield'),kind:'artifact',
    artifactSlot:'shield',curse:{everyTurns:10,types:['def_debuff']}};
    player.equip.shield=boundShield;
    player.inventory=[{kind:'weapon',name:'Greatsword',base:'Greatsword',twoHanded:true}];
    window.beforeBlockedTurn=turnCount;
    equipItem(0);unequipItem('shield')`)
  assert.equal(run('player.equip.shield===boundShield&&turnCount===beforeBlockedTurn'),true)
  run(`player.equip.shield=null;player.equip.weapon=baseWitchGear('Dagger','weapon');
    player.inventory=[createItem('witchVenom')];useVenomGland(0,'witch')`)
  assert.equal(run("player.equip.weapon.venomCoated===true&&player.equip.weapon.venomStrength==='witch'&&player.inventory.length===0"),true)
  const saved = run('JSON.stringify(buildSaveObject())')
  run(`loadGameFromObject(${saved},{isReplayInit:true})`)
  assert.equal(run("player.equip.weapon.venomStrength"),'witch')
})

test('swamp decoration is seeded, dense and uses grassland dead trees even on pools', async () => {
  await ready()
  const result = JSON.parse(JSON.stringify(run(`(() => {
    const before=rngState, trees={swamp:0,swamppool:0}, submerged={swamp:0,swamppool:0},
      previous={swamp:0,swamppool:0},art=[]
    let fungi=0,previousFungi=0
    for(let y=50;y<80;y++)for(let x=50;x<80;x++){
      const tile=(x+y)%2?'swamp':'swamppool'
      surfaceMap[y][x]=tile
      const roll=worldDecorationRoll(x,y,701)
      const treeChance=(tile==='swamp' ? 0.52 : 0.38)*0.7
      if(roll<(tile==='swamp' ? 0.52 : 0.38))previous[tile]++
      if(roll>=treeChance+0.18 && roll<treeChance+0.32)previousFungi++
      const scenery=swampSceneryAt(x,y,surfaceMap)
      if(scenery?.tree){trees[tile]++;art.push(scenery.visual.image);
        if(scenery.submerged)submerged[tile]++}
      if(scenery?.visual.image===RENDER_STYLE.specialTiles.swampFungi.image)fungi++
      if(JSON.stringify(scenery)!==JSON.stringify(swampSceneryAt(x,y,surfaceMap)))
        throw Error('Decoration rerolled on redraw')
    }
    surfaceMap[60][60]='witchhut'
    return {trees,submerged,previous,fungi,previousFungi,art,clear:[[59,60],[61,60],[60,59],[60,61]]
      .every(([x,y])=>swampSceneryAt(x,y,surfaceMap)===null),
      unchanged:rngState===before}
  })()`)))
  assert(result.trees.swamp>100 && result.trees.swamppool>80,'both terrains have dead trees')
  assert(result.submerged.swamp===0 && result.submerged.swamppool===result.trees.swamppool,
    'every dead tree on a shallow pool is marked as submerged')
  for (const tile of ['swamp','swamppool'])
    assert(result.trees[tile]/result.previous[tile]>0.65 &&
      result.trees[tile]/result.previous[tile]<0.75,'dead-tree density falls by about 30%')
  assert(result.fungi/result.previousFungi>0.7 &&
    result.fungi/result.previousFungi<0.8,'swamp fungi density falls by about 25%')
  assert(result.art.every(image=>/grassland-tree-dead-[123]\.png$/.test(image)))
  assert.equal(result.clear,true,'house approaches have no tree overlay')
  assert.equal(result.unchanged,true,'decoration cannot consume gameplay RNG')
})

test('swamp pool dead trees clip only their submerged bottom fifth', async () => {
  await ready()
  const result = JSON.parse(JSON.stringify(run(`(() => {
    const oldSwim=drawSwimmingCreature,oldDraw=drawImageVisual
    const calls=[]
    try {
      for(let y=50;y<80;y++)for(let x=50;x<80;x++)surfaceMap[y][x]=(x+y)%2?'swamp':'swamppool'
      let pool=null,dry=null
      for(let y=50;y<80&&(!pool||!dry);y++)for(let x=50;x<80;x++){
        const scenery=swampSceneryAt(x,y,surfaceMap)
        if(!scenery?.tree)continue
        if(scenery.submerged&&!pool)pool={x,y,scenery}
        else if(!scenery.submerged&&surfaceMap[y][x]==='swamp'&&!dry)dry={x,y,scenery}
        if(pool&&dry)break
      }
      if(!pool||!dry)throw Error('swamp sample needs a pool dead tree and a dry-swamp dead tree')
      let drawCalls=0
      drawImageVisual=()=>{drawCalls++;return true}
      drawSwimmingCreature=(px,py,draw,fraction,fullHeight,terrain)=>{
        calls.push({fraction,fullHeight,pool:terrain[Math.floor(py/TILE_PX)][Math.floor(px/TILE_PX)]})
        return draw()
      }
      const poolDrew=drawSwampPoolTree(pool.x*TILE_PX,pool.y*TILE_PX,pool.scenery.visual,surfaceMap,1)
      return {poolSubmerged:pool.scenery.submerged===true,drySubmerged:dry.scenery.submerged===true,
        calls,drawCalls,poolDrew}
    } finally {drawSwimmingCreature=oldSwim;drawImageVisual=oldDraw}
  })()`)))
  assert.equal(result.poolSubmerged,true)
  assert.equal(result.drySubmerged,false)
  assert.equal(result.calls.length,1)
  assert.deepEqual(result.calls[0],{fraction:0.8,fullHeight:false,pool:'swamppool'})
  assert.equal(result.drawCalls,1)
  assert.equal(result.poolDrew,true)
})

test('swamp banks blend as swamp, and pools clip grounded sprites', async () => {
  await ready()
  const result = run(`(() => {
    const x=75,y=75,before=rngState,original=[]
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      original.push([x+dx,y+dy,surfaceMap[y+dy][x+dx]])
      surfaceMap[y+dy][x+dx]='grass'
    }
    const hillKey=keyXY(x+2,y),oldHillGround=tileUnderlays[hillKey]
    const oldRect=ctx.rect,oldCamX=camX,oldCamY=camY,oldTileMode=USE_TILE_IMAGES,rects=[]
    try {
      USE_TILE_IMAGES=true
      surfaceMap[y][x]='swamp'
      surfaceMap[y][x+1]='swamppool'
      surfaceMap[y+1][x]='water'
      surfaceMap[y-1][x]='sand'
      surfaceMap[y+1][x-1]='witchhut'
      surfaceMap[y+2][x]='swamp'
      surfaceMap[y][x+2]='hill'
      tileUnderlays[hillKey]='grass'
      const ground=terrainVisual('swamp',x,y,surfaceMap)
      const pool=terrainVisual('swamppool',x+1,y,surfaceMap)
      const water=terrainVisual('water',x,y+1,surfaceMap)
      const hillGround=overlayBaseTileKey('hill',x+2,y,surfaceMap)
      const hillBiome=visibleSurfaceTransitionBiomeAt(x+2,y,surfaceMap)
      tileUnderlays[hillKey]='snow'
      const snowHillGround=overlayBaseTileKey('hill',x+2,y,surfaceMap)
      tileUnderlays[hillKey]='grass'
      if(!pool.shoreBlend)throw Error('Pool lacks a blended bank')
      const bank=pool.shoreBlend
      const poolEdge=shorelineAlpha(bank,pool.shoreX,pool.shoreY,.02,.5,TILE_PX)
      const poolCenter=shorelineAlpha(bank,pool.shoreX,pool.shoreY,.5,.5,TILE_PX)
      ctx.rect=(...args)=>rects.push(args)
      camX=x+1;camY=y
      let drawn=0
      const clipAt=(tile,fullHeight=false)=>{
        surfaceMap[y][x+1]=tile
        const start=rects.length
        drawSwimmingCreature(0,0,()=>drawn++,1/2,fullHeight,surfaceMap)
        return rects.slice(start)
      }
      const clips={pool:clipAt('swamppool'),river:clipAt('river'),
        water:clipAt('water'),grass:clipAt('grass'),flying:clipAt('swamppool',true)}
      return {swamp:visibleSurfaceTransitionBiomeAt(x,y,surfaceMap),
        hut:visibleSurfaceTransitionBiomeAt(x-1,y+1,surfaceMap),
        opaque:overlayBaseTileKey('swamp',x,y,surfaceMap)===null &&
          overlayBaseTileKey('swamppool',x+1,y,surfaceMap)===null,
        groundBlend:ground.groundBlend,waterBank:water.shoreBlend,
        hillGround,hillBiome,snowHillGround,
        riverBase:diagonalRiverGround(x,y+1,surfaceMap),
        poolEdge,poolCenter,clips,drawn,unchanged:rngState===before,size:TILE_PX}
    } finally {
      for(const [tx,ty,tile] of original)surfaceMap[ty][tx]=tile
      if(oldHillGround===undefined)delete tileUnderlays[hillKey]
      else tileUnderlays[hillKey]=oldHillGround
      ctx.rect=oldRect;camX=oldCamX;camY=oldCamY;USE_TILE_IMAGES=oldTileMode
    }
  })()`)
  assert.equal(result.swamp,'swamp')
  assert.equal(result.hut,'swamp')
  assert.equal(result.opaque,true,'swamp textures have no grass underlay')
  assert(result.groundBlend.includes('swamp') &&
    result.groundBlend.includes('sand') && result.groundBlend.includes('grass'))
  assert(result.waterBank.includes('swamp'),'water meets swamp, not grass')
  assert.equal(result.riverBase,'swamp','diagonal river uses the swamp bank')
  assert.equal(result.hillGround,'swamp','transparent hill reveals swamp, not saved grass')
  assert.equal(result.hillBiome,'swamp','water sees a swamp bank beneath the hill')
  assert.equal(result.snowHillGround,'snow','snow underlays remain snow')
  assert(result.poolEdge > 0.9 && result.poolCenter < 0.1,
    'pool bank cuts an irregular opening into the swamp ground')
  for (const tile of ['pool','river','water'])
    assert.deepEqual(Array.from(result.clips[tile][0]),[0,0,result.size,result.size/2])
  assert.equal(result.clips.grass.length,0)
  assert.equal(result.clips.flying.length,0)
  assert.equal(result.drawn,5)
  assert.equal(result.unchanged,true,'terrain rendering cannot consume gameplay RNG')
})

test('swamp ground blend uses swamp pixels instead of grass underlay', async () => {
  await ready()
  const result = run(`(() => {
    const size=TILE_PX,oldResolve=resolveVisualImage,oldScale=scaledVisualCanvas,
      oldPixels=terrainPixels,oldCanvas=document.createElement,
      oldContext=optionalCanvasContext
    const colors={grass:[35,150,30],sand:[180,160,50],
      snow:[230,230,230],swamp:[12,42,38]}
    try {
      resolveVisualImage=visual=>visual.image
      scaledVisualCanvas=image=>image
      terrainPixels=image=>{
        const name=Object.keys(colors).find(key=>RENDER_STYLE.terrainTiles[key].image===image)
        if(!name)throw Error('Missing ground texture: '+image)
        const data=new Uint8ClampedArray(size*size*4)
        for(let i=0;i<data.length;i+=4)data.set([...colors[name],255],i)
        return data
      }
      document.createElement=()=> {
        const canvas={width:size,height:size,pixels:null}
        canvas.getContext=()=>({
          createImageData:()=>({data:new Uint8ClampedArray(size*size*4)}),
          putImageData:image=>{canvas.pixels=image.data}
        })
        return canvas
      }
      optionalCanvasContext=canvas=>canvas.getContext()
      const biomes=['swamp','swamp','grass','swamp','swamp','grass',
        'swamp','swamp','grass']
      const canvas=surfaceGroundBlendCanvas(biomes,0,0)
      const next=surfaceGroundBlendCanvas(['swamp','grass','grass',
        'swamp','grass','grass','swamp','grass','grass'],1,0)
      const plains=surfaceGroundBlendCanvas(['grass','grass','sand',
        'grass','grass','sand','grass','grass','sand'])
      const color=(source,x,y)=>Array.from(source.pixels.slice((y*size+x)*4,(y*size+x)*4+3))
      const mixed=surfaceGroundBlendCanvas(['sand','snow','grass',
        'grass','grass','grass','grass','grass','grass'])
      const edge=surfaceGroundBlendCanvas(Array(3).fill(['grass','sand','sand']).flat(),5,3)
      let crossings=0
      for(let y=0;y<size;y++) for(let x=1;x<size;x++)
        if(color(edge,x,y)[0]!==color(edge,x-1,y)[0]) crossings++
      const mid=Math.floor(size/2)
      return {crossings,size,first:color(canvas,0,mid), last:color(next,size-1,mid),
        left:color(canvas,size-1,mid), right:color(next,0,mid),
        plains:color(plains,0,mid), mixed:color(mixed,mid,mid)}
    } finally {
      clearSurfaceBlendCache(surfaceGroundBlendCache)
      resolveVisualImage=oldResolve;scaledVisualCanvas=oldScale
      terrainPixels=oldPixels;document.createElement=oldCanvas
      optionalCanvasContext=oldContext
    }
  })()`)
  assert(result.crossings>0 && result.crossings<2*result.size)
  assert(result.first[1]>42 && result.first[1]<96)
  assert(result.last[1]>96 && result.last[1]<150)
  assert.deepEqual(Array.from(result.left),[24,96,34])
  assert.deepEqual(Array.from(result.right),Array.from(result.left))
  assert.deepEqual(Array.from(result.plains),[35,150,30])
  assert.deepEqual(Array.from(result.mixed),[35,150,30])
})

test('isolated swamp pools have irregular banks and diagonal pools share a channel', async () => {
  await ready()
  const result = run(`(() => {
    const x=75,y=75,before=rngState,original=[]
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      original.push([x+dx,y+dy,surfaceMap[y+dy][x+dx]])
      surfaceMap[y+dy][x+dx]='swamp'
    }
    try {
      surfaceMap[y][x]='swamppool'
      const single=terrainVisual('swamppool',x,y,surfaceMap)
      const radii=[]
      for(let i=0;i<16;i++){
        const angle=i*Math.PI/8
        let edge=0
        for(let pixel=0;pixel<TILE_PX/2;pixel++){
          const r=pixel/TILE_PX
          if(shorelineAlpha(single.shoreBlend,single.shoreX,single.shoreY,
            .5+r*Math.cos(angle),.5+r*Math.sin(angle),TILE_PX,false,true,true)>=.5){
            edge=pixel
            break
          }
        }
        radii.push(edge)
      }
      surfaceMap[y+1][x+1]='swamppool'
      const diagonal=terrainVisual('swamppool',x,y,surfaceMap)
      const joining=diagonalWaterLandCorners(x+1,y,surfaceMap)
      const other=diagonalWaterLandCorners(x,y+1,surfaceMap)
      return {single:single.enclosedBank,range:Math.max(...radii)-Math.min(...radii),
        diagonal:diagonal.enclosedBank,arms:diagonal.diagonalRiverJoinArms,
        joining:joining.some(p=>p.visual===RENDER_STYLE.terrainTiles.swamppool),
        other:other.some(p=>p.visual===RENDER_STYLE.terrainTiles.swamppool),
        unchanged:rngState===before}
    } finally {
      for(const [tx,ty,tile] of original)surfaceMap[ty][tx]=tile
    }
  })()`)
  assert.equal(result.single,true)
  assert(result.range>=2,'the isolated pool bank is not a uniform circle')
  assert.equal(result.diagonal,false,'a diagonal neighbor prevents the round cap')
  assert(result.arms & 4,'the pool joins its southeastern neighbor')
  assert.equal(result.joining,true,'the upper land corner connects both pools')
  assert.equal(result.other,true,'the lower land corner connects both pools')
  assert.equal(result.unchanged,true,'pool artwork does not consume gameplay RNG')
})

test('rock-enclosed lakes require a walkable connection to the swamp', async () => {
  await ready()
  const result=run(`(() => {
    const x=75,y=75,old=[]
    const selected=new Set()
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      const tx=x+dx,ty=y+dy,key=keyXY(tx,ty)
      old.push([tx,ty,surfaceMap[ty][tx],tileUnderlays[key]])
      const outer=Math.max(Math.abs(dx),Math.abs(dy))===2
      surfaceMap[ty][tx]=outer?'swamp':'boulder'
      if(outer)selected.add(key)
      else tileUnderlays[key]='sand'
    }
    try {
      surfaceMap[y][x]='water'
      const sealed=enclosedSwampLakes([{x:x-1,y}],selected).length
      surfaceMap[y-1][x]='swamp'
      selected.add(keyXY(x,y-1))
      const opened=enclosedSwampLakes([{x,y:y-1}],selected).length
      return {sealed,opened}
    } finally {
      for(const [tx,ty,tile,underlay] of old){
        surfaceMap[ty][tx]=tile
        if(underlay===undefined)delete tileUnderlays[keyXY(tx,ty)]
        else tileUnderlays[keyXY(tx,ty)]=underlay
      }
    }
  })()`)
  assert.equal(result.sealed,0)
  assert.equal(result.opened,1)
})

test('mining a swamp-side boulder reveals swamp rather than forest or grass', async () => {
  await ready()
  const result=run(`(() => {
    const x=76,y=75,key=keyXY(x,y)
    surfaceMap[y][x-1]='swamp'
    surfaceMap[y][x]='boulder'
    tileUnderlays[key]='forest'
    grasslandTrees.add(key)
    player.x=x-1;player.y=y
    player.hp=player.maxHp=1000
    player.inventory=[createItem('pickaxe')]
    player.miningTutorialSeen=true
    const visible=surfaceSwampRockAt(x,y)
    for(let i=0;i<30 && surfaceMap[y][x]==='boulder';i++)Mining.strike(x,y)
    return {visible,tile:surfaceMap[y][x],underlay:tileUnderlays[key],
      tree:grasslandTrees.has(key)}
  })()`)
  assert.equal(result.visible,true)
  assert.equal(result.tile,'swamp')
  assert.equal(result.underlay,undefined)
  assert.equal(result.tree,false)
  const saved=run('JSON.stringify(buildSaveObject())')
  run(`loadGameFromObject(${saved},{isReplayInit:true})`)
  assert.equal(run("surfaceMap[75][76]==='swamp'"),true,
    'the exposed swamp persists after saving and loading')
})

test('swamp ground stays local to rocks unless the whole rock cluster is enclosed', async () => {
  await ready()
  const result=run(`(() => {
    const x0=64,y0=64,old=[]
    const write=(x,y,tile,underlay)=>{
      old.push([x,y,surfaceMap[y][x],tileUnderlays[keyXY(x,y)]])
      surfaceMap[y][x]=tile
      if(underlay===undefined)delete tileUnderlays[keyXY(x,y)]
      else tileUnderlays[keyXY(x,y)]=underlay
    }
    try {
      for(let y=64;y<=78;y++)for(let x=64;x<=78;x++) write(x,y,'grass',undefined)
      for(let y=67;y<=71;y++)for(let x=67;x<=71;x++) write(x,y,'boulder',undefined)
      for(let y=67;y<=71;y++) write(66,y,'swamp',undefined)
      const border=computeSurfaceRockGroundAt(67,69,surfaceMap)
      const interior=computeSurfaceRockGroundAt(69,69,surfaceMap)
      for(let y=71;y<=77;y++)for(let x=71;x<=77;x++) write(x,y,'swamp',undefined)
      for(let y=73;y<=75;y++)for(let x=73;x<=75;x++) write(x,y,'boulder',undefined)
      const enclosed=computeSurfaceRockGroundAt(74,74,surfaceMap)
      return {border,interior,enclosed}
    } finally {
      for(const [x,y,tile,underlay] of old.reverse()){
        surfaceMap[y][x]=tile
        if(underlay===undefined)delete tileUnderlays[keyXY(x,y)]
        else tileUnderlays[keyXY(x,y)]=underlay
      }
    }
  })()`)
  assert.equal(result.border,'swamp','a boulder directly touching swamp keeps swamp ground')
  assert.equal(result.interior,'grass',
    'a rock group that reaches dry land does not carry swamp ground inland')
  assert.equal(result.enclosed,'swamp',
    'a rock cluster fully enclosed by swamp keeps swamp ground through its interior')
})

test('Witch greetings, ale and a free working replay without RNG desync', async () => {
  await ready()
  run(`player.inventory=[createItem('waterskin',{liquid:'ale',portions:2})];
    startReplayRecording();witchGreeting();witchOfferAle();witchService('witchWard');
    finishRecordedReplayAction()`)
  await run("ITEM_ACTION_HANDLERS.venomWardPotion(player.inventory.findIndex(i=>i.kind==='venomWardPotion'))")
  assert.equal(run("replayData.actions.map(a=>a.type).join(',')"),
    'witchGreeting,witchAle,witchService,useItem')
  const expected = run('JSON.stringify({rng:rngState,ward:player.witchWardTurns,inventory:player.inventory.length})')
  run('startReplayPlayback()')
  for (let i=0;i<4;i++) await run('playNextReplayAction()')
  assert.equal(run('replayPlaying'),false,'replay completed')
  assert.equal(run(`lastReplayDiagnostic.completedActions===4 &&
    lastReplayDiagnostic.consumedRng===lastReplayDiagnostic.recordedRng &&
    lastReplayDiagnostic.actionBoundaries.every(a=>a.cursorOffset===0 &&
      a.actualRng===a.expectedRng)`),true,'no action or RNG mismatch')
  assert.equal(run('JSON.stringify({rng:rngState,ward:player.witchWardTurns,inventory:player.inventory.length})'),
    expected,'live state was restored')
})

test('Witch uses the one-tile NPC leash and shallow pools cost three speed', async () => {
  await ready()
  assert.equal(run("NPC_TEMPLATES.find(n=>n.name==='Witch').static"),undefined)
  assert.equal(run("TERRAIN_SPEED.swamp===-2&&TERRAIN_SPEED.swamppool===-3"),true)
  assert.equal(run("playerTerrainSpeed('swamp')-playerTerrainSpeed('grass')"),-2)
  assert.equal(run("playerTerrainSpeed('swamppool')-playerTerrainSpeed('grass')"),-3)
  run(`occupied.add(keyXY(41,40));
    for(let y=38;y<=42;y++)for(let x=39;x<=43;x++){
      surfaceMap[y][x]='swamp';grasslandTrees.delete(keyXY(x,y))
    }
    surfaceMap[40][42]='swamppool'`)
  const result = run(`(() => {
    let moved=false
    for(let i=0;i<60;i++){
      const before=keyXY(npcs[0].x,npcs[0].y)
      npcTurn()
      moved ||= before!==keyXY(npcs[0].x,npcs[0].y)
      if(surfaceMap[npcs[0].y][npcs[0].x]==='swamppool')
        throw Error('Witch entered a shallow swamp pool')
      if(Math.max(Math.abs(npcs[0].x-npcs[0].homeX),
        Math.abs(npcs[0].y-npcs[0].homeY))>1)
        throw Error('Witch walked beyond her home radius')
    }
    return moved
  })()`)
  assert.equal(result,true,'Witch should actually wander')
})

test('Witch remains adjacent to her fixed cauldron and cannot enter its tile', async () => {
  await ready()
  run(`occupied.add(keyXY(41,40));
    for(let y=38;y<=42;y++)for(let x=39;x<=43;x++){
      surfaceMap[y][x]='swamp';grasslandTrees.delete(keyXY(x,y))
    }
    surfaceMap[40][42]='witchcauldron';tileUnderlays[keyXY(42,40)]='swamp';ENEMY_WANDER_CHANCE=1`)
  const result=run(`(()=>{
    let moved=false
    for(let i=0;i<80;i++){
      const before=keyXY(npcs[0].x,npcs[0].y)
      npcTurn()
      moved ||= before!==keyXY(npcs[0].x,npcs[0].y)
      if(Math.max(Math.abs(npcs[0].x-42),Math.abs(npcs[0].y-40))>1)
        throw Error('Witch wandered away from her cauldron')
      if(surfaceMap[npcs[0].y][npcs[0].x]==='witchcauldron'||isWalkable(42,40))
        throw Error('Witch entered or cauldron became walkable')
    }
    return moved
  })()`)
  assert.equal(result,true,'Witch should wander only among tiles next to the cauldron')
  assert.equal(run("TILE.witchcauldron.ch==='⚱'&&RENDER_STYLE.terrainTiles.witchcauldron.baseTileKey==='swamp'"),true)
})


test('dry patch minimum counts connected pixels across tile seams', async () => {
  await ready()
  const result=run(`(() => {
    const n=TILE_PX, minimum=Math.ceil(.10*n*n)
    function check(count,origin) {
      const width=Math.min(n,Math.max(2,count)), start=n-Math.floor(width/2), y0=Math.floor(n/4)
      const inside=(x,y)=>x>=start && x<start+width && y>=y0 &&
        (y-y0)*width+x-start<count
      const sampler=(u,v)=>{
        const x=origin*n+Math.floor(u*n), y=Math.floor(v*n)
        return {material:inside(x,y) ? 1 : 0,
          dry:1,wet:0,total:1}
      }
      // Supply the same synthetic world sampler for adjacent tiles.
      const biomes=[]
      biomes.patchNeighbor=(dx,dy)=>Array(9).fill('grass')
      const old=dryGroundSampler
      try {
        dryGroundSampler=(b,gx,gy)=>(u,v)=>{
          const x=gx*n+Math.floor(u*n), y=gy*n+Math.floor(v*n)
          return {material:inside(x,y) ? 1 : 0,
            dry:1,wet:0,total:1}
        }
        const filter=dryPatchFilter(biomes,origin,0,sampler)
        const x=origin===0 ? n-1 : 0
        return filter((x+.5)/n,(y0+.5)/n,1)
      } finally { dryGroundSampler=old }
    }
    return [check(2,0),check(2,1),check(minimum-1,0),check(minimum-1,1),check(minimum,0),check(minimum,1)]
  })()`)
  assert.deepEqual(Array.from(result),[0,0,0,0,1,1])
})

test('dry patch cleanup merges small neighboring regions and counts visible shore area', async () => {
  await ready()
  const result=run(`(() => {
    const n=TILE_PX
    const radius=Math.max(2,Math.floor(n*.12))
    const sample=(u,v)=>{
      const distance=Math.max(Math.abs(Math.floor(u*n)-Math.floor(n/2)),
        Math.abs(Math.floor(v*n)-Math.floor(n/2)))
      return {material:distance===0 ? 0 : distance<=radius ? 2 : 1,
        dry:1,wet:0,total:1}
    }
    const filter=dryPatchFilter([],0,0,sample)
    const center=(Math.floor(n/2)+.5)/n
    const inner=filter(center,center,0)
    const ring=filter(center+1/n,center,2)

    // The full grass patch exceeds 10%, but the visible part on a rounded
    // bank does not. Sand beyond the bank is part of the same visible field.
    const terrain=Array.from({length:5},()=>Array(5).fill('sand'))
    terrain[2][2]='water'
    const shore=surfaceBlendBiomes(null,2,2,terrain)
    const patch=(u,v)=>({material:u>.25 && u<.75 && v>=.125 && v<.5 ? 0 : 1,
      dry:1,wet:0,total:1})
    const covers=surfacePatchCoverage(shore)
    const old=dryGroundSampler
    let original=0, visible=0, remaining=0
    try {
      dryGroundSampler=()=>()=>({material:1,dry:1,wet:0,total:1})
      const clean=dryPatchFilter(shore,2,2,patch)
      for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
        const u=(x+.5)/n, v=(y+.5)/n
        const part=patch(u,v), alpha=covers(u,v)
        if (part.material===0) {
          original++
          visible+=alpha
          if (alpha>0 && clean(u,v,0)===0) remaining+=alpha
        }
      }
    } finally { dryGroundSampler=old }
    return {inner,ring,original,visible,remaining,minimum:.10*n*n}
  })()`)
  assert.equal(result.inner,1)
  assert.equal(result.ring,1)
  assert(result.original>=result.minimum)
  assert(result.visible>0 && result.visible<result.minimum)
  assert.equal(result.remaining,0)
})

test('dry patch cache shares equivalent banks but respects terrain changes', async () => {
  await ready()
  const result=run(`(() => {
    const terrain=Array.from({length:29},(_,y)=>Array.from({length:40},(_,x)=>
      y<14 ? 'water' : x%8<4 ? 'grass' : 'sand'))
    const previous=surfacePatchSignatureMemo
    try {
      surfacePatchSignatureMemo=new WeakMap()
      const a=surfaceBlendBiomes(null,12,13,terrain).patchSignature()
      const b=surfaceBlendBiomes(null,20,13,terrain).patchSignature()
      terrain[14][12]='snow'
      surfacePatchSignatureMemo=new WeakMap()
      const changed=surfaceBlendBiomes(null,12,13,terrain).patchSignature()
      return [a===b,a!==changed]
    } finally { surfacePatchSignatureMemo=previous }
  })()`)
  assert.deepEqual(Array.from(result),[true,true])
})
