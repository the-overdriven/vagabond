const assert = require('node:assert/strict')
const {test} = require('node:test')
const {run,context} = require('./helpers/node-game-runtime.cjs')

async function setup() {
  await run('loadContent()')
  context.cunningSave=require('./saves/Tester_start.json')
  run(`loadGameFromObject(structuredClone(cunningSave),{isReplayInit:true})
    replayPlaying=false;replayRecording=false;replaySimulationMode=false;replayAnimationsDisabled=true
    currentZ=0;currentCave=-1;map=surfaceMap;spawnPoint={x:110,y:110}
    player.x=40;player.y=40;player.lvl=1;player.godMode=false;player.invisibleTurns=0
    player.equip={weapon:null,shield:null,armor:null}
    log=()=>{}
    enemies=[];groundItems=[];npcs=[];occupied=new Set()
    for(let y=32;y<=48;y++)for(let x=32;x<=48;x++){
      map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));discovered[y][x]=true
    }
    globalThis.cunningItem=(id,noun='Mask')=>makeArtifactTrinket(noun,ARTIFACT_EFFECTS[0],0,id)
    globalThis.foeAt=(id,x,y,extra={})=>{
      const template=ENEMY_TEMPLATE_BY_NAME[extra.baseName || 'Goblin']
      const e=addEnemy({...template,id,x,y,level:0,homeX:x,homeY:y,homeTileType:'grass',
        alive:true,hp:100,maxHp:100,abilities:[],equipment:null,aware:true,...extra})
      occupied.add(keyXY(x,y));return e
    }
    ArtifactCunning.reset()
  `)
}

test('Cunning adds all its powers to the twelve existing trinket domains', async () => {
  await setup()
  assert.equal(run(`Object.entries(ARTIFACT_ABILITIES.baseDomains)
    .filter(([,domains])=>domains.includes('cunning')).length`),12)
  assert.equal(run(`['Mask','Veil','Hood','Badge','Seal','Hairpin','Rope','Knot','Mirror','Token','Lantern','Horn'].every(noun=>{
    const pool=artifactAbilityPool({kind:'artifact',artifactSlot:'trinket',noun,tier:1})
    return ARTIFACT_ABILITIES.domains.cunning.every(id=>pool.includes(id))
  })`),true)
  assert.equal(run(`artifactAbilityDomain(cunningItem('whirling_razor'))`),'cunning')
  assert.equal(run(`artifactAbilityDomain({...cunningItem('whirling_razor'),identified:false})`),null)
  assert.equal(run(`artifactAbilityPool({kind:'artifact',artifactSlot:'weapon',base:'Dagger',tier:1})
    .some(id=>ARTIFACT_ABILITIES.domains.cunning.includes(id))`),false)
})

