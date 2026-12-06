const {test} = require('node:test')
const assert = require('node:assert/strict')
const {run, context} = require('./helpers/node-game-runtime.cjs')

test('Craftwork rolls passive gear powers on compatible equipment and trinkets', async () => {
  await run('loadContent()')
  const actual = run(`JSON.stringify((() => {
    const catalog = ARTIFACT_ABILITIES
    const items = [
      {artifactSlot:'weapon', base:'Short Bow', rangedAtk:5},
      {artifactSlot:'weapon', base:'Dagger'},
      {artifactSlot:'weapon', base:'Titan Warpick', twoHanded:true},
      {artifactSlot:'shield', base:'Buckler'},
      {artifactSlot:'armor', base:'Hauberk'},
      {artifactSlot:'trinket', noun:'Mallet'},
    ].map(item => ({...item, kind:'artifact', tier:5}))
    // Include active powers from other domains on the same bases temporarily.
    const domains = catalog.domains.craftwork
    catalog.domains.craftwork = [...domains, 'time_shift', 'tripwire', 'makers_mark']
    try {
      return items.map(item => {
        const pool = artifactAbilityPool(item)
        return ['forked_shot','masterwork','anvil_echo','reforge','time_shift','tripwire','makers_mark']
          .map(id => pool.includes(id))
      })
    } finally {
      catalog.domains.craftwork = domains
    }
  })())`)
  assert.deepEqual(JSON.parse(actual), [
    [true,true,false,false,false,false,false],
    [false,true,false,false,false,false,false],
    [false,true,false,false,false,false,false],
    [false,true,true,true,false,false,false],
    [false,false,false,false,false,false,false],
    [true,true,true,true,true,true,true],
  ])
  for (const power of ['anvil_echo','reforge']) {
    assert.throws(()=>run(`convertEquipmentToArtifact(makeBowItem('Short Bow'), 0,
      {testAbilityId:'${power}'})`),new RegExp('Ineligible test artifact ability: '+power))
  }
  assert.equal(run(`artifactAbilityEligible({artifactSlot:'weapon'},{enabled:true})`),false)
  assert.throws(()=>run(`(() => {
    const catalog = structuredClone(ARTIFACT_ABILITIES)
    catalog.abilities.masterwork.passive = false
    validateArtifactAbilities(catalog)
  })()`),/Invalid artifact passive marker: masterwork/)
})

