const dialog = '#pwaInstallDialog'
const android = 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0.0.0 Mobile Safari/537.36'

function offerInstall(win, prompt) {
  const event = new win.Event('beforeinstallprompt', {cancelable: true})
  event.prompt = prompt
  win.dispatchEvent(event)
  return event
}

function visitAs(userAgent, {appMode, prompt} = {}) {
  cy.viewport(390, 844)
  cy.visit('/', {
    onBeforeLoad(win) {
      Object.defineProperty(win.navigator, 'userAgentData', {value: undefined})
      Object.defineProperty(win.navigator, 'userAgent', {value: userAgent})
      if (!('onbeforeinstallprompt' in win)) win.onbeforeinstallprompt = null
      if (appMode) {
        const matchMedia = win.matchMedia.bind(win)
        cy.stub(win, 'matchMedia').callsFake(query =>
          query === `(display-mode: ${appMode})` ? {matches: true, addEventListener() {}} : matchMedia(query)
        )
      }
      if (prompt) {
        win.document.addEventListener('DOMContentLoaded', () => offerInstall(win, prompt), {once: true})
      }
    },
  })
}

describe('Android startup install modal', () => {
  beforeEach(() => {
    cy.intercept('GET', '**/content/gear_weapons.json').as('gameContent')
    cy.intercept('GET', '**/img/tiles/whirling-razor.png').as('gameSprite')
  })

  it('holds asset requests until the native install prompt closes', () => {
    let completePrompt
    const prompt = cy.stub().callsFake(() => new Promise(resolve => { completePrompt = resolve }))
    visitAs(android, {prompt})
    cy.get(dialog).should('be.visible').and($dialog => {
      expect($dialog[0].matches(':modal')).to.equal(true)
    })
    cy.get('#raceOverlay').should('not.be.visible')
    cy.get('@gameContent.all').should('have.length', 0)
    cy.get('@gameSprite.all').should('have.length', 0)
    cy.then(() => expect(prompt).not.to.have.been.called)
    cy.get('#btnPwaInstall').click()
    cy.get('@gameContent.all').should('have.length', 0)
    cy.then(() => {
      expect(prompt).to.have.been.calledOnce
      completePrompt({outcome: 'accepted'})
    })
    cy.get(dialog).should('not.be.visible')
    cy.wait(['@gameContent', '@gameSprite'])
  })

  it('continues loading on Not now without persisting the dismissal', () => {
    const prompt = cy.stub()
    visitAs(android, {prompt})
    cy.get(dialog).should('be.visible')
    cy.get('#btnPwaInstallDismiss').click()
    cy.then(() => expect(prompt).not.to.have.been.called)
    cy.get(dialog).should('not.be.visible')
    cy.wait('@gameContent')
    visitAs(android, {prompt})
    cy.get(dialog).should('be.visible')
  })

  it('continues loading on Escape', () => {
    visitAs(android, {prompt: cy.stub()})
    cy.get(dialog).should('be.visible').trigger('cancel')
    cy.get(dialog).should('not.be.visible')
    cy.wait('@gameContent')
  })

  it('loads without a dialog when no offer arrives in time and ignores late offers', () => {
    visitAs(android)
    cy.wait('@gameContent', {requestTimeout: 5000})
    cy.window().then(win => offerInstall(win, cy.stub()))
    cy.get(dialog).should('not.be.visible')
  })

  for (const [name, userAgent, mode] of [
    ['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'],
    ['iPad', 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)'],
    ['desktop', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0'],
    ...['fullscreen', 'standalone', 'minimal-ui'].map(mode => [mode, android, mode]),
  ]) {
    it(`stays hidden on ${name}`, () => {
      visitAs(userAgent, {appMode: mode, prompt: cy.stub()})
      cy.wait('@gameContent')
      cy.get(dialog).should('not.be.visible')
    })
  }
})
