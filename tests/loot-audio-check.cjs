'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path')
const root = path.resolve(__dirname, '..')

test('loot audio unlock, priority, mute, background and persistent preference', async () => {
  const listeners = {}, buttonEvents = {}, muteEvents = {}, attributes = {}, sources = []
  const storage = new Map()
  const button = {setAttribute(k,v){attributes[k]=v},addEventListener(k,v){buttonEvents[k]=v},
    focus(){this.focused=true}}
  const controls = {hidden:true}
  const muteButton = {addEventListener(k,v){muteEvents[k]=v}}
  const elements = {btnSound:button,audioControls:controls,btnMute:muteButton}
  const document = {hidden:false,getElementById:id=>elements[id],addEventListener(k,v){listeners[k]=v}}
  class MockAudioContext {
    constructor(){this.state='suspended'; this.destination={}}
    async resume(){this.state='running'}
    async decodeAudioData(data){return data}
    createGain(){return {gain:{},connect(){},disconnect(){}}}
    createBufferSource(){
      const source = {connect(){},disconnect(){},start(){sources.push(this)},
        stop(){this.stopped=true;this.onended?.()}}
      return source
    }
  }
  const impactTimers = new Map()
  let nextImpactTimer = 0
  const ctx=vm.createContext({document,window:{AudioContext:MockAudioContext},
    currentZ:0,map:[],setTimeout:fn=>{impactTimers.set(++nextImpactTimer,fn);return nextImpactTimer},
    clearTimeout:id=>impactTimers.delete(id),
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    fetch:async url=>({ok:true,arrayBuffer:async()=>fs.readFileSync(path.join(root,url))})})
  const code=['musicAudio.js','lootAudio.js'].map(name=>fs.readFileSync(path.join(root,'src',name),'utf8')).join('\n')
  const run=code=>vm.runInContext(code,ctx)
  run(code)
  assert.equal(button.textContent,'🔊')
  assert.equal(controls.hidden,true)
  run('LootAudio.play(4)')
  assert.equal(sources.length,0,'no audio before user gesture')
  buttonEvents.click()
  assert.equal(controls.hidden,false)
  assert.equal(attributes['aria-expanded'],'true')
  assert.equal(button.textContent,'🔊','opening the panel does not mute audio')
  listeners.keydown({type:'keydown',key:'Escape',preventDefault(){},stopPropagation(){}})
  assert.equal(controls.hidden,true)
  assert.equal(button.focused,true)
  buttonEvents.click()
  listeners.pointerdown({type:'pointerdown',target:{closest:()=>true}})
  assert.equal(controls.hidden,false,'interacting inside keeps the controls open')
  listeners.pointerdown({type:'pointerdown',target:{closest:()=>false}})
  assert.equal(controls.hidden,true)
  assert.equal(attributes['aria-expanded'],'false')
  assert.equal(sources.length,0,'the controls do not play a loot cue')
  listeners.pointerdown()
  await new Promise(resolve=>setImmediate(resolve))
  run('LootAudio.play(1); LootAudio.play(4); LootAudio.play(2)')
  assert.equal(sources.length,2,'a higher cue replaces existing audio; lower cue is ignored')
  assert.equal(sources[0].stopped,true)
  assert.equal(sources[1].stopped,undefined)
  muteEvents.click()
  assert.equal(sources[1].stopped,true)
  assert.equal(button.textContent,'🔇')
  assert.equal(muteButton.textContent,'Unmute sound')
  assert.equal(storage.get('vagabond_sound_muted'),'1')
  run('LootAudio.play(4)'); assert.equal(sources.length,2)
  muteEvents.click()
  run('LootAudio.play(2)'); assert.equal(sources.length,3)
  document.hidden=true;listeners.visibilitychange()
  assert.equal(sources[2].stopped,true)
  run('LootAudio.play(4)');assert.equal(sources.length,3)
  document.hidden=false;listeners.visibilitychange()
  const soundRoot = path.join(root,'audio','sounds')
  const lootRoot = path.join(soundRoot,'loot')
  const lootNames = fs.readdirSync(lootRoot)
  const soundNames = fs.readdirSync(soundRoot).filter(name=>name!=='loot')
  const contents = name => fs.readFileSync(path.join(lootNames.includes(name) ? lootRoot : soundRoot,name))
  const theftClip = contents('lesiakower-coin-collect-retro-8-bit-sound-effect-145251.mp3')
  run('LootAudio.play(4); LootAudio.play("pickaxe"); LootAudio.play("theft")')
  const [artifact, pickaxe, theft] = sources.slice(-3)
  assert.ok([artifact, pickaxe, theft].every(source=>!source.stopped), 'the three cue types can coexist')
  assert.deepEqual(pickaxe.buffer, contents('creatorshome-pickaxe-blow-333695.mp3'))
  assert.deepEqual(theft.buffer, theftClip)
  run('LootAudio.play("pickaxe")')
  assert.equal(pickaxe.stopped,true,'each new pickaxe use starts a new cue')
  assert.equal(theft.stopped,undefined,'another action does not cut off the robbery alert')
  document.hidden=true;listeners.visibilitychange()
  assert.equal(artifact.stopped,true)
  assert.equal(theft.stopped,true)
  assert.equal(sources.at(-1).stopped,true)
  document.hidden=false;listeners.visibilitychange()
  for (const [cue, pattern, count] of [
    ['gold',/clinking-coins|drop-coin|yodguard-coin/,5],
    ['paper',/-paper-/,2],
    ['fallback',/-slime-splatter-/,2],
    ['doorOpen',/door-opening-|opening-door-/,2],
    ['crateBreak',/crate-break-1|box-crash-(?!.*-orig\.mp3$)/,2],
    ['enemyDeath',/character-fall-impact|fatal-body-fall-thud|htf-flesh-impact/,3],
    ['combatBlock',/metal-shield-impact-185433\.mp3|armor-impact-from-sword|sword-clashhit|sword-breaking-sound|sword-block-the-ballad|shield_impact-6-382409/,6],
    ['fireball',/dragon-studio-(fire|flame)-spell-impact/,2],
    ['doorBash',/door-slam-172171-quieter|impact-cinematic-boom-02-487858/,2],
    ['combatBlunt',/bone-breaking-effect|punch-knuckle-blunt|punch-impact-hit-567196/,3],
    ['combatSlash',/slash1-94367|718259_|733887_|574821_/,4],
    ['combatSlashCritical',/violent-sword-slice|punch-impact-hit-567196/,2],
    ['patrolFootsteps',/concrete-footsteps-1-6265|footsteps-in-a-hallway-47842|footsteps-with-floor-creak-81239|male-foot-walk-marble-stereo-107845/,5]
  ]) {
    const candidates=[...lootNames,...soundNames].filter(name=>pattern.test(name)).map(contents)
    assert.equal(candidates.length,count)
    let last
    for (let i=0;i<8;i++) {
      run(`LootAudio.play(${JSON.stringify(cue)})`)
      const sample=sources.at(-1).buffer
      assert.ok(candidates.some(candidate=>candidate.equals(sample)))
      assert.ok(!sample.equals(theftClip),'normal pickups never use the robbery clip')
      if (last) assert.ok(!sample.equals(last),'a cue never repeats its previous variant')
      last=sample
    }
  }
  run('LootAudio.play("workshopComplete"); LootAudio.play("wolfHowl"); LootAudio.play("combatHit")')
  const [chime, howl] = sources.slice(-3,-1)
  assert.deepEqual(chime.buffer, contents('freesound_community-bing1-91919.mp3'))
  assert.deepEqual(howl.buffer, contents('dragon-studio-wolf-howl-2-631469.mp3'))
  assert.ok(!chime.stopped && !howl.stopped, 'combat does not cut off either cue')
  for (const [cue, file] of [
    ['questStart','freesound_community-writingpensignaturepaper-102967s.mp3'],
    ['questComplete','freesound_community-army-rank-up-2-84543.mp3'],
    ['levelUp','bryansantosbreton-segments-logos-gong-single-chime-176440s.mp3'],
    ['campfireLight','spinopel-chop-wood-chips-411606s.mp3'],
    ['spiderPull','yodguard-spider-attack-1-482542.mp3'],
    ['crusherMove','freesound_community-sliding-noise-v2-83483.mp3']
  ]) {
    run(`LootAudio.play("${cue}")`)
    assert.deepEqual(sources.at(-1).buffer,contents(file),cue+' selects the supplied clip')
  }
  assert.ok(!contents('bryansantosbreton-segments-logos-gong-single-chime-176440s.mp3')
    .equals(contents('spinopel-chop-wood-chips-411606s.mp3')),
    'level-up and campfire ignition use distinct source recordings')
  run('LootAudio.play("questComplete"); LootAudio.play("levelUp"); LootAudio.play("gold")')
  assert.ok(sources.slice(-3).every(source=>!source.stopped),
    'quest and level-up cues do not cut one another or gold cues off')
  run('LootAudio.play("gold"); LootAudio.play(4); LootAudio.play("tradeGold")')
  const [pickedCoins,rareLoot,tradedCoins]=sources.slice(-3)
  const goldClips=lootNames.filter(name=>/clinking-coins|drop-coin|yodguard-coin/.test(name)).map(contents)
  assert.ok(goldClips.some(clip=>clip.equals(tradedCoins.buffer)))
  assert.ok(!pickedCoins.buffer.equals(tradedCoins.buffer),'trading shares the gold variant history')
  assert.ok(!rareLoot.stopped && !tradedCoins.stopped,'trade sound survives an active rare loot cue')
  run('LootAudio.play("combatHit"); LootAudio.play("combatHit", 100)')
  assert.equal(impactTimers.size,1,'the counterattack waits for its impact')
  const [impactId, impact] = impactTimers.entries().next().value
  impactTimers.delete(impactId)
  impact()
  const [attack, counterattack] = sources.slice(-2)
  assert.notEqual(attack,counterattack)
  const hitClip = contents('620354_13732472-lq.mp3')
  assert.deepEqual(attack.buffer,hitClip)
  assert.deepEqual(counterattack.buffer,hitClip)
  assert.equal(attack.stopped,undefined,'the counterattack does not cut off the first hit')

  attack.onended()
  run('LootAudio.play("combatGlance"); LootAudio.play("combatBlock", 100)')
  const glance = sources.at(-1)
  assert.equal(counterattack.stopped,undefined,'another strike can overlap the counterattack')
  muteEvents.click()
  assert.equal(attack.stopped,undefined,'ended sources are removed from the mixer')
  assert.equal(counterattack.stopped,true)
  assert.equal(glance.stopped,true)
  assert.equal(impactTimers.size,0,'muting cancels queued impacts too')
  vm.runInNewContext(code,{document,window:{},localStorage:{getItem:k=>storage.get(k)}})
  assert.equal(button.textContent,'🔇','a new page restores the preference even without Web Audio')
})

