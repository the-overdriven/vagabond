describe('Wandering merchant escorts', () => {
  it('offers a direction and opens the secret reward dialogue at the escort range', () => {
    cy.viewport(390, 740)
    cy.visit('/')
    cy.get('#raceOverlay .panelbox').should('be.visible')
    cy.get('#loadingOverlay').should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.escortScenario = save
      win.eval(`(() => {
        loadGameFromObject(escortScenario, {isReplayInit: true})
        raceOpen = false
        document.getElementById('raceOverlay').classList.remove('show')
        replayRecording = false
        currentZ = 0
        map = surfaceMap = Array.from({length: MAP_H}, () => Array(MAP_W).fill('grass'))
        grasslandTrees = new Set()
        spawnPoint = {x: Math.floor(MAP_W / 2), y: Math.floor(MAP_H / 2)}
        enemies = []
        groundItems = []
        caveDecorations = []
        tower = null
        player.x = 29
        player.y = 40
        player.gold = 0
        player.hp = 50
        const npc = {traveller: true, name: 'Escort Merchant', x: 30, y: 40, homeX: 30, homeY: 40,
          portraitSeed: 42, wealth: 'wealthy', traits: ['generous'], stockBudget: 900, stock: [],
          travelTarget: {x: 100, y: 40}, travelArrived: false, travelPath: [], talkFreezeTurns: 0}
        npcs = [npc]
        const region = Math.floor(npc.y * 3 / MAP_H) * 3 + Math.floor(npc.x * 3 / MAP_W)
        const regions = Array.from({length: 9}, () => ({total: 0, killed: 0, unlocked: false}))
        regions[region] = {total: 10, killed: 6, unlocked: false}
        WanderingTravellers.restoreRegions({regions, population: []})
        rebuildActiveLevelOccupancy()
        openNpcMenu(npc)
      })()`)
      delete win.escortScenario
    }))
    cy.get('#npcSpeech').should('contain.text', 'east').and('not.contain.text', 'gold')
    cy.get('[data-action="acceptEscort"]').click()
    cy.get('#escortStatus').should('be.visible').and('contain.text', 'Escort Merchant')
    cy.window().then(win => win.eval(`(async () => {
      const npc = npcs[0]
      npc.x = 99
      npc.travelPath = [{x: 100, y: 40}]
      player.x = 96
      consecutiveWaitTurns = 0
      rebuildActiveLevelOccupancy()
      const originalRng = rng
      try { rng = () => 0; await skipTurn() } finally { rng = originalRng }
    })()`))
    cy.get('#escortStatus').should('not.be.visible')
    cy.get('#npcOverlay').should('be.visible')
    cy.get('#npcSpeech').should('contain.text', 'Thank you for seeing me safely through').and('not.contain.text', '165 gold')
    cy.contains('#logpanel .good', 'You received 165 gold.', {timeout: 10000}).should('exist')
    cy.get('#hGold').should('have.text', '165')
    cy.window().should(win => {
      expect(win.eval('npcs.some(n => n.portraitSeed === 42)')).to.equal(true)
      expect(win.eval('WanderingTravellers.hasEscortThanks()')).to.equal(true)
    })
    cy.get('#btnNpcGoodbye').click()
    cy.get('#npcOverlay').should('not.be.visible')
    cy.window().should(win => {
      expect(win.eval('WanderingTravellers.reputationDiscount()')).to.equal(0)
      expect(win.eval('WanderingTravellers.hasEscortThanks()')).to.equal(false)
      const merchants = win.eval('npcs.filter(n => n.traveller)')
      expect(merchants).to.have.length(1)
      expect(merchants[0].portraitSeed).not.to.equal(42)
      expect(Math.max(Math.abs(merchants[0].x - 100), Math.abs(merchants[0].y - 40))).to.be.greaterThan(50)
    })
    cy.window().then(win => win.eval('toggleInv(true)'))
    cy.contains('#statGrid .row', 'Reputation').find('b').should('have.text', '0')
    cy.window().then(win => {
      const result = win.eval(`(() => {
        WanderingTravellers.recordMerchantSpend(600)
        const state = WanderingTravellers.serializeEscort()
        WanderingTravellers.restoreEscort(state)
        WanderingTravellers.recordMerchantSpend(1900)
        return WanderingTravellers.serializeEscort()
      })()`)
      expect(result.reputation).to.equal(2)
      expect(result.merchantSpend).to.equal(500)
    })
    cy.window().then(win => win.eval(`(() => {
      const state = WanderingTravellers.serializeRegions()
      const region = state.regions.findIndex(r => r.killed === 6)
      state.population.push(['credited-kill', region], ['later-kill', region], ['uncredited-kill', region])
      WanderingTravellers.restoreRegions(state)
      WanderingTravellers.recordDeath({id: 'uncredited-kill'}, false)
      WanderingTravellers.recordDeath({id: 'credited-kill'}, true)
      WanderingTravellers.recordDeath({id: 'later-kill'}, true)
    })()`))
    cy.contains('#logpanel .region-cleared', 'the roads of this land are safe once more')
      .should('have.css', 'color', 'rgb(255, 255, 255)')
    cy.window().then(win => {
      expect(win.eval('WanderingTravellers.reputationPoints()')).to.equal(3)
    })
  })
})
