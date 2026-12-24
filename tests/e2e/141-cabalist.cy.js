describe('Cabalist curse', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.get('#raceName').clear().type('Cabalist Tester')
    cy.get('#worldSizeSelect').select('XS')
    cy.window().then(win => win.eval('WORLD_SEED = 12345; rngState = WORLD_SEED'))
    cy.get('#btnBegin').click()
    cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
    cy.get('#raceOverlay').should('not.have.class', 'show')
    cy.window().then(win => win.eval(`(() => {
      window.cabalistAssert=(ok,message)=>{if(!ok)throw Error(message)}
      replayAnimationsDisabled=true;replayRecording=false;replayPlaying=false
      currentZ=0;currentCave=-1;map=surfaceMap;npcs=[];deathTransition=null
      for(let y=20;y<=80;y++)for(let x=20;x<=90;x++){
        map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))
      }
      window.cabalistReset=()=>{
        enemies=[];occupied=new Set();turnCount=0;deathTransition=null
        player.x=50;player.y=50;player.hp=5000;player.maxHp=5000
        player.invisibleTurns=0;player.godMode=false;player.race='human'
        player.equip={weapon:null,shield:null,armor:null,blackkey:null}
        player.profanumDisguise=null;player.profanumProneActions=0
        player.lastPositionChangeTurn=-2;player.baseAtk=10
      }
      window.cabalistSpawn=(name,x,y)=>{
        const t=ENEMY_TEMPLATE_BY_NAME[name]
        const e=addEnemy({...t,name,baseName:name,abilities:[...t.abilities,'cabalist'],
          x,y,homeX:x,homeY:y,homeTileType:'grass',hp:t.hp,maxHp:t.hp,alive:true,
          level:0,caveIndex:-1,prefix:null,equipment:null,aware:false})
        occupied.add(keyXY(x,y));return e
      }
      cabalistReset()
    })()`))
  })

  it('curses a stationary player 5x5, cuts ATK by 90%, and ends on death', () => {
    cy.window().then(win => win.eval(`(() => {
      cabalistAssert(enemyPrefixNames(ENEMY_TEMPLATE_BY_NAME.Orc,true).includes('Cabalist'),
        'humanoids can roll Cabalist')
      cabalistAssert(!enemyPrefixNames(ENEMY_TEMPLATE_BY_NAME.Wolf,true).includes('Cabalist'),
        'non-humanoids cannot roll Cabalist')
      const caster=cabalistSpawn('Orc',47,50)
      enemyTurn()
      cabalistAssert(JSON.stringify(caster.cabalistCurse)==='{"x":50,"y":50,"z":0,"levelKind":"surface"}',
        'the curse is centred on the stationary player')
      cabalistAssert(caster.cabalistReadyTurn===11 && Cabalist.hasActiveCurse(caster),
        'active curse and ten-turn cooldown')
      cabalistAssert(playerAtk()===1 && playerAtk(true)===10,
        'effective ATK -90%, permanent ATK unchanged')
      cabalistAssert(caster.x===47 && caster.y===50,'casting consumes the action')
      updatePlayerStatuses()
      const cabalistBadge=document.querySelector('#playerStatusList [data-status="cabalist-curse"]')
      cabalistAssert(cabalistBadge && cabalistBadge.textContent.includes('Cursed'),
        'Cabalist curse status badge is visible')
      cabalistAssert((cabalistBadge.dataset.detail||'').includes('Cabalist curse') &&
        (cabalistBadge.dataset.detail||'').includes('Mummy Curse'),
        'Cabalist curse tooltip explains the effect and distinguishes Mummy Curse')
      cabalistAssert(document.getElementById('logpanel').textContent
        .includes('The Orc curses the ground beneath you with crimson sigils!'),'cast message')
      for(const [dx,dy,expected] of [[0,0,true],[2,2,true],[-2,-2,true],[3,0,false],[0,3,false]]){
        player.x=50+dx;player.y=50+dy
        cabalistAssert(Cabalist.playerCursed()===expected,'5x5 coverage at '+dx+','+dy)
        cabalistAssert(playerAtk()===(expected?1:10),'ATK penalty follows the 5x5 square')
      }
      player.x=50;player.y=50
      killEnemy(caster,false)
      updatePlayerStatuses()
      cabalistAssert(!Cabalist.playerCursed() && playerAtk()===10,
        'killing the Cabalist ends the curse and restores ATK')
      cabalistAssert(!document.querySelector('#playerStatusList [data-status="cabalist-curse"]'),
        'Cabalist curse status disappears when the Cabalist dies')

      cabalistReset()
      const adjacent=cabalistSpawn('Orc',49,50)
      enemyTurn()
      cabalistAssert(!adjacent.cabalistCurse && playerAtk()===10,
        'an adjacent Cabalist cannot curse the player')

      cabalistReset()
      const chasing=cabalistSpawn('Orc',47,50)
      player.lastPositionChangeTurn=turnCount
      enemyTurn()
      cabalistAssert(!chasing.cabalistCurse && playerAtk()===10,
        'moving on the previous turn prevents the curse')
    })()`))
    cy.get('#logpanel').invoke('text').should('contain','The Orc curses the ground beneath you')
  })
})