test('live loot classifier and replay guard', async () => {
  const {run}=require('./helpers/node-game-runtime.cjs')
  await run('loadContent()')
  run(`globalThis.cues=[];LootAudio.play=p=>cues.push(p);
    globalThis.gear=a=>({kind:'weapon',base:'Dagger',tier:1,mod:'atk',modAmt:a});
    rng=()=>{throw Error('presentation used gameplay RNG')};
    for (const item of [{kind:'gold'},{kind:'potion'},gear(2),gear(5),gear(6),gear(9),gear(10),gear(13),{kind:'artifact'}])
      playLootSound(lootSoundPriority(item,1));
    replayPlaying=true;playLootSound(4);replayPlaying=false;
    replaySimulationMode=true;playLootSound(4);replaySimulationMode=false;
    replayAnimationsDisabled=true;playLootSound(4);replayAnimationsDisabled=false;`)
  assert.equal(run('JSON.stringify(cues)'),'[1,2,3,3,3,3,4]')
  assert.equal(run(`JSON.stringify(['atk','def','spd','mf'].flatMap(mod=>[6,7,8,9,10].map(modAmt=>{
    const armor={kind:'armor',base:'Brass Armor',tier:2,mod,modAmt}
    return [visibleItemTierTag(armor),itemColorTier(armor),lootSoundPriority(armor)]
  })))`),JSON.stringify(Array.from({length:20},()=>[' [T2]',5,3])))
  assert.equal(run(`JSON.stringify([
    itemColorTier(gear(5)),
    itemColorTier({kind:'artifact',tier:5,mod:'atk',modAmt:10,identified:false}),
    lootSoundPriority({kind:'armor',tier:2,mod:'xp',xpBonus:10,modAmt:10}),
    lootSoundPriority({kind:'shield',tier:2,mod:'hp',modAmt:10})
  ])`),'[1,null,1,1]')
})

test('workshop and summoning cues occur only for completed visible actions', async () => {
  const runtime = './helpers/node-game-runtime.cjs'
  delete require.cache[require.resolve(runtime)]
  const {run, context} = require(runtime)
  context.fixture = require('./saves/Tester_start.json')
  await run('loadContent()')
  run(`loadGameFromObject(structuredClone(fixture),{isReplayInit:true});
    replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=false;
    enemies=[];npcs=[];groundItems=[];occupied=new Set();
    currentZ=-3;currentCave=-1;map=deepLevels[1].map;undergroundDiscovered=deepLevels[1].discovered;
    globalThis.station=caveDecorations.find(p=>p.kind==='workshop'&&p.level===-3);
    const approach=DIRS8.map(([dx,dy])=>({x:station.x+dx,y:station.y+dy}))
      .find(p=>isWalkableForPlayer(p.x,p.y)&&Mining.lightCanReach(map,station.x,station.y,p.x,p.y,p.x,p.y));
    player.x=approach.x;player.y=approach.y;player.hp=player.maxHp=1000;player.race='human';
    player.equip={weapon:null,armor:null,shield:null};player.curseDebuffs=[];player.poisonTurns=0;
    player.crafting=null;player.inventory=[createItem('shedSkin'),createItem('waspWax')];
    enemyTurn=()=>{turnCount++};npcTurn=()=>{};log=()=>{};
    globalThis.cues=[];LootAudio.play=cue=>cues.push(cue);
    globalThis.work=(id,item,turns)=>{for(let i=0;i<turns;i++){
      if(!Crafting.perform(station,id,item))throw Error('work failed')
    }};`)
  run("work('waterskin',undefined,4);Crafting.cancel()")
  assert.equal(run('cues.length'),0,'cancelled work is silent')
  run("work('waterskin',undefined,4)")
  assert.equal(run('cues.length'),0,'work in progress is silent')
  run("work('waterskin',undefined,1)")
  assert.equal(run('JSON.stringify(cues)'),'["workshopComplete"]')
  run(`const brass={...artifactGearBase('Brass Armor').base,kind:'armor',base:'Brass Armor'};
    player.inventory.push(brass,makeArtifactTrinket('Mallet',ARTIFACT_EFFECTS[0],0,'salvage'));
    work('salvage',brass,5)`)
  assert.equal(run('JSON.stringify(cues)'),'["workshopComplete","workshopComplete"]')
  run(`currentZ=0;map=surfaceMap;player.x=40;player.y=40;player.inventory=[];
    for(let y=35;y<=45;y++)for(let x=35;x<=45;x++){
      map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))
    }
    cues.length=0;chance=()=>true;randInt=(low,high)=>low;
    enemyIsVisibleOnMainView=()=>true;
    globalThis.summoner=name=>{
      enemies=[];occupied=new Set()
      const template=ENEMY_TEMPLATE_BY_NAME[name]
      const e=addEnemy({...template,baseName:name,x:42,y:40,homeX:42,homeY:40,
        level:0,levelKind:'surface',alive:true,maxHp:template.hp,aware:true});
      occupied.add(keyXY(e.x,e.y));return e
    };`)
  run(`const wolf=summoner('Wolf');
    for(const [dx,dy] of DIRS8)map[wolf.y+dy][wolf.x+dx]='mountain';
    if(tryEnemySummon(wolf))throw Error('blocked summon');
    for(const [dx,dy] of DIRS8)map[wolf.y+dy][wolf.x+dx]='grass';`)
  assert.equal(run('cues.length'),0,'blocked summon is silent')
  assert.equal(run('tryEnemySummon(wolf)'),true)
  assert.equal(run('tryEnemySummon(wolf)'),false)
  assert.equal(run('JSON.stringify(cues)'),'["wolfHowl"]')
  assert.equal(run("tryEnemySummon(summoner('Lich'))"),true)
  assert.equal(run('JSON.stringify(cues)'),'["wolfHowl","magic"]')
  run('enemyIsVisibleOnMainView=()=>false')
  assert.equal(run("tryEnemySummon(summoner('Wolf'))"),true)
  assert.equal(run('JSON.stringify(cues)'),'["wolfHowl","magic"]','unseen summon stays silent')
})

