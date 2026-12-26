function beginMessageGame() {
  cy.visit('/')
  cy.get('#raceName').clear().type('Message Tester')
  cy.get('#worldSizeSelect').select('XS')
  cy.get('#btnBegin').click()
  cy.get('#loadingOverlay').should('not.be.visible')
  cy.get('#raceOverlay').should('not.have.class', 'show')
}
describe('Damage, healing, and equipped Hunter quest messages', () => {
  it('logs damage before the low-health warning for melee, arrows, poison, and freezing', () => {
    beginMessageGame()
    cy.window().then(win=>win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw new Error(msg)}
      replayRecording=false;replayAnimationsDisabled=true;player.maxHp=100;player.equip={weapon:null,armor:null,shield:null}
      player.godMode=false;player.invisibleTurns=0;currentZ=0;map=surfaceMap;spawnPoint={x:120,y:120}
      player.x=40;player.y=40;map[40][40]='grass';npcs=[];enemies=[];occupied.clear()
      const old={log,chance,damageRoll},messages=[]
      try {
        log=msg=>messages.push(msg);chance=()=>false;damageRoll=()=>5
        const reset=()=>{messages.length=0;player.hp=21;player.lowHpWarningActive=false}
        const e=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Centaur,baseName:'Centaur',name:'Centaur',x:43,y:40,
          level:0,alive:true,hp:100,maxHp:100,abilities:[],equipment:null,prefix:null,summonedTurn:null})
        reset();enemyAttackPlayer(e,true)
        check(messages[0].includes('hits you')&&messages[1]==="You're hurt badly.",'melee damage before warning')
        e.shooterAbility=Object.keys(RANGED_CONFIG.abilities).find(k=>RANGED_CONFIG.abilities[k].projectile==='arrow');e.shotsRemaining=10;e.shooterMode='ranged'
        reset();enemyRangedAttackPlayer(e,[{x:43,y:40},{x:40,y:40}])
        check(messages[0].includes('at you for 5 damage')&&messages[1]==="You're hurt badly.",'arrow damage before warning')
        reset();player.hp=20;player.poisonTurns=2;tickPlayerPoison()
        check(messages[0]==='Poison deals 1 HP damage.'&&messages[1]==="You're hurt badly.",'poison damage before warning')
        reset();map[40][40]='snow';player.freezing={active:true,turns:WORLD_GEN_CONFIG.environment.freezingDamageIntervalTurns-1}
        player.hp=20;tickFreezing()
        check(messages[0].includes('freezing cold bites')&&messages[1]==="You're hurt badly.",'cold damage before warning')
      } finally {log=old.log;chance=old.chance;damageRoll=old.damageRoll}
    })()`))
  })
  it('logs potion/herb use before poison recovery and omits poison durations', () => {
    beginMessageGame()
    cy.window().then(win=>win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw new Error(msg)}
      replayRecording=false;player.equip={weapon:null,armor:null,shield:null};resetSwimming()
      const old={log,enemyTurn,npcTurn,chance},messages=[]
      try {
        log=msg=>messages.push(msg);enemyTurn=()=>{};npcTurn=()=>{}
        player.hp=20;player.maxHp=100;player.poisonTurns=5;player.inventory=[{kind:'potion',count:1}]
        usePotion(0)
        check(messages[0]==='You drink a Life Potion and feel fully restored.'&&messages[1]==='The poison leaves your body.','potion before cure')
        messages.length=0;player.hp=20;player.poisonTurns=5;player.inventory=[{kind:'herb',count:1}]
        useHerb(0)
        check(messages[0].startsWith('You eat the Healing Herb')&&messages[1]==='The poison leaves your body.','herb before cure')
        messages.length=0;chance=()=>true;player.poisonTurns=0
        const scorpion={name:'Scorpion',abilities:['poison']}
        applyEnemyPoison(scorpion);applyEnemyPoison(scorpion)
        check(messages[0]==='The Scorpion poisons you!'&&messages[1]==="The Scorpion's venom renews your poison.",'duration omitted on application and refresh')
        check(player.poisonTurns>0,'poison counter still applied')
      } finally {log=old.log;enemyTurn=old.enemyTurn;npcTurn=old.npcTurn;chance=old.chance}
    })()`))
  })
  it('acknowledges equipped quest gear without removing it or completing the quest', () => {
    beginMessageGame()
    cy.window().then(win=>win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw new Error(msg)}
      replayRecording=false;enemies=[];npcs=[];player.inventory=[]
      const gear={kind:'weapon',base:'Dagger',name:'Dagger',atk:1,grace:5,hunterQuestId:'hunter_test'}
      player.equip={weapon:gear,armor:null,shield:null}
      player.inventory=[{...gear,hunterQuestId:null}]
      oldHunterQuest={id:'hunter_test',type:'recover_item',state:'ready',targetItemName:'Dagger',targetItem:gear,rewardXp:100}
      const oldLog=log,messages=[];log=msg=>messages.push(msg)
      try {
        interactOldHunter()
        check(messages[0]==="Old Hunter says: I see that you have retrieved my Dagger. You aren't trying to claim it as your own now, are you? Will you give it back?",'equipped item dialogue')
        check(player.equip.weapon===gear&&oldHunterQuest.state==='ready','gear and quest unchanged')
        const saved=JSON.parse(JSON.stringify(buildSaveObject()));loadGameFromObject(saved)
        messages.length=0;interactOldHunter()
        check(messages[0].includes('retrieved my Dagger'),'equipped item recognized after load')
        player.inventory.push(player.equip.weapon);player.equip.weapon=null
        interactOldHunter()
        check(oldHunterQuest.state==='completed'&&!player.inventory.some(i=>i.hunterQuestId==='hunter_test'),'normal unequipped hand-in still works')
        check(player.inventory.some(i=>i.name==='Dagger'&&!i.hunterQuestId),'same-name spare is preserved')
        const commentIndex=messages.findIndex(text=>text.startsWith('Old Hunter says: You brought my Dagger back.'))
        const lessonIndex=messages.findIndex(text=>text.startsWith('Old Hunter says: Slaying what stands before you'))
        check(commentIndex>=0&&lessonIndex>commentIndex,
          'delivering a recovered item comments on it before the Tracking lesson')
        const flavors=[
          [{type:'kill_specific',targetName:'Tough Wolf'},'Tough Wolf'],
          [{type:'kill_group',targetBaseName:'Wolf',required:3},'3 Wolves'],
          [{type:'investigate_area',targetLabel:'a cave entrance',targetX:50,targetY:40},'a cave entrance'],
          [{type:'deliver_item',targetItemName:'Iron Sword'},'Iron Sword'],
          [{type:'recover_item',targetItemName:'Dagger'},'Dagger'],
          [{type:'rare_hunt',targetName:'Owlbear'},'Owlbear']
        ]
        for(const [quest,subject] of flavors)
          check(hunterCompletionFlavor(quest).includes(subject),'completion comment mentions '+subject)
      } finally {log=oldLog}
    })()`))
  })
  it('shows the completion comment alone with Continue before the Tracking lesson', () => {
    beginMessageGame()
    cy.window().then(win=>win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      replayRecording=false;replayPlaying=false;replayAnimationsDisabled=true
      enemies=[];occupied.clear()
      const hunter=npcs.find(n=>n.name==='Old Hunter')
      check(!!hunter,'Old Hunter exists')
      player.x=hunter.x+1;player.y=hunter.y;player.trackingLearned=false;player.inventory=[]
      const oldTile=map[player.y][player.x];map[player.y][player.x]='grass'
      const beforeXp=player.totalXpEarned
      oldHunterQuest={id:'hunter_stage',type:'investigate_area',state:'ready',
        targetLabel:'a cave entrance',targetX:hunter.x,targetY:hunter.y,rewardXp:100}
      check(openNpcMenu(hunter),'hunter menu opens')
      const actions=()=>[...document.querySelectorAll('#npcChoices button')].map(button=>button.dataset.action)
      const quest=[...document.querySelectorAll('#npcChoices button')].find(button=>button.dataset.action==='quest')
      check(quest?.textContent.includes('Claim hunting reward'),'claim choice offered')
      quest.click()
      const first=document.getElementById('npcSpeech').textContent
      const afterClaim=actions()
      const goodbye=document.getElementById('btnNpcGoodbye')
      const stateAfterClaim={completed:oldHunterQuest.state,tracking:player.trackingLearned,
        earnedXp:player.totalXpEarned-beforeXp}
      const goodbyeHidden=goodbye.hidden
      check(document.querySelectorAll('#npcChoices [data-action="continueDialogue"]').length===1,
        'the Continue choice is shown once')
      document.querySelector('#npcChoices [data-action="continueDialogue"]').click()
      const second=document.getElementById('npcSpeech').textContent
      const afterContinue=actions(),goodbyeAfter=goodbye.hidden
      map[player.y][player.x]=oldTile;closeNpcMenu()
      return {first,afterClaim,goodbyeHidden,stateAfterClaim,second,afterContinue,goodbyeAfter}
    })()`)).then(result=>{
      expect(result.first).to.equal('You investigated a cave entrance nearby. Good. I can put that worry to rest.')
      expect(result.afterClaim).to.deep.equal(['continueDialogue'])
      expect(result.goodbyeHidden,'only Continue is shown while the comment is pending').to.equal(true)
      expect(result.stateAfterClaim.completed).to.equal('completed')
      expect(result.stateAfterClaim.tracking).to.equal(true)
      expect(result.stateAfterClaim.earnedXp).to.be.greaterThan(0)
      expect(result.second).to.contain('Slaying what stands before you')
      expect(result.second).to.contain("I'll teach you my craft.")
      expect(result.second).not.to.contain('You investigated a cave entrance')
      expect(result.afterContinue).to.include('talk')
      expect(result.afterContinue).to.include('quest')
      expect(result.afterContinue).not.to.include('continueDialogue')
      expect(result.goodbyeAfter,'Goodbye returns after the follow-up').to.equal(false)
    })
  })
})
