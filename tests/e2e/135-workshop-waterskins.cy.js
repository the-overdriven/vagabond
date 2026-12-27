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
        window.workshopApproach=DIRS8.map(([dx,dy])=>({x:testWorkshop.x+dx,y:testWorkshop.y+dy}))
          .find(p=>isWalkableForPlayer(p.x,p.y));
        player.x=workshopApproach.x;player.y=workshopApproach.y;player.inventory=[createItem('shedSkin')];
        player.race='human';player.hp=player.maxHp=1000;player.equip={};player.curseDebuffs=[];
        player.poisonTurns=0;player.berryRegenTurns=0;player.crafting=null;
        window.checkWorkshop=(ok,msg)=>{if(!ok)throw Error(msg)};
        window.inspectStation=(station,text,excluded)=>{
          // The hero's own tooltip takes precedence when standing on the prop.
          const origin={x:player.x,y:player.y}
          const approach=DIRS8.map(([dx,dy])=>({x:station.x+dx,y:station.y+dy}))
            .find(p=>isWalkableForPlayer(p.x,p.y)&&Mining.lightCanReach(map,station.x,station.y,p.x,p.y,p.x,p.y))
          checkWorkshop(!!approach,'station has a reachable adjacent tile')
          try {
            Object.assign(player,approach);invalidateUndergroundFov();snapCameraToPlayer()
            for(const tiles of [true,false]){
              USE_TILE_IMAGES=tiles;render()
              const html=tileInspectInfo(station.x,station.y)?.html
              checkWorkshop(html?.includes(text),'inspect '+text+' in both modes')
              if (excluded) checkWorkshop(!html.includes(excluded),'omit '+excluded+' from the tooltip')
            }
          } finally {
            Object.assign(player,origin);invalidateUndergroundFov();snapCameraToPlayer();render()
          }
        };
        invalidateUndergroundFov();snapCameraToPlayer();render();updateHud()`)
      delete win.__workshopSave
    }))
  })
  for(const width of [1440,390]) it('exposes a usable workshop and its ingredients at '+width+'px',()=>{
    cy.viewport(width,900)
    cy.window().then(win=>win.eval(`(() => {
      inspectStation(testWorkshop,'Dwarven Workshop')
      const origin={x:player.x,y:player.y}, originalTiles=USE_TILE_IMAGES
      const oldSeen=undergroundDiscovered[testWorkshop.y][testWorkshop.x]
      const originalImage=drawImageVisual, originalTile=drawTile
      let remembered=0
      try {
        undergroundDiscovered[testWorkshop.y][testWorkshop.x]=true
        const shift=testWorkshop.x>=20?-20:20
        player.x=testWorkshop.x+shift;player.y=testWorkshop.y
        invalidateUndergroundFov();snapCameraToPlayer()
        checkWorkshop(!undergroundTileVisible(testWorkshop.x,testWorkshop.y),'Workshop outside sight')
        panCamera(-shift,0)
        checkWorkshop(browsingCamera(),'remote camera view')
        for(const kind of ['campfire','dwarvenstove','skeleton','dwarvenremains','explorerremains','anvil','ruinprop'])
          checkWorkshop(rememberGroundObject({kind}),'static scenery remembered: '+kind)
        for(const kind of ['deadbody','droppeditem','goldcoin','stolenloot','chest'])
          checkWorkshop(!rememberGroundObject({kind}),'loose object hidden: '+kind)
        drawImageVisual=(x,y,v,alpha)=>{
          if(USE_TILE_IMAGES&&v===RENDER_STYLE.caveDecorations.workshop&&alpha===0.5)remembered++
          return originalImage(x,y,v,alpha)
        }
        drawTile=(x,y,ch,color,bg)=>{
          if(!USE_TILE_IMAGES&&ch===RENDER_STYLE.caveDecorations.workshop.glyph&&bg==='transparent')remembered++
          return originalTile(x,y,ch,color,bg)
        }
        for(const tiles of [true,false]){
          USE_TILE_IMAGES=tiles;remembered=0;render()
          checkWorkshop(remembered===1,'known workshop remains visible through fog')
          undergroundDiscovered[testWorkshop.y][testWorkshop.x]=false;remembered=0;render()
          checkWorkshop(remembered===0,'unknown workshop remains hidden')
          undergroundDiscovered[testWorkshop.y][testWorkshop.x]=true
        }
      } finally {
        drawImageVisual=originalImage;drawTile=originalTile;USE_TILE_IMAGES=originalTiles
        undergroundDiscovered[testWorkshop.y][testWorkshop.x]=oldSeen
        Object.assign(player,origin);invalidateUndergroundFov();snapCameraToPlayer();render()
      }
      window.started=turnCount;lootSkeletonOrForage()
    })()`))
    cy.get('#campOverlay').should('be.visible').and('contain.text','Dwarven Workshop')
    cy.get('#campOverlay .panelbox').should($box=>{
      const style=$box[0].ownerDocument.defaultView.getComputedStyle($box[0])
      expect(style.backgroundImage).to.include('linear-gradient')
      expect(style.borderRadius).to.equal('8px')
    })
    if (width === 390) {
      cy.get('#campOverlay').should($overlay=>{
        const win=$overlay[0].ownerDocument.defaultView
        const style=win.getComputedStyle($overlay[0])
        expect($overlay[0].classList.contains('workshop-overlay')).to.equal(true)
        expect(['flex-end', 'flow-end', 'end']).to.include(style.alignItems)
        expect(style.backgroundColor).to.equal('rgba(18, 12, 8, 0.74)')
        expect(win.getComputedStyle(win.document.body).backgroundColor).to.equal('rgb(11, 9, 6)')
      })
      cy.get('#campOverlay .panelbox').should($box=>{
        const bounds=$box[0].getBoundingClientRect()
        const win=$box[0].ownerDocument.defaultView
        const canvas=win.document.querySelector('#stage canvas#game').getBoundingClientRect()
        expect(bounds.bottom).to.be.closeTo(win.innerHeight-12,2)
        expect(bounds.top).to.be.at.least(canvas.bottom)
      })
    }
    cy.contains('#campOverlay button','Close').should($button=>{
      const style=$button[0].ownerDocument.defaultView.getComputedStyle($button[0])
      expect(style.borderRadius).to.equal('4px')
      expect(style.transition).to.include('background-color')
      expect(style.backgroundColor==='rgb(239, 239, 239)'&&
        style.backgroundImage==='none').to.equal(false)
    })
    cy.get('#campOverlay').should('contain.text','Wasp Wax: 0/1')
    cy.contains('#campOverlay button','Craft · 5 turns').should('be.disabled')
    cy.contains('#campOverlay button','Close').click()
    cy.window().then(win=>win.eval(`addInventoryItem("waspWax");lootSkeletonOrForage();
      window.workshopSounds=[];window.originalWorkshopPlay=LootAudio.play;
      LootAudio.play=cue=>workshopSounds.push(cue);replayAnimationsDisabled=false`))
    cy.contains('#campOverlay button','Craft · 5 turns').should('be.enabled').click()
    cy.window().should(win=>{
      expect(win.eval('player.inventory.filter(i=>i.kind==="waterskin").length')).to.eq(1)
      expect(win.eval('turnCount-started')).to.eq(5)
      expect(win.eval('player.inventory.some(i=>i.kind==="shedSkin"||i.kind==="waspWax")')).to.eq(false)
      expect(win.eval('workshopSounds.filter(cue=>cue==="workshopComplete").length')).to.eq(1)
    })
    cy.window().then(win=>win.eval('LootAudio.play=originalWorkshopPlay;replayAnimationsDisabled=true'))
  })
  it('shows the result of Salvage before dismantling the selected item', () => {
    cy.window().then(win=>win.eval(`(() => {
      const brass = {...artifactGearBase('Brass Armor').base, kind:'armor', base:'Brass Armor'}
      const spear = {...artifactGearBase('Spear').base, kind:'weapon', base:'Spear'}
      const source = makeArtifactTrinket('Mallet',ARTIFACT_EFFECTS[0],0,'salvage')
      player.inventory.push(brass,spear,source)
      window.started=turnCount
      lootSkeletonOrForage()
    })()`))
    cy.get('#campOverlay select[aria-label="Salvage equipment"]').as('salvageEquipment')
    cy.get('@salvageEquipment').find('option').should('have.length',2)
    cy.get('@salvageEquipment').select('Brass Armor [T2]')
    cy.get('#campOverlay').should('contain.text','2 × Iron Piece')
    cy.contains('#campOverlay button','Salvage · 5 turns').click()
    cy.window().should(win=>{
      expect(win.eval("Campfires.count('ironPiece')")).to.eq(2)
      expect(win.eval("player.inventory.some(item=>item.base==='Spear')")).to.eq(true)
      expect(win.eval("player.inventory.some(item=>item.base==='Brass Armor')")).to.eq(false)
      expect(win.eval('turnCount-started')).to.eq(5)
    })
  })

  it('previews a crystal effect and equips the upgraded bow', () => {
    cy.window().then(win=>win.eval(`(() => {
      window.inlayBow=makeBowItem('Short Bow')
      player.inventory=[inlayBow,createItem('quartz',{count:2}),createItem('arrows',{count:1}),
        makeArtifactTrinket('Mallet',ARTIFACT_EFFECTS[0],0,'crystal_inlay')]
      lootSkeletonOrForage()
    })()`))
    cy.get('#campOverlay select[aria-label="Crystal Inlay equipment"]').select('Short Bow [T1]')
    cy.get('#campOverlay select[aria-label="Crystal Inlay material"]').select('quartz')
    cy.get('#campOverlay').should('contain.text','+1 Ranged ATK')
    cy.contains('#campOverlay button','Crystal Inlay · 5 turns').click()
    cy.window().should(win=>{
      expect(win.eval("Campfires.count('quartz')")).to.eq(1)
      expect(win.eval('bowRangedAtk(inlayBow)')).to.eq(10.2)
      expect(win.eval('inlayBow.inlaidCrystal')).to.eq('quartz')
    })
    cy.contains('#campOverlay button','Close').click()
    cy.window().then(win=>win.eval('equipItem(player.inventory.indexOf(inlayBow))'))
    cy.window().should(win=>{
      expect(win.eval('player.equip.weapon === inlayBow')).to.eq(true)
      expect(win.eval('ArtifactCraftwork.isMagicalGear(equippedShortBow())')).to.eq(true)
    })
  })

  it('forges, reforges and collects a Maker’s Madness weapon at the anvil', () => {
    cy.window().then(win=>win.eval(`(() => {
      const offering = {...artifactGearBase('Pelt Shield').base,kind:'shield',base:'Pelt Shield'}
      player.inventory=[offering,createItem('ironPiece'),
        makeArtifactTrinket('Mallet',ARTIFACT_EFFECTS[0],0,'makers_madness')]
      player.makersMadness={stage:'awake',until:turnCount+400}
      window.forgeStart=turnCount
      updateHud()
    })()`))
    cy.get('[data-status="makers-madness"]').should('contain.text','400t')
    cy.window().then(win=>win.eval('lootSkeletonOrForage()'))
    cy.get('#campOverlay select[aria-label="Maker’s Madness equipment"]').select('Pelt Shield [T2]')
    cy.contains('#campOverlay','Forge a tier 3 melee weapon')
    cy.contains('#campOverlay button','Maker’s Madness · 5 turns').click()
    cy.contains('#campOverlay button','Reforge weapon · 5 turns').should('be.enabled').click()
    cy.contains('#campOverlay button','Take weapon').should('be.enabled').click()
    cy.window().should(win=>{
      expect(win.eval('turnCount-forgeStart')).to.eq(10)
      expect(win.eval("Campfires.count('ironPiece')")).to.eq(0)
      expect(win.eval("player.inventory.filter(item=>item.kind==='weapon'&&item.tier===3&&item.mod).length")).to.eq(1)
      expect(win.eval('player.makersMadness')).to.eq(undefined)
      expect(win.eval("activePlayerStatuses().some(s=>s.id==='makers-madness')")).to.eq(false)
    })
  })

  it('interrupts work without consuming ingredients and forbids cross-floor interaction',()=>{
    cy.window().then(win=>win.eval(`(() => {
      addInventoryItem('waspWax')
      const originalTurn=enemyTurn,originalNpc=npcTurn,play=LootAudio.play,sounds=[]
      try{
        replayAnimationsDisabled=false;LootAudio.play=cue=>sounds.push(cue)
        enemyTurn=()=>{turnCount++};npcTurn=()=>{}
        checkWorkshop(Crafting.perform(testWorkshop,'waterskin'),'work started')
        checkWorkshop(player.crafting.progress===1,'one committed turn')
        enemyTurn=()=>{turnCount++;artifactLosePlayerHp(1);player.hp=1000}
        checkWorkshop(Crafting.perform(testWorkshop,'waterskin'),'next turn executed')
        checkWorkshop(player.crafting===null&&Campfires.count('shedSkin')===1&&Campfires.count('waspWax')===1,
          'damage interrupts despite recovery')
        currentZ=-4
        checkWorkshop(!Crafting.perform(testWorkshop,'waterskin'),'same coordinates on another floor are not a workshop')
        checkWorkshop(!sounds.includes('workshopComplete'),'unfinished and invalid work is silent')
      } finally {
        enemyTurn=originalTurn;npcTurn=originalNpc;LootAudio.play=play;replayAnimationsDisabled=true
      }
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
      checkWorkshop(await ITEM_ACTION_HANDLERS.fillWaterskin(0)&&first.portions===5&&second.portions===0,
        'fill while standing in river')
      player.berryRegenTurns=299
      checkWorkshop(await ITEM_ACTION_HANDLERS.drinkWaterskin(0)&&first.portions===4&&player.berryRegenTurns===398,
        'one portion may cross the soft cap')
      checkWorkshop(!await ITEM_ACTION_HANDLERS.drinkWaterskin(0)&&first.portions===4,'fullness blocks drinking')
      const id=first.replayId
      checkWorkshop(await ITEM_ACTION_HANDLERS.fillWaterskin(0)&&first.portions===5&&first.replayId===id,'partial refill retains identity')
      checkWorkshop(await ITEM_ACTION_HANDLERS.emptyWaterskin(0)&&first.portions===0&&first.liquid==='empty','empty retains vessel')
      checkWorkshop(itemSellValue(first)===50,'empty skin resale value')
    })()`))
  })
  it('lists nearby barrels and workshops and shows Drunk in both rendering modes',()=>{
    cy.window().then(win=>win.eval(`(() => {
      window.testBarrel=caveDecorations.find(p=>Waterskins.isBarrel(p)&&p.level===-3)
      testBarrel.alePortions=Waterskins.barrelCapacity() // the fixture was saved when barrels held five
      const approach=DIRS8.map(([dx,dy])=>({x:testBarrel.x+dx,y:testBarrel.y+dy})).find(p=>isWalkableForPlayer(p.x,p.y))
      player.x=approach.x;player.y=approach.y;player.inventory=[createItem('waterskin')]
      invalidateUndergroundFov();snapCameraToPlayer()
      inspectStation(testBarrel,'Dwarven Ale Barrel','portions of ale')
      const originalLog=log, originalDecorations=caveDecorations, lines=[]
      try {
        log=message=>lines.push(message)
        const level={level:currentZ,levelKind:currentLevelKind(),caveIndex:currentCave}
        caveDecorations=[
          {...level,x:player.x,y:player.y+1,kind:'alcohol-barrel',alePortions:10},
          {...level,x:player.x+1,y:player.y,kind:'workshop'},
          {...level,x:player.x-1,y:player.y,kind:'web'},
          {...level,level:-4,x:player.x,y:player.y-1,kind:'minesupport'}
        ]
        describeSurroundings()
        const summary=lines.find(line=>line.startsWith('You notice ')) || ''
        checkWorkshop(summary.includes('a dwarven ale barrel to the south') &&
          summary.includes('a dwarven workshop to the east') && summary.includes('a web to the west'),
          'one inspection lists each visible decoration alongside other nearby objects')
        checkWorkshop(!summary.includes('mine support'),'scenery from a different floor stays out of the summary')
      } finally {log=originalLog;caveDecorations=originalDecorations}
      toggleInv(true)
    })()`))
    cy.contains('#invOverlay button','Fill').should('be.enabled').click()
    cy.window().should(win=>{
      expect(win.eval('testBarrel.alePortions')).to.eq(5)
      expect(win.eval('player.inventory[0].portions')).to.eq(5)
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
