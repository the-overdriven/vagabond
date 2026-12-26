function beginNewGame(name = 'E2E Tester') {
  cy.visit('/')
  cy.get('#raceOverlay .panelbox').should('be.visible')
  cy.get('#raceName').clear().type(name)
  cy.get('#worldSizeSelect').select('XS')
  // Graveyard assertions do not depend on a random world-generation seed.
  cy.window().then(win => win.eval('WORLD_SEED = 67893; rngState = WORLD_SEED'))
  cy.get('#btnBegin').click()
  cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
  cy.get('#raceOverlay').should('not.have.class', 'show')
}

function configureTestGraveyard(enabled = true) {
  // The mocked online backend must not depend on the host's network status.
  cy.on('window:before:load', win => {
    Object.defineProperty(win.navigator, 'onLine', {configurable: true, value: true})
  })
  cy.intercept('GET', '**/src/supabase.js', request => {
    // Every case rewrites these constants; never reuse another case's cached script.
    delete request.headers['if-none-match']
    delete request.headers['if-modified-since']
    request.continue(response => {
      response.headers['cache-control'] = 'no-store'
      response.body = response.body
        .replace(/^const SUPABASE_URL = .*$/m,
          enabled ? "const SUPABASE_URL = 'https://test.supabase.co'" : "const SUPABASE_URL = ''")
        .replace(/^const SUPABASE_PUBLISHABLE_KEY = .*$/m,
          enabled
            ? "const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_abcdefghijklmnopqrstuvwxyz1234567890'"
            : "const SUPABASE_PUBLISHABLE_KEY = ''")
    })
  })
}

