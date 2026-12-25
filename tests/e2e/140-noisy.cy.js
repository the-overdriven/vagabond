describe('Noisy monsters', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.get('#raceName').clear().type('Noisy Tester')
    cy.get('#worldSizeSelect').select('XS')
    cy.window().then(win => win.eval('WORLD_SEED = 12345; rngState = WORLD_SEED'))
    cy.get('#btnBegin').click()
    cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
    cy.get('#raceOverlay').should('not.have.class', 'show')
    cy.window().then(win => win.eval(`(() => {
      window.noisyAssert=(ok,message)=>{if(!ok)throw Error(message)}
      replayAnimationsDisabled=true;replayRecording=false;replayPlaying=false
      currentZ=0;currentCave=-1;map=surfaceMap;enemies=[];npcs=[]
      occupied=new Set();turnCount=0;deathTransition=null
      for(let y=20;y<=80;y++)for(let x=20;x<=90;x++){
        map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))
      }
      player.x=50;player.y=50;player.hp=5000;player.maxHp=5000
      snapCameraToPlayer()
      player.invisibleTurns=0;player.race='human';player.godMode=false
      player.equip={weapon:null,shield:null,armor:null,blackkey:null}
      player.profanumDisguise=null;player.profanumProneActions=0
      window.noisySpawn=(name,x,y,aware=false)=>{
        const t=ENEMY_TEMPLATE_BY_NAME[name]
        const e=addEnemy({...t,name,baseName:name,abilities:[...t.abilities],x,y,
          homeX:x,homeY:y,homeTileType:'grass',hp:t.hp,maxHp:t.hp,alive:true,
          level:0,caveIndex:-1,prefix:null,equipment:null,aware})
        occupied.add(keyXY(x,y));return e
      }
    })()`))
  })

  it('alerts only nearby listeners, follows the player, and ends when the crier dies', () => {
    cy.window().then(win => win.eval(`(() => {
      noisyAssert(['Schpukus','Ratling','Harpy','Ogre','Banshee']
        .every(n=>ENEMY_TEMPLATE_BY_NAME[n].abilities.includes('noisy')),'natural noisy species')
      noisyAssert(enemyPrefixNames(ENEMY_TEMPLATE_BY_NAME.Ratling,true).indexOf('Noisy')===-1,
        'natural species do not roll redundant prefix')
      noisyAssert(enemyPrefixNames(ENEMY_TEMPLATE_BY_NAME.Wolf).includes('Noisy'),
        'other species can roll Noisy prefix')
      const prefixed=noisySpawn('Wolf',30,30)
      const baseAtk=prefixed.atk
      applyEnemyPrefix(prefixed,'Noisy')
      noisyAssert(prefixed.abilities.filter(a=>a==='noisy').length===1 && prefixed.atk===baseAtk,
        'prefix adds one noisy ability without changing stats')
      enemies=enemies.filter(e=>e!==prefixed);occupied.delete(keyXY(30,30))

      const source=noisySpawn('Harpy',48,50,true)
      const listener=noisySpawn('Wolf',70,50)
      const far=noisySpawn('Wolf',79,50)
      const offLevel=noisySpawn('Wolf',49,50);offLevel.level=-1;offLevel.levelKind='chain'
      occupied.delete(keyXY(49,50))
      NOISY_CONFIG.alarmChance=1
      enemyTurn()
      noisyAssert(source.noisyScreamTurn===turnCount && Noisy.isScreaming(source),'crier icon turn')
      noisyAssert(listener.miningInvestigation?.source==='noisy' &&
        listener.miningInvestigation.sourceEnemyId===source.id &&
        listener.miningInvestigation.persistent===true,'persistent alarm job')
      noisyAssert(listener.alarmed && listener.x===69,'listener advanced toward player')
      noisyAssert(!far.alarmed && !far.miningInvestigation,'outside 30 tiles')
      noisyAssert(!offLevel.alarmed && !offLevel.miningInvestigation,'other floor')
      noisyAssert(document.getElementById('logpanel').textContent
        .includes('The Harpy howls loudly. This may alarm other enemies!'),'beast log')

      player.x=60;player.y=55
      const next=Mining.investigate(listener)
      noisyAssert(next && Math.abs(listener.x-60)<=Math.abs(69-60),'alarm follows current player position')

      killEnemy(source,false)
      noisyAssert(Noisy.alarmIsActive(listener.miningInvestigation)===false &&
        !listener.miningInvestigation && !listener.alarmed,
        'killing crier cancels its alarm and releases unaware listeners')
    })()`))
    cy.get('#logpanel').invoke('text').should('contain','The Harpy howls loudly.')
  })

  it('saves the crier and listener state and keeps the alarm active after loading', () => {
    cy.window().then(win => win.eval(`(() => {
      const source=noisySpawn('Ratling',48,50,true)
      const listener=noisySpawn('Wolf',70,50)
      NOISY_CONFIG.alarmChance=1
      noisyAssert(Noisy.tryScream(source),'scream')
      const snapshot=JSON.parse(JSON.stringify(buildSaveObject()))
      const saved=enemies.find(e=>e.id===source.id)
      noisyAssert(snapshot.enemies.find(e=>e.id===source.id).noisyScreamTurn===turnCount,'saved crier turn')
      loadGameFromObject(snapshot)
      const restoredSource=enemies.find(e=>e.id===source.id)
      const restoredListener=enemies.find(e=>e.id===listener.id)
      noisyAssert(restoredSource.noisyScreamTurn===turnCount && restoredSource.noisyRolledTurn===turnCount,
        'restored crier timers')
      noisyAssert(restoredListener.miningInvestigation?.source==='noisy' &&
        restoredListener.miningInvestigation.persistent===true &&
        Noisy.alarmIsActive(restoredListener.miningInvestigation),'restored active alarm')
      noisyAssert(restoredSource.noisyRolledTurn===turnCount &&
        Noisy.tryScream(restoredSource)===false,'restored roll guard')
    })()`))
  })
})