test('Craftwork passives use the normal bow and melee entry points', async () => {
  context.craftworkFixture = require('./saves/Tester_start.json')
  run(`(() => {
    loadGameFromObject(craftworkFixture,{isReplayInit:true})
    currentZ=0;map=surfaceMap;spawnPoint={x:100,y:100}
    player.x=40;player.y=40;player.godMode=false
    enemies=[];npcs=[];occupied=new Set()
    for (let y=37;y<=45;y++) for (let x=37;x<=47;x++) {
      map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))
    }
    log=()=>{};enemyTurn=()=>{turnCount++};npcTurn=()=>{}
    chance=()=>false
    replayAnimationsDisabled=true;replayRecording=false
    const template=ENEMY_TEMPLATE_BY_NAME.Goblin
    window.makeCraftworkTarget = (id,x,y) => {
      const target=addEnemy({...template,id,baseName:'Goblin',name:'Goblin',
        x,y,level:0,alive:true,hp:100,maxHp:100,shooterAbility:null,equipment:null})
      occupied.add(keyXY(x,y))
      return target
    }
    window.craftworkPower = abilityId => ({
      kind:'artifact',artifactSlot:'trinket',noun:'Mallet',abilityId,identified:false,
    })
  })()`)
  await run(`(async () => {
    const check=(value,label)=>{if(!value)throw Error(label)}
    const bow=convertEquipmentToArtifact(makeBowItem('Short Bow'),0,{testAbilityId:'forked_shot'})
    bow.identified=false
    player.equip={weapon:bow,shield:null,armor:null}
    player.inventory=[createItem('arrows',{count:5}),craftworkPower('masterwork')]
    const primary=makeCraftworkTarget('craftwork-primary',44,40)
    const secondary=makeCraftworkTarget('craftwork-secondary',44,41)
    check(damageRoll(10,10,null,true)===7,'Masterwork maximizes the DEF-mitigated normal roll')
    const realDamageRoll=damageRoll, originalLog=log, originalMiss=ArtifactOmens.playerMiss
    const rolls=[5,3,6]
    const combatLog=[]
    let accuracyChecks=0
    damageRoll=(_atk,_def,_enemy,maximum)=>maximum?8:(rolls.shift()??5)
    ArtifactOmens.playerMiss=probability=>{accuracyChecks++;return originalMiss(probability)}
    log=message=>combatLog.push(message)
    try {
      const before=turnCount
      replayAnimationsDisabled=false;projectileAnims=[];damageAnims=[];enemyAttackVisualEnd=0
      check(shootEnemy(primary),'both targets can be shot')
      check(primary.hp===92&&secondary.hp===95,'Masterwork only applies to the primary arrow')
      check(turnCount===before+1&&player.inventory[0].count===3,'split shot costs two arrows and one turn')
      check(projectileAnims.length===2&&projectileAnims[0].start===projectileAnims[1].start&&
        projectileAnims[0].path.at(-1).y!==projectileAnims[1].path.at(-1).y,'split arrows launch together on separate paths')
      secondary.alive=false;occupied.delete(keyXY(44,41))
      player.inventory.push(craftworkPower('forked_shot'))
      accuracyChecks=0;combatLog.length=0;projectileAnims=[];damageAnims=[];enemyAttackVisualEnd=0
      check(shootEnemy(primary)&&primary.hp===83,'solo shot independently rolls 3 and 6 damage')
      check(accuracyChecks===1&&rolls.length===0,'solo shot retains one accuracy check and uses both damage rolls')
      const numbers=damageAnims.filter(p=>p.color===RENDER_STYLE.damage.enemyHit)
      check(numbers.map(p=>p.amount).join()=== '3,6','each arrow queues its own damage number')
      check(combatLog.some(message=>message.includes('for 3 damage'))&&
        combatLog.some(message=>message.includes('for 6 damage')),'each arrow gets a separate combat log entry')
      const impact=projectileAnims[0].start+projectileAnims[0].duration
      layoutDamageNumbers(impact-1)
      check(numbers.every(p=>p.displayY===undefined),'the numbers wait until impact')
      layoutDamageNumbers(impact)
      check(Math.abs(numbers[0].displayY-numbers[1].displayY)===DAMAGE_LINE_PX,'same-target numbers have separate lines')
      replayAnimationsDisabled=true
      check(shootEnemy(primary)&&primary.hp===78,'the last arrow fires normally')
      check(!player.inventory.some(item=>item.kind==='arrows'),'no extra arrow is consumed')
      bow.inlaidCrystal='amethyst'
      secondary.alive=true;occupied.add(keyXY(44,41))
      player.inventory.push(createItem('arrows',{count:4}))
      const ordinaryChance=chance
      let amethystRolls=0
      try {
        chance=rate=>{if(rate!==.20)return false;amethystRolls++;return true}
        check(shootEnemy(primary),'Forked Shot fires two arrows carrying the inlay')
        check(amethystRolls===2&&primary.artifactConfusedUntilTurn>turnCount&&
          secondary.artifactConfusedUntilTurn>turnCount,'both targets roll for Confusion')
        secondary.alive=false;occupied.delete(keyXY(44,41))
        check(shootEnemy(primary)&&amethystRolls===3,'solo Forked Shot rolls the inlay once')
      } finally {chance=ordinaryChance}
      primary.hp=100;rolls.push(3)
      player.inventory.push(createItem('arrows',{count:2}))
      check(shootEnemy(primary)&&primary.hp===89,'the second arrow uses a normal roll even against a full-HP target')
      const opening = makeCraftworkTarget('craftwork-opening',40,39)
      const normalMiss = ArtifactOmens.playerMiss
      player.equip.weapon=null
      try {
        ArtifactOmens.playerMiss=()=>true
        await playerAttackEnemy(opening)
        check(opening.hp===100,'Masterwork does not rescue an unarmed miss')
        ArtifactOmens.playerMiss=()=>false
        await playerAttackEnemy(opening)
        check(opening.hp===95,'an unarmed hit uses its ordinary damage roll')
        opening.hp=100
        ArtifactOmens.playerMiss=()=>true
        player.equip.weapon={kind:'weapon',base:'Dagger',name:'Dagger',atk:2}
        await playerAttackEnemy(opening)
        check(opening.hp===92,'an armed opening still bypasses the miss and rolls maximum damage')
      } finally {ArtifactOmens.playerMiss=normalMiss}
      player.inventory=[craftworkPower('anvil_echo')]
      player.equip.weapon={kind:'weapon',base:'Rapier',name:'Rapier',atk:6,grace:5}
      occupied.delete(keyXY(44,40));primary.x=41;occupied.add(keyXY(41,40))
      primary.hp=1
      const echo=makeCraftworkTarget('craftwork-echo',42,41)
      echo.immunityUntilTurn=turnCount+10
      await playerAttackEnemy(primary,'grace')
      check(!primary.alive&&echo.hp===95,'Anvil Echo uses full damage on a GRACE overkill and ignores immunity')

      damageRoll=realDamageRoll
      player.equip.weapon=bow
      delete bow.inlaidCrystal
      player.inventory=[createItem('arrows',{count:2}),
        makeArtifactTrinket('Mallet',ARTIFACT_EFFECTS[0],0,'masterwork')]
      const replayTarget=makeCraftworkTarget('focused-replay',44,40)
      startReplayRecording()
      check(shootEnemy(replayTarget)&&replayTarget.hp<100,'focused volley resolves with the seeded dice')
      const finalHp=replayTarget.hp
      const recorded=structuredClone(replayData)
      check(recorded.actions.length===1&&recorded.rng.length>0,'the volley records one action with its RNG trace')
      loadGameFromObject(recorded.initialState,{isReplayInit:true})
      activeReplay=recorded;replayRecording=false;replayPlaying=true;replaySimulationMode=true;replayRngIndex=0
      try {
        await runReplayAction(recorded.actions[0])
        check(enemies.find(enemy=>enemy.id==='focused-replay')?.hp===finalHp&&
          !player.inventory.some(item=>item.kind==='arrows'),'the replay preserves the damage and ammo cost')
        check(replayRngIndex===recorded.rng.length,'the replay consumes the same seeded rolls')
      } finally {activeReplay=null;replayPlaying=false;replaySimulationMode=false}
    } finally {damageRoll=realDamageRoll;log=originalLog;ArtifactOmens.playerMiss=originalMiss}
  })()`)
})
