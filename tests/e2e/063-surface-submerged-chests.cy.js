describe('Submerged surface treasure', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => {
      cy.window().then(win => {
        win.__underwaterTestSave = save
        win.eval('loadGameFromObject(window.__underwaterTestSave, {isReplayInit:true})')
        delete win.__underwaterTestSave
      })
    })
  })

  it('places normal-tier chests 4–8 swimming steps from shore in seas and lakes', () => {
    cy.window().then(win => win.eval(`(() => {
      const previous = {map, groundItems, occupied, rngState}
      const cfg = WORLD_GEN_CONFIG.surfaceLoot.submergedChests
      const originalConfig = {countRange: cfg.countRange, lakeShare: cfg.lakeShare}
      const check = (condition, message) => { if (!condition) throw Error(message) }
      const rectangularSea = ({x,y}) => x >= 0 && x <= 24 && y >= 8 && y <= 58
      const rectangularLake = ({x,y}) => x >= 66 && x <= 110 && y >= 35 && y <= 75
      try {
        map = Array.from({length:MAP_H}, () => Array(MAP_W).fill('grass'))
        groundItems = []
        occupied = new Set()
        for (let y=8; y<=58; y++) for (let x=0; x<=24; x++) map[y][x] = 'water'
        for (let y=35; y<=75; y++) for (let x=66; x<=110; x++) map[y][x] = 'water'
        const eligible = submergedSurfaceChestCandidates()
        check(eligible.sea.length > 50 && eligible.lake.length > 50, 'both pools have eligible deep water')
        const positions = new Set([...eligible.sea,...eligible.lake].map(({x,y}) => keyXY(x,y)))
        cfg.countRange = [15,30]
        cfg.lakeShare = 0.35
        const initialSeed = rngState
        spawnSubmergedSurfaceChests()
        const first = groundItems.map(({x,y,tier,kind}) => ({x,y,tier,kind}))
        check(first.length >= 15 && first.length <= 30, '15–30 chests on eligible world')
        check(first.some(rectangularSea) && first.some(rectangularLake), 'both sea and lake contain chests')
        check(new Set(first.map(({x,y}) => keyXY(x,y))).size === first.length, 'no duplicate tiles')
        for (const item of first) {
          check(map[item.y][item.x] === 'water', 'chest is in deep water')
          check(positions.has(keyXY(item.x,item.y)), 'chest is in the 4–8-step candidate set')
          check(item.kind === 'chest' && item.tier === surfaceOrdinaryChestTier(item.x,item.y),
            'chests use ordinary surface tiers')
          const distance = rectangularSea(item)
            ? Math.min(25-item.x, item.y-7, 59-item.y)
            : Math.min(item.x-65, 111-item.x, item.y-34, 76-item.y)
          check(distance >= 4 && distance <= 8, 'chest is 4–8 moves from its nearest shore')
        }
        for (let i=0; i<first.length; i++) for (let j=i+1; j<first.length; j++)
          check(Math.max(Math.abs(first[i].x-first[j].x), Math.abs(first[i].y-first[j].y)) > 2,
            'submerged chests keep at least three tiles of separation')
        groundItems = []
        rngState = initialSeed
        spawnSubmergedSurfaceChests()
        check(JSON.stringify(groundItems.map(({x,y,tier,kind}) => ({x,y,tier,kind}))) === JSON.stringify(first),
          'same RNG state reproduces all placements and tiers')
        // A world config knob can place all eligible chests in lakes.
        cfg.countRange = [15,15]
        cfg.lakeShare = 1
        groundItems = []
        spawnSubmergedSurfaceChests()
        check(groundItems.length === 15 && groundItems.every(rectangularLake), 'count and lake-share config honored')
        // A single tiny lake cannot absorb the world's whole lake quota.
        map = Array.from({length:MAP_H}, () => Array(MAP_W).fill('grass'))
        groundItems = []
        for (let y=8; y<=68; y++) for (let x=0; x<=34; x++) map[y][x] = 'water'
        for (let y=45; y<=51; y++) for (let x=70; x<=79; x++) map[y][x] = 'water'
        cfg.countRange = [15,30]
        cfg.lakeShare = 0.35
        const tinyEligible = submergedSurfaceChestCandidates()
        check(tinyEligible.bodies.lake.length === 1 && tinyEligible.lake.length > 0 &&
          tinyEligible.lake.length < 32, 'small lake is eligible but below the per-basin chest budget')
        spawnSubmergedSurfaceChests()
        const tinyLakeChests = groundItems.filter(({x,y}) =>
          x>=70 && x<=79 && y>=45 && y<=51)
        check(tinyLakeChests.length === 1, 'small lake receives exactly one safe submerged chest')
        check(groundItems.length >= 15 && groundItems.length <= 30,
          'small lake does not crash the world submerged-chest total')
        // Tiny ponds can never make close-to-shore exceptions to the rule.
        map = Array.from({length:MAP_H}, () => Array(MAP_W).fill('grass'))
        for (let y=20; y<24; y++) for (let x=20; x<24; x++) map[y][x]='water'
        groundItems = []
        spawnSubmergedSurfaceChests()
        check(groundItems.length === 0, 'pond too shallow for a 4-step swim is skipped')
      } finally {
        map = previous.map
        groundItems = previous.groundItems
        occupied = previous.occupied
        rngState = previous.rngState
        cfg.countRange = originalConfig.countRange
        cfg.lakeShare = originalConfig.lakeShare
      }
      return true
    })()`))
  })

  it('renders submerged chests with the same water clipping used for swimmers', () => {
    cy.window().then(win => win.eval(`(() => {
      const previous = {map, groundItems, currentZ, camX, camY, playerX: player.x, playerY: player.y}
      const check = (condition, message) => { if (!condition) throw Error(message) }
      try {
        map = Array.from({length:MAP_H}, () => Array(MAP_W).fill('grass'))
        groundItems = [{x: 20, y: 20, kind: 'chest', tier: 2, opened: false}]
        map[20][20] = 'water'
        currentZ = 0
        // renderScene recalculates the camera from the player position.
        // Keep the water chest nearby instead of relying on a manually set camera.
        player.x = 21
        player.y = 21
        const chestDraws = []
        const originalDrawSwimmingCreature = drawSwimmingCreature
        drawSwimmingCreature = (px, py, draw, visibleFraction) => {
          // Match the same world-coordinate calculation used by the renderer.
          const tx = Math.floor((px + TILE_PX / 2) / TILE_PX + camX)
          const ty = Math.floor((py + TILE_PX / 2) / TILE_PX + camY)
          if (tx === 20 && ty === 20) {
            chestDraws.push({terrain: map[ty]?.[tx], fraction: visibleFraction ?? 1 / 2})
          }
          return originalDrawSwimmingCreature(px, py, draw, visibleFraction)
        }
        try {
          renderScene(performance.now())
        } finally {
          drawSwimmingCreature = originalDrawSwimmingCreature
        }
        check(chestDraws.length === 1 && chestDraws[0].terrain === 'water' &&
          chestDraws[0].fraction === 1 / 2,
          'water chest is drawn once with the standard half-submerged clipping')
      } finally {
        map = previous.map
        groundItems = previous.groundItems
        currentZ = previous.currentZ
        camX = previous.camX
        camY = previous.camY
        player.x = previous.playerX
        player.y = previous.playerY
      }
      return true
    })()`))
  })

  it('gently bobs visible water chests without changing their tiles, RNG, or land chests', () => {
    cy.window().then(win => win.eval(`(() => {
      const previous = {map, groundItems, currentZ, x: player.x, y: player.y, rngState, images: USE_TILE_IMAGES}
      const originalBob = submergedChestBobOffset
      const chestPath = RENDER_STYLE.groundItems.chest.image
      const originalChestImage = preloadedImages.get(chestPath)
      const check = (condition, message) => { if (!condition) throw Error(message) }
      try {
        map = Array.from({length:MAP_H}, () => Array(MAP_W).fill('grass'))
        map[20][20] = 'water'
        groundItems = [
          {x: 20, y: 20, kind: 'chest', tier: 2, opened: false},
          {x: 21, y: 20, kind: 'chest', tier: 2, opened: false}
        ]
        currentZ = 0
        player.x = 20
        player.y = 21
        USE_TILE_IMAGES = true
        if (!originalChestImage) {
          const replacement = document.createElement('canvas')
          replacement.width = 2; replacement.height = 2
          replacement.getContext('2d').fillRect(0, 0, 2, 2)
          preloadedImages.set(chestPath, replacement)
        }
        const initialRng = rngState
        const initialPositions = JSON.stringify(groundItems)
        const times = [0, 675, 1350, 2025, 2700]
        const offsets = times.map(time => originalBob(20, 20, time))
        check(JSON.stringify(offsets[0]) === JSON.stringify(offsets[4]), 'bob motion loops')
        check(new Set(offsets.map(offset => offset.dx + ',' + offset.dy)).size > 1,
          'sprite bobs over time even without gameplay turns')
        check(offsets.every(offset => Math.abs(offset.dx) <= Math.max(1, Math.round(TILE_PX / 40)) &&
          Math.abs(offset.dy) <= Math.max(1, Math.round(TILE_PX / 20))), 'bob remains inside its tile')
        check(times.some(time => JSON.stringify(originalBob(20, 20, time)) !==
          JSON.stringify(originalBob(23, 20, time))), 'chests have different animation phases')
        const called = []
        submergedChestBobOffset = (x, y, time) => {
          called.push({x, y, time})
          return originalBob(x, y, time)
        }
        renderScene(675)
        renderScene(1350)
        check(called.length === 2 && called.every(c => c.x === 20 && c.y === 20),
          'only the submerged chest animates in tile mode')
        USE_TILE_IMAGES = false
        renderScene(2025)
        check(called.length === 2, 'ASCII mode keeps chests stationary')
        check(JSON.stringify(groundItems) === initialPositions, 'animation never moves the actual chests')
        check(rngState === initialRng, 'animation never consumes game RNG')
      } finally {
        submergedChestBobOffset = originalBob
        map = previous.map
        groundItems = previous.groundItems
        currentZ = previous.currentZ
        player.x = previous.x
        player.y = previous.y
        rngState = previous.rngState
        USE_TILE_IMAGES = previous.images
        if (!originalChestImage) preloadedImages.delete(chestPath)
      }
      return true
    })()`))
  })

  it('hides real and disguised chests outside current sight instead of remembering them', () => {
    cy.window().then(win => win.eval(`(() => {
      const previous = {map, groundItems, currentZ, camX, camY, discovered: discovered[20][20]}
      const originalDrawSwimmingCreature = drawSwimmingCreature
      const originalBob = submergedChestBobOffset
      const check = (condition, message) => { if (!condition) throw Error(message) }
      try {
        map = Array.from({length:MAP_H}, () => Array(MAP_W).fill('grass'))
        map[20][20] = 'water'
        groundItems = [{x: 20, y: 20, kind: 'chest', tier: 2, opened: false},
          {x: 20, y: 21, kind: 'chest', tier: 2, opened: false, isMimic: true}]
        currentZ = 0
        camX = 15
        camY = 15
        discovered[20][20] = true
        const clips = []
        let bobCalls = 0
        submergedChestBobOffset = (...args) => {
          bobCalls++
          return originalBob(...args)
        }
        drawSwimmingCreature = (px, py, draw, visibleFraction) => {
          const tx = Math.floor((px + TILE_PX / 2) / TILE_PX + camX)
          const ty = Math.floor((py + TILE_PX / 2) / TILE_PX + camY)
          if (tx === 20 && ty === 20) {
            clips.push({terrain: map[ty]?.[tx], fraction: visibleFraction ?? 1 / 2})
          }
          return originalDrawSwimmingCreature(px, py, draw, visibleFraction)
        }
        check(!rememberGroundObject(groundItems[0]),'real chest is not remembered outside sight')
        check(!rememberGroundObject(groundItems[1]),'disguised Mimic is not remembered outside sight')
        drawRememberedScenery(() => false)
        check(clips.length === 0,'no chest or disguised Mimic is drawn outside current sight')
        check(bobCalls === 0, 'hidden chests do not bob outside current sight')
      } finally {
        drawSwimmingCreature = originalDrawSwimmingCreature
        submergedChestBobOffset = originalBob
        map = previous.map
        groundItems = previous.groundItems
        currentZ = previous.currentZ
        camX = previous.camX
        camY = previous.camY
        discovered[20][20] = previous.discovered
      }
      return true
    })()`))
  })

})