test('quest and level cues are committed once, while only successful sales and purchases use coins', async () => {
  const runtime = './helpers/node-game-runtime.cjs'
  delete require.cache[require.resolve(runtime)]
  const {run, context} = require(runtime)
  context.fixture = require('./saves/Tester_start.json')
  await run('loadContent()')
  run(`loadGameFromObject(structuredClone(fixture),{isReplayInit:true});
    replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=false;
    log=()=>{};renderTrade=()=>{};renderInventory=()=>{};
    globalThis.cues=[];LootAudio.play=cue=>cues.push(cue);
    globalThis.cueList=()=>JSON.stringify(cues.splice(0));
    currentZ=0;map=surfaceMap;player.race='human';player.hp=player.maxHp=1000;
    player.equip={weapon:null,armor:null,shield:null};player.inventory=[];player.curseDebuffs=[];
    player.poisonTurns=0;
    const hunter=npcs.find(n=>n.name==='Old Hunter');player.x=hunter.x+1;player.y=hunter.y;
    const originalCandidates=hunterCandidates;
    hunterCandidates=()=>[];interactOldHunter(false);hunterCandidates=originalCandidates;`)
  assert.equal(run('cueList()'),'[]','no available hunt is silent')
  run('interactOldHunter(false);interactOldHunter(false)')
  assert.equal(run('cueList()'),'["questStart"]','accepting a hunt plays once')
  run(`if(['recover_item','deliver_item'].includes(oldHunterQuest.type))
    player.inventory.push({...oldHunterQuest.targetItem,hunterQuestId:oldHunterQuest.id});
    else oldHunterQuest.state='ready';
    interactOldHunter(false)`)
  assert.equal(run('cues.filter(cue=>cue==="questComplete").length'),1)
  run('cues.length=0;interactOldHunter(false);interactOldHunter(false)')
  assert.equal(run('oldHunterQuest.type'),'rare_hunt')
  assert.equal(run('cueList()'),'["questStart"]','rare hunt also plays its acceptance sound')
  run("oldHunterQuest.state='ready';interactOldHunter(false);interactOldHunter(false)")
  assert.equal(run('cues.filter(cue=>cue==="questComplete").length'),1)
  run(`cues.length=0;const fisher=npcs.find(n=>n.name===FISHERMAN_NAME);
    player.x=fisher.x+1;player.y=fisher.y;interactFisherman(false);interactFisherman(false)`)
  assert.equal(run('cueList()'),'["questStart"]')
  run("fishermanQuest.state='ready';interactFisherman(false);interactFisherman(false)")
  assert.equal(run('cueList()'),'["questComplete"]','Fisherman completion sounds only for the first reward')
  run(`serviceNpc=fisher;player.gold=10;buyFishermanFish();player.gold=0;buyFishermanFish();
    toggleTrade(false)`)
  assert.equal(run('cueList()'),'["tradeGold"]','successful fish purchase only')
  run(`activeWorldTraits=[{name:'test cursed world',effects:[]}];AdaptivePlayerTrolling.reset();
    player.lvl=10;AdaptivePlayerTrolling.interactFortQuest();AdaptivePlayerTrolling.interactFortQuest();
    player.inventory.push(createItem('dwarvenTradeLedger'));
    AdaptivePlayerTrolling.interactFortQuest();AdaptivePlayerTrolling.interactFortQuest()`)
  assert.equal(run('cueList()'),'["questStart","gold","questComplete"]')
  run(`player.lvl=1;player.xp=0;gainXp(xpToNext(1)+xpToNext(2));`)
  assert.equal(run('player.lvl'),3)
  assert.equal(run('cueList()'),'["levelUp"]','one sound for multiple levels')
  run('replayPlaying=true;gainXp(10000);replayPlaying=false')
  assert.equal(run('cueList()'),'[]','replayed leveling is silent')
  run(`player.inventory=[];player.gold=2000;serviceNpc=npcs.find(n=>n.name==='Merchant');
    merchantStock=[];ensureMerchantStock();const purchase=merchantStock.find(it=>it.count!==0);
    buyItem(purchase);sellItem(0);player.gold=0;buyItem(purchase);sellItem(99)`)
  assert.equal(run('cueList()'),'["tradeGold","tradeGold"]','buy and sell only when committed')
  run(`const herbalist=npcs.find(n=>n.name==='Herbalist');serviceNpc=herbalist;
    player.x=herbalist.x+1;player.y=herbalist.y;player.gold=200;buyHerbalistPotion();
    player.inventory=[createItem('herb',{count:3}),createItem('mushroom')];
    makeHerbalistPotion();purifyMushrooms()`)
  assert.equal(run('cueList()'),'["tradeGold"]','paid services other than buying remain silent')
})

