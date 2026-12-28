describe('Exact current-save state restoration', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => {
      cy.window().then(win => {
        expect(save.version, 'shared test fixture matches the current save format').to.equal(win.VAGABOND_SAVE_VERSION)
        win.__npcRestoreFixture=save
        win.eval('loadGameFromObject(window.__npcRestoreFixture,{isReplayInit:true})')
        delete win.__npcRestoreFixture
      })
    })
  })

  it('blocks local AI on mobile even when WebGPU is available', () => {
    cy.window().then(win => {
      const stub = cy.stub(win, 'matchMedia').callsFake(() => ({matches:true}))
      try {
        expect(win.eval("LocalAI.generate('test', {}, () => { throw Error('unexpected progress') }, () => { throw Error('unexpected reply') })")).to.equal(false)
      } finally { stub.restore() }
    })
  })

  it('preserves valid empty NPC lists and RNG through save and replay restoration', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      replayRecording=false;replayPlaying=false;npcs=[]
      const snapshot=JSON.parse(JSON.stringify(buildSaveObject()))
      const oldSpawn=spawnNpcs
      try {
        spawnNpcs=()=>{throw Error('load attempted to generate replacement NPCs')}
        for(const opts of [{},{isReplayInit:true},{isReplayRestore:true}]) {
          npcs=[{name:'Unwanted NPC',x:0,y:0}]
          loadGameFromObject(snapshot,opts)
          check(npcs.length===0,'empty saved NPC list retained')
          check(rngState===snapshot.rngState,'NPC restoration does not consume RNG')
          check(buildSaveObject().npcs.length===0,'empty state survives resaving')
        }
      } finally {spawnNpcs=oldSpawn}
    })()`))
  })

  it('shows a seeded traveller portrait and preserves the greeting and route across saves', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      raceOpen=false;currentZ=0;map=surfaceMap;replayRecording=false;replayPlaying=false;replaySimulationMode=false
      rngState=12345;rebuildActiveLevelOccupancy()
      check(WanderingTravellers.spawn(),'travellers spawn on the fixture surface')
      const baseline=WanderingTravellers.serializeRegions()
      check(baseline.regions.length===9,'nine clearance regions')
      const tracked=new Map(baseline.population)
      check(enemies.filter(e=>enemyWanderMode(e)==='far').every(e=>!tracked.has(e.id)),'far wanderers excluded')
      const entry=baseline.population[0]
      if(entry){
        const [id,region]=entry
        WanderingTravellers.recordDeath({id,x:MAP_W-1,y:MAP_H-1},true)
        WanderingTravellers.recordDeath({id},true)
        check(WanderingTravellers.serializeRegions().regions[region].killed===1,'original region credited exactly once')
        WanderingTravellers.restoreRegions(baseline)
      }
      const n=npcs.find(n=>n.traveller),seed=n.portraitSeed
      check(n.traits.length>=3&&n.traits.length<=6&&new Set(n.traits).size===n.traits.length,'unique personality traits')
      check(WanderingTravellers.homeland(n),'fixed homeland exists')
      for(const cfg of [...MERCHANT_STOCK_CONFIG.camping,...MERCHANT_STOCK_CONFIG.finiteItems,...Object.values(MERCHANT_STOCK_CONFIG.scrolls)])
        check(itemBaseValue(createItem(cfg.kind))===(cfg.price??cfg.merchantPrice),'catalog matches village price '+cfg.kind)
      for(const cfg of MERCHANT_STOCK_CONFIG.fixedItems)
        check(WEAPONS.find(w=>w.name===cfg.base).baseValue===cfg.merchantPrice,'fixed gear catalog price '+cfg.base)
      check(travellerCatalogValue(createItem('potion'))===100,'life potion price')
      check(travellerCatalogValue(createItem('pickaxe'))===800,'pickaxe price')
      for(const kind of ['amber','quartz','amethyst','topaz','aquamarine','emerald','sapphire','ruby']) {
        const gem=createItem(kind)
        check(travellerCatalogValue(gem)===4*itemSellValue(gem),'gem price '+kind)
      }
      const beforeStockRng=rngState
      for (let seed=0;seed<128;seed++) {
        const roll=((Math.imul(Math.imul(seed ^ 0x51ed270b,0x85ebca6b),1664525)+1013904223)>>>0)/4294967296*100
        for (const regional of [false,true]) {
          const limits=regional?[5,25,60,90,100]:[15,45,80,95,100]
          const expected=['poor','modest','average','wealthy','rich'][limits.findIndex(limit=>roll<=limit)]
          const stock=WanderingTravellers.generateStock(seed,regional)
          check(stock.wealth===expected,'merchant wealth follows its spawn distribution')
          check(JSON.stringify(stock)===JSON.stringify(WanderingTravellers.generateStock(seed,regional)),
            'merchant stock remains deterministic for both distributions')
        }
      }
      for(let seed=0;seed<128;seed++) {
        const a=WanderingTravellers.generateStock(seed), b=WanderingTravellers.generateStock(seed)
        check(JSON.stringify(a)===JSON.stringify(b),'stock is deterministic per identity')
        const artifactCost=a.stock.filter(it=>it.kind==='artifact').reduce((sum,it)=>sum+itemBaseValue(it),0)
        const identificationCost=a.stock.filter(it=>it.kind==='idscroll').reduce((sum,it)=>sum+travellerStockCost(it)*(it.count??1),0)
        const ordinaryCost=a.stock.filter(it=>it.kind!=='artifact'&&it.kind!=='idscroll').reduce((sum,it)=>sum+travellerStockCost(it)*(it.count??1),0)
        check(identificationCost<=a.stockBudget&&identificationCost<=100,'identification reserved at most once')
        check(a.stock.length>0&&ordinaryCost<=Math.max(0,a.stockBudget-identificationCost-artifactCost),'ordinary stock fits remaining budget')
        for(const slot of ['weapon','armor','shield'])check(a.stock.filter(it=>it.kind===slot||it.artifactSlot===slot).length<=2,'gear cap '+slot)
        check(a.stock.filter(it=>it.rangedAtk).length<=1,'bow cap')
        check(a.stock.filter(it=>it.kind==='artifact').length<=1&&a.stock.filter(it=>it.kind==='artifact').every(it=>!it.identified),'unidentified artifact cap')
        check(a.stock.filter(it=>isScrollKind(it.kind)).reduce((sum,it)=>sum+(it.count??1),0)<=2,'scroll cap')
        check(a.stock.every(it=>!it.unlimitedStock),'finite stock only')
        check(a.stock.filter(it=>it.kind==='pickaxe').length<=1,'pickaxe cap')
        check(a.stock.filter(it=>it.kind==='arrows').every(it=>it.bundleSize===10&&it.count<=2),'finite arrow bundles')
      }
      check(rngState===beforeStockRng,'stock does not consume gameplay RNG')
      const initialStock=structuredClone(n.stock)
      n.stock.splice(0,1)
      check(n.stock.length===initialStock.length-1,'simulate depleted stock before save')

      player.x=n.travelPath[0].x;player.y=n.travelPath[0].y
      const turns=turnCount
      const direction=WanderingTravellers.escortOffer(n)
      const greeting=direction ? "I'm headed "+direction+". Will you see me safely through?" : 'A fellow traveller.'
      check(openNpcMenu(n),'traveller menu opens')
      check(newsHistory.at(-1).text===n.name+' says: '+greeting,'opening greeting is logged')
      const expectedOptions=direction ? 'greet,news,trade,acceptEscort' : 'greet,news,trade'
      check(npcMenuOptions(n).map(o=>o.id).join()===expectedOptions,'traveller options match escort availability')
      const portrait=document.getElementById('npcPortrait').src
      check(document.getElementById('npcPortrait').style.cssText===(()=>{const el=document.createElement('img');el.style.cssText=terrainPortraitStyle(n.x,n.y);return el.style.cssText})(),'traveller uses own terrain backdrop')
      check(npcMenuOptions({name:'Old Hunter'}).some(o=>o.id==='news'),'Share news is available')
      check(portrait.startsWith('data:image/png'),'procedural portrait is rendered')
      const portraitStyle=getComputedStyle(document.getElementById('npcPortrait'))
      check(portraitStyle.objectFit==='contain' && portraitStyle.objectPosition==='50% 100%','procedural portrait is bottom-aligned without cropping')
      selectNpcMenuOption('greet')
      check(document.getElementById('npcSpeech').textContent.includes('Safe travels'),'greeting is displayed')
      check(turnCount===turns&&n.talkFreezeTurns>0,'greeting is zero-turn and freezes movement')
      const originalTraits=activeWorldTraits, originalGenerate=LocalAI.generate, beforeNewsRng=rngState, beforeNewsFreeze=n.talkFreezeTurns
      const originalEnemies=enemies, newsStock=n.stock
      n.stock=[]
      try {
        activeWorldTraits=[]
        enemies=[]
        let prompt='', optionsSeen, topics=[]
        LocalAI.generate=(input,options,progress,done)=>{prompt=options.systemPrompt;optionsSeen=options;if(prompt.includes('Topic: '))topics.push(prompt.match(/Topic: (.+)\./)[1]);done('I once sold a fine cloak. An unfinished thought');return true}
        selectNpcMenuOption('news')
        check(prompt.includes(WanderingTravellers.homeland(n).name)&&n.traits.every(t=>prompt.includes(({'not altruistic':'self-interested','not dutiful':'neglectful of duties'}[t]||t))),'news uses fixed identity')
        check(!prompt.toLowerCase().includes('vagabond')&&!prompt.includes('back home'),'prompt omits game title and forced opening')
        check(prompt.includes('now far from that homeland')&&prompt.includes('only one small village')&&prompt.includes('wild beasts and monsters'),'merchant understands present location')
        check(prompt.includes('unexpectedly met another traveller')&&prompt.includes('encounter_terrain')&&prompt.includes('village_proximity'),'first news includes encounter context')
        check(prompt.includes('Avoid modern slang and expressions.'),'medieval speech instruction')
        check(prompt.includes('using you and your')&&prompt.includes('never invent their actions'),'direct speech instruction')
        check(newsHistory.at(-1).text===(n.name+' says: I once sold a fine cloak.'),'completed news is logged')
        check(prompt.includes('Personality:')&&prompt.includes('20–40 words')&&optionsSeen.temperature===.9,'news uses personality and concise speech')
        check(document.getElementById('npcSpeech').textContent==='I once sold a fine cloak.','news is displayed without incomplete sentence')
        selectNpcMenuOption('news')
        check(prompt.includes('I once sold a fine cloak.'),'previous story is supplied')
        check(prompt.includes('already spoken to this traveller')&&!prompt.includes('unexpectedly met another traveller'),'subsequent news does not repeat first encounter')
        check(topics[0]!==topics[1],'topics do not repeat immediately')
        check(!prompt.includes('current_lands_observations'),'normal world has no trait context')
        check(travellerNewsTopics.reduce((sum,[,weight])=>sum+weight,0)===100,'topic weights total 100')
        check(NpcDialogue.completeStory('A short tale. '+('word '.repeat(60))+'end.',60)==='A short tale.','word cap preserves whole sentences')
        activeWorldTraits=[{flavor_text:'The ground beneath these lands is riddled with narrow passages.',effects:[{param:'hidden_test_effect'}]},{flavor_text:null}]
        const originalRandom=Math.random
        try {
          travellerNews.delete(n);Math.random=()=>.55
          selectNpcMenuOption('news')
          check(prompt.includes('Topic: observations of these lands.')&&prompt.includes(activeWorldTraits[0].flavor_text)&&!prompt.includes('hidden_test_effect'),'local impressions use only flavor text')
          for(const [chance,expected] of [[.399,true],[.4,false]]) {
            for(const topicRoll of [.1,.55]) {
              travellerNews.delete(n);let rolls=[topicRoll,chance];Math.random=()=>rolls.shift()??.9
              selectNpcMenuOption('news')
              check(prompt.includes('visible_equipment')===expected&&prompt.includes('traveller_is_wealthy')===expected,'40% equipment context applies to all topics')
            }
          }
        } finally {Math.random=originalRandom}
        enemies=[{alive:true,level:0,x:n.x+6,y:n.y,aggro:3,baseName:'Wolf'}]
        selectNpcMenuOption('news')
        check(prompt.includes('Wolf')&&prompt.includes('for safety')&&!prompt.includes('Topic: '),'nearby hostile creature overrides ordinary news')
        check(prompt.includes('using you and your')&&prompt.includes('is nearby')&&!prompt.includes('within eight')&&prompt.includes('Avoid numbers'),'safety request uses direct speech without numeric distance')
        enemies[0].x=n.x+7
        selectNpcMenuOption('news')
        check(prompt.includes('Topic: ')&&!prompt.includes('Wolf')&&!prompt.includes('for safety'),'creature outside six tiles does not override news')
        enemies[0].x=n.x+1; enemies[0].level=-1
        selectNpcMenuOption('news')
        check(prompt.includes('Topic: ')&&!prompt.includes('for safety'),'creature on another level does not override news')
        enemies=[]
        selectNpcMenuOption('news')
        check(prompt.includes('Topic: ')&&!prompt.includes('for safety'),'empty surroundings do not supply a safety request')
        const artifact={kind:'artifact',noun:'Ring',name:'Secret artifact',identified:false}
        const scroll={kind:'idscroll',name:'Scroll of Identification',count:1}
        n.stock=[artifact,scroll,{kind:'herb',name:'Herb'}]
        travellerNews.delete(n)
        enemies=[{alive:true,level:0,x:n.x+6,y:n.y,aggro:3,baseName:'Wolf'}]
        selectNpcMenuOption('news')
        check(prompt.includes('Wolf')&&!prompt.includes('Unidentified Ring'),'danger overrides artifact advertising')
        enemies=[]
        selectNpcMenuOption('news')
        check(prompt.includes('Unidentified Ring')&&!prompt.includes('Secret artifact'),'artifact advertised without hidden identity')
        const savedRandom=Math.random
        try {
          Math.random=()=>.1
          selectNpcMenuOption('news')
          check(prompt.includes('Scroll of Identification')&&!prompt.includes('Unidentified Ring'),'scroll can be advertised after artifact')
          selectNpcMenuOption('news')
          check(prompt.includes('Topic: '),'advertisements do not repeat')
          travellerNews.delete(n);n.stock=[scroll];Math.random=()=>.9
          selectNpcMenuOption('news')
          check(prompt.includes('Topic: ')&&!prompt.includes('Scroll of Identification'),'scroll advertising is optional')
          n.stock=[];Math.random=()=>.1
          selectNpcMenuOption('news')
          check(prompt.includes('Topic: ')&&!prompt.includes('Scroll of Identification'),'removed stock is not advertised')
        } finally {Math.random=savedRandom}
        check(rngState===beforeNewsRng&&turnCount===turns&&n.talkFreezeTurns===beforeNewsFreeze,'news does not change gameplay')
      } finally { n.stock=newsStock; enemies=originalEnemies;LocalAI.generate=originalGenerate;activeWorldTraits=originalTraits;travellerNews.delete(n) }
      document.getElementById('btnNpcGoodbye').click()
      check(newsHistory.at(-1).text===(n.name+' says: Farewell, friend.'),'explicit farewell is logged')
      const hunter={name:'Old Hunter'}, savedMemory=snapshotNewsMemory()
      const savedMenuNpc=npcMenuNpc, savedMenuOpen=npcMenuOpen
      try {
        npcMenuNpc=hunter; npcMenuOpen=true
        resetNewsMemory()
        const report=text=>newsHistory.push({id:++newsSerial,text})
        report('Found a rare scroll.')
        let hunterPrompt='', hunterSystem='', calls=0
        LocalAI.generate=(input,options,progress,done)=>{hunterPrompt=input[1].content;hunterSystem=input[0].content;calls++;done('A fine find.');return true}
        shareNpcNews(hunter)
        shareNpcNews(hunter)
        check(calls===2&&hunterPrompt.includes('Found a rare scroll'),'hunter revisits old news')
        report('You hit a wolf.')
        shareNpcNews(hunter)
        check(calls===3&&hunterPrompt.includes('Found a rare scroll')&&!hunterPrompt.includes('hit a wolf'),'routine logs do not suppress old news')
        report('You have slain the Cobra!')
        report('You search through the undergrowth but find no food.')
        report('Your weapon is coated in venom.')
        shareNpcNews(hunter)
        check(hunterPrompt.includes('I slew the Cobra!')&&hunterPrompt.includes('My weapon is coated in venom.')&&!hunterPrompt.includes('find no food')&&!hunterSystem.includes('Cobra!'),'first-person reports separate from persona')
        const selected=NpcDialogue.selectNewsEnemies(['Rat','Cobra','Minotaur'],[{name:'Rat',strength:1},{name:'Cobra',strength:10},{name:'Minotaur',strength:100}])
        check(selected.join(',')==='Cobra,Minotaur','two strongest opponents selected')
        const memory=buildSaveObject().newsMemory
        check(memory.read['Old Hunter']>0&&memory.serial===newsSerial&&memory.history.some(e=>e.text==='You have slain the Cobra!'),'hunter memory serialized')
        check(memory.read['Other NPC']===undefined,'read cursor is per NPC')
        LocalAI.generate=()=>false
        report('Found a new scroll.')
        shareNpcNews(hunter)
        check(newsReadByNpc['Old Hunter']===memory.read['Old Hunter'],'failed generation preserves cursor')
      } finally {
        LocalAI.generate=originalGenerate; npcMenuNpc=savedMenuNpc; npcMenuOpen=savedMenuOpen
        restoreNewsMemory(savedMemory)
      }
      const snapshot=structuredClone(buildSaveObject()),route=JSON.stringify(n.travelPath)
      loadGameFromObject(snapshot,{isReplayInit:true})
      check(JSON.stringify(WanderingTravellers.serializeRegions())===JSON.stringify(snapshot.travellerRegions),'regional state survives replay restoration')
      const restored=npcs.find(candidate=>candidate.name===n.name && candidate.traveller && candidate.portraitSeed===seed)
      check(restored&&JSON.stringify(restored.travelPath)===route,'route survives replay restoration')
      check(restored.wealth===n.wealth&&restored.stockBudget===n.stockBudget,'wealth and budget survive restoration')
      check(JSON.stringify(restored.stock)===JSON.stringify(initialStock.slice(1)),'depleted stock survives replay restoration without restock')
      check(restored.stock!==snapshot.npcs.find(candidate=>candidate.portraitSeed===seed).stock,'restored stock is independently owned')
      ensureReplayItemIds()
      const originalStock=restored.stock, originalMerchantTraits=restored.traits, originalGold=player.gold
      const originalInventory=structuredClone(player.inventory), villageStock=JSON.stringify(merchantStock)
      const originalPosition={x:restored.x,y:restored.y}, heroPosition={x:player.x,y:player.y}
      restored.stock=[createItem('herb',{count:2}),createItem('scrollOfInvisibility'),createItem('herb')]
      restored.traits=['generous','honest'];player.gold=10000
      player.x=restored.x;player.y=restored.y
      const play=LootAudio.play,sounds=[],animationsDisabled=replayAnimationsDisabled
      replayAnimationsDisabled=false;LootAudio.play=cue=>sounds.push(cue)
      tryOpenTrade(restored)
      check(!sounds.includes('tradeGold'),'opening trade is silent')
      check(tradeOpen&&activeTradeStock()===restored.stock,'trade uses personal stock')
      const herb=restored.stock[0], price=tradeBuyValue(herb), gold=player.gold
      const beforeRows=JSON.stringify(restored.stock)
      check(travellerTradeRows(restored.stock).length===2&&travellerTradeRows(restored.stock).find(row=>row.item.kind==='herb').count===3,'matching supplies share one row')
      check(document.getElementById('tradeBuyList').textContent.includes('Healing Herb x3'),'combined quantity displayed')
      check(JSON.stringify(restored.stock)===beforeRows,'grouping preserves saved stock order')
      check(price===Math.max(1,Math.round(itemBuyValue(herb)*(1+.01*Math.max(Math.abs(restored.x-spawnPoint.x),Math.abs(restored.y-spawnPoint.y)))*.8*.9)),'distance and traits affect purchase price')
      buyItem(herb)
      check(herb.count===1&&player.gold===gold-price,'finite stock and displayed price charged')
      check(travellerTradeRows(restored.stock).find(row=>row.item.kind==='herb').count===2,'combined quantity decreases after purchase')
      buyItem(restored.stock[1])
      check(!restored.stock.some(it=>it.kind==='scrollOfInvisibility'),'ordinary spell scroll can be bought')
      const arrows=createItem('arrows',{count:2,bundleSize:10})
      restored.stock.push(arrows)
      const arrowCount=()=>player.inventory.filter(it=>it.kind==='arrows').reduce((n,it)=>n+(it.count||1),0)
      const beforeArrows=arrowCount(), beforeGold=player.gold, arrowPrice=tradeBuyValue(arrows)
      buyItem(arrows)
      check(arrowCount()===beforeArrows+10&&arrows.count===1&&player.gold===beforeGold-arrowPrice,'buying one finite arrow bundle grants ten arrows')
      const idx=player.inventory.findIndex(it=>it.kind==='herb'), resale=tradeSellValue(player.inventory[idx])
      sellItem(idx)
      check(sounds.filter(cue=>cue==='tradeGold').length===4,'one coin cue per successful buy or sell')
      const goldAfterSales=player.gold;player.gold=0;buyItem(arrows);sellItem(-1);player.gold=goldAfterSales
      check(sounds.filter(cue=>cue==='tradeGold').length===4,'rejected transactions are silent')
      LootAudio.play=play;replayAnimationsDisabled=animationsDisabled
      check(restored.stock.some(it=>it.kind==='herb'&&it.merchantSold)&&resale<=price,'buyback and resale guard')
      const depleted=JSON.stringify(restored.stock)
      toggleTrade(false);tryOpenTrade(restored)
      check(JSON.stringify(restored.stock)===depleted,'reopening does not restock')
      check(JSON.stringify(merchantStock)===villageStock,'village stock unchanged')
      toggleTrade(false);restored.stock=originalStock;restored.traits=originalMerchantTraits;player.gold=originalGold;player.inventory=originalInventory
      Object.assign(restored,originalPosition);Object.assign(player,heroPosition)


      check(JSON.stringify(restored.traits)===JSON.stringify(n.traits)&&restored.homelandId===n.homelandId,'identity survives restoration')
      check(WanderingTravellers.portrait(restored)===portrait,'same portrait after restoration')
      const pixels=new Uint8ClampedArray([199,129,30,253,253,180,123,253,85,56,39,253,0,0,0,0,130,85,15,255])
      const coat=NpcPortrait.generate(seed).coat
      recolorTravellerCoat(pixels,coat)
      check(Array.from(pixels.slice(0,3)).join() === [1,3,5].map(i=>parseInt(coat.slice(i,i+2),16)).join(),'coat matches portrait palette')
      check(Array.from(pixels.slice(3,16)).join()==='253,253,180,123,253,85,56,39,253,0,0,0,0','skin leather and alpha remain unchanged')
      check(pixels[16]<pixels[0]&&pixels[19]===255,'coat shadows and opacity preserved')
      check(NpcPortrait.generate(restored.portraitSeed).coat===coat,'coat survives restoration')
      // God-mode teleport exposes only the selected traveller's traits in diagnostics.
      const oldGod=player.godMode,oldLog=log,debugMessages=[]
      try {
        log=(msg,cls)=>{if(cls==='wanderers-debug')debugMessages.push(msg)}
        player.godMode=false
        check(!WanderingTravellers.debugTeleport(seed)&&debugMessages.length===0,'normal mode cannot reveal traits')
        player.godMode=true
        const debugRng=rngState,debugTurns=turnCount
        check(WanderingTravellers.debugTeleport(seed),'god mode teleports to traveller')
        check(debugMessages.length===1&&debugMessages[0]==='[WANDERERS] '+restored.name+': '+restored.traits.join(', '),'selected traveller traits are logged')
        check(rngState===debugRng&&turnCount===debugTurns,'diagnostic teleport consumes no RNG or turns')
      } finally {player.godMode=oldGod;log=oldLog}
      // Debug activation adds ordinary travellers, without changing gameplay RNG.
      const savedGodState=structuredClone(buildSaveObject()), oldConfirm=window.confirm
      try {
        window.confirm=()=>true
        GOD_MODE_ENABLED=true
        enemies=[];player.x=0;player.y=0;rebuildActiveLevelOccupancy()
        // Passive monsters cover the map with 50-tile exclusion zones without aggro.
        for(let y=0;y<MAP_H;y+=40)for(let x=0;x<MAP_W;x+=40)
          addEnemy({...ENEMY_TEMPLATE_BY_NAME.Fungus,alive:true,level:0,x,y})
        player.godMode=false
        const count=()=>npcs.filter(n=>n.traveller).length
        const before=count(), beforeRng=rngState, beforeTurns=turnCount
        for(let i=before;i<5;i++) {
          useGodModeKey()
          check(count()===i+1,'activation adds one traveller despite spawn exclusion zones')
          useGodModeKey(true)
          check(count()===i+1,'deactivation retains travellers')
        }
        useGodModeKey()
        check(count()===5,'activation respects the five-traveller cap')
        check(rngState===beforeRng&&turnCount===beforeTurns,'debug generation consumes no gameplay RNG or turns')
        enemies=[];rebuildActiveLevelOccupancy()
        const expanded=structuredClone(buildSaveObject())
        loadGameFromObject(expanded,{isReplayInit:true})
        check(count()===expanded.npcs.filter(n=>n.traveller).length&&JSON.stringify(npcs.filter(n=>n.traveller).map(n=>n.portraitSeed))===JSON.stringify(expanded.npcs.filter(n=>n.traveller).map(n=>n.portraitSeed)),'extra identities survive save restoration')
      } finally {window.confirm=oldConfirm;loadGameFromObject(savedGodState,{isReplayInit:true})}
      // Isolate movement on open surface terrain, including a monster that moves closer.
      const oldMap=map,oldSurface=surfaceMap,oldTrees=grasslandTrees,oldEnemies=enemies,oldAction=enemyFarWanderAction
      try {
        map=surfaceMap=Array.from({length:MAP_H},()=>Array(MAP_W).fill('grass'))
        grasslandTrees=new Set()
        player.x=1;player.y=1
        const x=Math.floor(MAP_W/2),y=Math.floor(MAP_H/2)
        const t={...restored,x,y,travelTarget:{x:x+20,y},travelPath:[{x:x+1,y}]}
        const e={alive:true,hp:10,level:0,x:x+6,y,aggro:3}
        enemies=[e];occupied.clear();occupied.add(keyXY(x,y));occupied.add(keyXY(e.x,e.y))
        enemyFarWanderAction=()=> 'advance'
        const radius=Math.ceil(Math.max(1,enemyAggroRange(e)+WORLD_GEN_CONFIG.environment.enemyAggroBonus))
        e.x=x+radius+1
        WanderingTravellers.turn(t,0,1,false)
        check(t.x===x&&t.y===y,'unsafe next step is rejected even between route retries')
        e.x=x+radius+2
        WanderingTravellers.turn(t,0,1,false)
        check(t.x===x+1,'step just outside actual aggro is allowed')
        occupied.delete(keyXY(t.x,t.y));t.x=x;t.y=y;occupied.add(keyXY(x,y))
        e.x=x+1;enemyFarWanderAction=()=> 'idle'
        WanderingTravellers.turn(t,0,2,false)
        check(t.x===x-1,'approaching hostile monster triggers escape even on idle turn')
        check(t.travelPath.length===0,'escape invalidates stale route')
        e.aggro=0;t.travelPath=[{x,y:t.y}];enemyFarWanderAction=()=> 'advance'
        WanderingTravellers.turn(t,0,3,false)
        check(t.x===x,'passive monster does not create an avoidance zone')
        enemies=[];player.x=x;player.y=y+2
        t.travelTarget={x:t.x,y:t.y};t.travelPath=[];t.travelArrived=false
        WanderingTravellers.turn(t,0,4,false)
        check(t.travelArrived&&(t.x!==x||t.y!==y),'visible arrival continues roaming')
        const arrivedPosition={x:t.x,y:t.y}
        WanderingTravellers.turn(t,0,5,false)
        check(t.travelArrived&&t.travelPath.length===0,'arrived traveller never resumes original route')
        check(t.x!==arrivedPosition.x||t.y!==arrivedPosition.y,'arrived traveller keeps moving')
        const actual=npcs.find(n=>n.traveller);actual.travelArrived=true;actual.travelPath=[]
        const arrivedSave=structuredClone(buildSaveObject())
        check(arrivedSave.npcs.find(n=>n.traveller).travelArrived===true,'arrival is serialized')
        check(WanderingTravellers.restore(arrivedSave.npcs.find(n=>n.traveller)).travelArrived===true,'arrival is restored')
      } finally {
        map=oldMap;surfaceMap=oldSurface;grasslandTrees=oldTrees;enemies=oldEnemies
        enemyFarWanderAction=oldAction;rebuildActiveLevelOccupancy()
      }

    })()`))
  })

  it('keeps the Herbalist gift greeting visible and rolls rare brother gossip only when requested', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const herbalist=npcs.find(n=>n.name==='Herbalist')
      const fisherman=npcs.find(n=>n.name===FISHERMAN_NAME)
      check(!!herbalist&&!!fisherman,'both NPCs are in the saved world')
      raceOpen=false;currentZ=0;map=surfaceMap;replayRecording=false;replayPlaying=false;replaySimulationMode=false
      herbalistGiftGiven=false;player.x=herbalist.x+1;player.y=herbalist.y
      const count=()=>player.inventory.filter(i=>i.kind==='herb').reduce((n,i)=>n+(i.count||1),0)
      const before=count(),oldRng=rng
      try {
        rng=()=>{throw Error('opening Herbalist used RNG')}
        check(openNpcMenu(herbalist),'herbalist menu opens')
        check(npcMenuOptions(herbalist).some(o=>o.id==='gossip'&&o.label==='Gossip'),'generic gossip label')
        check(count()===before+1&&herbalistGiftGiven,'opening Herbalist gives exactly one herb immediately')
        check(document.getElementById('npcSpeech').textContent.includes('Take this healing herb'),
          'gift line is the opening greeting')
        const turns=turnCount
        rng=()=>.5
        selectNpcMenuOption('talk')
        check(count()===before+1,'Talk does not grant another herb')
        rng=()=>.099999
        selectNpcMenuOption('gossip')
        const direction=TRACK_DIRECTIONS[trackDirection(fisherman.x-herbalist.x,fisherman.y-herbalist.y)]
        check(document.getElementById('npcSpeech').textContent.includes('my brother') &&
          document.getElementById('npcSpeech').textContent.includes('to the '+direction),
          '10% gossip gives a family relation and a world-relative direction')
        rng=()=>.1
        selectNpcMenuOption('gossip')
        check(!document.getElementById('npcSpeech').textContent.includes('my brother'),
          '10% boundary does not reveal brother gossip')
        check(count()===before+1&&turnCount===turns,'gossip does not grant more herbs or cost a turn')
        closeNpcMenu()
        const saved=structuredClone(buildSaveObject())
        loadGameFromObject(saved,{isReplayInit:true})
        check(herbalistGiftGiven&&count()===before+1,'gift flag and inventory survive save/load')
      } finally {rng=oldRng;closeNpcMenu()}
    })()`))
  })

  it('keeps hunter gameplay deterministic and detaches pending AI dialogue', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const hunter=npcs.find(n=>n.name==='Old Hunter')
      raceOpen=false;currentZ=0;map=surfaceMap;replayRecording=false;replayPlaying=false;replaySimulationMode=false
      player.x=hunter.x+1;player.y=hunter.y
      const sample=WorldObservations.nearbyCreatures({x:1,y:1},[{x:2,y:2,alive:true,name:'Wolf'}],[[],[],[null,null,'forest']],()=>true, NpcDialogue.profile('old_hunter').knowledge.nearby_creatures)
      const geo=WorldObservations.surfaceGeography({x:1,y:1},[['forest','grass','snowmountain'],['forest','grass','snowmountain'],['forest','grass','snowmountain']])
      check(geo.some(f=>f.includes('forests lie west'))&&geo.some(f=>f.includes('mountains lie east')),'geography uses speaker-relative directions')
      check(WorldObservations.dialogueContext(sample,geo).includes('Wolf (nearby, south-east, forest)'),'typed sightings use gossip observations')
      const caveTerrain=Array.from({length:8},()=>Array(8).fill('grass'))
      caveTerrain[1][1]='dwarvengate'; caveTerrain[1][3]='caveentrance'; caveTerrain[7][7]='caveentrance'
      const caveGeo=WorldObservations.surfaceGeography({x:1,y:1},caveTerrain)
      check(caveGeo[0].includes('nearest cave entrance lies east')&&caveGeo[0].includes('nearby'),'nearest ordinary cave uses speaker position, not fort gate')
      for(const size of [128,256]) {
        for(const [fraction,band] of [[0.04,'very close'],[0.05,'very close'],[0.06,'nearby'],[0.25,'nearby'],[0.26,'farther away'],[0.5,'farther away'],[0.51,'distant'],[0.75,'distant'],[0.76,'very distant']]) {
          const distance=Math.floor(size*fraction)
          const terrain=Array.from({length:size},()=>Array(size).fill('grass'))
          terrain[0][distance]='caveentrance'
          check(WorldObservations.surfaceGeography({x:0,y:0},terrain)[0].includes("("+band+", about "+distance+" tiles in a straight line)"),'cave distance scales with world size')
        }
      }
      check(WorldObservations.surfaceGeography({x:7,y:6},caveTerrain)[0].includes('south'),'speaker movement changes nearest cave')
      check(WorldObservations.surfaceGeography({x:0,y:0},[['grass']])[0]==='No known surface cave entrance.','no cave is reported explicitly')
      for(const question of ['where is the nearest cave?','Any caves nearby?','Closest cave?']) check(WorldObservations.questionSources(question).geography,'cave question selects geography')
      check(sample[0].direction==='south-east','gossip uses full compass names')
      check(NpcDialogue.prompt('old_hunter',{location:'village',nearby_creatures:sample}).includes('south-east'),'prompt uses full directions')
      const gossipPrompt=NpcDialogue.prompt('old_hunter',{location:'village',nearby_creatures:sample})
      check(gossipPrompt.includes('decades of wilderness experience')&&gossipPrompt.includes('You know these sightings are true')&&gossipPrompt.includes('One Wolf can be found nearby to the south-east, in forest.'),'gossip presents confirmed sightings as hunter expertise')
      const bands=NpcDialogue.prompt('old_hunter',{location:'village',nearby_creatures:[29,30,60,61].map(distance=>({species:'Ogre',count:2,distance,direction:'north',terrain:'hills'}))})
      check(bands.includes('Several Ogre can be found nearby to the north, in hills.')&&bands.split('Several Ogre can be found farther away to the north, in hills.').length===3&&bands.includes('Several Ogre can be found distant to the north, in hills.')&&!bands.includes('"distance"'),'gossip formats distance boundaries and abundance without raw JSON')
      const askPrompt=NpcDialogue.immersivePrompt(NpcDialogue.profile('old_hunter').ask_prompt,true)
      for(const text of [gossipPrompt,askPrompt]) {
        check(text.includes('only reality that exists')&&text.includes('unfamiliar concept')&&text.includes('redirect the conversation'),'shared immersion rules')
        check(!text.toLowerCase().includes('vagabond')&&!text.includes('Gothic or Diablo'),'no external world framing')
      }
      check(askPrompt.includes('Prioritize concrete facts')&&askPrompt.includes('explicitly name the reported creatures')&&askPrompt.includes('Preserve the supplied risk ranking')&&askPrompt.includes('2–4 short sentences, using no more than 60 words')&&askPrompt.includes('Never invent creature behavior, threats or equipment recommendations')&&!askPrompt.includes('omit relevant facts merely to keep the answer short'),'typed answers prioritize concrete facts within a concise dialogue target')
      check(askPrompt.includes('strange mushrooms')&&askPrompt.includes('Never identify, define or explain')&&!gossipPrompt.includes('strange mushrooms'),'typed dialogue includes illustrative reactions without bloating gossip')
      check(NpcDialogue.groundedDialogue('Wolf to the SE in the forest.',sample)==='Wolf to the south-east in the forest.','generated compass abbreviation expanded')
      check(NpcDialogue.groundedDialogue('Wolf near the old bridge.',sample)===null,'unsupported landmark rejected')
      const md=['# Wildlife','Wolves hunt.','## Wolf','Pack hunter.','### Howl','Calls allies.','# Secret','Hidden fact.','# Tracking','Paw prints.'].join(String.fromCharCode(10))
      const extracted=NpcDialogue.extractKnowledge(md,['Wildlife','Tracking'])
      check(extracted.includes('Wolves hunt.')&&extracted.includes('Pack hunter.')&&extracted.includes('Calls allies.')&&extracted.includes('Paw prints.')&&!extracted.includes('Hidden fact.'),'extract permitted headings and descendants without unrelated siblings')
      const selected=NpcDialogue.selectKnowledge(extracted,'paw prints',30)
      check(selected.includes('Paw prints.')&&selected.length<=30,'prioritize relevant knowledge within budget')
      const comparison=['## Rat','A weak creature.','## Owlbear','A formidable creature.','## Relative strength of creatures','The strongest creatures include Liches and Cave Trolls.'].join(String.fromCharCode(10))
      const ranked=NpcDialogue.selectKnowledge(comparison,'what is the strongest creature you know about',120)
      check(ranked.includes('Liches and Cave Trolls')&&!ranked.includes('Owlbear'),'comparative knowledge outranks generic creature matches')
      const oldRoll=NpcDialogue.loreRoll, oldGenerate=NpcDialogue.generate, oldCancel=NpcDialogue.cancel
      let requests=0,cancels=0,complete,progress
      try {
        NpcDialogue.generate=(key,knowledge,onProgress,onDone)=>{requests++;complete=onDone;progress=onProgress;progress("Preparing local AI… 50%");return true}
        NpcDialogue.cancel=()=>{cancels++}
        check(openNpcMenu(hunter),'hunter menu opens')
        check(npcMenuOptions(hunter).some(o=>o.id==='gossip'&&o.label==='Gossip'),'gossip label')
        check(npcMenuOptions(hunter).some(o=>o.id==='ask'&&o.label==='Ask anything'),'hunter question option')
        check(!npcMenuOptions(npcs.find(n=>n.name==='Herbalist')).some(o=>o.id==='ask'),'question restricted to hunter')
        const oldAsk=NpcDialogue.ask, oldLog=log
        const dialogueLog=[]
        try {
          log=(msg,...args)=>{dialogueLog.push(msg);return oldLog(msg,...args)}
          NpcDialogue.ask=(key,headings,question,show,done,context)=>{
            check(!context.includes('Regional geography:'),'tracking question omits geography')
            check(!context,'tracking question omits unrelated dynamic context')
            const route=WorldObservations.questionSources('Which direction should I avoid?')
            check(route.regional&&route.traveler&&!route.local&&!route.geography&&!route.quest&&!route.lore,'danger question selects only relevant sources')
            check(route.threatRanges.join(',')==='local','unqualified danger is local')
            const east=WorldObservations.questionSources('what beast are lurking in the east')
            check(east.regional&&east.regionalDetails&&!east.local&&east.sectors.join(',')==='east','directional creature question uses regional facts')
            check(east.threatRanges.join(',')==='local,regional,distant','unqualified named direction covers all distances')
            check(WorldObservations.questionSources('What beasts inhabit the northeastern lands?').sectors.join(',')==='north-east','compound adjective recognized')
            check(WorldObservations.questionSources('Is it safe a short distance east?').threatRanges.join(',')==='local','explicit nearby direction stays local')
            const expedition=WorldObservations.questionSources('Where should I go for a long expedition?')
            check(expedition.regional&&!expedition.quest&&expedition.threatRanges.join(',')==='regional,distant','long expedition includes farther threats without quest context')
            check(!NpcDialogue.unfamiliarQuestion('what beast are lurking in the east')&&NpcDialogue.unfamiliarQuestion('Explain quicksort in Python'),'external examples selected only for unfamiliar questions')
            check(WorldObservations.questionSources('Which distant regions are dangerous?').threatRanges.join(',')==='distant','distant danger selected')
            const terrain=Array.from({length:260},()=>Array(260).fill('grass'))
            const stats={atk:10,def:5,spd:5,grace:0,hp:50,maxHp:50}
            const novice={...stats,level:1,race:'Human',atk:2}
            const reference={...stats,atk:30,maxHp:100}
            check(WorldObservations.travelerContext(novice,reference).includes('combat experience: novice; combat strength: weak'),'novice strength explicit')
            check(WorldObservations.travelerContext(novice,reference)===WorldObservations.travelerContext({...novice,hp:1},reference),'current wounds do not affect traveler assessment')
            check(WorldObservations.threatRatio(novice,reference)===WorldObservations.threatRatio({...novice,hp:1},reference),'current wounds do not affect risk')
            const beasts=[{...stats,alive:true,x:140,y:130},{...stats,atk:100,alive:true,x:230,y:130}]
            const risks=WorldObservations.regionalThreats({x:130,y:130},terrain,beasts,()=>true,stats,['local','regional','distant'])
            check(risks.length===3&&risks[0].includes('east: dangerous')&&!risks[0].includes('very dangerous')&&risks[1].includes('no known hostile sightings')&&risks[2].includes('east: very dangerous'),'distance bands isolate distant threats')
            beasts[0].name='Wolf'; beasts[1].name='Owlbear'
            const eastFacts=WorldObservations.regionalThreats({x:130,y:130},terrain,beasts,()=>true,stats,['local'],['east'],true).join(' ')
            check(eastFacts.includes('Wolf')&&!eastFacts.includes('Owlbear')&&eastFacts.includes('grassland'),'directional facts exclude distant creatures')
            check(key==='old_hunter'&&['Tracking','The Village','Inhabitants','Races','Forests','Wildlife','Undead and spirits','Creatures of the deep mines','Relative strength of creatures'].every(h=>headings.includes(h))&&question==='How do I track beasts?','question and configured headings forwarded')
            done('Look for paw prints.')
          }
          selectNpcMenuOption('ask')
          const form=document.querySelector('.npc-question-form')
          const questionField=form.querySelector('textarea')
          check(questionField?.rows===2&&questionField.wrap==='soft'&&questionField.maxLength===240,'two-line wrapping question field')
          check(npcMenuOptions(hunter).at(-1).id==='ask','question option is last')
          questionField.value='How do I track beasts?'
          const newlineKey=new KeyboardEvent('keydown',{key:'Enter',shiftKey:true,cancelable:true,bubbles:true})
          questionField.dispatchEvent(newlineKey)
          check(!newlineKey.defaultPrevented&&dialogueLog.length===0,'shift enter permits newline without submitting')
          const enterKey=new KeyboardEvent('keydown',{key:'Enter',cancelable:true,bubbles:true})
          questionField.dispatchEvent(enterKey)
          check(enterKey.defaultPrevented,'enter submits instead of inserting newline')
          check(document.getElementById('npcSpeech').textContent==='Look for paw prints.','question answer displayed')
          check(dialogueLog[0]==='You ask Old Hunter: How do I track beasts?'&&dialogueLog[1]==='Old Hunter says: Look for paw prints.','question logged before answer')
          NpcDialogue.ask=(key,headings,question,show,done,context)=>{
            const expected=WorldObservations.surfaceGeography(hunter,surfaceMap)[0]
            check(question==='where is the nearest cave?'&&context.includes(expected),'actual cave geography reaches typed dialogue')
            done('I know the way.')
          }
          questionField.value='where is the nearest cave?'
          questionField.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',cancelable:true,bubbles:true}))

        } finally { NpcDialogue.ask=oldAsk;log=oldLog }
        const before=rngState, turns=turnCount
        NpcDialogue.loreRoll=()=>true
        selectNpcMenuOption('gossip')
        check(requests===0,'ancient forest lore does not invoke AI')
        NpcDialogue.loreRoll=()=>false
        selectNpcMenuOption('gossip')
        check(requests===1,'ordinary gossip requests local AI')
        check(document.getElementById('npcSpeech').textContent.includes('50%'),'progress is not replaced by fallback')
        complete('Test hunter dialogue.')
        check(document.getElementById('npcSpeech').textContent==='Test hunter dialogue.','completed dialogue is shown')
        selectNpcMenuOption('gossip')
        check(requests===2,'next gossip requests a new dialogue')
        const lore=hunter.lines?.[0]||'The ancient forest is no place for careless travelers.'
        complete(null)
        check(document.getElementById('npcSpeech').textContent.includes(lore),'failed AI uses original lore')
        NpcDialogue.generate=()=>false
        selectNpcMenuOption('gossip')
        check(document.getElementById('npcSpeech').textContent.includes(lore),'unavailable AI uses original lore')
        check(rngState===before&&turnCount===turns,'gossip does not consume RNG or turns')
        const beforeClose=cancels
        closeNpcMenu()
        check(cancels>beforeClose,'closing detaches local AI dialogue')
        complete('Stale hunter dialogue.')
        replaySimulationMode=true
        check(interactNpcTopic(hunter,'gossip',false),'replay gossip resolves')
        check(requests===2,'replay never requests AI')
      } finally {
        replaySimulationMode=false;NpcDialogue.loreRoll=oldRoll;NpcDialogue.generate=oldGenerate;NpcDialogue.cancel=oldCancel;closeNpcMenu()
      }
    })()`))
  })

  it('shows the Herbalist gift on entry and gossip when selected on mobile', () => {
    cy.viewport(390, 740)
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const herbalist=npcs.find(n=>n.name==='Herbalist')
      raceOpen=false;currentZ=0;map=surfaceMap;replayRecording=false;replayPlaying=false
      herbalistGiftGiven=false;player.x=herbalist.x+1;player.y=herbalist.y
      const oldRng=rng
      try {
        rng=()=>0
        check(openNpcMenu(herbalist),'first gossip menu opens')
        const overlay=document.getElementById('npcOverlay')
        const panel=document.getElementById('npcPanel')
        const logPanel=document.getElementById('logpanel')
        const stage=document.getElementById('stage')
        const stageZ=parseInt(getComputedStyle(stage).zIndex,10)||0
        const logZ=parseInt(getComputedStyle(logPanel).zIndex,10)||0
        check(document.body.classList.contains('npc-dialogue-open') && stageZ>logZ,
          'mobile stage rises above the message log during conversation')
        const sheet=panel.getBoundingClientRect(),logRect=logPanel.getBoundingClientRect()
        const left=Math.max(sheet.left,logRect.left),right=Math.min(sheet.right,logRect.right)
        const top=Math.max(sheet.top,logRect.top),bottom=Math.min(sheet.bottom,logRect.bottom)
        check(right>left && bottom>top &&
          overlay.contains(document.elementFromPoint((left+right)/2,(top+bottom)/2)),
          'mobile conversation actually covers the message log where they overlap')
        check(parseFloat(getComputedStyle(document.getElementById('npcSpeech')).fontSize)>=15,
          'mobile spoken dialogue has legible text')
        const single=document.querySelector('#npcChoices [data-action="makePotion"]')
        const batch=document.querySelector('#npcChoices [data-action="makeAllPotions"]')
        const a=single.getBoundingClientRect(),b=batch.getBoundingClientRect()
        check(Math.abs(a.top-b.top)<2&&a.right<=b.left&&b.right<=sheet.right,
          'both brewing choices fit side by side on mobile')
        const mobileSingleIcon=single.querySelector('.npc-service-icon-slot')
        const mobileBatchIcon=batch.querySelector('.npc-service-icon-slot')
        check(mobileSingleIcon.textContent==='🧪'&&mobileBatchIcon.textContent==='🧪🧪🧪'&&
          mobileBatchIcon.getBoundingClientRect().right<=b.right&&
          mobileBatchIcon.getBoundingClientRect().width<mobileSingleIcon.getBoundingClientRect().width*3,
          'mobile batch brewing shows three compact potion emojis inside its choice')
        check(document.getElementById('npcSpeech').textContent.includes('Take this healing herb'),
          'gift greeting is visible before selecting a topic')
        selectNpcMenuOption('gossip')
        const speech=document.getElementById('npcSpeech').textContent
        check(speech.includes('my brother'),'gossip appears in the dialogue panel')
        document.getElementById('npcSpeech').textContent='Long conversation. '.repeat(80)
        check(panel.scrollHeight>panel.clientHeight,'long mobile dialogue scrolls inside its sheet')
        panel.scrollTop=panel.scrollHeight
        const goodbye=document.getElementById('btnNpcGoodbye').getBoundingClientRect()
        check(goodbye.bottom<=innerHeight+2&&goodbye.top>=0,
          'goodbye stays reachable after scrolling past a long conversation')
      } finally {rng=oldRng;closeNpcMenu()}
    })()`))
    cy.viewport(1280, 800)
  })

  it('keeps Herbalist services and the first gift in the conversation', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const herbalist=npcs.find(n=>n.name==='Herbalist')
      raceOpen=false;currentZ=0;map=surfaceMap;replayRecording=false;replayPlaying=false
      herbalistGiftGiven=false;player.x=herbalist.x+1;player.y=herbalist.y
      player.inventory=[];addInventoryItem('herb',{count:7});player.gold=150
      const turns=turnCount
      const quantity=kind=>player.inventory.filter(i=>i.kind===kind).reduce((n,i)=>n+(i.count||1),0)
      const button=action=>document.querySelector('#npcChoices [data-action="'+action+'"]')
      const speech=document.getElementById('npcSpeech')
      check(openNpcMenu(herbalist),'herbalist menu opens for services')
      check(herbalistGiftGiven&&quantity('herb')===8&&speech.textContent.includes('Take this healing herb'),
        'first opening grants the gift without selecting a service')
      for(const action of ['talk','gossip','purifyMushrooms','buyPotion','makePotion','makeAllPotions'])
        check(!!button(action),'direct conversation action '+action)
      check(!button('trade'),'no intermediate services choice')
      for(const [action,expected] of Object.entries({
        purifyMushrooms:'(2g each)',buyPotion:'(100g)',
        makePotion:'(3 herbs + 10g)',makeAllPotions:'(use all herbs)'
      })) {
        const service=button(action),detail=service.querySelector('.npc-dialogue-detail')
        check(detail?.textContent===expected&&getComputedStyle(detail).display==='block'&&
          parseFloat(getComputedStyle(detail).fontSize)<parseFloat(getComputedStyle(service).fontSize),
          'service requirements appear on a separate smaller line: '+action)
      }
      const single=button('makePotion'),batch=button('makeAllPotions')
      const a=single.getBoundingClientRect(),b=batch.getBoundingClientRect()
      check(single.parentElement===batch.parentElement&&Math.abs(a.top-b.top)<2&&a.right<=b.left,
        'brewing actions appear side by side')
      const singleBrewIcon=single.querySelector('.npc-service-icon-slot')
      const batchBrewIcon=batch.querySelector('.npc-service-icon-slot')
      const singleBrewWidth=singleBrewIcon.getBoundingClientRect().width
      const batchBrewWidth=batchBrewIcon.getBoundingClientRect().width
      check(singleBrewIcon.textContent==='🧪'&&batchBrewIcon.textContent==='🧪🧪🧪'&&
        batchBrewIcon.classList.contains('npc-service-icon-slot-batch')&&
        parseFloat(getComputedStyle(batchBrewIcon).letterSpacing)<0&&
        batchBrewWidth>singleBrewWidth&&batchBrewWidth<singleBrewWidth*3&&
        batchBrewIcon.getBoundingClientRect().right<=b.right,
        'batch brewing shows three tightly combined potion emojis instead of one')
      const mushroom=button('purifyMushrooms').querySelector('.npc-service-icon-slot')
      const potion=button('buyPotion').querySelector('.npc-service-icon-slot')
      const icon=potion.querySelector('img')
      const mr=mushroom.getBoundingClientRect(),pr=potion.getBoundingClientRect(),ir=icon.getBoundingClientRect()
      const labelLeft=slot=>slot.nextElementSibling.getBoundingClientRect().left
      check(Math.abs(mr.width-pr.width)<1&&Math.abs(mr.height-pr.height)<1&&
        Math.abs(labelLeft(mushroom)-labelLeft(potion))<1&&
        Math.abs(ir.height-pr.height)<1&&icon.src.includes('life-potion.png'),
        'potion sprite fills the same icon slot and uses the same label spacing as the mushroom')
      button('buyPotion').click()
      check(npcMenuOpen&&!tradeOpen&&speech.textContent.includes('You buy a Life Potion'),
        'purchase feedback appears in conversation')
      check(quantity('herb')===8&&quantity('potion')===1&&player.gold===50,'first gift and purchase')
      button('makePotion').click()
      check(quantity('herb')===5&&quantity('potion')===2&&player.gold===40,'single brew')
      button('makeAllPotions').click()
      check(quantity('herb')===2&&quantity('potion')===3&&player.gold===30,'batch brew')
      check(npcMenuOpen&&!tradeOpen&&turnCount===turns,'services keep menu open without spending turns')
      closeNpcMenu()
      check(openNpcMenu(herbalist),'herbalist menu reopens')
      check(quantity('herb')===2&&!speech.textContent.includes('Take this healing herb'),'gift not repeated on reopening')
      button('buyPotion').click()
      check(npcMenuOpen&&!tradeOpen&&!speech.textContent.includes('Take this healing herb')&&
        speech.textContent.includes('You need 100g')&&quantity('herb')===2,'gift not repeated; failure shown in dialog')
      closeNpcMenu()
    })()`))
  })

  it('restores dug sand coloring on both cached maps and keeps digging state in replay', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      let spot=null
      for(let y=0;y<MAP_H&&!spot;y++)for(let x=0;x<MAP_W;x++) {
        if(surfaceMap[y][x]==='sand'){spot={x,y};break}
      }
      check(!!spot,'surface has sand')
      const key=keyXY(spot.x,spot.y)
      discovered[spot.y][spot.x]=true
      dugSandTiles.add(key)
      rebuildMinimapBases()
      const pixel=scale=>Array.from(miniBases[scale].ctx.getImageData(
        spot.x*scale,spot.y*scale,1,1).data)
      const dugMain=pixel(MAP_SCALE),dugSide=pixel(SIDE_SCALE)
      const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
      const snapshot=structuredClone(buildSaveObject())
      check(snapshot.dugSandTiles.includes(key),'dug tile serialized')
      dugSandTiles.clear();rebuildMinimapBases()
      check(!same(pixel(MAP_SCALE),dugMain),'undug sand has a different map color')
      for(const options of [{},{isReplayInit:true}]) {
        loadGameFromObject(snapshot,options)
        check(dugSandTiles.has(key),'digging state restored')
        check(same(pixel(MAP_SCALE),dugMain),'full-map cached color restored')
        check(same(pixel(SIDE_SCALE),dugSide),'side-minimap cached color restored')
        check(rngState===snapshot.rngState,'restoration does not change RNG')
      }
    })()`))
  })

  it('repaints a mined surface boulder on both minimaps before saving', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      currentZ=0;map=surfaceMap
      const x=player.x+3,y=player.y+3,key=keyXY(x,y)
      enemies=[];npcs=[];groundItems=[]
      surfaceMap[y][x]='boulder'
      tileUnderlays[key]='sand'
      discovered[y][x]=true
      check(tileInspectInfo(x,y)===null,'surface boulders do not open inspection tooltips')
      player.miningTutorialSeen=true
      player.mining=0
      player.miningArmedTarget=null
      player.inventory.push(createItem('pickaxe'))
      // Water and shallow rivers give no stable stance for mining, even for
      // natural swimmers; failed attempts must not mutate turn or RNG state.
      const underPlayer=map[player.y][player.x]
      for (const terrain of ['water','river']) {
        map[player.y][player.x]=terrain
        const turns=turnCount, rngBefore=rngState
        check(Mining.strike(x,y)==='warn','mining refused from '+terrain)
        check(turnCount===turns&&rngState===rngBefore,'blocked strike changes no turns or RNG')
        check(map[y][x]==='boulder'&&!miningSurfaceProgress[key],
          'blocked strike leaves surface boulder intact')
      }
      map[player.y][player.x]=underPlayer
      rebuildMinimapBases()
      const pixel=scale=>Array.from(miniBases[scale].ctx.getImageData(x*scale,y*scale,1,1).data)
      const before=MINI_SCALES.map(pixel)
      Mining.strike(x,y)
      check(surfaceMap[y][x]==='boulder','first strike leaves the boulder intact')
      Mining.strike(x,y)
      check(surfaceMap[y][x]==='sand','second strike restores its sand underlay')
      const after=MINI_SCALES.map(pixel)
      check(after.every((p,i)=>JSON.stringify(p)!==JSON.stringify(before[i])),
        'both cached minimap pixels change immediately without a rebuild')
      check(minimapDirty&&mapPreviewBase===null,'world-map preview is invalidated')
      const snapshot=structuredClone(buildSaveObject())
      loadGameFromObject(snapshot,{isReplayInit:true})
      check(MINI_SCALES.every((scale,i)=>JSON.stringify(pixel(scale))===JSON.stringify(after[i])),
        'surface excavation colors remain correct after save/replay initialization')
    })()`))
  })

  it('keeps the Drunk out of mined forest and grassland-tree tiles', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      currentZ=0;map=surfaceMap
      const drunk=npcs.find(n=>n.name==='Drunk')
      check(!!drunk,'Drunk exists in the saved village')
      enemies=[];npcs=[drunk];occupied=new Set()
      player.x=44;player.y=40
      drunk.x=40;drunk.y=40;drunk.homeX=40;drunk.homeY=40
      drunk.static=false;drunk.free=true;drunk.talkFreezeTurns=0
      occupied.add(keyXY(40,40))
      for(let y=39;y<=41;y++)for(let x=39;x<=41;x++){
        map[y][x]='forest';grasslandTrees.delete(keyXY(x,y))
      }
      map[40][40]='grass'
      const target=keyXY(41,40)
      map[40][41]='boulder';tileUnderlays[target]='forest'
      player.inventory.push(createItem('pickaxe'))
      player.miningTutorialSeen=true;player.miningArmedTarget=null
      Mining.strike(41,40);Mining.strike(41,40)
      check(map[40][41]==='forest','mining restores the real forest tile')
      const oldChance=chance
      try {
        chance=()=>true
        npcTurn()
        check(drunk.x===40&&drunk.y===40,'Drunk will not enter mined forest')
        map[40][41]='grass';grasslandTrees.add(target)
        npcTurn()
        check(drunk.x===40&&drunk.y===40,'Drunk avoids a tree standing on grass')
        grasslandTrees.delete(target)
        npcTurn()
        check(drunk.x===41&&drunk.y===40,'ordinary grass remains a valid NPC step')
      } finally {chance=oldChance}
    })()`))
  })

  it('does not move surface NPCs using underground or tower terrain', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const drunk=npcs.find(n=>n.name==='Drunk')
      check(!!drunk,'Drunk exists')
      const oldChance=chance
      try {
        enemies=[];npcs=[drunk];occupied=new Set([keyXY(40,40)])
        player.x=44;player.y=40
        drunk.x=40;drunk.y=40;drunk.homeX=40;drunk.homeY=40
        drunk.static=false;drunk.free=true;drunk.talkFreezeTurns=2
        for(let y=39;y<=41;y++)for(let x=39;x<=41;x++) {
          surfaceMap[y][x]='forest'
          undergroundMap[y][x]='cavefloor2'
        }
        surfaceMap[40][40]='grass'
        currentZ=-1;map=undergroundMap
        const beforeRng=rngState
        chance=()=>{throw Error('underground NPC consumed a wander roll')}
        npcTurn()
        check(drunk.x===40&&drunk.y===40&&drunk.talkFreezeTurns===1,
          'underground turns do not move NPCs but still age conversation freezes')
        check(rngState===beforeRng,'underground NPC wandering uses no RNG')
        currentZ=1;map=towerLevels[0].map
        npcTurn()
        check(drunk.x===40&&drunk.y===40&&drunk.talkFreezeTurns===0,
          'tower turns cannot move village NPCs, but freezes expire')
        currentZ=0;map=surfaceMap;drunk.talkFreezeTurns=0
        chance=()=>true
        npcTurn()
        check(drunk.x===40&&drunk.y===40,'returning to surface still rejects forest')
        surfaceMap[40][41]='grass'
        npcTurn()
        check(drunk.x===41&&drunk.y===40,'surface NPC wandering still works')
      } finally {chance=oldChance}
    })()`))
  })
})
