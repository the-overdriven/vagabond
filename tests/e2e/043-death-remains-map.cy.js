// Recovery markers are painted over the cached minimap terrain, not saved as
// separate objects. These tests cover both map views and the loot/save paths.
function beginNewGame() {
  cy.visit('/')
  cy.get('#raceName').clear().type('Remains Map Tester')
  cy.get('#worldSizeSelect').select('XS')
  cy.get('#btnBegin').click()
  cy.get('#loadingOverlay', {timeout: 180000}).should('not.be.visible')
}

function captureMapSkulls(win) {
  win.eval(`
    window.__remainsMapDraws = []
    for (const [name, context] of [['world', mctx], ['side', sideCtx]]) {
      const original = context.fillText.bind(context)
      context.fillText = function(text, x, y, ...args) {
        if (text === '💀') window.__remainsMapDraws.push({name, x, y, alpha: this.globalAlpha})
        return original(text, x, y, ...args)
      }
    }
  `)
}

function redrawBothMaps(win) {
  win.eval(`
    window.__remainsMapDraws = []
    mapViewKey = 'surface'
    mapPanX = spawnPoint.x
    mapPanY = spawnPoint.y
    renderMinimapCanvas(mctx, MAP_SCALE, 0, 0, true)
    const origin = sideMiniOrigin()
    renderMinimapCanvas(sideCtx, SIDE_SCALE, origin.x, origin.y, false)
  `)
  return win.__remainsMapDraws
}