describe('Graveyard', () => {
  beforeEach(() => {
    cy.then(() => Cypress.automation('remote:debugger:protocol', {
      command:'Network.setCacheDisabled',params:{cacheDisabled:true}
    }))
    cy.then(() => Cypress.automation('remote:debugger:protocol', {
      command:'Network.setBypassServiceWorker',params:{bypass:true}
    }))
  })

  it('opens and closes the Graveyard without changing the live game', () => {
    configureTestGraveyard(false)
    beginNewGame()
    cy.window().its('VAGABOND_GAME_VERSION').should('match', /^v\d+$/)
    cy.get('#btnGraveyard').click()
    cy.get('#graveyardOverlay').should('have.class', 'show')
    cy.get('#graveyardStatus').should('have.text', 'Online Graveyard unavailable.')
    cy.get('#graveyardOverlay .panelbox').should('have.css', 'overflow', 'hidden')
    cy.get('#graveyardList').should('have.css', 'overflow-y', 'auto')
    cy.get('#graveyardList').then($list => {
      for (let i = 0; i < 80; i++) {
        const row = $list[0].ownerDocument.createElement('div')
        row.textContent = `Test record ${i}`
        $list[0].appendChild(row)
      }
    })
    cy.get('.graveyard-header').then($header => {
      const top = $header[0].getBoundingClientRect().top
      cy.get('#graveyardList').scrollTo('bottom').should($list => {
        expect($list[0].scrollTop).to.be.greaterThan(0)
        expect($header[0].getBoundingClientRect().top).to.equal(top)
      })
    })
    cy.window().trigger('keydown', {bubbles: true, key: 'ArrowDown', code: 'ArrowDown', which: 40, keyCode: 40})
    cy.window().its('__VAGABOND_E2E__').invoke('getState').should(state => {
      expect(state.player.x).to.equal(state.spawnPoint.x)
      expect(state.player.y).to.equal(state.spawnPoint.y)
    })
    cy.get('#btnGraveyardClose').click()
    cy.get('#graveyardOverlay').should('not.have.class', 'show')
  })

  it('does not load the online SDK or query while offline', () => {
    configureTestGraveyard(false)
    beginNewGame()
    cy.window().then(win => {
      Object.defineProperty(win.navigator, 'onLine', {configurable: true, value: false})
    })
    cy.get('#btnGraveyard').click()
    cy.get('#graveyardStatus').should('have.text', 'Online Graveyard unavailable while offline.')
    cy.get('script[src*="@supabase/supabase-js"]').should('not.exist')
    cy.get('#btnGraveyardClose').click()
  })

  it('reports the actual server rejection for a Crusher death without retrying', () => {
    configureTestGraveyard()
    beginNewGame('Crusher Report Tester')
    const posted=[],warnings=[]
    cy.window().then(win => {
      win.__VAGABOND_TEST_GRAVEYARD__=true
      const originalWarn=win.console.warn
      win.console.warn=(...args)=> { warnings.push(args); originalWarn.apply(win.console,args) }
      win.supabase={createClient:()=>({from:table=>({insert:record=>{
        posted.push({table,record})
        return Promise.resolve({error:{code:'23514',message:'death_cause_check failed',
          details:'dwarven crusher not allowed',hint:'check deployed constraint'},status:400})
      }})})}
      win.eval("die(null,'dwarven crusher')")
    })
    cy.wrap(posted).should(records=>{
      expect(records.filter(p=>p.table==='death_records')).to.have.length(1)
      expect(records[0].record.cause_of_death).to.equal('dwarven crusher')
    })
    cy.wrap(warnings).should(entries=>{
      const row=entries.find(row=>row[0]==='Graveyard submission failed')
      expect(row).to.exist
      expect(row[1]).to.include({cause:'dwarven crusher',code:'23514',status:400,
        message:'death_cause_check failed',details:'dwarven crusher not allowed'})
    })
  })

  it('submits the pre-penalty live death snapshot once and safely renders remote text', () => {
    configureTestGraveyard()
    beginNewGame('E2E Tester')
    const rows = []
    const queries = []
    let expectedVersion, expectedSeed
    cy.window().then(win => {
      expectedVersion = win.VAGABOND_GAME_VERSION
      expectedSeed = win.eval('WORLD_SEED')
      expect(expectedVersion).to.match(/^v\d+$/)
      win.__VAGABOND_TEST_GRAVEYARD__ = true
      const remoteRow = {
        character_name: '<img src=x onerror=alert(1)>', race: 'human', level: 1,
        killer_name: '<script>alert(1)</script>', cause_of_death: 'enemy',
        permadeath: false, death_number: 1, killed_at: '2026-09-25T12:00:00Z',
        equipment: {armor: {name: '<svg onload=alert(1)>', stat_line: 'DEF 2'}}, artifacts: []
      }
      win.supabase = {createClient: () => ({from: () => ({
        insert: record => { rows.push(record); return Promise.resolve({error: null}) },
        select: columns => ({
          order() {
            queries.push(columns.split(','))
            return this
          },
          limit(n) { queries.push(n); return this },
          eq(mode, value) { queries.push([mode, value]); return this },
          then(resolve) {
            resolve({data: [{...remoteRow, world_seed: rows[0].world_seed,
              game_version: rows[0].game_version, artifacts: rows[0].artifacts, equipment: {
              ...remoteRow.equipment, weapon: rows[0].equipment.weapon,
              shield: rows[0].equipment.shield
            }}], error: null})
          }
        })
      })})}
      win.eval(`player.equip.weapon = {kind:'weapon', name:'Meat Cleaver', base:'Meat Cleaver', atk:1, grace:1, tier:1}
        player.equip.armor = {kind:'armor', name:'Sturdy Mail', base:'Mail', def:3, mod:'def', modAmt:2}
        player.equip.shield = {kind:'shield', name:'Buckler', base:'Buckler', def:1, mod:'spd', modAmt:2}
        player.inventory.push(
          {kind:'artifact',artifactSlot:'weapon',name:'Mace of Thol',noun:'Mace',base:'Mace',
            identified:true,atk:4,grace:2,abilityId:'shadow_strike'},
          {kind:'artifact',artifactSlot:'weapon',name:'Mace of Secret Dwarf',noun:'Mace',base:'Mace',
            identified:false,atk:99,grace:2,abilityId:'flurry'})
        die({name:'Minotaur', prefix:'Champion', alive:false})`)
    })
    cy.wrap(rows).should(records => {
      expect(records).to.have.length(1)
      expect(records[0]).to.include({permadeath: false, death_number: 1, max_hp: 50,
        killer_name: 'Minotaur', killer_prefix: 'Champion', game_version: expectedVersion,
        world_seed: expectedSeed})
      expect(records[0].character_id).to.be.a('string').and.not.be.empty
      expect(records[0].death_event_id).to.match(/^[0-9a-f-]{36}$/)
      expect(records[0].equipment.weapon).to.include({atk: 1, grace: 1, stat_line: 'ATK 1, GRACE 1'})
      expect(records[0].equipment.armor).to.include({def: 3, modAmt: 2, stat_line: 'DEF 3+2'})
      expect(records[0].equipment.shield).to.include({def: 1, modAmt: 2, stat_line: 'DEF 1, SPD +2'})
      expect(records[0].artifacts[0]).to.include({abilityId:'shadow_strike',identified:true})
      expect(records[0].artifacts[0].stat_line).to.include('Shadow Strike')
      expect(records[0].artifacts[1]).to.deep.equal({kind:'artifact',identified:false,noun:'Mace',name:'Unidentified Mace',stat_line:'???'})
    })
    cy.get('#btnGraveyard').click()
    cy.get('#graveyardList').should('contain.text', '<img src=x onerror=alert(1)>')
    cy.get('#graveyardList .graveyard-record').first().click()
    cy.get('#graveyardList').should('contain.text', 'Weapon: Meat Cleaver (ATK 1, GRACE 1)')
    cy.get('#graveyardList').should($list => {
      expect($list.text()).to.include(`World seed: ${expectedSeed}`)
      expect($list.text()).to.include(`Game version: ${expectedVersion}`)
    })
    cy.get('#graveyardList').should('contain.text', 'Shield: Buckler (DEF 1, SPD +2)')
    cy.get('#graveyardList').should('contain.text', 'Armor: <svg onload=alert(1)> (DEF 2)')
    cy.get('#graveyardList').should('contain.text', 'Mace of Thol (ATK 4, GRACE 2, Shadow Strike)')
      .and('contain.text', 'Unidentified Mace (???)')
      .and('not.contain.text', 'Secret Dwarf')
      .and('not.contain.text', 'Flurry')
    cy.get('#graveyardList img, #graveyardList script, #graveyardList svg').should('not.exist')
    cy.get('#graveyardFilters [data-mode="true"]').click()
    cy.wrap(queries).should(q => {
      expect(q).to.include(50)
      expect(q).to.deep.include(['permadeath', true])
      expect(q.some(columns => Array.isArray(columns) &&
        columns.includes('world_seed') && columns.includes('game_version'))).to.equal(true)
    })
  })

  it('submits actual dropped item, resolved world traits and world size', () => {
    configureTestGraveyard()
    beginNewGame('World Record Tester')
    const rows = []
    cy.window().then(win => {
      win.__VAGABOND_TEST_GRAVEYARD__ = true
      win.supabase = {createClient: () => ({from: () => ({
        insert: record => { rows.push(record); return Promise.resolve({error: null}) }
      })})}
      win.eval(`(() => {
        const trait=WORLD_TRAITS.find(t=>t.name==='cold_world') || WORLD_TRAITS[0]
        activeWorldTraits=[structuredClone(trait)]
        player.inventory=[createItem('arrows',{count:4})]
        player.equip.weapon=null;player.equip.armor=null;player.equip.shield=null
        window.recordPreset=Object.entries(BASE_MAP_CONFIG.world.sizePresets)
          .find(([,side])=>side===unrotatedWorldWidth)?.[0]
        die({name:'Lich',alive:false})
        window.__deathDrop={
          remaining:player.inventory.find(item=>item.kind==='arrows')?.count || 0,
          message:newsHistory.map(entry=>entry.text).find(text=>text.includes('You dropped')) || ''
        }
      })()`)
    })
    cy.wrap(rows).should(records => {
      expect(records).to.have.length(1)
      const record=records[0]
      expect(record.dropped_item).to.include({kind:'arrows',name:'Arrows'})
      expect(record.dropped_item.count,'an arrow stack drops a variable part').to.be.within(1,2)
      expect(record.world_size).to.equal('XS')
      expect(record.world_traits).to.have.length(1)
      expect(record.world_traits[0].name).to.be.a('string')
      expect(record.world_traits[0].effects).to.be.an('array')
    })
    cy.window().then(win => {
      const {remaining,message}=win.__deathDrop
      const counted=message.match(/You dropped (\d+) × Arrows where you fell\./)
      const dropped=counted?Number(counted[1]):message.includes('You dropped Arrows where you fell.')?1:0
      expect(dropped,'the death message names the variable dropped amount').to.be.within(1,2)
      expect(dropped+remaining,'dropped and kept arrows add up to the original stack').to.equal(4)
    })
  })

  it('never exposes the true name or bonuses of a dropped unidentified artifact', () => {
    configureTestGraveyard()
    beginNewGame('Hidden Artifact Tester')
    const rows = []
    cy.window().then(win => {
      win.__VAGABOND_TEST_GRAVEYARD__ = true
      win.supabase = {createClient: () => ({from: () => ({
        insert: record => { rows.push(record); return Promise.resolve({error:null}) },
        select: () => ({
          order() {return this}, limit() {return this},
          then(resolve) {
            resolve({data:rows.map(row=>({...row,
              dropped_item:{kind:'artifact',name:'Scimitar of Thingar',noun:'Scimitar',
                identified:false,stat_line:'ATK +99'}})) ,error:null})
          }
        })
      })})}
      win.eval(`(() => {
        const lost={kind:'artifact',name:'Scimitar of Thingar',noun:'Scimitar',base:'Scimitar',
          identified:false,artifactSlot:'weapon',atk:4,bonuses:{atk:99},effectId:'secret'}
        const publicItem=Graveyard.snapshotItem(lost,itemStatLine)
        if(JSON.stringify(publicItem).includes('Thingar') || JSON.stringify(publicItem).includes('99'))
          throw Error('snapshot leaked unidentified artifact identity')
        player.equip={weapon:null,shield:null,armor:null}
        player.inventory=[lost]
        die({name:'Scorpion',alive:false})
      })()`)
    })
    cy.wrap(rows).should(records => {
      expect(records).to.have.length(1)
      expect(records[0].dropped_item).to.include({kind:'artifact',name:'Unidentified Scimitar',stat_line:'???'})
      expect(JSON.stringify(records[0].dropped_item)).not.to.include('Thingar')
      expect(JSON.stringify(records[0].dropped_item)).not.to.include('99')
    })
    cy.get('#btnGraveyard').click()
    cy.get('#graveyardList .graveyard-record').first().click()
    cy.get('#graveyardList').should('contain.text', 'Dropped item: Unidentified Scimitar (???)')
    cy.get('#graveyardList').should('not.contain.text', 'Thingar')
  })

  it('includes max HP in rounded strongest-kill ranking and keeps the first rounded tie', () => {
    configureTestGraveyard()
    beginNewGame('Strength Tester')
    const rows = []
    cy.window().then(win => {
      win.__VAGABOND_TEST_GRAVEYARD__ = true
      win.supabase = {createClient: () => ({from: () => ({
        insert: record => { rows.push(record); return Promise.resolve({error: null}) }
      })})}
      win.eval(`player.strongestEnemyKilled = null
        recordStrongestEnemyKill({name:'First Banshee', baseName:'Banshee', tier:4,
          atk:21.2, def:2, spd:4, grace:1.35, maxHp:84, hp:0})
        recordStrongestEnemyKill({name:'Second Banshee', baseName:'Banshee', tier:4,
          atk:21.289643402164803, def:2, spd:4, grace:1.3976985338144003, maxHp:84, hp:0})`)
      const strongest = win.eval('structuredClone(player.strongestEnemyKilled)')
      expect(strongest.name).to.equal('First Banshee')
      expect(strongest.strength).to.equal(37)
      expect(strongest.stats.atk).to.equal(21.2)
      expect(strongest.stats.grace).to.equal(1.35)
      expect(strongest.stats.maxHp).to.equal(84)
      win.eval(`die({name:'Lich', alive:false})`)
    })
    cy.wrap(rows).should(records => {
      expect(records).to.have.length(1)
      expect(records[0].strongest_enemy_killed).to.deep.equal({
        name: 'First Banshee', species: 'Banshee', tier: 4, strength: 37,
        stats: {atk: 21, def: 2, spd: 4, grace: 1, maxHp: 84}
      })
    })
  })

  it('preserves the saved authoritative Lich score when rounding components for an online death', () => {
    configureTestGraveyard()
    beginNewGame('Saved Trophy Tester')
    const rows = []
    cy.window().then(win => {
      win.__VAGABOND_TEST_GRAVEYARD__ = true
      win.supabase = {createClient: () => ({from: () => ({
        insert: record => {
          // Preserve the online integer-component representation.
          const trophy = record.strongest_enemy_killed
          expect([trophy.tier, trophy.strength, ...Object.values(trophy.stats)]
            .every(Number.isInteger)).to.equal(true)
          rows.push(record)
          return Promise.resolve({error: null})
        }
      })})}
      win.eval(`player.strongestEnemyKilled = {
        name: 'Lich', species: 'Lich', tier: 5, strength: 55,
        stats: {atk: 36.45342130316421, def: 6, spd: 3, grace: 1, maxHp: 84}
      }
      window.__trophySave = buildSaveObject()
      loadGameFromObject(window.__trophySave)`)
      const saved = win.eval('structuredClone(player.strongestEnemyKilled)')
      expect(saved.strength).to.equal(55)
      expect(saved.stats.maxHp).to.equal(84)
      expect(saved.stats.atk).to.equal(36.45342130316421)
      win.eval(`die(null, 'drowning')`)
      expect(win.eval('player.strongestEnemyKilled.stats.atk')).to.equal(36.45342130316421)
    })
    cy.wrap(rows).should(records => {
      expect(records).to.have.length(1)
      expect(records[0]).to.include({cause_of_death: 'drowning', killer_name: null})
      expect(records[0].strongest_enemy_killed).to.deep.equal({
        name: 'Lich', species: 'Lich', tier: 5, strength: 55,
        stats: {atk: 36, def: 6, spd: 3, grace: 1, maxHp: 84}
      })
    })
  })

  it('keeps the death submission if a saved strongest-kill snapshot is invalid', () => {
    configureTestGraveyard()
    beginNewGame('Invalid Trophy Tester')
    const rows = []
    cy.window().then(win => {
      win.__VAGABOND_TEST_GRAVEYARD__ = true
      win.supabase = {createClient: () => ({from: () => ({
        insert: record => { rows.push(record); return Promise.resolve({error: null}) }
      })})}
      win.eval(`player.strongestEnemyKilled = {
        name: 'Lich', species: 'Lich', tier: 5, strength: 46,
        stats: {atk: NaN, def: 6, spd: 3, grace: 1, maxHp: 84}
      }; die()`)
    })
    cy.wrap(rows).should(records => {
      expect(records).to.have.length(1)
      expect(records[0].strongest_enemy_killed).to.equal(null)
    })
  })

  it('submits the final permadeath once before the character is replaced', () => {
    configureTestGraveyard()
    cy.visit('/')
    cy.get('#raceName').clear().type('Final Tester')
    cy.get('#permadeathToggle').check()
    cy.get('#worldSizeSelect').select('XS')
    cy.window().then(win => win.eval('WORLD_SEED = 67893; rngState = WORLD_SEED'))
    cy.get('#btnBegin').click()
    cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
    const rows = []
    cy.window().then(win => {
      win.__VAGABOND_TEST_GRAVEYARD__ = true
      win.supabase = {createClient: () => ({from: () => ({
        insert: record => { rows.push(record); return Promise.resolve({error: null}) }
      })})}
      win.eval('die()')
    })
    cy.wrap(rows).should(records => {
      expect(records).to.have.length(1)
      expect(records[0]).to.include({character_name: 'Final Tester', permadeath: true, death_number: 1})
    })
    cy.get('#raceOverlay', {timeout: 12000}).should('have.class', 'show')
    cy.wrap(rows).should('have.length', 1)
  })

  it('records drowning in deep water and places the remains on shore only after respawn', () => {
    configureTestGraveyard()
    beginNewGame('Drowning Tester')
    const rows = []
    cy.window().then(win => {
      win.__VAGABOND_TEST_GRAVEYARD__ = true
      win.supabase = {createClient: () => ({from: () => ({
        insert: record => { rows.push(record); return Promise.resolve({error: null}) },
        select: () => ({
          order() { return this },
          limit() { return this },
          then(resolve) { resolve({data: rows, error: null}) }
        })
      })})}
      win.eval(`enemies = []; npcs = []
        for (let y = 48; y <= 52; y++) for (let x = 48; x <= 52; x++) map[y][x] = 'water'
        map[49][50] = 'grass'
        player.x = 50; player.y = 50; player.hp = 1
        player.swimming = 0; player.swimTurns = 1
        player.swimPosition = {x: 50, y: 50, z: 0}
        player.inventory = [{kind: 'fish', name: 'Fish'}]
        advanceSwimming(false)`)
      expect(win.eval('player.x')).to.equal(50)
      expect(win.eval('player.y')).to.equal(50)
      expect(win.eval("groundItems.some(item => item.kind === 'playerremains' && item.x === 50 && item.y === 49)")).to.equal(false)
    })
    cy.wrap(rows).should(records => {
      expect(records).to.have.length(1)
      expect(records[0]).to.include({cause_of_death: 'drowning', killer_name: null})
      expect(records[0].last_position).to.include({x: 50, y: 50, biome: 'water'})
    })
    cy.window().should(win => {
      expect(win.eval('deathTransition')).to.equal(null)
      expect(win.eval('player.x')).to.equal(win.eval('spawnPoint.x'))
      expect(win.eval('player.y')).to.equal(win.eval('spawnPoint.y'))
      expect(win.eval("groundItems.filter(item => item.kind === 'playerremains' && item.x === 50 && item.y === 49)")).to.have.length(1)
    })
    cy.get('#logpanel').should('contain.text', 'You have drown.')
    cy.get('#btnGraveyard').click()
    cy.get('#graveyardList').should('contain.text', 'Cause: Drown')
  })

  it('keeps ordinary death remains hidden until the player returns to the Temple', () => {
    beginNewGame()
    cy.window().then(win => {
      win.eval(`player.inventory = [{kind: 'fish', name: 'Fish'}]; die()`)
      expect(win.eval("groundItems.some(item => item.kind === 'playerremains')")).to.equal(false)
    })
    cy.window().should(win => {
      expect(win.eval('deathTransition')).to.equal(null)
      expect(win.eval("groundItems.some(item => item.kind === 'playerremains')")).to.equal(true)
    })
  })

  it('skips all online death activity during replay execution', () => {
    configureTestGraveyard()
    beginNewGame()
    const rows = []
    cy.window().then(win => {
      win.__VAGABOND_TEST_GRAVEYARD__ = true
      win.supabase = {createClient: () => ({from: () => ({
        insert: record => { rows.push(record); return Promise.resolve({error: null}) }
      })})}
      win.eval('replayPlaying = true; die(); replayPlaying = false')
    })
    cy.wrap(rows).should('have.length', 0)
    cy.get('script[src*="@supabase/supabase-js"]').should('not.exist')
  })

  for (const {cause, trigger} of [
    {cause: 'poisonous_mushroom', trigger:
      "player.hp = 1; player.inventory.push({kind:'mushroom', name:'Mushroom'}); chance = () => false; useMushroom(player.inventory.length - 1)"},
    {cause: 'freezing', trigger:
      "player.hp = 1; map[player.y][player.x] = 'snow'; player.freezing = {active:true, turns:4}; tickFreezing()"}
  ]) {
    it(`records ${cause} rather than a generic environmental cause`, () => {
      configureTestGraveyard()
      beginNewGame()
      const rows = []
      cy.window().then(win => {
        expect(win.eval('SUPABASE_URL')).to.equal('https://test.supabase.co')
        win.__VAGABOND_TEST_GRAVEYARD__ = true
        win.supabase = {createClient: () => ({from: () => ({
          insert: record => { rows.push(record); return Promise.resolve({error: null}) }
        })})}
        win.eval(trigger)
      })
      cy.wrap(rows).should(records => {
        expect(records).to.have.length(1)
        expect(records[0]).to.include({cause_of_death: cause, killer_name: null, permadeath: false})
      })
    })
  }
})
