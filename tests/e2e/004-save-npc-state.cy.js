describe('Exact current-save state restoration', () => {
  beforeEach(() => {
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout:60000}).should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => {
      cy.window().then(win => {
        expect(save.version, 'shared test fixture matches the current save format').to.equal(win.VAGABOND_SAVE_VERSION)
        win.__npcRestoreFixture=save
        win.eval('loadGameFromObject(window.__npcRestoreFixture,{isReplayInit:true})')
        delete win.__npcRestoreFixture
      })
    })
  })

  it('preserves valid empty NPC lists and RNG through save and replay restoration', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      replayRecording=false;replayPlaying=false;npcs=[]
      const snapshot=JSON.parse(JSON.stringify(buildSaveObject()))
      const oldSpawn=spawnNpcs
      try {
        spawnNpcs=()=>{throw Error('load attempted to generate replacement NPCs')}
        for(const opts of [{},{isReplayInit:true},{isReplayRestore:true}]) {
          npcs=[{name:'Unwanted NPC',x:0,y:0}]
          loadGameFromObject(snapshot,opts)
          check(npcs.length===0,'empty saved NPC list retained')
          check(rngState===snapshot.rngState,'NPC restoration does not consume RNG')
          check(buildSaveObject().npcs.length===0,'empty state survives resaving')
        }
      } finally {spawnNpcs=oldSpawn}
    })()`))
  })

  it('keeps the Herbalist gift greeting visible and rolls rare brother gossip only when requested', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const herbalist=npcs.find(n=>n.name==='Herbalist')
      const fisherman=npcs.find(n=>n.name===FISHERMAN_NAME)
      check(!!herbalist&&!!fisherman,'both NPCs are in the saved world')
      raceOpen=false;currentZ=0;map=surfaceMap;replayRecording=false;replayPlaying=false;replaySimulationMode=false
      herbalistGiftGiven=false;player.x=herbalist.x+1;player.y=herbalist.y
      const count=()=>player.inventory.filter(i=>i.kind==='herb').reduce((n,i)=>n+(i.count||1),0)
      const before=count(),oldRng=rng
      try {
        rng=()=>{throw Error('opening Herbalist used RNG')}
        check(openNpcMenu(herbalist),'herbalist menu opens')
        check(npcMenuOptions(herbalist).some(o=>o.id==='gossip'&&o.label==='Gossip'),'generic gossip label')
        check(count()===before+1&&herbalistGiftGiven,'opening Herbalist gives exactly one herb immediately')
        check(document.getElementById('npcSpeech').textContent.includes('Take this healing herb'),
          'gift line is the opening greeting')
        const turns=turnCount
        rng=()=>.5
        selectNpcMenuOption('talk')
        check(count()===before+1,'Talk does not grant another herb')
        rng=()=>.099999
        selectNpcMenuOption('gossip')
        const direction=TRACK_DIRECTIONS[trackDirection(fisherman.x-herbalist.x,fisherman.y-herbalist.y)]
        check(document.getElementById('npcSpeech').textContent.includes('my brother') &&
          document.getElementById('npcSpeech').textContent.includes('to the '+direction),
          '10% gossip gives a family relation and a world-relative direction')
        rng=()=>.1
        selectNpcMenuOption('gossip')
        check(!document.getElementById('npcSpeech').textContent.includes('my brother'),
          '10% boundary does not reveal brother gossip')
        check(count()===before+1&&turnCount===turns,'gossip does not grant more herbs or cost a turn')
        closeNpcMenu()
        const saved=structuredClone(buildSaveObject())
        loadGameFromObject(saved,{isReplayInit:true})
        check(herbalistGiftGiven&&count()===before+1,'gift flag and inventory survive save/load')
      } finally {rng=oldRng;closeNpcMenu()}
    })()`))
  })

  it('keeps hunter gameplay deterministic and detaches pending AI dialogue', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const hunter=npcs.find(n=>n.name==='Old Hunter')
      raceOpen=false;currentZ=0;map=surfaceMap;replayRecording=false;replayPlaying=false;replaySimulationMode=false
      player.x=hunter.x+1;player.y=hunter.y
      const sample=WorldObservations.nearbyCreatures({x:1,y:1},[{x:2,y:2,alive:true,name:'Wolf'}],[[],[],[null,null,'forest']],()=>true, NpcDialogue.profile('old_hunter').knowledge.nearby_creatures)
      const geo=WorldObservations.surfaceGeography({x:1,y:1},[['forest','grass','snowmountain'],['forest','grass','snowmountain'],['forest','grass','snowmountain']])
      check(geo.some(f=>f.includes('forests lie west'))&&geo.some(f=>f.includes('mountains lie east')),'geography uses speaker-relative directions')
      check(WorldObservations.dialogueContext(sample,geo).includes('Wolf (nearby, south-east, forest)'),'typed sightings use gossip observations')
      const caveTerrain=Array.from({length:8},()=>Array(8).fill('grass'))
      caveTerrain[1][1]='dwarvengate'; caveTerrain[1][3]='caveentrance'; caveTerrain[7][7]='caveentrance'
      const caveGeo=WorldObservations.surfaceGeography({x:1,y:1},caveTerrain)
      check(caveGeo[0].includes('nearest cave entrance lies east')&&caveGeo[0].includes('nearby'),'nearest ordinary cave uses speaker position, not fort gate')
      for(const size of [128,256]) {
        for(const [fraction,band] of [[0.04,'very close'],[0.05,'very close'],[0.06,'nearby'],[0.25,'nearby'],[0.26,'farther away'],[0.5,'farther away'],[0.51,'distant'],[0.75,'distant'],[0.76,'very distant']]) {
          const distance=Math.floor(size*fraction)
          const terrain=Array.from({length:size},()=>Array(size).fill('grass'))
          terrain[0][distance]='caveentrance'
          check(WorldObservations.surfaceGeography({x:0,y:0},terrain)[0].includes("("+band+", about "+distance+" paces in a straight line)"),'cave distance scales with world size')
        }
      }
      check(WorldObservations.surfaceGeography({x:7,y:6},caveTerrain)[0].includes('south'),'speaker movement changes nearest cave')
      check(WorldObservations.surfaceGeography({x:0,y:0},[['grass']])[0]==='No known surface cave entrance.','no cave is reported explicitly')
      for(const question of ['where is the nearest cave?','Any caves nearby?','Closest cave?']) check(WorldObservations.questionSources(question).geography,'cave question selects geography')
      check(sample[0].direction==='south-east','gossip uses full compass names')
      check(NpcDialogue.prompt('old_hunter',{location:'village',nearby_creatures:sample}).includes('south-east'),'prompt uses full directions')
      const gossipPrompt=NpcDialogue.prompt('old_hunter',{location:'village',nearby_creatures:sample})
      const askPrompt=NpcDialogue.immersivePrompt(NpcDialogue.profile('old_hunter').ask_prompt,true)
      for(const text of [gossipPrompt,askPrompt]) {
        check(text.includes('only reality that exists')&&text.includes('unfamiliar concept')&&text.includes('redirect the conversation'),'shared immersion rules')
        check(!text.includes('wilderness of Vagabond')&&!text.includes('living in Vagabond')&&!text.includes('Gothic or Diablo'),'no external world framing')
      }
      check(askPrompt.includes('Prioritize concrete facts')&&askPrompt.includes('explicitly name the reported creatures')&&askPrompt.includes('Preserve the supplied risk ranking')&&askPrompt.includes('2–4 short sentences, using no more than 60 words')&&askPrompt.includes('Never invent creature behavior, threats or equipment recommendations')&&!askPrompt.includes('omit relevant facts merely to keep the answer short'),'typed answers prioritize concrete facts within a concise dialogue target')
      check(askPrompt.includes('strange mushrooms')&&askPrompt.includes('Never identify, define or explain')&&!gossipPrompt.includes('strange mushrooms'),'typed dialogue includes illustrative reactions without bloating gossip')
      check(NpcDialogue.groundedDialogue('Wolf to the SE in the forest.',sample)==='Wolf to the south-east in the forest.','generated compass abbreviation expanded')
      check(NpcDialogue.groundedDialogue('Wolf near the old bridge.',sample)===null,'unsupported landmark rejected')
      const md=['# Wildlife','Wolves hunt.','## Wolf','Pack hunter.','### Howl','Calls allies.','# Secret','Hidden fact.','# Tracking','Paw prints.'].join(String.fromCharCode(10))
      const extracted=NpcDialogue.extractKnowledge(md,['Wildlife','Tracking'])
      check(extracted.includes('Wolves hunt.')&&extracted.includes('Pack hunter.')&&extracted.includes('Calls allies.')&&extracted.includes('Paw prints.')&&!extracted.includes('Hidden fact.'),'extract permitted headings and descendants without unrelated siblings')
      const selected=NpcDialogue.selectKnowledge(extracted,'paw prints',30)
      check(selected.includes('Paw prints.')&&selected.length<=30,'prioritize relevant knowledge within budget')
      const comparison=['## Rat','A weak creature.','## Owlbear','A formidable creature.','## Relative strength of creatures','The strongest creatures include Liches and Cave Trolls.'].join(String.fromCharCode(10))
      const ranked=NpcDialogue.selectKnowledge(comparison,'what is the strongest creature you know about',120)
      check(ranked.includes('Liches and Cave Trolls')&&!ranked.includes('Owlbear'),'comparative knowledge outranks generic creature matches')
      const oldRoll=NpcDialogue.loreRoll, oldGenerate=NpcDialogue.generate, oldCancel=NpcDialogue.cancel
      let requests=0,cancels=0,complete,progress
      try {
        NpcDialogue.generate=(key,knowledge,onProgress,onDone)=>{requests++;complete=onDone;progress=onProgress;progress("Preparing local AI… 50%");return true}
        NpcDialogue.cancel=()=>{cancels++}
        check(openNpcMenu(hunter),'hunter menu opens')
        check(npcMenuOptions(hunter).some(o=>o.id==='gossip'&&o.label==='Gossip'),'gossip label')
        check(npcMenuOptions(hunter).some(o=>o.id==='ask'&&o.label==='Ask anything'),'hunter question option')
        check(!npcMenuOptions(npcs.find(n=>n.name==='Herbalist')).some(o=>o.id==='ask'),'question restricted to hunter')
        const oldAsk=NpcDialogue.ask, oldLog=log
        const dialogueLog=[]
        try {
          log=(msg,...args)=>{dialogueLog.push(msg);return oldLog(msg,...args)}
          NpcDialogue.ask=(key,headings,question,show,done,context)=>{
            check(!context.includes('Regional geography:'),'tracking question omits geography')
            check(!context,'tracking question omits unrelated dynamic context')
            const route=WorldObservations.questionSources('Which direction should I avoid?')
            check(route.regional&&route.traveler&&!route.local&&!route.geography&&!route.quest&&!route.lore,'danger question selects only relevant sources')
            check(route.threatRanges.join(',')==='local','unqualified danger is local')
            const east=WorldObservations.questionSources('what beast are lurking in the east')
            check(east.regional&&east.regionalDetails&&!east.local&&east.sectors.join(',')==='east','directional creature question uses regional facts')
            check(east.threatRanges.join(',')==='local,regional,distant','unqualified named direction covers all distances')
            check(WorldObservations.questionSources('What beasts inhabit the northeastern lands?').sectors.join(',')==='north-east','compound adjective recognized')
            check(WorldObservations.questionSources('Is it safe a short distance east?').threatRanges.join(',')==='local','explicit nearby direction stays local')
            const expedition=WorldObservations.questionSources('Where should I go for a long expedition?')
            check(expedition.regional&&!expedition.quest&&expedition.threatRanges.join(',')==='regional,distant','long expedition includes farther threats without quest context')
            check(!NpcDialogue.unfamiliarQuestion('what beast are lurking in the east')&&NpcDialogue.unfamiliarQuestion('Explain quicksort in Python'),'external examples selected only for unfamiliar questions')
            check(WorldObservations.questionSources('Which distant regions are dangerous?').threatRanges.join(',')==='distant','distant danger selected')
            const terrain=Array.from({length:260},()=>Array(260).fill('grass'))
            const stats={atk:10,def:5,spd:5,grace:0,hp:50,maxHp:50}
            const novice={...stats,level:1,race:'Human',atk:2}
            const reference={...stats,atk:30,maxHp:100}
            check(WorldObservations.travelerContext(novice,reference).includes('combat experience: novice; combat strength: weak'),'novice strength explicit')
            check(WorldObservations.travelerContext(novice,reference)===WorldObservations.travelerContext({...novice,hp:1},reference),'current wounds do not affect traveler assessment')
            check(WorldObservations.threatRatio(novice,reference)===WorldObservations.threatRatio({...novice,hp:1},reference),'current wounds do not affect risk')
            const beasts=[{...stats,alive:true,x:140,y:130},{...stats,atk:100,alive:true,x:230,y:130}]
            const risks=WorldObservations.regionalThreats({x:130,y:130},terrain,beasts,()=>true,stats,['local','regional','distant'])
            check(risks.length===3&&risks[0].includes('east: dangerous')&&!risks[0].includes('very dangerous')&&risks[1].includes('no known hostile sightings')&&risks[2].includes('east: very dangerous'),'distance bands isolate distant threats')
            beasts[0].name='Wolf'; beasts[1].name='Owlbear'
            const eastFacts=WorldObservations.regionalThreats({x:130,y:130},terrain,beasts,()=>true,stats,['local'],['east'],true).join(' ')
            check(eastFacts.includes('Wolf')&&!eastFacts.includes('Owlbear')&&eastFacts.includes('grassland'),'directional facts exclude distant creatures')
            check(key==='old_hunter'&&['Tracking','The Village','Inhabitants','Races','Forests','Wildlife','Undead and spirits','Creatures of the deep mines','Relative strength of creatures'].every(h=>headings.includes(h))&&question==='How do I track beasts?','question and configured headings forwarded')
            done('Look for paw prints.')
          }
          selectNpcMenuOption('ask')
          const form=document.querySelector('.npc-question-form')
          const questionField=form.querySelector('textarea')
          check(questionField?.rows===2&&questionField.wrap==='soft'&&questionField.maxLength===240,'two-line wrapping question field')
          check(npcMenuOptions(hunter).at(-1).id==='ask','question option is last')
          questionField.value='How do I track beasts?'
          const newlineKey=new KeyboardEvent('keydown',{key:'Enter',shiftKey:true,cancelable:true,bubbles:true})
          questionField.dispatchEvent(newlineKey)
          check(!newlineKey.defaultPrevented&&dialogueLog.length===0,'shift enter permits newline without submitting')
          const enterKey=new KeyboardEvent('keydown',{key:'Enter',cancelable:true,bubbles:true})
          questionField.dispatchEvent(enterKey)
          check(enterKey.defaultPrevented,'enter submits instead of inserting newline')
          check(document.getElementById('npcSpeech').textContent==='Look for paw prints.','question answer displayed')
          check(dialogueLog[0]==='You ask Old Hunter: How do I track beasts?'&&dialogueLog[1]==='Old Hunter says: Look for paw prints.','question logged before answer')
          NpcDialogue.ask=(key,headings,question,show,done,context)=>{
            const expected=WorldObservations.surfaceGeography(hunter,surfaceMap)[0]
            check(question==='where is the nearest cave?'&&context.includes(expected),'actual cave geography reaches typed dialogue')
            done('I know the way.')
          }
          questionField.value='where is the nearest cave?'
          questionField.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',cancelable:true,bubbles:true}))

        } finally { NpcDialogue.ask=oldAsk;log=oldLog }
        const before=rngState, turns=turnCount
        check(npcMenuOptions(hunter).map(o=>o.id).slice(0,3).join(',')==='talk,gossip,shareNews','news follows gossip')
        const newsSample=['You strike the Wolf with your Sword for 5.','The Wolf hits you for 3.','You swing your Sword at the Wolf but miss.','You dodge the arrow.','Poison deals 1 HP damage.','Poison deals 2 HP damage.','You hit something hard. It turns out to be a stone.','You found a Ruby.']
        check(NpcDialogue.filterNews(newsSample).join('|')===newsSample.slice(6).join('|'),'news retains discoveries without damage ticks')
        check(NpcDialogue.filterNews(['Game loaded.','God mode: SPD 50.','[TROLLING] Condition met','The Merchant now stocks 217 identified test artifacts.','You gain 41 XP.','You reached Level 2!','You have slain the Scorpion!']).join('|')==='You have slain the Scorpion!','news excludes technical messages')
        check(NpcDialogue.newsReports(['You have slain the Scorpion!'])[0]==='I slew the Scorpion!','news assigns deeds to adventurer')
        check(NpcDialogue.newsReports(["You're hurt badly.",'You open a chest and find a Ruby.']).join('|')==="I was badly wounded.|I found a Ruby in a chest.",'news preserves injury and discovery grammar')
        check(NpcDialogue.newsReports(['You automatically equip the Short Sword. (+3 ATK, +4 GRACE)'])[0]==='I equipped the Short Sword.','news omits equipment stat annotations')
        check(NpcDialogue.filterNews(['Save download requested.','Scorpion outpaces your stoneware tankard, striking again!','Your Sword outpaces the Wolf, striking again!','The Scorpion poisons you!','You have slain the Scorpion!']).join('|')==='The Scorpion poisons you!|You have slain the Scorpion!','news filters extra strikes and save notifications without removing exclamations')
        const blockedNews=['You need a Pickaxe to mine stone and crystals.', "You don't know how to swim.", 'You cannot mine while standing in water.', 'You need a shovel to dig in sand.', 'You cannot equip a bow without arrows.', 'There is nothing to loot here.', 'You have already dug here.']
        const realNews=['The Scorpion poisons you!', 'You found a Ruby!', "You're hurt badly.", 'You have slain the Scorpion!']
        check(NpcDialogue.filterNews([...blockedNews,...realNews]).join('|')===realNews.join('|'),'news excludes blocked actions but retains consequences and exclamations')
        check(NpcDialogue.newsBrief(NpcDialogue.filterNews(blockedNews)).length===0,'blocked actions do not count as fresh news')
        const opponents=[{name:'Wasp',strength:5},{name:'Hogwyrm',strength:20},{name:'Lich',strength:50}]
        const encounters=['You have slain the Wasp!','You have slain the Hogwyrm!','The Lich has spotted you!','You found a Ruby.']
        check(NpcDialogue.selectNewsEnemies(encounters,opponents).join('|')===encounters.slice(1).join('|'),'news retains two strongest opponents in chronological order')
        check(NpcDialogue.selectNewsEnemies([...encounters,'The Wasp has tasted victory. It grows stronger.'],opponents).length===5,'news retains fatal encounters')
        const brief=NpcDialogue.newsBrief(['You gather a bundle of dry brushwood.','You search through the undergrowth but find no food.',"You're hurt badly.",'The Scorpion poisons you!',"The Scorpion's venom renews your poison.",'You have fallen... and awaken at the Temple. You lose 0 XP and 1 max HP permanently. You dropped Buckler where you fell.'])
        check(brief.at(-1)==='I died and then woke up at the Temple. I lost Buckler when I died!','death takes priority and omits stats')
        check(brief.includes("I was badly wounded!")&&brief.filter(t=>/poison|venom/i.test(t)).length===1&&brief.length<=6,'news prioritizes injury and condenses poison')
        const chronological=NpcDialogue.newsBrief(['You open a chest and find a Scroll of Time Shift!', 'The Scorpion has spotted you!', 'Time stands still around you!', 'The Scorpion poisons you!', "You're hurt badly.", 'You have fallen... and awaken at the Temple.'])
        check(chronological.join('|')==='I found a Scroll of Time Shift in a chest!|The Scorpion spotted me!|Time stood still around me!|The Scorpion poisoned me!|I was badly wounded!|I died and then woke up at the Temple!','news preserves chronological order and marks important events')
        const oldLocalGenerate=LocalAI.generate
        try {
          LocalAI.generate=(messages,options)=>{
            check(options.temperature===0.5,'news uses moderate sampling temperature')
            check(messages[0].content.includes('Mention at least one specific detail')&&messages[0].content.includes('Never invent past events')&&options.max_tokens===150,'news requires concrete grounded reactions')
            check(messages[0].content.includes('Test Traveler'),'known traveler name is supplied to system prompt')
            check(messages[0].role==='system'&&messages[1].role==='user','news uses separate chat roles')
            check(messages[1].content.includes('I died and then woke up at the Temple!')&&messages[0].content.includes('acknowledge their death'),'death is a first-person account with explicit priority')
            return true
          }
          NpcDialogue.shareNews('old_hunter',['You have fallen... and awaken at the Temple.'],()=>{},()=>{},'Test Traveler')
        } finally {LocalAI.generate=oldLocalGenerate}
        const oldNews=NpcDialogue.shareNews
        try {
          log('You found a Ruby.','loot')
          NpcDialogue.shareNews=(key,messages,show,done)=>{check(key==='old_hunter'&&messages.includes('You found a Ruby.'),'news receives full recent log');done('A fine find!');return true}
          selectNpcMenuOption('shareNews')
          check(document.getElementById('npcSpeech').textContent==='A fine find!'&&npcNewsContext.includes('A fine find!'),'news reaction and follow-up context')
          const firstCursor=newsReadByNpc[hunter.name]
          log('You found a Sapphire!','loot')
          NpcDialogue.shareNews=(key,messages,show,done)=>{check(messages.includes('You found a Sapphire!')&&!messages.includes('You found a Ruby.'),'new news excludes old reports');done('A sapphire!');return true}
          selectNpcMenuOption('shareNews')
          check(newsReadByNpc[hunter.name]>firstCursor,'successful news advances cursor')
          const memory=snapshotNewsMemory()
          resetNewsMemory()
          restoreNewsMemory(memory)
          check(newsReadByNpc[hunter.name]===memory.read[hunter.name]&&newsHistory.some(e=>e.text==='You found a Sapphire!'),'news memory round trip')
          NpcDialogue.shareNews=(key,messages,show,done)=>{check(messages.includes('You found a Sapphire!'),'no new reports allows old news');return false}
          selectNpcMenuOption('shareNews')
          check(NpcDialogue.profile('old_hunter').news_fallback.includes(document.getElementById('npcSpeech').textContent),'news fallback is in character')
          check(newsReadByNpc[hunter.name]===memory.read[hunter.name],'fallback does not advance cursor')
          check(rngState===before&&turnCount===turns,'news is presentation only')
        } finally {NpcDialogue.shareNews=oldNews}
        NpcDialogue.loreRoll=()=>true
        selectNpcMenuOption('gossip')
        check(requests===0,'ancient forest lore does not invoke AI')
        NpcDialogue.loreRoll=()=>false
        selectNpcMenuOption('gossip')
        check(requests===1,'ordinary gossip requests local AI')
        check(document.getElementById('npcSpeech').textContent.includes('50%'),'progress is not replaced by fallback')
        complete('Test hunter dialogue.')
        check(document.getElementById('npcSpeech').textContent==='Test hunter dialogue.','completed dialogue is shown')
        selectNpcMenuOption('gossip')
        check(requests===2,'next gossip requests a new dialogue')
        const lore=hunter.lines?.[0]||'The ancient forest is no place for careless travelers.'
        complete(null)
        check(document.getElementById('npcSpeech').textContent.includes(lore),'failed AI uses original lore')
        NpcDialogue.generate=()=>false
        selectNpcMenuOption('gossip')
        check(document.getElementById('npcSpeech').textContent.includes(lore),'unavailable AI uses original lore')
        check(rngState===before&&turnCount===turns,'gossip does not consume RNG or turns')
        const beforeClose=cancels
        closeNpcMenu()
        check(cancels>beforeClose,'closing detaches local AI dialogue')
        complete('Stale hunter dialogue.')
        replaySimulationMode=true
        check(interactNpcTopic(hunter,'gossip',false),'replay gossip resolves')
        check(requests===2,'replay never requests AI')
      } finally {
        replaySimulationMode=false;NpcDialogue.loreRoll=oldRoll;NpcDialogue.generate=oldGenerate;NpcDialogue.cancel=oldCancel;closeNpcMenu()
      }
    })()`))
  })

  it('shows the Herbalist gift on entry and gossip when selected on mobile', () => {
    cy.viewport(390, 740)
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const herbalist=npcs.find(n=>n.name==='Herbalist')
      raceOpen=false;currentZ=0;map=surfaceMap;replayRecording=false;replayPlaying=false
      herbalistGiftGiven=false;player.x=herbalist.x+1;player.y=herbalist.y
      const oldRng=rng
      try {
        rng=()=>0
        check(openNpcMenu(herbalist),'first gossip menu opens')
        const overlay=document.getElementById('npcOverlay')
        const panel=document.getElementById('npcPanel')
        const logPanel=document.getElementById('logpanel')
        const stage=document.getElementById('stage')
        const stageZ=parseInt(getComputedStyle(stage).zIndex,10)||0
        const logZ=parseInt(getComputedStyle(logPanel).zIndex,10)||0
        check(document.body.classList.contains('npc-dialogue-open') && stageZ>logZ,
          'mobile stage rises above the message log during conversation')
        const sheet=panel.getBoundingClientRect(),logRect=logPanel.getBoundingClientRect()
        const left=Math.max(sheet.left,logRect.left),right=Math.min(sheet.right,logRect.right)
        const top=Math.max(sheet.top,logRect.top),bottom=Math.min(sheet.bottom,logRect.bottom)
        check(right>left && bottom>top &&
          overlay.contains(document.elementFromPoint((left+right)/2,(top+bottom)/2)),
          'mobile conversation actually covers the message log where they overlap')
        check(parseFloat(getComputedStyle(document.getElementById('npcSpeech')).fontSize)>=15,
          'mobile spoken dialogue has legible text')
        const single=document.querySelector('#npcChoices [data-action="makePotion"]')
        const batch=document.querySelector('#npcChoices [data-action="makeAllPotions"]')
        const a=single.getBoundingClientRect(),b=batch.getBoundingClientRect()
        check(Math.abs(a.top-b.top)<2&&a.right<=b.left&&b.right<=sheet.right,
          'both brewing choices fit side by side on mobile')
        check(document.getElementById('npcSpeech').textContent.includes('Take this healing herb'),
          'gift greeting is visible before selecting a topic')
        selectNpcMenuOption('gossip')
        const speech=document.getElementById('npcSpeech').textContent
        check(speech.includes('my brother'),'gossip appears in the dialogue panel')
        document.getElementById('npcSpeech').textContent='Long conversation. '.repeat(80)
        check(panel.scrollHeight>panel.clientHeight,'long mobile dialogue scrolls inside its sheet')
        panel.scrollTop=panel.scrollHeight
        const goodbye=document.getElementById('btnNpcGoodbye').getBoundingClientRect()
        check(goodbye.bottom<=innerHeight+2&&goodbye.top>=0,
          'goodbye stays reachable after scrolling past a long conversation')
      } finally {rng=oldRng;closeNpcMenu()}
    })()`))
    cy.viewport(1280, 800)
  })

  it('keeps Herbalist services and the first gift in the conversation', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const herbalist=npcs.find(n=>n.name==='Herbalist')
      raceOpen=false;currentZ=0;map=surfaceMap;replayRecording=false;replayPlaying=false
      herbalistGiftGiven=false;player.x=herbalist.x+1;player.y=herbalist.y
      player.inventory=[];addInventoryItem('herb',{count:7});player.gold=150
      const turns=turnCount
      const quantity=kind=>player.inventory.filter(i=>i.kind===kind).reduce((n,i)=>n+(i.count||1),0)
      const button=action=>document.querySelector('#npcChoices [data-action="'+action+'"]')
      const speech=document.getElementById('npcSpeech')
      check(openNpcMenu(herbalist),'herbalist menu opens for services')
      check(herbalistGiftGiven&&quantity('herb')===8&&speech.textContent.includes('Take this healing herb'),
        'first opening grants the gift without selecting a service')
      for(const action of ['talk','gossip','purifyMushrooms','buyPotion','makePotion','makeAllPotions'])
        check(!!button(action),'direct conversation action '+action)
      check(!button('trade'),'no intermediate services choice')
      for(const [action,expected] of Object.entries({
        purifyMushrooms:'(2g each)',buyPotion:'(100g)',
        makePotion:'(3 herbs + 10g)',makeAllPotions:'(use all herbs)'
      })) {
        const service=button(action),detail=service.querySelector('.npc-dialogue-detail')
        check(detail?.textContent===expected&&getComputedStyle(detail).display==='block'&&
          parseFloat(getComputedStyle(detail).fontSize)<parseFloat(getComputedStyle(service).fontSize),
          'service requirements appear on a separate smaller line: '+action)
      }
      const single=button('makePotion'),batch=button('makeAllPotions')
      const a=single.getBoundingClientRect(),b=batch.getBoundingClientRect()
      check(single.parentElement===batch.parentElement&&Math.abs(a.top-b.top)<2&&a.right<=b.left,
        'brewing actions appear side by side')
      const mushroom=button('purifyMushrooms').querySelector('.npc-service-icon-slot')
      const potion=button('buyPotion').querySelector('.npc-service-icon-slot')
      const icon=potion.querySelector('img')
      const mr=mushroom.getBoundingClientRect(),pr=potion.getBoundingClientRect(),ir=icon.getBoundingClientRect()
      const labelLeft=slot=>slot.nextElementSibling.getBoundingClientRect().left
      check(Math.abs(mr.width-pr.width)<1&&Math.abs(mr.height-pr.height)<1&&
        Math.abs(labelLeft(mushroom)-labelLeft(potion))<1&&
        Math.abs(ir.height-pr.height)<1&&icon.src.includes('life-potion.png'),
        'potion sprite fills the same icon slot and uses the same label spacing as the mushroom')
      button('buyPotion').click()
      check(npcMenuOpen&&!tradeOpen&&speech.textContent.includes('You buy a Life Potion'),
        'purchase feedback appears in conversation')
      check(quantity('herb')===8&&quantity('potion')===1&&player.gold===50,'first gift and purchase')
      button('makePotion').click()
      check(quantity('herb')===5&&quantity('potion')===2&&player.gold===40,'single brew')
      button('makeAllPotions').click()
      check(quantity('herb')===2&&quantity('potion')===3&&player.gold===30,'batch brew')
      check(npcMenuOpen&&!tradeOpen&&turnCount===turns,'services keep menu open without spending turns')
      closeNpcMenu()
      check(openNpcMenu(herbalist),'herbalist menu reopens')
      check(quantity('herb')===2&&!speech.textContent.includes('Take this healing herb'),'gift not repeated on reopening')
      button('buyPotion').click()
      check(npcMenuOpen&&!tradeOpen&&!speech.textContent.includes('Take this healing herb')&&
        speech.textContent.includes('You need 100g')&&quantity('herb')===2,'gift not repeated; failure shown in dialog')
      closeNpcMenu()
    })()`))
  })

  it('restores dug sand coloring on both cached maps and keeps digging state in replay', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      let spot=null
      for(let y=0;y<MAP_H&&!spot;y++)for(let x=0;x<MAP_W;x++) {
        if(surfaceMap[y][x]==='sand'){spot={x,y};break}
      }
      check(!!spot,'surface has sand')
      const key=keyXY(spot.x,spot.y)
      discovered[spot.y][spot.x]=true
      dugSandTiles.add(key)
      rebuildMinimapBases()
      const pixel=scale=>Array.from(miniBases[scale].ctx.getImageData(
        spot.x*scale,spot.y*scale,1,1).data)
      const dugMain=pixel(MAP_SCALE),dugSide=pixel(SIDE_SCALE)
      const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
      const snapshot=structuredClone(buildSaveObject())
      check(snapshot.dugSandTiles.includes(key),'dug tile serialized')
      dugSandTiles.clear();rebuildMinimapBases()
      check(!same(pixel(MAP_SCALE),dugMain),'undug sand has a different map color')
      for(const options of [{},{isReplayInit:true}]) {
        loadGameFromObject(snapshot,options)
        check(dugSandTiles.has(key),'digging state restored')
        check(same(pixel(MAP_SCALE),dugMain),'full-map cached color restored')
        check(same(pixel(SIDE_SCALE),dugSide),'side-minimap cached color restored')
        check(rngState===snapshot.rngState,'restoration does not change RNG')
      }
    })()`))
  })

  it('repaints a mined surface boulder on both minimaps before saving', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      currentZ=0;map=surfaceMap
      const x=player.x+3,y=player.y+3,key=keyXY(x,y)
      enemies=[];npcs=[];groundItems=[]
      surfaceMap[y][x]='boulder'
      tileUnderlays[key]='sand'
      discovered[y][x]=true
      check(tileInspectInfo(x,y)===null,'surface boulders do not open inspection tooltips')
      player.miningTutorialSeen=true
      player.mining=0
      player.miningArmedTarget=null
      player.inventory.push(createItem('pickaxe'))
      // Water and shallow rivers give no stable stance for mining, even for
      // natural swimmers; failed attempts must not mutate turn or RNG state.
      const underPlayer=map[player.y][player.x]
      for (const terrain of ['water','river']) {
        map[player.y][player.x]=terrain
        const turns=turnCount, rngBefore=rngState
        check(Mining.strike(x,y)==='warn','mining refused from '+terrain)
        check(turnCount===turns&&rngState===rngBefore,'blocked strike changes no turns or RNG')
        check(map[y][x]==='boulder'&&!miningSurfaceProgress[key],
          'blocked strike leaves surface boulder intact')
      }
      map[player.y][player.x]=underPlayer
      rebuildMinimapBases()
      const pixel=scale=>Array.from(miniBases[scale].ctx.getImageData(x*scale,y*scale,1,1).data)
      const before=MINI_SCALES.map(pixel)
      Mining.strike(x,y)
      check(surfaceMap[y][x]==='boulder','first strike leaves the boulder intact')
      Mining.strike(x,y)
      check(surfaceMap[y][x]==='sand','second strike restores its sand underlay')
      const after=MINI_SCALES.map(pixel)
      check(after.every((p,i)=>JSON.stringify(p)!==JSON.stringify(before[i])),
        'both cached minimap pixels change immediately without a rebuild')
      check(minimapDirty&&mapPreviewBase===null,'world-map preview is invalidated')
      const snapshot=structuredClone(buildSaveObject())
      loadGameFromObject(snapshot,{isReplayInit:true})
      check(MINI_SCALES.every((scale,i)=>JSON.stringify(pixel(scale))===JSON.stringify(after[i])),
        'surface excavation colors remain correct after save/replay initialization')
    })()`))
  })

  it('keeps the Drunk out of mined forest and grassland-tree tiles', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      currentZ=0;map=surfaceMap
      const drunk=npcs.find(n=>n.name==='Drunk')
      check(!!drunk,'Drunk exists in the saved village')
      enemies=[];npcs=[drunk];occupied=new Set()
      player.x=44;player.y=40
      drunk.x=40;drunk.y=40;drunk.homeX=40;drunk.homeY=40
      drunk.static=false;drunk.free=true;drunk.talkFreezeTurns=0
      occupied.add(keyXY(40,40))
      for(let y=39;y<=41;y++)for(let x=39;x<=41;x++){
        map[y][x]='forest';grasslandTrees.delete(keyXY(x,y))
      }
      map[40][40]='grass'
      const target=keyXY(41,40)
      map[40][41]='boulder';tileUnderlays[target]='forest'
      player.inventory.push(createItem('pickaxe'))
      player.miningTutorialSeen=true;player.miningArmedTarget=null
      Mining.strike(41,40);Mining.strike(41,40)
      check(map[40][41]==='forest','mining restores the real forest tile')
      const oldChance=chance
      try {
        chance=()=>true
        npcTurn()
        check(drunk.x===40&&drunk.y===40,'Drunk will not enter mined forest')
        map[40][41]='grass';grasslandTrees.add(target)
        npcTurn()
        check(drunk.x===40&&drunk.y===40,'Drunk avoids a tree standing on grass')
        grasslandTrees.delete(target)
        npcTurn()
        check(drunk.x===41&&drunk.y===40,'ordinary grass remains a valid NPC step')
      } finally {chance=oldChance}
    })()`))
  })

  it('does not move surface NPCs using underground or tower terrain', () => {
    cy.window().then(win => win.eval(`(() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const drunk=npcs.find(n=>n.name==='Drunk')
      check(!!drunk,'Drunk exists')
      const oldChance=chance
      try {
        enemies=[];npcs=[drunk];occupied=new Set([keyXY(40,40)])
        player.x=44;player.y=40
        drunk.x=40;drunk.y=40;drunk.homeX=40;drunk.homeY=40
        drunk.static=false;drunk.free=true;drunk.talkFreezeTurns=2
        for(let y=39;y<=41;y++)for(let x=39;x<=41;x++) {
          surfaceMap[y][x]='forest'
          undergroundMap[y][x]='cavefloor2'
        }
        surfaceMap[40][40]='grass'
        currentZ=-1;map=undergroundMap
        const beforeRng=rngState
        chance=()=>{throw Error('underground NPC consumed a wander roll')}
        npcTurn()
        check(drunk.x===40&&drunk.y===40&&drunk.talkFreezeTurns===1,
          'underground turns do not move NPCs but still age conversation freezes')
        check(rngState===beforeRng,'underground NPC wandering uses no RNG')
        currentZ=1;map=towerLevels[0].map
        npcTurn()
        check(drunk.x===40&&drunk.y===40&&drunk.talkFreezeTurns===0,
          'tower turns cannot move village NPCs, but freezes expire')
        currentZ=0;map=surfaceMap;drunk.talkFreezeTurns=0
        chance=()=>true
        npcTurn()
        check(drunk.x===40&&drunk.y===40,'returning to surface still rejects forest')
        surfaceMap[40][41]='grass'
        npcTurn()
        check(drunk.x===41&&drunk.y===40,'surface NPC wandering still works')
      } finally {chance=oldChance}
    })()`))
  })
})
