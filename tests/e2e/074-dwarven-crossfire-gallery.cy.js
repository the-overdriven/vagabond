describe('Dwarven Ruins crossfire prison galleries', () => {
  it('builds optional deep firing corridors with real shooters, reward doors, and persistent geometry', () => {
    cy.visit('/')
    cy.get('#raceName').clear().type('Crossfire Gallery Tester')
    cy.get('#worldSizeSelect').select('XS')
    cy.get('#btnBegin').click()
    cy.get('#loadingOverlay').should('not.be.visible')
    cy.window({timeout:180000}).then({timeout:180000}, win => win.eval(`(async () => {
      const check = (ok, reason) => { if (!ok) throw new Error(reason) }
      let seen = 0, geared = 0, prefixed = 0
      for (const seed of [610061, 610063, 554433]) {
        replayRecording = false
        replayPlaying = false
        currentZ = 0
        currentCave = -1
        map = surfaceMap
        applyWorldTraits([], 'XS')
        WORLD_SEED = seed
        rngState = seed
        await generateNewWorld()
        check(validateDwarvenRuinsStratum().ok, 'seed ' + seed + ' initial floor validation')
        for (const {level, z} of dungeonPackageLevels('dwarvenRuins')) {
          check(level.rooms.filter(r=>r.stairRoom || r.gallery).every(r=>
            dwarvenRoomInterior(r).every(p=>level.map[p.y][p.x]!=='boulder')),
            'natural boulders stay outside stair halls and crossfire galleries')
          const galleries = level.rooms.filter(r => r.gallery)
          check(galleries.length <= 1, 'at most one gallery per level')
          for (const room of galleries) {
            seen++
            const gallery = room.gallery
            check(z <= -5 && room.optional && !room.onMainRoute && room.connectionCount === 1,
              'gallery is an optional deep dead-end')
            check(room.archetype === 'Prison' && gallery.width >= 9 && gallery.length >= 13,
              'gallery counts as a prison with full firing-lane footprint')
            check(gallery.alarmTiles.length===3 && gallery.alarmTiles.every(p=>level.map[p.y][p.x]==='dwarvengalleryalarm'),
              'three-wide visible alarm threshold at gallery entrance')
            check([...gallery.bars,...gallery.farBars].every(p=>level.map[p.y][p.x]==='dwarvenprisonbars'),
              'continuous side and rear bars; no side prison doors')
            check(level.map[gallery.farDoor.y][gallery.farDoor.x]==='dwarvenprisondoorclosed' &&
              room.internalDoors.filter(d=>d.kind==='galleryPrison').length===1,
              'exactly one central prison door guards both connected bays and chest')
            const monsters = enemies.filter(e => e.alive && e.level === z &&
              e.dungeonRoomId === room.id && ['gallery0','gallery1'].includes(e.dungeonRole))
            check(monsters.length === gallery.shooterSpots.flat().length &&
              gallery.bays.every((bay,i)=>monsters.filter(e=>e.dungeonRole==='gallery'+i).length===Math.ceil(bay.length/6)),
              'one real shooter per six bay cells on both sides')
            check(monsters.every(e => enemyIsShooter(e) && e.shotsRemaining > 0),
              'all gallery shooters can attack with ammunition')
            check(new Set(monsters.map(e=>e.baseName)).size===1 &&
              monsters.every(e=>['Goblin','Kobold'].includes(e.baseName)),
              'both barred gallery bays belong to the same species')
            check(caveDecorations.some(d=>d.level===z&&d.kind==='fishbone'&&
              gallery.bays.flat().some(p=>d.x===p.x&&d.y===p.y)),
              'fish remains appear behind gallery bars')
            geared += monsters.filter(e => e.equipment).length
            prefixed += monsters.filter(e => e.prefix).length
            check(monsters.every(e => e.humanoid && Number.isFinite(e.gearScale) &&
              (!e.equipment || e.equipment.kind === 'weapon' || e.equipment.kind === 'armor' || e.equipment.kind === 'shield')),
              'gallery guards use ordinary humanoid equipment rules')
            check(gallery.shooterSpots.flat().every(p => gallery.fireTargets.some(t =>
              dungeonClearProjectileLine(level.map,p,t))), 'clear lanes through bars')
            const reward = groundItems.filter(g => g.level === z && g.galleryReward && g.dungeonRoomId === room.id)
            check(reward.length === 1 && reward[0].kind === 'chest' && !reward[0].opened,
              'exactly one unopened gallery reward chest')
            check(reward[0].x === gallery.chest.x && reward[0].y === gallery.chest.y,
              'gallery chest is inside its terminal alcove')
            const entrance = level.caves[0].entrances[0]
            const withoutDoor = dungeonWalkDistancesWithDoorTraversal(level.map,entrance,
              new Set([keyXY(gallery.farDoor.x,gallery.farDoor.y)]),true)
            check(!withoutDoor.has(keyXY(gallery.chest.x,gallery.chest.y)),
              'the terminal door cannot be bypassed diagonally')
          }
        }
        const before = JSON.stringify(dungeonPackageLevels('dwarvenRuins').map(({level,z}) => ({
          z, rooms:level.rooms.filter(r=>r.gallery).map(r=>r.gallery),
          shooters:enemies.filter(e=>e.alive&&e.level===z&&['gallery0','gallery1'].includes(e.dungeonRole))
            .map(e=>({id:e.id,role:e.dungeonRole,shots:e.shotsRemaining,x:e.x,y:e.y,
              equipment:e.equipment,prefix:e.prefix,hp:e.hp,maxHp:e.maxHp,gearScale:e.gearScale})),
          rewards:groundItems.filter(g=>g.level===z&&g.galleryReward)
        })))
        const rngBefore = rngState
        loadGameFromObject(JSON.parse(JSON.stringify(buildSaveObject())), {isReplayInit:true})
        const after = JSON.stringify(dungeonPackageLevels('dwarvenRuins').map(({level,z}) => ({
          z, rooms:level.rooms.filter(r=>r.gallery).map(r=>r.gallery),
          shooters:enemies.filter(e=>e.alive&&e.level===z&&['gallery0','gallery1'].includes(e.dungeonRole))
            .map(e=>({id:e.id,role:e.dungeonRole,shots:e.shotsRemaining,x:e.x,y:e.y,
              equipment:e.equipment,prefix:e.prefix,hp:e.hp,maxHp:e.maxHp,gearScale:e.gearScale})),
          rewards:groundItems.filter(g=>g.level===z&&g.galleryReward)
        })))
        check(before === after && rngState === rngBefore, 'save/restore preserves gallery without reroll')
        rotateGeneratedWorld(1)
        check(validateDwarvenRuinsStratum().ok, 'rotation preserves gallery geometry and reachability')
      }
      check(seen >= 3, 'fixed seeds exercised multiple galleries')
      check(geared>0&&prefixed>0,'fixed seeds include equipped and prefixed gallery guards')
    })()`))
  })
})
