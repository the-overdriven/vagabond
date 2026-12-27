function beginStatusGame() {
  cy.visit('/')
  cy.get('#raceOverlay .panelbox').should('be.visible')
  cy.get('#raceName').clear().type('Status Tester')
  cy.get('#worldSizeSelect').select('XS')
  cy.window().then(win => win.eval('WORLD_SEED = 2053071745; rngState = WORLD_SEED'))
  cy.get('#btnBegin').click()
  cy.get('#loadingOverlay').should($overlay => {
    expect($overlay.text(), 'world generation status').not.to.include('failed')
    expect($overlay, 'world generation finished').not.to.be.visible
  })
  cy.get('#raceOverlay').should('not.have.class', 'show')
}

describe('Active player statuses', () => {
  it('lets Rooted characters use items but prevents movement', () => {
    beginStatusGame()
    cy.window().then(win => win.eval(`(async () => {
      const check=(ok,msg)=>{if(!ok) throw Error(msg)}
      replayAnimationsDisabled=true
      const oldEnemyTurn=enemyTurn, oldNpcTurn=npcTurn
      try {
        enemyTurn=()=>{}; npcTurn=()=>{}
        player.rootTurns=3; player.rootFlavor='generic'
        player.inventory=[createItem('potion', {count:1})]
        player.hp=Math.max(1,playerMaxHp()-15)
        const before={x:player.x,y:player.y}
        usePotion(0)
        check(player.hp===playerMaxHp() && !player.inventory.length,
          'Rooted does not prevent drinking a potion')
        check(player.rootTurns===3,'item use did not mistakenly remove Rooted')
        await tryMove(1,0)
        check(player.x===before.x && player.y===before.y,
          'Rooted still blocks a movement attempt')
      } finally {enemyTurn=oldEnemyTurn; npcTurn=oldNpcTurn}
    })()`))
  })

  it('clears temporary effects on death without clearing them on a living Temple return', () => {
    beginStatusGame()
    cy.window().then(win => {
      const result = win.eval(`(() => {
        replayAnimationsDisabled = true
        player.berryRegenTurns = 67
        player.drunkTurns = 20; player.drunkMode = 'unsteady'
        returnPlayerToTemple()
        const livingReturnPreservesRegen = player.berryRegenTurns === 67
        const livingReturnClearsDrunk = player.drunkTurns === 0 && player.drunkMode === null
        player.drunkTurns = 24; player.drunkMode = 'courage'
        player.invisibleTurns = 12
        player.speedPotionTurns = 8
        player.speedPotionBonus = 5
        player.freezing = {active: true, turns: 2}
        player.curseDebuffs = [{stat: 'atk', amt: -1, turnsLeft: 3}]
        player.hp = 0
        die()
        return {livingReturnPreservesRegen, livingReturnClearsDrunk, berryRegenTurns: player.berryRegenTurns,
          drunkTurns: player.drunkTurns, drunkMode: player.drunkMode,
          invisibleTurns: player.invisibleTurns, speedPotionTurns: player.speedPotionTurns,
          speedPotionBonus: player.speedPotionBonus, freezing: player.freezing,
          curseDebuffs: player.curseDebuffs, statuses: activePlayerStatuses()}
      })()`)
      expect(result).to.deep.equal({
        livingReturnPreservesRegen: true, livingReturnClearsDrunk: true, berryRegenTurns: 0,
        drunkTurns: 0, drunkMode: null, invisibleTurns: 0,
        speedPotionTurns: 0, speedPotionBonus: 0, freezing: {active: false, turns: 0},
        curseDebuffs: [], statuses: []
      })
    })
    cy.get('#playerStatuses').should('not.be.visible')
  })

  it('shows resolved counters, handles freezing cycles and expiry, and consumes no gameplay state', () => {
    beginStatusGame()
    cy.get('#playerStatuses').should('not.be.visible')
    cy.window().then(win => win.eval(`
      player.freezing = {active:true, turns:2}
      player.berryRegenTurns = 67
      player.invisibleTurns = 12
      player.speedPotionTurns = 8
      player.curseDebuffs = [{stat:'atk',amt:-1,turnsLeft:3}, {stat:'atk',amt:-2,turnsLeft:3}, {stat:'atk',amt:-1,turnsLeft:5}]
      updateHud()
    `))
    cy.get('[data-status="freezing"]').should('contain.text', '2t').and('not.contain.text', 'hit')
    cy.get('[data-status="regen"]').should('contain.text', '67t')
    cy.get('[data-status="invisible"]').should('contain.text', '12t')
    cy.get('[data-status="speed"]').should('contain.text', '8t')
    cy.get('[data-status="penalty-atk-3"]').should('contain.text', 'ATK -3')
    cy.get('[data-status="penalty-atk-5"]').should('contain.text', '5t')
    cy.window().then(win => {
      const result = win.eval(`(() => {
        const before = JSON.stringify({player, rngState, turnCount})
        for(let i=0;i<10;i++) updatePlayerStatuses()
        return before === JSON.stringify({player, rngState, turnCount})
      })()`)
      expect(result).to.equal(true)
    })
    cy.get('[data-status="freezing"]').click()
    cy.get('#playerStatusDetail').should('be.visible').and('contain.text', '−1 HP in 2 turns')
    cy.get('[data-status="freezing"]').click()
    cy.get('#playerStatusDetail').should('not.be.visible')
    cy.window().then(win => win.eval(`
      currentZ = 0
      map = surfaceMap
      map[player.y][player.x] = 'snow'
      player.freezing.turns = 4
      tickFreezing()
      updateHud()
    `))
    cy.get('[data-status="freezing"]').should('contain.text', '4t').and('not.contain.text', 'hit')
    cy.window().then(win => win.eval(`
      map[player.y][player.x] = 'grass'
      tickFreezing()
      player.invisibleTurns = 1
      player.berryRegenTurns = 1
      player.speedPotionTurns = 1
      player.curseDebuffs = [{stat:'atk',amt:-1,turnsLeft:1}]
      enemyTurn()
      updateHud()
    `))
    cy.get('#playerStatuses').should('not.be.visible')
    cy.get('#hSpd').should('not.have.class', 'terrain-stat-up')
    cy.window().then(win => win.eval('player.godMode = true; player.godInvisible = true; updateHud()'))
    cy.get('[data-status="invisible"]').should('contain.text', '∞')
    cy.window().then(win => win.eval('player.godInvisible = false; updateHud()'))
    cy.get('#playerStatuses').should('not.be.visible')
    cy.window().then(win => win.eval(`
      map[player.y][player.x] = 'hill'; updateHud()
    `))
    cy.get('[data-status="terrain"]').should('contain.text', 'Hill · SPD −1, DEF +1')
    cy.get('[data-status="terrain"]').should('have.attr', 'data-tone', 'mixed')
    cy.get('#hDef').should('have.class', 'terrain-stat-up')
    cy.get('#hSpd').should('have.class', 'terrain-stat-down')
    cy.window().then(win => win.eval(`
      map[player.y][player.x] = 'forest'; updateHud()
    `))
    cy.get('[data-status="terrain"]').should('contain.text', 'Forest · SPD −1')
    cy.get('[data-status="forest-cover"]').should('contain.text', 'Forest Cover')
    cy.get('#hSpd').should('have.class', 'terrain-stat-down')
    cy.get('#hDef').should('not.have.class', 'terrain-stat-up')

    cy.window().then(win => win.eval(`
      player.equip.armor={...ARMORS.find(a=>a.name==='Plate Armor')};
      player.equip.shield={...SHIELDS.find(s=>s.name==='Pelt Shield')};
      map[player.y][player.x]='swamp'; updateHud()
    `))
    cy.get('[data-status="terrain"]').should('contain.text', 'Swamp · SPD −2')
      .and('have.attr', 'data-tone', 'down')
    cy.get('[data-status="terrain"]').click()
    cy.get('#playerStatusDetail').should('be.visible').and('contain.text', 'already at its minimum')
    cy.get('[data-status="terrain"]').click()
    cy.get('#playerStatusDetail').should('not.be.visible')
    cy.get('#hSpd').should('not.have.class', 'terrain-stat-down')
    cy.window().then(win => win.eval(`map[player.y][player.x]='swamppool'; updateHud()`))
    cy.get('[data-status="terrain"]').should('contain.text', 'Shallow Swamp Pool · SPD −3')
      .and('have.attr', 'data-tone', 'down')
    cy.window().then(win => win.eval(`
      player.equip.armor=null; player.equip.shield=null
      map[player.y][player.x]='grass'; updateHud()
    `))

    cy.window().then(win => win.eval(`
      player.race = 'merling'
      map[player.y][player.x] = 'river'
      delete tileUnderlays[keyXY(player.x, player.y)]
      updateHud()
    `))
    cy.get('[data-status="terrain"]').should('not.exist')
    cy.get('#hSpd').should('not.have.class', 'terrain-stat-down')
    cy.window().then(win => win.eval(`map[player.y][player.x] = 'water'; updateHud()`))
    cy.get('[data-status="terrain"]').should('not.exist')
    cy.window().then(win => win.eval(`map[player.y][player.x] = 'frozenriver'; updateHud()`))
    cy.get('[data-status="terrain"]').should('contain.text', 'Frozen River · SPD −1')
    cy.get('#hSpd').should('have.class', 'terrain-stat-down')
    cy.window().then(win => win.eval(`
      map[player.y][player.x] = 'river'
      tileUnderlays[keyXY(player.x, player.y)] = 'snow'
      updateHud()
    `))
    cy.get('[data-status="terrain"]').should('contain.text', 'River · SPD −1')
    cy.window().then(win => win.eval(`player.race = 'human'; updateHud()`))
    cy.get('[data-status="terrain"]').should('contain.text', 'River · SPD −3')
  })

  it('fits desktop and narrow canvases in tile and ASCII modes and keeps inspection turn-free', () => {
    beginStatusGame()
    cy.window().then(win => win.eval(`
      player.freezing = {active:true, turns:2}
      player.berryRegenTurns = 67
      player.invisibleTurns = 12
      player.speedPotionTurns = 8
      updateHud()
    `))
    for (const width of [1440, 390, 320]) {
      cy.viewport(width, 900)
      for (const tiles of [true, false]) {
        cy.window().then(win => win.eval(`USE_TILE_IMAGES = ${tiles}; render()`))
        // Positioning runs in requestAnimationFrame after render/viewport
        // changes. Retry until that frame has placed the badges over the map.
        cy.get('#playerStatusList').should(list => {
          const canvas = list[0].ownerDocument.getElementById('game').getBoundingClientRect()
          for (const badge of list[0].children) {
            const rect = badge.getBoundingClientRect()
            expect(rect.left).to.be.at.least(canvas.left)
            expect(rect.right).to.be.at.most(canvas.right)
            expect(rect.bottom).to.be.at.most(canvas.bottom)
          }
        })
      }
    }
    let turn
    cy.window().then(win => { turn = win.eval('turnCount') })
    cy.get('[data-status="regen"]').click()
    cy.get('#playerStatusDetail').should('be.visible')
    cy.get('[data-status="regen"]').trigger('keydown', {key:'Escape'})
    cy.get('#playerStatusDetail').should('not.be.visible')
    cy.window().then(win => expect(win.eval('turnCount')).to.equal(turn))
    cy.window().then(win => win.eval('inspect()'))
    cy.get('#logpanel').should('contain.text', 'The morning sun hangs low in the east.')
    cy.window().then(win => expect(win.eval('turnCount')).to.equal(turn))
    cy.viewport(1440, 900)
    cy.readFile('tests/helpers/day-night-checks.js', 'utf8').then(source =>
      cy.window().then(win => {
        win.eval(source)
        win.eval(
          'turnCount = worldCycleStartTurn + 500;' +
          "map[player.y][player.x + 2] = 'boulder';" +
          'checkSurfaceCanopyInFog((ok, message) => { if (!ok) throw Error(message) });' +
          'checkRememberedGroundUnderCanopy((ok, message) => { if (!ok) throw Error(message) })'
        )
      }))
  })
})
