describe('Same-species gang power', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => cy.window().then(win => {
      win.__gangPowerSave = save
      win.eval('loadGameFromObject(window.__gangPowerSave,{isReplayInit:true});closeRaceSelect()')
      delete win.__gangPowerSave
    }))
    cy.window().then(win => win.eval(`(() => {
      window.rushCheck=(ok,msg)=>{if(!ok) throw new Error(msg)}
      replayRecording=false; replayPlaying=false; replayData=null; replayAnimationsDisabled=true
      currentZ=0; currentCave=-1; map=surfaceMap; deathTransition=null
      enemies=[]; npcs=[]; occupied=new Set(); turnCount=0
      for(let y=30;y<=50;y++) for(let x=30;x<=50;x++) {
        map[y][x]='grass'; grasslandTrees.delete(keyXY(x,y))
      }
      player.x=40; player.y=40; player.hp=1000; player.maxHp=1000; player.race='human'
      player.godMode=false; player.invisibleTurns=0; player.poisonTurns=0
      player.equip={weapon:null,armor:null,shield:null}; resetSwimming()
      player.swimming=0; player.swimmingPractice=0
      window.rushEnemy=(name,x=38,y=40)=>{
        const t=ENEMY_TEMPLATE_BY_NAME[name]
        const e=addEnemy({...t,baseName:name,x,y,hp:t.hp,maxHp:t.hp,alive:true,
          level:0,homeX:x,homeY:y,homeTileType:'grass',prefix:null,equipment:null})
        occupied.add(keyXY(x,y)); return e
      }
    })()`))
  })

  it('counts only living same-species allies in effective range without changing base ATK or RNG', () => {
    cy.window().then(win => win.eval(`(() => {
      for(const name of ['Goblin','Skink','Kobold']) {
        enemies=[];occupied.clear();const e=rushEnemy(name,39,40),base=e.atk
        rushCheck(e.abilities.includes('gangPower'),'template ability '+name)
        rushCheck(enemyGangPower(e)===0 && enemyAtk(e)===base,'alone has no bonus')
        const ally=rushEnemy(name,38,40);ally.name='Fierce '+name
        rushEnemy(name==='Skink'?'Goblin':'Skink',40,41)
        const distant=rushEnemy(name,39+effectiveAggroRange(e)+1,40)
        const dead=rushEnemy(name,39,41);dead.alive=false
        const otherLevel=rushEnemy(name,39,42);otherLevel.level=-1
        const state=rngState
        rushCheck(enemyGangPower(e)===1 && enemyAtk(e)===base+1,'species prefix range death and level filters')
        rushCheck(rngState===state && e.atk===base,'pure derived bonus')
        e.alarmed=true
        rushCheck(enemyGangPower(e)===2,'Alarmed extends ally counting range')
        distant.levelKind='crypt2'
        rushCheck(enemyGangPower(e)===1,'different level kind excluded')
        ally.hp=0;rushCheck(enemyGangPower(e)===0,'zero HP ally excluded')
        ally.hp=1;ally.x=30;rushCheck(enemyGangPower(e)===0,'moving away removes bonus')
      }
    })()`))
  })

  it('uses the bonus in melee and inspection, preserves it through saves, and adds no gang log', () => {
    cy.window().then(win => win.eval(`(() => {
      const e=rushEnemy('Goblin',39,40);rushEnemy('Goblin',38,40);rushEnemy('Goblin',39,41)
      const oldDamage=damageRoll,oldChance=chance,oldLog=log;let atk=null;const messages=[]
      try {
        chance=()=>false;damageRoll=a=>{atk=a;return 2};log=m=>messages.push(m)
        enemyAttackPlayer(e,true)
        rushCheck(atk===e.atk+2,'effective attack before defense')
        rushCheck(tileInspectInfo(e.x,e.y).html.includes('gang power (+2 ATK)'),'inspection status')
        rushCheck(!messages.some(m=>m.toLowerCase().includes('gang power')),'no gang logs')
        const save=JSON.parse(JSON.stringify(buildSaveObject()));loadGameFromObject(save)
        const restored=enemies.find(other=>other.id===e.id)
        rushCheck(enemyGangPower(restored)===2 && restored.atk===e.atk,'restored derived bonus without stacking')
        startReplayRecording()
        rushCheck(replayData.initialState.enemies.find(other=>other.id===e.id).abilities.includes('gangPower'),'replay initial ability')
        replayRecording=false
      } finally {damageRoll=oldDamage;chance=oldChance;log=oldLog}
    })()`))
  })

  it('panics eligible same-species kin on death at 40% for 2-4 turns and spares champions', () => {
    cy.window().then(win => win.eval(`(() => {
      const oldChance=chance,oldRandInt=randInt,oldLog=log
      try {
        enemies=[];occupied.clear()
        stopCameraAnimation();snapCameraToPlayer()
        const victim=rushEnemy('Goblin',40,38)
        victim.abilities=victim.abilities.filter(a=>a!=='gangPower')
        const near=rushEnemy('Goblin',39,40)
        const near2=rushEnemy('Goblin',40,39)
        const distant=rushEnemy('Goblin',40+effectiveAggroRange(near)+1,38)
        const otherSpecies=rushEnemy('Kobold',39,39)
        const champion=rushEnemy('Goblin',38,40);champion.prefix='Champion'
        const plain=rushEnemy('Goblin',41,40);plain.abilities=plain.abilities.filter(a=>a!=='gangPower')
        const otherLevel=rushEnemy('Goblin',42,39);otherLevel.level=-1
        const already=rushEnemy('Goblin',41,38);already.gangFleeTurns=3
        const fearScared=rushEnemy('Goblin',38,39);fearScared.fearTurns=2
        const rolls=[],ranges=[]
        chance=p=>{rolls.push(p);return true}
        randInt=(a,b)=>{ranges.push([a,b]);return a===2&&b===4?3:oldRandInt(a,b)}
        victim.alive=false
        enemyGangFleeOnKinDeath(victim)
        rushCheck(rolls.length===2&&rolls.every(p=>p===0.40),'only eligible same-species kin roll 40%')
        rushCheck(ranges.length===2&&ranges.every(r=>r[0]===2&&r[1]===4),'2-4 turns rolled')
        rushCheck(near.gangFleeTurns===3&&near2.gangFleeTurns===3,'in-range kin flee')
        for(const other of [distant,otherSpecies,champion,plain,otherLevel])
          rushCheck(!(other.gangFleeTurns>0),'ineligible ally spared')
        rushCheck(already.gangFleeTurns===3&&fearScared.fearTurns===2&&!(fearScared.gangFleeTurns>0),
          'already fleeing kin do not reroll')
        enemies=[];occupied.clear()
        const dead=rushEnemy('Goblin',40,38),kin=rushEnemy('Goblin',39,40),messages=[]
        log=m=>messages.push(m)
        chance=p=>{rolls.push(p);return p===0.40}
        killEnemy(dead,true)
        rushCheck(kin.gangFleeTurns===3&&messages.includes('The Goblin is scared as its kin falls!'),
          'killEnemy scares kin and logs the message')
        enemies=[];occupied.clear()
        const calmDead=rushEnemy('Goblin',40,38),calmKin=rushEnemy('Goblin',39,40);messages.length=0
        chance=()=>false
        killEnemy(calmDead,true)
        rushCheck(!(calmKin.gangFleeTurns>0)&&!messages.some(m=>m.includes('scared as its kin falls')),
          'failed 40% roll leaves kin calm')
        enemies=[];occupied.clear()
        const deadChampion=rushEnemy('Goblin',40,38);deadChampion.prefix='Champion'
        const championKin=rushEnemy('Goblin',39,40)
        chance=p=>p===0.40
        killEnemy(deadChampion,true)
        rushCheck(championKin.gangFleeTurns===3,'a champion death can still scare its kin')
      } finally {chance=oldChance;randInt=oldRandInt;log=oldLog}
    })()`))
  })

  it('retreats for the panic duration even beyond aggro range, then resumes normal AI', () => {
    cy.window().then(win => win.eval(`(() => {
      const oldChance=chance,oldDamage=damageRoll,oldRandInt=randInt
      try {
        enemies=[];occupied.clear()
        spawnPoint={x:5,y:5}
        player.freezing={active:false,turns:0};player.curseDebuffs=[]
        player.berryRegenTurns=0;player.speedPotionTurns=0
        consecutiveWaitTurns=0
        const victim=rushEnemy('Goblin',40,38)
        const ally=rushEnemy('Goblin',39,40)
        const range=effectiveAggroRange(ally)
        chance=p=>p===0.40
        randInt=(a,b)=>a===2&&b===4?2:oldRandInt(a,b)
        killEnemy(victim,true)
        rushCheck(ally.gangFleeTurns===2&&enemyIsFleeing(ally),'two panic turns')
        chance=()=>false
        enemyTurn()
        rushCheck(ally.gangFleeTurns===1,'panic ticks down after the first retreat')
        const first=Math.max(Math.abs(ally.x-player.x),Math.abs(ally.y-player.y))
        rushCheck(first===2,'one retreat step per panic turn')
        enemyTurn()
        const second=Math.max(Math.abs(ally.x-player.x),Math.abs(ally.y-player.y))
        rushCheck(ally.gangFleeTurns===0&&!enemyIsFleeing(ally),'panic ends after two turns')
        rushCheck(second===3&&second>range,'retreats outside aggro range while panicked')
        occupied.delete(keyXY(ally.x,ally.y));ally.x=39;ally.y=40;occupied.add(keyXY(39,40))
        damageRoll=()=>5
        const hp=player.hp
        enemyTurn()
        rushCheck(player.hp===hp-5,'normal attack AI resumes once panic ends')
      } finally {chance=oldChance;damageRoll=oldDamage;randInt=oldRandInt}
    })()`))
  })

  it('a heavy melee hit can silently scare only the survivor for 1-3 turns at 20%', () => {
    cy.window().then(win => win.eval(`(async () => {
      const oldChance=chance,oldDamage=damageRoll,oldRandInt=randInt,oldLog=log
      const messages=[]
      try {
        enemies=[];occupied.clear()
        spawnPoint={x:5,y:5}
        let rolls=[],ranges=[]
        const e=rushEnemy('Goblin',39,40)
        chance=p=>{rolls.push(p);return p===0.20}
        randInt=(a,b)=>{ranges.push([a,b]);return a===1&&b===3?2:oldRandInt(a,b)}
        damageRoll=()=>Math.floor(e.maxHp*0.5)+1
        log=m=>messages.push(m)
        await playerAttackEnemy(e,true)
        rushCheck(e.alive&&e.hp>0,'target survives a hit just over 50%')
        rushCheck(rolls.filter(p=>p===0.20).length===1,'one 20% heavy-hit roll')
        rushCheck(ranges.some(r=>r[0]===1&&r[1]===3),'1-3 turn roll')
        rushCheck(e.gangFleeTurns===2&&enemyIsFleeing(e),'heavy-hit panic duration')
        rushCheck(!messages.some(m=>m.includes('scared as its kin falls')||m.includes('Wounded ')),
          'heavy-hit panic logs nothing')
        enemies=[];occupied.clear()
        let exactRolls=[]
        const exact=rushEnemy('Goblin',39,40)
        chance=p=>{exactRolls.push(p);return p===0.20}
        damageRoll=()=>Math.floor(exact.maxHp*0.5)
        await playerAttackEnemy(exact,true)
        rushCheck(exact.hp>0&&!(exact.gangFleeTurns>0)&&!exactRolls.includes(0.20),
          'exactly 50% does not roll panic')
        enemies=[];occupied.clear()
        const lucky=rushEnemy('Goblin',39,40)
        chance=()=>false
        damageRoll=()=>Math.floor(lucky.maxHp*0.5)+1
        await playerAttackEnemy(lucky,true)
        rushCheck(lucky.hp>0&&!(lucky.gangFleeTurns>0),'failed 20% roll does not panic')
        enemies=[];occupied.clear()
        let championRolls=[]
        const champion=rushEnemy('Goblin',39,40);champion.prefix='Champion'
        chance=p=>{championRolls.push(p);return p===0.20}
        damageRoll=()=>Math.floor(champion.maxHp*0.5)+1
        await playerAttackEnemy(champion,true)
        rushCheck(champion.hp>0&&!(champion.gangFleeTurns>0)&&!championRolls.includes(0.20),
          'champions are immune to heavy-hit panic')
      } finally {chance=oldChance;damageRoll=oldDamage;randInt=oldRandInt;log=oldLog}
    })()`))
  })

  it('initializes, saves, restores and replay-snapshots gang panic state', () => {
    cy.window().then(win => win.eval(`(() => {
      const fresh=rushEnemy('Goblin',39,40)
      rushCheck(fresh.gangFleeTurns===0,'new enemy starts with zero panic turns')
      fresh.gangFleeTurns=3
      const save=JSON.parse(JSON.stringify(buildSaveObject()))
      rushCheck(save.enemies.find(other=>other.id===fresh.id).gangFleeTurns===3,'panic serialized')
      loadGameFromObject(save)
      const restored=enemies.find(other=>other.id===fresh.id)
      rushCheck(restored.gangFleeTurns===3&&enemyIsFleeing(restored),'panic restored as fleeing')
      startReplayRecording()
      rushCheck(replayData.initialState.enemies.find(other=>other.id===fresh.id).gangFleeTurns===3,
        'panic present in replay snapshot')
      replayRecording=false
    })()`))
  })

  it('replays gang panic retreat deterministically', () => {
    cy.window().then(win => win.eval(`(async () => {
      enemies=[];occupied.clear();spawnPoint={x:5,y:5}
      const e=rushEnemy('Goblin',39,40);e.gangFleeTurns=2
      player.freezing={active:false,turns:0};player.curseDebuffs=[]
      player.berryRegenTurns=0;player.speedPotionTurns=0
      consecutiveWaitTurns=0;rngState=917
      startReplayRecording()
      for(let i=0;i<3;i++) skipTurn()
      const state=()=>({hp:player.hp,turn:turnCount,enemies:buildSaveObject().enemies})
      const expected=JSON.parse(JSON.stringify(state())),recorded=JSON.parse(JSON.stringify(replayData))
      loadGameFromObject(recorded.initialState,{isReplayInit:true})
      replayAnimationsDisabled=true;replaySimulationMode=true;activeReplay=recorded
      replayPlaying=true;replayRecording=false;replayRngIndex=0
      try {
        for(const action of recorded.actions) await runReplayAction(action)
        rushCheck(replayRngIndex===recorded.rng.length,'same RNG trace')
        rushCheck(JSON.stringify(state())===JSON.stringify(expected),'same gang panic outcome')
      } finally {replayPlaying=false;replaySimulationMode=false;activeReplay=null}
    })()`))
  })

  it('replays pack movement and changing melee bonuses deterministically', () => {
    cy.window().then(win => win.eval(`(async () => {
      rushEnemy('Goblin',39,40);rushEnemy('Goblin',38,40);rushEnemy('Skink',40,42)
      player.freezing={active:false,turns:0};player.curseDebuffs=[]
      player.berryRegenTurns=0;player.speedPotionTurns=0
      consecutiveWaitTurns=0;rngState=917
      startReplayRecording()
      for(let i=0;i<3;i++) skipTurn()
      const state=()=>({hp:player.hp,turn:turnCount,enemies:buildSaveObject().enemies})
      const expected=JSON.parse(JSON.stringify(state())),recorded=JSON.parse(JSON.stringify(replayData))
      loadGameFromObject(recorded.initialState,{isReplayInit:true})
      replayAnimationsDisabled=true;replaySimulationMode=true;activeReplay=recorded
      replayPlaying=true;replayRecording=false;replayRngIndex=0
      try {
        for(const action of recorded.actions) await runReplayAction(action)
        rushCheck(replayRngIndex===recorded.rng.length,'same RNG trace')
        rushCheck(JSON.stringify(state())===JSON.stringify(expected),'same gang combat outcome')
      } finally {replayPlaying=false;replaySimulationMode=false;activeReplay=null}
    })()`))
  })
})