test('campfire ignition, web Pull and actual visible Crusher movement have distinct cues', async () => {
  const runtime = './helpers/node-game-runtime.cjs'
  delete require.cache[require.resolve(runtime)]
  const {run, context} = require(runtime)
  context.fixture = require('./saves/Tester_start.json')
  await run('loadContent()')
  run(`loadGameFromObject(structuredClone(fixture),{isReplayInit:true});
    replayRecording=false;replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=false;
    log=()=>{};globalThis.cues=[];LootAudio.play=(cue,delay)=>cues.push([cue,delay]);
    globalThis.cueList=()=>JSON.stringify(cues.splice(0).map(([cue])=>cue));
    currentZ=0;map=surfaceMap;enemies=[];npcs=[];occupied=new Set();
    player.x=40;player.y=40;player.race='human';player.hp=player.maxHp=1000;
    player.inventory=[createItem('flint'),createItem('brushwood',{count:3})];
    player.equip={weapon:null,armor:null,shield:null};player.curseDebuffs=[];player.poisonTurns=0;
    for(let y=35;y<=45;y++)for(let x=35;x<=45;x++){
      map[y][x]='grass';grasslandTrees.delete(keyXY(x,y))
    }
    const fire={kind:'campfire',x:41,y:40,level:0,burnUntil:0,searched:true};
    groundItems=[fire];enemyTurn=()=>{turnCount++};npcTurn=()=>{};
    Campfires.perform(fire,'light');Campfires.perform(fire,'light');
    fire.burnUntil=turnCount+3;Campfires.perform(fire,'refuel');
    const stove={...fire,kind:'dwarvenstove',burnUntil:0};groundItems=[stove];
    Campfires.perform(stove,'light')`)
  assert.equal(run('cueList()'),'["campfireLight","campfireLight"]','one cue per ignition, not refuelling')
  run(`groundItems=[];enemyAttackPlayer=()=>{};player.inventory=[];
    const makePuller=(name,x)=>{
      enemies=[];occupied=new Set();stopCameraAnimation();clearEnemyAnims();
      player.x=40;player.y=40;
      const t=ENEMY_TEMPLATE_BY_NAME[name],e=addEnemy({...t,baseName:name,x,y:40,
        homeX:x,homeY:40,level:0,alive:true,maxHp:t.hp,equipment:null,aware:true});
      occupied.add(keyXY(e.x,e.y));return e
    };
    const spider=makePuller('Giant Spider',37);
    chance=()=>false;tryEnemyRush(spider)`)
  assert.equal(run('cueList()'),'[]','failed web pull is silent')
  assert.equal(run('chance=()=>true;tryEnemyRush(spider)'),true)
  assert.equal(run('cueList()'),'["spiderPull"]')
  assert.equal(run("tryEnemyRush(makePuller('Amplyg',38))"),true)
  assert.equal(run('cueList()'),'[]','grasp does not use spider sound')
  run(`currentZ=-5;currentCave=-1;const floor=deepLevels[3];map=floor.map;
    undergroundDiscovered=floor.discovered;enemies=[];occupied=new Set();groundItems=[];
    const dangerTiles=[],baseTiles=[],jawStages=[],triggerTiles=[];
    for(let y=11;y<=15;y++)for(let x=10;x<=14;x++){
      const tile=x===12?'dwarvencrusherplate':(x===10||x===14)?'dwarvencrushertrack':'marble';
      map[y][x]=tile;dangerTiles.push({x,y});baseTiles.push({x,y,tile});
      if(x===12)triggerTiles.push({x,y})
    }
    for(let offset=0;offset<3;offset++)jawStages.push(Array.from({length:5},(_,r)=>
      [{x:10+offset,y:11+r},{x:14-offset,y:11+r}]).flat()
        .filter((p,i,a)=>a.findIndex(q=>q.x===p.x&&q.y===p.y)===i))
    const h={id:'audio-crusher',type:'crusher',z:-5,
      geometry:{dangerTiles,baseTiles,jawStages,triggerTiles},state:'idle',
      step:0,localTurn:0,stateEnteredTurn:0,lastProcessedTurn:-1};
    floor.hazards=[h];player.x=12;player.y=12;
    undergroundTileVisible=()=>false;
    DungeonHazards.onActorEntered(player,9,12);
    DungeonHazards.onPlayerTurnConsumed(++turnCount)`)
  assert.equal(run('cueList()'),'[]','trigger and reaction turn do not sound')
  run('DungeonHazards.onPlayerTurnConsumed(++turnCount)')
  assert.equal(run('cueList()'),'["crusherMove"]','inward movement is audible within footprint')
  run(`player.x=12;player.y=17;DungeonHazards.onPlayerTurnConsumed(++turnCount);
    DungeonHazards.onPlayerTurnConsumed(++turnCount)`)
  assert.equal(run('cueList()'),'[]','unseen movement is silent')
  run('undergroundTileVisible=()=>true;DungeonHazards.onPlayerTurnConsumed(++turnCount)')
  assert.equal(run('cueList()'),'["crusherMove"]','visible retraction uses the same sliding cue')
  run('DungeonHazards.onPlayerTurnConsumed(++turnCount)')
  assert.equal(run('cueList()'),'[]','stationary crusher is silent')
})

