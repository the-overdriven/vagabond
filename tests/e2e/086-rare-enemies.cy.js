describe('Rare monster templates and ultra-rare uniqueness', () => {
  const expected = {
    'Vampire': {tier:4, rarity:0.01},
    'Tokka': {tier:2, rarity:0.1},
    'Myrka': {tier:3, rarity:0.02},
    'Skerva': {tier:3, rarity:0.1},
    'Kveld': {tier:3, rarity:0.1},
    'Tulla': {tier:3, rarity:0.1},
    'Grivel': {tier:3, rarity:0.1},
    'Grivkin': {tier:2, rarity:0.1},
    'GAUR': {tier:4, rarity:0.02},
    'DRUSK': {tier:4, rarity:0.02},
    'NULK': {tier:4, rarity:0.02},
    'Giant Toad': {tier:1, rarity:0.15},
    'SKELD': {tier:4, rarity:0.02},
    'Bog Spitter': {tier:3, rarity:0.1},
    'Thornmaw': {tier:3, rarity:0.1},
    'Spineback': {tier:4, rarity:0.1},
    'NHALUUN': {tier:4, rarity:0.02},
    'MIREHOWL': {tier:4, rarity:0.02},
    'ASHFANG': {tier:4, rarity:0.02},
    'Murkspawn': {tier:2, rarity:0.1},
  }

  it('preserves exact species names and current rare balance, with valid spawn biomes', () => {
    cy.request('/content/enemy_templates.json').then(({body}) => {
      expect(new Set(body.map(template => template.name)).size, 'enemy names remain unique').to.equal(body.length)
      const byName = new Map(body.map(template => [template.name, template]))
      const unique=['NULK','SKELD','DRUSK','GAUR','ASHFANG','MIREHOWL','NHALUUN']
      expect(body.filter(t=>t.ultraRare===true).map(t=>t.name).sort(),
        'only the requested seven species have the explicit flag').to.deep.equal(unique.sort())
      expect(body.every(t=>t.ultraRare===undefined || t.ultraRare===true),
        'other templates omit the flag').to.equal(true)
      const validBiomes = new Set(['grass', 'forest', 'hill', 'sand', 'snow', 'river', 'lava', 'cave', 'swamp'])
      const surfaceBiomes = new Set(['grass', 'forest', 'hill', 'sand', 'snow', 'river', 'lava', 'swamp'])

      for (const [name, {tier, rarity}] of Object.entries(expected)) {
        const template = byName.get(name)
        expect(template, `${name} template`).to.exist
        expect(template.name).to.equal(name)
        expect(template.rarity, `${name} rarity`).to.equal(rarity)
        expect(template.tier, `${name} tier`).to.equal(tier)
        expect(template.hp, `${name} hp`).to.be.greaterThan(0)
        expect(template.atk, `${name} atk`).to.be.greaterThan(0)
        expect(template.def, `${name} def`).to.be.at.least(0)
        expect(template.spd, `${name} spd`).to.be.greaterThan(0)
        expect(template.grace, `${name} grace`).to.be.greaterThan(0)
        expect(template.biomes, `${name} biomes`).to.be.an('array').and.not.be.empty
        for (const biome of template.biomes) expect(validBiomes.has(biome), `${name} biome ${biome}`).to.equal(true)
        expect(template.biomes.some(biome => surfaceBiomes.has(biome)), `${name} has a surface biome`).to.equal(true)
      }
    })
  })

  it('defines a deterministic XP bonus for every monster ability', () => {
    cy.request('/content/enemy_templates.json').then(({body:templates}) => {
      cy.request('/content/monster_xp_weights.json').then(({body:weights}) => {
        const abilities = new Set(templates.flatMap(t => t.abilities || []))
        for (const ability of abilities) {
          expect(weights.abilityBonuses, `XP weight for ${ability}`).to.have.property(ability)
          expect(weights.abilityBonuses[ability], `${ability} XP`).to.be.at.least(0)
        }
        expect(weights.statWeights.atk).to.be.greaterThan(weights.statWeights.spd)
        expect(weights.statWeights.def).to.be.greaterThan(weights.statWeights.grace)
        expect(weights.abilityBonuses.shooterArrows).to.be.lessThan(weights.abilityBonuses.rupture)
        expect(weights.abilityBonuses.shooterStones).to.be.lessThan(weights.abilityBonuses.deathBolt)
      })
    })
  })

  it('spawns ultra-rare species at most once across surface and underground for the DRUSK regression seed', () => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.window().then(win => win.eval(`(async () => {
      const check = (ok, msg) => {if (!ok) throw new Error(msg)}
      replayRecording=false;replayPlaying=false;replayAnimationsDisabled=true
      applyWorldTraits([], 'M');WORLD_SEED=1318026413;rngState=WORLD_SEED
      await generateNewWorld()
      const ultra=enemies.filter(e=>ENEMY_TEMPLATE_BY_NAME[e.baseName]?.ultraRare===true)
      const species=ultra.map(e=>e.baseName)
      check(new Set(species).size===species.length,'ultra-rare species are unique world-wide')
      const strongholdZ=new Set([-3,...dungeonPackageLevels('dwarvenRuins').map(r=>r.z)])
      check(!ultra.some(e=>e.levelKind==='chain' && strongholdZ.has(e.level)),
        'no ultra-rare beasts inhabit the Fort or Ruins')
      const cfg=dungeonPackageConfig('dwarvenRuins').encounters
      check(!dungeonEncounterTemplatesForDepth('dwarvenRuins',-6,cfg).some(t=>t.ultraRare),
        'tier-four Ruins pool excludes even unspawned ultra-rare species')
      check(dungeonEncounterTemplatesForDepth('dwarvenRuins',-6,cfg).some(t=>t.name==='Spineback'),
        'ordinary rare cave predators remain eligible')
      check(enemies.some(e=>e.baseName==='Vampire' && e.level<0),'guaranteed underground Vampire')
      check(naturalSpawnEligible(ENEMY_TEMPLATE_BY_NAME.Vampire),'Vampire can spawn again')
      check(naturalSpawnEligible(ENEMY_TEMPLATE_BY_NAME.Myrka),'Myrka can spawn again')
      check(enemies.filter(e=>e.ordinarySurface).length>=100,'surface population is not reduced by rare exclusions')
      check(naturalSpawnEligible(ENEMY_TEMPLATE_BY_NAME['Giant Toad']),'rarity 0.1 remains repeatable')
      const before=JSON.stringify({rngState,ultra:ultra.map(e=>({name:e.baseName,id:e.id,level:e.level,x:e.x,y:e.y}))})
      const saved=JSON.parse(JSON.stringify(buildSaveObject()))
      loadGameFromObject(saved,{isReplayInit:true})
      const restored=enemies.filter(e=>ENEMY_TEMPLATE_BY_NAME[e.baseName]?.ultraRare===true)
      check(JSON.stringify({rngState,ultra:restored.map(e=>({name:e.baseName,id:e.id,level:e.level,x:e.x,y:e.y}))})===before,
        'rare species and RNG persist unchanged on replay-style load')
    })()`))
  })

  it('gives flagged ultra-rare surface enemies two sightings regardless of wander mode or humanoid type', () => {
    cy.visit('/')
    cy.get('#raceOverlay .panelbox').should('be.visible')
    cy.window().then(win => win.eval('WORLD_SEED=246813579; rngState=WORLD_SEED'))
    cy.get('#raceName').clear().type('Rare Scope Tester')
    cy.get('#btnBegin').click()
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,message)=>{if(!ok)throw new Error(message)}
      replayRecording=false; replayAnimationsDisabled=true
      currentZ=0; map=surfaceMap; player.invisibleTurns=0; player.godMode=false
      oldHunterQuest=null;enemies=[];npcs=[];occupied=new Set()
      const control={...ENEMY_TEMPLATE_BY_NAME.GAUR,...rareFleeDefaults({}),baseName:'GAUR',
        alive:true,level:0,x:player.x+4,y:player.y,aware:false,alarmed:false}
      check(playerInsideSanctuary()&&!rareStartFlee(control,4),
        'the starting sanctuary hides the player and cannot trigger a rare sighting')
      // Rare sightings require a visible player outside the Temple sanctuary.
      const offset=FLEE_DISTANCE+RARE_FLEE.sightRange+2
      player.x=spawnPoint.x+offset<MAP_W-5 ? spawnPoint.x+offset : spawnPoint.x-offset
      player.y=spawnPoint.y
      map[player.y][player.x]='grass';grasslandTrees.delete(keyXY(player.x,player.y))
      check(!playerInsideSanctuary()&&!playerHasForestCover(),'rare-sighting arena is unprotected and unconcealed')
      const names=['NULK','SKELD','DRUSK','GAUR','ASHFANG','MIREHOWL','NHALUUN']
      check(JSON.stringify(ENEMY_TEMPLATES.filter(t=>t.ultraRare===true).map(t=>t.name).sort())===JSON.stringify(names.slice().sort()), 'exact rare scope')
      for(const prefixed of [false,true]) for(const name of names) for(const wander of ['far','homeReturn','homeReanchored','roam',false]) {
        const t=ENEMY_TEMPLATE_BY_NAME[name]
        const e={...t,...rareFleeDefaults({}),name:prefixed?'Fierce '+name:name,baseName:name,prefix:prefixed?'Fierce':null,
          alive:true,level:0,x:player.x+4,y:player.y,aware:false,alarmed:false,wander}
        check(rareStartFlee(e,4), e.name+' '+wander+' starts without a quest outside sanctuary')
        check(e.rareSightings===1 && e.rareFleeTurns===RARE_FLEE.fleeTurns[0] && !e.aware && !e.alarmed, e.name+' '+wander+' cinematic flags')
        check(!rareStartFlee(e,4), 'ongoing flight cannot retrigger')
        e.rareFleeTurns=0; e.rareSightings=2; e.rareArmed=true
        check(!rareStartFlee(e,4), 'two sightings only')
      }
      for(const name of ['Kveld','Myrka','Vampire','Forest Spirit']) {
        check(!rareFleeTemplate({baseName:name}), name+' without ultraRare flag does not flee')
      }
    })()`))
  })

  it('serves the supplied portraits using the normal enemy slug paths', () => {
    const portraits = [
      'tokka', 'myrka', 'skerva', 'kveld', 'tulla',
      'grivel', 'grivkin', 'skeld', 'spineback', 'murkspawn',
    ]
    for (const slug of portraits) {
      cy.request(`/img/enemies/${slug}.jpg`).its('status').should('eq', 200)
    }
  })
})