test('the aimed powers share targeting, save physical devices, and replay the exact route', async () => {
  await setup()
  await run(`(async () => {
    const check=(ok,desc)=>{if(!ok)throw Error(desc)}
    player.inventory=[cunningItem('whirling_razor'),cunningItem('springplate','Seal')]
    const before=turnCount
    map[40][42]='mountain'
    check(!ArtifactCunning.activate(0,{x:44,y:40})&&turnCount===before,'a blocked lane costs no turn')
    map[40][42]='grass'
    startReplayRecording()
    check(ITEM_ACTION_HANDLERS.cunningPower(0)&&fireballAim.cunning==='whirling_razor','Use opens the aim interface')
    setFireballTarget(44,40)
    check(await castAimedFireball(),'chosen lane activates')
    check(player.cunning.razor.index===1&&turnCount===before+1,'moves immediately and spends one turn')
    check(ArtifactCunning.activate(1,{x:43,y:40}),'can put a plate directly in the lane')
    const record=structuredClone(replayData)
    const expected=JSON.stringify(player.cunning)
    const saved=structuredClone(buildSaveObject())
    const corrupt=structuredClone(saved)
    corrupt.player.cunning.razor.index=500
    let rejected=false
    try {ArtifactCunning.validate(corrupt)} catch {rejected=true}
    check(rejected,'invalid blade location is rejected')
    loadGameFromObject(saved,{isReplayInit:true})
    check(JSON.stringify(player.cunning)===expected,'save restores the route and plate at the same cells')
    loadGameFromObject(record.initialState,{isReplayInit:true})
    activeReplay=record;replayPlaying=true;replaySimulationMode=true;replayRecording=false;replayRngIndex=0
    try {
      for(const action of record.actions) await runReplayAction(action)
      check(JSON.stringify(player.cunning)===expected&&replayRngIndex===record.rng.length,'replay restores the action results and RNG')
    } finally {activeReplay=null;replayPlaying=false;replaySimulationMode=false}

    const victim=foeAt('plate-victim',44,40)
    const oldRoll=damageRoll
    try {
      damageRoll=atk=>atk
      forceEnemyPosition(victim,43,40)
      check(victim.x===42&&victim.hp===69&&!player.cunning.plate,'plate pushes the enemy into the live blade')
      check(occupied.has(keyXY(42,40))&&!occupied.has(keyXY(43,40)),'only the destination stays occupied')
    } finally {damageRoll=oldRoll}
    const blade=player.cunning.razor
    player.spirits.timeShift={remainingActions:1}
    ArtifactCunning.tick()
    check(blade.index===2,'stopped time freezes the blade')
    const view=document.getElementById('whirlingRazorView')
    const sprite=document.getElementById('whirlingRazorSprite')
    sprite.complete=true;sprite.naturalWidth=100;sprite.naturalHeight=100
    const originalTileMode=USE_TILE_IMAGES,originalDraw=drawCreature
    try {
      USE_TILE_IMAGES=true
      ArtifactCunning.draw()
      check(view.hidden===false&&view.dataset.frozen==='','tile sprite is visible and frozen during Time Shift')
      const before=JSON.stringify(player.cunning),random=rngState
      ArtifactSpirits.clearTimeShift()
      ArtifactCunning.draw()
      check(view.dataset.frozen===undefined&&JSON.stringify(player.cunning)===before&&rngState===random,
        'rendering and resuming the spin leave the blade simulation untouched')
      let glyphs=0
      drawCreature=(x,y,glyph)=>{if(glyph==='✦')glyphs++}
      USE_TILE_IMAGES=false
      ArtifactCunning.draw()
      check(view.hidden&&glyphs===1,'ASCII draws a glyph and hides the sprite')
      USE_TILE_IMAGES=true;currentZ=1
      try {
        ArtifactCunning.draw()
        check(view.hidden,'the blade sprite cannot appear on a different floor')
      } finally {currentZ=0}
    } finally {USE_TILE_IMAGES=originalTileMode;drawCreature=originalDraw}
    ArtifactCunning.tick();ArtifactCunning.tick()
    check(blade.index===4&&blade.direction===-1,'the blade reverses at the far end')
    map[40][43]='mountain'
    ArtifactCunning.tick()
    check(!player.cunning.razor,'new obstruction destroys the blade without crossing it')
    map[40][43]='grass'
    player.cunning.razor={...blade,until:turnCount+1}
    currentZ=1
    try {
      ArtifactCunning.tick()
      check(player.cunning.razor,'off-floor blade remains until expiry')
      turnCount++
      ArtifactCunning.tick()
      check(player.cunning.razor===null,'off-floor blade expires at its absolute deadline')
    } finally {currentZ=0}
    check(Object.keys(ArtifactCunning.fresh()).sort().join(',')==='plate,razor,trail',
      'fresh state uses the same device keys as activation and save validation')
  })()`)
})

