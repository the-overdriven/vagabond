const cdp = (command, params) =>
  Cypress.automation('remote:debugger:protocol', {command, params})

// Send real browser mouse input: Cypress trigger('mouseover') does not set :hover.
function moveMouse(selector) {
  cy.get(selector).then($element => {
    const element = $element[0]
    const rect = element.getBoundingClientRect()
    const win = element.ownerDocument.defaultView
    const frame = window.top.document.querySelector('iframe.aut-iframe').getBoundingClientRect()
    return cdp('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: frame.left + (rect.left + rect.width / 2) * frame.width / win.innerWidth,
      y: frame.top + (rect.top + rect.height / 2) * frame.height / win.innerHeight,
    })
  })
}

describe('Startup assets and character creation UI', () => {
  beforeEach(() => {
    // Response delays and decoded assets must come from this case's intercepts.
    cy.then(() => cdp('Network.setCacheDisabled', {cacheDisabled:true}))
    cy.then(() => cdp('Network.setBypassServiceWorker', {bypass:true}))
  })
  afterEach(() => {
    cy.then(() => cdp('Emulation.setEmulatedMedia', {features: []}))
    cy.then(() => cdp('Emulation.setTouchEmulationEnabled', {enabled: false}))
  })

  it('preloads and decodes the Hauberk armor icon, recovering from transient startup request failures', () => {
    cy.intercept('GET', '**/img/icons/Hauberk.svg').as('hauberk')
    cy.intercept({method:'GET',url:'**/content/adaptive_player_trolling.json',times:1},
      {forceNetworkError:true}).as('failedContent')
    cy.intercept({method:'GET',url:'**/img/projectiles/death-bolt.png',times:1},
      {forceNetworkError:true}).as('failedSprite')
    cy.visit('/')
    cy.wait('@failedContent', {requestTimeout:60000})
    cy.wait('@failedSprite', {requestTimeout:60000})
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.wait('@hauberk', {requestTimeout:60000}).its('response.statusCode').should('equal', 200)
    cy.window().then(win => {
      expect(win.eval('AdaptivePlayerTrolling.serialize()')).to.be.an('object')
      expect(win.eval("preloadedImages.get('img/projectiles/death-bolt.png')?.naturalWidth")).to.be.greaterThan(0)
      const image = new win.Image()
      image.src = 'img/icons/Hauberk.svg'
      return image.decode().then(() => expect(image.naturalWidth).to.equal(24))
    })
  })

  for (const mobile of [false, true]) {
    for (const reduced of [false, true]) {
      it(`spins the loading skull on ${mobile ? 'touch mobile' : 'desktop'} with ${reduced ? 'reduced' : 'normal'} motion`, () => {
        cy.viewport(mobile ? 390 : 1280, mobile ? 844 : 900)
        cy.then(() => cdp('Emulation.setTouchEmulationEnabled', {enabled: mobile}))
        cy.then(() => cdp('Emulation.setEmulatedMedia', {
          features: [{name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference'}],
        }))
        cy.intercept('GET', '**/content/gear_armors.json', req => {
          req.continue(res => res.setDelay(3000))
        }).as('armors')
        cy.visit('/')
        cy.get('#loadingOverlay').should('be.visible')
        cy.get('.loading-skull')
          .should('have.css', 'animation-name', 'loading-spin')
          .and('have.css', 'animation-duration', reduced ? '12s' : '2.4s')
          .then($skull => {
            const win = $skull[0].ownerDocument.defaultView
            const initial = win.getComputedStyle($skull[0]).transform
            cy.wrap($skull).should($current => {
              expect(win.getComputedStyle($current[0]).transform).not.to.equal(initial)
            })
          })
        cy.wait('@armors')
        cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
      })
    }
  }

  it('shows the desktop warning only while hovered, even after clicking', () => {
    cy.viewport(1280, 900)
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
    moveMouse('.cursed-world-option')
    // This tooltip intentionally ignores pointer events. Hit-testing can
    // report a race name beneath it even when the tooltip renders on top.
    cy.get('.cursed-world-tip').should('have.css', 'display', 'block')
    cy.get('#cursedWorldToggle').click().should('be.checked').and('be.focused')
    moveMouse('#raceError')
    cy.get('#cursedWorldToggle').should('be.focused')
    cy.get('.cursed-world-tip').should('not.be.visible')
    moveMouse('.cursed-world-option')
    cy.get('.cursed-world-tip').should('have.css', 'display', 'block')
  })

  it('shows the mobile note only when cursed world is checked', () => {
    cy.viewport(390, 844)
    cy.then(() => cdp('Emulation.setTouchEmulationEnabled', {enabled: true}))
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
    cy.get('.cursed-world-mobile-note').should('not.be.visible')
    cy.get('#cursedWorldToggle').check()
    // The mobile race panel scrolls inside a fixed overlay; the note can be below
    // the fold even when CSS correctly displays it. Scroll the note into view.
    cy.get('.cursed-world-mobile-note')
      .should('have.css', 'display', 'block')
      .scrollIntoView()
      .should('be.visible')
    cy.get('.cursed-world-tip').should('not.be.visible')
    cy.get('#cursedWorldToggle').uncheck()
    cy.get('.cursed-world-mobile-note').should('not.be.visible')
    cy.get('#raceOverlay').then($overlay => {
      const css = getComputedStyle($overlay[0], '::before')
      expect(css.backgroundImage).to.equal('none')
    })
    cy.window().then(win => {
      expect(win.eval(`preloadedImages.has('img/ui/race-landscape-1.webp')`)).to.equal(false)
    })
  })

  it('publishes a release marker and checks it before game content loads', () => {
    cy.request('/release.txt').its('body').then(marker => {
      // The local static server returns the Jekyll source, GitHub Pages renders
      // the deployed commit SHA. Neither depends on the displayed game version.
      expect(JSON.stringify(marker)).to.match(/site\.github\.build_revision|[a-f0-9]{40}/i)
    })
    cy.request('/index.html').its('body').should('include', 'VagabondUpdates.beforeStartup(')
    cy.request('/src/pwaUpdates.js').its('body').should('include', "cache: 'no-store'")
  })

  it('precaches character-selection landscapes and mine supports', () => {
    cy.request('/sw.js').its('body').then(worker => {
      expect(worker).to.include("'./img/tiles/mine-support.png'")
      for (const n of [1, 2, 3, 5, 6, 7, 8]) {
        expect(worker).to.include(`./img/ui/race-landscape-${n}.webp`)
      }
    })
  })

  it('cycles static desktop backgrounds without generating a world and randomizes names', () => {
    cy.viewport(1280, 900)
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
    cy.window().then(win => {
      const overlay = win.document.getElementById('raceOverlay')
      const className = Array.from(overlay.classList).find(c => /^race-backdrop-[1-8]$/.test(c))
      expect(className).to.be.a('string')
      const css = win.getComputedStyle(overlay, '::before')
      expect(css.backgroundImage).to.contain('race-landscape-')
      expect(css.animationName).to.equal('race-backdrop-drift')
      // All seven files must be decoded before Loading... disappears, so
      // changing the selected background never flashes the black overlay.
      expect(win.eval(`[1, 2, 3, 5, 6, 7, 8].every(n => {
        const image = preloadedImages.get('img/ui/race-landscape-' + n + '.webp')
        return image?.complete && image.naturalWidth > 0
      })`)).to.equal(true)
      expect(win.eval('surfaceMap')).to.equal(null)
      win.eval('closeRaceSelect(); openRaceSelect()')
      const next = Array.from(overlay.classList).find(c => /^race-backdrop-[1-8]$/.test(c))
      expect(next).to.not.equal(className)
      expect(win.eval('surfaceMap')).to.equal(null)
    })
    cy.get('#btnRaceRandomName').click()
    cy.get('#raceName').invoke('val').then(name => {
      expect(name).to.be.a('string').and.not.equal('')
      cy.window().then(win => expect(win.eval('HUMAN_NAMES')).to.include(name))
    })
  })

})
