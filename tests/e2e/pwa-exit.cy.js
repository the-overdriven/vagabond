const dialog = '#pwaExitDialog'

function visitOnAndroid(installed) {
  const watchers = []
  cy.viewport(390, 844)
  cy.visit('/', {
    onBeforeLoad(win) {
      Object.defineProperty(win.navigator, 'userAgentData', {value: {platform: 'Android', mobile: true}})
      const matchMedia = win.matchMedia.bind(win)
      cy.stub(win, 'matchMedia').callsFake(query => {
        if (query.includes('display-mode')) return Object.assign(new win.EventTarget(), {matches: installed})
        return matchMedia(query)
      })
      const NativeCloseWatcher = win.CloseWatcher
      win.CloseWatcher = class extends NativeCloseWatcher {
        constructor() {
          super()
          watchers.push(this)
        }
      }
    },
  })
  cy.get('#raceOverlay').should('be.visible')
  return watchers
}

describe('Android app Back warning', () => {
  it('warns during play, rearms after staying, and lets the next Back exit after opting out', () => {
    const watchers = visitOnAndroid(true)
    cy.then(() => expect(watchers).to.have.length(0))
    cy.window().then(win => win.eval('closeRaceSelect()'))
    cy.then(() => watchers[0].requestClose())
    cy.get(dialog).should('be.visible').and('contain.text', 'Unsaved progress may be lost')
    cy.get('#btnPwaKeepPlaying').click()
    cy.get(dialog).should('not.be.visible')
    cy.then(() => watchers[1].requestClose())
    cy.get(dialog).should('be.visible')
    cy.get('#btnPwaAllowExit').click()
    cy.get(dialog).should('not.be.visible')
    cy.get('#pwaExitNotice').should('have.prop', 'hidden', false)
    cy.then(() => {
      expect(watchers).to.have.length(2)
      watchers[1].requestClose()
    })
    cy.get(dialog).should('not.be.visible')
    cy.document().then(doc => doc.dispatchEvent(new doc.defaultView.Event('pointerdown')))
    cy.get('#pwaExitNotice').should('have.prop', 'hidden', true)
    cy.then(() => watchers[2].requestClose())
    cy.get(dialog).should('be.visible')
    cy.window().then(win => win.eval('openRaceSelect()'))
    cy.get(dialog).should('not.be.visible')
  })

  it('keeps the browser beforeunload warning and does not intercept Back in a tab', () => {
    const watchers = visitOnAndroid(false)
    cy.window().then(win => {
      win.eval('closeRaceSelect()')
      expect(watchers).to.have.length(0)
      const event = new win.Event('beforeunload', {cancelable: true})
      win.dispatchEvent(event)
      expect(event.defaultPrevented).to.equal(true)
    })
    cy.get(dialog).should('not.be.visible')
  })
})
