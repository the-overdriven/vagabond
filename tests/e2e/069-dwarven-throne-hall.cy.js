describe('Guaranteed Dwarven Throne Hall geometry', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.get('#raceOverlay .panelbox').should('be.visible')
    cy.get('#loadingOverlay').should('not.be.visible')
    // Each case below generates and validates its own fixed-seed world.
    cy.window().should(win => expect(win.eval('!!BASE_MAP_CONFIG.world?.defaultSize')).to.equal(true))
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.__throneBootstrapSave=save
      win.eval(`loadGameFromObject(window.__throneBootstrapSave,{isReplayInit:true})`)
      delete win.__throneBootstrapSave
      win.eval(`raceOpen=false;document.getElementById('raceOverlay').classList.remove('show')`)
    }))
  })

  for (const seed of [610061, 610062, 610063]) {
    it(`reserves an intact optional throne hall, separate artifact, and legal mine route with seed ${seed}`, () => {
      cy.window().then(win => win.eval(`(async () => {
        const check = (ok, message) => { if (!ok) throw new Error(message) }
        applyWorldTraits([])
        WORLD_SEED = ${seed}
        rngState = WORLD_SEED
        currentZ = 0
        currentCave = -1
        map = surfaceMap
        replayRecording = false
        replayPlaying = false
        await generateNewWorld()

        const ruins = deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins')
        check(ruins.length >= 4 && ruins.length <= 6, 'supported total ruins floor count')
        ruins.slice(0, -1).forEach(level => {
          check(!(level.landmarks || []).length, 'no landmark outside the final Ruins floor')
        })
        const final = ruins.at(-1)
        const halls = final.landmarks || []
        check(halls.length === 1, 'one guaranteed landmark on the last floor')
        const hall = halls[0]
        check(hall.id.endsWith(':throneHall') && hall.recipeRevision === 3, 'stable landmark identity')
        check(hall.type === 'throneHall', 'correct landmark recipe')
        const room = final.rooms.find(candidate => candidate.id === hall.roomId)
        check(!!room && room.landmark === 'throneHall' && room.archetype === 'Throne Hall', 'dedicated hall room')
        check(!room.onMainRoute && room.optional, 'throne hall is optional')
        check(!final.roomGraph.mainRoute.includes(room.id) && final.roomGraph.exitRoomId !== room.id,
          'throne hall is outside the mandatory route to the mines')
        const validSize = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.landmarks.throneHall.interiorSizes
          .some(([w,l]) => Math.min(room.w-2,room.h-2) === w && Math.max(room.w-2,room.h-2) === l)
        check(validSize && hall.facing === room.facing, 'layout dimensions and facing')
        const columns = dwarvenRoomInterior(room).filter(p => final.map[p.y]?.[p.x] === 'dwarvenstatue')
        check(columns.length === 6, 'three symmetrical pairs of indoor columns')
        check(final.map[hall.thronePosition.y]?.[hall.thronePosition.x] === 'dwarventhrone',
          'stone throne occupies landmark anchor')
        check(final.map.flat().filter(tile => tile === 'dwarventhrone').length === 1,
          'there is exactly one throne')
        check(final.map.flat().filter(tile => tile === 'dwarvendais').length === 8,
          'eight walkable dais cells surround the throne')
        check(!TILE.dwarventhrone.walk && !TILE.dwarventhrone.projectileBlock &&
          !TILE.dwarventhrone.blocksSight && TILE.dwarvendais.walk,
          'throne collision does not create unexpected sight or projectile cover')
        check(tileUnderlays[chainZForDepth(deepLevels.indexOf(deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').at(-1))+2) + ':' + keyXY(hall.thronePosition.x,hall.thronePosition.y)] === 'dwarvendais',
          'throne sits transparently on actual dais floor')
        const ports = hall.entrance
        check(hall.entrance.length === 2 && !('onward' in hall) && room.doorways.length === 1,
          'exactly one double-leaf throne-room entrance')
        check(room.optional && !room.onMainRoute && room.connectionCount === 1,
          'throne hall is a one-connection optional room')
        check(final.roomGraph.branches.some(branch => branch.roomId === room.id),
          'throne hall is registered as a side branch')
        const portKeys = new Set(ports.map(p => keyXY(p.x,p.y)))
        for (let y=room.y;y<room.y+room.h;y++) for (let x=room.x;x<room.x+room.w;x++) {
          const edge = x===room.x || x===room.x+room.w-1 || y===room.y || y===room.y+room.h-1
          if (edge && !portKeys.has(keyXY(x,y)))
            check(final.map[y]?.[x] === 'dwarvenwall', 'no accidental hall wall breach')
        }
        const [entrance, exit] = final.caves[0].entrances
        const reaches = dungeonWalkDistancesWithDoorTraversal(final.map, entrance)
        check(reaches.has(keyXY(exit.x,exit.y)) && reaches.has(keyXY(room.cx,room.cy)),
          'mine exit and optional throne hall are both reachable')
        const blocked = dungeonWalkDistancesWithDoorTraversal(final.map, entrance, portKeys)
        check(blocked.has(keyXY(exit.x,exit.y)) && !blocked.has(keyXY(room.cx,room.cy)),
          'blocking throne entrance isolates only the throne, not the mine exit')
        check(final.vaults.filter(v => v.artifactReserved).length === 1, 'preserves optional artifact vault')
        check(final.vaults.length >= 1 && final.vaults.length <= 2,
          'throne hall replaces the extra compulsory defensive vault')
        const z = chainZForDepth(deepLevels.indexOf(deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').at(-1))+2)
        const guards = enemies.filter(enemy => enemy.alive && enemy.level === z && enemy.dungeonRoomId === room.id)
        check(guards.filter(enemy => ['frontline','group','backline'].includes(enemy.dungeonRole)).length >= 2,
          'throne hall contains at least two defensive creatures from the existing budget')
        check(guards.some(enemy => enemy.dungeonRole === 'frontline') &&
          guards.some(enemy => enemy.dungeonRole === 'group'), 'frontline and supporting guards defend the hall')
        check(guards.every(enemy => !enemy.dungeonVaultId), 'no hall guard is tagged as belonging to artifact vault')
        const royalGuards = guards.filter(enemy => enemy.dungeonRole === 'royalGuard')
        check(royalGuards.length >= 2 && royalGuards.length <= 3 &&
          royalGuards.every(enemy => enemy.tier === 4), 'additional tier-4 royal defenders')
        // Compare the gameplay contract, not incidental generated-item metadata.
        check(guards.filter(enemy => enemy.dungeonRole === 'throneLich' && enemy.baseName === 'Lich').length === 1,
          'a Lich from the surface is an additional throne defender')
        const lich = guards.find(enemy => enemy.dungeonRole === 'throneLich')
        const cache = groundItems.find(item => item.royalThroneChest && item.level === z)
        const distance = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
        const distanceToTreasury = enemy => Math.min(distance(enemy,hall.thronePosition),distance(enemy,cache))
        check(lich && cache && guards.filter(guard=>guard!==lich).every(guard=>distanceToTreasury(guard)>distanceToTreasury(lich)),
          'the Lich has the nearest position to the throne or chest')
        // The rule-level royal treasury test separately checks complete save data.
        const chestState = item => ({x:item.x,y:item.y,level:item.level,
          levelKind:item.levelKind,caveIndex:item.caveIndex,kind:item.kind,
          opened:item.opened,tier:item.tier,royalThroneChest:item.royalThroneChest,
          dungeonRoomId:item.dungeonRoomId})
        const treasury = dwarvenRoyalTreasury(room,hall.thronePosition)
        const doorKey = dwarvenDungeonLockId(z,'door',[treasury.door])
        check(final.map[treasury.door.y][treasury.door.x]==='dwarvenprisondoorlocked' &&
          treasury.bars.every(p=>final.map[p.y][p.x]==='dwarvenprisonbars'),
          'locked barred door separates the treasury')
        check(lich.carriedDungeonKey?.keyId===doorKey,'Lich holds the key to the treasury door')
        const gemKinds = ['quartz','amethyst','topaz','aquamarine','emerald','sapphire','ruby','amber']
        const gems=groundItems.filter(g=>g.level===z && gemKinds.includes(g.kind) &&
          treasury.cells.some(p=>p.x===g.x && p.y===g.y))
        check(gems.length>=2 && gems.length<=3 && new Set(gems.map(g=>keyXY(g.x,g.y))).size===gems.length,
          'two or three gems occupy separate treasury tiles')
        const royalChests = groundItems.filter(item => item.level === z && item.royalThroneChest).map(chestState)
        check(royalChests.length === 1 && royalChests[0].tier === 5 &&
          !royalChests[0].artifactGuaranteed &&
          royalChests[0].x === treasury.chest.x && royalChests[0].y === treasury.chest.y &&
          [royalChests[0],...gems].every(p=>distance(p,treasury.door)>1),
          'royal chest behind throne is independent of separate artifact')
        const floorChampions = enemies.filter(enemy => enemy.alive && enemy.level === z && enemy.prefix === 'Champion')
        check(floorChampions.length === final.expectedChampions &&
          floorChampions.every(enemy => enemy.dungeonRole === 'champion'),
          'the hall does not duplicate the floor Champions')

        const before = JSON.stringify({landmarks:final.landmarks,rooms:final.rooms,route:final.roomGraph})
        const saved = JSON.parse(JSON.stringify(buildSaveObject()))
        loadGameFromObject(saved,{isReplayInit:true})
        const restored = deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').at(-1)
        check(JSON.stringify({landmarks:restored.landmarks,rooms:restored.rooms,route:restored.roomGraph}) === before,
          'save/replay restores landmark and graph exactly')
        const restoredRoyalChests = groundItems.filter(item => item.level === z && item.royalThroneChest)
        check(JSON.stringify(restoredRoyalChests.map(chestState)) === JSON.stringify(royalChests),
          'royal chest remains intact after save/restore: ' + JSON.stringify({before:royalChests,after:restoredRoyalChests}))
        check(JSON.stringify(restored.caves[0].landmarks) === JSON.stringify(restored.landmarks),
          'descriptor and authoritative level landmark copies agree')
      })()`))
    })
  }

  it('rotates the hall footprint, ports, throne anchor and facing together', () => {
    cy.window().then(win => win.eval(`(async () => {
      const check = (ok, message) => { if (!ok) throw new Error(message) }
      // Each Cypress case starts from the bootstrap save, not a generated world.
      applyWorldTraits([])
      WORLD_SEED = 610061
      rngState = WORLD_SEED
      currentZ = 0
      currentCave = -1
      map = surfaceMap
      replayRecording = false
      replayPlaying = false
      await generateNewWorld()
      const final = deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').at(-1)
      check(final?.landmarks?.length === 1, 'generated final Ruins floor has a throne hall')
      const old = structuredClone(final.landmarks[0])
      const oldRoom = structuredClone(final.rooms.find(r => r.id === old.roomId))
      const z = chainZForDepth(deepLevels.indexOf(deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').at(-1))+2)
      const oldChest = groundItems.find(g => g.royalThroneChest && g.level === z)
      check(!!oldChest, 'royal chest exists before rotation')
      // World rotation mutates ground items in place: preserve the original coordinates.
      const chestBeforeRotation = {x:oldChest.x,y:oldChest.y}
      const height = MAP_H
      const rotated = p => ({x:height - 1 - p.y, y:p.x})
      rotateGeneratedWorld(1)
      const now = deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').at(-1)
      const hall = now.landmarks[0]
      const room = now.rooms.find(r => r.id === hall.roomId)
      check(hall.facing === (old.facing+1)%4 && room.facing === hall.facing, 'facing rotates')
      check(room.w === oldRoom.h && room.h === oldRoom.w, 'hall footprint rotates')
      check(JSON.stringify(hall.entrance) === JSON.stringify(old.entrance.map(rotated)), 'entry port rotates')
      check(!('onward' in hall), 'back wall stays sealed after rotation')
      check(JSON.stringify(hall.thronePosition) === JSON.stringify(rotated(old.thronePosition)), 'throne anchor rotates')
      check(now.map[hall.thronePosition.y]?.[hall.thronePosition.x] === 'dwarventhrone', 'throne follows rotation')
      const chest = groundItems.find(g => g.royalThroneChest && g.level === z)
      check(chest.x === rotated(chestBeforeRotation).x && chest.y === rotated(chestBeforeRotation).y,
        'royal chest rotates with its throne hall')
      currentZ=chainZForDepth(deepLevels.indexOf(deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').at(-1))+2)
      map=now.map
      check(terrainVisual('dwarventhrone',hall.thronePosition.x,hall.thronePosition.y).image ===
        'img/tiles/dwarven-throne-' + ['south','east','north','west'][hall.facing] + '.png',
        'sprite matches rotated direction')
    })()`))
  })
})
