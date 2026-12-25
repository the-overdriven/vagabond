describe('Decorative caves and deep threat rarity', () => {
  beforeEach(() => {
    cy.visit('/')
    // This test arranges its own scenario; no unrelated random world is needed.
    cy.get('#raceOverlay .panelbox').should('be.visible')
    cy.get('#loadingOverlay').should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.__scenarioBootstrap = save
      win.eval(`loadGameFromObject(window.__scenarioBootstrap, {isReplayInit:true});
        raceOpen=false;document.getElementById('raceOverlay').classList.remove('show')`)
      delete win.__scenarioBootstrap
    }))
    cy.window().should(win => expect(win.eval('worldGenerating')).to.equal(false))
  })

  for (const [seed, traitNames] of [[12345, []], [24680, []], [67890, ['hollow_world', 'things_below']]]) {
    it('preserves cave safety, cosmetic state and rarity rules for seed ' + seed, () => {
      cy.window().then(win => win.eval(`(async () => {
        const check=(ok,msg)=>{if(!ok)throw new Error(msg)}
        replayRecording=false;replayPlaying=false;currentZ=0;currentCave=-1;map=surfaceMap
        const names=${JSON.stringify(traitNames)}
        const traits=names.map(name=>WORLD_TRAITS.find(t=>t.name===name))
        check(traits.every(Boolean),'requested trait fixtures exist')
        applyWorldTraits(traits);WORLD_SEED=${seed};rngState=WORLD_SEED
        await generateNewWorld()
        const decorCfg=WORLD_GEN_CONFIG.worldDecorations
        check(surfaceMap.every(row=>row.every(tile=>tile!=='groundfissure')),
          'new surface contains no open fissures')
        const surfaceProps=caveDecorations.filter(p=>p.level===0)
        const num=(kind,props=surfaceProps)=>props.filter(p=>p.kind===kind).length
        check(num('stone-skull-altar')===1,'one skull altar')
        check(num('tree-cage')===1,'one remote caged tree')
        check(num('trash-wood')===2,'exactly two wooden trash piles')
        check(num('beast-skeleton-large')+num('beast-skeleton-small')>=decorCfg.surfaceSkeletons,
          'surface beast skeleton minimum')
        check(num('stone-brown')+num('stone-grey')>=decorCfg.surfaceStones,'surface stone minimum')
        check(surfaceProps.every(p=>p.kind==='mountain-water' || TILE[surfaceMap[p.y]?.[p.x]]?.walk ||
          ['lily-pads','lily-flowering'].includes(p.kind)),
          'ordinary surface scenery rests on walkable ground')
        check(surfaceProps.every(p=>p.kind==='mountain-water' ||
          !['hill','forest','taiga','ancientForest'].includes(surfaceMap[p.y]?.[p.x]) &&
          !grasslandTrees.has(keyXY(p.x,p.y))),
          'natural surface props never occupy forest, hill or grassland tree tiles')
        check(surfaceProps.filter(p=>p.kind==='mountain-water').every(p=>
          ['mountain','snowmountain'].includes(surfaceMap[p.y][p.x])),
          'river sources remain real mountains')
        check(surfaceProps.filter(p=>p.kind==='mountain-water').every(p=>
          p.outlet && mountainSpringOutlet(surfaceMap,p) &&
          Math.max(Math.abs(p.x-p.outlet.x),Math.abs(p.y-p.outlet.y))===1 &&
          ['river','frozenriver'].includes(surfaceMap[p.outlet.y]?.[p.outlet.x])),
          'each crater drains into an adjacent river')
        check(generatedHeadwaters.filter(p=>mountainSpringOutlet(surfaceMap,p)).every(p=>
          surfaceProps.some(s=>s.kind==='mountain-water' && s.x===p.x && s.y===p.y) ||
          [...groundItems,...enemies.filter(e=>e.alive),...npcs,...caveSpoor].some(e=>
            (e.level??0)===0 && e.x===p.x && e.y===p.y)),
          'valid downhill headwaters are not limited to eight sources')
        check(surfaceProps.filter(p=>p.kind==='tree-cage').every(p=>
          villageHuts.every(h=>Math.max(Math.abs(h.x-p.x),Math.abs(h.y-p.y))>=decorCfg.uniqueVillageClearance)),
          'caged tree stays far away from huts')
        check(Object.entries(RENDER_STYLE.caveDecorations).filter(([,visual])=>visual.tileOnly)
          .every(([,visual])=>preloadedImages.has(visual.image)),
          'tile-only props preloaded before game starts')
        const population=deepLevels[0].caves
        check(population.every(c=>c.populated && !c.scenario),
          'all ordinary deep caves are populated without named scenarios')
        const disallowed=new Set(WORLD_GEN_CONFIG.cavePopulation.ecosystem.excludedSpecies)
        check(enemies.filter(e=>e.level===-2 && e.levelKind==='chain' && !e.towerMazeResident &&
          e.baseName==='Cave Troll').length<=1,'at most one optional cave Troll')
        check(enemies.filter(e=>e.level===-2 && e.levelKind==='chain' && !e.towerMazeResident)
          .every(e=>e.baseName==='Cave Troll' ||
            (!disallowed.has(e.baseName) && e.tier<=4 &&
              !ENEMY_TEMPLATE_BY_NAME[e.baseName]?.ultraRare)),
          'only permitted species inhabit ordinary deep caves')
        check(['silhouette','grotto','burrow'].every(style=>deepLevels[0].caves.some(c=>c.style===style)),
          'required silhouette, grotto and burrow layouts retained')
        const lootCells=new Set()
        const nonHealingKinds=new Set(['speedpotion','scrollOfInvisibility','idscroll',...TACTICAL_CONSUMABLE_KINDS])
        for(const g of groundItems.filter(g=>g.kind==='chest'||g.kind==='potion'||nonHealingKinds.has(g.kind)||g.kind.startsWith('scroll'))) {
          const k=(g.level??0)+':'+(g.levelKind||((g.level??0)<0?'chain':'surface'))+':'+g.x+','+g.y
          check(!lootCells.has(k),'chests, potions and scrolls occupy distinct tiles');lootCells.add(k)
        }
        const surfaceSupplies=groundItems.filter(g=>(g.level??0)===0)
        const lootConfig=WORLD_GEN_CONFIG.surfaceLoot
        check(surfaceSupplies.filter(g=>g.kind==='potion').length===lootConfig.loosePotions,
          'loose Life Potion count preserved')
        const ordinaryNonHealingCount=lootConfig.looseSpeedPotions+lootConfig.looseScrolls
        const nonHealingCount=surfaceSupplies.filter(g=>nonHealingKinds.has(g.kind) || SpellScrolls.isKind(g.kind)).length
        check(nonHealingCount===ordinaryNonHealingCount,
          'both spell pools share the same loose supply budget')
        for(const [kind,limit] of [['speedpotion',lootConfig.looseSpeedPotions],['scrollOfInvisibility',lootConfig.looseScrolls]])
          check(surfaceSupplies.filter(g=>g.kind===kind).length<=limit,
            'remaining original supplies do not exceed configured slots '+kind)
        check(['web','stalagmites','mushrooms'].every(kind=>caveDecorations.some(p=>p.kind===kind)),
          'all three ordinary cave decoration kinds generated')
        const occupiedProps=new Set()
        for(const level of [-1,-2]) {
          const descriptors=level===-1?caves:deepLevels[0].caves
          const shared=level===-1?undergroundMap:deepLevels[0].map
          const entries=descriptors.flatMap(c=>c.entrances||[])
          const reachable=new Set(),queue=entries.map(e=>({x:e.x,y:e.y}))
          for(const e of queue)reachable.add(keyXY(e.x,e.y))
          for(let i=0;i<queue.length;i++)for(const [dx,dy] of DIRS8){
            const x=queue[i].x+dx,y=queue[i].y+dy,k=keyXY(x,y)
            if(!TILE[shared[y]?.[x]]?.walk||reachable.has(k))continue
            reachable.add(k);queue.push({x,y})
          }
          for(const p of caveDecorations.filter(p=>p.level===level)) {
            const descriptor=descriptors[p.caveIndex],k=keyXY(p.x,p.y),id=level+':'+k
            check(p.levelKind==='chain' && (descriptor.scenario || descriptor.populated) && !descriptor.crypt,'ordinary cave scope')
            check(reachable.has(k) && TILE[shared[p.y][p.x]].walk,'reachable, walkable decoration')
            check(!occupiedProps.has(id),'no overlapping decorations');occupiedProps.add(id)
            check(entries.every(e=>Math.max(Math.abs(e.x-p.x),Math.abs(e.y-p.y))>2),'entrance clearance')
            check(!groundItems.some(g=>g.level===level&&g.x===p.x&&g.y===p.y),'loot remains visible')
            check(!enemies.some(e=>e.alive&&e.level===level&&e.x===p.x&&e.y===p.y),'valid initial spawns')
            if(p.kind==='web') {
              const wall=(dx,dy)=>shared[p.y+dy]?.[p.x+dx]==='cavewall'
              check((wall(0,-1)||wall(0,1))&&(wall(-1,0)||wall(1,0)),'web placed at corner')
            }
          }
        }
        const original=JSON.stringify(caveDecorations),rngBefore=rngState
        spawnCaveDecorations()
        check(original===JSON.stringify(caveDecorations)&&rngBefore===rngState,'repeat placement consumes no gameplay RNG')
        const saved=JSON.parse(JSON.stringify(buildSaveObject()))
        check(saved.version===self.VAGABOND_SAVE_VERSION,'current save schema')
        loadGameFromObject(saved,{isReplayInit:true})
        check(JSON.stringify(caveDecorations)===original,'current save and replay restoration retain props')
        check(surfaceMap.every(row=>row.every(tile=>tile!=='groundfissure')),
          'save and replay restoration keep the surface free of fissures')
        const terrainBefore=JSON.stringify(undergroundMap)
        resetForNewCharacter()
        check(surfaceMap.every(row=>row.every(tile=>tile!=='groundfissure')),
          'reused world remains free of fissures')
        check(JSON.stringify(caveDecorations)===original && JSON.stringify(undergroundMap)===terrainBefore,'reused world keeps cosmetic layout')
        const torches = caveDecorations.filter(p => p.kind === 'dwarven-wall-torch')
        const torchesByLevel = new Map()
        for (const p of torches) {
          const layer = deepLevels[-p.level-2]
          check(layer && (layer.kind === 'dwarvenFort' ||
            (layer.kind === 'dwarvenRuins' && layer.importedDungeonLevel)),
            'wall torches belong to the Fort or an imported Ruins floor')
          check(layer.map[p.y][p.x] === 'dwarvenwall' && layer.map[p.y+1][p.x] === 'marble',
            'fort and imported Ruins torches mount above a south-facing floor')
          torchesByLevel.set(p.level, (torchesByLevel.get(p.level) || 0) + 1)
        }
        check(torches.length > 0 &&
          [...torchesByLevel.values()].every(count => count <= decorCfg.fortWallTorches) &&
          torches.some(p => deepLevels[-p.level-2].kind === 'dwarvenFort') &&
          torches.some(p => deepLevels[-p.level-2].kind === 'dwarvenRuins' &&
            deepLevels[-p.level-2].importedDungeonLevel),
          'Fort and imported Ruins floors receive up to eight wall torches')
        const torchArt = RENDER_STYLE.caveDecorations['dwarven-wall-torch']
        check(torchArt.frames.every(path => {
          const frame = preloadedImages.get(path)
          return frame?.naturalWidth === 100 && frame.naturalHeight === 100
        }) && new Set(torchArt.frames).size > 1, 'full-resolution torch animation is ready')
        check(Mining.lightInfo(torches[0]).radius === 2, 'torch visibility has a two-tile radius')
        const fortWebs=caveDecorations.filter(p=>p.level<=-3 && p.kind==='web')
        check(fortWebs.length>0, 'dwarven masonry receives webs')
        for(const p of fortWebs) {
          const floor=deepLevels[-p.level-2]
          check(floor.map[p.y][p.x]==='dwarvenwall','dwarven web mounted on wall')
          const cornerAdjacent = [[0,-1],[0,1],[-1,0],[1,0]]
            .some(([dx,dy]) => {
              const x=p.x+dx,y=p.y+dy
              if(floor.map[y]?.[x]!=='marble')return false
              const wall=(wx,wy)=>floor.map[y+wy]?.[x+wx]==='dwarvenwall'
              return (wall(0,-1)||wall(0,1))&&(wall(-1,0)||wall(1,0))
            })
          check(cornerAdjacent,'web mounted beside a real corner')
        }
        const supports=caveDecorations.filter(p=>p.kind==='minesupport')
        check(supports.length>0, 'mine corridors have supports after world rotation')
        for(const p of supports) {
          const floor=deepLevels[-p.level-2]
          check(floor?.dungeonPackage==='dwarvenMines' && p.levelKind==='chain' && p.caveIndex===-1,
            'mine supports only on mine floors')
          const cm=floor.map
          const tight=(x,y)=>cm[y]?.[x]==='cavefloor2' &&
            TILE[cm[y-1]?.[x]]?.walk && TILE[cm[y+1]?.[x]]?.walk &&
            !TILE[cm[y]?.[x-1]]?.walk && !TILE[cm[y]?.[x+1]]?.walk
          check([-1,0,1].every(offset=>tight(p.x,p.y+offset)),
            'support and both neighbors belong to a tight north-south passage')
          const entrance=floor.mineUpstairs,visited=new Set([keyXY(entrance.x,entrance.y)])
          const queue=[entrance]
          for(let i=0;i<queue.length;i++)for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){
            const x=queue[i].x+dx,y=queue[i].y+dy,k=keyXY(x,y)
            if(visited.has(k)||!TILE[cm[y]?.[x]]?.walk)continue
            visited.add(k);queue.push({x,y})
          }
          check(visited.has(keyXY(p.x,p.y)),'mine support reachable without excavating pockets')
          check(!groundItems.some(g=>g.level===p.level&&g.x===p.x&&g.y===p.y),
            'supports avoid initial loot')
          check(!enemies.some(e=>e.alive&&e.level===p.level&&e.x===p.x&&e.y===p.y),
            'supports avoid initial creature positions')
        }
        for(let i=1;i<deepLevels.length;i++){
          const floor=deepLevels[i]
          if(!['dwarvenFort','dwarvenRuins','dwarvenMines'].includes(floor.kind))continue
          const level=chainZForDepth(i+2),props=caveDecorations.filter(p=>p.level===level)
          if(floor.kind==='dwarvenMines') {
            check(!props.some(p=>p.kind==='alcohol-barrel'||p.kind==='dwarven-wall-relief'||p.kind==='workshop'),
              'abandoned mine floors contain neither barrels nor carved dwarven reliefs')
            check(props.some(p=>p.kind==='wall-mushrooms'),
              'mines retain natural wall mushrooms')
            const mineralWalls=new Set((floor.mineExcavations||[]).filter(t=>t.mineral&&!t.removed)
              .map(t=>keyXY(t.x,t.y)))
            check(props.filter(p=>p.kind==='wall-mushrooms').every(p=>
              !mineralWalls.has(keyXY(p.x,p.y))),
              'wall mushrooms never overlap mineral-bearing mine walls')
            continue
          }
          if (dwarvenRuinsImportedSource(floor)) {
            const importedWorkshops=props.filter(p=>p.kind==='workshop')
            check(importedWorkshops.length===1,'one Workshop on the imported DF floor')
            check(floor.map[importedWorkshops[0].y]?.[importedWorkshops[0].x]==='marble' &&
              furnitureSiteKeepsRoutes(floor.map,importedWorkshops[0].x,importedWorkshops[0].y),
              'imported Workshop stands on reachable marble and does not block a passage')
            const excluded=dwarvenObjectPlacementExclusions(floor)
            const buffer=dwarvenDoorwayBuffer(floor)
            check([...props,...groundItems.filter(g=>g.level===level)].every(p=>
              !excluded.has(keyXY(p.x,p.y))), 'imported props and loot leave doorways clear')
            for(const stove of groundItems.filter(g=>g.level===level&&g.kind==='dwarvenstove')){
              check(dwarvenWallAdjacent(floor.map,stove.x,stove.y)&&!buffer.has(keyXY(stove.x,stove.y)),
                'imported stove stands against a solid wall away from doorways')
            }
            check(props.filter(p=>p.kind==='alcohol-barrel').length>=decorCfg.dwarfBarrelsPerFloor,
              'imported floor has at least two ale barrels')
            check(props.filter(p=>p.kind==='dwarven-wall-relief').length>=decorCfg.dwarfReliefsPerFloor,
              'imported floor has at least two wall reliefs')
            check(props.filter(p=>p.kind==='dwarven-wall-torch').length>=1,
              'imported floor has wall torches')
            continue
          }
          const workshops=props.filter(p=>p.kind==='workshop')
          check(workshops.length===1,'one Workshop per inhabited dwarven floor')
          check(furnitureSiteKeepsRoutes(floor.map,workshops[0].x,workshops[0].y),'Workshop does not block a passage')
          check(workshopSites(floor,level).some(p=>p.x===workshops[0].x&&p.y===workshops[0].y),
            'Workshop is in a reachable safe part of the correct structure')
          const buffer=dwarvenDoorwayBuffer(floor)
          const excluded=dwarvenObjectPlacementExclusions(floor)
          check([...props,...groundItems.filter(g=>g.level===level)].every(p=>
            !excluded.has(keyXY(p.x,p.y))), 'all generated props and loot leave doorways and Crusher paths clear')
          if(floor.kind==='dwarvenRuins'){
            const room=floor.rooms.find(r=>workshops[0].x>r.x&&workshops[0].x<r.x+r.w-1&&
              workshops[0].y>r.y&&workshops[0].y<r.y+r.h-1)
            check(room&&['Workshop','Forge','Armory','Storage'].includes(room.archetype),
              'workshop is in an appropriate room, never a library or dormitory')
          }
          for(const stove of groundItems.filter(g=>g.level===level&&g.kind==='dwarvenstove')){
            check(dwarvenWallAdjacent(floor.map,stove.x,stove.y)&&!buffer.has(keyXY(stove.x,stove.y)),
              'stove stands against a solid wall away from doorways')
          }
          check(props.filter(p=>p.kind==='alcohol-barrel').length>=decorCfg.dwarfBarrelsPerFloor,
            'fort and ruins floors have at least two barrels')
          check(props.filter(p=>p.kind==='alcohol-barrel').every(p=>p.alePortions===10 &&
            floor.map[p.y][p.x]==='marble'),'new barrels have ten portions and remain floor props')
          check(props.filter(p=>p.kind==='dwarven-wall-relief').length>=decorCfg.dwarfReliefsPerFloor,
            'fort and ruins floors have at least two reliefs')
          check(props.filter(p=>p.kind==='dwarven-wall-relief').every(p=>
            floor.map[p.y][p.x]==='dwarvenwall'),
            'reliefs are on real walls')
        }
        check(dwarvenRuin && deepLevels[1],'fort still generated')
      })()`))
    })
  }
})
