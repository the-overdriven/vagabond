describe('Wayfaring concealment and forest truce', () => {
  it('preserves observer results, cover, dodges and peace across movement, combat, save and replay', () => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    // Evaluate the original browser helper, not Babel's transformed function.toString().
    cy.readFile('tests/helpers/wayfaring-stealth-checks.js', 'utf8').then(source => {
      cy.readFile('tests/saves/Tester_start.json').then(save => {
        cy.window().then({timeout:60000}, win => {
          win.__stealthFixture=save
          return win.eval(`${source}\n;wayfaringStealthChecks(window.__stealthFixture)`)
        })
      })
    })
  })
  it('resolves Omens combat rerolls, marks, concealment, prepared fortune, tides, prophecy, marked loot, wheel outcomes, Curseweaver and curse blessings across save and replay', () => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.readFile('tests/helpers/omens-combat-checks.js', 'utf8').then(source => {
      cy.readFile('tests/saves/Tester_start.json').then(save => {
        cy.window().then({timeout:60000}, win => {
          win.__omensCombatFixture=save
          return win.eval(`${source}\n;omensCombatChecks(window.__omensCombatFixture)`)
        })
      })
    })
  })
  it('reflects hostile status effects onto their source and preserves them across save and replay', () => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.readFile('tests/helpers/omens-reflection-checks.js', 'utf8').then(source => {
      cy.readFile('tests/saves/Tester_start.json').then(save => {
        cy.window().then({timeout:60000}, win => {
          win.__omensReflectionFixture=save
          return win.eval(`${source}\n;omensReflectionChecks(window.__omensReflectionFixture)`)
        })
      })
    })
  })
  it('links random artifact activations and resolves Defiance with correct turn timing and replay', () => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.readFile('tests/helpers/omens-chain-checks.js', 'utf8').then(source => {
      cy.readFile('tests/saves/Tester_start.json').then(save => {
        cy.window().then({timeout:60000}, win => {
          win.__omensChainFixture=save
          return win.eval(`${source}\n;omensChainChecks(window.__omensChainFixture)`)
        })
      })
    })
    cy.readFile('tests/helpers/omens-defiance-checks.js', 'utf8').then(source => {
      cy.window().then({timeout:60000}, win => {
        return win.eval(`${source}\n;omensDefianceChecks(window.__omensChainFixture)`)
      })
    })
  })
})
