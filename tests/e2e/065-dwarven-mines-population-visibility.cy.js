describe('Mine-only encounters and darkness', () => {
  it('keeps 19 species in the mines, limits their sight radius, and persists their population', () => {
    cy.visit('/')
    cy.get('#raceName').clear().type('Mine Population Tester')
    cy.get('#worldSizeSelect').select('XS')
    cy.get('#btnBegin').click()
    cy.get('#loadingOverlay').should('not.be.visible')
    cy.window().then(win => win.eval(`(async()=>{
      const check=(condition,message)=>{if(!condition)throw Error(message)}
      replayRecording=false;replayAnimationsDisabled=true
      applyWorldTraits([],'XS')
      WORLD_SEED=610061;rngState=WORLD_SEED
      await generateNewWorld()

      const cfg=minePackageConfig(),groups=cfg.encounters.groups
      const names=[...groups.early,...groups.middle,...groups.late]
      const ec=cfg.encounters
      for(const [key,minDepth] of [['early',10],['middle',11],['late',12]])
        check(groups[key].every(name=>{
          const tmpl=ENEMY_TEMPLATE_BY_NAME[name]
          return tmpl.biomes.length===1 && tmpl.biomes[0]==='z-'+minDepth &&
            enemyDepthBiomeEligible(tmpl,-13) && !enemyDepthBiomeEligible(tmpl,-(minDepth-1))
        }),key+' species use one minimum depth tag and remain available on deeper floors')
      check(!names.includes('Banshee') && !names.includes('Ogre'),
        'Fort species stay outside the mine encounter groups')
      const chances=Array.from({length:minePackageConfig().floorCounts.at(-1)},(_,i)=>
        i===0?0:Math.min(ec.prefixChanceCap,ec.prefixBaseChance+(i-1)*ec.prefixGrowthPerFloor))
      check(JSON.stringify(chances)===JSON.stringify([0,0.11,0.135,0.16,0.185]),
        'mine respite has no prefixes; later floors rise from 11% to 18.5%')
      check(cfg.encounters.guaranteeEachSpecies && names.length===19 && new Set(names).size===19,
        'all 19 unique species have a guaranteed encounter')
      const mine=dungeonPackageLevels('dwarvenMines')
      const firstMineZ=dwarvenMinesFirstZ()
      const monsters=enemies.filter(e=>e.alive && e.level<=firstMineZ && names.includes(e.baseName) && e.levelKind==='chain')
      check(monsters.filter(e=>e.humanoid).every(e=>
        ['Wyrdhag','Naledi','Troglodyte','Cave Troll'].includes(e.baseName)),
        'only the four humanoid mine species can receive ordinary equipment')
      check(monsters.some(e=>e.humanoid&&e.equipment),
        'humanoid mine inhabitants receive equipment through the normal rolls')
      check(monsters.every(e=>e.humanoid||!e.equipment),
        'nonhumanoid creatures never carry normal gear')
      check(monsters.filter(e=>e.prefix).every(e=>e.prefix!=='Champion' &&
        e.name===e.prefix+' '+e.baseName && e.prefixBase),
        'mine prefixes follow ordinary non-Champion naming and stat rules')
      check([4,5].includes(mine.length),'Mines occupy four or five floors')
      check(TILE.dwarvenminessealed.mini===TILE.dwarvenminesopen.mini,
        'sealed mine entrance uses the same red map highlight as the opened entrance')
      check(RENDER_STYLE.terrainTiles.minestairsup.image==='img/tiles/shoddy-mine-stairs-up.png' &&
        RENDER_STYLE.terrainTiles.minestairsdown.image==='img/tiles/shoddy-mine-stairs-down.png',
        'the mine stairs have dedicated brownish artwork')
      check(RENDER_STYLE.terrainTiles.dwarvenminesopen.image==='img/tiles/dwarven-mineshaft-cleaned.png' &&
        RENDER_STYLE.terrainTiles.dwarvenminesopen.baseTileKey==='marble',
        'the cleared entrance has distinct dwarven mineshaft art over the Ruins floor')
      check(RENDER_STYLE.terrainTiles.minestairsup.baseTileKey==='cavefloorBrown' &&
        RENDER_STYLE.terrainTiles.minestairsdown.baseTileKey==='cavefloorBrown',
        'stair sprites sit on the same brown cave floor as the mine')
      const respite=enemies.filter(e=>e.alive&&e.level===firstMineZ)
      check(respite.length>0 && respite.every(e=>['Giant Rat','Giant Bat','Scarab','Giant Spider'].includes(e.baseName)),
        'first floor is a respite with ordinary weak fauna')
      check(respite.filter(e=>e.baseName==='Giant Spider').length<=1,'respite has no spider packs')
      check(respite.every(e=>!e.prefix),'respite monsters cannot have prefixes')
      for(const [floor,namesOnFloor] of [[1,groups.early],[2,groups.middle],[3,groups.late]]) {
        check(namesOnFloor.every(name=>monsters.some(e=>e.baseName===name && e.level===mine[floor].z)),
          'floor '+(floor+1)+' includes every assigned species')
      }
      check(JSON.stringify(ec.deeperRespiteCountRange)===JSON.stringify([1,5]),
        'deeper mine rat and bat packs roll one to five per species')
      for (const {z,level} of mine.slice(1)) {
        const nestCells=new Set((level.minePockets||[]).filter(p=>p.type==='nest')
          .flatMap(p=>p.cells.map(c=>keyXY(c.x,c.y))))
        const living=enemies.filter(e=>e.alive && e.level===z && e.levelKind==='chain' &&
          !nestCells.has(keyXY(e.x,e.y)))
        const fauna=living.filter(e=>['Giant Rat','Giant Bat'].includes(e.baseName))
        for (const name of ec.deeperRespiteSpecies) {
          const count=fauna.filter(e=>e.baseName===name).length
          check(count>=0 && count<=5,
            'deep mine '+name+' pack stays within the one-to-five roll even when space is tight')
        }
        const floorIndex=mine.findIndex(f=>f.z===z)
        // Mandatory tier introductions can exceed a small floor's density budget.
        // These guaranteed species use the existing hard cap before filler is added.
        const guaranteedGroup=['early','middle','late'][floorIndex-1]
        const mandatory=ec.guaranteeEachSpecies
          ? (ec.groups[guaranteedGroup]?.length || 0) : 0
        const cap=Math.min(ec.maxMonstersPerFloor,
          Math.max(mandatory,Math.round(level.mineFloorTiles/ec.tilesPerMonster[floorIndex])))
        check(living.length<=cap,'deep mine fauna respects density and guaranteed species')
        check(fauna.every(e=>!e.prefix),'weak deep-mine fauna have no prefixes')
        check(fauna.every(e=>e.caveIndex===-1),
          'deeper rats and bats are ordinary encounters, not pocket-nest extras')
      }
      check(monsters.every(e=>Math.abs(e.level)>=(groups.early.includes(e.baseName)?10:
        groups.middle.includes(e.baseName)?11:12)), 'stronger species never spawn above their intended tier')
      check(monsters.every(e=>names.includes(e.baseName) &&
        enemyDepthBiomeEligible(ENEMY_TEMPLATE_BY_NAME[e.baseName],e.level)),
        'actual mine encounters use only mine species at their eligible depths')
      check(enemies.filter(e=>e.level===0).every(e=>!names.includes(e.baseName)),
        'no mine-exclusive species appears on the surface')
      check(names.every(name=>!surfaceSpawnEligible(ENEMY_TEMPLATE_BY_NAME[name])),
        'depth-only templates are excluded before any surface spawn roll')

      const first=mine[0]
      check(mine.every(({level})=>level.minePockets.every(p=>
        Number.isInteger(p.approachDepth)&&p.approachDepth>=1&&p.approachDepth<=20)),
        'every pocket connects through a bounded mineable excavation route')
      check(mine.flatMap(({level})=>level.minePockets).some(p=>p.approachDepth>=10),
        'the mine includes genuinely distant chambers beyond the first corridor wall')
      currentZ=first.z;currentCave=-1;map=first.level.map
      undergroundDiscovered=first.level.discovered
      player.x=first.level.mineUpstairs.x;player.y=first.level.mineUpstairs.y
      // The same floor texture must be drawn beneath rubble and boulders.
      // Exercise the actual terrain visual stack, not just the underlay key.
      const rubblePos=map.flatMap((row,y)=>row.map((tile,x)=>tile==='dwarvenrubble'?{x,y}:null)).find(Boolean)
      const floorPos=rubblePos || map.flatMap((row,y)=>row.map((tile,x)=>
        tile==='cavefloor2' && !Mining.excavatedAt(first.level,x,y)?{x,y}:null)).find(Boolean)
      check(floorPos,'mine rendering fixture has a floor coordinate')
      {
        const {x,y}=floorPos
        const savedMode=USE_TILE_IMAGES, savedDraw=drawSurfaceVisualLayer
        const savedTile=map[y][x], savedExcavations=first.level.mineExcavations
        const underlayKey=tileUnderlayKey(x,y,currentZ), savedUnderlay=tileUnderlays[underlayKey]
        const layers=[]
        try {
          USE_TILE_IMAGES=true
          if (!rubblePos) {map[y][x]='dwarvenrubble';tileUnderlays[underlayKey]='cavefloor2'}
          const floor=overlayBaseTileKey('dwarvenrubble',x,y)
          check(floor==='cavefloor2','mine rubble retains its geological floor')
          const brown=RENDER_STYLE.terrainTiles.cavefloorBrown.image
          drawSurfaceVisualLayer=(px,py,visual)=>{layers.push(visual);return true}
          for (const tile of ['dwarvenrubble','boulder','cavefloor2']) {
            map[y][x]=tile;layers.length=0
            drawTerrainVisualStack(0,0,tile,x,y,terrainVisual(tile,x,y),tileBackground(x,y,tile))
            check(layers[0]?.image===brown && layers[0].flipX===!!(x&1) &&
              layers[0].flipY===!!(y&1),tile+' renders the same mirrored brown mine floor')
            if(tile==='dwarvenrubble') check(layers.length===2 &&
              RENDER_STYLE.terrainTiles.dwarvenrubble.variants.includes(layers[1].image),
              'original rubble sprite is drawn over the mine floor')
          }
          map[y][x]='dwarvenrubble'
          first.level.mineExcavations=[...savedExcavations,{x,y,kind:'wall',removed:true}]
          check(terrainVisual('cavefloor2',x,y).image===RENDER_STYLE.terrainTiles.cavefloor2.image,
            'excavated floor retains ordinary stone artwork under rubble')
          USE_TILE_IMAGES=false
          check(tileBackground(x,y,'dwarvenrubble')===TILE.dwarvenrubble.bg &&
            overlayBaseTileKey('dwarvenrubble',x,y)===null,'ASCII rubble is unchanged')
        } finally {
          map[y][x]=savedTile; first.level.mineExcavations=savedExcavations
          if(savedUnderlay===undefined) delete tileUnderlays[underlayKey]
          else tileUnderlays[underlayKey]=savedUnderlay
          drawSurfaceVisualLayer=savedDraw; USE_TILE_IMAGES=savedMode
        }
      }
      invalidateUndergroundFov()
      const shown=currentUndergroundFov()
      const expected=UndergroundFov.compute(map,player.x,player.y,5)
      check([...expected].every(p=>shown.has(p)),
        'mine visibility always includes the ordinary radius-five FOV')
      check(UndergroundFov.RADIUS===8,'other underground FOV remains eight tiles')
      check([0,0.25,0.5,0.75,0].every((opacity,i)=>
        mineSightDarknessAt(player.x+[2,3,4,5,6][i],player.y)===opacity),
        'mine distance bands darken 3/4/5 tiles by 25/50/75 percent without reducing sight')
      check(MINING_CONFIG.lighting.exploredDarkness>MINING_CONFIG.lighting.fovDarknessByDistance[5],
        'explored mine tiles beyond sight remain darker than the fifth visible ring')
      check(MINING_CONFIG.skill.xpRequiredMultiplier===3,
        'Mining progression requires three times its previous experience')
      const mineralLighting=MINING_CONFIG.lighting
      check(mineralLighting.tileTintStrength<=0.2 &&
        mineralLighting.tileCenterOpacity<=0.12 && mineralLighting.tileMidOpacity<=0.04 &&
        mineralLighting.tileBloomOpacity<=0.08,
        'mineral light favors clear terrain over a strong colored overlay')
      check(mineralLighting.surfaceExit.radius===1 &&
        mineralLighting.surfaceExit.tileCenterOpacity>mineralLighting.tileCenterOpacity &&
        mineralLighting.surfaceExit.tileBloomOpacity<=mineralLighting.tileBloomOpacity,
        'cave daylight is confined to the exit and its immediate neighbor')
      const originalExcavations=first.level.mineExcavations
      const lightMap=Array.from({length:25},()=>Array(25).fill('cavefloor2'))
      first.level.mineExcavations=[{x:12,y:10,kind:'exposed',mineral:'ruby',removed:false,threshold:0}]
      try {
        const normal=UndergroundFov.compute(lightMap,2,10,5)
        const distant=Mining.lightVisible(lightMap,2,10,normal)
        check(!normal.has('12,10')&&distant.has('12,10')&&distant.has('15,10'),
          'a distant crystal lights unobstructed terrain beyond normal sight radius')
        const saved={map,seen:undergroundDiscovered,x:player.x,y:player.y}
        try {
          map=lightMap
          player.x=2;player.y=10
          undergroundDiscovered=Array.from({length:25},()=>Array(25).fill(false))
          invalidateUndergroundFov()
          const extended=currentUndergroundFov()
          discoverPlayerSight()
          check(extended.has('12,10')&&!undergroundDiscovered[10][12] &&
            undergroundDiscovered[10][7],
            'crystal light stays visible without revealing distant map tiles')
        } finally {
          map=saved.map;undergroundDiscovered=saved.seen
          player.x=saved.x;player.y=saved.y
          invalidateUndergroundFov();rebuildMinimapBases()
        }
        lightMap[10][8]='cavewall'
        const blocked=Mining.lightVisible(lightMap,2,10,normal)
        check(!blocked.has('12,10')&&blocked.has('12,8'),
          'walls hide blocked light but visible tiles still glow around a corner')
        lightMap[10][8]='cavefloor2'
        lightMap[10][10]='cavewall'
        check(Mining.lightCanReach(lightMap,12,10,10,10,13,10),
          'the crystal illuminates the wall face on its side')
        check(!Mining.lightCanReach(lightMap,12,10,10,10,8,10)&&
          UndergroundFov.canSee(lightMap,8,10,10,10),
          'the same wall stays visible but receives no crystal light from its opposite side')
        const diagonal=Array.from({length:7},()=>Array(7).fill('cavefloor2'))
        diagonal[1][2]='cavewall'
        check(Mining.lightCanReach(diagonal,2,2,3,1,4,2),
          'crystal light reaches the northeast floor diagonally around one wall')
        diagonal[2][3]='cavewall'
        check(!Mining.lightCanReach(diagonal,2,2,3,1,4,2),
          'two walls meeting diagonally still block crystal light')
      } finally {first.level.mineExcavations=originalExcavations}
      const drawFreshMineFog=(visible,...args)=>{mineWallFogCache=null;drawMineSightDarkness(visible,...args)}
      const originalTileMode=USE_TILE_IMAGES
      const gradientProto=CanvasRenderingContext2D.prototype
      const originalGradient=gradientProto.createRadialGradient
      let radialGlows=0
      gradientProto.createRadialGradient=function(...args) {
        if(this===mineLightingCanvas('radial').getContext('2d'))radialGlows++
        return originalGradient.apply(this,args)
      }
      first.level.mineExcavations=[{x:player.x,y:player.y,kind:'exposed',
        mineral:'aquamarine',removed:false,threshold:0}]
      try {
        USE_TILE_IMAGES=true
        render()
        check(radialGlows>=2,'tile graphics use soft radial crystal light and a central halo')
        const exposedGlows=radialGlows
        first.level.mineExcavations[0].kind='embedded'
        render()
        check(radialGlows>=exposedGlows+2,'visible embedded wall crystals cast smaller radial light')
        const embeddedGlows=radialGlows
        first.level.mineExcavations[0].threshold=50
        render()
        check(radialGlows===embeddedGlows,'concealed mineral deposits cast no visible light')
        USE_TILE_IMAGES=false
        render()
        check(radialGlows===embeddedGlows,'ASCII graphics do not use tile-mode gradient lighting')
      } finally {
        gradientProto.createRadialGradient=originalGradient
        first.level.mineExcavations=originalExcavations
        USE_TILE_IMAGES=originalTileMode
        render()
      }
      // A distant source must not even allocate or clear a full viewport mask.
      const maskCanvas=mineLightingCanvases.shape
      const maskCount=Object.keys(mineLightingCanvases).length
      check(mineCrystalMask({x:MAP_W+100,y:MAP_H+100},4,new Set(),0,0,VIEW_W,VIEW_H)===null &&
        Object.keys(mineLightingCanvases).length===maskCount && mineLightingCanvases.shape===maskCanvas,
        'offscreen crystal footprints skip mask allocation')
      const caveLightingState={z:currentZ,map,caves,x:player.x,y:player.y,
        camX,camY,tileMode:USE_TILE_IMAGES}
      try {
        USE_TILE_IMAGES=true
        const retainedGlow=mineLightingCanvas('crystalGlow')
        const oldShape=mineLightingCanvas('shape')
        const oldDarkness=mineDarknessLayer
        currentZ=-1
        releaseUnusedMineLighting()
        check(!mineLightingCanvases.shape && oldShape.width===0 && oldShape.height===0 &&
          !mineDarknessLayer && (!oldDarkness || oldDarkness.width===0) &&
          !mineUnknownFogLayer && !mineWallFogCache && mineLightingCanvases.crystalGlow===retainedGlow,
          'leaving the mine releases its buffers but retains ordinary underground glow')
        map=Array.from({length:25},()=>Array(25).fill('cavefloor'))
        map[5][7]='caveentrance'
        caves=[{entrances:[{x:7,y:5}]}]
        player.x=5;player.y=5;camX=0;camY=0
        const source=Mining.lightSources().find(s=>s.kind==='surfaceExit')
        check(source&&Mining.lightInfo(source).color===MINING_CONFIG.lighting.surfaceExit.color,
          'ordinary cave exits provide steady warm daylight')
        const visible=Mining.lightVisible(map,5,5,UndergroundFov.compute(map,5,5,8))
        check(visible.has('8,5'),'sunlight illuminates nearby cave tiles')
        const createGradient=gradientProto.createRadialGradient
        let radialGlows=0
        try {
          gradientProto.createRadialGradient=function(...args) {
            if(this===ctx)radialGlows++
            return createGradient.apply(this,args)
          }
          USE_TILE_IMAGES=true
          drawCrystalGlow(0,visible,0,0,VIEW_W,VIEW_H)
          check(radialGlows>=2,'tile mode shows soft sunlight and an exit halo')
          const tileGlows=radialGlows
          USE_TILE_IMAGES=false
          drawCrystalGlow(0,visible,0,0,VIEW_W,VIEW_H)
          check(radialGlows===tileGlows,'ASCII exit illumination keeps cell-based lighting')
        } finally {gradientProto.createRadialGradient=createGradient}
        currentZ=0
        releaseUnusedMineLighting()
        check(!Object.keys(mineLightingCanvases).length && retainedGlow.width===0 && retainedGlow.height===0,
          'returning to surface releases the shared underground glow too')
      } finally {
        currentZ=caveLightingState.z;map=caveLightingState.map;caves=caveLightingState.caves
        player.x=caveLightingState.x;player.y=caveLightingState.y
        camX=caveLightingState.camX;camY=caveLightingState.camY
        USE_TILE_IMAGES=caveLightingState.tileMode
        invalidateUndergroundFov()
      }
      const portable=MINING_CONFIG.lighting
      check(Mining.lightInfo({kind:'dropped',mineral:'quartz',removed:false}).radius===2 &&
        Mining.lightInfo({kind:'dropped',mineral:'ruby',removed:false}).radius===3 &&
        portable.droppedRadiusReduction===1,
        'portable crystal light uses a smaller radius without losing its close-range glow')
      const glowingGround={kind:'ruby',x:player.x,y:player.y,level:currentZ,
        levelKind:'chain',caveIndex:-1,count:1}
      groundItems.push(glowingGround)
      try {
        check(Mining.lightSources().some(source=>source.kind==='dropped'&&source.mineral==='ruby'),
          'a crystal dropped in the mine becomes a normal light source')
      } finally {groundItems.splice(groundItems.indexOf(glowingGround),1);invalidateUndergroundFov()}
      // Inspect the actual transparent shadow layer: a crystal at the fifth
      // ring must clear darkness at its center, without removing remote shade.
      const originalMap=map,originalX=player.x,originalY=player.y
      const originalCamX=camX,originalCamY=camY
      const originalDiscovered=undergroundDiscovered
      try {
        map=Array.from({length:20},()=>Array(20).fill('cavefloor2'))
        undergroundDiscovered=Array.from({length:20},()=>Array(20).fill(false))
        player.x=5;player.y=5;camX=0;camY=0;USE_TILE_IMAGES=true
        first.level.mineExcavations=[{x:10,y:5,kind:'exposed',mineral:'ruby',removed:false,threshold:0}]
        const visible=UndergroundFov.compute(map,5,5,5)
        drawFreshMineFog(visible,0,0,VIEW_W,VIEW_H)
        check(mineDarknessLayer && mineUnknownFogLayer && mineLightingCanvases.shape,
          'returning to tile-mode mines recreates the released buffers')
        const shadow=mineDarknessLayer.getContext('2d')
        const opacityAt=(x,y)=>shadow.getImageData(Math.floor((x+0.5)*TILE_PX),
          Math.floor((y+0.5)*TILE_PX),1,1).data[3]
        check(opacityAt(10,5)<12,
          'crystal light removes almost all fifth-ring darkness from its center')
        check(opacityAt(5,10)>170,
          'an unlit tile on the fifth ring retains its 75 percent dark overlay')
        map[5][8]='cavewall'
        drawFreshMineFog(visible,0,0,VIEW_W,VIEW_H)
        check(opacityAt(8,5)>45,
          'a wall face seen opposite the crystal does not lose its darkness')
        map[5][8]='cavefloor2'
        first.level.mineExcavations=[]
        drawFreshMineFog(visible,0,0,VIEW_W,VIEW_H)
        const alphaWithinTile=part=>shadow.getImageData(
          Math.floor((9+part)*TILE_PX),Math.floor(5.5*TILE_PX),1,1).data[3]
        check(alphaWithinTile(0.15)+15<alphaWithinTile(0.85),
          'tile mode gradually darkens across a tile instead of using flat distance bands')
        check(opacityAt(11,5)>205,
          'the uninterrupted radial shade reaches remembered-terrain darkness outside radius five')
        undergroundDiscovered[5][8]=true
        const hiddenTileVisible=new Set(visible)
        hiddenTileVisible.delete('8,5')
        const normalAlpha=opacityAt(8,5)
        drawFreshMineFog(hiddenTileVisible,0,0,VIEW_W,VIEW_H)
        check(Math.abs(opacityAt(8,5)-normalAlpha)<3,
          'nearby terrain receives the same radial light even behind a corner')
        undergroundDiscovered[5][8]=false
        try {
          const lightMask=mineCrystalMask({x:10,y:5},4,visible,0,0,VIEW_W,VIEW_H)
          check(lightMask && lightMask.getContext('2d').getImageData(
            Math.round(16.05*TILE_PX),Math.round(5.5*TILE_PX),1,1).data[3] > 0,
            'crystal light fades gently beyond its last reachable tile edge')
          const beforeFog=JSON.stringify(undergroundDiscovered)
          const radialVisible=new Set(['5,5','6,5','5,6'])
          drawFreshMineFog(radialVisible,0,0,VIEW_W,VIEW_H)
          check(Math.abs(opacityAt(8,5)-opacityAt(5,8))<3,
            'unexplored mine corners use the same light radius in every direction')
          check(opacityAt(10,5)<opacityAt(11,5)&&
            opacityAt(11,5)<opacityAt(13,5)&&opacityAt(13,5)===255,
            'unknown terrain fades continuously to black past the sight radius')
          const oldUnknown=opacityAt(13,5)
          undergroundDiscovered[5][13]=true
          drawFreshMineFog(radialVisible,0,0,VIEW_W,VIEW_H)
          check(opacityAt(13,5)<oldUnknown,
            'remembered floor keeps its dim appearance outside radial light')
          undergroundDiscovered[5][13]=false
          check(JSON.stringify(undergroundDiscovered)===beforeFog,
            'drawing radial fog does not mark any unexplored cells as visited')
          for(let y=0;y<20;y++)map[y][7]='cavewall'
          drawFreshMineFog(radialVisible,0,0,VIEW_W,VIEW_H)
          check(opacityAt(7,5)<180&&opacityAt(8,5)===255,
            'solid mine walls light up only on their near face, not through the wall')
          map[5][8]='cavewall';map[5][9]='cavewall'
          drawFreshMineFog(radialVisible,0,0,VIEW_W,VIEW_H)
          check(opacityAt(8,5)===255&&opacityAt(9,5)===255,
            'rock behind the first illuminated wall remains fully obscured')
          check(opacityAt(10,5)===255,
            'walkable terrain behind thick rock cannot be seen through the wall')
          check(Math.abs(opacityAt(7,4)-opacityAt(7,6))<4,
            'the visible wall face fades consistently along both sides of a corridor')
          map[5][8]='cavefloor2';map[5][9]='cavefloor2'
          undergroundDiscovered[5][8]=true
          drawFreshMineFog(radialVisible,0,0,VIEW_W,VIEW_H)
          check(opacityAt(8,5)>205&&opacityAt(8,5)<250,
            'previously explored rock behind an opaque wall stays dark')
          undergroundDiscovered[5][8]=false
          for(let y=0;y<20;y++)map[y][7]='cavefloor2'
          map[5][6]='cavewall';map[6][5]='cavewall'
          drawFreshMineFog(radialVisible,0,0,VIEW_W,VIEW_H)
          check(opacityAt(6,6)===255,
            'two diagonal walls block light through their shared corner')
          map[6][5]='cavefloor2'
          drawFreshMineFog(radialVisible,0,0,VIEW_W,VIEW_H)
          check(opacityAt(6,6)<255,
            'a single-wall diagonal opening admits a soft edge of light')
          map[5][6]='cavefloor2'
          USE_TILE_IMAGES=false
          const cachedShade=opacityAt(11,5)
          drawFreshMineFog(radialVisible,0,0,VIEW_W,VIEW_H)
          check(opacityAt(11,5)===cachedShade,
            'ASCII sight uses its existing cell lighting without redrawing radial fog')
        } finally { /* restored with the surrounding mine render state */ }
      } finally {
        map=originalMap;player.x=originalX;player.y=originalY
        camX=originalCamX;camY=originalCamY
        undergroundDiscovered=originalDiscovered
        first.level.mineExcavations=originalExcavations
        USE_TILE_IMAGES=originalTileMode
        invalidateUndergroundFov()
        render()
      }
      check(MERCHANT_STOCK_CONFIG.scrolls.homecomingScroll.merchantPrice===70 &&
        itemDefinition('homecomingscroll').baseValue===70,'Homecoming costs 70g')

      let wideCorridorCrystals=0
      for(const [i,{level,z}] of mine.entries()) {
        check(level.minePockets.length>=3 && level.minePockets.length<=12,
          'floor '+(i+1)+' has up to twelve mining chambers, some already open')
        check(level.minePockets.every(p=>{
          const xs=p.cells.map(c=>c.x),ys=p.cells.map(c=>c.y)
          return Math.max(...xs)-Math.min(...xs)<8 && Math.max(...ys)-Math.min(...ys)<8
        }), 'pockets fit in eight-by-eight bounding boxes')
        const [min,max]=MINING_CONFIG.generation.budgets[i]
        check(level.mineMineralValue>=min&&level.mineMineralValue<=max,
          'mine minerals respect the complete floor gold budget')
        const minerals=level.mineExcavations.filter(t=>t.mineral)
        const separation=MINING_CONFIG.generation.differentMineralSeparation
        for(let a=0;a<minerals.length;a++)for(let b=a+1;b<minerals.length;b++){
          const left=minerals[a],right=minerals[b]
          if(left.mineral===right.mineral)continue
          check(Math.max(Math.abs(left.x-right.x),Math.abs(left.y-right.y))>=separation,
            'different mineral veins stay ten tiles apart')
        }
        for(const pocket of level.minePockets){
          const members=enemies.filter(e=>e.alive&&e.level===z&&
            pocket.cells.some(p=>p.x===e.x&&p.y===e.y))
          if(pocket.type==='nest')check(new Set(members.map(e=>e.baseName)).size<=1,
            'a mine nest contains only one monster species')
          if(pocket.type==='geode')check(new Set(minerals.filter(t=>
            pocket.cells.some(p=>p.x===t.x&&p.y===t.y)).map(t=>t.mineral)).size<=1,
            'a geode contains only one crystal type')
        }
        const pocketTiles=new Set(level.minePockets.flatMap(p=>p.cells.map(c=>keyXY(c.x,c.y))))
        const formations=level.mineExcavations.filter(t=>t.kind==='exposed'&&!t.removed)
        const crystalPositions=new Set(formations.map(t=>keyXY(t.x,t.y)))
        check(enemies.filter(e=>e.alive&&e.level===z).every(e=>!crystalPositions.has(keyXY(e.x,e.y))),
          'monsters do not spawn inside exposed crystal formations')
        for(const p of formations.filter(t=>!pocketTiles.has(keyXY(t.x,t.y)))) {
          const open=DIRS8.filter(([dx,dy])=>level.map[p.y+dy]?.[p.x+dx]==='cavefloor2').length
          if(open>=MINING_CONFIG.generation.exposedWideCorridorMinNeighbors)wideCorridorCrystals++
        }
      }
      check(wideCorridorCrystals>0,'exposed formations sometimes grow on wider corridor floors')
      const seams=first.level.mineExcavations.filter(d=>d.kind==='wall'&&d.threshold===0)
      check(seams.some(d=>Math.max(Math.abs(d.x-first.level.mineUpstairs.x),
        Math.abs(d.y-first.level.mineUpstairs.y))<=MINING_CONFIG.generation.respiteTrainingDistance),
        'respite introduces mining with an obvious weak wall near the entrance')
      const reachable=dungeonWalkDistances(map,first.level.mineUpstairs)
      const seam=seams.find(d=>[[0,-1],[1,0],[0,1],[-1,0]].some(([dx,dy])=>
        reachable.has(keyXY(d.x+dx,d.y+dy))))
      check(seam,'obvious mineable wall has a traversable approach')
      const from=[[0,-1],[1,0],[0,1],[-1,0]].map(([dx,dy])=>({x:seam.x+dx,y:seam.y+dy}))
        .find(p=>reachable.has(keyXY(p.x,p.y)))
      enemies=enemies.filter(e=>e.level!==firstMineZ) // isolate the mining turn path from ordinary combat
      player.x=from.x;player.y=from.y
      player.miningTutorialSeen=false
      addInventoryItem('pickaxe')
      const turns=turnCount
      await tryMove(seam.x-from.x,seam.y-from.y)
      check(turnCount===turns&&player.miningTutorialSeen,'the one-time mining warning takes no turn')
      await tryMove(seam.x-from.x,seam.y-from.y)
      check(turnCount===turns+1&&seam.progress===1,'a confirmed mining strike takes a regular turn')
      const partial=JSON.parse(JSON.stringify(buildSaveObject())),partialRng=rngState
      loadGameFromObject(partial,{isReplayInit:true})
      replayAnimationsDisabled=true
      check(rngState===partialRng,'partial mining restoration consumes no RNG')
      check(Mining.find(Mining.activeLevel(),seam.x,seam.y).progress===1&&player.miningTutorialSeen,
        'partial excavation and the one-time mining warning survive save and replay initialization')
      undergroundDiscovered[seam.y][seam.x]=true
      rebuildMinimapBases()
      const pixel=(scale)=>Array.from(miniBases[scale].ctx.getImageData(seam.x*scale,seam.y*scale,1,1).data).join(',')
      const beforePixels=MINI_SCALES.map(pixel)
      await tryMove(seam.x-from.x,seam.y-from.y)
      check(MINI_SCALES.every((scale,i)=>pixel(scale)!==beforePixels[i]),'mined tile updates both world map scales')
      check(map[seam.y][seam.x]==='cavefloor2'&&player.mining===0&&
        player.miningXpUnits===MINING_CONFIG.skill.surfaceFractionScale,
        'finishing the weak wall opens a route and earns one of three XP for the first level')
      const floor=Mining.activeLevel(),open=dungeonWalkDistances(map,{x:player.x,y:player.y})
      let solid=null
      for(const position of open.keys()) {
        const [x,y]=position.split(',').map(Number)
        for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
          const tx=x+dx,ty=y+dy
          if(map[ty]?.[tx]==='cavewall'&&!Mining.find(floor,tx,ty)) {
            solid={x,y,tx,ty};break
          }
        }
        if(solid)break
      }
      check(solid,'respite has an ordinary solid wall next to a corridor')
      player.x=solid.x;player.y=solid.y;player.godMode=true
      const godTurn=turnCount
      check(!Mining.canTarget(solid.tx,solid.ty),'god mode does not trigger futile mining on solid walls')
      await tryMove(solid.tx-solid.x,solid.ty-solid.y)
      check(player.x===solid.tx&&player.y===solid.ty&&turnCount===godTurn+1&&
        map[solid.ty][solid.tx]==='cavewall','god mode walks through solid mine walls without excavation')
      player.godMode=false;player.x=solid.x;player.y=solid.y
      invalidateUndergroundFov()

      // The first-floor monsters were deliberately removed before the mining
      // turn checks; persist only the representatives still in the world.
      const roster=enemies.filter(e=>e.alive && names.includes(e.baseName) && e.levelKind==='chain')
        .map(e=>[e.id,e.baseName,e.level,e.x,e.y,e.prefix,e.prefixBase,e.equipment,e.gearScale,e.gearBonuses])
      const saved=JSON.parse(JSON.stringify(buildSaveObject())),rng=rngState
      loadGameFromObject(saved,{isReplayInit:true})
      check(rngState===rng,'save restoration does not consume RNG')
      check(JSON.stringify(enemies.filter(e=>e.alive && names.includes(e.baseName) && e.levelKind==='chain')
        .map(e=>[e.id,e.baseName,e.level,e.x,e.y,e.prefix,e.prefixBase,e.equipment,e.gearScale,e.gearBonuses]))===JSON.stringify(roster),
        'mine representatives, prefixes and worn equipment persist after restore')
      return true
    })()`))
  })
})
