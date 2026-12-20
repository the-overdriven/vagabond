describe('Witch conversations and workings', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.get('#loadingOverlay',{timeout:60000}).should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.__witchFixture = save
      win.eval(`loadGameFromObject(window.__witchFixture,{isReplayInit:true});
        closeRaceSelect();replayRecording=false;replayPlaying=false;
        currentZ=0;map=surfaceMap;player.x=40;player.y=40;
        map[40][40]='grass';map[40][41]='swamp';map[40][42]='witchhut';
        map[41][41]='swamppool';
        player.inventory=[createItem('waterskin',{liquid:'ale',portions:2})];
        player.witchMet=false;player.witchUnlocked=false;player.witchFreeService=false;
        player.witchWardTurns=0;player.hp=player.maxHp=100;
        npcs=[{name:'Witch',portrait:'witch',x:41,y:40,homeX:41,homeY:40,free:false}];
        replayAnimationsDisabled=true;`)
      delete win.__witchFixture
    }))
  })

  for (const width of [1440,390]) {
    it(`shows a deterministic ale gate and waives the first ritual at ${width}px`, () => {
      cy.viewport(width,900)
      cy.window().then(win => win.eval(`(() => {
        window.witchOpeningRng=rngState;
        const grass=playerTerrainSpeed('grass');
        if(playerTerrainSpeed('swamp')!==grass-2||
           playerTerrainSpeed('swamppool')!==grass-3)
          throw Error('Swamp terrain speed penalties are wrong');
        if(npcCanTraverseSurface(41,41))
          throw Error('NPC can enter a shallow swamp pool');
        const backgrounds=PLAYER_TERRAIN_BACKGROUNDS.swamp;
        if(backgrounds.length!==5 || !['swamp','swamppool','witchhut'].every(tile=>{
          const x=tile==='witchhut'?42:41,y=tile==='swamppool'?41:40;
          return backgrounds.includes(playerTerrainBackgroundPath(x,y));
        }))
          throw Error('Swamp portrait background is missing');
        if(!openNpcMenu(npcs[0]))throw Error('Witch menu did not open');
        if(!WITCH_LINES.first.includes(document.getElementById('npcSpeech').textContent))
          throw Error('first conversation line is not from its pool');
      })()`))
      cy.get('#npcChoices').contains('button','Offer a drink').click()
      cy.window().should(win => {
        expect(win.eval('player.witchUnlocked && player.witchFreeService')).to.equal(true)
        expect(win.eval("player.inventory.some(item=>item.kind==='waterskin')")).to.equal(false)
        expect(win.eval('WITCH_LINES.ale.includes(document.getElementById("npcSpeech").textContent)')).to.equal(true)
        expect(win.eval('player.drunkTurns')).to.equal(0)
      })
      cy.get('#npcChoices').contains('button','Ward against poison').click()
      cy.get('#npcChoices').contains('button','Hand ingredients').click()
      cy.window().should(win => {
        expect(win.eval('player.witchWardTurns')).to.equal(0)
        expect(win.eval('player.witchFreeService')).to.equal(false)
        expect(win.eval("player.inventory.some(i=>i.kind==='venomWardPotion')")).to.equal(true)
        expect(win.eval("itemIconPath('venomWardPotion')")).to.equal('img/tiles/strange-green-potion.png')
      })
      cy.window().then(win => win.eval(`(() => {
        const saved=buildSaveObject(),rng=rngState;
        loadGameFromObject(saved,{isReplayInit:true});
        if(rngState!==rng||!player.witchUnlocked||player.witchFreeService||player.witchWardTurns!==0||
           !player.inventory.some(i=>i.kind==='venomWardPotion'))
          throw Error('Witch vial or RNG did not survive load');
        enemies=[];window.wardBaseDef=playerDef();window.wardStart=turnCount;
      })()`))
      cy.window().then(win=>win.eval("ITEM_ACTION_HANDLERS.venomWardPotion(player.inventory.findIndex(i=>i.kind==='venomWardPotion'))"))
      cy.window().should(win=>{
        expect(win.eval('player.witchWardTurns')).to.equal(99)
        expect(win.eval('playerDef()')).to.equal(win.eval('wardBaseDef-2'))
        expect(win.eval('turnCount-wardStart')).to.equal(1)
        expect(win.eval("player.inventory.some(i=>i.kind==='venomWardPotion')")).to.equal(false)
      })
    })
  }

  for (const width of [1440,390]) {
    it(`renders the blocking dry-swamp cauldron in tile and ASCII modes at ${width}px`, () => {
      cy.viewport(width,900)
      cy.window().then(win => {
        const result=win.eval(`(()=>{
          const old={USE_TILE_IMAGES,drawTerrainVisualStack,fillText:ctx.fillText,rng:rngState}
          const x=41,y=39,k=keyXY(x,y),oldTile=map[y][x],oldUnder=tileUnderlays[k],oldSeen=discovered[y][x]
          map[y][x]='witchcauldron';tileUnderlays[k]='swamp';discovered[y][x]=true
          let tileDraws=0,asciiGlyphs=0
          drawTerrainVisualStack=(...args)=>{
            if(args[2]==='witchcauldron')tileDraws++
            return old.drawTerrainVisualStack(...args)
          }
          ctx.fillText=function(text,...rest){
            if(text==='⚱')asciiGlyphs++
            return old.fillText.call(this,text,...rest)
          }
          try {
            USE_TILE_IMAGES=true
            stopCameraAnimation();snapCameraToPlayer();invalidateUndergroundFov();render()
            const imageOk=!!resolveVisualImage(RENDER_STYLE.terrainTiles.witchcauldron)
            const tileStackDraws=tileDraws
            tileDraws=0;asciiGlyphs=0
            USE_TILE_IMAGES=false;invalidateUndergroundFov();render()
            return {imageOk,tileStackDraws,asciiGlyphs,walk:isWalkable(x,y),
              rngUnchanged:rngState===old.rng,base:RENDER_STYLE.terrainTiles.witchcauldron.baseTileKey}
          } finally {
            USE_TILE_IMAGES=old.USE_TILE_IMAGES;drawTerrainVisualStack=old.drawTerrainVisualStack
            ctx.fillText=old.fillText;map[y][x]=oldTile
            if(oldUnder===undefined)delete tileUnderlays[k];else tileUnderlays[k]=oldUnder
            if(oldSeen===undefined)delete discovered[y][x];else discovered[y][x]=oldSeen
            invalidateUndergroundFov();render()
          }
        })()`)
        expect(result.base).to.equal('swamp')
        expect(result.imageOk).to.equal(true)
        expect(result.tileStackDraws).to.be.greaterThan(0)
        expect(result.asciiGlyphs).to.be.greaterThan(0)
        expect(result.walk).to.equal(false)
        expect(result.rngUnchanged).to.equal(true)
      })
    })
  }

  it('only offers a drink while carrying Dwarven Ale', () => {
    cy.window().then(win => win.eval(`player.inventory=[];
      if(!openNpcMenu(npcs[0]))throw Error('Witch menu did not open')`))
    cy.get('#npcChoices').contains('button','Offer a drink').should('not.exist')
    cy.window().then(win => win.eval(`player.inventory.push(createItem('waterskin',{liquid:'ale',portions:1}));
      renderNpcMenu()`))
    cy.get('#npcChoices').contains('button','Offer a drink').should('be.visible')
  })

  it('offers a cursed backpack trinket for cleansing', () => {
    cy.window().then(win => win.eval(`(() => {
      player.witchMet=true;player.witchUnlocked=true;player.witchFreeService=false
      player.inventory=[{kind:'artifact',artifactSlot:'trinket',noun:'Tooth',
        name:'The Doomed Tooth',identified:true,abilityId:'wheel_of_fortune',
        curse:{everyTurns:7,types:['gold','gold']},curseTimer:3},
        createItem('blightedRoot'),createItem('seashell')]
      if(!openNpcMenu(npcs[0])) throw Error('Witch menu did not open')
    })()`))
    cy.get('#npcChoices').contains('button','Lift a curse').click()
    cy.get('#npcChoices').contains('button','The Doomed Tooth').click()
    cy.window().then(win => {
      expect(win.eval(`player.inventory.length===1 &&
        player.inventory[0].name==='The Doomed Tooth' &&
        player.inventory[0].curse===null && player.inventory[0].curseTimer===0 &&
        player.inventory[0].abilityId==='wheel_of_fortune'`)).to.equal(true)
    })
  })

  it('lets the first free enchantment choose a scroll before confirming the working', () => {
    cy.window().then(win => win.eval(`(() => {
      player.witchMet=true;player.witchUnlocked=true;player.witchFreeService=true
      window.freeEnchantGear={...artifactGearBase('Dagger').base,kind:'weapon',base:'Dagger'}
      window.freeEnchantScroll=createItem('scrollOfSleep')
      player.inventory=[freeEnchantGear,freeEnchantScroll]
      ensureReplayItemIds()
      window.freeEnchantScrollDomain=Object.keys(ARTIFACT_ABILITIES.domains).find(domain=>
        ARTIFACT_ABILITIES.domains[domain].includes(SpellScrolls.power(freeEnchantScroll)))
      if(!openNpcMenu(npcs[0])) throw Error('Witch menu did not open')
    })()`))
    cy.get('#npcChoices').contains('button','Enchant equipment').click()
    cy.get('#npcChoices').contains('button','Dagger').click()
    cy.get('#npcChoices').contains('button','Scroll of Sleep').should('be.visible')
    cy.get('#npcChoices').contains('button','Any domain').should('be.visible')
    cy.get('#npcChoices').contains('button','Scroll of Sleep').click()
    cy.window().should(win => {
      expect(win.eval(`freeEnchantGear.kind==='artifact'&&freeEnchantGear.witchDomain===freeEnchantScrollDomain&&
        ARTIFACT_ABILITIES.domains[freeEnchantGear.witchDomain].includes(freeEnchantGear.abilityId)&&
        player.inventory.includes(freeEnchantScroll)&&player.inventory.includes(freeEnchantGear)&&
        !player.witchFreeService`)).to.equal(true)
    })
  })

  it('excludes initial surface enemies up to 15 tiles from the house', () => {
    cy.window().then(win => win.eval(`(() => {
      const saved={map,surfaceMap,spawnPoint,enemies,occupied,grasslandTrees,
        templates:ENEMY_TEMPLATES,config:WORLD_GEN_CONFIG,tilesPerEnemy:SURFACE_TILES_PER_ENEMY,
        bigBellPos}
      try {
        const x=Math.floor(MAP_W/2),y=Math.floor(MAP_H/2)
        map=Array.from({length:MAP_H},()=>Array(MAP_W).fill('water'))
        surfaceMap=map;map[y][x]='witchhut';map[y-1][x]='swamp'
        map[y][x+15]='swamp';map[y][x+16]='swamp'
        spawnPoint={x:2,y:2};enemies=[];occupied=new Set();grasslandTrees=new Set()
        bigBellPos=null;ENEMY_TEMPLATES=[saved.templates.find(t=>t.name==='Snake')]
        SURFACE_TILES_PER_ENEMY=1
        WORLD_GEN_CONFIG={...saved.config,surfaceEnemies:{...saved.config.surfaceEnemies,
          tierWeights:[1],groupChanceByTier:{},prefixChance:0}}
        reserveWitchSpawn();spawnEnemies()
        if(WORLD_GEN_CONFIG.swamp.enemyClearance!==15 || enemies.length!==1 ||
          enemies[0].x!==x+16 || enemies[0].y!==y)
          throw Error('Initial surface spawn must exclude the 15-tile ring')
      } finally {
        map=saved.map;surfaceMap=saved.surfaceMap;spawnPoint=saved.spawnPoint
        enemies=saved.enemies;occupied=saved.occupied;grasslandTrees=saved.grasslandTrees
        ENEMY_TEMPLATES=saved.templates;WORLD_GEN_CONFIG=saved.config
        SURFACE_TILES_PER_ENEMY=saved.tilesPerEnemy;bigBellPos=saved.bigBellPos
      }
    })()`))
  })
})
