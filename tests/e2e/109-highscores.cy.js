const {installOnlineMock,levelUpChecks,modeChecks,exclusionChecks,offlineChecks} = require('../support/highscores-checks')

function logExclusionCheckpoint(step) {
  return cy.task('logHighscoresCheckpoint', step, {log:false})
}

function loadFixture(options = {}, checkpoint = () => {}) {
  checkpoint('visit game')
  cy.visit('/',{onBeforeLoad:win=>installOnlineMock(win,options)})
  checkpoint('wait for loading overlay')
  cy.get('#loadingOverlay',{timeout:60000}).should('not.be.visible')
  checkpoint('read and restore Tester_start.json')
  cy.readFile('tests/saves/Tester_start.json').then(save=>cy.window().then(win=>{
    win.__highscoresFixture=save
    win.eval('loadGameFromObject(window.__highscoresFixture,{isReplayInit:true})')
    delete win.__highscoresFixture
  }))
  checkpoint('fixture restored')
}

// Each checkpoint is written by Node before resuming the browser code. A
// hung browser cannot swallow the last checkpoint in an afterEach buffer.
function runExclusionChecks(steps) {
  return cy.then(() => steps.next()).then(({done,value}) => {
    if (done) return
    return logExclusionCheckpoint(value).then(() => runExclusionChecks(steps))
  })
}

describe('Highscores level-up milestones and permanent exclusion',()=>{
  it('captures one final permanent-stat milestone and suppresses non-level and replay writes',()=>{
    loadFixture()
    cy.window().then(win=>win.eval(`(${levelUpChecks.toString()})()`))
  })
  it('keeps permadeath and non-permadeath eligibility independent',()=>{
    loadFixture({fullPermadeath:true})
    cy.window().then(win=>win.eval(`(${modeChecks.toString()})()`))
  })
  it('persists god-mode exclusion through saves and rollback without polluting replay',()=>{
    loadFixture({}, logExclusionCheckpoint)
    cy.window().then(win => {
      const prompt = cy.stub(win, 'confirm').returns(true)
      const steps = win.eval(`(${exclusionChecks.toString()})()`)
      return runExclusionChecks(steps).then(() => {
        expect(prompt).to.have.been.calledOnce
        return logExclusionCheckpoint('complete')
      })
    })
  })
  it('supports offline startup and leveling without queueing old milestones',()=>{
    loadFixture({offline:true})
    cy.window().then(win=>win.eval(`(${offlineChecks.toString()})()`))
  })
})