test('Backtrail punishes pursuit and Break Tempo interrupts or knocks down once per cooldown', async () => {
  await setup()
  await run(`(async () => {
    const check=(ok,desc)=>{if(!ok)throw Error(desc)}
    player.inventory=[{...cunningItem('backtrail'),identified:false},cunningItem('break_tempo')]
    const victim=foeAt('pursuer',41,40)
    const arrowTarget=foeAt('preparing',35,40)
    const oldRoll=damageRoll,oldChance=chance
    try {
      damageRoll=atk=>atk;chance=()=>false
      check(finishPlayerStep(39,40),'ordinary retreat succeeds')
      check(player.cunning.trail?.x===40,'the unidentified passive leaves a barb')
      const armed=turnCount,barb={...player.cunning.trail}
      check(barb.until===armed+6,'barb lasts through five response turns')
      for(let i=1;i<=5;i++){
        turnCount=armed+i;ArtifactCunning.tick()
        check(player.cunning.trail,'barb remains armed on response '+i)
      }
      replayAnimationsDisabled=false;damageAnims=[];fxAnims=[]
      forceEnemyPosition(victim,40,40)
      replayAnimationsDisabled=true
      check(victim.hp===90&&!player.cunning.trail,'pursuer takes damage once on fifth turn')
      check(damageAnims.some(p=>p.x===40&&p.y===40&&p.amount===10&&p.delay>=MOVE_ANIM_MS),'damage popup follows movement')
      check(fxAnims.some(p=>p.x===40&&p.y===40&&p.ch==='✶'),'barb plays hit effect')
      player.cunning.trail=barb;turnCount=armed+6;ArtifactCunning.tick()
      check(!player.cunning.trail,'untouched barb expires after fifth response')
      player.equip.weapon=makeBowItem('Short Bow')
      player.inventory.push(createItem('arrows',{count:2}))
      const oldTurn=enemyTurn
      try {
        enemyTurn=()=>{turnCount++}
        markEnemyAbility(arrowTarget,'rupture',[{x:player.x,y:player.y}])
        resolveArtifactSideHit(arrowTarget,1,'test','Trap hits the')
        check(arrowTarget.pendingAbility,'indirect damage cannot interrupt')
        check(shootEnemy(arrowTarget)&&!arrowTarget.pendingAbility,'direct bow hit interrupts the warning')
        check(ArtifactWayfaring.cooldownRemaining('break_tempo')===17,'the interruption has a shared cooldown')
        markEnemyAbility(arrowTarget,'rupture',[{x:player.x,y:player.y}])
        check(shootEnemy(arrowTarget)&&arrowTarget.pendingAbility,'the next arrow cannot refresh the interrupt')
        turnCount+=ArtifactWayfaring.cooldownRemaining('break_tempo')
        const ordinary=foeAt('ordinary',39,37)
        player.inventory.push(createItem('arrows',{count:3}))
        ordinary.profanumProneActions=2
        check(shootEnemy(ordinary)&&ordinary.profanumProneActions===2&&
          !ArtifactWayfaring.cooldownRemaining('break_tempo'),'an already prone enemy does not spend the power')
        ordinary.profanumProneActions=0
        check(shootEnemy(ordinary)&&ordinary.profanumProneActions===1,'normal arrow knocks down a surviving foe')
        check(ArtifactProfanum.skipProneAction(ordinary)&&!ArtifactProfanum.skipProneAction(ordinary),
          'the knockdown consumes exactly one enemy action')
        check(shootEnemy(ordinary)&&!ordinary.profanumProneActions,'another hit cannot reapply it on cooldown')
      } finally {enemyTurn=oldTurn}
    } finally {damageRoll=oldRoll;chance=oldChance}
  })()`)
})

test('Backtrail arms its barb against charging enemies on crossed and stopping tiles', async () => {
  await setup()
  await run(`(() => {
    const check=(ok,desc)=>{if(!ok)throw Error(desc)}
    const oldRoll=damageRoll,oldChance=chance
    try {
      damageRoll=atk=>atk===10?10:1
      chance=p=>p===0.60
      player.x=40;player.y=40;player.hp=1000
      player.cunning.trail={x:38,y:40,level:0,levelKind:'surface',until:turnCount+6,damage:10}
      const crossing=foeAt('rush-crossing',36,40,{baseName:'Boar',abilities:['charge']})
      check(tryEnemyRush(crossing),'charger completes its rush across the armed tile')
      check(crossing.hp===90 && crossing.x===39 && !player.cunning.trail,
        'a barb on a crossed tile hits the charger once and is consumed')

      enemies=[];occupied=new Set();player.x=40;player.y=40
      player.cunning.trail={x:39,y:40,level:0,levelKind:'surface',until:turnCount+6,damage:10}
      const stopping=foeAt('rush-stopping',36,40,{baseName:'Boar',abilities:['charge']})
      check(tryEnemyRush(stopping),'charger completes its rush onto the armed stopping tile')
      check(stopping.hp===90 && stopping.x===39 && !player.cunning.trail,
        'a barb on the charger stopping tile also hits and is consumed')
    } finally {damageRoll=oldRoll;chance=oldChance}
  })()`)
})

