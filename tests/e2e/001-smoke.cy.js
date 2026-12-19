// Starts a fresh game with the given character name and waits for the race
// overlay to close after world generation. Callers add their own assertions.
function beginNewGame(name = 'E2E Tester') {
  cy.visit('/')

  cy.get('#raceOverlay .panelbox')
    .should('be.visible')

  cy.get('#raceName')
    .clear()
    .type(name)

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

// Waits until ALL queued log messages have finished typing. This is given
// its own explicit timeout (rather than raising defaultCommandTimeout
// globally) so a slow log doesn't mask real failures elsewhere in the
// suite. The app itself skips the char-by-char animation under
// window.Cypress, so in practice this resolves almost immediately.
function waitForLogIdle() {
  cy.window()
    .its('__VAGABOND_E2E__')
    .invoke({ timeout: 15000 }, 'getLogState')
    .should((logState) => {
      expect(logState.isTyping).to.equal(false)
      expect(logState.queueLength).to.equal(0)
    })
}

function pressKey(overrides) {
  cy.window().trigger('keydown', { bubbles: true, ...overrides })
}

// Space = inspect surroundings.
function pressInspect() {
  pressKey({ key: ' ', code: 'Space', which: 32, keyCode: 32 })
}

const MOVEMENT_KEYS = {
  up: { key: 'w', code: 'KeyW', which: 87, keyCode: 87 },
  down: { key: 's', code: 'KeyS', which: 83, keyCode: 83 },
  left: { key: 'a', code: 'KeyA', which: 65, keyCode: 65 },
  right: { key: 'd', code: 'KeyD', which: 68, keyCode: 68 },
}

// Moves the player one tile in the given direction ('up' | 'down' | 'left' | 'right').
function pressMove(direction) {
  pressKey(MOVEMENT_KEYS[direction])
}

// Tab = toggle the inventory overlay.
function pressToggleInventory() {
  pressKey({ key: 'Tab', code: 'Tab', which: 9, keyCode: 9 })
}

// M = toggle the map overlay.
function pressToggleMap() {
  pressKey({ key: 'm', code: 'KeyM', which: 77, keyCode: 77 })
}

describe('Vagabond smoke test', () => {
  it('starts the game and inspects the Temple with Space', () => {
    const name = 'E2E Tester'
    beginNewGame(name)

    cy.get('#logpanel .good')
      .should('have.length.at.least', 1)
      .first()
      .should('have.text', `${name} the Human. +20% XP gain rate.`)

    // Verify the player is actually at the Temple.
    cy.window()
      .its('__VAGABOND_E2E__')
      .invoke('getState')
      .should((state) => {
        expect(state.currentZ).to.equal(0)
        expect(state.player.x).to.equal(state.spawnPoint.x)
        expect(state.player.y).to.equal(state.spawnPoint.y)
        expect(state.playerTile).to.equal('temple')
      })

    // Starting HUD stats for a fresh Human character.
    cy.get('#hLvl').should('have.text', '1')
    cy.get('#hptext').should('have.text', '50 / 50')
    cy.get('#hpbar').invoke('attr', 'style').should('include', 'width: 100%')
    cy.get('#xpbar').invoke('attr', 'style').should('include', 'width: 0%')
    cy.get('#hAtk').should('have.text', '2')
    cy.get('#hDef').should('have.text', '2')
    cy.get('#hSpd').should('have.text', '5')
    cy.get('#hMf').should('have.text', '0')
    cy.get('#hGold').should('have.text', '0')
    cy.get('#hDeaths').should('have.text', '0')

    waitForLogIdle()
    pressInspect()

    // Cypress will retry while the inspection text is being typed.
    cy.get('#logpanel .info')
      .should('contain', 'You are standing on the sacred ground of the Temple.')
  })

  it('loads a save and walks onto the dwarven gate', () => {
    cy.visit('/')

    cy.get('#raceOverlay .panelbox')
      .should('be.visible')

    cy.get('#btnLoad').click()

    // Path is resolved relative to the project root by selectFile, not the
    // fixtures folder (that's cy.fixture()'s behavior, not this one).
    cy.get('#fileLoad').selectFile('tests/saves/Tester_start.json', { force: true })

    cy.get('#raceOverlay')
      .should(($overlay) => {
        expect(Cypress.$('#logpanel .bad').text(), 'save load errors').not.to.include('Failed to load save file')
        expect($overlay).not.to.have.class('show')
      })

    // Save dimensions can be rectangular or rotated; do not hardcode the
    // dimensions of an older (pre-rotation) smoke fixture.
    cy.readFile('tests/saves/Tester_start.json').then(fixture => {
      cy.window().its('__VAGABOND_E2E__').invoke('getWorldShape').should(shape => {
        expect(shape.width).to.equal(fixture.mapWidth)
        expect(shape.height).to.equal(fixture.mapHeight)
      })
      cy.window().then(win => {
        const dimensions = win.eval(`(() => {
          const save = buildSaveObject()
          loadGameFromObject(save)
          return {savedWidth: save.mapWidth, savedHeight: save.mapHeight, width: MAP_W, height: MAP_H}
        })()`)
        expect(dimensions).to.deep.equal({savedWidth: fixture.mapWidth, savedHeight: fixture.mapHeight,
          width: fixture.mapWidth, height: fixture.mapHeight})
      })
    })

    cy.get('#logpanel .good')
      .should('have.length.at.least', 1)
      .first()
      .should($entry => expect($entry.text()).to.match(/^Game loaded\. Version: (?:[a-f0-9]{7}|unknown)$/i))

    waitForLogIdle()

    // Approach the actual gate rather than assuming that an old save places
    // the player exactly one step north of it.
    cy.window().then(win => {
      const approach = win.eval(`(() => {
        for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
          if (surfaceMap[y][x] !== 'dwarvengate') continue
          for (const [dx, dy] of [[0,1],[0,-1],[1,0],[-1,0]]) {
            const fromX = x - dx, fromY = y - dy
            if (!TILE[surfaceMap[fromY]?.[fromX]]?.walk ||
                surfaceMap[fromY][fromX] === 'dwarvengate') continue
            player.x = fromX
            player.y = fromY
            enemies = enemies.filter(e => e.x !== x || e.y !== y)
            occupied.delete(keyXY(x, y))
            snapCameraToPlayer()
            return {dx,dy}
          }
        }
        throw Error('No walkable approach to the dwarven gate')
      })()`)
      const direction = approach.dx === 1 ? 'right' : approach.dx === -1 ? 'left' :
        approach.dy === 1 ? 'down' : 'up'
      pressMove(direction)
    })
    cy.get('#logpanel .info').should('contain', 'You stand beneath the open dwarven gates')
  })

  it('opens the inventory and map overlays and switches between them', () => {
    beginNewGame()
    waitForLogIdle()

    cy.get('#invOverlay').should('not.have.class', 'show')
    cy.get('#mapOverlay').should('not.have.class', 'show')

    // Tab opens the inventory.
    pressToggleInventory()
    cy.get('#invOverlay').should('have.class', 'show')
    cy.get('#mapOverlay').should('not.have.class', 'show')
    cy.get('#statGrid .row').first().should('contain.text', 'Human').and('not.contain.text', '+20% XP gain rate')
    cy.window().then(win => {
      expect(win.eval('tileInspectInfo(player.x, player.y).html')).to.include('+20% XP gain rate')
    })

    // The inventory's "View Map" button swaps over to the map overlay.
    cy.get('#btnInvToMap').click()
    cy.get('#mapOverlay').should('have.class', 'show')
    cy.get('#invOverlay').should('not.have.class', 'show')

    // The map's "Inventory" button swaps back.
    cy.get('#btnMapToInv').click()
    cy.get('#invOverlay').should('have.class', 'show')
    cy.get('#mapOverlay').should('not.have.class', 'show')

    // Close the inventory, then open the map directly with 'M'.
    cy.get('#btnInvClose').click()
    cy.get('#invOverlay').should('not.have.class', 'show')

    pressToggleMap()
    cy.get('#mapOverlay').should('have.class', 'show')
    cy.get('#invOverlay').should('not.have.class', 'show')

    // 'M' again toggles the map closed.
    pressToggleMap()
    cy.get('#mapOverlay').should('not.have.class', 'show')
  })
  it('applies the NPC placement, merchant stock, Herbalist gift, and HUD polish rules', () => {
    beginNewGame('NPC Polish Tester')

    cy.get('#hAtk').parent().should('have.attr', 'title').and('contain', 'Attack')
    cy.get('#hDef').parent().should('have.attr', 'title').and('contain', 'Defense')
    cy.get('#hSpd').parent().should('have.attr', 'title').and('contain', 'Speed')
    cy.get('#hMf').parent().should('have.attr', 'title').and('contain', 'Magic Find')

    cy.window().then(win => {
      const state = win.eval(`(() => {
        const key = (x, y) => x + ',' + y
        const dirs = [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]]
        const dist = new Map([[key(spawnPoint.x, spawnPoint.y), 0]])
        const queue = [{x: spawnPoint.x, y: spawnPoint.y}]
        for (let head = 0; head < queue.length; head++) {
          const cur = queue[head]
          const d = dist.get(key(cur.x, cur.y))
          if (d >= 5) continue
          for (const [dx, dy] of dirs) {
            const x = cur.x + dx, y = cur.y + dy
            const k = key(x, y)
            if (dist.has(k) || !isWalkable(x, y)) continue
            const tile = surfaceMap[y][x]
            if (tile === 'river' || tile === 'water' || tile === 'forest') continue
            dist.set(k, d + 1)
            queue.push({x, y})
          }
        }
        const villageNpcNames = new Set(NPC_TEMPLATES
          .filter(t => t.name !== 'Drunk' && !t.placement)
          .map(t => t.name))
        const npcDistances = npcs
          .filter(n => villageNpcNames.has(n.name))
          .map(n => ({name:n.name, tile:surfaceMap[n.y][n.x], distance:dist.get(key(n.x,n.y)) ?? null}))
        const stock = Object.fromEntries(merchantStock
          .filter(i => ['homecomingscroll','idscroll','scrollOfInvisibility'].includes(i.kind))
          .map(i => [i.kind, i.count]))
        const weapons = merchantStock.filter(i => i.kind === 'weapon' && !i.mod && !i.merchantSold)
          .sort((a, b) => a.tier - b.tier)
          .map(i => ({tier:i.tier, base:i.base, price:itemBuyValue(i), resale:itemSellValue(i),
            catalogTier:WEAPONS.find(base => base.name === i.base)?.tier}))
        return {npcDistances, stock, weapons}
      })()`)
      for (const npc of state.npcDistances) {
        expect(npc.tile, npc.name + ' terrain').not.to.be.oneOf(['river', 'water'])
        expect(npc.distance, npc.name + ' walk distance').to.be.at.most(5)
      }
      expect(state.stock.homecomingscroll).to.equal(12)
      expect(state.stock.idscroll).to.equal(12)
      expect(state.stock.scrollOfInvisibility).to.equal(3)
      expect(state.weapons.map(w => [w.tier, w.price])).to.deep.equal([
        [1, 300], [2, 200], [3, 367], [4, 600],
      ])
      expect(state.weapons[0].base).to.equal('Short Bow')
      expect(state.weapons[3].base).to.equal('Two-handed Sword')
      for (const weapon of state.weapons) {
        expect(weapon.catalogTier, weapon.base).to.equal(weapon.tier)
        expect(weapon.price, weapon.base).to.be.greaterThan(weapon.resale)
      }
    })

    cy.window().then(win => {
      const gift = win.eval(`(() => {
        const herbalist = npcs.find(n => n.name === 'Herbalist')
        player.x = herbalist.x - 1
        player.y = herbalist.y
        const before = player.inventory.filter(i => i.kind === 'herb').reduce((n, i) => n + (i.count || 1), 0)
        openNpcMenu(herbalist)
        closeNpcMenu()
        const afterFirst = player.inventory.filter(i => i.kind === 'herb').reduce((n, i) => n + (i.count || 1), 0)
        openNpcMenu(herbalist)
        closeNpcMenu()
        const afterSecond = player.inventory.filter(i => i.kind === 'herb').reduce((n, i) => n + (i.count || 1), 0)
        const saved = buildSaveObject()
        return {before, afterFirst, afterSecond, savedFlag:saved.herbalistGiftGiven}
      })()`)
      expect(gift.afterFirst).to.equal(gift.before + 1)
      expect(gift.afterSecond).to.equal(gift.afterFirst)
      expect(gift.savedFlag).to.equal(true)
    })
  })

})
