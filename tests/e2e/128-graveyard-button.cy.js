describe('Compact HUD buttons', () => {
  it('has accessible HUD buttons and music credits on desktop and narrow screens', () => {
    let soundtrack
    cy.viewport(390, 844)
    cy.visit('/', {onBeforeLoad(win) {
      Object.defineProperty(win.document, 'hidden', {configurable: true, value: false})
      win.Audio = class {
        constructor() { soundtrack = this; this.paused = true }
        addEventListener() {}
        play() { this.paused = false; return Promise.resolve() }
        pause() { this.paused = true }
      }
    }})
    cy.get('#raceOverlay .panelbox').should('be.visible')
    cy.window().then(win => {
      Object.defineProperty(win.navigator, 'onLine', {configurable: true, value: false})
    })

    for (const width of [390, 1440]) {
      cy.viewport(width, width === 390 ? 844 : 900)
      cy.get('#btnRaceLoad').should('not.exist')
      cy.get('#btnLoad').should('be.visible')
      cy.get('#musicVolume').should('not.be.visible')
      cy.get('.race-footer-actions .music-credits-link').scrollIntoView().should('be.visible').should($link => {
        const link = $link[0]
        const footer = link.closest('.race-footer-actions')
        const bounds = link.getBoundingClientRect()
        const row = footer.getBoundingClientRect()
        const style = link.ownerDocument.defaultView.getComputedStyle(link)
        expect(parseFloat(style.fontSize)).to.be.at.most(10)
        expect(style.color).to.equal('rgb(156, 139, 108)')
        expect(bounds.left).to.be.closeTo(row.left, 1)
        const begin = footer.querySelector('#btnBegin').getBoundingClientRect()
        expect(begin.right).to.be.closeTo(row.right, 1)
        expect(begin.bottom).to.be.closeTo(row.bottom, 1)
        expect(begin.left).to.be.greaterThan(bounds.left)
        for (const control of footer.querySelectorAll('button, label')) {
          const rect = control.getBoundingClientRect()
          if (!rect.width || !rect.height) continue
          const overlaps = bounds.left < rect.right - 1 && bounds.right > rect.left + 1 &&
            bounds.top < rect.bottom - 1 && bounds.bottom > rect.top + 1
          expect(overlaps, `credits overlap ${control.id || control.textContent.trim()}`).to.be.false
        }
      }).and('have.attr', 'href').and('include', '/CREDITS.md')
      cy.get('#gameBuildVersion').should('be.visible').invoke('text')
        .should('match', /^\| Version: (?:[a-f0-9]{7}|unknown)$/i)
      cy.get('#btnSound').should('be.visible').and('have.text', '🔊')
        .and('have.attr', 'aria-expanded', 'false')
      cy.get('#btnSound').click()
      cy.get('#btnSound').should('have.attr', 'aria-expanded', 'true').and('have.text', '🔊')
      cy.get('#musicVolume').should('be.visible').and('have.value', '12')
      if (width === 1440) cy.get('#audioControls').then($panel => {
        const panel = $panel[0]
        const speaker = panel.ownerDocument.getElementById('btnSound')
        expect(panel.getBoundingClientRect().top).to.be.greaterThan(speaker.getBoundingClientRect().bottom)
      })
      cy.get('#btnMute').click()
      cy.get('#btnMute').should('have.text', 'Unmute sound')
      cy.get('#btnSound').should('have.text', '🔇')
      cy.window().then(win => expect(win.localStorage.getItem('vagabond_sound_muted')).to.equal('1'))
      cy.get('#btnMute').click()
      cy.get('#btnMute').should('have.text', 'Mute sound')
      cy.get('#btnSound').should('have.text', '🔊')
      cy.get('#btnSound').click()
      cy.get('#musicVolume').should('not.be.visible')
      cy.get('#btnGraveyard')
        .should('be.visible')
        .and('have.text', '💀')
        .and('have.attr', 'aria-label', 'Graveyard')
        .and('have.attr', 'title', 'Graveyard')
      cy.get('#btnGraveyard').click()
      cy.get('#graveyardOverlay').should('have.class', 'show')
      cy.get('#graveyardStatus').should('have.text', 'Online Graveyard unavailable while offline.')
      cy.get('#btnGraveyardClose').click()
      cy.get('#graveyardOverlay').should('not.have.class', 'show')
      cy.get('#raceOverlay').should('have.class', 'show')
      cy.get('#btnHighscores')
        .should('be.visible')
        .and('have.attr', 'title', 'Highscores')
      cy.get('#btnHighscores').click()
      cy.get('#highscoresStatus').should('have.text', 'Online Highscores unavailable while offline.')
      cy.get('#graveyardOverlay').should('not.have.class', 'show')
      cy.get('#btnHighscoresClose').click()
      cy.get('#raceOverlay').should('have.class', 'show')
    }
    cy.window().then(win => {
      expect(soundtrack.paused).to.equal(false)
      const surfaceTrack = soundtrack.src
      expect(surfaceTrack).to.include('audio/music/')
      win.eval('currentZ = -1; render(performance.now())')
      const undergroundTrack = soundtrack.src
      expect(undergroundTrack).to.include('audio/music/').and.not.equal(surfaceTrack)
      expect(soundtrack.paused).to.equal(false)
      win.eval('currentZ = -2; render(performance.now())')
      expect(soundtrack.src).to.equal(undergroundTrack)
      win.eval('currentZ = 0; render(performance.now())')
      expect(soundtrack.src).to.equal(surfaceTrack)
      expect(soundtrack.paused).to.equal(false)

      const oldTurn = win.eval('turnCount')
      try {
        win.eval('turnCount = worldCycleStartTurn + NIGHT_TURN; render(performance.now())')
        expect(soundtrack.src).to.match(
          /audio\/music\/(rising-moon|midnight-creeping(?:-in-the-alchemy-lab)?|exploration-theme)\.mp3$/
        )
        expect(soundtrack.paused).to.equal(false)
        const nightTrack = soundtrack.src
        win.eval('turnCount = worldCycleStartTurn + DAY_CYCLE_TURNS; render(performance.now())')
        expect(soundtrack.src).to.equal(nightTrack)
        win.eval('turnCount += DAWN_SIGHT_TURNS - 1; render(performance.now())')
        expect(soundtrack.src).to.equal(nightTrack)
        win.eval('turnCount++; render(performance.now())')
        expect(soundtrack.src).to.equal(surfaceTrack)
        expect(soundtrack.paused).to.equal(false)
      } finally {
        win.eval('turnCount = ' + oldTurn)
      }
    })
    cy.get('#btnSound').click()
    cy.get('#musicVolume').invoke('val', 17).trigger('input')
    cy.get('#btnMute').click()
    cy.reload()
    cy.get('#musicVolume').should('not.be.visible')
    cy.get('#btnSound').should('have.text', '🔇').and('have.attr', 'aria-expanded', 'false')
    cy.get('#btnSound').click()
    cy.get('#musicVolume').should('be.visible').and('have.value', '17')
    cy.get('#btnMute').click()
    cy.get('#btnSound').should('have.text', '🔊')
  })
})
