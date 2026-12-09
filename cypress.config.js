const { defineConfig } = require('cypress')

module.exports = defineConfig({
  e2e: {
    baseUrl: 'http://127.0.0.1:8080',
    specPattern: 'tests/e2e/**/*.cy.js',
    // Replaced by 054-adaptive-player-trolling.cy.js; old ZIP installs may retain this path.
    excludeSpecPattern: 'tests/e2e/world-encounter-fixes.cy.js',
    supportFile: 'tests/support/e2e.js',
    setupNodeEvents(on) {
      on('before:browser:launch', (browser, launchOptions) => {
        if (browser.family === 'chromium' && browser.name !== 'electron')
          launchOptions.args.push('--mute-audio')
        return launchOptions
      })
      on('task', {
        logHighscoresCheckpoint(step) {
          console.log(`[highscores-exclusion] ${step}`)
          return null
        },
        logWorldGenerationSeeds({spec, test, state, generations}) {
          for (const generation of generations) {
            console.log(`[worldgen] ${JSON.stringify({spec, test, state, ...generation})}`)
          }
          return null
        },
      })
    },
    video: false,
    defaultCommandTimeout: 60000,
  },
})
