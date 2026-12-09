// Buffer browser notifications; cy.task must run inside a hook's command queue.
let generations = []

beforeEach(() => {
  generations = []
})

Cypress.on('window:before:load', win => {
  // Keep browser E2E runs silent without changing the game's mute state or audio UI.
  win.HTMLMediaElement.prototype.play = () => Promise.resolve()
  win.AudioContext = undefined
  win.webkitAudioContext = undefined
  let currentGeneration = null
  win.addEventListener('vagabond:world-generation', event => {
    const {seed, width, height, traits} = event.detail
    const generation = {seed, width, height, traits: [...traits]}
    generations.push(generation)
    currentGeneration = generation
    Cypress.log({
      name: 'worldgen seed',
      message: String(seed),
      consoleProps: () => generation,
    })
  })
  win.addEventListener('vagabond:world-generation-rejection', event => {
    if (!generations.includes(currentGeneration)) return
    currentGeneration.rejections ||= []
    currentGeneration.rejections.push(event.detail.message)
  })
  win.addEventListener('vagabond:world-generation-failure', event => {
    if (!generations.includes(currentGeneration)) return
    currentGeneration.error = {message: event.detail.message, stack: event.detail.stack}
  })
})

afterEach(function () {
  if (!generations.length) return
  return cy.task('logWorldGenerationSeeds', {
    spec: Cypress.spec.relative,
    test: this.currentTest.fullTitle(),
    state: this.currentTest.state,
    generations,
  }, {log: false})
})
