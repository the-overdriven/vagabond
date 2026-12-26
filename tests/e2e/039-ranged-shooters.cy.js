function beginShooterGame() {
  cy.viewport(1440, 900)
  cy.visit('/')
  cy.get('#raceOverlay .panelbox').should('be.visible')
  cy.window().then(win => win.eval('WORLD_SEED = 42424242; rngState = WORLD_SEED'))
  cy.get('#raceName').clear().type('Shooter Tester')
  cy.get('#worldSizeSelect').select('XS')
  cy.get('#btnBegin').click()
  cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
  cy.get('#raceOverlay').should('not.have.class', 'show')
  cy.window().then(win => win.eval(`(() => {
    window.rangedAssert = (condition, message) => { if (!condition) throw new Error(message) }
    window.resetRangedArena = () => {
      replayAnimationsDisabled = true
      replayRecording = false; replayPlaying = false; replaySimulationMode = false; activeReplay = null
      currentZ = 0; map = surfaceMap; raceOpen = false
      deathTransition = null; cameraAnimating = false; attackAnim = null
      mapOpen = false; invOpen = false; tradeOpen = false
      projectileAnims = []; damageAnims = []; fxAnims = []
      for (let y = 25; y <= 60; y++) for (let x = 25; x <= 60; x++) {
        map[y][x] = 'grass'; discovered[y][x] = true; grasslandTrees.delete(keyXY(x, y))
      }
      player.x = 40; player.y = 40; player.hp = 1000; player.maxHp = 1000
      player.baseDef = 0; player.baseSpd = 3; player.godMode = false; player.invisibleTurns = 0
      player.freezing = {active:false, turns:0}; player.curseDebuffs = []
      player.equip.weapon = null; player.equip.shield = null; player.equip.armor = null
      enemies = []; npcs = []; groundItems = []; occupied = new Set()
      turnCount = 0; consecutiveWaitTurns = 0; spawnPoint = {x:120,y:120}
    }
    window.makeShooter = (name='Skeleton', dx=3, extra={}) => {
      const tmpl = ENEMY_TEMPLATE_BY_NAME[name]
      const ability = shooterAbilityForTemplate(tmpl)
      const e = {
        id: extra.id || 'ranged-test', name, baseName:name, tier:tmpl.tier, level:0,
        hp:200, maxHp:200, atk:tmpl.atk, def:tmpl.def, spd:tmpl.spd,
        aggro:extra.aggro ?? 4, abilities: tmpl.abilities.filter(a => a !== 'evades'), humanoid:!!tmpl.humanoid, x:player.x + dx, y:player.y, homeX:player.x + dx, homeY:player.y,
        homeTileType:'grass', alive:true, wander:false, aware:extra.aware ?? true,
        alarmed:!!extra.alarmed, alarmedZ:extra.alarmed ? 0 : null,
        alarmedLevelKind:extra.alarmed ? currentLevelKind() : null,
        shooterAbility:extra.shooterAbility ?? ability, shotsRemaining:extra.shotsRemaining ?? 10,
        shooterMode:extra.shooterMode ?? 'ranged',
        equipment:extra.equipment ?? null, prefix:extra.prefix ?? null, crit:!!extra.crit,
        groundingLostAbilities:[],omensRootUntil:0,omensCurseUntil:0,omensWeakenUntil:0,spiritsWeakenUntil:0,
        poisonTurns:0,poisonDamageRemaining:0,poisonDamagePerTurn:0,poisonAppliedTurn:-1,
        ...extra
      }
      enemies.push(e); occupied.add(keyXY(e.x,e.y)); return e
    }
    resetRangedArena()
  })()`))
}