test('Crossfire extends a dodged enemy arrow and respects a wall or a successful Arrow Catcher proc', async () => {
  await setup()
  run(`(() => {
    const check=(ok,desc)=>{if(!ok)throw Error(desc)}
    player.inventory=[cunningItem('crossfire')]
    const shooter=foeAt('shooter',37,40,{baseName:'Skeleton',abilities:['shooterArrows'],
      shooterAbility:'shooterArrows',shooterMode:'ranged',shotsRemaining:10})
    const victim=foeAt('victim',43,40)
    const oldChance=chance,oldRoll=damageRoll,oldDodge=ArtifactOmens.defenseRoll
    try {
      chance=p=>p===artifactRule('arrow_catcher','chance')
      damageRoll=atk=>atk
      ArtifactOmens.defenseRoll=()=>true
      const hp=player.hp
      enemyRangedAttackPlayer(shooter)
      check(shooter.shotsRemaining===9&&player.hp===hp&&victim.hp<100,'the failed shot harms the creature behind the hero')
      const damaged= victim.hp
      map[40][42]='mountain'
      enemyRangedAttackPlayer(shooter)
      check(victim.hp===damaged,'the continuation stops at a wall')
      map[40][42]='grass'
      player.inventory.push(makeArtifactTrinket('Spoon',ARTIFACT_EFFECTS[0],0,'arrow_catcher'))
      enemyRangedAttackPlayer(shooter)
      check(victim.hp===damaged&&player.inventory.some(i=>i.kind==='arrows'),'a caught arrow cannot continue')
    } finally {chance=oldChance;damageRoll=oldRoll;ArtifactOmens.defenseRoll=oldDodge}
  })()`)
})

test('God Mode fills a previously granted assortment with Cunning once per character', async () => {
  await setup()
  await run(`(async () => {
    const check=(ok,desc)=>{if(!ok)throw Error(desc)}
    const samples=()=>merchantStock.filter(isGodCunningSample)
    const otherStock=()=>JSON.stringify(merchantStock.filter(i=>!isGodCunningSample(i)))
    player.godArtifactStockGranted=true
    startReplayRecording()
    const before=otherStock()
    useGodModeKey()
    check(otherStock()===before,'supplement keeps the previous assortment and purchases')
    check(samples().length===5&&new Set(samples().map(i=>i.abilityId)).size===5&&
      samples().every(i=>i.identified),'each missing Cunning power gets one identified sample')
    const purchased=samples()[0].replayId
    buyItem(samples()[0])
    check(samples().length===4&&player.inventory.some(i=>i.replayId===purchased),'the sample can be bought')
    const record=structuredClone(replayData)
    const saved=structuredClone(buildSaveObject())
    loadGameFromObject(saved,{isReplayInit:true})
    check(player.godCunningStockGranted,'the supplement marker survives save and load')
    useGodModeKey(true);useGodModeKey()
    check(samples().length===4,'toggling cannot replenish a purchased sample')
    loadGameFromObject(record.initialState,{isReplayInit:true})
    activeReplay=record;replayPlaying=true;replaySimulationMode=true;replayRecording=false;replayRngIndex=0
    try {
      for(const action of record.actions) await runReplayAction(action)
      check(samples().length===4&&player.inventory.some(i=>i.replayId===purchased)&&
        replayRngIndex===record.rng.length,'replaying activation and purchase keeps stock and RNG in sync')
    } finally {activeReplay=null;replayPlaying=false;replaySimulationMode=false}
    player.godCunningStockGranted=false
    const previousSamples=samples().map(i=>i.replayId).join()
    grantGodArtifactStock()
    check(samples().map(i=>i.replayId).join()===previousSamples&&player.godCunningStockGranted,
      'a current save that already had Cunning does not duplicate its assortment')
  })()`)
})

test('Springplate and Backtrail draw their tile sprites and fall back to ASCII', async () => {
  await setup()
  run(`(() => {
    const original={drawImageVisualWithShadow,drawCreature,USE_TILE_IMAGES}
    const drawn=[]
    player.cunning.plate={x:42,y:40,level:0,levelKind:'surface',until:turnCount+3,damage:1}
    player.cunning.trail={x:41,y:40,level:0,levelKind:'surface',until:turnCount+3,damage:1}
    drawImageVisualWithShadow=(x,y,visual)=>{
      if (!USE_TILE_IMAGES) return false
      drawn.push(visual.image)
      return true
    }
    drawCreature=(x,y,glyph)=>drawn.push(glyph)
    try {
      USE_TILE_IMAGES=true
      ArtifactCunning.draw()
      USE_TILE_IMAGES=false
      ArtifactCunning.draw()
      const expected=['img/tiles/cunning-springplate.png','img/tiles/cunning-backtrail.png','◆','×']
      if (drawn.join()!==expected.join()) throw Error('Unexpected trap visuals: '+drawn.join())
      turnCount+=3
      ArtifactCunning.draw()
      if (drawn.length!==4) throw Error('Expired traps must not be drawn')
    } finally {
      drawImageVisualWithShadow=original.drawImageVisualWithShadow
      drawCreature=original.drawCreature
      USE_TILE_IMAGES=original.USE_TILE_IMAGES
    }
  })()`)
})
