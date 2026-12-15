function beginRareHuntGame(name = 'Rare Hunt Tester') {
  cy.viewport(1440, 900)
  cy.visit('/')
  cy.get('#raceOverlay .panelbox').should('be.visible')
  cy.window().then(win => win.eval('WORLD_SEED = 246813579; rngState = WORLD_SEED'))
  cy.get('#raceName').clear().type(name)
  cy.get('#btnBegin').click()
  cy.get('#loadingOverlay', {timeout: 60000}).should($overlay => {
    expect($overlay.text(), 'world generation status').not.to.include('failed')
    expect($overlay, 'world generation finished').not.to.be.visible
  })
  cy.window().should(win => expect(win.eval('worldGenerating')).to.equal(false))
}

describe('Old Hunter rare Tracking hunt and Echo-Blight Horn', () => {
  beforeEach(() => beginRareHuntGame())

  it('excludes rare and far-traveling targets from new ordinary quests while preserving an active quest', () => {
    cy.window().then(win => win.eval(`(() => {
      replayRecording=false; currentZ=0; map=surfaceMap
      const make=(id,baseName,wander,extra={})=>({id,baseName,name:'Fierce '+baseName,
        tier:3,level:0,alive:true,x:spawnPoint.x,y:spawnPoint.y,wander,prefix:{name:'Fierce'},equipment:{name:'Axe'},...extra})
      enemies=[make('ordinary','Kveld','roam'),make('promoted','Kveld','far'),
        make('rare','GAUR','homeReturn',{alarmed:true,level:-1}),
        make('quarry','GAUR','far',{isRareQuarry:true}),make('far','Chupacabra','far')]
      groundItems=[]
      oldHunterQuest={id:'existing-quest',type:'kill_specific',state:'active',targetEnemyId:'rare'}
      const before=JSON.stringify(oldHunterQuest)
      for(const z of [0,-1]) {
        currentZ=z
        const ids=hunterLivingEnemies().map(e=>e.id)
        if(JSON.stringify(ids)!==JSON.stringify(['ordinary'])) throw new Error('target exclusions independent of level/alarm')
        const candidates=hunterCandidates()
        if(!candidates.length || candidates.some(q=>q.targetEnemyId!=='ordinary' || q.targetEnemyIds)) throw new Error('only ordinary quest targets')
        generateOldHunterQuest()
        if(JSON.stringify(oldHunterQuest)!==before) throw new Error('existing active quest altered')
      }
      currentZ=0
    })()`))
  })

  it('always gives an ordinary specific-kill target a real prefix before describing it', () => {
    cy.window().then(win => win.eval(`(() => {
      const tmpl=ENEMY_TEMPLATE_BY_NAME.Harpy
      const e=addEnemy({...tmpl,id:'test-hunter-harpy',name:tmpl.name,baseName:tmpl.name,
        x:player.x+3,y:player.y+3,homeX:player.x+3,homeY:player.y+3,
        homeTileType:'hill',level:0,alive:true,hp:tmpl.hp,maxHp:tmpl.hp,
        atk:tmpl.atk,def:tmpl.def,spd:tmpl.spd,prefix:null,equipment:null})
      const oldCandidates=hunterCandidates,oldChance=chance,oldQuest=oldHunterQuest
      try {
        oldHunterQuest=null
        hunterCandidates=()=>[{type:'kill_specific',targetEnemyId:e.id,targetName:e.name,rewardXp:100}]
        chance=()=>false // choose killing quest rather than an investigation
        const q=generateOldHunterQuest()
        if(!e.prefix || e.prefix==='Champion' || !e.name.startsWith(e.prefix+' Harpy'))
          throw Error('first named quarry must have an actual non-Champion prefix')
        if(q.targetName!==e.name || q.targetEnemyId!==e.id)
          throw Error('Hunter dialogue tracks the full prefixed name and exact original target')
        if(!e.prefixBase || !e.abilities.includes('fly'))
          throw Error('promotion retains abilities and a pre-prefix stat snapshot')
        const saved=buildSaveObject().enemies.find(enemy=>enemy.id===e.id)
        if(saved.prefix!==e.prefix || saved.name!==e.name)
          throw Error('prefixed quest quarry persists in the current save')
      } finally {
        hunterCandidates=oldCandidates;chance=oldChance;oldHunterQuest=oldQuest
      }
    })()`))
  })

  it('preserves active hunts on load and credits only the required targets', () => {
    cy.window().then(win => win.eval(`(() => {
      const target = enemies.find(e => e.alive && e.id)
      if (!target) throw Error('missing test quarry')
      oldHunterQuest = {id:'hunter_1',type:'kill_specific',state:'active',progress:0,
        targetEnemyId:target.id,targetName:target.name,rewardXp:100}
      oldHunterQuestSerial = 1
      const save = JSON.parse(JSON.stringify(buildSaveObject()))
      enemies = [] // simulate loading into a fresh session
      loadGameFromObject(save)
      const check = (ok,msg) => {if (!ok) throw Error(msg)}
      check(oldHunterQuest.state==='active' && oldHunterQuest.progress===0,'load must not complete hunt')
      check(hunterTargetEnemy(oldHunterQuest)?.id===target.id,'exact quarry restored')
      const restored = hunterTargetEnemy(oldHunterQuest)
      const decoy = {...target,id:'decoy',alive:true}
      restored.alive = false
      enemies.push(decoy)
      check(hunterTargetEnemy(oldHunterQuest)===null && oldHunterQuest.targetEnemyId===target.id,
        'missing quarry cannot retarget same-name decoy')
      restored.alive = true
      enemies.pop()
      onOldHunterEnemyKilled({...target,id:'decoy'})
      check(!hunterQuestReadyToTurnIn(oldHunterQuest),'same-name decoy cannot complete hunt')
      onOldHunterEnemyKilled(target)
      check(hunterQuestReadyToTurnIn(oldHunterQuest),'exact target completes hunt')
      oldHunterQuest={type:'kill_group',state:'active',progress:0,required:2,targetEnemyIds:['a','b']}
      onOldHunterEnemyKilled({id:'a'})
      check(oldHunterQuest.progress===1 && !hunterQuestReadyToTurnIn(oldHunterQuest),'partial group hunt')
      onOldHunterEnemyKilled({id:'unrelated'})
      check(oldHunterQuest.progress===1,'unrelated kill ignored')
      onOldHunterEnemyKilled({id:'b'})
      check(hunterQuestReadyToTurnIn(oldHunterQuest),'full group hunt')
      const beforeRep = WanderingTravellers.reputationPoints()
      interactOldHunter()
      check(WanderingTravellers.reputationPoints() === beforeRep + 1, 'first hunt grants reputation')
    })()`))
  })

  it('offers the post-Tracking hunt, spawns one qualifying quarry near an edge, and requires that exact beast', () => {
    cy.window().then(win => {
      const result = win.eval(`(() => {
        replayRecording = false; replayPlaying = false; replayAnimationsDisabled = true
        currentZ = 0; map = surfaceMap
        const hunter = npcs.find(n => n.name === 'Old Hunter')
        player.trackingLearned = true
        oldHunterQuest = {id:'hunter_40', type:'investigate_area', state:'completed'}
        if (!npcMenuOptions(hunter).some(option => option.id==='quest' && option.label==='Take a rare hunt') ||
            !npcMenuOptions(hunter).some(option => option.id==='gossip'))
          throw Error('hunter conversation does not separate forest gossip and rare hunt')
        oldHunterQuestSerial = 40
        const markerBefore = oldHunterHasNewDialogue()
        // Capture valid sites before the quest adds its quarry to the occupied tiles.
        const reachable = hunterReachableSurfaceTiles()
        const sitesByName = new Map(hunterRareTemplates().map(tmpl =>
          [tmpl.name, hunterRareSpawnSites(tmpl, reachable)]))
        const enemyIdsBefore = new Set(enemies.map(e => e.id))
        const play=LootAudio.play,sounds=[]
        const hearQuest=()=>{
          replayAnimationsDisabled=false;LootAudio.play=cue=>sounds.push(cue)
          try {interactOldHunter()}
          finally {LootAudio.play=play;replayAnimationsDisabled=true}
        }
        hearQuest()
        if (sounds.filter(cue=>cue==='questStart').length!==1) throw Error('rare hunt acceptance cue missing')
        const q = oldHunterQuest
        const newEnemyIds = enemies.filter(e => !enemyIdsBefore.has(e.id)).map(e => e.id)
        const target = enemies.find(e => e.id === q.targetEnemyId)
        const tmpl = ENEMY_TEMPLATE_BY_NAME[target.baseName]
        const edgeDistance = Math.min(target.x, target.y, MAP_W - 1 - target.x, MAP_H - 1 - target.y)
        const village = villageCenter || spawnPoint
        const villageDistance = Math.max(Math.abs(target.x - village.x), Math.abs(target.y - village.y))
        const preferredSites = sitesByName.get(tmpl.name)
        const minPreferredEdge = Math.min(...preferredSites.map(site => site.edgeDistance))
        const decoy = addEnemy({id:'rare-decoy', name:target.baseName, baseName:target.baseName,
          tier:target.tier, level:0, hp:1, maxHp:1, atk:1, def:0, spd:1, aggro:0,
          abilities: [], humanoid:false, x:hunter.x+5, y:hunter.y+5,
          homeX:hunter.x+5, homeY:hunter.y+5, homeTileType:'grass', alive:true,
          wander:'far', prefix:null, equipment:null})
        occupied.add(keyXY(decoy.x, decoy.y))
        killEnemy(decoy)
        const readyAfterDecoy = oldHunterQuest.state
        target.hp = 1
        killEnemy(target)
        const readyAfterTarget = oldHunterQuest.state
        if (!npcMenuOptions(hunter).some(option => option.id==='quest' && option.ready))
          throw Error('hunter reward option is not highlighted when quest is ready')
        const markerReady = oldHunterHasNewDialogue()
        const beforeRep = WanderingTravellers.reputationPoints()
        const beforeReward = player.totalXpEarned
        const expectedReward = Math.round(400 * xpMultiplier())
        hearQuest()
        hearQuest()
        if (sounds.filter(cue=>cue==='questComplete').length!==1) throw Error('rare hunt completion cue must play once')
        if (WanderingTravellers.reputationPoints() !== beforeRep + 1) throw Error('rare hunt grants one reputation')
        const horn = player.inventory.find(it => it.kind === 'echoBlightHorn')
        return {
          markerBefore,
          newEnemyIds,
          targetId:q.targetEnemyId,
          type:q.type,
          qualifies: tmpl.wander === 'far' && tmpl.humanoid === false && tmpl.ultraRare === true,
          targetName:target.baseName,
          targetMatches:q.targetName === target.baseName,
          initialDirectionFrozen: hunterDirection(q) === TRACK_DIRECTIONS[q.targetDirection],
          edgeDistance, minPreferredEdge, villageDistance,
          minimumDesiredDistance: Math.max(20, Math.floor(Math.min(MAP_W, MAP_H) * 0.35)),
          spawnInPreferredPool: preferredSites.some(site => site.x === q.spawnX && site.y === q.spawnY),
          readyAfterDecoy, readyAfterTarget, markerReady,
          reward:player.totalXpEarned - beforeReward, expectedReward,
          completed:oldHunterQuest.state,
          markerAfter:oldHunterHasNewDialogue(),
          horn: horn && {name:horn.name, kind:horn.kind},
          hornDefinition:itemDefinition('echoBlightHorn')
        }
      })()`)
      expect(result.markerBefore, 'Hunter ! before receiving rare hunt').to.equal(true)
      expect(result.type).to.equal('rare_hunt')
      expect(result.newEnemyIds, 'hunt adds exactly its designated quarry').to.deep.equal([result.targetId])
      expect(result.qualifies).to.equal(true)
      expect(result.targetMatches).to.equal(true)
      expect(result.initialDirectionFrozen).to.equal(true)
      expect(result.spawnInPreferredPool).to.equal(true)
      expect(result.edgeDistance, 'quarry uses closest available edge band').to.be.at.most(result.minPreferredEdge + 3)
      expect(result.villageDistance, 'quarry is deliberately far from village').to.be.at.least(result.minimumDesiredDistance)
      expect(result.readyAfterDecoy, 'same-species decoy must not complete hunt').to.equal('active')
      expect(result.readyAfterTarget).to.equal('ready')
      expect(result.markerReady, 'Hunter ! when quest can be delivered').to.equal(true)
      expect(result.reward).to.equal(result.expectedReward)
      expect(result.completed).to.equal('completed')
      expect(result.markerAfter, 'no ! after rare hunt is fully completed').to.equal(false)
      expect(result.horn).to.deep.equal({name:'Echo-Blight Horn', kind:'echoBlightHorn'})
      expect(result.hornDefinition.actions).to.deep.equal([{label:'Use', handler:'echoBlightHorn'}])
      expect(result.hornDefinition.icon).to.equal('img/icons/echo-blight-horn.svg')
    })
  })

  it('includes beasts at 40 tiles and excludes beasts at 41 tiles', () => {
    cy.window().then(win => win.eval(`(() => {
      const previous = {enemies, log, consumeItemTurn, spawnHornSoundAnim}
      const messages = []
      try {
        log = text => messages.push(text)
        consumeItemTurn = () => {}; spawnHornSoundAnim = () => {}
        player.inventory = [createItem('echoBlightHorn')]
        const beast = distance => ({id:'boundary',alive:true,humanoid:false,level:currentZ,
          x:player.x+distance,y:player.y})
        for (const distance of [40,41]) {
          enemies = [beast(distance)]; messages.length = 0
          delete player.inventory[0].lastUseTotalXp
          useEchoBlightHorn(0)
          const answers = messages.filter(text => text.startsWith('You hear something answering'))
          if (answers.length !== (distance === 40 ? 1 : 0)) throw Error('horn boundary '+distance)
          if (distance === 41 && !messages.includes('Nothing answers.')) throw Error('out-of-range silence')
        }
      } finally {
        enemies=previous.enemies; log=previous.log
        consumeItemTurn=previous.consumeItemTurn; spawnHornSoundAnim=previous.spawnHornSoundAnim
      }
    })()`))
  })

  it('sounds the 3 closest distinct beast directions, enforces XP-gated reuse, persists cooldown, and replays deterministically', () => {
    cy.window().then(win => win.eval(`(async () => {
      replayRecording = false; replayPlaying = false; replayAnimationsDisabled = false
      currentZ = 0; map = surfaceMap
      player.x = spawnPoint.x; player.y = spawnPoint.y
      player.freezing = {active:false, turns:0}; player.curseDebuffs = []
      player.inventory = [createItem('echoBlightHorn')]
      const mk = (id,x,y,humanoid=false,level=0) => ({id,name:id,baseName:id,tier:1,level,alive:true,
        hp:10,maxHp:10,atk:1,def:0,spd:1,aggro:0,abilities: [],groundingLostAbilities:[],omensRootUntil:0,omensCurseUntil:0,omensWeakenUntil:0,spiritsWeakenUntil:0,
        humanoid,x,y,homeX:x,homeY:y,homeTileType:'grass',wander:false,prefix:null,equipment:null})
      enemies = [
        mk('east-near', player.x+5, player.y),
        mk('east-far', player.x+20, player.y),
        mk('northwest-beast', player.x-10, player.y-10),
        mk('southwest-beast', player.x-15, player.y+15),
        mk('south-beast', player.x, player.y+25),
        mk('south-humanoid', player.x, player.y+3, true),
        mk('outside-beast', player.x+41, player.y),
        mk('underground-beast', player.x+2, player.y, false, -1)
      ]
      occupied = new Set(enemies.filter(e=>e.level===0).map(e=>keyXY(e.x,e.y)))
      const beforeTurn = turnCount
      useEchoBlightHorn(0)
      const first = {
        turn:turnCount,
        lastUse:player.inventory[0].lastUseTotalXp,
        soundQueued:soundAnims.length > 0,
        log:document.getElementById('logpanel').textContent
      }
      const afterFirstTurn = turnCount
      useEchoBlightHorn(0)
      const blockedTurn = turnCount
      gainXp(1)
      useEchoBlightHorn(0)
      const afterXpTurn = turnCount
      const save = JSON.parse(JSON.stringify(buildSaveObject()))
      const savedLastUse = save.player.inventory.find(it=>it.kind==='echoBlightHorn').lastUseTotalXp
      loadGameFromObject(save)
      const loadedHorn = player.inventory.find(it=>it.kind==='echoBlightHorn')
      const loadedLastUse = loadedHorn.lastUseTotalXp
      const beforeBlockedAfterLoad = turnCount
      useEchoBlightHorn(player.inventory.indexOf(loadedHorn))
      const blockedAfterLoad = turnCount

      // A minimal replay fixture verifies the mutable horn cooldown is restored
      // from initialState and changed by the recorded use action itself. Keep one
      // real NPC so loading the snapshot does not invoke legacy NPC generation.
      enemies=[]
      const npcX=Math.min(MAP_W-2,spawnPoint.x+3), npcY=spawnPoint.y
      npcs=[{name:'Merchant',x:npcX,y:npcY,homeX:npcX,homeY:npcY,talkFreezeTurns:0}]
      occupied=new Set([keyXY(npcX,npcY)]); oldHunterQuest=null
      player.inventory=[createItem('echoBlightHorn')]
      player.totalXpEarned=123; player.xp=10; player.freezing={active:false,turns:0}; player.curseDebuffs=[]
      replayAnimationsDisabled=true; startReplayRecording()
      useEchoBlightHorn(0)
      const recorded=JSON.parse(JSON.stringify(replayData))
      const expected={lastUse:player.inventory[0].lastUseTotalXp,turn:turnCount}
      loadGameFromObject(recorded.initialState,{isReplayInit:true})
      replayAnimationsDisabled=true; replaySimulationMode=true; activeReplay=recorded
      replayPlaying=true; replayRecording=false; replayRngIndex=0
      try {
        for (const action of recorded.actions) await runReplayAction(action)
      } finally {
        replayPlaying=false; replaySimulationMode=false; activeReplay=null
      }
      const replayed={lastUse:player.inventory[0].lastUseTotalXp,turn:turnCount}
      return {beforeTurn,first,afterFirstTurn,blockedTurn,afterXpTurn,savedLastUse,loadedLastUse,
        beforeBlockedAfterLoad,blockedAfterLoad,expected,replayed}
    })()`)).then(result => {
      expect(result.first.turn).to.equal(result.beforeTurn + 1)
      expect(result.first.soundQueued, 'horn creates immediate visual sound effect').to.equal(true)
      expect(result.first.log).to.include('You hear something answering from east.')
      expect(result.first.log).to.include('You hear something answering from north-west.')
      expect(result.first.log).to.include('You hear something answering from south-west.')
      expect(result.first.log).not.to.include('You hear something answering from south.')
      expect((result.first.log.match(/You hear something answering from east\./g) || []).length,
        'same direction is reported only once').to.equal(1)
      expect((result.first.log.match(/You hear something answering from /g) || []).length,
        'horn reports at most 3 distinct directions').to.equal(3)
      expect(result.blockedTurn, 'reuse without new XP costs no turn').to.equal(result.afterFirstTurn)
      expect(result.afterXpTurn, 'new earned XP unlocks horn again').to.equal(result.afterFirstTurn + 1)
      expect(result.savedLastUse).to.equal(result.loadedLastUse)
      expect(result.blockedAfterLoad, 'cooldown survives save/load').to.equal(result.beforeBlockedAfterLoad)
      expect(result.replayed).to.deep.equal(result.expected)
    })
  })

  for (const width of [1440, 390]) {
    it(`shows the horn icon and Use action in inventory at ${width}px`, () => {
      cy.viewport(width, 900)
      cy.window().then(win => win.eval(`player.inventory=[createItem('echoBlightHorn')]; invTab='all'; toggleInv(true)`))
      cy.get('#invList .invitem').contains('Echo-Blight Horn').parent().as('hornRow')
      cy.get('@hornRow').find('button').contains('Use').should('be.visible').and('be.enabled')
      cy.window().then(win => {
        // Preloading replaces asset paths with blob URLs. Check the resolved
        // horn asset and successful decoding, rather than the URL's filename.
        const hornSrc = win.eval("imageSrc(itemIconPath('echoBlightHorn'))")
        cy.get('@hornRow').find('img').should('be.visible').and($image => {
          expect($image.attr('src'), 'resolved horn asset').to.equal(hornSrc)
          expect($image[0].complete, 'horn image loaded').to.equal(true)
          expect($image[0].naturalWidth, 'horn image decoded').to.be.greaterThan(0)
        })
      })
      cy.get('#invList').should($list => {
        expect($list[0].scrollWidth, 'horn row needs no horizontal scrolling').to.be.at.most($list[0].clientWidth)
      })
      cy.window().then(win => {
        const beforeTurn = win.eval('turnCount')
        cy.get('@hornRow').find('button').contains('Use').click()
        cy.window().should(win => {
          expect(win.eval('turnCount'), 'Use consumes one turn').to.equal(beforeTurn + 1)
          expect(win.eval("player.inventory.find(it => it.kind === 'echoBlightHorn').lastUseTotalXp"),
            'Use records the XP cooldown').to.be.a('number')
        })
        cy.get('#logpanel').should('contain.text', 'You blow the Echo-Blight Horn.')
      })
    })
  }
})