test('real loot and tool actions request the appropriate cues', async () => {
  const runtime = './helpers/node-game-runtime.cjs'
  delete require.cache[require.resolve(runtime)]
  const {run, context} = require(runtime)
  context.fixture = require('./saves/Tester_start.json')
  await run('loadContent()')
  run(`loadGameFromObject(structuredClone(fixture),{isReplayInit:true});
    currentZ=0;currentCave=-1;map=surfaceMap;
    player.x=40;player.y=40;player.hp=player.maxHp=1000;
    player.equip={weapon:null,shield:null,armor:null,blackkey:null};
    player.inventory=[];groundItems=[];enemies=[];npcs=[];occupied=new Set();
    for(let y=38;y<=42;y++) for(let x=38;x<=44;x++)map[y][x]='grass';
    replayPlaying=false;replaySimulationMode=false;replayAnimationsDisabled=false;replayRecording=false;
    log=()=>{};renderInventory=()=>{};
    globalThis.cues=[];globalThis.cueDelays=[];
    LootAudio.play=(cue,delay)=>{cues.push(cue);cueDelays.push([cue,delay])};
    globalThis.cueList=()=>JSON.stringify(cues.splice(0));
    globalThis.ground=(kind,props={})=>({kind,x:40,y:40,level:0,levelKind:'surface',...props});
    globalThis.foraged=(kind)=>{groundItems=[ground('droppeditem',{item:createItem(kind)})];lootSkeletonOrForage()};
    enemyTurn=()=>{turnCount++};npcTurn=()=>{};`)
  assert.deepEqual(JSON.parse(run(`JSON.stringify(Object.keys(ITEM_DEFINITIONS).reduce((result, kind) => {
    const cue=lootCue({kind}); (result[cue] ||= []).push(kind); return result
  },{}))`)).gem, ['amber','quartz','amethyst','topaz','aquamarine','emerald','sapphire','ruby'])
  run(`for (const kind of ['meat','sapphire','berries','dwarvenTradeLedger','idscroll','arrows','blackkey','stoneSkinPotion'])
    foraged(kind)`)
  assert.equal(run('cueList()'),'["fallback","gem","plants","paper","paper","arrows","key","potion"]')
  run(`groundItems=[ground('stolenloot',{gold:12})];lootSkeletonOrForage();
    groundItems=[ground('potion')];checkGroundAt(40,40);checkGroundAt(40,40)`)
  assert.equal(run('cueList()'),'["gold","potion"]')
  run(`const corpseRng=rng;
    try {
      rng=()=>.01;
      for (const [kind, props] of [
        ['deadbody',{gold:2}], ['deadbody',{}],
        ['playerremains',{item:createItem('meat')}], ['playerremains',{}],
        ['skeleton',{hasLoot:false}], ['skeleton',{hasLoot:true}],
        ['skeleton',{dungeonKey:{keyId:'corpse-key'}}], ['explorerremains',{}]
      ]) {
        groundItems=[ground(kind,props)];lootSkeletonOrForage();lootSkeletonOrForage()
      }
    } finally {rng=corpseRng}`)
  assert.deepEqual(JSON.parse(run('cueList()')),
    ['gold','corpseLoot','fallback','corpseLoot','corpseLoot','gold','key','paper'])
  run(`
    try {
      for (const [kind, roll] of [['dwarvenremains',.99],['ruinprop',.01]]) {
        rng=()=>roll;groundItems=[ground(kind)];lootSkeletonOrForage();lootSkeletonOrForage()
      }
    } finally {rng=corpseRng}`)
  assert.equal(run('cueList()'),'["corpseLoot","gold"]')
  run(`const bow=makeBowItem('Short Bow');
    player.inventory=[bow];groundItems=[ground('skeleton')];dropInventoryItem(0);
    groundItems=[];dropInventoryItem(0);lootSkeletonOrForage()`)
  assert.equal(run('cueList()'),'["bowDrop","bow"]')
  run(`groundItems=[ground('droppeditem',{item:createItem('rubyWand')})];lootSkeletonOrForage()`)
  assert.equal(run('cueList()'),'["gearPickup"]','a loose ruby wand uses the regular gear pickup sound')
  assert.equal(run(`lootCue(createItem('rubyWand'),1,false,{chest:true})`),'magic')
  assert.equal(run(`lootCue(createItem('rubyWand'),1,false,{monsterDrop:true})`),'magic')
  run(`const plainGear=makeImprovisedWeapon('Club');
    groundItems=[ground('droppeditem',{item:plainGear})];lootSkeletonOrForage();
    const rewardRoll=rollOrdinaryChestMainReward, weaponRoll=makeWeaponItem;
    try {
      rollOrdinaryChestMainReward=()=>({result:'gear',entry:{weaponChance:1}});
      makeWeaponItem=()=>plainGear;
      groundItems=[ground('chest',{tier:1})];checkGroundAt(40,40);
    } finally {rollOrdinaryChestMainReward=rewardRoll;makeWeaponItem=weaponRoll}`)
  assert.equal(run('cueList()'),'["gearPickup","gearPickup"]')
  assert.equal(run('lootCue(plainGear,1,false,{monsterDrop:true})'),1)
  run(`for (const item of [{...plainGear,mod:'atk',modAmt:7},
      {kind:'artifact',artifactSlot:'armor',base:'Robe',identified:false}]) {
      groundItems=[ground('droppeditem',{item})];lootSkeletonOrForage()
    }
    groundItems=[ground('chest',{tier:3,artifactGuaranteed:true})];checkGroundAt(40,40)`)
  assert.equal(run('cueList()'),'["gearPickup","gearPickup",4]')
  assert.equal(run('lootCue({...plainGear,mod:"atk",modAmt:7},1,false,{chest:true})'),3)
  assert.equal(run('lootCue({...plainGear,mod:"atk",modAmt:7},1,false,{monsterDrop:true})'),3)
  assert.equal(run('LootAudio.preferred("arrows", "bow")'),'bow','the bow cue wins when a bow and arrows are looted together')
  assert.equal(run('LootAudio.preferred("bow", 2)'),2,'rare loot keeps priority')
  run(`player.inventory=[createItem('waterskin')];
    Waterskins.fill(0);map[40][41]='river';Waterskins.fill(0);Waterskins.fill(0)`)
  assert.equal(run('cueList()'),'["waterFill"]')
  run(`map[40][41]='boulder';player.inventory=[createItem('pickaxe')];
    player.miningTutorialSeen=false;Mining.strike(41,40);
    map[40][40]='water';Mining.strike(41,40);map[40][40]='grass';
    tileUnderlays[tileUnderlayKey(41,40,0)]='grass';Mining.strike(41,40);
    map[40][41]='cryptrubble';clearRubbleAt(41,40);clearRubbleAt(41,40);`)
  assert.equal(run('cueList()'),'["pickaxe","pickaxe","pickaxe"]')
  run(`player.inventory=[createItem('potion')];map[40][41]='grass';rebuildActiveLevelOccupancy();
    const imp=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Imp,x:41,y:40,homeX:41,homeY:40,
      level:0,levelKind:'surface',homeTileType:'grass',alive:true,hp:10,maxHp:10,
      baseName:'Imp',name:'Imp',abilities:['thief'],aware:true,wander:false});
    const originalChance=chance;
    chance=()=>false;tryEnemyTheft(imp);chance=()=>true;tryEnemyTheft(imp);tryEnemyTheft(imp);
    chance=originalChance;`)
  assert.equal(run('cueList()'),'["theft"]')
  run(`enemies=[];occupied=new Set();player.gold=100;
    const greedy=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Imp,x:41,y:40,homeX:41,homeY:40,
      level:0,levelKind:'surface',homeTileType:'grass',alive:true,hp:10,maxHp:10,
      baseName:'Imp',name:'Greedy Imp',abilities:['thief'],aware:true,wander:false,adaptiveEventId:'gold_imp'});
    const active=AdaptivePlayerTrolling.active, amount=AdaptivePlayerTrolling.goldImpStealAmount;
    try {
      AdaptivePlayerTrolling.active=()=>true;AdaptivePlayerTrolling.goldImpStealAmount=()=>12;
      chance=()=>true;tryEnemyTheft(greedy);
    } finally {chance=originalChance;AdaptivePlayerTrolling.active=active;AdaptivePlayerTrolling.goldImpStealAmount=amount;}`)
  assert.equal(run('player.gold'),88)
  assert.equal(run('cueList()'),'["theft"]')
  run(`currentZ=-4;currentCave=-1;map=deepLevels[2].map;
    player.x=100;player.y=100;groundItems=[];enemies=[];
    map[100][100]='marble';map[100][101]='dwarvencrate';
    deepLevels[2].crates=[{x:101,y:100,hp:100,lootKind:'potion'}];
    player.equip.weapon=makeImprovisedWeapon('Club');
    strikeDwarvenCrateAt(101,100);deepLevels[2].crates[0].hp=1;
    strikeDwarvenCrateAt(101,100);strikeDwarvenCrateAt(101,100);checkGroundAt(101,100)`)
  assert.equal(run('cueList()'),'["crateBreak","potion"]')
  await run(`(async()=>{
    raceOpen=false;invOpen=false;mapOpen=false;tradeOpen=false;npcMenuOpen=false;
    deathTransition=null;deepLevels[2].hazards=[];
    player.x=100;player.y=100;player.rootTurns=0;player.inventory=[];
    animateAttackLunge=async()=>{};stopCameraAnimation();
    for(let y=99;y<=101;y++)for(let x=99;x<=102;x++)map[y][x]='marble';
    map[100][101]='dwarvendoorclosed';
    await tryMove(1,0);tryCloseDungeonDoorAt(102,100);tryCloseDungeonDoorAt(101,100);
    map[100][101]='dwarvendoorlocked';
    player.inventory=[createItem('dwarvenkey',{keyId:dungeonLockIdAt(101,100)})];
    await tryMove(1,0);
    map[100][101]='dwarvendoorlocked';inspectedDungeonLocks.clear();
    const weapon=player.equip.weapon;
    player.equip.weapon=null;
    await tryMove(1,0);await tryMove(1,0);
    player.equip.weapon=weapon;
    chance=()=>false;await tryMove(1,0);
    chance=()=>true;await tryMove(1,0);chance=originalChance;
    if(map[100][101]!=='dwarvendoorbreached')throw Error('door did not breach')
    map[100][101]='dwarvendoorclosed';
    replayAnimationsDisabled=true;await tryMove(1,0)
    if(map[100][101]!=='dwarvendooropen')throw Error('door did not open in silent mode')
  })()`)
  assert.equal(run('cueList()'),'["doorOpen","doorClose","doorUnlock","doorLocked","doorBash","doorBreach"]')
  run(`replayAnimationsDisabled=false;
    const gas={type:'gas',state:'active',successfulHits:0,geometry:{doors:[{x:101,y:100},{x:101,y:101}]}};
    deepLevels[2].hazards=[gas];
    for (const {x,y} of gas.geometry.doors) map[y][x]='dwarvendoorlocked';
    chance=()=>true;
    DungeonHazards.onDoorInteraction(101,100,false);
    DungeonHazards.onDoorInteraction(101,100,true);
    DungeonHazards.onDoorInteraction(101,101,true);
    chance=originalChance;`)
  assert.equal(run('cueList()'),'["doorBash","doorBreach"]')
  assert.equal(run('gas.geometry.doors.every(({x,y})=>map[y][x]==="dwarvendoorbreached")'),true)
  await run(`(async()=>{
    deepLevels[2].hazards=[];map[100][101]='dwarvengatelocked';
    const turn=turnCount;player.inventory=[];
    await tryMove(1,0);await tryMove(1,0);
    if(turnCount!==turn || map[100][101]!=='dwarvengatelocked')throw Error('gate attempt changed the rules');
    player.inventory=[createItem('dwarvenkey',{keyId:dungeonLockIdAt(101,100)})];
    await tryMove(1,0);
  })()`)
  assert.equal(run('cueList()'),'["doorLocked","doorLocked","doorUnlock"]')
  run(`map[100][99]='marble';map[100][100]='marble';map[100][101]='marble';
    const trap={type:'projectile',trigger:{x:100,y:100},emitter:{x:99,y:100},direction:{dx:1,dy:0},range:3};
    deepLevels[2].traps=[trap];cueDelays.length=0;
    chance=()=>false;DungeonTraps.onEntry(player,99,100);
    chance=()=>true;DungeonTraps.onEntry(player,99,100);
    chance=originalChance;deepLevels[2].traps=[];`)
  assert.equal(run('cueList()'),'["arrowHit","projectileMiss"]')
  assert.deepEqual(JSON.parse(run('JSON.stringify(cueDelays)')),
    ['arrowHit', 'projectileMiss'].map(cue => [cue, run('RANGED_CONFIG.projectileAnimationMs')]))
  await run(`(async()=>{
    currentZ=0;map=surfaceMap;currentCave=-1;player.x=40;player.y=40;
    player.equip={weapon:makeImprovisedWeapon('Club'),armor:null,shield:null,blackkey:null};
    player.inventory=[];groundItems=[];enemies=[];npcs=[];occupied=new Set();
    map[40][40]='grass';map[40][41]='grass';deathTransition=null;
    const target=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Goblin,x:41,y:40,homeX:41,homeY:40,
      level:0,levelKind:'surface',homeTileType:'grass',alive:true,hp:1000,maxHp:1000,
      baseName:'Goblin',name:'Goblin',abilities:[],aware:true,wander:false,summonedTurn:-1});
    const evade=tryEvadePlayerAttack, miss=ArtifactOmens.playerMiss, defense=ArtifactOmens.defenseRoll;
    const visible=enemyIsVisibleOnMainView, blockChance=shieldingBlockChance;
    try {
      tryEvadePlayerAttack=()=>false;ArtifactOmens.playerMiss=()=>true;
      await playerAttackEnemy(target,null,{single:true});
      ArtifactOmens.playerMiss=()=>false;chance=()=>false;
      await playerAttackEnemy(target,null,{single:true});
      player.equip.weapon=null;
      await playerAttackEnemy(target,null,{single:true});
      player.equip.weapon={...baseWeaponItem(WEAPONS.find(weapon=>weapon.name==='Mace')),
        kind:'artifact',artifactSlot:'weapon',name:'Test mace',identified:false};
      await playerAttackEnemy(target,null,{single:true});
      player.equip.weapon=baseWeaponItem(WEAPONS.find(weapon=>weapon.name==='Dagger'));
      await playerAttackEnemy(target,null,{single:true});
      target.equipment=makeArmorItem(1);chance=()=>true;
      await playerAttackEnemy(target,null,{single:true});
      target.equipment=null;
      const playerCritical=ArtifactOmens.playerCritical;
      try {
        ArtifactOmens.playerCritical=()=>true;
        await playerAttackEnemy(target,null,{single:true});
        player.equip.weapon=baseWeaponItem(WEAPONS.find(weapon=>weapon.name==='Short Sword'));
        await playerAttackEnemy(target,null,{single:true});
      } finally {ArtifactOmens.playerCritical=playerCritical}
      chance=()=>false;
      await playerAttackEnemy(target,null,{single:true});
      player.equip.shield=makeShieldItem(1);
      ArtifactOmens.defenseRoll=(p,fate,context,kind)=>kind==='block';
      shieldingBlockChance=()=>1;enemyAttackPlayer(target,true);
      chance=()=>false;
      const testBow=makeShortBowItem();
      ArtifactOmens.playerMiss=()=>true;
      resolvePlayerBowShot(target,testBow,{primary:true,venomArrow:false,impactAt:performance.now()+80});
      ArtifactOmens.playerMiss=()=>false;
      resolvePlayerBowShot(target,testBow,{primary:true,venomArrow:false,impactAt:performance.now()+80});
      const archer=addEnemy({...ENEMY_TEMPLATE_BY_NAME.Kobold,name:'Kobold',baseName:'Kobold',
        level:0,levelKind:'surface',x:42,y:40,alive:true,hp:100,maxHp:100,aware:true});
      archer.shooterMode='ranged';archer.shooterAbility='shooterArrows';archer.shotsRemaining=5;
      enemyRangedAttackPlayer(archer,[{x:42,y:40},{x:41,y:40},{x:40,y:40}]);
      player.equip.armor=makeArmorItem(1);
      ArtifactOmens.defenseRoll=(p,fate,context,kind)=>kind==='glance';
      enemyRangedAttackPlayer(archer,[{x:42,y:40},{x:41,y:40},{x:40,y:40}]);
      player.equip.armor=null;
      target.equipment=makeArmorItem(1);chance=()=>true;
      resolvePlayerBowShot(target,testBow,{primary:true,venomArrow:false,impactAt:performance.now()+80});
      target.equipment=null;chance=()=>false;
      ArtifactOmens.defenseRoll=(p,fate,context,kind)=>kind==='dodge';
      for (const ability of ['shooterArrows','shooterStones','shooterBigStones']) {
        archer.shooterAbility=ability;archer.abilities=[ability];
        enemyRangedAttackPlayer(archer,[{x:42,y:40},{x:41,y:40},{x:40,y:40}]);
      }
      enemyIsVisibleOnMainView=()=>true;target.equipment=plainGear;
      cueDelays.length=0;killEnemy(target,false,'arrow',180);
      player.hp=0;die();
    } finally {
      tryEvadePlayerAttack=evade;ArtifactOmens.playerMiss=miss;ArtifactOmens.defenseRoll=defense;
      enemyIsVisibleOnMainView=visible;shieldingBlockChance=blockChance;chance=originalChance;
    }
  })()`)
  assert.deepEqual(JSON.parse(run('cueList()')).filter(cue=>typeof cue==='string' && /combat|Death|arrowHit|projectileMiss/.test(cue)),
    ['combatMiss','combatBlunt','combatBlunt','combatBlunt','combatPierce','combatGlance','combatCritical','combatSlashCritical','combatSlash','combatBlock','projectileMiss','arrowHit','arrowHit','projectileMiss','projectileMiss','projectileMiss','projectileMiss','projectileMiss','enemyDeath','playerDeath'])
  assert.deepEqual(JSON.parse(run('JSON.stringify(cueDelays.slice(0,2))')),
    [['enemyDeath',180],[1,180 + 1000 / 3]])
  run(`cueDelays.length=0;
    Mimics.deathLoot({name:'Mimic',mimicLoot:{gold:5,items:[]}},true,75);
    Mimics.deathLoot({name:'Mimic',mimicLoot:{gold:5,items:[]}},false,75);`)
  assert.deepEqual(JSON.parse(run('JSON.stringify(cueDelays)')),[['gold',75 + 1000 / 3]])

  run(`cueList();cueDelays.length=0;deathTransition=null;player.hp=100;player.berryRegenTurns=0;
    enemies=[];groundItems=[];occupied.clear();
    player.inventory=[createItem('potion')];usePotion(0);usePotion(0);
    player.inventory=[createItem('waterskin',{liquid:'water',portions:1})];Waterskins.drink(0);Waterskins.drink(0);
    player.inventory=[createItem('waterskin',{liquid:'ale',portions:1})];Waterskins.drink(0);
    player.inventory=[createItem('herb')];useHerb(0);
    player.inventory=[createItem('roastedMeat')];Campfires.eat(0);
    player.inventory=[createItem('scrollOfInvisibility')];useInvisibilityScroll(0);
    player.inventory=[{kind:'artifact',artifactSlot:'trinket',abilityId:'grounding',identified:true}];
    ArtifactGeomancy.activate(0);ArtifactGeomancy.activate(0);
  `)
  assert.deepEqual(JSON.parse(run('cueList()')),
    ['drink','drink','drink','eat','eat','magic','geomancy'])
  run(`player.equip={weapon:null,shield:null,armor:null,blackkey:null};
    const swapGear=item=>{player.inventory=[item];equipItem(0);unequipItem(equipmentSlot(item))};
    swapGear(makeArmorItem(1));swapGear(makeShieldItem(1));swapGear(makeImprovisedWeapon('Club'));
    equipItem(-1);unequipItem('weapon');
    player.inventory=[makeShortBowItem()];equipItem(0);`)
  assert.deepEqual(JSON.parse(run('cueList()')),
    ['armorChange','armorChange','weaponChange','weaponChange','weaponChange','weaponChange'])

  run(`resolveFireballEffect({x:43,y:40,includePlayer:false,cross:false,aftershock:false})`)
  assert.equal(run('cueList()'),'["fireball"]')
  assert.ok(run('cueDelays.at(-1)[1] >= FIREBALL_FLIGHT_MS'), 'Fireball sounds at blast impact')


})

