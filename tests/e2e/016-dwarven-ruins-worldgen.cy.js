describe('Persistent Dwarven Ruins stratum', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.window().then(win => win.eval('WORLD_SEED = 123456789; rngState = WORLD_SEED'))
    cy.get('#raceName').clear().type('Dwarven Ruins Tester')
    cy.get('#worldSizeSelect').select('XS')
    cy.get('#btnBegin').click()
    cy.get('#loadingOverlay').should('not.be.visible')
    cy.get('#raceOverlay').should('not.have.class', 'show')
    cy.window().should(win => expect(win.eval('worldGenerating')).to.equal(false))
  })

  for (const fixture of [
    {seed: -469464482, traits: []},
    {seed: 24680, traits: []},
    {seed: 1789669271, traits: [], size: 'XS'},
    {seed: 424242, traits: ['underkings_legacy']}
  ]) {
    const traitLabel = fixture.traits.length ? ` with ${fixture.traits.join(', ')}` : ''
    it(`generates a reachable persistent 4-6 floor chain for seed ${fixture.seed}${traitLabel}`, () => {
      cy.window().then(win => win.eval(`(async () => {
        const check = (ok, msg) => { if (!ok) throw new Error(msg) }
        const seed = ${fixture.seed}
        const traitNames = ${JSON.stringify(fixture.traits)}
        replayRecording = false
        replayPlaying = false
        currentZ = 0
        currentCave = -1
        map = surfaceMap
        const traits = WORLD_TRAITS.filter(trait => traitNames.includes(trait.name))
        check(traits.length === traitNames.length, 'requested test traits exist')
        applyWorldTraits(traits, ${JSON.stringify(fixture.size)})
        WORLD_SEED = seed
        rngState = WORLD_SEED
        await generateNewWorld()

        const ruins = deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins')
        const generatedRuins = ruins.filter(level => !level.importedDungeonLevel)
        check(generatedRuins.length >= 3 && generatedRuins.length <= 5,
          'Dwarven Ruins contain 3-5 procedurally generated floors')
        check(ruins.length === generatedRuins.length + 1 && ruins.at(-2).importedDungeonLevel,
          'the imported DF floor is always the penultimate Ruins floor')
        for (const level of ruins) for (const room of level.rooms.filter(room => room.landmark === 'throneHall'))
          for (const point of Object.values(room.tacticalSlots).flat())
            check(level.map[point.y]?.[point.x] === 'marble', 'Throne Hall guard slots stay clear')
        check(deepLevels[0]?.kind === 'caves', 'z:-2 remains the cave layer')
        check(deepLevels[1]?.kind === 'dwarvenFort', 'z:-3 remains the Dwarven Fort')
        check(ENEMY_TEMPLATE_BY_NAME.Mimic.aggro === 4 && Mimics.STATIONARY_AFTER_REVEAL === false,
          'revealed Mimics use ordinary hostile pursuit rather than stationary combat')

        // The count applies to the ENTIRE Dwarven Fort + Ruins, not each floor.
        // One separate mimic must occupy a dead end on the first Tower maze floor.
        const complexChests = groundItems.filter(g => g.kind === 'chest' &&
          g.levelKind === 'chain' && g.level <= -3 && g.level >= -3-ruins.length)
        const complexMimics = complexChests.filter(g => g.isMimic)
        const fortChests = complexChests.filter(g => g.level === -3)
        check(fortChests.length >= 5, 'Fort includes four new ordinary chests')
        check(complexMimics.length <= 3, 'whole complex contains at most three Mimics')
        check(complexMimics.length <= Math.floor(complexChests.length / 2),
          'Mimics cannot replace half or more of the chests')
        check(complexChests.some(g => !g.isMimic), 'real chest always remains')
        const gasChests=groundItems.filter(g=>g.gasChamberId)
        check(gasChests.length===1,'the guaranteed gas chamber contains one chest')
        const gasFloor=deepLevels[chainDepthForZ(gasChests[0].level)-2]
        check(gasChests[0].tier===Math.min(5,3+(gasFloor.dungeonFloor||1)),
          'the gas chamber chest gains one chest tier, capped at tier 5')
        check(complexMimics.every(g => g.loot && g.unseenTurns === 0 &&
          !g.rolled && g.episode === 0 && g.opened === false),
          'unrevealed Mimics preserve original chest state')
        check(groundItems.filter(g => g.towerMazeMimic && g.isMimic).length === 1,
          'first Tower maze level has an independent guaranteed Mimic')
        check(groundItems.filter(g => g.isMimic).length === complexMimics.length + 1,
          'there are no accidental Mimic spawns elsewhere')

        const positions = (grid, tile) => {
          const found = []
          for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
            if (grid[y]?.[x] === tile) found.push({x, y})
          }
          return found
        }
        const reachable = (grid, start, target, allowLockedGate = false) => {
          const queue = [start]
          const seen = new Set([keyXY(start.x, start.y)])
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          for (let i = 0; i < queue.length; i++) {
            const p = queue[i]
            if (p.x === target.x && p.y === target.y) return true
            for (const [dx, dy] of dirs) {
              const x = p.x + dx, y = p.y + dy, key = keyXY(x, y)
              const tile = grid[y]?.[x]
              const traversable = TILE[tile]?.walk || tile === 'dwarvendoorclosed' || tile === 'dwarvendoorlocked' || tile === 'dwarvenprisondoorclosed' || tile === 'dwarvenprisondoorlocked' ||
                (allowLockedGate && tile === 'dwarvengatelocked')
              if (seen.has(key) || !traversable) continue
              seen.add(key)
              queue.push({x, y})
            }
          }
          return false
        }

        const surfaceReachable = (start, target) => {
          const queue = [start]
          const seen = new Set([keyXY(start.x, start.y)])
          const dirs = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
          for (let i = 0; i < queue.length; i++) {
            const p = queue[i]
            if (p.x === target.x && p.y === target.y) return true
            for (const [dx,dy] of dirs) {
              const x = p.x + dx, y = p.y + dy, key = keyXY(x,y)
              if (seen.has(key) || !TILE[surfaceMap[y]?.[x]]?.walk) continue
              seen.add(key)
              queue.push({x,y})
            }
          }
          return false
        }
        check(surfaceReachable(spawnPoint, {x:dwarvenRuin.x, y:dwarvenRuin.y}),
          'surface Dwarven Fort gate is reachable from the Temple')

        const entranceColumns = positions(surfaceMap, 'dwarvenstatue')
        check(entranceColumns.length === 2, 'surface Fort gate has two columns')
        for (const column of entranceColumns) {
          const dx = Math.abs(column.x - dwarvenRuin.x)
          const dy = Math.abs(column.y - dwarvenRuin.y)
          check(dx + dy === 1, 'surface column remains next to the rotated gate')
          check(['grass', 'snow', 'sand'].includes(tileUnderlays[keyXY(column.x, column.y)]),
            'surface column stands on cleared ground, never a mountain or tree')
          check(!grasslandTrees.has(keyXY(column.x, column.y)),
            'surface column removes any generated grassland tree')
        }


        // Every stair landing on the Fort and deeper levels must be free on all
        // eight surrounding tiles, not just on the entry tile itself.
        for (let index=1;index<deepLevels.length;index++) {
          const level=deepLevels[index],z=-index-2
          // Imported DF levels keep their stair anchor even when walls touch it.
          if (level.importedDungeonLevel) continue
          const landings=['dwarvenstairsup','dwarvenstairsdown','dwarvenminessealed']
            .flatMap(type=>positions(level.map,type))
          for (const stair of landings) {
            for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) {
              if(!dx&&!dy)continue
              const x=stair.x+dx,y=stair.y+dy
              check(level.map[y]?.[x]==='marble','stair has clear adjacent marble '+z+':'+x+','+y)
              const object=groundItems.find(g=>g.level===z&&g.x===x&&g.y===y)
              check(!object,'stair landing has no initial ground object at '+z+':'+x+','+y+
                ' (found '+object?.kind+')')
            }
          }
        }
        const finalStairLevel=ruins.at(-1)
        const workStair=positions(finalStairLevel.map,'dwarvenminessealed')[0]
        const workRoom=finalStairLevel.rooms.find(room=>workStair.x>=room.x&&workStair.x<room.x+room.w &&
          workStair.y>=room.y&&workStair.y<room.y+room.h)
        check(!!workRoom,'sealed stair belongs to a generated room')
        for(const floor of generatedRuins){
          const room=floor.rooms.find(r=>r.archetype==='Stair Hall')
          check(room && room.w<=6 && room.h<=6,'down-stair hall has at most a 4x4 interior')
        }
        for(let y=workRoom.y;y<workRoom.y+workRoom.h;y++)for(let x=workRoom.x;x<workRoom.x+workRoom.w;x++)
          check(!['dwarvenbed','dwarvenbedbarricade','dwarvenshelf'].includes(finalStairLevel.map[y]?.[x]),
            'sealed Deep Mines room has no beds or bookshelves')

        const fortDown = positions(deepLevels[1].map, 'dwarvenstairsdown')
        check(fortDown.length === 1, 'fort has one Dwarven Ruins descent')
        check(reachable(deepLevels[1].map, {x: dwarvenRuin.x, y: dwarvenRuin.y}, fortDown[0]),
          'fort descent is reachable from the surface-gate landing')
        check(!enemies.some(e => e.alive && e.level === -3 && e.x === fortDown[0].x && e.y === fortDown[0].y),
          'fort descent starts clear of enemies')
        check(!groundItems.some(g => (g.level ?? 0) === -3 && g.caveIndex === dwarvenRuin.caveIndex &&
          g.x === fortDown[0].x && g.y === fortDown[0].y), 'fort descent starts clear of ground objects')

        for (let i = 0; i < ruins.length; i++) {
          const level = ruins[i]
          const z = chainZForDepth(i + 4)
          const up = positions(level.map, 'dwarvenstairsup')
          const down = positions(level.map, 'dwarvenstairsdown')
          const sealed = positions(level.map, 'dwarvenminessealed')
          const expectedProgress = ruins.length === 1 ? 1 : i / (ruins.length - 1)

          check(level.kind === 'dwarvenRuins', 'floor kind is Dwarven Ruins')
          check(level.dungeonFloor === i + 1, 'floor numbering is stable')
          check(level.floorCount === ruins.length, 'floor count metadata is stable')
          check(Math.abs(level.progress - expectedProgress) < 1e-12, 'normalized floor progress')
          check(level.caveMaps.length === 1 && level.map === level.caveMaps[0], 'single persistent terrain object')
          if (level.importedDungeonLevel) {
            check(up.length === 1 && down.length === 1 && sealed.length === 0,
              'imported floor exposes exactly one connected entrance and exit')
            check(level.caves[0].importedDungeonSource?.id === level.importedDungeonSource?.id &&
              level.caves[0].importedDungeonSource?.file === level.importedDungeonSource?.file,
              'imported source metadata survives with the level and its cave descriptor')
            check(level.rooms.length === 0 && level.roomGraph === null &&
              (level.vaults || []).length === 0 && (level.landmarks || []).length === 0,
              'imported floor carries no procedural room, vault or landmark metadata')
            check(Array.isArray(level.traps) && level.traps.length <= 10,
              'imported floor receives only the configured corridor trap allowance')
            const inferredDoors = level.importedDungeonSource.doors || []
            const exportedDoors = level.importedDungeonSource.sourceDoors || []
            // Import provenance stays in the export frame while the map tiles
            // rotated with the whole world. Translate each recorded leaf back
            // using the two stair endpoints before reading the final terrain.
            const meta = level.importedDungeonSource
            const entrances = level.caves[0].entrances
            const sdx = meta.exit.x - meta.entry.x, sdy = meta.exit.y - meta.entry.y
            const wdx = entrances[1].x - entrances[0].x, wdy = entrances[1].y - entrances[0].y
            let doorTurns = -1
            for (let t = 0; t < 4; t++) {
              const rx = t === 0 ? sdx : t === 1 ? -sdy : t === 2 ? -sdx : sdy
              const ry = t === 0 ? sdy : t === 1 ? sdx : t === 2 ? -sdy : -sdx
              if (rx === wdx && ry === wdy) { doorTurns = t; break }
            }
            check(doorTurns >= 0, 'imported stair endpoints share the export bearing')
            const doorWorldPoint = point => {
              const dx = point.x - meta.entry.x, dy = point.y - meta.entry.y
              const rx = doorTurns === 0 ? dx : doorTurns === 1 ? -dy : doorTurns === 2 ? -dx : dy
              const ry = doorTurns === 0 ? dy : doorTurns === 1 ? dx : doorTurns === 2 ? -dy : -dx
              return {x: entrances[0].x + rx, y: entrances[0].y + ry}
            }
            const doorTileAt = point => {
              const world = doorWorldPoint(point)
              return level.map[world.y]?.[world.x]
            }
            check((inferredDoors.length > 0 || exportedDoors.length > 0) &&
              inferredDoors.every(door => door.leaves.every(leaf =>
                doorTileAt(leaf) === 'dwarvendoorclosed')) &&
              exportedDoors.every(cell => doorTileAt(cell) === 'dwarvendoorclosed'),
              'exported doors are kept and qualifying wall openings still receive inferred doors')
            check(positions(level.map, 'dwarvendoorclosed').length ===
              inferredDoors.reduce((count, door) => count + door.leaves.length, 0) + exportedDoors.length,
              'every inferred and exported door leaf is materialised exactly once')
            check(positions(level.map, 'dwarvencrate').length > 0 &&
              ((level.importedDungeonSource.insertedRooms || []).length === 0 ||
                ['dwarvenbed', 'dwarventable', 'dwarvenshelf']
                  .every(kind => positions(level.map, kind).length > 0)),
              'imported floor keeps smashable crates and furnishes its small closed rooms')
            const importedLibraryCells = (level.importedLibraryRooms || []).flat()
            const importedShelves = positions(level.map, 'dwarvenshelf')
            check(importedShelves.length === 0 ||
              (importedLibraryCells.length > 0 && importedShelves.every(p =>
                importedLibraryCells.some(cell => cell.x === p.x && cell.y === p.y))),
              'imported bookshelves identify the library room for scroll rolls')
            const importedItems = groundItems.filter(item => item.level === z)
            check(['chest', 'dwarvenstove', 'anvil', 'dwarvenremains', 'skeleton']
              .every(kind => importedItems.some(item => item.kind === kind)) &&
              (level.crates || []).length === positions(level.map, 'dwarvencrate').length,
              'imported floor has treasure, stove, anvil, both remains kinds and initialized crates')
            const importedDecorations = caveDecorations.filter(prop => prop.level === z)
            check(['workshop', 'alcohol-barrel', 'dwarven-wall-torch', 'dwarven-wall-relief']
              .every(kind => importedDecorations.some(prop => prop.kind === kind)),
              'imported floor receives a workshop, barrels, wall torches and carved reliefs')
            const importedEntry = level.caves[0].entrances[0], importedExit = level.caves[0].entrances[1]
            check(DungeonTraps.safeReachable(level.map, importedEntry,
              new Set(level.traps.map(t => keyXY(t.trigger.x, t.trigger.y)))).has(keyXY(importedExit.x, importedExit.y)),
              'imported floor keeps a trap-safe route from entry to exit')
            const importedSource = level.importedDungeonSource
            check((importedSource.crop.w === importedSource.exportedWidth &&
              importedSource.crop.h === importedSource.exportedHeight) ||
              (importedSource.crop.w === importedSource.exportedHeight &&
              importedSource.crop.h === importedSource.exportedWidth),
              'the DF export keeps its whole rectangle when it fits the world')
            const previousDown = positions(ruins[i - 1].map, 'dwarvenstairsdown')[0]
            check(previousDown.x === up[0].x && previousDown.y === up[0].y,
              'imported entrance shares global X/Y with the preceding floor exit')
            continue
          }
          check(Array.isArray(level.rooms) && level.rooms.length >= WORLD_GEN_CONFIG.dungeons.dwarvenRuins.layout.minimumEntranceExitRoomGraphDistance +
            1 + WORLD_GEN_CONFIG.dungeons.dwarvenRuins.layout.optionalBranchCountRange[0],
            'expanded floor retains main route and four or more optional rooms')
          check(level.roomGraph?.mainRoute?.length >= 2, 'floor persists its room graph')
          check(level.roomGraph.graphDistance >= WORLD_GEN_CONFIG.dungeons.dwarvenRuins.layout.minimumEntranceExitRoomGraphDistance,
            'entrance and exit satisfy configured room-graph distance')
          check(level.roomGraph.mainRoute[0] === level.roomGraph.entranceRoomId &&
            level.roomGraph.mainRoute.at(-1) === level.roomGraph.exitRoomId, 'main route joins entrance to exit before carving')
          check((level.roomGraph.branches || []).length >= WORLD_GEN_CONFIG.dungeons.dwarvenRuins.layout.optionalBranchCountRange[0],
            'floor contains configured optional room-graph branches')
          check(Array.isArray(level.vaults) && level.vaults.length >= 1 && level.vaults.length <= 2,
            'floor has the configured one-to-two major vaults')
          const roomIds = new Set(level.rooms.map(room => room.id))
          for (const vault of level.vaults) {
            check(roomIds.has(vault.roomId), 'vault belongs to a generated room')
            check(vault.roles && vault.slots, 'vault persists tactical role requirements and derived slots')
            for (const role of ['backline', 'frontline', 'group', 'champion', 'any']) {
              check(Array.isArray(vault.slots[role]), 'vault role has a deterministic slot list')
            }
          }
          if (i === ruins.length - 1) {
            const reserved = level.vaults.filter(vault => vault.artifactReserved)
            const artifacts = groundItems.filter(g => g.level === chainZForDepth(i + 4) && g.dwarvenRuinsArtifact)
            check(reserved.length === 1, 'final floor reserves exactly one optional artifact vault')
            check(artifacts.length === 1 && artifacts[0].artifactGuaranteed === true,
              'final floor contains exactly one guaranteed Ruins artifact chest')
            check(artifacts[0].vaultId === reserved[0].id, 'guaranteed artifact chest belongs to the reserved vault')
          } else {
            check(!level.vaults.some(vault => vault.artifactReserved), 'only final floor reserves an artifact vault')
          }
          const ordinaryRuinsChests = groundItems.filter(g => g.level === chainZForDepth(i + 4) && g.kind === 'chest' && !g.dwarvenRuinsArtifact)
          const lootCfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins.loot
          const expectedMinimum = Math.max(1, Math.round(lootCfg.baseBudget * (1 + i * lootCfg.growthPerFloor)))
          check(ordinaryRuinsChests.length >= expectedMinimum, 'depth loot budget supplies the configured minimum chest count')
          check(up.length === 1, 'exactly one stair up')
          check(!positions(level.map, 'caveup').length && !positions(level.map, 'cavedown').length,
            'natural cave transitions are not reused')

          const previousDown = i === 0 ? fortDown[0] : positions(ruins[i - 1].map, 'dwarvenstairsdown')[0]
          check(up[0].x === previousDown.x && up[0].y === previousDown.y, 'paired stairs share world coordinates')

          const target = i === ruins.length - 1 ? sealed[0] : down[0]
          if (i === ruins.length - 1) {
            check(down.length === 0 && sealed.length === 1, 'final floor ends at the sealed Deep Mines continuation')
          } else {
            check(down.length === 1 && sealed.length === 0, 'non-final floor has one stair down')
          }

          const lockedGate = positions(level.map, 'dwarvengatelocked')
          const breachedGate = positions(level.map, 'dwarvengatebreached')
          check(lockedGate.length + breachedGate.length === 2, 'each floor has one two-leaf progression gate')
          const gateLeaves = lockedGate.length ? lockedGate : breachedGate
          check(Math.abs(gateLeaves[0].x - gateLeaves[1].x) + Math.abs(gateLeaves[0].y - gateLeaves[1].y) === 1,
            'progression gate leaves are adjacent')
          // A two-leaf doorway must never have an extra passable gap beside it,
          // including after a loop/collapse/repair attempt.
          for (const room of level.rooms.filter(room => room.index > 0)) {
            check(dwarvenRoomPerimeterSealed(level.map, room,
              (room.doorways || []).map(leaves => ({leaves}))),
              'room perimeter has only declared door leaves: ' + room.id)
          }
          for (const room of level.rooms.filter(r=>r.doorways?.length>1)) {
            check(dwarvenOrdinaryThroughRoom(room,level.progressionKey),
              'only rooms that allow through access gain extra entrances')
            const walls=room.doorways.map(leaves=>{
              const p=leaves[0]
              return p.x===room.x?'W':p.x===room.x+room.w-1?'E':p.y===room.y?'N':'S'
            })
            check(new Set(walls).size===walls.length, 'multiple entrances occupy different walls')
            check(room.doorways.flat().every(p=>level.map[p.y][p.x]!=='dwarvendoorlocked'),
              'ordinary through rooms never get a random entrance lock')
          }
          for (const room of level.rooms) for (const leaves of room.doorways||[]) {
            if (!leaves.some(p=>level.map[p.y][p.x]==='dwarvendoorlocked')) continue
            const blocked=new Set(leaves.map(p=>keyXY(p.x,p.y)))
            const reachable=dungeonWalkDistancesWithDoorTraversal(level.map,up[0],blocked,true)
            check(dwarvenRoomInterior(room).every(p=>!reachable.has(keyXY(p.x,p.y))),
              'each randomly locked entrance isolates its room')
          }
          check(WORLD_GEN_CONFIG.dungeons.dwarvenRuins.doors.ordinaryDoorChance===0.9 &&
            WORLD_GEN_CONFIG.dungeons.dwarvenRuins.doors.ordinaryLockedDoorChance===0.05,
            'ordinary entrance door and lock rates preserve the expected lock count')
          for (const room of level.rooms) {
            if (room.stairRoom || room.gallery || room.landmark || room.gasChamber ||
              room.crusherReserved || room.vaultType || room.archetype==='Prison') continue
            const bedroom=['Barracks','Dormitory'].includes(room.archetype) ||
              dwarvenRoomInterior(room).some(p=>['dwarvenbed','dwarvenbedbarricade'].includes(level.map[p.y]?.[p.x]))
            if (bedroom) check(room.doorways.flat().every(p=>level.map[p.y][p.x]!=='marble'),
              'bedrooms have doors or collapsed entrances')
          }
          for (const hazard of (level.hazards||[]).filter(h=>h.type==='crusher')) {
            const room=level.rooms.find(r=>r.id===hazard.roomId)
            check(room && room.doorways.length===1 && hazard.geometry.dangerTiles.every(p=>room.doorways.flat().every(d=>
              Math.max(Math.abs(p.x-d.x),Math.abs(p.y-d.y))>=3)), 'crusher has two safe entry rows')
            const footprint=dwarvenCrusherFootprint(level)
            check([...groundItems,...caveDecorations].filter(p=>p.level===chainZForDepth(i+4))
              .every(p=>!footprint.has(keyXY(p.x,p.y))), 'crusher sweep contains no generated objects')
          }
          if (i===ruins.length-1) {
            const reachableBefore = dungeonWalkDistancesWithDoorTraversal(level.map,up[0],null,true)
            const links=level.treasureLevers||[]
            for (const chest of groundItems.filter(g=>g.ruinsTreasurePocket&&g.level===chainZForDepth(i+4))) {
              const door=chest.ruinsTreasureEntrance
              const link=door && links.find(l=>l.entrance.x===door.x&&l.entrance.y===door.y)
              const underlay=door && tileUnderlays[tileUnderlayKey(door.x,door.y,chainZForDepth(i+4))]
              check(door && ['dwarvenwall','dwarvenrubble'].includes(level.map[door.y][door.x]) &&
                (link ? !underlay && level.map[link.lever.y][link.lever.x]==='dwarvenlever' : underlay==='marble'),
                'secret chest has one lever-controlled or excavatable entrance')
              check(!reachableBefore.has(keyXY(chest.x,chest.y)), 'treasure cannot be reached without opening')
            }
            for (const {lever} of links) {
              check(level.rooms.flatMap(r=>(r.doorways||[]).flat()).every(d=>
                Math.max(Math.abs(d.x-lever.x),Math.abs(d.y-lever.y))>=3),
                'treasure lever is away from entrances')
              check(DIRS8.some(([dx,dy])=>reachableBefore.has(keyXY(lever.x+dx,lever.y+dy))),
                'treasure lever has a reachable approach')
            }
          }
          if (lockedGate.length) {
            const blocked = new Set(lockedGate.map(p => keyXY(p.x,p.y)))
            check(!dungeonWalkDistancesWithDoorTraversal(level.map,up[0],blocked,true)
              .has(keyXY(target.x,target.y)),
              'no diagonal gap can bypass an intact progression gate')
          }
          const floorZ = chainZForDepth(i + 4)
          const progressionSources = [
            ...groundItems.filter(g => g.level === floorZ && g.kind === 'dwarvenkey' && g.keyId)
              .map(g => ({keyId:g.keyId,kind:'ground'})),
            ...groundItems.filter(g => g.level === floorZ && g.dungeonKey?.kind === 'dwarvenkey')
              .map(g => ({keyId:g.dungeonKey.keyId,kind:'remains'})),
            ...enemies.filter(e => e.alive && e.level === floorZ && e.carriedDungeonKey?.kind === 'dwarvenkey')
              .map(e => ({keyId:e.carriedDungeonKey.keyId,kind:'carrier'}))
          ]

          if (lockedGate.length) {
            check(lockedGate.length === 2 && breachedGate.length === 0, 'intact progression gate has two locked leaves')
            check(['championCarrier','remains','trapGuardedSideRoom','lockedSideRoom'].includes(level.progressionKey?.mode),
              'intact gate selects one controlled progression-key scenario')
            check(level.progressionKey.keyId === dwarvenDungeonLockId(floorZ, 'gate', lockedGate), 'gate key matches its lock ID')
            check(progressionSources.filter(source => source.keyId === level.progressionKey.keyId).length === 1,
              'intact gate has exactly one live progression-key source')
            check(validateDwarvenRuinsKeyDependencies(level, floorZ, up[0], target).ok,
              'generated key dependencies can be solved from the entrance side')
            check(!reachable(level.map, up[0], target), 'intact gate blocks the exit before unlocking')
            check(reachable(level.map, up[0], target, true), 'exit becomes reachable when the gate is treated as unlocked')
          } else {
            check(breachedGate.length === 2 && lockedGate.length === 0, 'pre-breached progression gate has two open leaves')
            check(level.progressionKey == null, 'pre-breached progression gate does not create a progression-key scenario')
            check(reachable(level.map, up[0], target), 'pre-breached gate leaves the exit reachable')
          }
        }

        const finalValidation = validateDwarvenRuinsStratum()
        check(finalValidation.ok, 'post-population Dwarven Ruins validator accepts the generated stratum: ' + finalValidation.issues.join('; '))

        const mapsBefore = ruins.map(level => JSON.stringify(level.map))
        const stairsBefore = ruins.map(level => ({
          up: positions(level.map, 'dwarvenstairsup'),
          down: positions(level.map, 'dwarvenstairsdown'),
          sealed: positions(level.map, 'dwarvenminessealed')
        }))
        const save = JSON.parse(JSON.stringify(buildSaveObject()))
        check(save.version === self.VAGABOND_SAVE_VERSION, 'uses current save schema')
        check(save.deepLevels.length === deepLevels.length, 'all deep levels are serialized')

        loadGameFromObject(save, {isReplayInit: true})
        const restored = deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins')
        check(restored.length === mapsBefore.length, 'save/replay restore keeps floor count')
        for (let i = 0; i < restored.length; i++) {
          check(JSON.stringify(restored[i].map) === mapsBefore[i], 'save/replay restore keeps exact terrain')
          check(restored[i].map === restored[i].caveMaps[0], 'restored floor keeps shared/local map identity')
          check(JSON.stringify({
            up: positions(restored[i].map, 'dwarvenstairsup'),
            down: positions(restored[i].map, 'dwarvenstairsdown'),
            sealed: positions(restored[i].map, 'dwarvenminessealed')
          }) === JSON.stringify(stairsBefore[i]), 'save/replay restore keeps transition positions')
        }

        currentZ = chainZForDepth(3)
        currentCave = -1
        map = deepLevels[1].map
        undergroundDiscovered = deepLevels[1].discovered
        player.x = fortDown[0].x
        player.y = fortDown[0].y
        check(enterCave() === true && currentZ === chainZForDepth(4) && map === deepLevels[2].map,
          'fort descent enters the first Ruins floor without lateral movement')
        check(map[player.y][player.x] === 'dwarvenstairsup', 'paired first-floor stair is under the player')
        check(enterCave() === true && currentZ === chainZForDepth(3) && map === deepLevels[1].map,
          'first-floor stair returns to the fort')

        const finalLevel = deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').at(-1)
        const finalSealed = positions(finalLevel.map, 'dwarvenminessealed')[0]
        const finalDepth = deepLevels.indexOf(finalLevel) + 2
        currentZ = chainZForDepth(finalDepth)
        map = finalLevel.map
        undergroundDiscovered = finalLevel.discovered
        player.x = finalSealed.x
        player.y = finalSealed.y
        const sealedZ = currentZ
        check(TILE_DESC.dwarvenminessealed.includes('collapsed mine stairway'), 'renamed mine stairway description')
        check(enterCave() === true && currentZ === sealedZ && map === finalLevel.map,
          'sealed Deep Mines continuation is inspectable but does not change depth')
        check(document.getElementById('logpanel').textContent.includes('A pickaxe might clear the way.'), 'sealed mine passage requires a pickaxe')

        check(TILE.dwarvenstairsup.ch === '<' && TILE.dwarvenstairsdown.ch === '>', 'ASCII stair glyphs')
        check(TILE.dwarvenminessealed.ch === 'X', 'ASCII sealed-continuation glyph')
        check(TILE.dwarvengatelocked.ch === 'H' && TILE.dwarvengateopen.ch === '/' && TILE.dwarvengatebreached.ch === 'h',
          'ASCII progression-gate glyphs distinguish locked, intact-open and breached states')
        check(RENDER_STYLE.terrainTiles.dwarvengatelocked?.image === 'img/tiles/dwarven-door-closed.png', 'locked progression gate uses ordinary closed-door art')
        check(RENDER_STYLE.terrainTiles.dwarvengateopen?.image === 'img/tiles/dwarven-door-open.png', 'opened progression gate uses ordinary open-door art')
        check(RENDER_STYLE.terrainTiles.dwarvengateopen?.image !== RENDER_STYLE.terrainTiles.dwarvengatebreached?.image,
          'intact-open and breached gates never share a sprite')
        check(RENDER_STYLE.terrainTiles.dwarvengatebreached?.image === 'img/tiles/dwarven-door-breached.png', 'breached progression gate uses ordinary breached-door art')
        check(RENDER_STYLE.terrainTiles.dwarvenleverpulled?.image === 'img/tiles/dwarven-lever-pulled.png', 'pulled lever has dedicated art')
        check(RENDER_STYLE.terrainTiles.dwarvenbed?.image === 'img/tiles/dwarven-bed.png', 'bed art')
        check(RENDER_STYLE.terrainTiles.dwarvenbedbarricade?.image === 'img/tiles/dwarven-bed-barricade.png', 'bed barricade art')
        check(RENDER_STYLE.terrainTiles.dwarvenshelf?.image === 'img/tiles/dwarven-bookshelf.png', 'bookshelf art')
        check(caveDecorationRenderVisual({kind:'alcohol-barrel',alePortions:10}).quarterTurns === undefined &&
          caveDecorationRenderVisual({kind:'alcohol-barrel',alePortions:0}).quarterTurns === 1,
          'ale barrels render upright until empty, then rotate onto their side')
        check(RENDER_STYLE.terrainTiles.dwarventable?.image === 'img/tiles/dwarven-table.png', 'table art')
        check(RENDER_STYLE.terrainTiles.dwarvencrate?.image === 'img/tiles/dwarven-crate.png', 'crate art')
        check(RENDER_STYLE.terrainTiles.dwarvenprisonbars?.image === 'img/tiles/dwarven-prison-bars.png', 'prison-bars art')
        check(RENDER_STYLE.groundItems.dwarvenkey?.image === 'img/tiles/dwarven-key.png', 'dwarven-key art')
        check(RENDER_STYLE.terrainTiles.dwarvenstairsup?.image === 'img/tiles/dwarven-stairs-up.png', 'dedicated stair-up art')
        check(RENDER_STYLE.terrainTiles.dwarvenstairsdown?.image === 'img/tiles/dwarven-stairs-down.png', 'dedicated stair-down art')
        check(RENDER_STYLE.terrainTiles.dwarvenminessealed?.image === 'img/tiles/dwarven-mineshaft-sealed.png', 'dedicated sealed-mines art')
      })()`))
    })
  }

  it('covers fixed 3-, 4-, and 5-generated-floor strata plus the imported level', () => {
    cy.window().then(win => win.eval(`(async () => {
      const check = (ok, msg) => { if (!ok) throw new Error(msg) }
      const cfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins
      const oldRange = cfg.levelCountRange.slice()
      for (const fixture of [{seed:31003,count:3},{seed:41004,count:4},{seed:51005,count:5}]) {
        replayRecording = false
        replayPlaying = false
        currentZ = 0
        currentCave = -1
        map = surfaceMap
        applyWorldTraits([])
        WORLD_GEN_CONFIG.dungeons.dwarvenRuins.levelCountRange = [fixture.count,fixture.count]
        WORLD_SEED = fixture.seed
        rngState = WORLD_SEED
        await generateNewWorld()
        const ruins = dungeonPackageLevels('dwarvenRuins')
        const generated = ruins.filter(({level}) => !level.importedDungeonLevel)
        check(generated.length === fixture.count && ruins.length === fixture.count + 1,
          'fixed seed produces requested ' + fixture.count + ' generated floors plus the imported DF floor')
        check(generated.every(({level}) => level.roomGraph.graphDistance >= cfg.layout.minimumEntranceExitRoomGraphDistance),
          'every generated floor satisfies room-graph separation')
        check(ruins.at(-2).level.importedDungeonLevel,
          'the extra floor remains penultimate at every forced generated count')
        check(ruins.at(-1).level.map.some(row => row.includes('dwarvenminessealed')),
          'every forced-count stratum ends at the sealed Mines continuation')
        const lift = dungeonShortcutById(cfg.shortcut.id)
        check(!!lift && lift.packageId === 'dwarvenRuins', 'forced-count stratum owns one package-tagged lift shortcut')
        check(lift.lower.floor >= Math.max(2,Math.ceil((fixture.count+1)*cfg.shortcut.targetFloorProgressRange[0])) && lift.lower.floor <= fixture.count+1, 'lift target remains inside the configured total-depth range')
        check(!ruins[lift.lower.floor - 1].level.importedDungeonLevel,
          'the lift never overwrites the imported floor')
        check(lift.upper.x===lift.lower.x && lift.upper.y===lift.lower.y, 'all generated lifts preserve X/Y')
        for(let z=lift.upper.z-1;z>lift.lower.z;z--)
          check(depthUndergroundMap(chainDepthForZ(z))[lift.upper.y][lift.upper.x]==='dwarvenliftshaft','intermediate floor reserves the enclosed shaft')
      }
      WORLD_GEN_CONFIG.dungeons.dwarvenRuins.levelCountRange = oldRange
    })()`))
  })

  it('retries when mandatory Fort supplies have no safe position and validates the replacement world', () => {
    cy.window().then(win => win.eval(`(async () => {
      const check = (ok, msg) => { if (!ok) throw new Error(msg) }
      applyWorldTraits([],'XS')
      const cfg = WORLD_GEN_CONFIG.dungeons.dwarvenRuins
      const oldRange = cfg.levelCountRange.slice()
      const oldRetries = cfg.validation.postPopulationWorldRetries
      const originalSupplies = spawnDwarvenFortLifePotions
      const originalReachable = DungeonTraps.safeReachable
      const originalPrepare = CaveSilhouettes.prepare
      // Keep this validator-retry scenario independent of portrait rasterization.
      CaveSilhouettes.prepare = async seed => {
        CAVE_SILHOUETTES=[{id:CaveSilhouettes.idForSeed(seed),sourceIds:['a','b'],
          rows:Array.from({length:32},(_,y)=>Array.from({length:32},(_,x)=>
            ((x-15)**2+(y-15)**2<212?'1':'0')).join(''))}]
        return CAVE_SILHOUETTES[0]
      }
      let calls = 0
      cfg.levelCountRange = [3,3]
      cfg.validation.postPopulationWorldRetries = 3
      let firstIssue = null
      spawnDwarvenFortLifePotions = () => {
        calls++
        if (calls !== 1) return originalSupplies()
        // Force the actual supply placement function to find no valid tile.
        // Do not stub the post-population validator or the retry itself.
        DungeonTraps.safeReachable = () => new Set()
        try {
          firstIssue = originalSupplies()
          return firstIssue
        } finally { DungeonTraps.safeReachable = originalReachable }
      }
      try {
        replayRecording = false
        replayPlaying = false
        currentZ = 0
        currentCave = -1
        map = surfaceMap
        WORLD_SEED = 771239
        rngState = WORLD_SEED
        await generateNewWorld()
        check(firstIssue?.includes('No safe positions'), 'actual supply placement reports the impossible floor')
        check(calls >= 2, 'production world generation retries a populated world missing supplies')
        const final = validateDwarvenRuinsStratum()
        check(final.ok, 'replacement world passes the real final validator: ' + final.issues.join('; '))
        const [minimum,maximum] = cfg.loot.lifePotionsPerFortFloor
        const floors = [{level:deepLevels[1],z:-3,entry:dwarvenRuin},
          ...dungeonPackageLevels('dwarvenRuins').map(({level,z})=>({level,z,entry:level.caves[0].entrances[0]}))]
        for (const {level,z,entry} of floors) {
          const supplies = groundItems.filter(g=>g.level===z && g.fortSupply)
          const reachable = DungeonTraps.safeReachable(level.map,entry,new Set((level.traps || []).map(t=>keyXY(t.trigger.x,t.trigger.y))))
          check(supplies.length>=minimum && supplies.length<=maximum, 'required supplies on floor '+z)
          check(supplies.every(g=>g.kind==='potion' && level.map[g.y]?.[g.x]==='marble' &&
            reachable.has(keyXY(g.x,g.y)) && DungeonTraps.safeSpawn(g.x,g.y,z) &&
            Math.max(Math.abs(g.x-entry.x),Math.abs(g.y-entry.y))>=5 &&
            !(level.rooms || []).some(r=>r.stairRoom && g.x>r.x && g.x<r.x+r.w-1 && g.y>r.y && g.y<r.y+r.h-1) &&
            !enemies.some(e=>e.alive && e.level===z && e.x===g.x && e.y===g.y) &&
            !groundItems.some(other=>other!==g && other.level===z && other.x===g.x && other.y===g.y)),
            'supplies stay safe, accessible and outside transit halls on floor '+z)
        }
        const ids = enemies.map(enemy => enemy.id).filter(Boolean)
        check(new Set(ids).size === ids.length, 'accepted retry has unique stable enemy IDs')
      } finally {
        CaveSilhouettes.prepare = originalPrepare
        spawnDwarvenFortLifePotions = originalSupplies
        DungeonTraps.safeReachable = originalReachable
        cfg.levelCountRange = oldRange
        cfg.validation.postPopulationWorldRetries = oldRetries
      }
    })()`))
  })

  it('regenerates identical Ruins maps and metadata from the same seed', () => {
    cy.window().then(win => win.eval(`(async () => {
      const check = (ok, msg) => { if (!ok) throw new Error(msg) }
      const seed = 1357911
      const generateSnapshot = async () => {
        replayRecording = false
        replayPlaying = false
        currentZ = 0
        currentCave = -1
        map = surfaceMap
        applyWorldTraits([])
        WORLD_GEN_CONFIG.dungeons.dwarvenRuins.levelCountRange = [4,4]
        WORLD_SEED = seed
        rngState = WORLD_SEED
        await generateNewWorld()
        return JSON.stringify({
          maps: deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').map(level => level.map),
          rooms: deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').map(level => level.rooms),
          roomGraphs: deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').map(level => level.roomGraph),
          progressionKeys: deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').map(level => level.progressionKey),
          vaults: deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').map(level => level.vaults),
          families: deepLevels.filter(level => level.dungeonPackage === 'dwarvenRuins').map(level => level.encounterFamilies),
          ruinsEnemies: enemies.filter(e => e.alive && e.level <= -4).map(e => ({
            name:e.name,baseName:e.baseName,level:e.level,x:e.x,y:e.y,prefix:e.prefix,
            dungeonRole:e.dungeonRole,encounterFamily:e.encounterFamily,dungeonRoomId:e.dungeonRoomId,dungeonVaultId:e.dungeonVaultId,
            carriedDungeonKey:e.carriedDungeonKey || null
          })),
          ruinsItems: groundItems.filter(g => (g.level ?? 0) <= -4).map(g => ({
            kind:g.kind,level:g.level,x:g.x,y:g.y,keyId:g.keyId || null,tier:g.tier || null,
            artifactGuaranteed:g.artifactGuaranteed === true,vaultId:g.vaultId || null
          }))
        })
      }
      const first = await generateSnapshot()
      const second = await generateSnapshot()
      check(second === first, 'same seed regenerates identical Ruins geography, encounters, and loot')
    })()`))
  })

  it('places a grotto shaft only directly above accessible Fort marble', () => {
    cy.window().then(win => win.eval(`(async () => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const cfg=WORLD_GEN_CONFIG.caves.deep,originalChance=cfg.fortHoleChance
      try {
        cfg.fortHoleChance=1
        for (const seed of [17632,42618]) {
          replayPlaying=false;replayRecording=false
          currentZ=0;currentCave=-1;map=surfaceMap
          applyWorldTraits([]);WORLD_SEED=seed;rngState=seed
          await generateNewWorld()
          const caveMap=deepLevels[0].map,fort=deepLevels[1]
          const holes=[]
          for(let y=0;y<MAP_H;y++)for(let x=0;x<MAP_W;x++)
            if(caveMap[y][x]==='dwarvenhole')holes.push({x,y})
          check(holes.length<=1,'at most one hole per world for seed '+seed)
          if(!holes.length)continue // No natural grotto/Fort overlap is allowed to mean no shaft.
          const hole=holes[0],queue=[],seen=new Set()
          for(let y=0;y<MAP_H;y++)for(let x=0;x<MAP_W;x++)if(caveMap[y][x]==='caveup'){
            queue.push({x,y});seen.add(keyXY(x,y))
          }
          for(let i=0;i<queue.length;i++)for(const [dx,dy] of DIRS8){
            const x=queue[i].x+dx,y=queue[i].y+dy,k=keyXY(x,y)
            if(seen.has(k)||!TILE[caveMap[y]?.[x]]?.walk)continue
            seen.add(k);queue.push({x,y})
          }
          check(seen.has(keyXY(hole.x,hole.y)),'hole is reachable from a normal ascent')
          check(deepLevels[0].caveMaps.some(cm=>cm[hole.y]?.[hole.x]==='dwarvenhole'),
            'hole is stamped in its real source cave')
          check(fort.map[hole.y][hole.x]==='marble' &&
            fort.caveMaps[dwarvenRuin.caveIndex][hole.y][hole.x]==='marble',
            'shaft lands on original Fort floor at matching x/y')
          const fortBefore=JSON.stringify(fort.map)
          check(ensureDwarvenFortHoleLanding(hole.x,hole.y),
            'Fort landing has a door-free passage to the gate')
          check(JSON.stringify(fort.map)===fortBefore,
            'landing verification never carves Fort floor or walls')
          const saved=JSON.parse(JSON.stringify(buildSaveObject()))
          loadGameFromObject(saved,{isReplayInit:true})
          check(deepLevels[0].map[hole.y][hole.x]==='dwarvenhole' &&
            deepLevels[1].map[hole.y][hole.x]==='marble',
            'save restores both endpoints without shifting x/y')
        }
      } finally {cfg.fortHoleChance=originalChance}
    })()`))
  })

  it('searches dwarven remains once for gold, arrows, crystals, or ordinary gear, never a pickaxe', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      currentZ=-3;currentCave=-1;map=depthUndergroundMap(3)
      player.x=dwarvenRuin.x;player.y=dwarvenRuin.y;player.inventory=[]
      enemies=[];npcs=[];occupied=new Set();Campfires.close()
      const originalRng=rng
      try {
        for(const remainsKind of ['dwarvenremains','ruinprop'])
        for(const [roll,expected] of [[.05,'gold'],[.18,'arrows'],[.24,'crystal'],[.29,'gear'],[.95,'empty']]) {
          groundItems=[{kind:remainsKind,looted:false,level:-3,levelKind:'chain',x:player.x,y:player.y,
            description:'A snapped pick lies beside a dead dwarven miner.'}]
          player.inventory=[];player.gold=0;rng=()=>roll
          const messages=[],oldLog=log
          try {log=message=>messages.push(message);describeSurroundings()} finally {log=oldLog}
          check(messages.some(message=>message.includes('Use Forage to search them.')),
            'both dwarf-remains kinds advertise foraging')
          const originalNearby=Campfires.nearby
          try {
            if(remainsKind==='ruinprop'&&expected==='gold') Campfires.nearby=()=>({kind:'campfire'})
            lootSkeletonOrForage()
          } finally {Campfires.nearby=originalNearby}
          const remains=groundItems[0]
          check(remains.looted,'dwarven remains are marked searched')
          const gear=player.inventory.filter(i=>['weapon','armor','shield'].includes(i.kind))
          check(expected!=='gold'||player.gold>=5,'gold reward')
          check(expected!=='arrows'||player.inventory.some(i=>i.kind==='arrows'),'arrow reward')
          check(expected!=='crystal'||player.inventory.some(i=>['quartz','amethyst','topaz'].includes(i.kind)),
            'crystal reward')
          check(expected!=='gear'||gear.length===1,'one ordinary gear reward')
          check(expected!=='empty'||(!player.inventory.length&&player.gold===0),'empty result')
          check(!player.inventory.some(i=>i.base==='Pickaxe'||i.kind==='pickaxe'),'never drops pickaxe')
          const invCount=player.inventory.length,gold=player.gold
          lootSkeletonOrForage()
          check(player.inventory.length===invCount&&player.gold===gold,'cannot loot remains twice')
        }
        groundItems.push({kind:'dwarvenremains',looted:true,level:-3,levelKind:'chain',
          x:player.x+1,y:player.y,description:'Old dwarf bones.'})
        const saved=JSON.parse(JSON.stringify(buildSaveObject()))
        loadGameFromObject(saved,{isReplayInit:true})
        check(['ruinprop','dwarvenremains'].every(kind=>groundItems.some(g=>g.kind===kind&&g.looted)),
          'both searchable remains kinds persist their searched status in saves and replays')
      } finally {rng=originalRng}
    })()`))
  })

})
