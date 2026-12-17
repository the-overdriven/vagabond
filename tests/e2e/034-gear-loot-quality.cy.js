function beginRareHuntGame(name = 'Rare Hunt Tester') {
  cy.viewport(1440, 900)
  cy.visit('/')
  cy.get('#raceOverlay .panelbox').should('be.visible')
  cy.window().then(win => win.eval('WORLD_SEED = 246813579; rngState = WORLD_SEED'))
  cy.get('#raceName').clear().type(name)
  cy.get('#worldSizeSelect').select('XS')
  cy.get('#btnBegin').click()
  cy.get('#loadingOverlay', {timeout: 60000}).should($overlay => {
    expect($overlay.text(), 'world generation status').not.to.include('failed')
    expect($overlay, 'world generation finished').not.to.be.visible
  })
  cy.window().should(win => expect(win.eval('worldGenerating')).to.equal(false))
}

describe('Exceptional prefixes and monster loot quality', () => {
  beforeEach(() => beginRareHuntGame('Quality Tester'))

  it('never gives non-humanoid monsters a procedural artifact drop', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const oldChance=chance,oldRng=rng,oldMakeArtifact=makeArtifactItem
      try {
        let artifactRolls=0
        chance=()=>true;rng=()=>0
        makeArtifactItem=()=>{artifactRolls++;return {kind:'artifact',name:'Forbidden Artifact',noun:'Club'}}
        const snake={...ENEMY_TEMPLATE_BY_NAME.Snake,baseName:'Snake',
          humanoid:false,x:player.x+4,y:player.y+4,level:0,alive:true}
        lootFromEnemy(snake,true)
        check(artifactRolls===0,'non-humanoid Snake cannot roll an artifact')
      } finally {chance=oldChance;rng=oldRng;makeArtifactItem=oldMakeArtifact}
    })()`))
  })

  it('animates only truly rare monster loot and never consumes an extra random roll', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const old={chance,rng,lootLog,spawnRareDropAnim,maybeAutoEquipWeapon,makeArtifactItem,
        inventory:player.inventory,play:LootAudio.play,replayPlaying}
      const sounds=[],delays=[],effects=[],victim={...ENEMY_TEMPLATE_BY_NAME.Goblin,name:'Goblin',baseName:'Goblin',humanoid:true,tier:1,
        maxHp:ENEMY_TEMPLATE_BY_NAME.Goblin.hp,
        x:player.x+1,y:player.y,level:currentZ,levelKind:currentLevelKind()}
      try {
        // Quality tail is about the rolled modifier, never the base gear tier.
        const gear=(bonus)=>({kind:'weapon',base:'Dagger',name:'Mighty Dagger',tier:1,
          atk:2,grace:5,mod:'atk',modAmt:bonus})
        check(!isRareMonsterDrop(gear(2),1),'ordinary prefix has no sparkle')
        check(!isRareMonsterDrop(gear(4),1),'10% tail is not below 10%')
        check(isRareMonsterDrop(gear(5),1),'unusually strong low-tier prefix sparkles')
        check(isRareMonsterDrop({...gear(5),modAmt:13,tier:5},4),
          'exceptional gear qualifies regardless of base tier')
        check(isRareMonsterDrop({kind:'artifact'},1),'all artifacts qualify')
        check(!isRareMonsterDrop({kind:'weapon',base:'Dagger',tier:5},5),
          'ordinary high-tier gear does not qualify on tier alone')
        LootAudio.play=(priority,delay)=>{sounds.push(priority);delays.push(delay)}
        spawnRareDropAnim=(e,delay)=>effects.push({x:e.x,delay})
        maybeAutoEquipWeapon=()=>false; lootLog=()=>{}
        rng=()=>{throw Error('animation classifier consumed gameplay RNG')}
        chance=()=>false
        player.inventory=[]
        lootFromEnemy({...victim,equipment:gear(5)},false,true,240)
        check(effects.length===1&&effects[0].delay===240,
          'rare equipped item queues one effect at projectile impact')
        lootFromEnemy({...victim,equipment:gear(2)},false,true)
        lootFromEnemy({...victim,equipment:gear(5)},false,false)
        check(effects.length===1,'normal and offscreen drops do not queue effects')
        let artifactRolls=0
        makeArtifactItem=(tier,mf,options)=>{check(options.nonGearOnly,'only trinkets may roll independently');artifactRolls++;return {kind:'artifact',artifactSlot:'trinket',noun:'Amulet',name:'The Amulet',tier:3}}
        // Force only the independent artifact roll, not the Goblin's 1% scroll.
        const deathContext={mf:0,strength:100}
        chance=p=>p===enemyTrinketArtifactChance(deathContext.strength,deathContext.mf)
        lootFromEnemy({...victim,equipment:gear(5)},false,true,0,deathContext)
        check(artifactRolls===1,'independent artifact actually dropped')
        check(effects.length===2,'artifact plus rare gear still queues only one effect')
        const rare={name:'Wyrdhag',baseName:'Wyrdhag',tier:4,humanoid:false,
          x:victim.x,y:victim.y,level:currentZ}
        chance=(p)=>Math.abs(p-0.198)<1e-8
        let groupDraws=0
        rng=()=>{groupDraws++;return 0.5}
        lootFromEnemy(rare,false,true)
        check(groupDraws===1,'group loot selects its item without extra presentation RNG')
        rng=()=>{throw Error('animation classifier consumed gameplay RNG')}
        check(effects.length===3,'6.6% group drop also receives a sparkle')
        check(lootCue(gear(2))==='gearPickup','ordinary gear pickup has its own cue')
        check(JSON.stringify(sounds)==='[2,1,4,2]',
          'one cue per visible death; artifact wins and offscreen loot stays silent')
        check(delays[0]===240+1000/3 && delays.slice(1).every(delay=>delay===1000/3),
          'loot audio follows death by one third of a second, including projectile travel')
        chance=()=>false
        lootFromEnemy({...victim,equipment:gear(13)},false,true)
        check(sounds.at(-1)===3,'exceptional modifier has a distinct cue')
        replayPlaying=true
        const soundCount=sounds.length
        lootFromEnemy({...victim,equipment:gear(13)},false,true)
        check(sounds.length===soundCount,'replay does not play loot audio')
      } finally {
        chance=old.chance;rng=old.rng;lootLog=old.lootLog
        spawnRareDropAnim=old.spawnRareDropAnim
        maybeAutoEquipWeapon=old.maybeAutoEquipWeapon
        makeArtifactItem=old.makeArtifactItem;player.inventory=old.inventory
        LootAudio.play=old.play;replayPlaying=old.replayPlaying
      }
    })()`))
  })

  it('promotes all over-range bonuses and keeps old ceilings ordinary', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)},oldRng=rng
      const scripted=values=>{const queue=[...values];rng=()=>{check(queue.length,'unexpected RNG draw');return queue.shift()}}
      try {
        for(const [stat,min,max,oldMax] of [['atk',11,20,10],['def',11,20,10],['spd',11,20,10],['mf',11,20,10],['hp',60,100,59],['xp',16,30,15]]) {
          for(const [u,value] of [[0,min],[.999999,max]]) {
            scripted([0,u,.5])
            const item=applyGearModifier('Dagger',{kind:'weapon',base:'Dagger',atk:2,grace:5,tier:1,baseValue:30},{name:'Test',stat})
            check((stat==='xp'?item.xpBonus:item.modAmt)===value && item.tier===5,'exceptional '+stat+' '+value)
            check(item.atk===2 && item.grace===5 && item.base==='Dagger','base stats retained')
          }
          scripted([.01,.999999,.999999,.999999])
          const normal=applyGearModifier('Dagger',{kind:'weapon',atk:2,tier:1},{name:'Test',stat})
          check((stat==='xp'?normal.xpBonus:normal.modAmt)===oldMax && normal.tier===1,'old maximum '+stat)
        }
        const bands=[[.42,1],[.43,2],[.73,3],[.88,4],[.95,5]]
        for (const [quality,expected] of bands) {
          scripted([quality])
          check(rollOrdinaryModifierAmount('atk')===expected,'ordinary bonus band '+expected)
        }
        for (const [weightRoll,expected] of [[.15,6],[.4,7],[.6,8],[.8,9],[.95,10]]) {
          scripted([.97,weightRoll])
          check(rollOrdinaryModifierAmount('atk')===expected,'weighted chest modifier '+expected)
          scripted([.97,weightRoll])
          check(rollOrdinaryModifierAmount('atk',0,5)===expected,'matching monster modifier '+expected)
        }
        scripted([.92,.15])
        check(rollOrdinaryModifierAmount('atk',10)===6,'MF improves the odds of reaching the high band')
        scripted([.001,.999999])
        const mfHp=applyGearModifier('Robe',{kind:'armor',tier:1},{name:'Resilient',stat:'hp'},10)
        check(mfHp.modAmt===62 && mfHp.tier===5,'MF-adjusted HP promotion')
        scripted([.001,.999999]);check(rollModifierAmount('hp',1000)===100,'HP hard cap')
        scripted([.01,.999999,.999999]);check(rollModifierAmount('atk',1000)===10,'MF cannot open exceptional gate')
      } finally {rng=oldRng}
    })()`))
  })

  it('weights monster base items and uses original tier for both equipment paths', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)},oldRng=rng,oldChance=chance,oldMaker=makeWeaponItem
      try {
        const bases=[{tier:5,name:'same'},{tier:4,name:'previous'},{tier:2,name:'older'}]
        for(const [u,name] of [[.44,'same'],[.45,'previous'],[.77,'previous'],[.78,'older']]) {
          rng=()=>u;check(pickEquipmentBase(bases,5,5).name===name,'weighted boundary '+u)
        }
        rng=()=>.4;check(pickEquipmentBase(bases,5).name==='previous','non-monster uniform selection')
        const calls=[];makeWeaponItem=(...args)=>{calls.push(args);return {kind:'weapon'}}
        chance=()=>true;rng=()=>0;player.baseMf=50
        rollEnemyEquipment({tier:5,humanoid:true});rollEnemyDropEquipment({tier:5,humanoid:true})
        check(JSON.stringify(calls)===JSON.stringify([[5,0,5,false],[4,0,5,false]]),'source tier survives fallback; player MF is not quality')
        for(const tier of [1,2,3,4,5]) {
          const gates=[];chance=p=>{gates.push(p);return false};rng=()=>0
          rollModifierAmount('atk',100,tier)
          check(Math.abs(gates[0]-(.01+(tier-1)*.0002))<1e-12,'rare gate tier '+tier)
          gates.length=0
          applyGearModifier('Dagger',{kind:'weapon',tier:1},{name:'Mighty',stat:'atk'},0,tier)
          check(Math.abs(gates[0]-(.01+(tier-1)*.0002)*(tier>=4?3:1))<1e-12,
            'tier 1-2 base exceptional boost on high-tier monsters '+tier)
          gates.length=0
          applyGearModifier('Sabre',{kind:'weapon',tier:3},{name:'Mighty',stat:'atk'},0,tier)
          check(Math.abs(gates[0]-(.01+(tier-1)*.0002))<1e-12,
            'tier 3+ base items use the flat-stat exceptional gate '+tier)
          gates.length=0
          rollModifierAmount('hp',0,tier)
          check(Math.abs(gates[0]-(.001+(tier-1)*.0002))<1e-12,
            'HP still uses the original exceptional gate '+tier)
          check(rollOrdinaryModifierAmount('atk',0,tier)===1,'small quality boost preserves low rolls')
        }
      } finally {rng=oldRng;chance=oldChance;makeWeaponItem=oldMaker}
    })()`))
  })

  it('equips bows only on actual arrow shooters, including stolen and corpse weapons', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const originalChance=chance,originalRng=rng,originalPick=pickEquipmentBase
      try {
        chance=()=>true;rng=()=>0
        // Force bow selection whenever the allowed weapon pool includes one.
        pickEquipmentBase=(pool)=>pool.find(item=>item.name==='Hunting Bow')||pool[0]
        const newMonster=name=>{
          const tmpl=ENEMY_TEMPLATE_BY_NAME[name]
          return {...tmpl,baseName:name,name,hp:tmpl.hp,maxHp:tmpl.hp,
            abilities:[...tmpl.abilities],gearScale:1,equipment:null}
        }
        const gorgon=newMonster('Gorgon')
        prepareEnemyEquipment(gorgon)
        check(!gorgon.shooterAbility && !gorgon.equipment?.rangedAtk,'Gorgon does not wear a bow')
        const kobold=newMonster('Kobold')
        prepareEnemyEquipment(kobold)
        check(kobold.shooterAbility==='shooterArrows' && kobold.equipment?.base==='Hunting Bow',
          'actual archer is eligible for a bow')
        const goblin=newMonster('Goblin')
        prepareEnemyEquipment(goblin)
        check(goblin.shooterAbility==='shooterStones'&&!goblin.equipment?.rangedAtk,
          'stone thrower cannot wear a bow')
        const bow={kind:'weapon',name:'Hunting Bow',base:'Hunting Bow',rangedAtk:7,atk:2,grace:1}
        const before=gorgon.atk
        check(applyEnemyEquipment(gorgon,bow)===false&&gorgon.atk===before,'forced bow equip rejected')
        check(applyEnemyEquipment(kobold,bow)===true,'archer may equip bow')
        const stripped={...gorgon,equipment:bow,gearBonuses:{atk:2,def:0,spd:0,hp:0,maxHp:0},atk:before+2}
        check(removeInvalidEnemyBow(stripped)===true&&stripped.equipment===null&&stripped.atk===before,
          'invalid saved bow is removed together with its bonuses')
      } finally {chance=originalChance;rng=originalRng;pickEquipmentBase=originalPick}
    })()`))
  })

  it('prices exceptional Merchant items above their sell value without raising ordinary prices', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)},oldRng=rng
      try {
        for(const [values,stat] of [[[0,.4,0,.999999],'atk'],[[0,0,0,.999999,0],'xp']]) {
          const queue=[...values];rng=()=>{check(queue.length,'unexpected Merchant RNG draw');return queue.shift()}
          const item=makeMerchantMagicWeapon()
          check(item.tier===5 && item.mod===stat,'promoted merchant '+stat)
          check(item.merchantPrice===Math.max(itemBaseValue(item)*MERCHANT_STOCK_CONFIG.magicWeapon.priceMultiplier/2,itemSellValue(item)+1),'approved price floor')
          check(item.merchantPrice>itemSellValue(item),'no buy/sell profit')
        }
        const queue=[0,.4,.5,0];rng=()=>{check(queue.length,'unexpected ordinary Merchant RNG draw');return queue.shift()}
        const ordinary=makeMerchantMagicWeapon()
        check(ordinary.tier===1 && ordinary.modAmt===1,'ordinary item')
        check(ordinary.merchantPrice===itemBaseValue(ordinary)*MERCHANT_STOCK_CONFIG.magicWeapon.priceMultiplier/2,'ordinary price unchanged')
      } finally {rng=oldRng}
    })()`))
  })

  it('preserves promoted gear through save/load and recorded equip replay', () => {
    cy.window().then(win => win.eval(`(async () => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=true
      enemies=[];occupied=new Set();oldHunterQuest=null
      npcs=[{name:'Merchant',x:spawnPoint.x+3,y:spawnPoint.y,homeX:spawnPoint.x+3,homeY:spawnPoint.y,talkFreezeTurns:0}]
      player.x=spawnPoint.x;player.y=spawnPoint.y;player.equip={weapon:null,shield:null,armor:null}
      const oldRng=rng;let queue=[0,.999999]
      try {rng=()=>queue.shift();player.inventory=[applyGearModifier('Dagger',{kind:'weapon',name:'Dagger',base:'Dagger',atk:2,grace:5,tier:1,baseValue:30},{name:'Mighty',stat:'atk'})]}
      finally {rng=oldRng}
      startReplayRecording();equipItem(0)
      const recorded=JSON.parse(JSON.stringify(replayData)),expected=JSON.stringify(player.equip.weapon),turn=turnCount
      loadGameFromObject(JSON.parse(JSON.stringify(buildSaveObject())))
      check(JSON.stringify(player.equip.weapon)===expected,'save restores tier and bonus unchanged')
      loadGameFromObject(recorded.initialState,{isReplayInit:true})
      replayPlaying=true;replayRecording=false;replaySimulationMode=true;replayAnimationsDisabled=true;activeReplay=recorded;replayRngIndex=0
      try {
        for(const action of recorded.actions) await runReplayAction(action)
        check(JSON.stringify(player.equip.weapon)===expected && turnCount===turn,'equip replay preserves promoted item')
      } finally {replayPlaying=false;replaySimulationMode=false;activeReplay=null}
    })()`))
  })

  for(const width of [1440,390]) it('shows promoted names in red at '+width+'px', () => {
    cy.viewport(width,900)
    cy.window().then(win => win.eval(`(() => {
      player.inventory=[{kind:'weapon',name:'Mighty Dagger',base:'Dagger',atk:2,grace:5,tier:5,baseValue:30,mod:'atk',modAmt:20}]
      invTab='all';toggleInv(true)
    })()`))
    if (width === 390) {
      for (const category of ['weapon','shield','armor']) {
        cy.get(`.inv-tab[data-tab="${category}"] img.inv-tab-mobile`).should('be.visible')
      }
      cy.get('.inv-tab[data-tab="supplies"] .inv-tab-apple').should('be.visible').and('contain.text','🍎')
      cy.get('.inv-tab[data-tab="other"] .inv-tab-other').should('be.visible').and('contain.text','📦')
      cy.get('.inv-tab[data-tab="other"] .inv-tab-label').should('not.be.visible')
      cy.get('.inv-tab[data-tab="weapon"] .inv-tab-label').should('not.be.visible')
    } else {
      cy.get('.inv-tab[data-tab="weapon"] .inv-tab-label').should('be.visible')
      cy.get('.inv-tab[data-tab="other"] .inv-tab-label').should('be.visible')
      cy.get('.inv-tab[data-tab="other"] .inv-tab-other').should('not.be.visible')
    }
    cy.get('#invList .nm.tier5').contains('Mighty Dagger').should('have.css','color','rgb(224, 71, 63)')
    cy.get('#invList .invitem').contains('Mighty Dagger').parent().should('contain.text','ATK 2+20')
  })
})
