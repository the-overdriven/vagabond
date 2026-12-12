describe('Far wandering after a chase', () => {
  it('rebuilds its route after the player escapes to water and never skips tiles', () => {
    cy.visit('/')
    // This test arranges its own scenario; no unrelated random world is needed.
    cy.get('#raceOverlay .panelbox').should('be.visible')
    cy.get('#loadingOverlay').should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.__scenarioBootstrap = save
      win.eval(`loadGameFromObject(window.__scenarioBootstrap, {isReplayInit:true});
        raceOpen=false;document.getElementById('raceOverlay').classList.remove('show')`)
      delete win.__scenarioBootstrap
    }))
    cy.window().should(win => expect(win.eval('worldGenerating')).to.equal(false))
    cy.window().then(win => {
      const result = win.eval(`(() => {
        replayAnimationsDisabled = true
        for (let y = 30; y <= 45; y++) for (let x = 30; x <= 55; x++) map[y][x] = 'grass'
        player.x = 40; player.y = 40
        const e = {name: 'Wolf', baseName: 'Wolf', x: 45, y: 40, homeX: 45, homeY: 40,
          level: currentZ, alive: true, wander: 'far', aware: true, aggro: 6,
          hp: 50, maxHp: 50, atk: 1, def: 0, spd: 1, tier: 1,
          farTargetX: 52, farTargetY: 40,
          farPath: [{x: 46, y: 40}, {x: 47, y: 40}]}
        enemies = [e]; npcs = []; occupied = new Set([keyXY(e.x, e.y)])
        const originalRng = rng
        try {
          beastTracks.clear()
          rng = () => 0.9
          enemyTurn()
          const chased = {x: e.x, y: e.y, routeCleared: e.farPath === null}
          player.x = 32; player.y = 32; map[32][32] = 'water'
          e.farPath = [{x: e.x + 5, y: e.y}]
          const positions = []
          for (let i = 0; i < 5; i++) {
            const before = {x: e.x, y: e.y}
            enemyTurn()
            positions.push({x: e.x, y: e.y,
              distance: Math.max(Math.abs(e.x - before.x), Math.abs(e.y - before.y)),
              occupied: occupied.has(keyXY(e.x, e.y))})
          }
          return {chased, positions, trackCount: beastTracks.size}
        } finally {
          rng = originalRng
        }
      })()`)
      expect(result.trackCount).to.equal(0) // rolls of 0.9 never pass the 3% track chance
      expect(result.chased.x).to.be.lessThan(45)
      expect(result.chased.routeCleared).to.equal(true)
      expect(result.positions.every(position => position.distance <= 1 && position.occupied)).to.equal(true)
      expect(result.positions.some(position => position.distance === 1)).to.equal(true)
      expect(result.positions[4].x).to.be.greaterThan(result.chased.x)
    })
    cy.readFile('tests/helpers/day-night-checks.js', 'utf8').then(source =>
      cy.window().then({timeout: 60000}, win => {
        win.eval(source)
        return win.eval('surfaceNightCatchupChecks()')
      }))
  })
})
