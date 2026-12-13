  function referenceCatchupCandidates(e, side, search = enemyFarSearch()) {
    const candidates = []
    const addRegion = (fraction) => {
      candidates.length = 0
      const xCut = Math.max(1, Math.floor(MAP_W * fraction))
      const yCut = Math.max(1, Math.floor(MAP_H * fraction))
      const minX = side === 'east' ? MAP_W - xCut : 0
      const maxX = side === 'west' ? xCut - 1 : MAP_W - 1
      const minY = side === 'south' ? MAP_H - yCut : 0
      const maxY = side === 'north' ? yCut - 1 : MAP_H - 1
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (side === 'east' && x < minX) continue
          if (side === 'west' && x > maxX) continue
          if (side === 'south' && y < minY) continue
          if (side === 'north' && y > maxY) continue
          if (x === e.x && y === e.y) continue
          if (!enemyFarCanTraverse(e, x, y, search)) continue
          if (search.blocked[y * MAP_W + x]) continue
          candidates.push({x, y})
        }
      }
    }
    addRegion(0.25)
    if (!candidates.length) addRegion(0.5)
    return candidates
  }

// Reference implementation deliberately preserves the pre-optimization search.
function referencePath(e, targetX, targetY, avoidVillage = false) {
  const start = e.y * MAP_W + e.x, target = targetY * MAP_W + targetX
  const prev = new Int32Array(MAP_W * MAP_H)
  prev.fill(-1)
  prev[start] = start
  const queue = [start]
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]
    if (cur === target) break
    const cx = cur % MAP_W, cy = Math.floor(cur / MAP_W)
    for (const [dx, dy] of DIRS8) {
      const nx = cx + dx, ny = cy + dy, ni = ny * MAP_W + nx
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H || prev[ni] !== -1) continue
      if (DungeonHazards.isCrusherTrigger(nx, ny) || !enemyCanPathThrough(e, nx, ny)) continue
      if (avoidVillage) {
        const a = enemyFarVillageDistance(cx, cy), b = enemyFarVillageDistance(nx, ny)
        if (b <= ENEMY_FAR_VILLAGE_AVOID_RADIUS && (a > ENEMY_FAR_VILLAGE_AVOID_RADIUS || b < a)) continue
      }
      if ((nx !== targetX || ny !== targetY) && occupied.has(keyXY(nx, ny))) continue
      if (nx === player.x && ny === player.y) continue
      prev[ni] = cur
      queue.push(ni)
    }
  }
  if (prev[target] === -1) return null
  const path = []
  for (let cur = target; cur !== start; cur = prev[cur])
    path.push({x: cur % MAP_W, y: Math.floor(cur / MAP_W)})
  return path.reverse()
}

