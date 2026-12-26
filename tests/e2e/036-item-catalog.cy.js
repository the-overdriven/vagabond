const {checkMimicRareLoot} = require('../helpers/mimic-loot-checks')

// Starts a fresh game with the given character name and waits for the race
// overlay to close after world generation. Callers add their own assertions.
function beginNewGame(name = 'E2E Tester') {
  cy.visit('/')

  cy.get('#raceOverlay .panelbox')
    .should('be.visible')

  cy.get('#raceName')
    .clear()
    .type(name)

  cy.get('#worldSizeSelect').select('XS')
  cy.get('#btnBegin').click()

  // Begin now generates the world asynchronously. Give only this expensive
  // startup phase extra time, and retain the failure message in diagnostics.
  cy.get('#loadingOverlay', { timeout: 60000 }).should(($overlay) => {
    expect($overlay.text(), 'world generation status').not.to.include('failed')
    expect($overlay, 'world generation finished').not.to.be.visible
  })
  cy.window().should(win => expect(win.eval('worldGenerating')).to.equal(false))

  cy.get('#raceOverlay')
    .should('not.have.class', 'show')
}

describe('Non-gear item catalog', () => {
  it('rolls ordinary supplies and balances existing and new scroll odds', () => {
    beginNewGame('Chest Finds Tester')
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const previous={rng,inventory:player.inventory,groundItems,autoEquip:maybeAutoEquipWeapon}
      const rates={},table=SpellScrolls.chestEntries(false)
      let lower=0
      for(const entry of table){rates[entry.result]=entry.upTo-lower;lower=entry.upTo}
      try {
        const approx=(a,b)=>Math.abs(a-b)<1e-8
        check(approx(rates.gold,26.5)&&approx(rates.scrollOfChaos,1)&&
          approx(rates.arrows,7.5)&&approx(rates.shortBow,.5)&&approx(rates.chitin,.5),
          'updated gold, Chaos and arrow rates, with the bow and chitin rates preserved')
        const oldScrollRate=Object.keys(rates).filter(isScrollKind).reduce((sum,kind)=>sum+rates[kind],0)
        check(approx(oldScrollRate,9.1)&&approx(rates.spellScroll,9.1),'normal chest scrolls split 50/50')
        check(approx(rates.gear,22.6)&&approx(rates.potion,13.7),
          'existing gear and healing chances are unchanged')
        const goldEntry=table.find(entry=>entry.result==='gold')
        check(goldEntry.goldMin===15&&goldEntry.goldMax===30&&goldEntry.goldPerTier,
          'ordinary chest gold rolls are 15–30 per chest tier')
        for(let tier=1;tier<=5;tier++)check(goldEntry.goldMin*tier===15*tier&&
          goldEntry.goldMax*tier===30*tier,'gold reward bounds for chest tier '+tier)
        check(itemDefinition('flint').sellValue===50 && itemSellValue(createItem('flint'))===50,
          'flint can be sold for half its merchant purchase value')
        maybeAutoEquipWeapon=()=>false
        player.inventory=[]
        for(const kind of ['arrows','shortBow','chitin']){
          const roll=table.find(entry=>entry.result===kind).upTo-.1
          rng=()=>roll/100
          groundItems=[{kind:'chest',x:player.x,y:player.y,level:currentZ,tier:1}]
          checkGroundAt(player.x,player.y)
          check(player.inventory.some(item=>item.kind=== (kind==='shortBow'?'weapon':kind)),
            'chest produces '+kind)
          check(!groundItems.length,'chest consumed exactly once')
        }
        const arrows=player.inventory.find(item=>item.kind==='arrows')
        const chitin=player.inventory.find(item=>item.kind==='chitin')
        const bow=player.inventory.find(item=>item.base==='Short Bow')
        check(arrows.count>=10&&arrows.count<=50,'arrow roll stays inside 10-50')
        check(chitin.count>=1&&chitin.count<=5,'chitin roll stays inside 1-5')
        check(bow?.tier===1&&bow?.rangedAtk===5&&bowBaseRangedAtk(bow)===8.5,
          'normal chest bow is not an artifact and uses boosted base arrow damage')
        const brass=ARMORS.find(armor=>armor.name==='Brass Armor')
        carryItem({...brass,kind:'armor',base:brass.name,name:'Mighty Brass Armor',mod:'atk',modAmt:6})
        const selectedTab=invTab
        try {
          invTab='all';renderInventory()
          const item=[...document.querySelectorAll('#invList .nm')].find(n=>n.textContent.includes('Mighty Brass Armor'))
          check(item?.classList.contains('tier5') && item.textContent.includes('[T2]'),
            '+6 ATK uses red text and shows the real armor tier')
        } finally {invTab=selectedTab}
      } finally {
        rng=previous.rng;player.inventory=previous.inventory;groundItems=previous.groundItems
        maybeAutoEquipWeapon=previous.autoEquip
      }
    })()`))
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.__mimicLootFixture = save
      try { win.eval(`(${checkMimicRareLoot.toString()})(window.__mimicLootFixture)`) }
      finally { delete win.__mimicLootFixture }
    }))
  })
  it('uses source tier and MF for ordinary chest artifacts without auto-equipping them', () => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.__chestArtifactSave = save
      try { win.eval('loadGameFromObject(window.__chestArtifactSave,{isReplayInit:true});closeRaceSelect()') }
      finally { delete win.__chestArtifactSave }
    }))
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const old={rng,groundItems,inventory:player.inventory,equip:player.equip,baseMf:player.baseMf}
      try {
        player.baseMf=20;player.inventory=[];player.equip={weapon:null,shield:null,armor:null}
        check(Math.abs(ordinaryChestArtifactChance(5,20)-.09)<1e-12,'tier five MF chance')
        for(const gear of [true,false]) {
          player.inventory=[];let draws=0
          rng=()=>{const i=draws++;return i===0 ? .08 : i===1 ? (gear ? .499999 : .5):.999}
          groundItems=[{kind:'chest',tier:5,level:currentZ,x:player.x,y:player.y}]
          checkGroundAt(player.x,player.y);checkGroundAt(player.x,player.y)
          const item=player.inventory[0]
          check(player.inventory.length===1&&item.kind==='artifact'&&!item.identified&&
            (item.artifactSlot!=='trinket')===gear&&!player.equip.weapon&&!groundItems.length,
            'one unidentified artifact in selected category')
        }
      } finally {rng=old.rng;groundItems=old.groundItems;player.inventory=old.inventory;
        player.equip=old.equip;player.baseMf=old.baseMf}
    })()`))
  })
  it('respects configured chest boundaries and forage chances on percentage scales', () => {
    beginNewGame('Percentage Loot Tester')
    cy.window().then(win => {
      const result = win.eval(`(() => {
        const previous = {inventory: player.inventory, groundItems, rng, enemyTurn, npcTurn,
          autoEquip: maybeAutoEquipWeapon,
          tile: map[player.y][player.x], foragedTiles,
          multipliers: WORLD_GEN_CONFIG.environment.forageResultMultipliers, fxAnims, replayAnimationsDisabled}
        const chest = []
        const forage = []
        const cases = []
        const table=SpellScrolls.chestEntries(false)
        const consumables = table.filter(entry => itemDefinition(entry.result)?.category === 'supplies')
        for (const entry of consumables) {
          const index = table.indexOf(entry)
          const next = table[index + 1]?.result
          cases.push([entry.upTo - 1e-7, entry.result], [entry.upTo, next], [entry.upTo + 1e-7, next])
        }
        cases.push([100 - 1e-7, "spellScroll"])
        try {
          // The boundary test inspects chest rewards in the inventory. A Short Bow
          // otherwise auto-equips, leaving that inventory slot empty.
          maybeAutoEquipWeapon = () => false
          for (const [roll, expected] of cases) {
            player.inventory = []
            rng = () => roll / CHEST_LOOT_TABLE.scale
            groundItems = [{kind: 'chest', x: player.x, y: player.y, level: currentZ, tier: 1}]
            checkGroundAt(player.x, player.y)
            const item = player.inventory[0]
            chest.push({roll, expected, actual:item?.base === 'Short Bow' ? 'shortBow' : SpellScrolls.isKind(item?.kind) ? 'spellScroll' : item?.kind})
          }
          enemyTurn = () => {}; npcTurn = () => {}
          map[player.y][player.x] = 'forest'
          groundItems = []
          const variants = [
            {berries:1,herb:1,mushroom:1},
            {berries:1,herb:2,mushroom:1.5},
            {berries:0.5,herb:0.6,mushroom:0.4}
          ]
          for (const weights of variants) {
            WORLD_GEN_CONFIG.environment.forageResultMultipliers = weights
            for (const oldRoll of [0,0.089999,0.09,0.169999,0.17,0.249999,0.25,0.999999]) {
              player.inventory = []; foragedTiles = new Set(); fxAnims = []; replayAnimationsDisabled = false
              let previousThreshold = 0, cumulative = 0, expected = 'nothing'
              for (const entry of [{upTo:0.09,result:'berries'},{upTo:0.17,result:'herb'},{upTo:0.25,result:'mushroom'}]) {
                cumulative += (entry.upTo-previousThreshold)*weights[entry.result]
                previousThreshold=entry.upTo
                if (oldRoll<cumulative) {expected=entry.result;break}
              }
              let draws = 0
              rng = () => {draws++;return oldRoll}
              tryForage()
              const brushwoodFound = oldRoll < 0.75
              forage.push((player.inventory.find(it=>it.kind!=='brushwood')?.kind || 'nothing') === expected && draws === 2 &&
                (player.inventory.find(it=>it.kind==='brushwood')?.count || 0) === Number(brushwoodFound) &&
                fxAnims.filter(effect => effect.ch === 'found!').length === Number(brushwoodFound || expected !== 'nothing') &&
                fxAnims.filter(effect => effect.ch === 'found!').every(effect =>
                  effect.duration === FORAGE_FOUND_ANIM_MS && effect.duration > 650 && effect.label))
            }
          }
          return {chest,forage,chestScale:CHEST_LOOT_TABLE.scale,forageScale:FORAGE_TABLE.scale,
            scrollResult:CHEST_LOOT_TABLE.table.find(e=>e.result==='scrollOfInvisibility')?.result}
        } finally {
          player.inventory=previous.inventory;groundItems=previous.groundItems;rng=previous.rng
          maybeAutoEquipWeapon=previous.autoEquip
          enemyTurn=previous.enemyTurn;npcTurn=previous.npcTurn
          map[player.y][player.x]=previous.tile;foragedTiles=previous.foragedTiles
          WORLD_GEN_CONFIG.environment.forageResultMultipliers=previous.multipliers
          fxAnims=previous.fxAnims; replayAnimationsDisabled=previous.replayAnimationsDisabled
        }
      })()`)
      expect(result.chestScale).to.equal(100)
      expect(result.forageScale).to.equal(100)
      expect(result.scrollResult).to.equal('scrollOfInvisibility')
      expect(result.chest, 'configured chest boundaries').to.have.length(34)
      for (const {roll, expected, actual} of result.chest) {
        expect(actual, 'chest roll ' + roll).to.equal(expected)
      }
      expect(result.forage.every(Boolean), 'normal and trait-adjusted forage results and found feedback preserved').to.equal(true)
    })
  })

  it('keeps ground pickups and all consumable chest outcomes on the catalog path', () => {
    beginNewGame('Catalog Loot Tester')
    cy.window().then(win => {
      const result = win.eval(`(() => {
        const previous = {inventory: player.inventory, groundItems, rng}
        let draws = 0
        try {
          player.inventory = []
          const chestKinds = []
          for (const kind of ['potion','scrollOfInvisibility','speedpotion','idscroll']) {
            const roll=SpellScrolls.chestEntries(false).find(entry=>entry.result===kind).upTo-.01
            rng = () => { draws++; return roll / 100 }
            groundItems = [{kind: 'chest', x: player.x, y: player.y, level: currentZ, tier: 1}]
            checkGroundAt(player.x, player.y)
            chestKinds.push(player.inventory.at(-1).kind)
          }
          player.inventory = []
          groundItems = ['potion', 'scrollOfInvisibility', 'speedpotion', 'idscroll',
            'homecomingscroll'].map(kind =>
            ({kind, x: player.x, y: player.y, level: currentZ}))
          checkGroundAt(player.x, player.y)
          return {chestKinds, draws, groundKinds: player.inventory.map(it => it.kind).sort(),
            names: player.inventory.map(it => it.name).sort(), remainingGround: groundItems.length}
        } finally {
          player.inventory = previous.inventory; groundItems = previous.groundItems; rng = previous.rng
        }
      })()`)
      // One artifact roll, then the normal table and two independent bonuses per chest.
      expect(result).to.deep.equal({chestKinds: ['potion', 'scrollOfInvisibility', 'speedpotion', 'idscroll'], draws: 16,
        groundKinds: ['homecomingscroll', 'idscroll', 'potion', 'scrollOfInvisibility', 'speedpotion'],
        names: ['Life Potion', 'Potion of Speed', 'Scroll of Homecoming',
          'Scroll of Identification', 'Scroll of Invisibility'], remainingGround: 0})
    })
  })

  it('reads catalog spell scrolls, preserves a queued Rush in saves and reveals the spell description', () => {
    beginNewGame('Spell Scroll Tester')
    cy.window().then(win => win.eval(`(() => {
      player.inventory=[]
      addInventoryItem('scrollOfRush',{count:2})
      addInventoryItem('scrollOfDestinysChosen')
      ArtifactWayfaring.startCooldown('rush')
      addInventoryItem('scrollOfFarsight')
      ArtifactWayfaring.startCooldown('farsight')
      player.x=40;player.y=40;player.rootTurns=0
      enemies=[];npcs=[];groundItems=[];occupied=new Set()
      for (const x of [40,41,42]) {
        map[40][x]='grass'
        grasslandTrees.delete(keyXY(x,40))
      }
      toggleInv(true)
    })()`))
    cy.contains('#invList .invitem','Scroll of Farsight').contains('button',/^Read$/).should('be.enabled')
    cy.contains('#invList .invitem','Scroll of Rush').contains('button',/^Read$/).should('be.enabled')
    cy.contains('#invList .invitem','Scroll of Destiny').contains('button','?').click()
    cy.contains('#invList .invitem','Scroll of Destiny').find('.inventory-food-detail').should('not.exist')
    cy.get('#logpanel').should('contain.text','Read this scroll without spending a turn')
    cy.window().then(win => win.eval(`(async () => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const before=turnCount, expiry=player.wayfaring.cooldowns.rush
      check(await ITEM_ACTION_HANDLERS.wayfaringPower(0),'can select Rush during an artifact cooldown')
      check(ArtifactWayfaring.finishRush() && player.inventory[0].count===2 && turnCount===before,
        'cancelling does not spend a copy')
      check(await ITEM_ACTION_HANDLERS.wayfaringPower(0),'can select Rush again')
      loadGameFromObject(structuredClone(buildSaveObject()),{isReplayInit:true})
      check(ArtifactWayfaring.rushStep(1,0) && player.inventory[0].count===1,
        'the first step spends one copy after restoration')
      check(ArtifactWayfaring.rushStep(1,0) && player.inventory[0].count===1,
        'later steps do not spend another copy')
      check(ArtifactWayfaring.finishRush() && turnCount===before+1,'Rush ends after a single turn')
      check(player.wayfaring.cooldowns.rush===expiry,'Rush scroll leaves the artifact cooldown unchanged')
      const xp=player.omens.prophecyXp
      check(!await ITEM_ACTION_HANDLERS.omensPower(1),'no debuff leaves Destiny’s Chosen in the pack')
      player.rootTurns=2
      check(await ITEM_ACTION_HANDLERS.omensPower(1) && !player.rootTurns &&
        player.omens.prophecyXp===xp && turnCount===before+1 && player.inventory.length===2,
        'the scroll consumes only itself and clears the debuff immediately')
    })()`))
  })

  it('turns Homecoming into one bound return scroll and preserves its exact destination through a save', () => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.__wayfaringFixture=save
      return win.eval(`(async () => {
        const check=(ok,msg)=>{if(!ok)throw Error(msg)}
        loadGameFromObject(window.__wayfaringFixture,{isReplayInit:true})
        delete window.__wayfaringFixture
        replayRecording=false;replayAnimationsDisabled=true
        enemies=[];npcs=[];groundItems=[];occupied=new Set()
        currentZ=-1;currentCave=0;map=undergroundMap;undergroundDiscovered=undergroundDiscoveredL1
        player.x=40;player.y=40;map[40][40]='cavefloor';map[39][40]='cavefloor'
        surfaceDepartureTurn=turnCount;player.berserkTurns=0
        player.inventory=[createItem('homecomingscroll',{count:2})]
        const before=turnCount
        startReplayRecording()
        await ITEM_ACTION_HANDLERS.homecomingscroll(0)
        const scroll=player.inventory.find(i=>i.kind==='wayfaringscroll')
        check(currentZ===0&&player.inventory[0].count===1&&turnCount===before+1,'one Homecoming spent')
        check(scroll.destination.x===40&&scroll.destination.y===40&&scroll.destination.z===-1,'exact remembered coordinates')
        check(!canDropInventoryItem(scroll)&&itemSellValue(scroll)===0&&
          itemIconHTML(scroll).includes('wayfaringscroll.svg'),'bound scroll has its own icon and cannot be traded or dropped')
        const saved=JSON.parse(JSON.stringify(buildSaveObject()))
        loadGameFromObject(saved,{isReplayInit:true})
        const item=player.inventory.find(i=>i.kind==='wayfaringscroll')
        check(item.destination.levelKind==='chain'&&item.destination.caveIndex===0,'destination survives save/load')
        const index=player.inventory.indexOf(item),turn=turnCount
        undergroundMap[40][40]='cavewall'
        await ITEM_ACTION_HANDLERS.wayfaringscroll(index)
        check(turnCount===turn&&player.inventory.includes(item)&&currentZ===0,'obstruction never spends the scroll')
        undergroundMap[40][40]='cavefloor'
        await ITEM_ACTION_HANDLERS.wayfaringscroll(index)
        check(currentZ===-1&&player.x===40&&player.y===40&&map===undergroundMap,'exact tile restored')
        check(turnCount===turn+1&&!player.inventory.some(i=>i.kind==='wayfaringscroll'),'one-time return')
        check(replayData.actions.map(a=>a.action).join(',')==='homecomingscroll,wayfaringscroll','both successful readings recorded')
      })()`)
    }))
  })

  it('creates stacks and distinct inscriptions and sells Homecoming for 70g', () => {
    beginNewGame('Catalog Tester')
    cy.window().then(win => {
      const result = win.eval(`(() => {
        player.inventory = []
        addHerb(); addHerb(); addFishermanFish(); addPotato()
        addInventoryItem('tombstone', {inscription: 'First'})
        addInventoryItem('tombstone', {inscription: 'Second'})
        const herbs = player.inventory.find(it => it.kind === 'herb')
        const home = merchantStock.find(it => it.kind === 'homecomingscroll')
        const before = player.gold
        player.gold = 100
        buyItem(home)
        const bought = player.inventory.find(it => it.kind === 'homecomingscroll')
        const result = {herbs: herbs.count, fishName: player.inventory.find(it => it.kind === 'fish').name,
          inscriptions: player.inventory.filter(it => it.kind === 'tombstone').map(it => it.inscription),
          homePrice: home.merchantPrice, homeSell: itemSellValue(bought), gold: player.gold,
          homeCount: home.count, potatoValue: itemSellValue(player.inventory.find(it => it.kind === 'potato')),
          amberValue: itemSellValue(createItem('amber')), shellValue: itemSellValue(createItem('seashell'))}
        player.gold = before
        return result
      })()`)
      expect(result).to.deep.equal({herbs: 2, fishName: 'Fresh Fish', inscriptions: ['First', 'Second'],
        homePrice: 70, homeSell: 50, gold: 30, homeCount: 11, potatoValue: 0, amberValue: 20, shellValue: 10})
    })
    cy.window().then(win => win.eval(`(async () => {
      const check = (ok, msg) => { if (!ok) throw Error(msg) }
      const oldRecord = recordReplayAction
      const oldInventory = player.inventory, oldGold = player.gold
      const savedStock = merchantStock.map(it => ({...it}))
      const recorded = []
      try {
        recordReplayAction = action => recorded.push(action)
        player.inventory = []
        addInventoryItem('arrows', {count:26})
        check(itemDefinition('arrows').category === 'supplies' && isConsumableKind('arrows'),
          'arrows appear in Supplies rather than Other')
        player.gold = 0
        toggleTrade(true)
        const button = [...document.querySelectorAll('#tradeSellList .invitem')]
          .find(row => row.querySelector('.nm')?.textContent.includes('Arrows'))?.querySelector('button')
        check(!!button, 'arrows sell button is available')
        button.dispatchEvent(new MouseEvent('click', {bubbles:true, ctrlKey:true}))
        check(!player.inventory.some(it => it.kind === 'arrows') && player.gold === 26,
          'Ctrl+Sell sells the full arrow stack for the per-unit value')
        const soldStock=merchantStock.find(it => it.kind === 'arrows' && it.merchantSold)
        check(!!soldStock && soldStock.count === 26,
          'sold arrows are separate from the normal unlimited merchant bundles')
        check(soldStock.replayId === 'merchant_sold_arrows_Arrows',
          'sold stack uses an identity reproducible during replay playback')
        check([...document.querySelectorAll('#tradeBuyList .nm')].some(el =>
          el.textContent.includes('↩️') && el.textContent.includes('Arrows')),
          'player-sold stock has a visible buyback arrow')
        // Merchant and player columns must stay visible together while their filters
        // operate independently, including sold-back supply stock.
        player.inventory.push(createItem('arrows', {count:1}), createItem('amber'))
        renderTrade()
        setTradeFilter('buy', 'supplies')
        const supplyCount = merchantStock.filter(it => it.count !== 0 && tradeItemMatchesFilter(it, 'supplies')).length
        check(document.querySelectorAll('#tradeBuyList .invitem button').length === supplyCount && supplyCount > 0,
          'merchant supplies filter includes only supplies')
        check([...document.querySelectorAll('#tradeSellList .nm')].some(el => el.textContent.includes('Arrows')) &&
          [...document.querySelectorAll('#tradeSellList .nm')].some(el => el.textContent.includes('Amber')),
          'filtering merchant stock leaves player inventory untouched')
        setTradeFilter('sell', 'other')
        check(document.querySelector('#tradeSellFilters [data-trade-filter="other"]').getAttribute('aria-pressed') === 'true' &&
          [...document.querySelectorAll('#tradeSellList .nm')].some(el => el.textContent.includes('Amber')) &&
          ![...document.querySelectorAll('#tradeSellList .nm')].some(el => el.textContent.includes('Arrows')),
          'player Other category hides supplies independently of merchant filter')
        check(document.querySelectorAll('#tradeBuyList .invitem button').length === supplyCount,
          'changing player category leaves merchant category selected')
        setTradeFilter('buy', 'weapon')
        const weaponCount = merchantStock.filter(it => it.count !== 0 && tradeItemMatchesFilter(it, 'weapon')).length
        check(document.querySelectorAll('#tradeBuyList .invitem button').length === weaponCount && weaponCount > 0,
          'merchant weapons filter shows only available weapon stock')
        check([...document.querySelectorAll('#tradeSellList .nm')].some(el => el.textContent.includes('Amber')),
          'changing merchant category leaves player Other category selected')
        setTradeFilter('buy', 'all')
        setTradeFilter('sell', 'all')
        player.inventory = []
        renderTrade()
        const action = recorded.at(-1)
        check(action.type === 'sell' && action.all === true,
          'bulk sale is identified in the replay action')
        player.inventory = [createItem('arrows', {count:26})]
        player.gold = 0
        await runReplayAction(action)
        check(!player.inventory.length && player.gold === 26,
          'replaying Ctrl+Sell sells the same quantity')
        player.inventory = [createItem('arrows', {count:3})]
        player.gold = 0
        sellItem(0)
        check(player.inventory[0]?.count === 2 && player.gold === 1,
          'ordinary Sell continues to sell one unit')
        check(merchantStock.find(it => it.kind === 'arrows' && it.merchantSold)?.count === 53,
          'sold stack consolidates actual sales, including the replayed sale')
        const saved = buildSaveObject()
        check(saved.merchantStock.some(it => it.kind === 'arrows' && it.merchantSold),
          'sold-item bookmark is serialized with stock')
      } finally {
        recordReplayAction = oldRecord
        player.inventory = oldInventory
        player.gold = oldGold
        merchantStock = savedStock
        toggleTrade(false)
      }
    })()`))
  })

  it('keeps trade tabs independently highlighted and extends the mobile trade view over the log', () => {
    cy.viewport(1440, 900)
    beginNewGame('Trade Categories Tester')
    cy.window().then(win => win.eval(`
      player.inventory = [createItem('arrows', {count:4}), createItem('amber'), createItem('flint')]
      toggleTrade(true)
    `))
    cy.get('#tradePanel').should('have.attr', 'data-trade-mode', 'merchant')
    cy.get('#tradeBuyFilters').should('be.visible')
    cy.get('#tradeSellFilters').should('be.visible')
    cy.get('#tradePanel [data-trade-col="buy"]').should('be.visible')
    cy.get('#tradePanel [data-trade-col="sell"]').should('be.visible')
    // The desktop trade panel uses the available viewport height below the HUD.
    // Its independent scroll areas must not hide the Close button.
    cy.window().then(win => {
      const panel = win.document.getElementById('tradePanel')
      const buyList = win.document.getElementById('tradeBuyList')
      const sellList = win.document.getElementById('tradeSellList')
      const close = win.document.getElementById('btnTradeCloseDesktop')
      const panelRect = panel.getBoundingClientRect()
      expect(panelRect.bottom, 'trade occupies the desktop space down to the viewport edge')
        .to.be.closeTo(win.innerHeight - 8, 2)
      expect(panelRect.height, 'trade grows taller on a large desktop viewport')
        .to.be.greaterThan(500)
      for (const list of [buyList, sellList]) {
        expect(win.getComputedStyle(list).overflowY, 'only item lists scroll').to.eq('auto')
        expect(list.getBoundingClientRect().top, 'item list starts below the desktop close control')
          .to.be.greaterThan(close.getBoundingClientRect().bottom)
        expect(list.getBoundingClientRect().bottom, 'item list stays within the panel')
          .to.be.at.most(panelRect.bottom)
      }
      expect(close.getBoundingClientRect().bottom, 'Close stays in view')
        .to.be.lessThan(win.innerHeight)
    })
    // The desktop dialog must not jump vertically when either list shrinks.
    let initialTradeTop
    cy.window().then(win => {
      const panelTop = win.document.getElementById('tradePanel').getBoundingClientRect().top
      const hudBottom = win.document.getElementById('hud').getBoundingClientRect().bottom
      expect(panelTop, 'trade starts immediately below the desktop HUD').to.be.closeTo(hudBottom + 8, 2)
      initialTradeTop = panelTop
    })
    cy.get('#tradeBuyFilters [data-trade-filter="supplies"]').click()
    cy.get('#tradePanel').should($panel => {
      expect($panel[0].getBoundingClientRect().top, 'trade does not jump when merchant filter changes')
        .to.be.closeTo(initialTradeTop, 1)
    })
    cy.get('#tradeBuyFilters [data-trade-filter="supplies"]').should('have.attr', 'aria-pressed', 'true').and('have.class', 'active')
    cy.get('#tradeBuyFilters .inv-tab.active').should('have.length', 1)
    cy.get('#tradeSellFilters .inv-tab.active').should('have.length', 1)
    cy.get('#invOverlay .inv-tab.active').should('have.length', 1)
    cy.get('#tradeSellFilters [data-trade-filter="all"]').should('have.attr', 'aria-pressed', 'true').and('have.class', 'active')
    cy.get('#tradeSellList').should('contain.text', 'Amber').and('contain.text', 'Arrows')
    cy.get('#tradeSellFilters .trade-other-label').should('be.visible').click()
    cy.get('#tradeSellList').should('contain.text', 'Amber').and('not.contain.text', 'Arrows')
    cy.get('#tradeBuyFilters .inv-tab.active').should('have.length', 1)
    cy.get('#tradeSellFilters .inv-tab.active').should('have.length', 1)
    cy.get('#tradeSellFilters [data-trade-filter="other"]').should('have.class', 'active')
    cy.get('#tradeBuyFilters [data-trade-filter="supplies"]').should('have.attr', 'aria-pressed', 'true').and('have.class', 'active')
    cy.get('#tradePanel').should($panel => {
      expect($panel[0].getBoundingClientRect().top, 'trade does not jump when player filter changes')
        .to.be.closeTo(initialTradeTop, 1)
    })
    cy.get('#tradePanel [data-trade-col="buy"]').should('be.visible')
    cy.get('#tradePanel [data-trade-col="sell"]').should('be.visible')
    cy.viewport(390, 900)
    cy.get('#tradeBuyFilters').should('be.visible')
    cy.get('#tradeBuyFilters [data-trade-filter="artifact"]').click()
    cy.get('#tradeBuyFilters [data-trade-filter="artifact"]').should('have.class', 'active')
    cy.get('#tradeSellFilters').should('be.visible')
    cy.get('#tradePanel [data-trade-col="buy"]').should('be.visible')
    cy.get('#tradePanel [data-trade-col="sell"]').should('be.visible')
    cy.viewport(320, 800)
    for (const id of ['tradeBuyFilters', 'tradeSellFilters']) {
      cy.get(`#${id} .trade-other-label`).should('not.be.visible')
      cy.get(`#${id} .trade-other-emoji`).should('be.visible').and('have.text', '🧺').click()
      cy.get(`#${id} [data-trade-filter="other"]`).should('have.attr', 'aria-pressed', 'true')
    }
    cy.get('#tradeBuyList').should('contain.text', 'Flint Stone')
    cy.get('#tradeSellList').should('not.contain.text', 'Arrows')
    cy.contains('#tradeSellList .invitem', 'Flint Stone').contains('button', 'Sell for 50g').click()
    cy.get('#tradeSellList').should('not.contain.text', 'Flint Stone')
    cy.get('#tradeBuyFilters [data-trade-filter="all"]').should('contain.text', '♾️')
    cy.window().then(win => {
      const suppliesApple=win.document.querySelector('#invTabs [data-tab="supplies"] .inv-tab-apple')
      expect(parseFloat(win.getComputedStyle(suppliesApple).fontSize), 'mobile Supplies apple size').to.be.at.most(15)
      for (const id of ['tradeBuyFilters','tradeSellFilters']) {
        const row=win.document.getElementById(id)
        const tabs=[...row.querySelectorAll('button')].filter(tab=>win.getComputedStyle(tab).display!=='none')
        const bounds=tabs.map(tab=>tab.getBoundingClientRect())
        expect(Math.max(...bounds.map(r=>r.bottom))-Math.min(...bounds.map(r=>r.top)),
          id+' all mobile trade tabs fit one row').to.be.lessThan(35)
        expect(Math.max(...bounds.map(r=>r.right)), id+' tabs fit column').to.be.at.most(row.getBoundingClientRect().right+1)
      }
    })
    cy.viewport(390, 900)
    // cy.viewport changes the size, not pointer type. Only assert mobile
    // stacking and Close placement when a coarse pointer is really present.
    cy.window().then(win => {
      if (!win.matchMedia('(pointer: coarse)').matches) return
      const overlay = win.document.getElementById('tradeOverlay')
      const log = win.document.getElementById('logpanel')
      const close = overlay.querySelector('.closehint')
      expect(Number(win.getComputedStyle(overlay).zIndex)).to.be.greaterThan(Number(win.getComputedStyle(log).zIndex))
      expect(Math.round(close.getBoundingClientRect().bottom)).to.be.closeTo(win.innerHeight, 1)
    })
    // Herbalist services now live in her dialogue, not in the trade overlay.
    cy.window().then(win => win.eval(`
      toggleTrade(false)
      { const herbalist = npcs.find(n => n.name === 'Herbalist')
        player.x = herbalist.x + 1; player.y = herbalist.y
        openNpcMenu(herbalist) }
    `))
    cy.get('#npcOverlay').should('have.class', 'show')
    cy.get('#npcPanel').should('have.attr', 'data-npc', 'Herbalist')
    cy.get('#npcChoices [data-action="buyPotion"]').should('be.visible')
    cy.get('#tradeOverlay').should('not.have.class', 'show')

    // The Fisherman still uses the shared trade overlay for fish sales.
    cy.window().then(win => win.eval(`
      closeNpcMenu()
      serviceNpc = {name:FISHERMAN_NAME}
      toggleTrade(true)
    `))
    cy.get('#tradePanel').should('have.attr', 'data-trade-mode', 'services')
    cy.get('#tradeOverlay').should('have.attr', 'data-trade-mode', 'services')
    cy.get('#tradeBuyList').should('contain.text', 'Buy Fish (5g)')
    cy.window().then(win => {
      if (!win.matchMedia('(pointer: coarse)').matches) return
      const overlay = win.document.getElementById('tradeOverlay')
      const log = win.document.getElementById('logpanel')
      const close = overlay.querySelector('.closehint')
      const logTop = log.getBoundingClientRect().top
      expect(overlay.getBoundingClientRect().bottom, 'service panel ends above the log')
        .to.be.closeTo(logTop, 2)
      expect(close.getBoundingClientRect().bottom, 'service Close button remains above the log')
        .to.be.closeTo(logTop, 2)
    })
    cy.window().then(win => win.eval('toggleTrade(false); serviceNpc = null'))
  })

  for (const width of [1440, 390]) {
    it(`keeps supply and quest buttons working at ${width}px`, () => {
      // Character creation is setup; the width under test applies to inventory.
      cy.viewport(1440, 900)
      beginNewGame('Catalog UI Tester')
      cy.viewport(width, 900)
      cy.window().then(win => win.eval(`
        player.inventory = []
        addHerb(); addPotato(); addIdScroll(); addInventoryItem('amber')
        addInventoryItem('blackkey'); addInventoryItem('treasurecasket'); addInventoryItem('shovel')
        addInventoryItem('wheelbarrow'); addInventoryItem('bigbell')
        addInventoryItem('potion'); addInventoryItem('arrows',{count:5})
        player.hp = playerMaxHp() - 50
        invTab = 'all'; toggleInv(true)
      `))
      cy.window().then(win => win.eval(`(() => {
        setInvTab('supplies')
        const rows = [...document.querySelectorAll('#invList .invitem')]
        if (!rows[0]?.textContent.includes('Life Potion')) throw Error('Life Potion must be first in Supplies')
        if (rows.slice(1).some(row => row.textContent.includes('Life Potion')))
          throw Error('the Life Potion stack must lead Supplies')
        if (!rows.some(row => row.textContent.includes('Arrows')) ||
            !rows.some(row => row.textContent.includes('Potato')))
          throw Error('other supplies still appear below the Life Potion')
        setInvTab('all')
      })()`))
      cy.get('#statGrid .lbl').then($labels => {
        const labels=[...$labels].map(label=>label.textContent)
        expect(labels,'the character sheet labels the current XP bar simply as XP').to.include('✨ XP')
        expect(labels).not.to.include('✨ XP to Next Level')
      })
      cy.get('#invList .invitem').contains('Potato').parent().find('button').should('have.text', 'Drop')
      cy.get('#invList .invitem').contains('Scroll of Identification').parent().find('button').should('have.text', 'Drop')
      cy.get('#invList .invitem').contains('Amber').parent().find('button').should('have.text', 'Drop')
      cy.get('#invList .invitem').contains('Amber').parent().should($row => {
        const drop=$row[0].querySelector('.inventory-drop-btn')
        const name=$row[0].querySelector('.nm')
        expect(name.getBoundingClientRect().right, 'Drop stays after the item name')
          .to.be.at.most(drop.getBoundingClientRect().left)
      })
      cy.get('#invList').should($list => {
        const rows = [...$list[0].querySelectorAll('.invitem')]
        for (const row of rows) {
          const buttons = [...row.querySelectorAll('.inventory-actions button')]
          if (!buttons.length) continue
          const right = Math.max(...buttons.map(button => button.getBoundingClientRect().right))
          const style = getComputedStyle(row)
          const expected = row.getBoundingClientRect().right - parseFloat(style.paddingRight)
          expect(Math.abs(right - expected), 'action group reaches the right edge').to.be.lessThan(1)
        }
        for (const row of rows) {
          const buttons = [...row.querySelectorAll('.inventory-actions button')]
            .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
          for (let i = 1; i < buttons.length; i++) {
            expect(buttons[i].getBoundingClientRect().left - buttons[i - 1].getBoundingClientRect().right,
              'adjacent inventory actions have a gap').to.be.at.least(5)
          }
        }
      })
      cy.get('#invList .invitem').contains('Shovel').parent().contains('button', 'Dig').should('exist')
      cy.get('#invList .invitem').contains('Old Rotten Casket').parent().contains('button', 'Open').should('exist')
      cy.get('#invList .invitem').contains('Wheelbarrow').parent().contains('button', 'Drop').should('not.exist')
      cy.get('#invList .invitem').contains('Brass Bell').parent().contains('button', 'Drop').should('not.exist')
      cy.get('#invOverlay .panelbox').should($panel => {
        expect($panel[0].clientWidth, 'dialog width independent of canvas').to.be.greaterThan(300)
      })
      cy.get('#invList').should($list => {
        expect($list[0].scrollWidth, 'inventory needs no horizontal scrolling').to.be.at.most($list[0].clientWidth)
      })
      let turn
      cy.window().then(win => { turn = win.eval('turnCount') })
      cy.get('#invList .invitem').contains('Black Key').parent().contains('button', 'Equip').click()
      cy.get('#invList .invitem').contains('Black Key').parent().contains('button', 'Unequip').should('be.visible')
      cy.window().then(win => {
        expect(win.eval("player.inventory.some(it => it.kind === 'blackkey')")).to.equal(true)
        expect(win.eval('turnCount')).to.equal(turn)
      })
      cy.get('#invList .invitem').contains('Healing Herb').parent().contains('button', 'Eat').click()
      cy.window().then(win => {
        expect(win.eval("player.inventory.some(it => it.kind === 'herb')")).to.equal(false)
        expect(win.eval('turnCount')).to.equal(turn + 1)
      })
      cy.get('#invList .invitem').contains('Old Rotten Casket').parent().contains('button', 'Open').click()
      cy.window().then(win => {
        expect(win.eval("player.inventory.some(it => it.kind === 'treasurecasket')")).to.equal(false)
        expect(win.eval("player.inventory.filter(it => it.kind === 'blackkey').length")).to.equal(2)
      })
    })
  }

  it('drops and retrieves stacked and unique items with stable save and replay state', () => {
    beginNewGame('Drop Item Tester')
    cy.window().then(win => win.eval(`(async()=>{
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=true
      enemies=[];npcs=[];occupied=new Set();groundItems=[]
      currentZ=0;currentCave=-1;map=surfaceMap
      map[player.y][player.x]='grass'
      player.inventory=[createItem('amber',{count:3})]
      player.equip.blackkey=null
      startReplayRecording()
      const startTurn=turnCount
      dropInventoryItem(0);dropInventoryItem(0)
      check(player.inventory[0].count===1&&groundItems.length===1&&
        groundItems[0].kind==='droppeditem'&&groundItems[0].item.count===2,
        'two amber units merge into one recoverable floor stack')
      const groundSave=JSON.parse(JSON.stringify(buildSaveObject()))
      check(groundSave.groundItems[0].item.count===2,'save includes the floor stack')
      lootSkeletonOrForage()
      check(player.inventory[0].count===3&&groundItems.length===0&&turnCount===startTurn+3,
        'foraging recovers the whole stack and consumes one turn')
      const recorded=JSON.parse(JSON.stringify(replayData))
      check(recorded.actions.map(a=>a.action||a.type).join(',')==='dropItem,dropItem,forage',
        'drop and pickup record their deterministic item actions')
      loadGameFromObject(groundSave,{isReplayInit:true})
      check(groundItems.length===1&&groundItems[0].item.count===2,
        'loading restores the dropped stack on the same tile')
      lootSkeletonOrForage()
      check(player.inventory[0].count===3&&groundItems.length===0,
        'foraging still works after loading the save')
      loadGameFromObject(recorded.initialState,{isReplayInit:true})
      replayRecording=false;replayPlaying=true;replaySimulationMode=true
      activeReplay=recorded;replayRngIndex=0
      try {
        for(const action of recorded.actions)await runReplayAction(action)
        check(player.inventory[0].count===3&&groundItems.length===0,
          'replay reproduces the drop-and-pickup result')
        check(replayRngIndex===recorded.rng.length,'dropping consumes no replay RNG')
      }finally{replayPlaying=false;replaySimulationMode=false;activeReplay=null}

      const artifact={kind:'artifact',name:'Unknown heirloom',noun:'Dagger',artifactSlot:'weapon',
        tier:3,identified:false,atk:6,curse:{everyTurns:8,types:['hp']},curseTimer:3}
      player.inventory=[artifact];groundItems=[]
      dropInventoryItem(0)
      check(groundItems[0].item.curseTimer===3 && !groundItems[0].item.identified &&
        groundItems[0].item.atk===6,'unidentified artifact properties survive dropping')
      const artSaved=JSON.parse(JSON.stringify(buildSaveObject()))
      loadGameFromObject(artSaved,{isReplayInit:true})
      lootSkeletonOrForage()
      check(player.inventory[0].kind==='artifact' && player.inventory[0].curseTimer===3 &&
        !player.inventory[0].identified,'unique artifact is restored intact')
      player.inventory=[createItem('blackkey')];groundItems=[]
      player.equip.blackkey=player.inventory[0]
      dropInventoryItem(0)
      check(player.equip.blackkey===null && groundItems[0].item.kind==='blackkey',
        'dropping the worn Black Key automatically unequips it')
      lootSkeletonOrForage()
      check(player.inventory[0].kind==='blackkey' && !player.equip.blackkey,
        'recovered Black Key remains available but unequipped')

      player.inventory=[createItem('blackkey'),createItem('blackkey')];groundItems=[]
      player.equip.blackkey=player.inventory[0]
      const keySave=JSON.parse(JSON.stringify(buildSaveObject()))
      loadGameFromObject(keySave,{isReplayInit:true})
      check(player.equip.blackkey===player.inventory[0],
        'save restores the worn Black Key as its inventory instance')
      dropInventoryItem(1)
      check(player.equip.blackkey===player.inventory[0] &&
        groundItems[0].item.kind==='blackkey',
        'dropping a different Black Key does not unequip the worn one')

      player.inventory=[createItem('wheelbarrow'),createItem('bigbell')]
      groundItems=[]
      const beforeBlocked=turnCount
      dropInventoryItem(0);dropInventoryItem(1)
      check(turnCount===beforeBlocked&&groundItems.length===0,
        'wheelbarrow and bell are the only prohibited item kinds')
    })()`))
  })

  it('clamps Healing Herb healing to 20-50 HP before the Wyrdling bonus', () => {
    beginNewGame('Herb Bounds Tester')
    cy.window().then(win => {
      const results = win.eval(`(() => {
        const originalRace=player.race, originalMaxHp=player.maxHp
        const run = (race,maxHp) => { player.race=race; player.maxHp=maxHp; return healingHerbAmount() }
        try {
          return {
            low:run('human',40), high:run('human',400),
            wyrdLow:run('wyrdling',40), wyrdHigh:run('wyrdling',400)
          }
        } finally { player.race=originalRace; player.maxHp=originalMaxHp }
      })()`)
      expect(results).to.deep.equal({low:20, high:50, wyrdLow:25, wyrdHigh:63})
    })
  })

  it('brews only affordable whole potions across herb stacks without turns or RNG', () => {
    // Brewing needs the loaded item catalog, not a randomly generated world.
    // Keep world generation out of this unit-like E2E case: failed procedural
    // generation must be diagnosed by the dedicated worldgen tests instead.
    cy.visit('/')
    cy.get('#raceOverlay .panelbox').should('be.visible')
    cy.get('#loadingOverlay').should('not.be.visible')
    cy.window().then(win => {
      const results = win.eval(`(() => {
        const cases = [
          {stacks:[7], gold:30, all:true, potions:2, herbs:1, leftGold:10},
          {stacks:[8], gold:10, all:true, potions:1, herbs:5, leftGold:0},
          {stacks:[2], gold:100, all:true, potions:0, herbs:2, leftGold:100},
          {stacks:[3], gold:9, all:true, potions:0, herbs:3, leftGold:9},
          {stacks:[2,4,1], gold:20, all:true, potions:2, herbs:1, leftGold:0},
          {stacks:[6], gold:20, all:false, potions:1, herbs:3, leftGold:10}
        ]
        const count = kind => player.inventory.filter(i => i.kind === kind).reduce((s,i) => s+(i.count || 1),0)
        return cases.map(c => {
          player.inventory = c.stacks.map(count => createItem('herb', {count}))
          player.gold = c.gold
          const turns = turnCount, state = rngState
          makeHerbalistPotion(c.all)
          return count('potion') === c.potions && count('herb') === c.herbs &&
            player.gold === c.leftGold && turns === turnCount && state === rngState
        })
      })()`)
      expect(results).to.deep.equal([true,true,true,true,true,true])
    })
  })
})
