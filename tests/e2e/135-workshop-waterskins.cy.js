describe('Workshop crafting and Waterskins', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save=>cy.window().then(win=>{
      win.__workshopSave=save
      win.eval(`loadGameFromObject(__workshopSave,{isReplayInit:true});closeRaceSelect();
        replayRecording=false;replayPlaying=false;replayAnimationsDisabled=true;
        enemies=[];npcs=[];groundItems=[];occupied=new Set();
        currentZ=-3;currentCave=-1;map=deepLevels[1].map;undergroundDiscovered=deepLevels[1].discovered;
        window.testWorkshop=caveDecorations.find(p=>p.kind==='workshop'&&p.level===-3);
        player.x=testWorkshop.x;player.y=testWorkshop.y;player.inventory=[createItem('shedSkin')];
        player.race='human';player.hp=player.maxHp=1000;player.equip={};player.curseDebuffs=[];
        player.poisonTurns=0;player.berryRegenTurns=0;player.crafting=null;
        window.checkWorkshop=(ok,msg)=>{if(!ok)throw Error(msg)};
        invalidateUndergroundFov();snapCameraToPlayer();render();updateHud()`)
      delete win.__workshopSave
    }))
  })
  for(const width of [1440,390]) it('exposes a usable workshop and its ingredients at '+width+'px',()=>{
    cy.viewport(width,900)
    cy.window().then(win=>win.eval(`(() => {
      for(const tiles of [true,false]){
        USE_TILE_IMAGES=tiles;render()
        checkWorkshop(tileInspectInfo(testWorkshop.x,testWorkshop.y).html.includes('Dwarven Workshop'),'inspect in both modes')
      }
      window.started=turnCount;lootSkeletonOrForage()
    })()`))
    cy.get('#campOverlay').should('be.visible').and('contain.text','Dwarven Workshop')
    cy.get('#campOverlay').should('contain.text','Wasp Wax: 0/1')
    cy.contains('#campOverlay button','Craft · 5 turns').should('be.disabled')
    cy.contains('#campOverlay button','Close').click()
    cy.window().then(win=>win.eval('addInventoryItem("waspWax");lootSkeletonOrForage()'))
    cy.contains('#campOverlay button','Craft · 5 turns').should('be.enabled').click()
    cy.window().should(win=>{
      expect(win.eval('player.inventory.filter(i=>i.kind==="waterskin").length')).to.eq(1)
      expect(win.eval('turnCount-started')).to.eq(5)
      expect(win.eval('player.inventory.some(i=>i.kind==="shedSkin"||i.kind==="waspWax")')).to.eq(false)
    })
  })
  it('interrupts work without consuming ingredients and forbids cross-floor interaction',()=>{
    cy.window().then(win=>win.eval(`(() => {
      addInventoryItem('waspWax')
      const originalTurn=enemyTurn,originalNpc=npcTurn
      try{
        enemyTurn=()=>{turnCount++};npcTurn=()=>{}
        checkWorkshop(Crafting.perform(testWorkshop,'waterskin'),'work started')
        checkWorkshop(player.crafting.progress===1,'one committed turn')
        enemyTurn=()=>{turnCount++;artifactLosePlayerHp(1);player.hp=1000}
        checkWorkshop(Crafting.perform(testWorkshop,'waterskin'),'next turn executed')
        checkWorkshop(player.crafting===null&&Campfires.count('shedSkin')===1&&Campfires.count('waspWax')===1,
          'damage interrupts despite recovery')
        currentZ=-4
        checkWorkshop(!Crafting.perform(testWorkshop,'waterskin'),'same coordinates on another floor are not a workshop')
      } finally {enemyTurn=originalTurn;npcTurn=originalNpc}
    })()`))
  })
  it('fills individual skins from rivers and shares the ordinary food recovery cap',()=>{
    cy.window().then(win=>win.eval(`(async () => {
      currentZ=0;currentCave=-1;map=surfaceMap;player.x=40;player.y=40
      for(let y=39;y<=41;y++)for(let x=39;x<=41;x++)map[y][x]='grass'
      player.inventory=[createItem('waterskin'),createItem('waterskin')];player.berryRegenTurns=0
      const first=player.inventory[0],second=player.inventory[1],before=turnCount
      map[40][41]='water';map[39][40]='frozenriver'
      checkWorkshop(!await ITEM_ACTION_HANDLERS.fillWaterskin(0)&&turnCount===before,'lake and ice not a source')
      map[40][40]='river'
      checkWorkshop(await ITEM_ACTION_HANDLERS.fillWaterskin(0)&&first.portions===3&&second.portions===0,
        'fill while standing in river')
      player.berryRegenTurns=299
      checkWorkshop(await ITEM_ACTION_HANDLERS.drinkWaterskin(0)&&first.portions===2&&player.berryRegenTurns===398,
        'one portion may cross the soft cap')
      checkWorkshop(!await ITEM_ACTION_HANDLERS.drinkWaterskin(0)&&first.portions===2,'fullness blocks drinking')
      const id=first.replayId
      checkWorkshop(await ITEM_ACTION_HANDLERS.fillWaterskin(0)&&first.portions===3&&first.replayId===id,'partial refill retains identity')
      checkWorkshop(await ITEM_ACTION_HANDLERS.emptyWaterskin(0)&&first.portions===0&&first.liquid==='empty','empty retains vessel')
      checkWorkshop(itemSellValue(first)===50,'empty skin resale value')
    })()`))
  })
  it('shows barrel stock and the resolved Drunk mode in both rendering modes',()=>{
    cy.window().then(win=>win.eval(`(() => {
      window.testBarrel=caveDecorations.find(p=>Waterskins.isBarrel(p)&&p.level===-3)
      player.x=testBarrel.x;player.y=testBarrel.y;player.inventory=[createItem('waterskin')]
      invalidateUndergroundFov();snapCameraToPlayer()
      for(const tiles of [true,false]){
        USE_TILE_IMAGES=tiles;render()
        checkWorkshop(tileInspectInfo(testBarrel.x,testBarrel.y).html.includes('5 portions of ale'),'inspect barrel stock')
      }
      toggleInv(true)
    })()`))
    cy.contains('#invOverlay button','Fill ale').should('be.enabled').click()
    cy.window().should(win=>{
      expect(win.eval('testBarrel.alePortions')).to.eq(2)
      expect(win.eval('player.inventory[0].portions')).to.eq(3)
      expect(win.eval('artifactDisplayName(player.inventory[0])')).to.eq('Dwarven Ale')
    })
    cy.window().then(win=>win.eval('if(!invOpen)toggleInv(true)'))
    cy.contains('#invOverlay button','Drink').should('be.enabled').click()
    cy.window().then(win=>win.eval('toggleInv(false);updateHud()'))
    cy.get('[data-status="drunk"]').should('contain.text','24t').click()
    cy.get('#playerStatusDetail').should('contain.text','40% chance')
    cy.window().then(win=>win.eval(`player.inventory.push(makeArtifactTrinket('Goblet',ARTIFACT_EFFECTS.find(e=>e.tier===3),0,'drunken_courage'));
      Waterskins.drink(0);updateHud()`))
    cy.get('[data-status="drunk"]').should('contain.text','48t')
      .invoke('attr','aria-label').should('include','+2 ATK').and('include','−15 percentage points')
  })

})
