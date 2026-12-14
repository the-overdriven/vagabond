const cdpTouch = enabled => Cypress.automation('remote:debugger:protocol', {
  command: 'Emulation.setTouchEmulationEnabled',
  params: {enabled}
})

function loadFight() {
  cy.visit('/')
  cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
  cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
    win.__autoFightFixture = save
    win.eval(`
      loadGameFromObject(window.__autoFightFixture, {isReplayInit:true})
      currentZ=0; currentCave=-1; map=surfaceMap
      enemies=[]; npcs=[]; occupied=new Set()
      player.x=50; player.y=50; player.hp=playerMaxHp()
      player.rootTurns=player.confusionTurns=player.berserkTurns=player.poisonTurns=0
      player.equip={weapon:null, armor:null, shield:null}
      turnCount=worldCycleStartTurn+50
      stopCameraAnimation(); stopAttackAnimation(); clearEnemyAnims(); clearAutoPath()
      for (let y=47; y<=53; y++) for (let x=47; x<=53; x++) {
        map[y][x]='grass'
        grasslandTrees.delete(keyXY(x, y))
      }
      window.__foe=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,
        name:'Goblin', baseName:'Goblin', x:51, y:50, level:0,
        alive:true, hp:300, maxHp:300, abilities:[], equipment:null})
      rebuildActiveLevelOccupancy()
      enemyTurn=() => { turnCount++; beginEnemyAttackAnim(window.__foe) }
      npcTurn=() => {}
      snapCameraToPlayer(); startReplayRecording(); render()
    `)
  }))
}

function targetPoint(win) {
  return win.eval(`(() => {
    const rect=canvas.getBoundingClientRect()
    return {
      clientX:rect.left+(window.__foe.x-camX+0.5)*TILE_PX*rect.width/canvas.width,
      clientY:rect.top+(window.__foe.y-camY+0.5)*TILE_PX*rect.height/canvas.height
    }
  })()`)
}

function clickTarget() {
  cy.window().then(win => {
    win.document.getElementById('game').dispatchEvent(new win.MouseEvent('click', {
      ...targetPoint(win), button: 0, bubbles: true
    }))
  })
}

describe('Auto-fight controls', () => {
  afterEach(() => cy.then(() => cdpTouch(false)))

  it('repeats a clicked melee attack during Berserk and lets a movement key take control', () => {
    cy.viewport(1440, 900)
    loadFight()
    cy.window().then(win => win.eval(`
      player.berserkTurns = 2
      const ordinaryChance = chance
      chance = odds => odds === 0.25 ? false : ordinaryChance(odds)
    `))
    clickTarget()
    cy.get('#autoFightHud').should('not.exist')
    cy.window().should(win => expect(win.eval('replayData.actions.length')).to.be.at.least(2))
    cy.window().then(win => {
      win.dispatchEvent(new win.KeyboardEvent('keydown', {key:'ArrowDown', cancelable:true}))
    })
    cy.get('#autoFightHud').should('not.exist')
    cy.window().should(win => {
      expect(win.eval('player.y')).to.equal(51)
      expect(win.eval('replayData.actions.at(-1).dy')).to.equal(1)
      expect(win.eval('autoFight')).to.equal(null)
    })
    cy.window().then(win => win.eval('stopCameraAnimation(); clearEnemyAnims()'))
    cy.window().then(win => {
      const before = win.eval('turnCount')
      win.dispatchEvent(new win.KeyboardEvent('keydown', {key:'e', cancelable:true}))
      cy.wrap(before).as('beforeBump')
    })
    cy.get('@beforeBump').then(before =>
      cy.window().should(win => {
        expect(win.eval('turnCount')).to.equal(before + 1)
        expect(win.eval('autoFight')).to.equal(null)
      }))
  })

  it('continues past an unaware bystander and stops when it aggroes', () => {
    cy.viewport(1440, 900)
    loadFight()
    cy.window().then(win => win.eval(`
      const bystander = addEnemy({...ENEMY_TEMPLATE_BY_NAME.Kobold,
        name:'Kobold', baseName:'Kobold', shooterAbility:null, x:52, y:50, level:0,
        alive:true, hp:50, maxHp:50, abilities:[], equipment:null, aware:false})
      let exchanges = 0
      enemyTurn = () => {
        turnCount++
        if (++exchanges === 2) bystander.aware = true
      }
    `))
    clickTarget()
    cy.window().should(win => {
      expect(win.eval('replayData.actions.length')).to.equal(2)
      expect(win.eval('autoFight')).to.equal(null)
    })
  })

  it('stops at the same HP boundary as the blinking bar', () => {
    cy.viewport(1440, 900)
    loadFight()
    cy.window().then(win => win.eval(`
      player.maxHp = 100
      player.hp = 20
      enemyTurn = () => { turnCount++; player.hp-- }
      updateHud()
    `))
    cy.get('#hpbarwrap').should('not.have.class', 'low-hp')
    clickTarget()
    cy.get('#hpbarwrap').should('have.class', 'low-hp')
    cy.window().then(win => expect(win.eval('replayData.actions.length')).to.equal(1))
  })

  it('approaches a distant inspected monster without starting auto-fight', () => {
    cy.viewport(390, 844)
    cy.then(() => cdpTouch(true))
    loadFight()
    cy.window().then(win => win.eval(`
      window.__foe.name = window.__foe.baseName = 'Fungus'
      window.__foe.aggro = 0
      window.__foe.x = 53
      rebuildActiveLevelOccupancy()
      render()
    `))
    cy.window().then(win => {
      const {clientX, clientY} = targetPoint(win)
      const event = new win.TouchEvent('touchend', {
        cancelable:true, bubbles:true,
        changedTouches:[new win.Touch({identifier:1, target:win.document.getElementById('game'), clientX, clientY})]
      })
      const canvas = win.document.getElementById('game')
      canvas.dispatchEvent(new win.TouchEvent('touchstart', {
        cancelable:true, bubbles:true, touches:event.changedTouches
      }))
      canvas.dispatchEvent(event)
    })
    cy.get('#autoFightHud').should('not.exist')
    cy.get('#mobileInspection #btnMobileAutoFight').should('be.visible').and('be.enabled')
      .and('have.attr', 'aria-label', 'Approach').click()
    cy.get('#autoFightHud').should('not.exist')
    cy.window().should(win => {
      expect(win.eval('autoFight')).to.equal(null)
      expect(win.eval('autoPath')).to.equal(null)
      expect(win.eval('Math.max(Math.abs(player.x-window.__foe.x), Math.abs(player.y-window.__foe.y))')).to.equal(1)
    })
  })
})
