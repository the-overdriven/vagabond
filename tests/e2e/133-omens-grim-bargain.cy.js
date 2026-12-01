describe('Omens fatal-hit rescues', () => {
  it('resolves fatal-hit priority, the deadline, cooldown and replay', () => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.readFile('tests/helpers/omens-grim-checks.js', 'utf8').then(source => {
      cy.readFile('tests/saves/Tester_start.json').then(save => {
        cy.window().then({timeout:60000}, win => {
          win.__omensGrimFixture=save
          return win.eval(`${source}\n;omensGrimChecks(window.__omensGrimFixture)`)
        })
      })
    })
  })
  it('selects one eligible intervention without committing cancelled damage', () => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.readFile('tests/helpers/omens-intervention-checks.js', 'utf8').then(source => {
      cy.readFile('tests/saves/Tester_start.json').then(save => {
        cy.window().then({timeout:60000}, win => {
          win.__omensInterventionFixture=save
          return win.eval(`${source}\n;omensInterventionChecks(window.__omensInterventionFixture)`)
        })
      })
    })
  })
})
