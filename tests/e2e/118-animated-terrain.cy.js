describe('Animated terrain rendering', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.get('#raceName').clear().type('Water Tester')
    cy.get('#worldSizeSelect').select('XS')
    cy.get('#btnBegin').click()
    cy.get('#loadingOverlay', {timeout: 180000}).should('not.be.visible')
    cy.get('#raceOverlay').should('not.have.class', 'show')
  })

  it('uses one animation frame throughout a moving water repaint', () => {
    cy.window().then(win => {
      const result = win.eval(`(() => {
        const previous = {map, currentZ, moveAnim, resolveVisualImage}
        const water = RENDER_STYLE.terrainTiles.water
        const duration = water.frameDuration || 120
        const selected = []
        const clock = performance.now.bind(performance)
        let reads = 0
        try {
          map = Array.from({length: MAP_H}, () => Array(MAP_W).fill('water'))
          currentZ = 0
          moveAnim = {fromX: player.x - 1, fromY: player.y, toX: player.x,
            toY: player.y, start: duration - 70, duration: MOVE_ANIM_MS}
          performance.now = () => duration + (++reads) * duration
          resolveVisualImage = visual => {
            const image = previous.resolveVisualImage(visual)
            if (visual?.frames === water.frames) selected.push(image)
            return image
          }
          render(duration - 1)
          const first = selected.splice(0)
          render(duration)
          return {
            count: first.length,
            first: first.every(image => image === preloadedImages.get(water.frames[0])),
            next: selected.length > 0 && selected.every(image => image === preloadedImages.get(water.frames[1])),
            clockRestored: visualFrameTime === null
          }
        } finally {
          performance.now = clock
          resolveVisualImage = previous.resolveVisualImage
          map = previous.map
          currentZ = previous.currentZ
          moveAnim = previous.moveAnim
          render()
        }
      })()`)
      expect(result.count).to.be.greaterThan(1)
      expect(result.first).to.equal(true)
      expect(result.next).to.equal(true)
      expect(result.clockRestored).to.equal(true)
    })
  })

  it('prepares all terrain frames before drawing, including after zoom', () => {
    cy.window().then(win => {
      const result = win.eval(`(() => {
        function prepared() {
          const missing = []
          for (const visual of Object.values(RENDER_STYLE.terrainTiles)) {
            for (const path of visual.frames || []) {
              const image = preloadedImages.get(path)
              const key = TILE_PX + '|' + (visual.scale ?? 1) + '|' + (visual.filter || '') + '|false'
              if (!image || !image.naturalWidth) missing.push(path + ': not decoded')
              else if (!scaledVisualCache.get(image)?.has(key)) missing.push(path + ': not scaled at ' + key)
            }
          }
          return missing
        }
        const before = prepared()
        const originalSize = requestedTilePx
        try {
          changeTileSize(1)
          return {before, after: prepared()}
        } finally {
          setTileSize(originalSize)
        }
      })()`)
      expect(result.before, 'unprepared frames at startup').to.deep.equal([])
      expect(result.after, 'unprepared frames after zoom').to.deep.equal([])
    })
  })
  it('keeps every land pair opaque and stable across the eight-tile wrap', () => {
    cy.window().then(win => {
      const pairs = win.eval(`(() => {
        const names = ['grass', 'sand', 'snow', 'swamp']
        const savedTurn = turnCount
        try {
          for (const name of ['grass','hill','hillSnow']) {
            const visual = RENDER_STYLE.terrainTiles[name]
            const paths = new Set([visual.image,visual.leftImage,visual.middleImage,
              visual.rightImage].filter(Boolean))
            for (const path of paths) {
              const image = resolveVisualImage({image:path})
              const pixelsAt = phase => {
                turnCount = worldCycleStartTurn + phase
                return terrainPixels(scaledVisualCanvas(image,1))
              }
              const day = pixelsAt(499), night = pixelsAt(500), dawn = pixelsAt(1000)
              if (!day.some((value,i) => i%4 === 1 && value > night[i]) ||
                  !day.every((value,i) => value === dawn[i] &&
                    (i%4 !== 3 || value === night[i])))
                throw Error(name + ' palette must follow sunset and dawn and preserve alpha')
            }
          }
        } finally {
          turnCount = savedTurn
        }
        const field = Array.from({length:3}, () => Array(3).fill('forest'))
        field[1][1] = 'grass'
        if (makeScreeTile(1,1,field)) throw Error('Scree on a wooded clearing without hills')
        field.forEach(row => row.fill('grass'))
        if (screeCorner(1,1,field) !== 0) throw Error('Exposed soil on an open plain')
        const foothills = Array.from({length:9}, () => Array(9).fill('grass'))
        foothills[1][4] = 'mountain'
        if (screeCorner(4,4,foothills) <= 0 || screeCorner(4,8,foothills) !== 0)
          throw Error('Mountain apron must extend beyond one tile and taper off')
        field[0].fill('mountain')
        field[1].fill('grass')
        const before = rngState
        const first = terrainPixels(makeScreeTile(1,1,field))
        const again = terrainPixels(makeScreeTile(1,1,field))
        if (!first.some(value => value) || !first.every((value,i) => value === again[i]) ||
            before !== rngState) throw Error('Unstable foothill scenery')
        const strip = Array.from({length:7}, () =>
          ['grass','grass','grass','grass','sand','sand','sand','sand'])
        const sample = x => surfaceBlendBiomes(strip[3][x],x,3,strip)
        const inner = sample(2), border = sample(3)
        if (inner.materialMasks[4] !== border.materialMasks[3] ||
            inner.materialMasks[5] !== border.materialMasks[4] ||
            inner.materialMasks[4] === border.materialMasks[4])
          throw Error('Adjacent tiles must agree on both centers of a fading transition')
        const size = TILE_PX, minimum = Math.ceil(.10*size*size)
        const patchWidth = Math.floor(size/2), patchHeight = Math.floor((minimum-1)/patchWidth)
        const tinyPatch = (u,v) => ({
          material: Math.floor(u*size)<patchWidth && Math.floor(v*size)<patchHeight ? 1 : 0,
          dry:1,wet:0,total:1
        })
        const filter = dryPatchFilter([],0,0,tinyPatch)
        if (filter(.5/size,.5/size,1)!==0)
          throw Error('Dry patch below 10% survives the final material filter')
        let count = 0
        for (const [i, left] of names.entries()) {
          for (const right of names.slice(i + 1)) {
            const layout = Array(3).fill([left, left, right]).flat()
            const pixels = terrainPixels(surfaceGroundBlendCanvas(layout, 7, 0))
            if (!pixels.every((value, index) => index % 4 !== 3 || value === 255))
              throw Error('Transparent ground between ' + left + ' and ' + right)
            if (right !== 'swamp' || left === 'sand') {
              const source = name => terrainPixels(scaledVisualCanvas(
                resolveVisualImage(RENDER_STYLE.terrainTiles[name]),1))
              const a = source(left), b = source(right)
              for (let p=0;p<pixels.length;p+=4) {
                const matches = data => pixels[p] === data[p] && pixels[p+1] === data[p+1] &&
                  pixels[p+2] === data[p+2]
                if (!matches(a) && (left === 'grass' || !matches(b)))
                  throw Error('Hard-edged land patches must retain original texture colors')
              }
            }
            const repeated = terrainPixels(surfaceGroundBlendCanvas(layout, 15, 0))
            if (!pixels.every((value, index) => value === repeated[index]))
              throw Error('Unstable terrain pattern')
            count++
          }
        }
        const threeWay = ['sand','swamp','swamp','sand','sand','swamp','grass','grass','swamp']
        threeWay.materialMasks = surfaceMaterialMasks(threeWay, 3)
        const threeWaySample = dryGroundSampler(threeWay, 7, 0)
        for (let y=0; y<TILE_PX; y++) for (let x=0; x<TILE_PX; x++) {
          const value = threeWaySample((x + .5) / TILE_PX, (y + .5) / TILE_PX)
          if (value.material === 1 && value.wet > 0)
            throw Error('Sand must not soft-blend with swamp at a three-way junction')
        }
        return count
      })()`)
      expect(pairs).to.equal(6)
    })
  })

  it('keeps ground blends and diagonal rivers connected without replacing terrain textures', () => {
    cy.window().then(win => {
      const result = win.eval(`(() => {
        const originalMap = map, originalSurfaceMap = surfaceMap, originalUnderlays = tileUnderlays, originalZ = currentZ
        const ground = RENDER_STYLE.terrainTiles
        const surfaceWaterCadenceMatches = ground.river.frameDuration === ground.water.frameDuration &&
          ground.frozenriver.frameDuration === ground.water.frameDuration
        const x = 4, y = 4
        const cell = (dx, dy, tile) => {map[y + dy][x + dx] = tile}
        const reset = (tile, fill = tile) => {
          map = Array.from({length:9}, () => Array(9).fill(fill))
          surfaceMap = map // The real renderer only blends the authoritative surface.
          cell(0, 0, tile)
        }
        try {
          currentZ = 0
          tileUnderlays = {}
          reset('sand')
          cell(0, -1, 'grass'); cell(1, 0, 'grass')
          const sand = terrainVisual('sand', x, y)
          const sandBasePreserved = sand.image === ground.sand.image
          const sandBlend = sand.groundBlend

          reset('snow')
          cell(0, -1, 'sand'); cell(1, 0, 'grass')
          const snow = terrainVisual('snow', x, y)
          const snowBasePreserved = snow.image === ground.snow.image
          const snowBlend = snow.groundBlend

          reset('river', 'grass')
          cell(-1, -1, 'river'); cell(1, 1, 'river')
          const river = terrainVisual('river', x, y)
          const riverBasePreserved = river.frames === ground.river.frames && river.image === ground.river.image
          const riverDiagonalArms = river.diagonalRiverArms
          const riverGround = river.baseTileKey
          const riverHasNoTransparentMain = river.frames?.length > 0 && river.image !== null

          // A diagonal-only segment feeds a cardinal river: both ends must
          // retain the same arm, and the cardinal endpoint keeps its full base.
          reset('river', 'grass')
          cell(0, 1, 'river'); cell(1, -1, 'river')
          const junction = terrainVisual('river', x, y)
          const diagonal = terrainVisual('river', x + 1, y - 1)
          const mixedJoin = junction.diagonalRiverJoinArms === 2 && !junction.diagonalRiverArms &&
            diagonal.diagonalRiverArms === 8 && junction.frames === ground.river.frames
          cell(0, 0, 'water')
          const lakeJoin = terrainVisual('water', x, y).diagonalRiverJoinArms === 2
          cell(0, 0, 'frozenriver'); cell(0, 1, 'frozenriver'); cell(1, -1, 'frozenriver')
          const frozenJoin = terrainVisual('frozenriver', x, y).diagonalRiverJoinArms === 2
          const bridges = diagonalWaterLandCorners(x+1,y)
          const landBridge = bridges.length === 1 && bridges[0].ax === x+1 &&
            bridges[0].ay === y-1 && bridges[0].dx === -1
          const frozenGround = diagonalRiverGround(x+1,y-1) === 'snow'
          const savedPixels = ctx.getImageData(0,0,TILE_PX,TILE_PX)
          const savedFrameTime = visualFrameTime
          let landBridgePixels
          try {
            visualFrameTime = 0
            drawTerrainVisualStack(0,0,'grass',x+1,y,terrainVisual('grass',x+1,y),'#456c26')
            const actual = ctx.getImageData(2,2,1,1).data
            const expected = scaledVisualCanvas(resolveVisualImage(ground.frozenriver),1)
              .getContext('2d').getImageData(2,2,1,1).data
            landBridgePixels = actual.every((value,index) => value === expected[index])
          } finally {
            visualFrameTime = savedFrameTime
            ctx.putImageData(savedPixels,0,0)
          }
          const opaqueGround = ['grass','sand','snow','water','river','frozenriver']
            .every(key => overlayBaseTileKey(key,x,y) === null)
          cell(1, 0, 'river')
          const ordinaryCorner = !terrainVisual('frozenriver', x, y).diagonalRiverJoinArms

          reset('lava')
          tileUnderlays[keyXY(x-1,y)] = 'sand'
          if (terrainVisual('lava',x,y).shoreBlend) throw new Error('land seam inside lava pool')
          delete tileUnderlays[keyXY(x-1,y)]
          cell(0,-1,'snow'); cell(-1,0,'sand'); cell(1,1,'grass')
          const lava = terrainVisual('lava',x,y)
          if (lava.shoreBlend[1] !== 'snow' || lava.shoreBlend[3] !== 'sand' ||
              lava.shoreBlend[8] !== 'grass' || lava.frames !== ground.lava.frames)
            throw new Error('mixed terrain around animated lava')
          // Grass/snow/water junction from the reported white corner patch.
          reset('water')
          cell(0,-1,'grass'); cell(-1,-1,'snow')
          const mixedShore = terrainVisual('water',x,y)
          const bank = [null,'sand',null,null,null,null,null,null,null]
          const straight = ['sand','sand','sand',null,null,null,null,null,null]
          if (shorelineAlpha(bank,0,0,0.5,0.5,64) !== 0 ||
              !Array.from({length: 32}, (_,i) =>
                shorelineAlpha(straight,0,0,(i+0.5)/32,0.31,64)).some(alpha => alpha === 0) ||
              !Array.from({length: 32}, (_,i) =>
                shorelineAlpha(straight,0,0,(i+0.5)/32,0.31,64)).some(alpha => alpha === 1))
            throw new Error('water centers stay open and straight banks vary within one tile')
          reset('snow')
          for (const isolated of ['water','ice']) {
            cell(0,0,isolated)
            const pond = terrainVisual(isolated,x,y)
            if (!pond.enclosedBank || shorelineAlpha(pond.shoreBlend,x,y,0.78,0.64,64,false,true) !== 0)
              throw new Error('isolated pond keeps a broad visible center')
          }
          reset('water')
          cell(-1,0,'crackingice')
          if (!terrainVisual('water',x,y).iceEdge?.[3])
            throw new Error('cracking lake ice extends into the adjacent water texture')
          reset('ice')
          cell(0,-1,'grass')
          const lakeIceKeepsOldEdges = !terrainVisual('ice',x,y).waterBank
          reset('swamp')
          cell(0,0,'swamppool')
          const swampPoolKeepsOldEdges = !terrainVisual('swamppool',x,y).waterBank
          reset('river')
          cell(0,-1,'grass')
          const riverKeepsOldEdges = !terrainVisual('river',x,y).waterBank
          reset('frozenriver')
          cell(0,-1,'snow')
          const frozenRiverKeepsOldEdges = !terrainVisual('frozenriver',x,y).waterBank
          reset('water')
          cell(0,-1,'grass'); cell(-1,-1,'snow')
          const sharedShoreBiomes = mixedShore.shoreBlend[4] === null &&
            mixedShore.shoreBlend[0] === 'snow' && mixedShore.shoreBlend[1] === 'grass'
          reset('water')
          cell(0,-1,'grass')
          const grassyShore = terrainVisual('water',x,y)
          const shoreBankFixture = !!grassyShore.waterBank
          const bankPlain = buildSurfaceShoreBlendCanvas(
            {...grassyShore,waterBank:false},grassyShore.shoreBlend,false)
          const bankStyled = buildSurfaceShoreBlendCanvas(
            grassyShore,grassyShore.shoreBlend,false)
          const plainPixels = bankPlain.getContext('2d').getImageData(0,0,TILE_PX,TILE_PX).data
          const styledPixels = bankStyled.getContext('2d').getImageData(0,0,TILE_PX,TILE_PX).data
          let bankChanged = 0, newWaterPixels = 0
          for (let i=0; i<styledPixels.length; i+=4) {
            if (plainPixels[i+3] > 0 &&
                (Math.abs(styledPixels[i]-plainPixels[i]) > 6 ||
                 Math.abs(styledPixels[i+1]-plainPixels[i+1]) > 6 ||
                 Math.abs(styledPixels[i+2]-plainPixels[i+2]) > 6)) bankChanged++
            else if (plainPixels[i+3] === 0 && styledPixels[i+3] > 0) newWaterPixels++
          }
          const shoreBankArt = bankChanged > 0 && newWaterPixels === 0
          reset('lava')
          cell(0,-1,'grass')
          const lavaBanksUntouched = !terrainVisual('lava',x,y).waterBank &&
            !terrainVisual('grass',x,y-1).waterBank
          reset('water')
          cell(0,-1,'grass'); cell(-1,-1,'snow')
          const oldPixels = ctx.getImageData(0,0,TILE_PX,TILE_PX)
          let noWhiteCornerPatch
          try {
            drawTerrainVisualStack(0,0,'water',x,y,mixedShore,'#000')
            const sampleX = Math.max(2,Math.floor(TILE_PX*0.2))
            const pixel = ctx.getImageData(sampleX,0,1,1).data
            // This point belongs to the grass side of the shared shoreline;
            // the old diagonal snow sprite painted an isolated white patch.
            noWhiteCornerPatch = pixel[0] < 160 && pixel[2] < 150
          } finally {ctx.putImageData(oldPixels,0,0)}

          reset('water')
          cell(-1, -1, 'grass')
          const water = terrainVisual('water', x, y)
          const singleCorner = water.overlayImages?.filter(layer => layer.image === ground.water.transitionGrassCornerImage) || []
          const cornerUsesOneRotatedSprite = singleCorner.length === 1 && singleCorner[0].quarterTurns === 0

          currentZ = -1
          // Underground geometry is a different grid from the surface, even
          // when its contents happen to look identical to the surface fixture.
          const undergroundTerrain = map.map(row => row.slice())
          const underground = terrainVisual('water', x, y, undergroundTerrain)
          const undergroundNoShore = !underground.overlayImages?.length && !underground.caveBank
          undergroundTerrain[y-1][x] = 'cavefloor'
          undergroundTerrain[y][x-1] = 'cavewall'
          const caveWater = terrainVisual('water',x,y,undergroundTerrain)
          const caveBank = caveWater.caveBank
          const caveShore = caveBank?.[1]?.image === ground.cavefloor.image &&
            !caveBank[3] && caveWater.frames === ground.water.frames &&
            shorelineAlpha(caveBank,x,y,.5,.5,64) === 0 &&
            shorelineAlpha(caveBank,x,y,.5,.01,64) === 1

          // A real saved frozen-river zigzag must paint water, not only the
          // blue corner wedges. Reproduced from world seed -528562047.
          currentZ = 0
          reset('snow')
          for (const [dx, dy] of [[2,-3],[1,-2],[1,-1],[0,0],[-1,1],[-1,2],[-1,3]])
            cell(dx,dy,'frozenriver')
          const turns = terrainVisual('frozenriver', x, y)
          const frozenZigzag = turns.diagonalRiverArms === 10 && turns.baseTileKey === 'snow' &&
            terrainVisual('frozenriver', x+1, y-2).diagonalRiverJoinArms === 2
          const oldCenter = ctx.getImageData(0,0,TILE_PX,TILE_PX)
          const oldTime = visualFrameTime
          let frozenChannelPainted = false
          try {
            visualFrameTime = 0
            drawTerrainVisualStack(0,0,'frozenriver',x,y,turns,TILE.frozenriver.bg)
            const cx = Math.floor(TILE_PX/2), cy = Math.floor(TILE_PX/2)
            const visible = ctx.getImageData(cx,cy,1,1).data
            const source = scaledVisualCanvas(resolveVisualImage(ground.frozenriver),1)
              .getContext('2d').getImageData(cx,cy,1,1).data
            frozenChannelPainted = visible.every((value,i) => value === source[i])
          } finally {
            visualFrameTime = oldTime
            ctx.putImageData(oldCenter,0,0)
          }
          return {sandBasePreserved,sandBlend,snowBasePreserved,snowBlend,riverBasePreserved,riverDiagonalArms,riverGround,
            riverHasNoTransparentMain,cornerUsesOneRotatedSprite,undergroundNoShore,caveShore,
            mixedJoin,lakeJoin,frozenJoin,ordinaryCorner,landBridge,landBridgePixels,frozenGround,opaqueGround,sharedShoreBiomes,noWhiteCornerPatch,
            shoreBankFixture,shoreBankArt,lavaBanksUntouched,lakeIceKeepsOldEdges,
            swampPoolKeepsOldEdges,riverKeepsOldEdges,frozenRiverKeepsOldEdges,
            surfaceWaterCadenceMatches,frozenZigzag,frozenChannelPainted}
        } finally {
          map = originalMap
          surfaceMap = originalSurfaceMap
          tileUnderlays = originalUnderlays
          currentZ = originalZ
        }
      })()`)
      expect(result.sandBasePreserved).to.equal(true)
      expect([result.sandBlend[1],result.sandBlend[4],result.sandBlend[5]]).to.deep.equal(['grass','sand','grass'])
      expect(result.snowBasePreserved).to.equal(true)
      expect([result.snowBlend[1],result.snowBlend[4],result.snowBlend[5]]).to.deep.equal(['sand','snow','grass'])
      expect(result.riverBasePreserved).to.equal(true)
      expect(result.riverDiagonalArms).to.equal(5)
      expect(result.riverGround).to.equal('grass')
      expect(result.riverHasNoTransparentMain).to.equal(true)
      expect(result.cornerUsesOneRotatedSprite).to.equal(true)
      expect(result.undergroundNoShore).to.equal(true)
      expect(result.caveShore).to.equal(true)
      expect(result.mixedJoin).to.equal(true)
      expect(result.lakeJoin).to.equal(true)
      expect(result.frozenJoin).to.equal(true)
      expect(result.ordinaryCorner).to.equal(true)
      expect(result.landBridge).to.equal(true)
      expect(result.landBridgePixels).to.equal(true)
      expect(result.frozenGround).to.equal(true)
      expect(result.opaqueGround).to.equal(true)
      expect(result.sharedShoreBiomes).to.equal(true)
      expect(result.noWhiteCornerPatch).to.equal(true)
      expect(result.shoreBankFixture).to.equal(true)
      expect(result.shoreBankArt).to.equal(true)
      expect(result.lavaBanksUntouched).to.equal(true)
      expect(result.lakeIceKeepsOldEdges).to.equal(true)
      expect(result.swampPoolKeepsOldEdges).to.equal(true)
      expect(result.riverKeepsOldEdges).to.equal(true)
      expect(result.frozenRiverKeepsOldEdges).to.equal(true)
      expect(result.surfaceWaterCadenceMatches).to.equal(true)
      expect(result.frozenZigzag).to.equal(true)
      expect(result.frozenChannelPainted).to.equal(true)
    })
  })

  it('draws extruded surface hills and keeps snow rock artwork', () => {
    cy.window().then(win => {
      const result = win.eval(`(() => {
        const previous = {map, surfaceMap, tileUnderlays, currentZ, USE_TILE_IMAGES}
        try {
          currentZ = 0; USE_TILE_IMAGES = true; tileUnderlays = {}
          const hills = RENDER_STYLE.terrainTiles
          map = Array.from({length:15}, () => Array(15).fill('grass'))
          surfaceMap = map
          for (const x of [6,7,8]) map[7][x] = map[8][x] = 'hill'
          const hill = terrainVisual('hill',7,7)
          const hillShade = terrainVisual('grass',7,7).hillShade
          const neighbourShade = terrainVisual('grass',8,7).hillShade
          const farShade = terrainVisual('grass',0,0).hillShade
          const shadeCanvas = buildSurfaceHillShadeCanvas(neighbourShade)
          const shadePixels = shadeCanvas.getContext('2d')
            .getImageData(0,0,shadeCanvas.width,shadeCanvas.height).data
          let shadeAlpha = false
          for (let i=3; i<shadePixels.length; i+=4) if (shadePixels[i]) { shadeAlpha = true; break }
          const extrusionTaller = shadeCanvas.height === TILE_PX + hillExtrudeHeadroom()
          const seamA = sampleSurfaceHill(hillShade,7,7.5).level
          const seamB = sampleSurfaceHill(neighbourShade,7,7.5).level
          const continuousSeam = !!hillShade && !!neighbourShade &&
            Math.abs(seamA-seamB) < 1e-9
          const hillLiftsActors = surfaceHillLiftAt(7.5,7.5) > 0
          const towerBasesPreserved =
            terrainVisual('towerwindow',3,3,map).baseTileKey === 'dwarvenwall' &&
            terrainVisual('towerstairsup',3,3,map).baseTileKey === 'marble' &&
            terrainVisual('towerstairsdown',3,3,map).baseTileKey === 'marble' &&
            terrainVisual('towerstairsdown',3,3,map).image ===
              'img/tiles/dwarven-stairs-down.png'
          const adjacentShade = surfaceHillShade('grass',9,8,surfaceMap)
          const adjacentRawLevel = adjacentShade
            ? sampleSurfaceHill(adjacentShade,9.01,8.5).level : 0
          const adjacentGrassStaysLow = surfaceHillLiftAt(9.01,8.5) === 0
          let northClip = false
          {
            const oldCtx = ctx
            const clipCanvas = document.createElement('canvas')
            clipCanvas.width = TILE_PX * 2
            clipCanvas.height = TILE_PX * 3
            const cc = clipCanvas.getContext('2d')
            cc.fillStyle = '#ff0000'
            cc.fillRect(0, 0, clipCanvas.width, clipCanvas.height)
            const overlay = document.createElement('canvas')
            overlay.width = TILE_PX
            overlay.height = TILE_PX + hillExtrudeHeadroom()
            const oc = overlay.getContext('2d')
            oc.fillStyle = '#00ff00'
            oc.fillRect(0, 0, overlay.width, overlay.height)
            try {
              ctx = cc
              drawHillOverlayCanvas(overlay, TILE_PX, TILE_PX, {y:0})
            } finally { ctx = oldCtx }
            const above = cc.getImageData(TILE_PX, 0, 1, 1).data
            const inside = cc.getImageData(TILE_PX, TILE_PX + 1, 1, 1).data
            northClip = above[0] === 255 && above[1] === 0 &&
              inside[0] === 0 && inside[1] === 255
          }
          map[6][7] = 'mountain'
          map[7][7] = 'boulder'
          const groundUnderObject = !!terrainVisual('grass',7,7).hillShade
          map[6][7] = 'grass'
          map[7][7] = 'hill'
          const dryHillLift = surfaceHillLiftAt(7.5,7.5)
          map[7][6] = 'water'
          const wetHillLift = surfaceHillLiftAt(7.5,7.5)
          const waterAttenuatesRelief = wetHillLift > 0 && wetHillLift < dryHillLift &&
            !!surfaceHillShade('grass',7,7,surfaceMap)
          map[7][6] = 'hill'
          map = Array.from({length:15}, () => Array(15).fill('swamp'))
          surfaceMap = map
          tileUnderlays = {}
          for (const y of [6,7,8]) for (const x of [6,7,8]) map[y][x] = 'hill'
          const swampHillNeverSwampArt = overlayBaseTileKey('hill',7,7) === 'grass' &&
            terrainVisual('hill',7,7).baseTileKey === 'grass' &&
            !terrainVisual('swamp',7,7).hillShade &&
            !!terrainVisual('grass',7,7).hillShade
          map = Array.from({length:15}, () => Array(15).fill('grass'))
          surfaceMap = map
          tileUnderlays = {}
          map[7][7] = 'boulder'
          map[7][6] = 'hill'
          tileUnderlays[keyXY(7,7)] = 'sand'
          tileUnderlays[keyXY(7,6)] = 'sand'
          const sandRockBase = overlayBaseTileKey('boulder',7,7) === 'sand' &&
            terrainVisual('boulder',7,7).baseTileKey === 'sand' &&
            overlayBaseTileKey('hill',7,6) === 'sand' &&
            terrainVisual('hill',7,6).baseTileKey === 'sand'
          map = Array.from({length:15}, () => Array(15).fill('snow'))
          surfaceMap = map
          tileUnderlays = {}
          for (const x of [6,7,8]) map[7][x] = 'hill'
          const snowShade = terrainVisual('snow',7,7).hillShade
          const snowShadeArt = snowShade?.kind === 'snow' &&
            terrainVisual('hill',7,7).hillBlank === true
          map[7][5] = 'grass'
          const snowReliefSpill = terrainVisual('grass',5,7).hillShade?.kind === 'snow'
          tileUnderlays[keyXY(7,7)] = 'grass'
          const snowyGrassHill = overlayBaseTileKey('hill',7,7) === 'snow' &&
            terrainVisual('hill',7,7).baseTileKey === 'snow'
          delete tileUnderlays[keyXY(7,7)]
          map[7][7] = 'boulder'
          const snowyBoulder = terrainVisual('boulder',7,7).image === hills.boulderSnow.singleImage
          const boulderAssets = ['leftImage','middleImage','rightImage']
            .every(key => preloadedImages.has(hills.boulderSnow[key]))
          map[7][7] = 'snowmountain'
          const mountain = terrainVisual('snowmountain',7,7).image === hills.snowmountain.singleImage
          // Ordinary mountains with snow visible under them should share the
          // snowmountain artwork, without changing their stored terrain ID.
          map = Array.from({length:7}, () => Array(7).fill('grass'))
          surfaceMap = map
          tileUnderlays = {}
          map[3][3] = 'mountain'
          tileUnderlays[keyXY(3,3)] = 'snow'
          const snowyMountain = terrainVisual('mountain',3,3).image === hills.snowmountain.singleImage &&
            overlayBaseTileKey('mountain',3,3) === 'snow' && map[3][3] === 'mountain'
          const elevations = [0,1,2,3,4].map(z => {
            currentZ = z
            return terrainVisual('mountain',3,3,surfaceMap).image
          })
          const towerSame = elevations.every(image => image === hills.snowmountain.singleImage)
          currentZ = 0
          tileUnderlays[keyXY(3,3)] = 'grass'
          const ordinaryMountain = terrainVisual('mountain',3,3).image === hills.mountain.singleImage
          delete tileUnderlays[keyXY(3,3)]
          map[2][3] = 'snow'
          const inferredSnowMountain = terrainVisual('mountain',3,3).image === hills.snowmountain.singleImage
          // Mixed rows keep the original left/middle/right mountain silhouette.
          map[3][2] = map[3][4] = 'mountain'
          tileUnderlays[keyXY(2,3)] = 'grass'
          tileUnderlays[keyXY(3,3)] = 'snow'
          tileUnderlays[keyXY(4,3)] = 'snow'
          map[2][3] = 'grass'
          const mountainRow = [2,3,4].map(x => terrainVisual('mountain',x,3).image)
          USE_TILE_IMAGES = false
          const ascii = overlayBaseTileKey('hill',3,3) === null && TILE.mountain.ch === '▲'
          return {hillBlank:hill.hillBlank===true,hillShade:!!hillShade,
            neighbourShade:!!neighbourShade,farNoShade:!farShade,shadeAlpha,extrusionTaller,
            continuousSeam,hillLiftsActors,towerBasesPreserved,groundUnderObject,
            snowShadeArt,snowReliefSpill,snowyGrassHill,mountain,ascii,
            adjacentRawLevel,adjacentGrassStaysLow,northClip,swampHillNeverSwampArt,sandRockBase,
            waterAttenuatesRelief,
            snowyBoulder,boulderAssets,snowyMountain,towerSame,ordinaryMountain,
            inferredSnowMountain,mountainRow}
        } finally {
          map = previous.map; surfaceMap = previous.surfaceMap; tileUnderlays = previous.tileUnderlays
          currentZ = previous.currentZ; USE_TILE_IMAGES = previous.USE_TILE_IMAGES
        }
      })()`)
      expect(result.mountainRow).to.deep.equal(['img/tiles/mountain-left-tall.png',
        'img/tiles/snow-mountain-middle.png','img/tiles/snow-mountain-right.png'])
      for (const key of ['hillBlank','hillShade','neighbourShade','farNoShade','shadeAlpha',
        'extrusionTaller','continuousSeam','hillLiftsActors','towerBasesPreserved','groundUnderObject','snowShadeArt',
        'adjacentGrassStaysLow','northClip','swampHillNeverSwampArt','sandRockBase','mountain','ascii','snowyBoulder','boulderAssets','snowyMountain','towerSame',
        'ordinaryMountain','inferredSnowMountain','waterAttenuatesRelief','snowyGrassHill','snowReliefSpill'])
        expect(result[key],key).to.equal(true)
      expect(result.adjacentRawLevel).to.be.greaterThan(0)
    })
  })

  it('groups grass and sand textures when zoomed out', () => {
    cy.window().then(win => {
      const result = win.eval(`(() => {
        const previous = {TILE_PX}
        try {
          TILE_PX = 48
          const factors = {}
          for (const size of [96, 60, 48, 36, 32, 28, 24, 20]) {
            TILE_PX = size
            factors[size] = surfaceGroundTileFactor()
          }
          TILE_PX = 48
          const images = surfaceGroundGroupImages(6,6)
          const repeat = surfaceGroundGroupImages(6,6)
          const same = !!images && !!repeat &&
            images.grass === repeat.grass && images.sand === repeat.sand
          const textures = images && surfaceGroundGroupTextures({...images,
            factor:2,dx:1,dy:1})
          const textureSize = TILE_PX*TILE_PX*4
          const texturesReady = !!textures &&
            textures.grass.length === textureSize && textures.sand.length === textureSize
          const mixedAllowed =
            surfaceGroundGroupAllowed({groundBlend:['grass','sand']}) &&
            !surfaceGroundGroupAllowed({groundBlend:['grass','snow']}) &&
            !surfaceGroundGroupAllowed({groundBlend:['grass','swamp']})
          return {factors, same, texturesReady, mixedAllowed}
        } finally {
          TILE_PX = previous.TILE_PX
        }
      })()`)
      expect(result.factors).to.deep.equal({96:1,60:2,48:2,36:2,32:2,28:2,24:2,20:2})
      expect(result.same).to.equal(true)
      expect(result.texturesReady).to.equal(true)
      expect(result.mixedAllowed).to.equal(true)
    })
  })

})