describe('Ranged shooter monster variants', () => {
  beforeEach(beginShooterGame)

  it('raises and recalls shields from inventory and intercepts a thrown boulder', () => {
    cy.window().then(win => win.eval(`(() => {
      const shield = (name,def,inlaidCrystal) => ({kind:'shield',base:name,name,def,tier:
        SHIELDS.find(base=>base.name===name).tier,...(inlaidCrystal ? {inlaidCrystal} : {})})
      player.inventory=[makeArtifactTrinket('Mallet',ARTIFACT_EFFECTS[0],0,'shields_up'),
        shield('Tower Shield',8,'aquamarine'),shield('Buckler',2)]
      toggleInv(true)
    })()`))
    cy.contains('#invList .invitem', 'Mallet of Shields Up').contains('button', /^Use$/).click()
    cy.get('#invOverlay').should('not.have.class','show')
    cy.window().then(win => win.eval(`(() => {
      window.checkShieldOrbitLayout=()=>{
        const game=canvas.getBoundingClientRect(), orbit=shieldOrbitView.getBoundingClientRect()
        rangedAssert(['left','top','width','height'].every(key=>Math.abs(game[key]-orbit[key])<1),
          'the shield overlay lines up with the game canvas')
        rangedAssert(getComputedStyle(shieldOrbitView).pointerEvents==='none',
          'the shield overlay does not intercept game input')
      }
      checkShieldOrbitLayout()
    })()`))
    cy.viewport(390,844)
    cy.window().should(win => win.eval('checkShieldOrbitLayout()'))
    cy.viewport(1440,900)
    cy.window().then(win => win.eval(`(async () => {
      const originalDraw=shieldOrbitCtx.fillText
      const originalMode=USE_TILE_IMAGES, originalInvisibility=player.invisibleTurns
      const paints=[]
      try {
        USE_TILE_IMAGES=false;player.invisibleTurns=10
        shieldOrbitCtx.fillText=function(text,x,y,...rest) {
          if(text==='⬟') paints.push({x,y,alpha:this.globalAlpha})
          return originalDraw.call(this,text,x,y,...rest)
        }
        render()
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        rangedAssert(paints.length>=4 && paints.every(p=>p.alpha===1),
          'idle shields are repainted at full opacity even while the hero is invisible')
        rangedAssert(paints[0].x!==paints[2].x || paints[0].y!==paints[2].y,
          'the shield orbit keeps moving without player or mouse input')
      } finally {
        shieldOrbitCtx.fillText=originalDraw
        USE_TILE_IMAGES=originalMode;player.invisibleTurns=originalInvisibility
      }
      const cyclops=makeShooter('Cyclops')
      const originalDamage=damageRoll, originalChance=chance, originalPick=pick
      try {
        damageRoll=()=>9;chance=()=>false
        pick=choices=>choices.find(item=>item.inlaidCrystal==='aquamarine') || choices[0]
        enemyRangedAttackPlayer(cyclops,clearProjectilePath(cyclops))
      } finally { damageRoll=originalDamage;chance=originalChance;pick=originalPick }
      rangedAssert(cyclops.shotsRemaining===9&&player.hp===1000,'the orbit absorbs the entire boulder')
      rangedAssert(player.orbitingShields.length===2,'fractional reduction keeps the aquamarine shield intact')
      toggleInv(true)
    })()`))
    cy.contains('#invList .orbiting-shield','Tower Shield').find('button').click()
    cy.window().then(win => win.eval(`rangedAssert(
      player.inventory.some(item=>item.base==='Tower Shield'&&item.inlaidCrystal==='aquamarine'),
      'recalling restores the same shield with its crystal')`))
  })

  it('activates Call to Arms, recovers a weapon and animates the remaining weapon', () => {
    cy.window().then(win => win.eval(`(() => {
      for (const [dx,dy] of DIRS8) map[player.y+dy][player.x+dx]='cavewall'
      map[40][41]=map[40][39]='grass'
      const dagger=()=>baseWeaponItem(WEAPONS.find(w=>w.name==='Dagger'))
      player.inventory=[makeArtifactTrinket('Mallet',ARTIFACT_EFFECTS[0],0,'call_to_arms'),dagger(),dagger()]
      toggleInv(true)
    })()`))
    cy.contains('#invList .invitem','Mallet of Call to Arms').contains('button',/^Use$/).click()
    cy.get('#invOverlay').should('not.have.class','show')
    cy.window().then(win => win.eval(`(() => {
      rangedAssert(ArtifactCraftwork.weaponAt(41,40)&&ArtifactCraftwork.weaponAt(39,40),'both daggers rise')
      rangedAssert(tileInspectInfo(41,40).html.includes('Dagger') &&
        !tileInspectInfo(41,40).html.includes('Animated Weapon'),'the inspect tooltip uses the animated weapon name')
    })()`))
    cy.get('body').trigger('keydown',{key:'d',code:'KeyD',eventConstructor:'KeyboardEvent'})
    cy.window().should(win => win.eval(`rangedAssert(player.x===40 && turnCount===2 &&
      player.inventory.some(item=>item.base==='Dagger') && !ArtifactCraftwork.weaponAt(41,40),
      'bumping recovers the exact weapon without moving the player')`))
    cy.window().then(win => win.eval(`(async () => {
      replayAnimationsDisabled=false
      map[40][38]=map[40][37]='grass'
      window.flyingPrey=makeShooter('Giant Rat',-3,{hp:1,omensRootUntil:turnCount+10})
      window.spareDagger=ArtifactCraftwork.weaponAt(39,40)
      await skipTurn()
      const step=flyingWeaponAnims.get(spareDagger)
      rangedAssert(spareDagger.x===38 && step?.fromX===39 && step.toX===38,
        'walking commits the next tile and queues a smooth step')
    })()`))
    cy.window().should(win => win.eval(`rangedAssert(!flyingWeaponAnims.has(spareDagger),
      'the shared frame loop finishes the step')`))
    cy.window().then(win => win.eval(`(async () => {
      const originalChance=chance
      const originalPlay=LootAudio.play, weaponSounds=[]
      LootAudio.play=(cue,delay)=>weaponSounds.push([cue,delay])
      try {
        chance=p=>p===0.6
        await skipTurn()
      } finally {chance=originalChance;LootAudio.play=originalPlay}
      const swing=flyingWeaponAnims.get(spareDagger)
      rangedAssert(!flyingPrey.alive && !ArtifactCraftwork.weaponAt(38,40) && swing?.attack,
        'lethal damage resolves immediately and the swing keeps its sprite')
      rangedAssert(damageAnims.some(p=>p.x===37 && p.y===40 && p.color===RENDER_STYLE.damage.enemyHit && p.delay>0),
        'the ordinary damage number waits for impact')
      rangedAssert(weaponSounds.some(([cue,delay])=>cue==='combatPierce'&&delay>0),
        'the flying dagger hit plays its weapon-type impact cue at the lunge impact')
    })()`))
  })

  it('uses configured eligibility, rolls once, and preserves exact ammo in save/replay state', () => {
    cy.window().then(win => win.eval(`(() => {
      resetRangedArena()
      const expected = {
        Monkey:'shooterStones', Goblin:'shooterStones', Cyclops:'shooterBigStones', Kobold:'shooterArrows',
        'Lizard Man':'shooterArrows', Nymph:'shooterArrows', Centaur:'shooterArrows', Skeleton:'shooterArrows'
      }
      for (const [name, ability] of Object.entries(expected)) {
        rangedAssert(shooterAbilityForTemplate(ENEMY_TEMPLATE_BY_NAME[name]) === ability, name+' ability')
      }
      rangedAssert(shooterAbilityForTemplate(ENEMY_TEMPLATE_BY_NAME.Wolf) === null, 'Wolf must not be eligible')
      rangedAssert(RANGED_CONFIG.shooterChance === 0.5 && RANGED_CONFIG.startingShots === 10, 'configured chance/ammo')
      rangedAssert(RANGED_CONFIG.abilities.shooterStones.atk === 3 && RANGED_CONFIG.abilities.shooterBigStones.atk === 3 && RANGED_CONFIG.abilities.shooterArrows.atk === 5, 'projectile ATK config')

      const original = rng; let calls = 0
      try {
        rng = () => { calls++; return 0.499999 }
        const e = {name:'Skeleton',baseName:'Skeleton'}
        initializeEnemyShooter(e, ENEMY_TEMPLATE_BY_NAME.Skeleton)
        rangedAssert(e.shooterAbility === 'shooterArrows' && e.shotsRemaining === 10 &&
          e.shooterMode === 'ranged', 'eligible spawn begins with ranged weapon equipped')
        initializeEnemyShooter(e, ENEMY_TEMPLATE_BY_NAME.Skeleton)
        rangedAssert(calls === 1 && e.shotsRemaining === 10, 'shooter roll happens only once')
        const wolf = {name:'Wolf',baseName:'Wolf'}
        initializeEnemyShooter(wolf, ENEMY_TEMPLATE_BY_NAME.Wolf)
        rangedAssert(calls === 1 && !wolf.shooterAbility && wolf.shotsRemaining === 0, 'noneligible consumes no shooter roll')
        rng = () => { calls++; return 0.5 }
        const melee = {name:'Skeleton',baseName:'Skeleton'}
        initializeEnemyShooter(melee, ENEMY_TEMPLATE_BY_NAME.Skeleton)
        rangedAssert(calls === 2 && !melee.shooterAbility && melee.shotsRemaining === 0, 'roll at 50% boundary stays melee')
        rng = () => { calls++; return 0 }
        initializeEnemyShooter(melee, ENEMY_TEMPLATE_BY_NAME.Skeleton)
        rangedAssert(calls === 2 && !melee.shooterAbility && melee.shotsRemaining === 0, 'failed shooter roll is never retried')
      } finally { rng = original }

      resetRangedArena()
      const inv=player.inventory, originalTurn=enemyTurn, originalNpc=npcTurn
      try {
        const archer=makeShooter('Skeleton',3,{shotsRemaining:7})
        const thrower=makeShooter('Goblin',4,{shotsRemaining:4})
        player.inventory=[makeArtifactTrinket('Spoon',ARTIFACT_EFFECTS[0],0,'leaky_quiver')]
        enemyTurn=()=>{turnCount++};npcTurn=()=>{}
        rangedAssert(ArtifactProfanum.activate(0),'Leaky Quiver activates against visible shooters')
        rangedAssert(archer.shotsRemaining===0&&thrower.shotsRemaining===0&&archer.shooterMode==='melee',
          'arrows and small stones exhausted, melee ready')
        rangedAssert(groundItems.length===1&&groundItems[0].item?.count===7&&groundItems[0].item?.kind==='arrows',
          'exact arrow ammo drops, no stone items')
        rangedAssert(!ArtifactProfanum.activate(0),'shared cooldown prevents repeat')
      } finally {enemyTurn=originalTurn;npcTurn=originalNpc;player.inventory=inv}
      resetRangedArena()
      const oldLog=log, modeMessages=[]
      try {
        log=message=>modeMessages.push(message)
        const archer=makeShooter('Skeleton',3,{name:'Sturdy Skeleton',
          equipment:{kind:'weapon',base:'Dagger',name:'Enchanted Dagger'},shooterMode:'ranged'})
        rangedAssert(switchEnemyShooterMode(archer,'melee'), 'archer readies melee')
        rangedAssert(modeMessages.some(msg=>msg.includes('Sturdy Skeleton puts away its bow') &&
          msg.includes('Dagger') && !msg.includes('Enchanted')),
          'weapon switching names only base bow and melee weapon')
        const thrower=makeShooter('Goblin',4,{shooterMode:'ranged'})
        rangedAssert(switchEnemyShooterMode(thrower,'melee'), 'thrower readies melee')
        rangedAssert(modeMessages.some(msg=>msg.includes('stops hurling stones')),
          'stone throwers do not claim to put away a bow')
      } finally {log=oldLog}
      resetRangedArena()
      const shooter = makeShooter('Skeleton', 3, {id:'persist-shooter',shotsRemaining:7,shooterMode:'melee'})
      const save = JSON.parse(JSON.stringify(buildSaveObject()))
      rangedAssert(save.version === self.VAGABOND_SAVE_VERSION, 'save version')
      rangedAssert(save.enemies.find(e=>e.id==='persist-shooter').shotsRemaining === 7, 'save exact ammo')
      rangedAssert(save.enemies.find(e=>e.id==='persist-shooter').shooterMode === 'melee', 'save equipped attack mode')
      shooter.shotsRemaining = 1; shooter.shooterMode = 'ranged'
      loadGameFromObject(save)
      const loaded = enemies.find(e=>e.id==='persist-shooter')
      rangedAssert(loaded.shooterAbility === 'shooterArrows' && loaded.shotsRemaining === 7, 'load exact ammo')
      rangedAssert(loaded.shooterMode === 'melee', 'load equipped attack mode')
      startReplayRecording()
      const snap = replayData.initialState.enemies.find(e=>e.id==='persist-shooter')
      rangedAssert(snap.shooterAbility === 'shooterArrows' && snap.shotsRemaining === 7, 'replay starting state exact ammo')
      rangedAssert(snap.shooterMode === 'melee', 'replay starting mode')
      replayRecording = false; replayData = null
      return true
    })()`)).should('equal', true)
  })

  it('uses one deterministic line for FOV/projectiles and blocks terrain/ground creatures correctly', () => {
    cy.window().then(win => win.eval(`(() => {
      resetRangedArena()
      const e = makeShooter('Skeleton', 4)
      const clear = () => !!clearProjectilePath(e)
      rangedAssert(clear(), 'empty line must be clear')
      rangedAssert(UndergroundFov.canSee(map,e.x,e.y,player.x,player.y), 'FOV line must see across open ground')
      occupied.delete(keyXY(e.x,e.y)); e.y=player.y+4; occupied.add(keyXY(e.x,e.y))
      rangedAssert(clear() && shooterCanSeePlayer(e), 'diagonal shots are allowed on a clear line')
      occupied.delete(keyXY(e.x,e.y)); e.y=player.y; occupied.add(keyXY(e.x,e.y))

      for (const tile of ['forest','ancientForest','dwarvenstatue','cavewall']) {
        map[player.y][player.x+2] = tile; rangedAssert(!clear(), tile+' blocks projectile')
        map[player.y][player.x+2] = 'grass'
      }
      grasslandTrees.add(keyXY(player.x+2,player.y)); rangedAssert(!clear(), 'grassland tree blocks projectile')
      grasslandTrees.delete(keyXY(player.x+2,player.y))

      map[player.y][player.x+2] = 'hill'; rangedAssert(!clear(), 'hill blocks from low ground')
      map[e.y][e.x] = 'hill'; rangedAssert(clear(), 'shooter standing on hill shoots over intermediate hill')
      map[e.y][e.x] = 'grass'; map[player.y][player.x+2] = 'grass'

      const blocker = {id:'blocker',name:'Wolf',baseName:'Wolf',x:player.x+2,y:player.y,level:0,alive:true,abilities: [],}
      enemies.push(blocker); occupied.add(keyXY(blocker.x,blocker.y)); rangedAssert(!clear(), 'ground monster blocks')
      blocker.abilities = ['fly']; rangedAssert(clear(), 'flying monster does not block')
      enemies.splice(enemies.indexOf(blocker),1); occupied.delete(keyXY(blocker.x,blocker.y))
      npcs.push({name:'Old Hunter',x:player.x+2,y:player.y}); rangedAssert(!clear(), 'NPC blocks')
      npcs = []

      map[player.y][player.x] = 'forest'; rangedAssert(clear(), 'target forest tile itself does not block')
      map[player.y][player.x] = 'hill'; rangedAssert(clear(), 'target hill tile itself does not block')
      map[player.y][player.x] = 'grass'; map[e.y][e.x] = 'forest'; rangedAssert(clear(), 'shooter blocking tile itself does not block')
      return true
    })()`)).should('equal', true)
  })

  it('resolves fixed projectile damage, doubled dodge, crit/glancing, ammo and non-lunge visuals', () => {
    cy.window().then(win => win.eval(`(() => {
      resetRangedArena()
      const original = rng
      const useRolls = values => { let rolls=values.slice(); rng=()=>rolls.length?rolls.shift():0.99 }
      try {
        let e = makeShooter('Skeleton',3,{atk:99,prefix:'Brutal',equipment:{kind:'weapon',base:'Test Bowless Weapon',atk:100,grace:99}})
        player.equip.weapon={kind:'weapon',name:'Slow Test Weapon',base:'Club',atk:1,grace:0}
        let before = player.hp; useRolls([0.99,0.5,0.99])
        enemyRangedAttackPlayer(e, clearProjectilePath(e))
        rangedAssert(before-player.hp === 5, 'arrow uses fixed 5 ATK, not monster/prefix/weapon ATK')
        rangedAssert(e.shotsRemaining === 9, 'ordinary hit consumes one ammo and GRACE grants no extra shot')

        resetRangedArena(); e=makeShooter('Goblin',3,{atk:99})
        before=player.hp; useRolls([0.99,0.5,0.99]); enemyRangedAttackPlayer(e,clearProjectilePath(e))
        rangedAssert(before-player.hp === 3, 'stone uses fixed 3 ATK')

        resetRangedArena(); e=makeShooter('Skeleton',3)
        player.baseSpd=enemySpd(e) - (playerSpd()-player.baseSpd)
        rangedAssert(Math.abs(rangedDodgeChance(e) - 0.30) < 1e-9, 'equal-speed ranged dodge is 2x melee 15%')
        player.baseSpd = 100; rangedAssert(rangedDodgeChance(e) === 1, 'ranged dodge respects cap')

        resetRangedArena(); e=makeShooter('Skeleton',3); player.baseDef=1000
        before=player.hp; useRolls([0.99,0,0.99]); enemyRangedAttackPlayer(e,clearProjectilePath(e))
        rangedAssert(before-player.hp === 1, 'genuine normal hit minimum is 1')

        resetRangedArena(); e=makeShooter('Skeleton',3); player.baseDef=1000
        player.equip.armor={kind:'armor',name:'Test Armor',base:'Robe',def:0}
        before=player.hp; useRolls([0.99,0,0,0.99]); enemyRangedAttackPlayer(e,clearProjectilePath(e))
        rangedAssert(before-player.hp === 0 && e.shotsRemaining===9, 'zero-damage glancing hit stays zero and consumes ammo')

        resetRangedArena(); e=makeShooter('Skeleton',3)
        player.equip.armor={kind:'armor',name:'Test Armor',base:'Robe',def:0}
        before=player.hp; useRolls([0.99,0,0.5,0]); enemyRangedAttackPlayer(e,clearProjectilePath(e))
        rangedAssert(before-player.hp === 1, 'glancing and critical rolls are mutually exclusive')

        resetRangedArena(); e=makeShooter('Skeleton',3)
        before=player.hp; useRolls([0.99,0.5,0]); enemyRangedAttackPlayer(e,clearProjectilePath(e))
        rangedAssert(before-player.hp === 10, 'critical doubles fixed arrow damage')

        resetRangedArena(); e=makeShooter('Skeleton',3,{shotsRemaining:2})
        const oldInventory=player.inventory
        player.inventory=[{kind:'artifact',artifactSlot:'trinket',noun:'Spoon',abilityId:'arrow_catcher',identified:false},
          {kind:'artifact',artifactSlot:'trinket',noun:'Crown',abilityId:'arrow_catcher',identified:false}]
        useRolls([0,0.24]); enemyRangedAttackPlayer(e,clearProjectilePath(e))
        rangedAssert(e.shotsRemaining===1 && player.inventory.find(i=>i.kind==='arrows')?.count===1,
          'an unidentified Arrow Catcher recovers one spent arrow, even with duplicate copies')
        useRolls([0,0.25]); enemyRangedAttackPlayer(e,clearProjectilePath(e))
        rangedAssert(e.shotsRemaining===0 && player.inventory.find(i=>i.kind==='arrows')?.count===1,
          '25 percent boundary and no repeated recovery')
        resetRangedArena(); e=makeShooter('Goblin',3)
        useRolls([0,0]); enemyRangedAttackPlayer(e,clearProjectilePath(e))
        rangedAssert(player.inventory.find(i=>i.kind==='arrows')?.count===1,'stones are not arrows')
        player.inventory=oldInventory
        resetRangedArena(); e=makeShooter('Kobold',4,{shotsRemaining:8})
        const arrowsBefore=player.inventory.filter(i=>i.kind==='arrows').reduce((n,i)=>n+i.count,0)
        e.hp=0;killEnemy(e,false,'trap')
        rangedAssert(player.inventory.filter(i=>i.kind==='arrows').reduce((n,i)=>n+i.count,0)===arrowsBefore &&
          groundItems.some(g=>g.x===e.x&&g.y===e.y&&g.item?.kind==='arrows'&&g.item.count===8),
          'trap deaths leave remaining arrows at the body')

        resetRangedArena(); e=makeShooter('Skeleton',3,{shotsRemaining:2})
        before=player.hp; useRolls([0]); enemyRangedAttackPlayer(e,clearProjectilePath(e))
        rangedAssert(player.hp===before && e.shotsRemaining===1, 'dodged shot consumes ammo without damage')
        const originalPlay=LootAudio.play, sounds=[]
        try {
          for (const name of ['Skeleton','Goblin','Cyclops']) {
            resetRangedArena(); const shooter=makeShooter(name,3)
            replayAnimationsDisabled=false; LootAudio.play=cue=>sounds.push(cue)
            useRolls([0]); enemyRangedAttackPlayer(shooter,clearProjectilePath(shooter))
          }
          rangedAssert(sounds.join(',')==='projectileMiss,projectileMiss,projectileMiss',
            'dodged arrows, stones and boulders use the projectile miss cue')
          for (const def of [1000,0]) {
            resetRangedArena(); const shooter=makeShooter('Kobold',3)
            player.baseDef=def; player.equip.armor={kind:'armor',name:'Test Armor',base:'Robe',def:0}
            replayAnimationsDisabled=false; LootAudio.play=cue=>sounds.push(cue)
            useRolls([0.99,0,0.5,0.99]); enemyRangedAttackPlayer(shooter,clearProjectilePath(shooter))
            rangedAssert(sounds.at(-1)==='projectileMiss','glancing arrow uses flight cue')
          }
        } finally { LootAudio.play=originalPlay; replayAnimationsDisabled=true }
        resetRangedArena(); e=makeShooter('Skeleton',3,{shotsRemaining:1})
        before=player.hp; useRolls([0.99,0.5,0.99]); enemyRangedAttackPlayer(e,clearProjectilePath(e))
        rangedAssert(player.hp<before && e.shotsRemaining===0 && !enemyIsShooter(e), 'tenth/final shot resolves before exhaustion')
        rangedAssert(!tileInspectInfo(e.x,e.y).html.includes('shooter-marker'), 'exhausted tooltip drops bow')

        resetRangedArena(); e=makeShooter('Skeleton',3)
        player.invisibleTurns=10; before=player.hp; const hiddenAmmo=e.shotsRemaining
        useRolls([0]); rangedAssert(!enemyRangedAttackPlayer(e,clearProjectilePath(e)), 'direct ranged resolver rejects invisible target')
        rangedAssert(player.hp===before && e.shotsRemaining===hiddenAmmo, 'invisible rejection spends no ammo or RNG-resolved attack')

        resetRangedArena(); e=makeShooter('Skeleton',3)
        rangedAssert(tileInspectInfo(e.x,e.y).html.includes('shooter-marker'), 'active tooltip shows bow')
        rangedAssert(RENDER_STYLE.projectiles.arrow.image === 'img/projectiles/arrow.png', 'arrow sprite path')
        rangedAssert(RENDER_STYLE.projectiles.stone.image === 'img/projectiles/stone.png', 'stone sprite path')
        rangedAssert(RENDER_STYLE.projectiles.bigStone.image === 'img/projectiles/big-stone.png', 'big stone sprite path')
        for (const [name, projectile] of [['Monkey','stone'],['Goblin','stone'],['Cyclops','bigStone']]) {
          resetRangedArena(); const thrower=makeShooter(name,3)
          replayAnimationsDisabled=false; projectileAnims=[]
          useRolls([0]); enemyRangedAttackPlayer(thrower,clearProjectilePath(thrower))
          rangedAssert(projectileAnims[0]?.projectile===projectile && thrower.shotsRemaining===9, name+' projectile and ammo')
        }
        resetRangedArena(); e=makeShooter('Skeleton',3)
        replayAnimationsDisabled=false; USE_TILE_IMAGES=false; projectileAnims=[]; e.attackStart=undefined; attackAnim=null
        useRolls([0]); enemyRangedAttackPlayer(e,clearProjectilePath(e))
        rangedAssert(projectileAnims.length===1, 'projectile animation exists in ASCII mode')
        rangedAssert(e.attackStart===undefined && attackAnim===null, 'ranged shot creates no melee lunge')
        const anim = projectileAnims[0]
        render(anim.start - 5)
        rangedAssert(projectileAnims.length===1, 'pre-start animation frame is clamped instead of crashing')

        projectileAnims = [{
          path:[{x:44,y:42},{x:43,y:41},{x:42,y:41},{x:41,y:40},{x:40,y:40}],
          projectile:'arrow', start:1000, duration:1000
        }]
        const quarter = projectileVisualPosition(projectileAnims[0], 0.25)
        rangedAssert(Math.abs(quarter.x-43)<1e-9 && Math.abs(quarter.y-41.5)<1e-9,
          'projectile visuals interpolate directly between shooter and aim instead of stepping through traced cells')
        const originalRotate = ctx.rotate, angles = []
        ctx.rotate = angle => { angles.push(angle); return originalRotate.call(ctx, angle) }
        try {
          render(1100)
          render(1500)
          render(1900)
        } finally {
          ctx.rotate = originalRotate
        }
        rangedAssert(angles.length >= 3 && angles.every(angle => Math.abs(angle - angles[0]) < 1e-9), 'arrow keeps one orientation for the whole shot')
      } finally { rng=original; replayAnimationsDisabled=true }
      return true
    })()`)).should('equal', true)
  })

  it('presents shooters together without stacking dodges or changing deterministic combat', () => {
    cy.window().then(win => win.eval(`(() => {
      resetRangedArena()
      const a=makeShooter('Skeleton',3,{id:'volley-a'})
      const b=makeShooter('Skeleton',-3,{id:'volley-b'})
      const oldChance=chance
      try {
        replayAnimationsDisabled=false;replaySimulationMode=false
        clearEnemyAnims();projectileAnims=[];damageAnims=[]
        chance=()=>false
        const hpBefore=player.hp,ammoA=a.shotsRemaining,ammoB=b.shotsRemaining
        enemyRangedAttackPlayer(a,projectilePathBetween(a.x,a.y,player.x,player.y))
        enemyRangedAttackPlayer(b,projectilePathBetween(b.x,b.y,player.x,player.y))
        rangedAssert(projectileAnims.length===2&&Math.abs(projectileAnims[0].start-projectileAnims[1].start)<17,
          'both projectiles share one volley start')
        rangedAssert(player.hp<hpBefore&&a.shotsRemaining===ammoA-1&&b.shotsRemaining===ammoB-1,
          'each simultaneous shot still resolves its own damage and ammo')
        const spellPresentation=queueEnemyAttackPresentation(200)
        const afterSpell=queueEnemyAttackPresentation(200,true)
        rangedAssert(afterSpell.start>=spellPresentation.start+200+ENEMY_ATTACK_GAP_MS,
          'spells interrupt the volley before later shooters')
        clearEnemyAnims();projectileAnims=[];damageAnims=[]
        chance=()=>true
        const dodgedHp=player.hp
        enemyRangedAttackPlayer(a,projectilePathBetween(a.x,a.y,player.x,player.y))
        enemyRangedAttackPlayer(b,projectilePathBetween(b.x,b.y,player.x,player.y))
        rangedAssert(player.hp===dodgedHp&&playerProjectileDodges.length===1,
          'simultaneous dodges share one visible recoil without changing misses')
        rangedAssert(PLAYER_DODGE_ANIM_MS===108&&PROJECTILE_DODGE_LEAD_MS===84&&
          playerProjectileDodges[0].duration===108,'dodge recoil and anticipation are 40% quicker')
        const start=projectileAnims[0].start
        turnCount++
        const nextTurn=queueEnemyAttackPresentation(RANGED_CONFIG.projectileAnimationMs,true)
        rangedAssert(nextTurn.start>=start+RANGED_CONFIG.projectileAnimationMs,
          'a new enemy turn cannot reuse the preceding volley start')
      } finally {chance=oldChance;replayAnimationsDisabled=true;clearEnemyAnims()}
    })()`))
  })

  it('keeps shooter behavior inside normal AI priorities and uses current effective AGGRO', () => {
    cy.window().then(win => win.eval(`(() => {
      const original=rng
      try {
        rng=()=>0.99
        resetRangedArena(); let e=makeShooter('Skeleton',3,{aggro:4,aware:true}); let x=e.x
        enemyTurn(); rangedAssert(e.shotsRemaining===9 && e.x===x, 'inside range shoots without moving/kiting')

        resetRangedArena(); e=makeShooter('Skeleton',1,{aggro:4,aware:true})
        let beforeHp=player.hp; enemyTurn()
        rangedAssert(e.shotsRemaining===10 && e.shooterMode==='melee' && player.hp===beforeHp,
          'adjacent shooter spends first action readying melee weapon')
        enemyTurn()
        rangedAssert(player.hp<beforeHp && e.shotsRemaining===10, 'subsequent melee turn attacks without ammo use')

        resetRangedArena(); e=makeShooter('Skeleton',3,{aggro:4,aware:true,shooterMode:'melee'})
        x=e.x; beforeHp=player.hp; enemyTurn()
        rangedAssert(e.shooterMode==='ranged' && e.shotsRemaining===10 &&
          player.hp===beforeHp && e.x===x, 'switching back to bow costs an action without firing')
        enemyTurn()
        rangedAssert(e.shotsRemaining===9, 'following turn fires one arrow')

        resetRangedArena(); e=makeShooter('Skeleton',4,{aggro:4,aware:true}); x=e.x; enemyTurn()
        rangedAssert(e.shotsRemaining===10 && e.x!==x, 'exact outer AGGRO line chases even with clear aim')

        resetRangedArena(); e=makeShooter('Skeleton',3,{aggro:4,aware:true}); map[player.y][player.x+2]='forest'; x=e.x; enemyTurn()
        rangedAssert(e.shotsRemaining===10 && e.x!==x, 'blocked shot uses normal chase and spends no ammo')

        resetRangedArena(); e=makeShooter('Skeleton',3,{aggro:4,aware:true}); map[player.y][player.x+2]='boulder'; x=e.x; enemyTurn()
        rangedAssert(e.shotsRemaining===10 && e.x!==x, 'no FOV does not shoot')

        resetRangedArena(); e=makeShooter('Skeleton',3,{aggro:4,aware:true}); player.invisibleTurns=10; x=e.x; enemyTurn()
        rangedAssert(e.shotsRemaining===10 && e.x===x && !e.aware, 'invisible player is never shot or chased')

        resetRangedArena(); e=makeShooter('Skeleton',3,{aggro:3,aware:false}); x=e.x; enemyTurn()
        rangedAssert(e.alarmed && effectiveAggroRange(e)===5, 'first spotting alarms and expands effective AGGRO')
        rangedAssert(e.shotsRemaining===9 && e.x===x, 'same turn uses current enlarged AGGRO and shoots')

        resetRangedArena(); e=makeShooter('Skeleton',3,{aggro:4,aware:true,shotsRemaining:0}); x=e.x; enemyTurn()
        rangedAssert(e.x!==x, 'zero-ammo variant immediately uses normal monster chase')
      } finally { rng=original }
      return true
    })()`)).should('equal', true)
  })

  it('replays the same firing decision, RNG result and ammunition consumption', () => {
    cy.window().then(win => win.eval(`(async () => {
      resetRangedArena(); replayAnimationsDisabled=true
      const e=makeShooter('Skeleton',3,{id:'replay-shooter',aggro:4,aware:true,shotsRemaining:7})
      rngState=1357911; startReplayRecording(); skipTurn()
      const recorded=JSON.parse(JSON.stringify(replayData))
      const expected={hp:player.hp,shots:enemies.find(x=>x.id==='replay-shooter').shotsRemaining,x:e.x,y:e.y}
      rangedAssert(expected.shots===6, 'recording fired exactly once')
      loadGameFromObject(recorded.initialState,{isReplayInit:true})
      replayAnimationsDisabled=true; replaySimulationMode=true; activeReplay=recorded
      replayPlaying=true; replayRecording=false; replayRngIndex=0; replayActionIndex=0
      try {
        await runReplayAction(recorded.actions[0])
        const replayed=enemies.find(x=>x.id==='replay-shooter')
        rangedAssert(player.hp===expected.hp && replayed.shotsRemaining===expected.shots && replayed.x===expected.x && replayed.y===expected.y, 'replayed shooter state matches')
        rangedAssert(replayRngIndex===recorded.rng.length, 'replay consumes identical RNG')
      } finally {
        replayPlaying=false; replaySimulationMode=false; activeReplay=null; replayRecording=false; replayData=null
      }
      return true
    })()`)).should('equal', true)
  })
})