test('soundtrack waits for interaction, advances immediately and shares mute', async () => {
  const listeners = {}, muteEvents = {}, timers = new Map()
  const button = {setAttribute(){},addEventListener(){}}
  const volumeEvents = {}, storage = new Map()
  const slider = {value:'12',addEventListener(k,v){volumeEvents[k]=v}}
  const muteButton = {addEventListener(k,v){muteEvents[k]=v}}
  const elements = {btnSound:button,audioControls:{hidden:true},musicVolume:slider,btnMute:muteButton}
  const document = {hidden:false,getElementById:id=>elements[id],addEventListener(k,v){listeners[k]=v}}
  let now = 1, timerId = 0, audio
  class MockAudio {
    constructor(){ audio=this; this.paused=true; this.events={}; this.plays=0; this.loads=0 }
    set src(value){ this.file=value; this.loads++; this.currentTime=0; this.paused=true }
    addEventListener(k,v){ this.events[k]=v }
    async play(){ this.plays++; if(this.rejectPlay) throw Error('autoplay blocked'); this.paused=false }
    pause(){ this.paused=true }
    finish(){ this.paused=true; this.events.ended() }
    fail(){ this.paused=true; this.events.error() }
  }
  const ctx=vm.createContext({document,window:{Audio:MockAudio},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
    currentZ:0,night:false,worldIsNight:()=>ctx.night,replayPlaying:false,replaySimulationMode:false,replayAnimationsDisabled:false,
    Date:{now:()=>now},setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,at:now+ms});return timerId},
    clearTimeout:id=>timers.delete(id)})
  const run=code=>vm.runInContext(code,ctx)
  for(const file of ['musicAudio.js','lootAudio.js']) run(fs.readFileSync(path.join(root,'src',file),'utf8'))
  const settle=()=>new Promise(resolve=>setImmediate(resolve))
  async function advance(ms){now+=ms; for(const [id,t] of timers) if(t.at<=now){timers.delete(id);t.fn()} await settle()}
  await advance(999999)
  assert.equal(audio.plays,0)
  listeners.pointerdown({target:{closest:()=>muteButton}})
  assert.equal(audio.plays,0,'mute gesture does not start audio before toggle')
  audio.rejectPlay=true; listeners.pointerdown(); await settle()
  assert.equal(audio.plays,1); assert.equal(audio.paused,true)
  audio.rejectPlay=false; listeners.pointerup(); listeners.click(); await settle()
  assert.equal(audio.plays,2); assert.equal(audio.loads,1)
  assert.equal(audio.volume,0.12)
  slider.value='18';volumeEvents.input()
  assert.equal(audio.volume,0.18)
  assert.equal(storage.get('vagabond_music_volume'),'18')
  const musicGain={gain:{},connect(){}}
  ctx.mixer={destination:{},createGain:()=>musicGain,createMediaElementSource:()=>({connect(){}})}
  run('MusicAudio.useContext(mixer)')
  assert.equal(audio.volume,1)
  assert.equal(musicGain.gain.value,0.18)
  slider.value='0';volumeEvents.input()
  assert.equal(musicGain.gain.value,0)
  assert.equal(audio.paused,false,'zero music volume does not stop playback')
  audio.currentTime=55; muteEvents.click(); assert.equal(audio.paused,true)
  muteEvents.click(); await settle(); assert.equal(audio.currentTime,55); assert.equal(audio.plays,3)
  audio.finish(); await settle(); assert.equal(timers.size,0)
  assert.equal(audio.plays,4,'next track starts immediately'); assert.equal(audio.loads,2)
  listeners.click(); assert.equal(audio.plays,4,'input does not restart the next track')
  document.hidden=true; listeners.visibilitychange(); assert.equal(audio.paused,true)
  document.hidden=false; listeners.visibilitychange(); await settle(); assert.equal(audio.plays,5)
  run('replayPlaying=true; MusicAudio.suspend()'); assert.equal(audio.paused,true)
  listeners.click(); assert.equal(audio.plays,5)
  run('replayPlaying=false; LootAudio.syncMusic()'); await settle(); assert.equal(audio.plays,6)
  audio.finish(); await settle(); assert.equal(audio.plays,7)
  muteEvents.click(); assert.equal(timers.size,0); assert.equal(audio.paused,true)
  await advance(120000); assert.equal(audio.plays,7)
  muteEvents.click(); await settle(); assert.equal(audio.plays,8)
  const beforeFailure = audio.file
  audio.fail(); await settle(); assert.equal(audio.plays,9,'unavailable media skips immediately')
  assert.notEqual(audio.file,beforeFailure)
  // A failure streak tries only local tracks and pauses before a new round.
  for(let i=1;i<7;i++){ audio.fail(); await settle() }
  assert.equal(audio.plays,14)
  assert.equal(timers.size,1)
  run('currentZ=-1; MusicAudio.syncPlaylist()'); await settle()
  assert.equal(audio.plays,15,'the overworld backoff does not delay underworld music')
  assert.equal(timers.size,0,'the outgoing retry timer was cancelled')
  const undergroundTrack = audio.file
  run('currentZ=-2; MusicAudio.syncPlaylist()'); await settle()
  assert.equal(audio.plays,15,'changing depth in the underworld leaves the track playing')
  audio.fail(); await settle()
  assert.notEqual(audio.file,undergroundTrack)
  assert.equal(audio.plays,16,'the underworld retries its own tracks')
  run('currentZ=0; MusicAudio.syncPlaylist()')
  assert.equal(audio.paused,true,'a crossing pauses the outgoing track even during backoff')
  assert.equal(timers.size,1)
  await advance(119999); assert.equal(audio.plays,16)
  await advance(1); assert.equal(audio.plays,17)
  const surfaceTrack = audio.file
  run('currentZ=1; MusicAudio.syncPlaylist()'); await settle()
  assert.equal(audio.plays,17,'tower uses the overworld playlist')
  audio.currentTime = 42
  muteEvents.click()
  run('currentZ=-1; MusicAudio.syncPlaylist()')
  assert.equal(audio.file,surfaceTrack,'crossing while muted does not request a track')
  muteEvents.click(); await settle()
  assert.equal(audio.plays,18)
  assert.notEqual(audio.file,surfaceTrack)
  run('currentZ=0; MusicAudio.syncPlaylist()'); await settle()
  assert.equal(audio.file,surfaceTrack,'returning keeps the same place in the shuffle')
  assert.equal(audio.currentTime,0,'the interrupted track restarts')

  run('night=true; MusicAudio.syncPlaylist()'); await settle()
  const nightTrack = audio.file
  assert.notEqual(nightTrack,surfaceTrack,'sunset changes tracks at the same depth')
  assert.equal(audio.paused,false)
  run('currentZ=-1; MusicAudio.syncPlaylist()'); await settle()
  const caveTrack = audio.file
  run('night=false; MusicAudio.syncPlaylist()'); await settle()
  assert.equal(audio.file,caveTrack,'dawn below ground preserves the track')
  run('night=true; currentZ=0; MusicAudio.syncPlaylist()'); await settle()
  assert.equal(audio.file,nightTrack,'surfacing at night restores the night playlist')
  run('night=false; MusicAudio.syncPlaylist()'); await settle()
  assert.equal(audio.file,surfaceTrack,'dawn changes tracks at the same depth')
  assert.equal(audio.paused,false)
})