describe('Normal-death remains map markers', () => {
  it('marks outstanding remains on the world and side maps, persists them, and clears each when recovered', () => {
    beginNewGame()
    cy.window().then(win => {
      captureMapSkulls(win)
      win.eval(`
        replayAnimationsDisabled = true
        player.x = spawnPoint.x + 4
        player.y = spawnPoint.y + 4
        player.inventory = [{kind:'fish',name:'Fish'}]
        toggleInv(true)
        if (!invOpen) throw Error('inventory should be open before death')
        die()
      `)
      expect(win.eval('invOpen')).to.equal(false)
      expect(win.eval("document.getElementById('invOverlay').classList.contains('show')")).to.equal(false)
      expect(win.eval('player.deaths')).to.equal(1)
      expect(win.eval("groundItems.filter(g => g.kind === 'playerremains')")).to.have.length(1)
      let samples = redrawBothMaps(win)
      expect(samples.filter(sample => sample.name === 'world')).to.have.length(1)
      expect(samples.filter(sample => sample.name === 'side')).to.have.length(1)
      expect(samples.every(sample => sample.alpha > 0 && sample.alpha < 1)).to.equal(true)
      const save = win.eval('JSON.parse(JSON.stringify(buildSaveObject()))')
      win.__remainsSave = save
      win.eval('loadGameFromObject(window.__remainsSave, {isReplayInit:true})')
      samples = redrawBothMaps(win)
      expect(samples.filter(sample => sample.name === 'world')).to.have.length(1)
      win.eval(`
        const remains = groundItems.find(g => g.kind === 'playerremains')
        player.x = remains.x; player.y = remains.y
        const play = LootAudio.play, animationsDisabled = replayAnimationsDisabled
        const sounds = []
        try {
          replayAnimationsDisabled = false
          LootAudio.play = cue => sounds.push(cue)
          lootSkeletonOrForage()
        } finally {LootAudio.play = play; replayAnimationsDisabled = animationsDisabled}
        if (JSON.stringify(sounds) !== '["fallback"]')
          throw Error('Recovering fish from your remains plays only its pickup sound')
      `)
      expect(win.eval("groundItems.filter(g => g.kind === 'playerremains')")).to.have.length(0)
      expect(redrawBothMaps(win)).to.have.length(0)
      expect(win.eval("player.inventory.some(i => i.name === 'Fish')")).to.equal(true)
      win.eval(`
        (() => {
          const originalRng = rng, arrows = count => createItem('arrows', {count})
          try {
            rng = () => 0
            player.inventory = [arrows(10)]
            const smallest = createNormalDeathRemains(false)
            if (smallest.item.count !== 1 || player.inventory[0].count !== 9)
              throw Error('the smallest death drop takes one unit from a stack')
            let calls = 0
            rng = () => { calls++; return calls === 1 ? 0 : 0.999999 }
            player.inventory = [arrows(10)]
            const largest = createNormalDeathRemains(false)
            if (largest.item.count !== 5 || player.inventory[0].count !== 5)
              throw Error('the largest death drop takes half of a ten-arrow stack')
            if (calls !== 2) throw Error('death stack drop uses exactly one additional RNG draw')
            let oddCalls = 0
            rng = () => { oddCalls++; return oddCalls === 1 ? 0 : 0.999999 }
            player.inventory = [arrows(5)]
            const odd = createNormalDeathRemains(false)
            if (odd.item.count !== 2 || player.inventory[0].count !== 3)
              throw Error('a five-arrow stack drops at most half, rounded down')
            let nonArrowCalls = 0
            rng = () => { nonArrowCalls++; return 0.999999 }
            player.inventory = [createItem('herb', {count: 4})]
            const herbs = createNormalDeathRemains(false)
            if (herbs.item.count !== 1 || player.inventory[0].count !== 3 || nonArrowCalls !== 1)
              throw Error('non-arrow stacks still drop one unit without an extra RNG draw')
          } finally { rng = originalRng }
        })()
      `)
    })
  })

  it('keeps separate deaths until each set of remains is retrieved, without marking empty drops', () => {
    beginNewGame()
    cy.window().then(win => {
      captureMapSkulls(win)
      win.eval(`
        replayAnimationsDisabled = true
        player.x = spawnPoint.x + 3; player.y = spawnPoint.y + 3
        player.inventory = [{kind:'fish',name:'Fish'}]; die()
        player.x = spawnPoint.x + 5; player.y = spawnPoint.y + 5
        player.inventory = [{kind:'berry',name:'Berry'}]; die()
      `)
      expect(win.eval("groundItems.filter(g => g.kind === 'playerremains')")).to.have.length(2)
      expect(redrawBothMaps(win).filter(sample => sample.name === 'world')).to.have.length(2)
      win.eval(`
        const remains = groundItems.find(g => g.kind === 'playerremains')
        player.x = remains.x; player.y = remains.y
        lootSkeletonOrForage()
      `)
      expect(redrawBothMaps(win).filter(sample => sample.name === 'world')).to.have.length(1)
      win.eval(`
        player.inventory = []; player.equip = {weapon:null,shield:null,armor:null,blackkey:null}
        player.x = spawnPoint.x + 7; player.y = spawnPoint.y + 7
        die()
      `)
      expect(win.eval("groundItems.filter(g => g.kind === 'playerremains')")).to.have.length(1)
      expect(redrawBothMaps(win).filter(sample => sample.name === 'world')).to.have.length(1)
    })
  })

  it('only paints remains on their own dungeon floor, distinguishing the crypt', () => {
    beginNewGame()
    cy.window().then(win => {
      captureMapSkulls(win)
      win.eval(`
        groundItems.push({kind:'playerremains',x:spawnPoint.x,y:spawnPoint.y,level:-2,levelKind:'chain',caveIndex:0,item:{kind:'fish',name:'Fish'}})
        groundItems.push({kind:'playerremains',x:spawnPoint.x+1,y:spawnPoint.y,level:-2,levelKind:'crypt2',item:{kind:'fish',name:'Fish'}})
        window.__remainsMapDraws = []
        drawDeathRemainsMarkers(mctx, MAP_SCALE, 0, 0, 1, 'surface')
      `)
      expect(win.__remainsMapDraws).to.have.length(0)
      win.eval("drawDeathRemainsMarkers(mctx, MAP_SCALE, 0, 0, 1, 'chain:2')")
      expect(win.__remainsMapDraws).to.have.length(1)
      win.eval("drawDeathRemainsMarkers(mctx, MAP_SCALE, 0, 0, 1, 'crypt2')")
      expect(win.__remainsMapDraws).to.have.length(2)
      win.eval("drawDeathRemainsMarkers(mctx, MAP_SCALE, 0, 0, 1, 'chain:1')")
      expect(win.__remainsMapDraws).to.have.length(2)
    })
  })

  it('replays the forage action without bringing back a recovered skull', () => {
    // Replay logic is independent of world generation. Loading the fixed save
    // avoids an unrelated, occasionally slow procedural-world initialization.
    cy.visit('/')
    // Startup fetches content JSON asynchronously. Loading a save before the
    // configuration is ready crashes in applyWorldTraits(), before replay begins.
    cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
    cy.window().should(win => {
      expect(win.eval('!!BASE_MAP_CONFIG.world?.defaultSize'), 'world configuration loaded').to.equal(true)
    })
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.__remainsReplaySave = save
      win.eval('loadGameFromObject(window.__remainsReplaySave, {isReplayInit:true})')
      delete win.__remainsReplaySave
    }))
    cy.window().then(win => {
      win.eval(`
        replayAnimationsDisabled = true
        player.x = spawnPoint.x + 4; player.y = spawnPoint.y + 4
        player.inventory = [{kind:'fish',name:'Fish'}]; die()
        const remains = groundItems.find(g => g.kind === 'playerremains')
        player.x = remains.x; player.y = remains.y
        replayRecording = false; replayData = null; startReplayRecording()
        lootSkeletonOrForage()
        window.__remainsRecorded = structuredClone(replayData)
      `)
      expect(win.eval("window.__remainsRecorded.actions.some(a => a.type === 'forage')")).to.equal(true)
      expect(win.eval("groundItems.some(g => g.kind === 'playerremains')")).to.equal(false)
      win.eval(`
        loadGameFromObject(window.__remainsRecorded.initialState, {isReplayInit:true})
        replayRecording = false; replayPlaying = true; replaySimulationMode = true
        activeReplay = window.__remainsRecorded; replayRngIndex = 0
      `)
      expect(win.eval("groundItems.some(g => g.kind === 'playerremains')")).to.equal(true)
      return win.eval('runReplayAction(window.__remainsRecorded.actions.find(a => a.type === "forage"))').then(() => {
        expect(win.eval("groundItems.some(g => g.kind === 'playerremains')")).to.equal(false)
        win.eval('replayPlaying = false; replaySimulationMode = false; replayAnimationsDisabled = false')
      })
    })
  })
})
