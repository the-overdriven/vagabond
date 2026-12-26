import {checkTowerReplayAndIsolation,generateWorldWithTowerRetry} from '../support/tower-checks'

function loadTower() {
  cy.visit('/')
  cy.get('#loadingOverlay',{timeout:60000}).should('not.be.visible')
  cy.readFile('tests/saves/Tester_start.json').then(save=>cy.window().then(win=>{
    win.__towerSave=save
    win.eval('loadGameFromObject(window.__towerSave,{isReplayInit:true});closeRaceSelect();replayRecording=false;replayAnimationsDisabled=true')
    delete win.__towerSave
  }))
}

describe('Guaranteed elevated tower',()=>{
  it('carves the connected lower Tower labyrinth without changing x/y or resetting its gates', function () {
    this.timeout(180000)
    cy.viewport(1280,800)
    cy.visit('/')
    cy.get('#loadingOverlay',{timeout:60000}).should('not.be.visible')
    cy.window({timeout:180000}).then(async win=>{
      const result=await win.eval(`(async()=>{
        // Fixed-seed worldgen with a compact deterministic test silhouette.
        // Reuse the same app generator, not a fabricated parallel dungeon.
        CaveSilhouettes.prepare=async seed=>{
          CAVE_SILHOUETTES=[{id:CaveSilhouettes.idForSeed(seed),sourceIds:['a','b'],
            rows:Array.from({length:32},(_,y)=>Array.from({length:32},(_,x)=>
              ((x-15)**2+(y-15)**2<212?'1':'0')).join(''))}]
          return CAVE_SILHOUETTES[0]
        }
        WORLD_SEED=67893;rngState=WORLD_SEED;applyWorldTraits([],'XS')
        map=[];surfaceMap=null;enemies=[];groundItems=[];occupied=new Set()
        player.inventory=[];player.curseDebuffs=[];replayRecording=false
        replayAnimationsDisabled=true;raceOpen=false
        await (${generateWorldWithTowerRetry.toString()})()
        const hiddenMazeChests=groundItems.filter(g=>g.towerMazeMimic&&g.level===-1)
        const mimicInDeadEnd=hiddenMazeChests.length===1 &&
          hiddenMazeChests[0].isMimic===true &&
          hiddenMazeChests[0].x===towerMaze.levels[0].mimicSpot.x &&
          hiddenMazeChests[0].y===towerMaze.levels[0].mimicSpot.y &&
          undergroundMap[hiddenMazeChests[0].y][hiddenMazeChests[0].x]==='cavefloor'
        const invisibleApproach=(()=>{
          const chest=hiddenMazeChests[0]
          if(!chest)return false
          const before={x:player.x,y:player.y,z:currentZ,cave:currentCave,
            mode:player.godMode,turns:player.invisibleTurns,grid:map}
          try {
            currentZ=-1;currentCave=-1;map=undergroundMap
            player.x=chest.x+1;player.y=chest.y
            player.godMode=false;player.invisibleTurns=4
            return !Mimics.revealAdjacent() && groundItems.includes(chest)
          } finally {
            player.x=before.x;player.y=before.y
            player.godMode=before.mode;player.invisibleTurns=before.turns
            currentZ=before.z;currentCave=before.cave;map=before.grid
          }
        })()
        // The tower, its subterranean maze, and neighboring caves retain
        // distinct portraits even when dungeon coordinates share a Z-level.
        const backdropBefore={z:currentZ,x:player.x,y:player.y,map,currentCave}
        const backdropChecks=(()=>{
          try {
            currentZ=0;map=surfaceMap
            Object.assign(player,{x:tower.entrance.x,y:tower.entrance.y})
            const ground=playerTerrainBackgroundPath(player.x,player.y)==='img/backgrounds/tower.jpg'
            currentZ=1;map=towerLevels[0].map
            const upper=playerTerrainBackgroundPath(player.x,player.y)==='img/backgrounds/tower.jpg'
            currentZ=-1;map=undergroundMap;currentCave=-1
            Object.assign(player,towerMaze.center)
            const maze=playerTerrainBackgroundPath(player.x,player.y)==='img/backgrounds/tower_labyrinth.jpg'
            const outside=TowerMaze.inRegion(-1,0,0) ? true :
              playerTerrainBackgroundPath(0,0)==='img/backgrounds/cave.jpg'
            return ground&&upper&&maze&&outside
          } finally {
            currentZ=backdropBefore.z;map=backdropBefore.map;currentCave=backdropBefore.currentCave
            player.x=backdropBefore.x;player.y=backdropBefore.y
          }
        })()
        if(!backdropChecks)throw Error('Tower background selection does not respect the shared-world labyrinth boundary')
        const count=z=>enemies.filter(e=>e.alive&&e.towerMazeResident&&e.level===z).length
        const before={x:towerMaze.center.x,y:towerMaze.center.y}
        currentZ=0;map=surfaceMap;Object.assign(player,before)
        const down=TowerMaze.switchStairs()&&currentZ===-1&&player.x===before.x&&player.y===before.y
        Object.assign(player,towerMaze.down)
        const lower={x:player.x,y:player.y}
        const deep=TowerMaze.switchStairs()&&currentZ===-2&&player.x===lower.x&&player.y===lower.y
        const back=TowerMaze.switchStairs()&&currentZ===-1&&player.x===lower.x&&player.y===lower.y
        currentZ=3;map=towerLevels[2].map
        // Bump the basement gate before flipping the lever.
        currentZ=-1;map=undergroundMap
        const oldLog=log,gate=towerMaze.gate
        const dx=Math.sign(gate.x-towerMaze.center.x),dy=Math.sign(gate.y-towerMaze.center.y)
        Object.assign(player,{x:gate.x-dx,y:gate.y-dy})
        let messages=[];log=text=>messages.push(text)
        const beforeGateTurn=turnCount
        await tryMove(dx,dy)
        const basementFeedback=messages.length===1 &&
          messages[0]==="The door won't budge." && turnCount===beforeGateTurn
        log=oldLog
        currentZ=3;map=towerLevels[2].map
        const lever=TowerMaze.toggle(towerMaze.lever.x,towerMaze.lever.y)
        const sealed=towerMaze.active&&surfaceMap[tower.entrance.y][tower.entrance.x]==='towerentrancesealed'
        currentZ=0;map=surfaceMap
        Object.assign(player,{x:tower.entrance.x,y:tower.entrance.y+1})
        messages=[];log=text=>messages.push(text)
        const beforeTowerTurn=turnCount
        await tryMove(0,-1)
        const towerFeedback=messages.length===1 &&
          messages[0]==="The door won't budge." && turnCount===beforeTowerTurn
        log=oldLog
        currentZ=3;map=towerLevels[2].map
        const oldVisible=undergroundTileVisible
        undergroundTileVisible=()=>true
        const leverTooltip=tileInspectInfo(towerMaze.lever.x,towerMaze.lever.y)?.html||''
        const gateTooltip=(()=>{
          currentZ=-1;map=undergroundMap
          return tileInspectInfo(towerMaze.gate.x,towerMaze.gate.y)?.html||''
        })()
        undergroundTileVisible=oldVisible
        const noSpoilers=leverTooltip.includes('Old Lever')&&
          gateTooltip.includes('Basement Gate')&&
          !/upstairs|below|exchange|opens|mechanism/i.test(leverTooltip+' '+gateTooltip)
        const saved=buildSaveObject()
        loadGameFromObject(saved,{isReplayInit:true})
        const buried=groundItems.filter(g=>g.kind==='buriedgear')
        const buriedArtifacts=buried.filter(g=>g.item?.kind==='artifact')
        const merchantArtifacts=merchantStock.filter(i=>i.kind==='artifact')
        return {down,deep,back,lever,sealed,basementFeedback,towerFeedback,
          buriedTotal:buried.length,buriedArtifacts:buriedArtifacts.length,
          buriedHidden:buriedArtifacts.every(g=>g.item.identified===false &&
            ['weapon','shield','armor'].includes(g.item.artifactSlot) &&
            ARTIFACT_ABILITIES.abilities[g.item.abilityId]?.enabled),
          merchantArtifactCount:merchantArtifacts.length,
          merchantUnidentifiedGear:merchantArtifacts.every(it=>it.identified===false &&
            ARTIFACT_ABILITIES.abilities[it.abilityId]?.enabled) &&
            merchantArtifacts.filter(it=>it.artifactSlot==='trinket').length===1 &&
            new Set(merchantArtifacts.map(it=>artifactGearCategory(it.artifactSlot,it))).size===3,
          mimicInDeadEnd,invisibleApproach,noSpoilers,persisted:towerMaze.active,
          monsters:[count(-1),count(-2)],
          uniqueCandidates:[-1,-2].flatMap(z=>TowerMaze.wheelEncounterTemplates(z))
            .filter(t=>t.ultraRare).map(t=>t.name),
          ghost:enemies.some(e=>e.towerMazeResident &&
            (e.abilities.includes('fly')||e.abilities.includes('ethereal'))),
          chest:groundItems.filter(g=>g.towerMazeTreasure).length,
          upper:undergroundMap[towerMaze.center.y][towerMaze.center.x],
          lower:deepLevels[0].map[towerMaze.down.y][towerMaze.down.x]}
      })()`)
      expect(result.uniqueCandidates, 'world-unique beasts excluded from both labyrinth pools').to.deep.equal([])
      expect(result).to.include({down:true,deep:true,back:true,lever:true,
        sealed:true,basementFeedback:true,towerFeedback:true,
        mimicInDeadEnd:true,invisibleApproach:true,noSpoilers:true,persisted:true,ghost:false,chest:1,
        buriedTotal:5,buriedArtifacts:2,buriedHidden:true,
        merchantArtifactCount:3,merchantUnidentifiedGear:true,
        upper:'mazestairsup',lower:'caveup'})
      expect(result.monsters[0]).to.be.within(8,15)
      expect(result.monsters[1]).to.be.within(8,15)
    })
  })
  it('opens the Spire scroll from the labyrinth chest, banishes with the lich and resets the lever outside',()=>{
    cy.viewport(1280,800)
    cy.visit('/')
    cy.get('#loadingOverlay',{timeout:60000}).should('not.be.visible')
    cy.window({timeout:180000}).then(async win=>{
      const result=await win.eval(`(async()=>{
        const check=(ok,msg)=>{if(!ok)throw Error(msg)}
        CaveSilhouettes.prepare=async seed=>{
          CAVE_SILHOUETTES=[{id:CaveSilhouettes.idForSeed(seed),sourceIds:['a','b'],
            rows:Array.from({length:32},(_,y)=>Array.from({length:32},(_,x)=>
              ((x-15)**2+(y-15)**2<212?'1':'0')).join(''))}]
          return CAVE_SILHOUETTES[0]
        }
        WORLD_SEED=67893;rngState=WORLD_SEED;applyWorldTraits([],'XS')
        map=[];surfaceMap=null;enemies=[];groundItems=[];occupied=new Set()
        player.inventory=[];player.curseDebuffs=[];replayRecording=false;replayAnimationsDisabled=true;raceOpen=false
        await (${generateWorldWithTowerRetry.toString()})()
        const summit=enemies.filter(e=>e.alive&&e.levelKind==='tower'&&e.level===4)
        const gargoyles=summit.filter(e=>e.baseName==='Gargoyle')
        check(gargoyles.length===2&&gargoyles.every(e=>e.prefix==='Champion'&&e.name==='Champion Gargoyle'),
          'both summit Gargoyles are Champions')
        check(!enemies.some(e=>e.alive&&e.levelKind==='tower'&&e.level!==4&&e.prefix==='Champion'),
          'lower tower floors do not force Champions')

        currentZ=-2;currentCave=-1;map=deepLevels[0].map;undergroundDiscovered=deepLevels[0].discovered
        Object.assign(player,towerMaze.treasure)
        player.maxHp=9999;player.hp=9999
        checkGroundAt(player.x,player.y)
        const scroll=player.inventory.find(i=>i.kind==='scrollOfSpire')
        check(!!scroll,'the labyrinth chest grants a Scroll of the Spire')
        setInvTab('all');toggleInv(true);renderInventory()
        const scrollRow=[...document.querySelectorAll('#invList .invitem')]
          .find(row=>row.textContent.includes('Scroll of the Spire'))
        check(!!scrollRow&&[...scrollRow.querySelectorAll('button')].some(button=>button.textContent==='Read'),
          'the inventory row offers Read for the Scroll of the Spire')
        toggleInv(false)
        await ITEM_ACTION_HANDLERS.scrollOfSpire(player.inventory.indexOf(scroll))
        const landing=towerStair(3,false)
        check(currentZ===3&&map===towerLevels[2].map&&player.x===landing.x&&player.y===landing.y&&
          map[player.y][player.x]==='towerstairsdown'&&
          !player.inventory.some(i=>i.kind==='scrollOfSpire'),'the scroll is consumed and lands on floor +3')

        currentZ=3;currentCave=-1;map=towerLevels[2].map;undergroundDiscovered=towerLevels[2].discovered
        Object.assign(player,{x:towerMaze.lever.x-1,y:towerMaze.lever.y,hp:9999,maxHp:9999})
        check(TowerMaze.toggle(towerMaze.lever.x,towerMaze.lever.y)&&towerMaze.active,
          'the lever can be pulled from the +3 landing floor')
        addInventoryItem('scrollOfSpire')
        currentZ=-2;currentCave=-1;map=deepLevels[0].map;undergroundDiscovered=deepLevels[0].discovered
        Object.assign(player,towerMaze.treasure)
        await ITEM_ACTION_HANDLERS.scrollOfSpire(player.inventory.findIndex(i=>i.kind==='scrollOfSpire'))
        check(currentZ===3&&towerMaze.active&&
          surfaceMap[tower.entrance.y][tower.entrance.x]==='towerentrancesealed'&&
          undergroundMap[towerMaze.gate.y][towerMaze.gate.x]==='mazegateopen',
          'reading the scroll from the open labyrinth keeps the pulled lever and both doors unchanged')

        currentZ=4;currentCave=-1;map=towerLevels[3].map;undergroundDiscovered=towerLevels[3].discovered
        const p=towerStair(4,false)
        Object.assign(player,{x:p.x,y:p.y,hp:9999,maxHp:9999,invisibleTurns:0,godMode:false,godInvisible:false})
        const lich=enemies.find(e=>e.alive&&e.baseName==='Lich'&&e.levelKind==='tower'&&e.level===4)
        lich.aware=true;lich.sleeping=false;lich.alarmed=false
        lich.hp=Math.floor(lich.maxHp*.2);lich.lowHpTeleportUsed=false;lich.x=p.x+1;lich.y=p.y
        rebuildActiveLevelOccupancy()
        const oldRng=rng,oldPick=pick
        rng=()=>0.35;pick=choices=>choices[0]
        let cast
        try{cast=tryEnemySpell(lich)}finally{rng=oldRng;pick=oldPick}
        check(cast&&lich.lowHpTeleportUsed&&currentZ===-2&&TowerMaze.inRegion(currentZ,player.x,player.y)&&
          lich.x===p.x+1&&lich.y===p.y,'the low-HP lich banishes the player instead of itself')
        const returned=returnPlayerToTemple(false)
        if(returned?.then)await returned
        check(currentZ===0&&!towerMaze.active&&surfaceMap[tower.entrance.y][tower.entrance.x]==='dwarvendooropen'&&
          undergroundMap[towerMaze.gate.y][towerMaze.gate.x]==='mazegatesealed',
          'returning to the Temple resets the lever to inactive')
        const mazeReturn=createItem('wayfaringscroll',{destination:{x:towerMaze.treasure.x,
          y:towerMaze.treasure.y,z:-1,levelKind:'chain',caveIndex:-1}})
        check(!!wayfaringDestination(mazeReturn),
          'Wayfaring can return to a recorded maze tile while the gate is sealed')
        return {champions:true,scroll:true,banish:true,reset:true}
      })()`)
      expect(result).to.deep.equal({champions:true,scroll:true,banish:true,reset:true})
    })
  })
  for (const [device,width,height] of [['desktop',1280,800],['mobile',390,844]]) {
    it(`opens the clicked entrance without entering its tile on ${device}`,()=>{
      cy.viewport(width,height);loadTower()
      cy.window().then(async win=>{
        const before=win.eval(`(()=>{
          currentZ=0;map=surfaceMap;replayAnimationsDisabled=true;
          const outside=towerPoint(5,tower.size)
          Object.assign(player,outside)
          map[tower.entrance.y][tower.entrance.x]='dwarvendoorclosed'
          enemies=[];occupied=new Set();clearAutoPath();pendingMove=null
          stopCameraAnimation();snapCameraToPlayer();invalidateUndergroundFov();render()
          return {x:player.x,y:player.y,turnCount}
        })()`)
        const pos=win.eval(`(()=>{
          const rect=canvas.getBoundingClientRect()
          return {
            x:rect.left+(tower.entrance.x-camX+.5)*TILE_PX*rect.width/canvas.width,
            y:rect.top+(tower.entrance.y-camY+.5)*TILE_PX*rect.height/canvas.height
          }
        })()`)
        if(device==='desktop') {
          win.eval(`canvas.dispatchEvent(new MouseEvent('click',{
            bubbles:true,clientX:${pos.x},clientY:${pos.y}
          }))`)
        } else {
          win.eval(`(()=>{
            const p={clientX:${pos.x},clientY:${pos.y}}
            const start=new Event('touchstart',{bubbles:true,cancelable:true})
            Object.defineProperty(start,'touches',{value:[p]})
            canvas.dispatchEvent(start)
            const end=new Event('touchend',{bubbles:true,cancelable:true})
            Object.defineProperty(end,'touches',{value:[]})
            Object.defineProperty(end,'changedTouches',{value:[p]})
            canvas.dispatchEvent(end)
          })()`)
        }
        expect(win.eval('map[tower.entrance.y][tower.entrance.x]')).to.equal('dwarvendooropen')
        expect(win.eval('player.x')).to.equal(before.x)
        expect(win.eval('player.y')).to.equal(before.y)
        expect(win.eval('autoPath')).to.equal(null)
        expect(win.eval('turnCount')).to.equal(before.turnCount+1)
        await win.eval('tryMove(tower.entrance.x-player.x,tower.entrance.y-player.y)')
        expect(win.eval('player.x')).to.equal(win.eval('tower.entrance.x'))
        expect(win.eval('player.y')).to.equal(win.eval('tower.entrance.y'))
      })
    })
  }
  it('keeps floors, background boundaries and save/replay state isolated',()=>{
    loadTower()
    cy.window().then(async win=>{
      await win.eval(`(${checkTowerReplayAndIsolation.toString()})()`)
      win.eval('currentZ=0;map=surfaceMap')
      await win.eval('preloadImages()')
      for (const state of ['dwarvendoorclosed','dwarvendooropen']) {
        expect(win.eval(`resolveVisualImage(terrainVisual('${state}',tower.entrance.x,tower.entrance.y))?.naturalWidth > 0`),
          state + ' image is loaded and drawable').to.equal(true)
      }
      expect(win.eval(`terrainVisual('dwarvendooropen',tower.entrance.x,tower.entrance.y).image`))
        .to.equal('img/tiles/tower-entrance-open.png')
      expect(win.eval(`terrainVisual('dwarvendoorclosed',tower.entrance.x,tower.entrance.y).image`))
        .to.equal('img/tiles/tower-entrance.png')
      // Rotate the loaded fixture rather than adding another expensive world
      // generation case. Its doors, four maps, and matched landings must turn.
      expect(win.eval(`(()=>{
        currentZ=0;map=surfaceMap
        rotateGeneratedWorld(1)
        const p=towerPoint(5,tower.size-1)
        return TOWER_MIN_VILLAGE_GAP===50 &&
          towerFootprintDistance(tower.x-50,tower.y,tower.x,tower.y)===50 &&
          towerFootprintDistance(tower.x-49,tower.y,tower.x,tower.y)===49 &&
          tower.rotation===1 && tower.entrance.x===p.x && tower.entrance.y===p.y &&
          Array.from({length:5},(_,z)=>{
            const board=z===0?surfaceMap:towerLevels[z-1].map
            return [z<4?towerStair(z,true):null,z>0?towerStair(z,false):null]
              .filter(Boolean).every(q=>['towerstairsup','towerstairsdown'].includes(board[q.y]?.[q.x]))
          }).every(Boolean) &&
          terrainVisual(surfaceMap[tower.entrance.y][tower.entrance.x],
            tower.entrance.x,tower.entrance.y)?.quarterTurns === undefined
      })()`)).to.equal(true)
    })
  })
  it('uses the same terrain painter for cemetery graves and water on every elevation',()=>{
    cy.viewport(1280,800);loadTower()
    cy.window().then(win=>{
      const result=win.eval(`(()=>{
        const old={z:currentZ,map,undergroundDiscovered,player:{x:player.x,y:player.y},
          useTiles:USE_TILE_IMAGES,drawTerrainVisualStack,drawImageVisual,
          drawSurfaceShoreBlend,drawEnemyVisual,enemyHasAbility,enemies,camX,camY}
        const x=tower.x-2,y=tower.y+4,k=keyXY(x,y)
        const oldTile=surfaceMap[y][x],oldUnder=tileUnderlays[k],oldSeen=discovered[y][x]
        const neighbors=DIRS8.map(([dx,dy])=>({x:x+dx,y:y+dy,t:surfaceMap[y+dy]?.[x+dx]}))
        try {
          USE_TILE_IMAGES=true
          for(const n of neighbors)surfaceMap[n.y][n.x]='grass'
          delete tileUnderlays[k];discovered[y][x]=true
          const comparisons=[]
          for (const tile of ['grave','water','river','hill','forest']) {
            surfaceMap[y][x]=tile
            if(tile==='water')surfaceMap[y][x+1]='sand'
            if(tile==='river')surfaceMap[y-1][x+1]='river'
            const images=[]
            drawImageVisual=(px,py,v)=>{images.push(v?.image||null);return true}
            for(const z of [0,1,2,3,4]) {
              currentZ=z;map=z===0?surfaceMap:towerLevels[z-1].map
              const v=terrainVisual(tile,x,y,surfaceMap)
              images.length=0
              drawTerrainVisualStack(0,0,tile,x,y,v,tileBackground(x,y,tile,surfaceMap),surfaceMap)
              comparisons.push({tile,z,visual:JSON.stringify(v),images:images.join('|')})
            }
          }
          // Real scene repaint, not just a direct utility invocation: the
          // exterior grave must be passed to the normal stack painter with
          // surfaceMap, without ever replacing the tower's collision grid.
          surfaceMap[y][x]='grave'
          let painted=false,projectedGridIntact=false
          drawImageVisual=old.drawImageVisual
          drawTerrainVisualStack=(...args)=>{
            if(args[3]===x&&args[4]===y&&args[2]==='grave'&&args[7]===surfaceMap)painted=true
            return old.drawTerrainVisualStack(...args)
          }
          currentZ=1;map=towerLevels[0].map;undergroundDiscovered=towerLevels[0].discovered
          Object.assign(player,towerStair(1,false))
          stopCameraAnimation();snapCameraToPlayer();invalidateUndergroundFov()
          renderScene(performance.now())
          projectedGridIntact=map[y][x]==='towervoid'&&
            !TILE[map[y][x]]?.walk && currentZ===1
          return {comparisons,painted,projectedGridIntact}
        }finally{
          currentZ=old.z;map=old.map;undergroundDiscovered=old.undergroundDiscovered
          Object.assign(player,old.player);USE_TILE_IMAGES=old.useTiles
          drawTerrainVisualStack=old.drawTerrainVisualStack
          drawImageVisual=old.drawImageVisual
          drawSurfaceShoreBlend=old.drawSurfaceShoreBlend
          drawEnemyVisual=old.drawEnemyVisual;enemyHasAbility=old.enemyHasAbility
          enemies=old.enemies;camX=old.camX;camY=old.camY
          surfaceMap[y][x]=oldTile;discovered[y][x]=oldSeen
          for(const n of neighbors)surfaceMap[n.y][n.x]=n.t
          if(oldUnder===undefined)delete tileUnderlays[k];else tileUnderlays[k]=oldUnder
          invalidateUndergroundFov();render()
        }
      })()`)
      expect(result.painted).to.equal(true)
      expect(result.projectedGridIntact).to.equal(true)
      for(const entry of result.comparisons){
        const ground=result.comparisons.find(c=>c.tile===entry.tile&&c.z===0)
        expect(entry.visual,`${entry.tile} visual on z:${entry.z}`).to.equal(ground.visual)
        expect(entry.images,`${entry.tile} compositing on z:${entry.z}`).to.equal(ground.images)
        if(entry.tile==='grave') {
          expect(entry.images).to.include('grassland')
          expect(entry.images).to.include('grave.png')
        }
      }
    })
  })

  it('occludes surface monsters below the tower with trees',()=>{
    cy.viewport(1280,800);loadTower()
    cy.window().then(win=>{
      const result=win.eval(`(()=>{
        const saved={currentZ,map,enemies,camX,camY,turnCount,useTiles:USE_TILE_IMAGES,
          drawEnemyVisual,drawImageVisual,enemyHasAbility}
        const x=tower.x-2,y=tower.y+4,key=keyXY(x,y)
        const savedTile=surfaceMap[y][x],savedUnderlay=tileUnderlays[key]
        const savedDiscovery=discovered[y][x],wasForaged=foragedTiles.has(key)
        try {
          const template=enemies.find(e=>e.alive&&(e.level??0)===0)
          if(!template)throw Error('Missing surface enemy in tower fixture')
          currentZ=4;map=towerLevels[3].map;USE_TILE_IMAGES=true
          turnCount=worldCycleStartTurn+DAWN_SIGHT_TURNS
          camX=x-2;camY=y-2
          surfaceMap[y][x]='forest';tileUnderlays[key]='sand';discovered[y][x]=true
          foragedTiles.delete(key)
          const e={...template,x,y,level:0,levelKind:'surface',abilities:[],
            animStart:undefined,invisibleUntilTurn:0,nightDormant:false,wallAmbushHidden:false,pendingAbility:null}
          enemies=[e]
          const draws=[]
          drawEnemyVisual=()=>draws.push('enemy')
          drawImageVisual=(px,py,visual)=>{draws.push(visual?.image==='img/tiles/forest-tree.png'?'forest':'other');return true}
          enemyHasAbility=(enemy,ability)=>ability==='fly'?e.flying:saved.enemyHasAbility(enemy,ability)
          const check=()=>{
            draws.length=0;drawTowerSurfaceMonsters(performance.now());return [...draws]
          }
          const groundRoof=check()
          currentZ=2;map=towerLevels[1].map
          const groundRoom=check()
          e.flying=true
          const flying=check()
          USE_TILE_IMAGES=false;e.flying=false
          const ascii=check()
          return {groundRoof,groundRoom,flying,ascii}
        } finally {
          currentZ=saved.currentZ;map=saved.map;enemies=saved.enemies
          camX=saved.camX;camY=saved.camY;turnCount=saved.turnCount
          USE_TILE_IMAGES=saved.useTiles
          drawEnemyVisual=saved.drawEnemyVisual;drawImageVisual=saved.drawImageVisual
          enemyHasAbility=saved.enemyHasAbility
          surfaceMap[y][x]=savedTile;discovered[y][x]=savedDiscovery
          if(wasForaged)foragedTiles.add(key)
          if(savedUnderlay===undefined)delete tileUnderlays[key]
          else tileUnderlays[key]=savedUnderlay
          render()
        }
      })()`)
      for(const order of [result.groundRoof,result.groundRoom])
        expect(order).to.deep.equal(['enemy','forest'])
      expect(result.flying).to.deep.equal(['enemy'])
      expect(result.ascii).to.deep.equal(['enemy'])
    })
  })
  for(const [name,width,height] of [['desktop',1280,800],['mobile',390,844]]) {
    it(`hides the surface rooms and changes the exterior perspective on ${name}`,()=>{
      cy.viewport(width,height);loadTower()
      cy.window().then(win=>{
        for(const tiles of [true,false]) {
          win.eval(`USE_TILE_IMAGES=${tiles};currentZ=0;map=surfaceMap;
            Object.assign(player,{x:tower.x+5,y:tower.y+16});invalidateUndergroundFov();renderScene(performance.now())`)
          expect(win.eval('towerShowsSummit()')).to.equal(true)
          expect(win.eval('undergroundTileVisible(tower.x+5,tower.y+9)')).to.equal(false)
          win.eval(`Object.assign(player,{x:tower.x+5,y:tower.y+11});invalidateUndergroundFov();renderScene(performance.now())`)
          expect(win.eval('towerShowsSummit()')).to.equal(false)
          expect(win.eval('undergroundTileVisible(tower.x+5,tower.y+9)')).to.equal(false)
          expect(win.eval('tileInspectInfo(tower.x+5,tower.y+9)')).to.equal(null)
          win.eval('openDungeonDoorAt(tower.entrance.x,tower.entrance.y);renderScene(performance.now())')
          expect(win.eval('undergroundTileVisible(tower.x+5,tower.y+9)')).to.equal(true)
          win.eval('closeDungeonDoorAt(tower.entrance.x,tower.entrance.y);renderScene(performance.now())')
          expect(win.eval('undergroundTileVisible(tower.x+5,tower.y+9)')).to.equal(false)
        }
      })
    })
    it(`renders tile and ASCII upper floors on ${name}`,()=>{
      cy.viewport(width,height);loadTower()
      cy.window().then(win=>{
        win.eval(`currentZ=4;currentCave=-1;map=towerLevels[3].map;
          undergroundDiscovered=towerLevels[3].discovered;
          Object.assign(player,towerStair(4,false));invalidateUndergroundFov();
          stopCameraAnimation();snapCameraToPlayer();render()`)
        // Every playable roof tile is visible, but chamfered void corners
        // must remain outside the tower rather than becoming visible floor.
        expect(win.eval(`(()=>{const visible=currentUndergroundFov();
          return Array.from({length:tower.size},(_,dy)=>Array.from({length:tower.size},(_,dx)=>
            visible.has(keyXY(tower.x+dx,tower.y+dy))===towerContains(tower.x+dx,tower.y+dy))).flat().every(Boolean)
        })()`)).to.equal(true)
        // The north window must not cover the inner wall junction, and the
        // east chamber must have a proper southern wall with a door.
        expect(win.eval("(()=>{const p=towerPoint(5,0);return towerLevels[0].map[p.y][p.x]})()")).to.equal('dwarvenwall')
        expect(win.eval("(()=>{const p=towerPoint(3,0);return towerLevels[0].map[p.y][p.x]})()")).to.equal('towerwindow')
        expect(win.eval("(()=>{const p=towerPoint(5,tower.size-4);return towerLevels[0].map[p.y][p.x]})()")).to.equal('dwarvenwall')
        expect(win.eval("(()=>{const p=towerPoint(6,tower.size-4);return towerLevels[0].map[p.y][p.x]})()")).to.equal('dwarvenwall')
        expect(['dwarvendoorclosed','dwarvendooropen']).to.include(win.eval("(()=>{const p=towerPoint(tower.size-3,tower.size-4);return towerLevels[0].map[p.y][p.x]})()"))
        expect(win.eval(`Array.from({length:5},(_,z)=>{
          const terrain=z===0?surfaceMap:towerLevels[z-1].map
          const stairs=[...(z<4?[towerStair(z,true)]:[]),...(z>0?[towerStair(z,false)]:[])]
          return stairs.every(p=>[-1,0,1].every(dy=>[-1,0,1].every(dx=>
            (dx===0&&dy===0)||terrain[p.y+dy]?.[p.x+dx]==='marble')))
        }).every(Boolean)`)).to.equal(true)
        expect(win.eval(`(()=>{
          const corners=[[0,0],[tower.size-1,0],[0,tower.size-1],[tower.size-1,tower.size-1]]
          return corners.every(([dx,dy])=>{const p=towerPoint(dx,dy)
            return towerLevels[3].map[p.y][p.x]===(tower.cornerCut?'towervoid':'marble')})
        })()`)).to.equal(true)
        expect(win.eval(`(()=>{const p=towerPoint(3,0);
          return terrainVisual('towerwindow',p.x,p.y)?.quarterTurns === undefined
        })()`)).to.equal(true)
        // Exercise an actual first-floor repaint followed by a surface repaint
        // while an explored sandy exterior cell is visible. Both tile and ASCII
        // must reach the player draw pass (the missing helper used to abort it).
        expect(win.eval(`(()=>{
          const old={currentZ,map,undergroundDiscovered,x:player.x,y:player.y,
            useTiles:USE_TILE_IMAGES,drawPlayerVisual,camX,camY}
          const x=tower.x-2,y=tower.y+4,key=keyXY(x,y)
          const oldTile=surfaceMap[y][x],oldUnderlay=tileUnderlays[key]
          const oldSeen=discovered[y][x]
          let playerDraws=0
          try {
            surfaceMap[y][x]='sand';delete tileUnderlays[key];discovered[y][x]=true
            drawPlayerVisual=(...args)=>{playerDraws++;return old.drawPlayerVisual(...args)}
            Object.assign(player,towerStair(1,false))
            stopCameraAnimation();snapCameraToPlayer()
            for(const tiles of [true,false]) {
              USE_TILE_IMAGES=tiles
              currentZ=1;map=towerLevels[0].map
              undergroundDiscovered=towerLevels[0].discovered
              invalidateUndergroundFov()
              renderScene(performance.now())
              currentZ=0;map=surfaceMap
              invalidateUndergroundFov()
              renderScene(performance.now())
            }
            return playerDraws===4
          } finally {
            currentZ=old.currentZ;map=old.map
            undergroundDiscovered=old.undergroundDiscovered
            Object.assign(player,{x:old.x,y:old.y})
            USE_TILE_IMAGES=old.useTiles;drawPlayerVisual=old.drawPlayerVisual
            camX=old.camX;camY=old.camY
            surfaceMap[y][x]=oldTile;discovered[y][x]=oldSeen
            if(oldUnderlay===undefined)delete tileUnderlays[key]
            else tileUnderlays[key]=oldUnderlay
            invalidateUndergroundFov()
          }
        })()`)).to.equal(true)
        for(const tiles of [true,false]) {
          win.eval(`USE_TILE_IMAGES=${tiles};renderScene(performance.now())`)
          const roundBackings=win.eval(`(()=>{
            const original=ctx.fill;let drawn=0
            const oldFill=ctx.fillStyle
            const backings=new Set([enemyBackingColor({prefix:null}),
              ...Object.keys(RENDER_STYLE.enemies.prefixArea.colors).map(prefix=>enemyBackingColor({prefix}))]
              .map(color=>{ctx.fillStyle=color;return ctx.fillStyle}))
            ctx.fillStyle=oldFill
            if(new Set(Object.keys(ENEMY_PREFIXES).map(prefix=>enemyBackingColor({prefix}))).size!==Object.keys(ENEMY_PREFIXES).length)
              throw Error('ordinary prefixes must have distinct backing colors')
            ctx.fill=function(...args){
              if(backings.has(ctx.fillStyle))drawn++
              return original.apply(this,args)
            }
            try{renderScene(performance.now());return drawn}finally{ctx.fill=original}
          })()`)
          expect(roundBackings>0,'monster backing appears only in tile mode').to.equal(tiles)
          expect(win.eval('tileInspectInfo(tower.x-1,tower.y)')).to.equal(null)
          expect(win.eval("currentMapViewKey() === 'tower:4'")).to.equal(true)
          expect(win.eval('canvas.width > 0 && canvas.height > 0')).to.equal(true)
          expect(win.eval(`(()=>{const e=enemies.find(e=>e.alive&&!e.nightDormant&&(e.level??0)===0&&!towerContains(e.x,e.y));
            e.x=tower.x-2;e.y=tower.y+4;e.invisibleUntilTurn=0;
            e.wallAmbushHidden=false;e.pendingAbility=null;discovered[e.y][e.x]=true;
            return towerSurfaceMonsterVisible(e)&&!onCurrentLevel(e)&&tileInspectInfo(e.x,e.y)===null
          })()`)).to.equal(true)
          expect(win.eval(`(()=>{const original=drawEnemyVisual,draws=[];
            drawEnemyVisual=(x,y,e)=>draws.push(e);
            try{drawTowerSurfaceMonsters(performance.now());return draws.length>0}
            finally{drawEnemyVisual=original}
          })()`)).to.equal(true)
          expect(win.eval(`(()=>{const original=ctx.fillRect,rects=[];
            ctx.fillRect=(...args)=>{if(ctx.fillStyle==='rgba(0, 0, 0, 0.5)')rects.push(args)};
            try{shadeTowerExterior();return rects.length}finally{ctx.fillRect=original}
          })()`)).to.equal(0) // summit remains bright
          win.eval('currentZ=2;map=towerLevels[1].map;undergroundDiscovered=towerLevels[1].discovered;invalidateUndergroundFov();renderScene(performance.now())')
          expect(win.eval(`(()=>{const original=ctx.fillRect,rects=[];
            ctx.fillRect=(...args)=>{if(ctx.fillStyle==='rgba(0, 0, 0, 0.5)')rects.push(args)};
            try{shadeTowerExterior();return rects.length}finally{ctx.fillRect=original}
          })()`)).to.equal(win.eval('4 + (tower.cornerCut ? 4 : 0)'))
          win.eval('currentZ=4;map=towerLevels[3].map;undergroundDiscovered=towerLevels[3].discovered;invalidateUndergroundFov()')
        }
      })
      cy.get('#game').should('be.visible').then($canvas=>{
        const rect=$canvas[0].getBoundingClientRect()
        if (width > 720) {
          // Desktop intentionally centers an oversized canvas inside a clipped
          // full-viewport stage, preserving whole, square terrain pixels.
          const stage=$canvas[0].ownerDocument.querySelector('#stage').getBoundingClientRect()
          expect(stage.left).to.be.at.least(0)
          expect(stage.right).to.be.at.most(width+1)
          expect(rect.left).to.be.at.most(stage.left+2)
          expect(rect.right).to.be.at.least(stage.right-2)
        } else {
          // Narrow windows must fit the displayed canvas inside the viewport.
          expect(rect.left).to.be.at.least(0)
          expect(rect.right).to.be.at.most(width+1)
        }
      })
    })
  }
})