test('each regional playlist shuffles separately and plays only its assigned tracks', async () => {
  const code = fs.readFileSync(path.join(root,'src','musicAudio.js'),'utf8')
  const playlists = [
    {z: 0, filenames: [
      "012_Sirens_in_Darkness.mp3",
      "RPG - Misty Mountains.mp3",
      "RPG - The Enchanted Forest of Min.mp3",
      "RPG - The Great Collapse.mp3",
      "RPG The Lost Town.mp3",
      "rpg_ambience_-_exploration.mp3",
      "sunset_plains.mp3"
    ]},
    {z: 0, night: true, filenames: [
      "rising-moon.mp3",
      "midnight-creeping-in-the-alchemy-lab.mp3",
      "midnight-creeping.mp3",
      "exploration-theme.mp3"
    ]},
    {z: -1, filenames: [
      "A Darkness Opus.mp3",
      "dark-fantasy-gothic-dungeon.mp3",
      "GameMusic_ForestTheme_24.mp3",
      "devilish-design.mp3",
      "Kokopelli's Labyrinth Theme ~ Full.mp3",
      "lonely_mournful_tune.mp3",
      "RPG - Dungeon Exploration Music (The Black Temple).mp3",
      "RPG - The Cave (Ambient).mp3",
      "RPG_Lost_In_Time.mp3",
      "Temple%20of%20the%20Manes.mp3",
      "below-1.mp3",
      "dungeon-1.mp3",
      "dungeon-2.mp3",
      "dungeon-3.mp3",
      "exploration-theme.mp3"
    ]}
  ]
  const credits = fs.readFileSync(path.join(root,'CREDITS.md'),'utf8')
  for (const {z, night = false, filenames} of playlists) {
    const expected = filenames.map(file => 'audio/music/'+encodeURIComponent(file))
    for (const file of filenames) assert.ok(credits.includes('`'+file+'`') ||
      credits.includes('`audio/music/'+file+'`'),`missing music credit: ${file}`)
    const ctx = vm.createContext({document:{hidden:false},window:{},currentZ:z,worldIsNight:()=>night,
      replayPlaying:false,replaySimulationMode:false,replayAnimationsDisabled:false})
    const run = code => vm.runInContext(code,ctx)
    run(`
      let audio, rngCalls=0, randomQueue=[];
      function rng(){rngCalls++; throw Error('game RNG used for music')}
      Math.random=()=>randomQueue.length ? randomQueue.shift() : 0;
      window.Audio=class {
        constructor(){audio=this;this.paused=true;this.events={};this.files=[]}
        set src(value){this.files.push(value);this.paused=true}
        addEventListener(name,fn){this.events[name]=fn}
        play(){this.paused=false;return Promise.resolve()}
        pause(){this.paused=true}
      };
    `)
    run(code)
    run('MusicAudio.sync(true,true)')
    const settle=()=>new Promise(resolve=>setImmediate(resolve))
    for(let i=1;i<expected.length*2;i++){
      await settle()
      // Put the previous round's last track in the first slot, then force
      // the boundary guard to swap it with a different track.
      if(i===expected.length)
        run(`randomQueue=[0,...Array(${expected.length-2}).fill(0.999),0.5]`)
      run('audio.paused=true; audio.events.ended()')
    }
    const files=JSON.parse(run('JSON.stringify(audio.files)'))
    assert.equal(files.length,expected.length*2)
    assert.notDeepEqual(files.slice(0,expected.length),expected,'first round is shuffled')
    assert.deepEqual(files.slice(0,expected.length).sort(),[...expected].sort())
    assert.deepEqual(files.slice(expected.length).sort(),[...expected].sort())
    assert.notEqual(files[expected.length-1],files[expected.length])
    assert.notDeepEqual(files.slice(0,expected.length),files.slice(expected.length))
    assert.equal(run('rngCalls'),0)
    assert.equal(run('randomQueue.length'),0,'boundary guard drew an extra random value')
  }
})