describe('Turn and idle rendering performance regressions', () => {
  beforeEach(() => {
    cy.visit('/')
    // These checks arrange their own actors/terrain; random world generation
    // is unrelated and a failed beforeEach would skip the remaining suite.
    cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.__performanceSave = save
      win.eval('loadGameFromObject(window.__performanceSave,{isReplayInit:true});closeRaceSelect()')
      delete win.__performanceSave
    }))
    cy.get('#raceOverlay').should('not.have.class', 'show')
  })

  it('preserves BFS tie breaks, flying, village avoidance and live occupancy/terrain', () => {
    cy.window().then(win => {
      win.eval(`window.referencePath = ${referencePath.toString()}`)
      const result = win.eval(`(() => {
        const saved = {map, occupied, spawnPoint}
        try {
          map = Array.from({length: MAP_H}, () => Array(MAP_W).fill('mountain'))
          for (let y = 10; y <= 30; y++)
            for (let x = 10; x <= 30; x++) map[y][x] = (x === 18 && y !== 25) ? 'water' : 'grass'
          occupied = new Set(['16,16', '17,17', '24,24'])
          spawnPoint = {x: 12, y: 12}
          const results = []
          for (const fly of [false, true]) for (const avoid of [false, true]) {
            const e = {x: 14, y: 14, abilities: fly ? ['fly'] : []}
            for (const target of [[24,24], [15,15], [14,14], [35,35]])
              results.push(JSON.stringify(enemyBuildFarPath(e, ...target, avoid)) ===
                JSON.stringify(referencePath(e, ...target, avoid)))
          }
          const e = {x: 14, y: 14}
          const before = enemyBuildFarPath(e, 24, 24)
          const step = before[0]
          occupied.add(keyXY(step.x, step.y))
          const after = enemyBuildFarPath(e, 24, 24)
          results.push(JSON.stringify(before) !== JSON.stringify(after))
          results.push(JSON.stringify(after) === JSON.stringify(referencePath(e, 24, 24)))
          occupied.clear()
          map[step.y][step.x] = 'mountain'
          results.push(JSON.stringify(enemyBuildFarPath(e, 24, 24)) === JSON.stringify(referencePath(e, 24, 24)))
          const buffer = enemyFarBuffers.prev
          enemyBuildFarPath(e, 15, 15)
          results.push(buffer === enemyFarBuffers.prev)
          return results
        } finally { ({map, occupied, spawnPoint} = saved); render() }
      })()`)
      expect(result.every(Boolean)).to.equal(true)
    })
  })

  it('indexes stove blockers per search without retaining stale props or consuming RNG', () => {
    cy.window().then(win => {
      win.eval(`window.referencePath = ${referencePath.toString()}`)
      const result = win.eval(`(() => {
        const saved = {map, groundItems, occupied, spawnPoint, currentZ}
        try {
          currentZ=0
          map=Array.from({length:MAP_H},()=>Array(MAP_W).fill('grass'))
          occupied=new Set();spawnPoint={x:1,y:1}
          groundItems=Array.from({length:500},(_,i)=>({kind:'skeleton',x:i%MAP_W,y:5,level:0}))
          const stove={kind:'dwarvenstove',x:31,y:30,level:0}
          groundItems.push(stove)
          const e={x:30,y:30}, before=rngState
          const results=[]
          for(const move of [false,true]) {
            if(move)stove.x=32
            results.push(JSON.stringify(enemyBuildFarPath(e,34,30))===JSON.stringify(referencePath(e,34,30)))
            results.push(!isWalkable(stove.x,stove.y) && pathingSolidPropTiles===null)
          }
          groundItems.pop()
          results.push(enemyBuildFarPath(e,34,30).length===4 && isWalkable(32,30))
          try {withPathingStoves(()=>{throw Error('test')})} catch {}
          results.push(pathingSolidPropTiles===null && rngState===before)
          return results.every(Boolean)
        } finally {({map,groundItems,occupied,spawnPoint,currentZ}=saved)}
      })()`)
      expect(result).to.equal(true)
    })
  })

  it('shares surface terrain checks across movement profiles without changing paths', () => {
    cy.window().then(win => {
      win.eval(`window.referencePath = ${referencePath.toString()}`)
      expect(win.eval(`(() => {
        const saved={map,groundItems,occupied,spawnPoint,currentZ,turnSurfaceTraversal}
        try {
          currentZ=0;spawnPoint={x:1,y:1};occupied=new Set()
          map=Array.from({length:MAP_H},()=>Array(MAP_W).fill('mountain'))
          for(let y=25;y<38;y++)for(let x=25;x<38;x++)map[y][x]='grass'
          map[30][31]='water';map[31][31]='boulder';map[29][31]='dwarvendoorclosed'
          groundItems=[{kind:'dwarvenstove',x:32,y:30,level:0}]
          turnSurfaceTraversal=new Map()
          const before=rngState
          for(const abilities of [[],['swim'],['fly'],['ethereal']])
            for(const humanoid of [false,true])for(const sleeping of [false,true]) {
              const e={x:30,y:30,abilities,humanoid,sleeping}
              const fast=enemyBuildFarPath(e,35,30)
              if(JSON.stringify(fast)!==JSON.stringify(referencePath(e,35,30)))return false
            }
          map[30][31]='grass';groundItems[0].x=33
          const e={x:30,y:30,abilities:[]}
          return JSON.stringify(enemyBuildFarPath(e,35,30))===JSON.stringify(referencePath(e,35,30)) && rngState===before
        } finally {({map,groundItems,occupied,spawnPoint,currentZ,turnSurfaceTraversal}=saved)}
      })()`)).to.equal(true)
    })
  })

  it('indexes player route blockers only for the current search and rejects occupied destinations', () => {
    cy.window().then(win => {
      expect(win.eval(`(() => {
        const saved={map,groundItems,occupied,npcs,currentZ,x:player.x,y:player.y,god:player.godMode}
        try {
          currentZ=0;player.x=30;player.y=30;player.godMode=false
          map=Array.from({length:MAP_H},()=>Array(MAP_W).fill('mountain'))
          for(let x=30;x<=34;x++)map[30][x]='grass'
          map[29][31]='grass'
          const stove={kind:'dwarvenstove',x:31,y:30,level:0}
          groundItems=[...Array.from({length:500},(_,i)=>({kind:'skeleton',x:i%MAP_W,y:5,level:0})),stove]
          occupied=new Set();npcs=[]
          const before=rngState
          const first=findPlayerPath(34,30)
          if(first?.length!==4 || first[0].x!==31 || first[0].y!==29 || pathingSolidPropTiles!==null)return false
          stove.level=-1
          // Other floors must not contribute blockers. A live NPC must.
          npcs=[{x:31,y:29}]
          const second=findPlayerPath(34,30)
          if(second?.length!==4 || second[0].y!==30)return false
          occupied.add(keyXY(31,30))
          if(findPlayerPath(34,30)!==null)return false
          occupied.clear();occupied.add(keyXY(34,30))
          if(findPlayerPath(34,30)!==null)return false
          occupied.clear()
          if(findPlayerPath(34,30)?.length!==4)return false
          stove.level=0
          if(findPlayerPath(34,30)!==null || isWalkableForPlayer(31,30))return false
          return pathingSolidPropTiles===null && rngState===before
        } finally {
          ({map,groundItems,occupied,npcs,currentZ}=saved)
          player.x=saved.x;player.y=saved.y;player.godMode=saved.god
        }
      })()`)).to.equal(true)
    })
  })

  it('keeps recent terrain blends and releases evicted canvas backing stores', () => {
    cy.window().then(win => {
      expect(win.eval(`(() => {
        const cache=new Map(), limit=surfaceBlendCacheLimit()
        const make=()=>{const c=document.createElement('canvas');c.width=c.height=2;return c}
        try {
          const hot=make(), oldest=make()
          rememberSurfaceBlend(cache,'hot',hot)
          rememberSurfaceBlend(cache,'oldest',oldest)
          for(let i=2;i<limit;i++)rememberSurfaceBlend(cache,i,make())
          if(getSurfaceBlend(cache,'hot')!==hot)return false
          rememberSurfaceBlend(cache,'new',make())
          if(cache.size!==limit || !cache.has('hot') || cache.has('oldest') || oldest.width!==0 || hot.width!==2)return false
          clearSurfaceBlendCache(cache)
          return cache.size===0 && hot.width===0
        } finally {clearSurfaceBlendCache(cache)}
      })()`)).to.equal(true)
    })
  })

  it('reuses light lists only inside a frame and skips status rebuilds on animation frames', () => {
    cy.window().then(win => {
      expect(win.eval(`(() => {
        const saved={renderScene,updatePlayerStatuses,lightSources:Mining.lightSources}
        let lists=0,statuses=0
        try {
          updatePlayerStatuses=()=>statuses++
          Mining.lightSources=()=>{lists++;return []}
          renderScene=()=>{renderLightSources();renderLightSources();renderLightSources()}
          render(100);render(120)
          if(lists!==2 || statuses!==0)return false
          render()
          return lists===3 && statuses===1 && frameMiningLightSources===null
        } finally {renderScene=saved.renderScene;updatePlayerStatuses=saved.updatePlayerStatuses;Mining.lightSources=saved.lightSources}
      })()`)).to.equal(true)
    })
  })

  it('refreshes render indexes after moves, deaths, pickups and floor changes', () => {
    cy.window().then(win => {
      expect(win.eval(`(() => {
        const saved={renderScene,updatePlayerStatuses,enemies,groundItems,caveDecorations,currentZ}
        try {
          updatePlayerStatuses=()=>{}
          currentZ=0
          const e={x:30,y:30,level:0,alive:true}, g={x:30,y:30,level:0,kind:'goldcoin'}
          enemies=[e,{x:30,y:30,level:-1,alive:true}];groundItems=[g];caveDecorations=[]
          let ok=true,phase=0
          renderScene=()=>{
            const list=renderLevelObjects('enemies')
            ok=ok && list===renderLevelObjects('enemies') && list.length===1
            if(phase===0)ok=ok && renderEnemiesAt(30,30)[0]===e && renderLevelObjects('ground')[0]===g
            if(phase===1)ok=ok && renderEnemiesAt(30,30).length===0 && renderEnemiesAt(31,30)[0]===e && !e.alive && renderLevelObjects('ground').length===0
            if(phase===2)ok=ok && renderEnemiesAt(30,30)[0]===enemies[1]
          }
          render(100);e.x=31;e.alive=false;groundItems.splice(0,1);phase=1
          render(120);currentZ=-1;phase=2;render(140)
          return ok && frameObjects===null
        } finally {({renderScene,updatePlayerStatuses,enemies,groundItems,caveDecorations,currentZ}=saved)}
      })()`)).to.equal(true)
    })
  })

  it('reuses nearby, animated and telegraph candidates while preserving order and floor identity', () => {
    cy.window().then(win => {
      expect(win.eval(`(() => {
        const saved={enemies,groundItems,caveDecorations,currentZ,map,camX,camY,frameObjects,onCurrentLevel,
          drawRuptureCracks,undergroundTileVisible,ruptureTiles:ArtifactSpirits.ruptureTiles}
        let checks=0
        try {
          currentZ=0;camX=10.5;camY=10.5
          const make=(x,y,extra={})=>({x,y,level:0,alive:true,...extra})
          const nearby=make(10,10), otherDepth=make(10,10,{level:-1})
          const distant=make(200,200), warning=make(200,201,{pendingAbility:{type:'rupture',tiles:[{x:11,y:11}]}})
          const moved=make(200,202,{animStart:0}), rushing=make(200,203,{chargeAnim:{}})
          const lunge=make(200,204,{attackVisualQueue:[1]}), haste=make(200,205,{hasteAnim:{}})
          const wrongKind=make(10,10,{levelKind:'crypt2'})
          const edge=make(9,9), farGround=make(200,200), nearGround=make(11,11)
          const deadWarning=make(11,11,{alive:false,pendingAbility:{type:'rupture'}})
          enemies=[distant,warning,otherDepth,moved,nearby,rushing,wrongKind,edge,lunge,haste,deadWarning]
          groundItems=[farGround,nearGround,otherDepth]
          caveDecorations=[nearby,distant]
          onCurrentLevel=e=>{checks++;return saved.onCurrentLevel(e)}
          frameObjects={}
          const groups=renderEnemyGroups()
          const same=(a,b)=>a.length===b.length&&a.every((e,i)=>e===b[i])
          if(!same(groups.nearby,[nearby,edge,deadWarning]) ||
            !same(groups.animatedOrNearby,[moved,nearby,rushing,edge,lunge,haste,deadWarning]) ||
            !same(groups.pending,[warning]))return false
          if(renderEnemyGroups()!==groups || groups!==renderEnemyGroups() ||
            !same(renderEnemiesAt(10,10),[nearby]) || checks!==enemies.length)return false
          const cracks=[]
          ArtifactSpirits.ruptureTiles=()=>[]
          undergroundTileVisible=()=>true
          drawRuptureCracks=(x,y)=>cracks.push([x,y])
          drawEnemyTelegraphWarnings(null)
          drawEnemyTelegraphWarnings(null,true)
          if(cracks.length!==1 || cracks[0][0]!==Math.round(.5*TILE_PX) ||
            cracks[0][1]!==Math.round(.5*TILE_PX) || checks!==enemies.length)return false
          const ground=renderViewportObjects('ground')
          if(!same(ground,[nearGround]) || ground!==renderViewportObjects('ground') ||
            !same(renderViewportObjects('decorations'),[nearby]))return false
          distant.x=11;distant.y=11; warning.pendingAbility=null; groundItems.splice(1,1)
          frameObjects={}
          if(!renderEnemyGroups().nearby.includes(distant) || renderEnemyGroups().pending.length ||
            renderViewportObjects('ground').length)return false
          currentZ=-1;frameObjects={}
          return same(renderEnemyGroups().nearby,[otherDepth])
        } finally {
          ({enemies,groundItems,caveDecorations,currentZ,map,camX,camY,frameObjects,onCurrentLevel,
            drawRuptureCracks,undergroundTileVisible}=saved)
          ArtifactSpirits.ruptureTiles=saved.ruptureTiles
        }
      })()`)).to.equal(true)
    })
  })

  it('uses independent frame indexes in a remote view and restores the main camera', () => {
    cy.window().then(win => {
      expect(win.eval(`(() => {
        const saved={renderScene,frameObjects,frameMiningLightSources,camX,camY,canvas}
        try {
          camX=10;camY=10;frameObjects={};frameMiningLightSources=[]
          const main=frameObjects,lights=frameMiningLightSources,mainCanvas=canvas
          const mainGroups=renderEnemyGroups()
          let isolated=false
          renderScene=(now,cells,vision)=>{
            camX=vision.x;camY=vision.y
            isolated=frameObjects!==main && renderEnemyGroups()!==mainGroups &&
              frameMiningLightSources===null && canvas!==mainCanvas
          }
          renderFarsightView({x:50,y:50,size:8})
          return isolated && frameObjects===main && frameMiningLightSources===lights &&
            renderEnemyGroups()===mainGroups && camX===10 && camY===10 && canvas===mainCanvas
        } finally {({renderScene,frameObjects,frameMiningLightSources,camX,camY,canvas}=saved)}
      })()`)).to.equal(true)
    })
  })

  it('indexes excavation clues and removed floor cells without changing first-match or discovery rules', () => {
    cy.window().then(win => {
      expect(win.eval(`(() => {
        const saved={frameObjects,currentZ}
        try {
          currentZ=0
          const first={x:player.x,y:player.y,kind:'embedded',threshold:0}
          const duplicate={...first,kind:'wall',threshold:99999}
          const removed={...first,kind:'wall',removed:true}
          const exposed={x:player.x+1,y:player.y,kind:'exposed',removed:true}
          const level={mineExcavations:[removed,first,duplicate,exposed]}
          const xy=[[first.x,first.y],[exposed.x,exposed.y],[first.x+2,first.y]]
          const matches=()=>xy.every(([x,y])=>renderMineClue(level,x,y)===Mining.clue(level,x,y) &&
            renderMineExcavatedAt(level,x,y)===Mining.excavatedAt(level,x,y))
          frameObjects={}
          if(!matches() || renderMineClue(level,first.x,first.y)!==first ||
             !renderMineExcavatedAt(level,first.x,first.y) || renderMineExcavatedAt(level,exposed.x,exposed.y))return false
          const index=renderExcavationIndex(level)
          if(index!==renderExcavationIndex(level))return false
          first.removed=true;frameObjects={}
          if(!matches() || renderMineClue(level,first.x,first.y)!==null || renderExcavationIndex(level)===index)return false
          frameObjects=null
          return matches()
        } finally {({frameObjects,currentZ}=saved)}
      })()`)).to.equal(true)
    })
  })

  it('updates adjacent-floor blockers in actor order while preserving trap avoidance', () => {
    cy.window().then(win => {
      expect(win.eval(`(() => {
        const saved={surfaceMap,enemies,npcs,currentZ,tower,grasslandTrees,chance,randInt,px:player.x,py:player.y}
        try {
          currentZ=-1;player.x=11;player.y=20;tower=null;grasslandTrees=new Set()
          surfaceMap=Array.from({length:MAP_H},()=>Array(MAP_W).fill('mountain'))
          for(let x=10;x<=12;x++)surfaceMap[20][x]='grass'
          chance=()=>true;randInt=min=>min;npcs=[]
          const actor=x=>({x,y:20,level:0,alive:true,wander:'roam',abilities:[]})
          enemies=[actor(11),actor(10)]
          wanderAdjacentLevelEnemies()
          if(enemies[0].x!==12 || enemies[1].x!==11)return false
          enemies=[actor(11),actor(10),actor(11)]
          wanderAdjacentLevelEnemies()
          if(enemies[0].x!==12 || enemies[1].x!==10 || enemies[2].x!==11)return false
          enemies=[actor(11),actor(10)];npcs=[{x:12,y:20}]
          wanderAdjacentLevelEnemies()
          if(enemies[0].x!==11 || enemies[1].x!==10)return false
          npcs=[];surfaceMap[20][12]='dwarvenspikes'
          wanderAdjacentLevelEnemies()
          if(enemies[0].x!==11 || enemies[1].x!==10)return false
          enemies[0].abilities=['fly']
          wanderAdjacentLevelEnemies()
          return enemies[0].x===12 && enemies[1].x===11
        } finally {
          ({surfaceMap,enemies,npcs,currentZ,tower,grasslandTrees,chance,randInt}=saved)
          player.x=saved.px;player.y=saved.py
        }
      })()`)).to.equal(true)
    })
  })

  it('caches catch-up candidates without changing order, sanctuary rules or live occupancy', () => {
    cy.window().then(win => {
      win.eval(`window.referenceCatchupCandidates = ${referenceCatchupCandidates.toString()}`)
      expect(win.eval(`(() => {
        const saved={currentZ,map,surfaceFarCatchupTerrain,occupied,enemyFarCanTraverse}
        try {
          currentZ=0;map=surfaceMap;occupied=new Set()
          surfaceFarCatchupTerrain=prepareSurfaceFarCatchupTerrain()
          const before=rngState
          for(const abilities of [[],['swim'],['fly'],['ethereal']])
            for(const inside of [false,true])for(const side of ['west','east','north','south']) {
              const e={x:inside?spawnPoint.x:0,y:inside?spawnPoint.y:0,level:0,abilities}
              const actual=enemyFarTargetCandidates(e,side)
              const expected=referenceCatchupCandidates(e,side)
              if(JSON.stringify(actual)!==JSON.stringify(expected))return false
              if(actual.length) {
                const p=actual[0],key=keyXY(p.x,p.y)
                occupied.add(key)
                if(JSON.stringify(enemyFarTargetCandidates(e,side))!==JSON.stringify(referenceCatchupCandidates(e,side)))return false
                occupied.delete(key)
              }
            }
          const e={x:0,y:0,level:0,abilities:[]}
          enemyFarTargetCandidates(e,'east')
          let calls=0
          enemyFarCanTraverse=(...args)=>{calls++;return saved.enemyFarCanTraverse(...args)}
          enemyFarTargetCandidates(e,'east')
          return calls===0 && rngState===before
        } finally {({currentZ,map,surfaceFarCatchupTerrain,occupied,enemyFarCanTraverse}=saved)}
      })()`)).to.equal(true)
    })
  })

  it('retains candidate/RNG order while reusing exhausted searches', () => {
    cy.window().then(win => {
      win.eval(`window.referencePath = ${referencePath.toString()}`)
      const result = win.eval(`(() => {
        const saved = {map, occupied, randInt, enemyBuildFarPath, enemyCanTraverse, spawnPoint}
        try {
          map = Array.from({length: MAP_H}, () => Array(MAP_W).fill('grass'))
          const x = MAP_W >> 1, y = MAP_H >> 1
          for (const [dx, dy] of DIRS8) map[y + dy][x + dx] = 'mountain'
          occupied = new Set()
          spawnPoint = {x: 1, y: 1}
          let rolls = 0, calls = 0
          randInt = (min, max) => min + ((++rolls * 17) % (max - min + 1))
          enemyCanTraverse = (...args) => { calls++; return saved.enemyCanTraverse(...args) }
          const optimized = {x, y}
          const ok = enemyChooseFarTarget(optimized)
          const fastRolls = rolls, fastCalls = calls
          rolls = 0; calls = 0
          enemyBuildFarPath = referencePath
          const legacy = {x, y}
          const oldOk = enemyChooseFarTarget(legacy)
          const same = ok === oldOk && rolls === fastRolls && JSON.stringify(optimized) === JSON.stringify(legacy)
          const fewer = fastCalls < calls
          // A reachable candidate after an exhausted search must reconstruct the
          // same predecessor chain, not merely be labelled reachable.
          enemyBuildFarPath = saved.enemyBuildFarPath
          map[y][x + 1] = 'grass'
          const search = enemyFarSearch()
          enemyBuildFarPath({x,y}, x - 1, y, false, search)
          const route = enemyBuildFarPath({x,y}, x + 1, y, false, search)
          return {same, fewer, route: JSON.stringify(route) === JSON.stringify(referencePath({x,y}, x + 1, y))}
        } finally {
          ({map, occupied, randInt, enemyBuildFarPath, enemyCanTraverse, spawnPoint} = saved)
          render()
        }
      })()`)
      expect(result).to.deep.equal({same: true, fewer: true, route: true})
    })
  })

  it('yields after the final movement frame and keeps the input lock until queued work', () => {
    cy.window().then(win => {
      const result = win.eval(`(() => {
        const saved = {render, flushPendingMove, animationsPending, cameraAnimating, moveAnim,
          animLoopFrame, pendingMoveTask, requestAnimationFrame, setTimeout}
        let frame, task, flushes = 0
        try {
          requestAnimationFrame = callback => { frame = callback; return 123 }
          setTimeout = callback => { task = callback; return 456 }
          render = () => { moveAnim = null }
          animationsPending = () => false
          flushPendingMove = () => { flushes++ }
          cameraAnimating = true
          moveAnim = {}
          animLoopFrame = null
          pendingMoveTask = null
          runAnimationLoop()
          frame(100)
          const before = flushes === 0 && cameraAnimating && animLoopFrame === null
          task()
          const after = flushes === 1 && !cameraAnimating && pendingMoveTask === null
          cameraAnimating = true
          runAnimationLoop()
          frame(200)
          stopCameraAnimation()
          task()
          return {before, after, cancelled: flushes === 1 && !cameraAnimating}
        } finally {
          ({render, flushPendingMove, animationsPending, cameraAnimating, moveAnim,
            animLoopFrame, pendingMoveTask, requestAnimationFrame, setTimeout} = saved)
        }
      })()`)
      expect(result).to.deep.equal({before: true, after: true, cancelled: true})
    })
  })

  it('executes buffered input and automatic paths once in order', () => {
    cy.window().then(win => win.eval(`(async () => {
      enemies = []
      npcs = []
      groundItems = []
      occupied = new Set()
      for (let y = player.y - 2; y <= player.y + 2; y++)
        for (let x = player.x - 2; x <= player.x + 5; x++) map[y][x] = 'grass'
      const startX = player.x, startY = player.y
      const settle = async () => {
        while (cameraAnimating || pendingMoveTask !== null)
          await new Promise(resolve => setTimeout(resolve, 10))
      }
      await tryMove(1, 0)
      await tryMove(1, 0)
      await settle()
      if (player.x !== startX + 2 || player.y !== startY || pendingMove)
        throw new Error('Buffered movement was lost or duplicated')
      autoPath = [{x: startX + 3, y: startY}, {x: startX + 4, y: startY}]
      flushPendingMove()
      await settle()
      if (player.x !== startX + 4 || player.y !== startY || autoPath?.length)
        throw new Error('Automatic path was lost or duplicated')
    })()`))
  })

  it('clears graphics locks and caches on context loss without consuming a turn', () => {
    cy.window().then(async win => {
      const result = await win.eval(`(async () => {
        enemies = []; npcs = []; groundItems = []; occupied = new Set()
        for (let y=player.y-2;y<=player.y+2;y++)
          for (let x=player.x-2;x<=player.x+2;x++) map[y][x]='grass'
        const start = {x:player.x,y:player.y,turn:turnCount,rng:rngState}
        const cache = new Map()
        const sprite = rememberSpriteCanvas(cache,'test',document.createElement('canvas'))
        cameraAnimating = true
        moveAnim = {}
        pendingMove = {dx:1,dy:0}
        autoPath = [{x:player.x+1,y:player.y}]
        canvas.dispatchEvent(new Event('contextlost'))
        const blocked = gameCanvasLost && !cameraAnimating && !moveAnim && !pendingMove &&
          !autoPath?.length && !sprite.width && !cache.size &&
          !document.getElementById('graphicsRecoveryNotice').hidden
        const moveBlocked = await tryMove(1,0) === false
        canvas.dispatchEvent(new Event('contextrestored'))
        const restored = !gameCanvasLost && document.getElementById('graphicsRecoveryNotice').hidden
        const unchanged = player.x===start.x && player.y===start.y &&
          turnCount===start.turn && rngState===start.rng
        await tryMove(1,0)
        return {blocked,moveBlocked,restored,unchanged,moved:player.x===start.x+1 && player.y===start.y}
      })()`)
      expect(result).to.deep.equal({blocked:true,moveBlocked:true,restored:true,unchanged:true,moved:true})
    })
  })

  it('evicts least-recently-used sprite canvases within the mobile budget', () => {
    cy.window().then(win => {
      const result = win.eval(`(() => {
        releaseRasterCaches()
        const cache = new Map()
        for (let i=0;i<MOBILE_SPRITE_CACHE_ENTRIES+1;i++) {
          const sprite = document.createElement('canvas')
          sprite.width = sprite.height = 16
          rememberSpriteCanvas(cache,i,sprite)
        }
        const oldest = cache.get(1)
        cachedSpriteCanvas(cache,0)
        trimSpriteCanvases(true)
        const valid = cache.has(0) && !cache.has(1) && !oldest.width &&
          spriteCanvasEntries.size<=MOBILE_SPRITE_CACHE_ENTRIES &&
          spriteCanvasBytes<=MOBILE_SPRITE_CACHE_BYTES
        releaseRasterCaches()
        return valid && !cache.size && !spriteCanvasBytes
      })()`)
      expect(result).to.equal(true)
    })
  })

  it('does not draw the hidden side minimap and refreshes it when shown', () => {
    cy.window().then(win => {
      const result = win.eval(`(() => {
        const saved = {renderMinimapCanvas, mapOpen, minimapDirty}
        const display = sideMini.style.display
        const calls = []
        try {
          renderMinimapCanvas = context => calls.push(context === sideCtx ? 'side' : 'world')
          mapOpen = false
          minimapDirty = true
          sideMini.style.display = 'none'
          renderMinimap()
          const hidden = calls.length === 0 && minimapDirty
          mapOpen = true
          renderMinimap()
          const world = calls.join() === 'world' && minimapDirty
          mapOpen = false
          sideMini.style.display = display
          renderMinimap()
          return {hidden, world, shown: calls.join() === 'world,side' && !minimapDirty}
        } finally {
          sideMini.style.display = display;
          ({renderMinimapCanvas, mapOpen, minimapDirty} = saved)
          render()
        }
      })()`)
      expect(result).to.deep.equal({hidden: true, world: true, shown: true})
    })
  })

  for (const width of [1280, 390]) it(`repaints idle water identically to a full frame at ${width}px, including overlapping layers`, () => {
    cy.viewport(width, width === 390 ? 844 : 720)
    cy.window().then(win => {
      const result = win.eval(`(() => {
        const saved = {map, currentZ, enemies, npcs, groundItems, grasslandTrees,
          moveAnim, cameraAnimating, attackAnim, deathTransition, fxAnims, damageAnims, terrainVisual}
        try {
          currentZ = 0
          moveAnim = null; cameraAnimating = false; attackAnim = null; deathTransition = null
          fxAnims = []; damageAnims = []; enemies = []; npcs = []
          grasslandTrees = new Set()
          map = Array.from({length: MAP_H}, () => Array(MAP_W).fill('grass'))
          map[player.y][player.x] = 'water'
          map[player.y][player.x + 1] = 'water'
          map[player.y - 1][player.x] = 'forest'
          groundItems = [{kind:'skeleton', x:player.x+1, y:player.y, level:0}]
          let calls = 0
          terrainVisual = (...args) => { calls++; return saved.terrainVisual(...args) }
          render(0)
          const original = ctx.getImageData(0,0,canvas.width,canvas.height).data
          calls = 0
          renderAmbientTerrain(240)
          const partialCalls = calls
          const partial = ctx.getImageData(0,0,canvas.width,canvas.height).data
          calls = 0
          render(240)
          const fullCalls = calls
          const full = ctx.getImageData(0,0,canvas.width,canvas.height).data
          return {equal: partial.every((v,i) => v === full[i]),
            changed: original.some((v,i) => v !== full[i]), fewer: partialCalls < fullCalls}
        } finally {
          ({map, currentZ, enemies, npcs, groundItems, grasslandTrees,
            moveAnim, cameraAnimating, attackAnim, deathTransition, fxAnims, damageAnims, terrainVisual} = saved)
          render()
        }
      })()`)
      expect(result).to.deep.equal({equal: true, changed: true, fewer: true})
    })
  })
})

