describe('Spirits artifacts', () => {
  it('preserves Spirits powers, linked damage, commanded creatures with retargeting and betrayal, vessel lifecycle, all eleven captured powers, movement, delayed eruption, protections, save and deterministic replay', () => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.readFile('tests/helpers/spirits-checks.js','utf8').then(source => {
      cy.readFile('tests/saves/Tester_start.json').then(save => {
        cy.window().then({timeout:60000}, win => {
          win.__spiritsFixture=save
          return win.eval(`${source}\n;spiritsChecks(window.__spiritsFixture)`)
        })
      })
    })
  })
})