test('offline audio serves full files and valid byte ranges', async () => {
  const bytes=Buffer.from([0,1,2,3,4,5,6,7,8,9])
  const cache={match:async()=>new Response(bytes,{headers:{'Content-Type':'audio/mpeg'}})}
  const ctx=vm.createContext({self:{location:{href:'https://example.com/sw.js'},addEventListener(){}},
    importScripts(){},caches:{open:async()=>cache},Request,Response,URL})
  vm.runInContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),ctx)
  const call=range=>{ctx.req=new Request('https://example.com/audio/music/test.mp3',
    range?{headers:{Range:range}}:{});return vm.runInContext('audioResponse(req)',ctx)}
  const full=await call(); assert.equal(full.status,200); assert.deepEqual(Buffer.from(await full.arrayBuffer()),bytes)
  for(const [range,expected,start,end] of [['bytes=2-5',[2,3,4,5],2,5],['bytes=8-',[8,9],8,9],['bytes=-2',[8,9],8,9],['bytes=7-99',[7,8,9],7,9]]) {
    const res=await call(range);assert.equal(res.status,206)
    assert.equal(res.headers.get('Content-Range'),`bytes ${start}-${end}/10`)
    assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],expected)
  }
  assert.equal((await call('bytes=10-')).status,416)
  assert.equal((await call('bytes=5-2')).status,416)
})


test('worker serves the regional soundtrack fallbacks and loot cues without a network', async () => {
  const hooks = {}, files = new Map(), fetches = []
  const cache = {
    async match(req) { return files.get(req.url)?.clone() },
    async put(req, res) { files.set(req.url, res) }
  }
  const ctx = vm.createContext({URL, Request, Response, console,
    self: {VAGABOND_GAME_VERSION:'test', location:{href:'https://example.com/vagabond/sw.js?release='+'a'.repeat(40)},
      addEventListener(name, fn){hooks[name]=fn}},
    importScripts(){}, caches:{open:async()=>cache},
    fetch:async req=>{fetches.push(req);return new Response('test audio')}
  })
  vm.runInContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),ctx)
  const assets = vm.runInContext('PRECACHE_URLS.filter(url=>url.startsWith("./audio/"))',ctx)
  const sourceFiles = ['musicAudio.js','lootAudio.js']
  ctx.html=fs.readFileSync(path.join(root,'index.html'),'utf8')
  for (const name of sourceFiles) assert.ok(vm.runInContext('requiredFiles(html)',ctx).includes('./src/'+name))
  assert.equal(assets.length,85)
  assert.ok(assets.includes('./audio/music/midnight-creeping.mp3'))
  assert.equal(assets.filter(asset => asset.startsWith('./audio/sounds/')).length,82)
  for (const name of ['freesound_community-bing1-91919.mp3',
    'dragon-studio-wolf-howl-2-631469.mp3','ragecore29-htf-flesh-impact-1-480118.mp3',
    'freesound_community-writingpensignaturepaper-102967s.mp3',
    'freesound_community-army-rank-up-2-84543.mp3',
    'bryansantosbreton-segments-logos-gong-single-chime-176440s.mp3',
    'spinopel-chop-wood-chips-411606s.mp3',
    'yodguard-spider-attack-1-482542.mp3','freesound_community-sliding-noise-v2-83483.mp3',
    'freesound_community-concrete-footsteps-1-6265.mp3',
    'freesound_community-footsteps-in-a-hallway-47842.mp3',
    'freesound_community-footsteps-with-floor-creak-81239.mp3',
    'freesound_community-male-foot-walk-marble-stereo-107845.mp3',
    'freesound_community-footsteps-in-a-hallway-47842 (1).mp3'])
    assert.ok(assets.includes('./audio/sounds/'+name))
  assert.ok(assets.includes('./audio/music/rpg_ambience_-_exploration.mp3'))
  assert.ok(assets.includes('./audio/music/dark-fantasy-gothic-dungeon.mp3'))
  for(const asset of assets){
    const bytes=fs.readFileSync(path.join(root,asset))
    const url=new URL(asset,'https://example.com/vagabond/').href
    files.set(url,new Response(bytes))
    let promise
    hooks.fetch({request:new Request(url,{headers:{Range:'bytes=0-3'}}),respondWith(p){promise=p}})
    const res=await promise
    assert.equal(res.status,206)
    assert.deepEqual(Buffer.from(await res.arrayBuffer()),bytes.subarray(0,4))
  }
  assert.equal(fetches.length,0)
  // If precaching missed a file, a range request must fetch the full asset,
  // not poison the cache with the server's partial response.
  const url='https://example.com/vagabond/audio/music/new.mp3'
  let promise
  hooks.fetch({request:new Request(url,{headers:{Range:'bytes=0-3'}}),respondWith(p){promise=p}})
  assert.equal((await promise).status,206)
  assert.equal(fetches.length,1)
  assert.equal(fetches[0].headers.get('Range'),null)
  assert.equal(await files.get(url).text(),'test audio')
})
