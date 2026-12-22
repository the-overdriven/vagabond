describe('Dwarven Ruins shortcut lift', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.get('#raceOverlay .panelbox').should('be.visible')
    cy.get('#loadingOverlay').should('not.be.visible')
    // This spec generates its own fixed-seed worlds. Bootstrap the runtime from
    // the fixture without generating an unrelated random world first.
    cy.window().should(win => expect(win.eval('!!BASE_MAP_CONFIG.world?.defaultSize')).to.equal(true))
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.__liftBootstrapSave=save
      win.eval(`loadGameFromObject(window.__liftBootstrapSave,{isReplayInit:true})`)
      delete win.__liftBootstrapSave
      win.eval(`raceOpen=false;document.getElementById('raceOverlay').classList.remove('show')`)
    }))
  })

  it('places a seeded D1-to-deeper lift in the configured range and powers it from the deeper lever', () => {
    cy.window().then(win => win.eval(`(async () => {
      const check = (ok, msg) => { if (!ok) throw new Error(msg) }
      replayRecording = false
      replayPlaying = false
      currentZ = 0
      currentCave = -1
      map = surfaceMap
      applyWorldTraits([])

      const cfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins
      const oldRange = cfg.levelCountRange.slice()
      const oldShortcut = cfg.shortcut.targetFloorProgressRange.slice()
      cfg.levelCountRange = [5, 5]
      cfg.shortcut.targetFloorProgressRange = [0.5, 1]
      WORLD_SEED = 54321
      rngState = WORLD_SEED
      await generateNewWorld()
      cfg.levelCountRange = oldRange
      cfg.shortcut.targetFloorProgressRange = oldShortcut

      const lift = dwarvenRuinsLiftShortcut()
      check(lift && lift.id === 'dwarven-ruins-lift-1', 'lift metadata exists')
      check(lift.upper.floor === 1 && lift.upper.z === -4, 'upper platform is fixed on D1')
      const upperReachable = dungeonWalkDistances(deepLevels[2].map, deepLevels[2].caves[0].entrances[0])
      check(upperReachable.has(keyXY(lift.upper.x, lift.upper.y)),
        'D1 platform stays on the entrance side of intact locks')
      check(lift.lower.floor >= 3 && lift.lower.floor <= 6, 'six-floor target is chosen from D3-D6')
      check(!dungeonPackageLevels('dwarvenRuins')[lift.lower.floor - 1].level.importedDungeonLevel,
        'the imported DF floor is never overwritten by a lift endpoint')
      check(lift.lower.z === chainZForDepth(lift.lower.floor + 3), 'lower floor z matches floor metadata')
      check(lift.upper.x === lift.lower.x && lift.upper.y === lift.lower.y, 'platforms share global X/Y')
      for(let z=lift.upper.z-1;z>lift.lower.z;z--)
        check(depthUndergroundMap(chainDepthForZ(z))[lift.upper.y][lift.upper.x] === 'dwarvenliftshaft', 'intermediate shaft is reserved on global map')
      check(!TILE.dwarvenliftshaft.walk && TILE.dwarvenliftshaft.blocksSight && TILE.dwarvenliftshaft.projectileBlock,
        'enclosed shaft is not accessible from an intermediate floor')
      check(!lift.unlocked, 'lift begins unpowered')
      check(depthUndergroundMap(4)[lift.upper.y][lift.upper.x] === 'dwarvenliftoff', 'upper platform begins off')
      const lowerDepth = chainDepthForZ(lift.lower.z)
      check(depthUndergroundMap(lowerDepth)[lift.lower.y][lift.lower.x] === 'dwarvenliftoff', 'lower platform begins off')
      check(depthUndergroundMap(lowerDepth)[lift.lever.y][lift.lever.x] === 'dwarvenlever', 'deeper lever is generated beside lower platform')
      check(Math.abs(lift.lever.x - lift.lower.x) + Math.abs(lift.lever.y - lift.lower.y) === 1,
        'lever is cardinally adjacent to lower platform')
      check(TILE.dwarvenlever.walk === false && TILE.dwarvenlever.projectileBlock === true && TILE.dwarvenlever.blocksSight === true,
        'wall-mounted lever preserves wall blocking behavior')

      enemies = []
      npcs = []
      occupied = new Set()
      currentZ = lift.upper.z
      map = depthUndergroundMap(chainDepthForZ(currentZ))
      undergroundDiscovered = depthUndergroundDiscovered(chainDepthForZ(currentZ))
      currentCave = -1
      player.x = lift.upper.x
      player.y = lift.upper.y
      const beforeUpperInspect = turnCount
      inspect()
      check(currentZ === lift.upper.z && player.x === lift.upper.x && player.y === lift.upper.y,
        'D1 platform cannot activate or travel while unpowered')
      check(turnCount === beforeUpperInspect, 'checking an unpowered lift costs no turn')

      currentZ = lift.lower.z
      map = depthUndergroundMap(lowerDepth)
      undergroundDiscovered = depthUndergroundDiscovered(lowerDepth)
      player.x = lift.lower.x
      player.y = lift.lower.y
      const dx = lift.lever.x - player.x
      const dy = lift.lever.y - player.y
      const beforeLever = turnCount
      await tryMove(dx, dy)
      check(turnCount === beforeLever + 1, 'lever activation costs exactly one turn')
      check(player.x === lift.lower.x && player.y === lift.lower.y, 'bumping lever does not move player')
      check(lift.unlocked, 'lever permanently powers lift')
      check(depthUndergroundMap(4)[lift.upper.y][lift.upper.x] === 'dwarvenlifton' &&
        depthUndergroundMap(lowerDepth)[lift.lower.y][lift.lower.x] === 'dwarvenlifton',
        'activation powers both endpoints')
      check(depthUndergroundMap(lowerDepth)[lift.lever.y][lift.lever.x] === 'dwarvenleverpulled',
        'activated lever changes to its persistent pulled terrain state')
      check(RENDER_STYLE.terrainTiles.dwarvenleverpulled?.image === 'img/tiles/dwarven-lever-pulled.png', 'pulled lever uses its dedicated sprite')

      const beforeTravelTurn = turnCount
      const beforeTravelRng = rngState
      const rat=ENEMY_TEMPLATE_BY_NAME['Giant Rat']
      const occupant=addEnemy({...rat,baseName:rat.name,x:lift.upper.x,y:lift.upper.y,
        level:lift.upper.z,levelKind:'chain',alive:true,hp:rat.hp,maxHp:rat.hp})
      rebuildActiveLevelOccupancy()
      await inspect()
      check(currentZ === lift.upper.z && player.x === lift.upper.x && player.y === lift.upper.y,
        'lower lift arrives at exact D1 endpoint')
      check(turnCount === beforeTravelTurn, 'lift travel follows transition convention and costs no combat turn')
      check(occupant.x !== player.x || occupant.y !== player.y, 'occupant yields the exact platform')
      check(occupied.has(keyXY(occupant.x,occupant.y)) && !occupied.has(keyXY(player.x,player.y)), 'destination occupancy is rebuilt')
      check(rngState === beforeTravelRng, 'displacing the creature consumes no RNG')
      await inspect()
      check(currentZ === lift.lower.z && player.x === lift.lower.x && player.y === lift.lower.y,
        'upper lift returns to exact deeper endpoint')

      // The two shortcut systems use the same map presentation, including
      // historical full-map previews and the nearby side minimap.
      const green = RENDER_STYLE.minimap.dungeonShortcut.color
      const captureSquares = (ctx, paint) => {
        const squares = []
        const oldFillRect = ctx.fillRect
        ctx.fillRect = function(x, y, width, height) {
          if (this.fillStyle === green) squares.push({x, y, width, height})
          return oldFillRect.call(this, x, y, width, height)
        }
        try { paint() } finally { ctx.fillRect = oldFillRect }
        return squares
      }
      const checkShortcutSquare = (endpoint, label) => {
        const depth = chainDepthForZ(endpoint.z)
        const level = deepLevels[depth-2]
        const seen = level.discovered
        // Keep the historical floor browseable even with the shortcut fogged.
        seen[endpoint.y][endpoint.x-1] = true
        seen[endpoint.y][endpoint.x] = true
        currentZ = 0; currentCave = -1; map = surfaceMap
        mapViewKey = 'chain:' + depth
        mapPanX = endpoint.x; mapPanY = endpoint.y
        const worldSquares = captureSquares(mctx, () => renderMinimapCanvas(mctx, MAP_SCALE, 0, 0, true))
        check(worldSquares.length === 1 && worldSquares[0].width === 4 * MAP_ZOOMS[mapZoomIndex] &&
          worldSquares[0].width === worldSquares[0].height,
          label + ' shows a visible green square on a browsed full-map floor')

        currentZ = endpoint.z; currentCave = -1; map = level.map
        undergroundDiscovered = seen
        player.x = endpoint.x; player.y = endpoint.y
        const origin = sideMiniOrigin()
        const sideSquares = captureSquares(sideCtx,
          () => renderMinimapCanvas(sideCtx, SIDE_SCALE, origin.x, origin.y, false))
        check(sideSquares.length === 1 && sideSquares[0].width === 4 &&
          sideSquares[0].width === sideSquares[0].height,
          label + ' shows a visible green square on the side minimap')

        seen[endpoint.y][endpoint.x] = false
        check(captureSquares(sideCtx,
          () => renderMinimapCanvas(sideCtx, SIDE_SCALE, origin.x, origin.y, false)).length === 0,
          label + ' is hidden from the side minimap before discovery')
        check(captureSquares(mctx,
          () => renderMinimapCanvas(mctx, MAP_SCALE, 0, 0, true)).length === 0,
          label + ' is hidden on historical full-map floors before discovery')
        seen[endpoint.y][endpoint.x] = true
      }
      checkShortcutSquare(lift.upper, 'Ruins upper lift')
      checkShortcutSquare(lift.lower, 'Ruins lower lift')
      const cage = dwarvenMinesCageShortcut()
      check(!!cage, 'Mines cage metadata exists alongside the Ruins lift')
      checkShortcutSquare(cage.upper, 'Mines upper haulage cage')
      checkShortcutSquare(cage.lower, 'Mines lower haulage cage')
      const shaftDepth = chainDepthForZ(cage.upper.z) + 1
      const shaftSeen = depthUndergroundDiscovered(shaftDepth)
      shaftSeen[cage.upper.y][cage.upper.x] = true
      mapViewKey = 'chain:' + shaftDepth
      check(captureSquares(mctx,
        () => renderMinimapCanvas(mctx, MAP_SCALE, 0, 0, true)).length === 0,
        'intermediate rope shaft is not marked as a usable cage')
    })()`))
  })

  it('persists and replays lift activation deterministically', () => {
    cy.window().then(win => win.eval(`(async () => {
      const check = (ok, msg) => { if (!ok) throw new Error(msg) }
      replayRecording = false
      replayPlaying = false
      replayData = null
      replayAnimationsDisabled = true
      currentZ = 0
      currentCave = -1
      map = surfaceMap
      applyWorldTraits([])
      WORLD_SEED = 12345
      rngState = WORLD_SEED
      await generateNewWorld()

      const lift = dwarvenRuinsLiftShortcut()
      const lowerDepth = chainDepthForZ(lift.lower.z)
      currentZ = lift.lower.z
      map = depthUndergroundMap(lowerDepth)
      undergroundDiscovered = depthUndergroundDiscovered(lowerDepth)
      currentCave = -1
      enemies = []
      npcs = []
      occupied = new Set()
      player.x = lift.lower.x
      player.y = lift.lower.y
      turnCount = 0
      consecutiveWaitTurns = 0
      const dx = lift.lever.x - player.x
      const dy = lift.lever.y - player.y

      const rat=ENEMY_TEMPLATE_BY_NAME['Giant Rat']
      const occupant=addEnemy({...rat,baseName:rat.name,x:lift.upper.x,y:lift.upper.y,
        level:lift.upper.z,levelKind:'chain',alive:true,hp:rat.hp,maxHp:rat.hp})
      const occupantId=occupant.id
      startReplayRecording()
      await tryMove(dx, dy)
      check(replayData.actions.length === 1 && replayData.actions[0].type === 'move', 'lever bump records as one move action')
      check(dwarvenRuinsLiftShortcut().unlocked && turnCount === 1, 'recorded activation powers lift in one turn')
      const beforeInspectRng=replayData.rng.length
      await inspect()
      const recorded = JSON.parse(JSON.stringify(replayData))
      check(recorded.actions.length===2 && recorded.actions[1].type==='inspect','lift travel records as inspect')
      check(recorded.rng.length===beforeInspectRng,'occupied arrival consumes no extra RNG')
      check(currentZ===lift.upper.z && player.x===lift.upper.x && player.y===lift.upper.y,'recorded travel preserves X/Y')
      const displaced={x:occupant.x,y:occupant.y}

      const save = JSON.parse(JSON.stringify(buildSaveObject()))
      check(save.version === SAVE_VERSION && save.dungeonShortcuts.find(shortcut => shortcut.id === WORLD_GEN_CONFIG.dungeons.dwarvenRuins.shortcut.id)?.unlocked === true, 'current save schema stores powered lift metadata')
      loadGameFromObject(save, {isReplayInit:true})
      check(dwarvenRuinsLiftShortcut().unlocked, 'powered state restores')
      const restored=dwarvenRuinsLiftShortcut()
      check(restored.upper.x===restored.lower.x && restored.upper.y===restored.lower.y,'saved platforms retain their shared coordinates')
      for(let z=restored.upper.z-1;z>restored.lower.z;z--)
        check(depthUndergroundMap(chainDepthForZ(z))[restored.upper.y][restored.upper.x]==='dwarvenliftshaft','saved intermediate shaft restores')
      check(depthUndergroundMap(4)[dwarvenRuinsLiftShortcut().upper.y][dwarvenRuinsLiftShortcut().upper.x] === 'dwarvenlifton',
        'powered upper platform terrain restores')
      check(depthUndergroundMap(chainDepthForZ(dwarvenRuinsLiftShortcut().lower.z))[dwarvenRuinsLiftShortcut().lower.y][dwarvenRuinsLiftShortcut().lower.x] === 'dwarvenlifton',
        'powered lower platform terrain restores')
      check(depthUndergroundMap(chainDepthForZ(dwarvenRuinsLiftShortcut().lever.z))[dwarvenRuinsLiftShortcut().lever.y][dwarvenRuinsLiftShortcut().lever.x] === 'dwarvenleverpulled',
        'pulled lever terrain remains pulled after load')

      loadGameFromObject(recorded.initialState, {isReplayInit:true})
      replayAnimationsDisabled = true
      replaySimulationMode = true
      activeReplay = recorded
      replayPlaying = true
      replayRecording = false
      replayRngIndex = 0
      try {
        for (const action of recorded.actions) await runReplayAction(action)
        check(dwarvenRuinsLiftShortcut().unlocked && turnCount === 1, 'replay reaches identical powered state and turn count')
        const replayed=dwarvenRuinsLiftShortcut()
        const replayedOccupant=enemies.find(e=>e.id===occupantId)
        check(currentZ===replayed.upper.z && player.x===replayed.upper.x && player.y===replayed.upper.y,'replay restores exact upper landing')
        check(replayedOccupant.x===displaced.x && replayedOccupant.y===displaced.y,'replay displaces the creature identically')
        check(replayRngIndex === recorded.rng.length, 'replay consumes identical RNG trace')
      } finally {
        replayPlaying = false
        replaySimulationMode = false
        activeReplay = null
      }
    })()`))
  })
})
