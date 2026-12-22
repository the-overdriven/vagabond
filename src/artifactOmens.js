/* Omens: deterministic perception, visions and combat fate. */
const ArtifactOmens = (() => {
  const ids = ['premonition','death_omen','fortune_seeker']
  const has = id => playerHasArtifactAbility(id)
  const state = () => player.omens
  // One context per accepted gameplay action. It is not a lasting player buff.
  // The world turn (including all enemy phases) closes it; an accepted new
  // action always replaces it, including no-turn actions and replay input.
  let actionContext = null
  function beginAction() { actionContext = {linked:false,participated:false,announced:false}; return actionContext }
  function ensureAction() { return actionContext || beginAction() }
  function pendingChainAction() { return !!actionContext?.participated }
  function endAction(context=actionContext) { if (context===actionContext) actionContext=null }
  // Keep the existing seeded roll, including when a legacy caller rolls before
  // checking an ineligible target. Only real proc attempts participate. An
  // optional effect callback confirms that the successful roll did something.
  function proc(id, probability, effect=null, eligible=true, inverted=false) {
    const context=actionContext
    const participates=!!(context && eligible && has('chain_of_fate'))
    const linked=participates && context.linked
    const bonus=linked?artifactRule('chain_of_fate','chanceBonus'):0
    const odds=bonus?Math.max(0,Math.min(1,probability+(inverted?-bonus:bonus))):probability
    if (participates) { context.linked=false; context.participated=true }
    const rolled=chance(odds)!==inverted
    const success=rolled && (!effect || !!effect())
    if (participates && actionContext===context && has('chain_of_fate')) {
      context.linked=success
      if (linked && success && !context.announced) {
        context.announced=true
        const name=playerKnowsArtifactAbility(id)?ARTIFACT_ABILITIES.abilities[id]?.name:null
        artifactAbilityMessage('chain_of_fate',
          `Chain of Fate empowers ${name || 'another magical effect'}!`, 'A strange magic reinforces the effect!')
      }
    }
    return success
  }
  function freshState() { return {dreamedZ:[],signals:[],vision:null,phantomTargets:[],foresight:[],cruelDestiny:[],veilStacks:0,veilTurn:-1,borrowedLuck:0,temptingTier:0,twist:'idle',patientFailures:0,patientArmed:false,tideTiles:[],tideAttack:0,tideDefense:0,prophecyXp:0,enemyPoison:false,markedByFate:[],wheelLuck:0,wheelUnlucky:0,wheelWeaknessUntil:0,curseSourceSerial:0,curseweaverStacks:0,blessings:[],defianceUntil:0,grimPact:null} }
  function validate(saved,width,height) {
    if (!saved || (saved.grimPact!==null && (!saved.grimPact ||
        typeof saved.grimPact.targetId!=='string' || !saved.grimPact.targetId ||
        !Number.isSafeInteger(saved.grimPact.until) || saved.grimPact.until<=0)) || !Number.isSafeInteger(saved.defianceUntil) || saved.defianceUntil<0 || !Array.isArray(saved.blessings) || saved.blessings.some(b=>!b || !['atk','def','crit'].includes(b.stat) || !Number.isSafeInteger(b.until) || b.until<0) || !Number.isSafeInteger(saved.curseSourceSerial) || saved.curseSourceSerial<0 ||
        !Number.isInteger(saved.curseweaverStacks) || saved.curseweaverStacks<0 || saved.curseweaverStacks>artifactRule('curseweaver','maxStacks') || !['wheelLuck','wheelUnlucky','wheelWeaknessUntil'].every(key=>Number.isSafeInteger(saved[key])&&saved[key]>=0) ||
        saved.wheelLuck>artifactRule('wheel_of_fortune','luckAttempts') || saved.wheelUnlucky>artifactRule('wheel_of_fortune','unluckyAttempts') || !Array.isArray(saved.tideTiles) || saved.tideTiles.length>artifactRule('tides_of_fate','tilesPerCharge')*artifactRule('tides_of_fate','maxCharges') ||
        new Set(saved.tideTiles).size!==saved.tideTiles.length || !saved.tideTiles.every(key=>Number.isSafeInteger(key)&&key>=0&&key<width*height) ||
        !['tideAttack','tideDefense'].every(key=>Number.isInteger(saved[key])&&saved[key]>=0&&saved[key]<=artifactRule('tides_of_fate','maxCharges')) ||
        !Number.isInteger(saved.prophecyXp) || saved.prophecyXp<0 || saved.prophecyXp>artifactRule('destinys_chosen','xpCost') || typeof saved.enemyPoison!=='boolean' ||
        !['idle','armed','stolen','scrollArmed','scrollStolen'].includes(saved.twist) ||
        !Number.isInteger(saved.patientFailures) || saved.patientFailures<0 || saved.patientFailures>artifactRule('patient_fortune','failures') ||
        typeof saved.patientArmed!=='boolean' || (saved.patientArmed && saved.patientFailures!==0) || !Number.isInteger(saved.borrowedLuck) || saved.borrowedLuck<0 ||
        saved.borrowedLuck>artifactRule('borrowed_luck','luckAttempts')+artifactRule('borrowed_luck','unluckyAttempts') ||
        !Number.isInteger(saved.temptingTier) || saved.temptingTier<0 || saved.temptingTier>2 || !['foresight','cruelDestiny','markedByFate'].every(key=>Array.isArray(saved[key]) &&
        saved[key].every(id=>typeof id==='string'&&id.length>0) && new Set(saved[key]).size===saved[key].length) ||
        !Number.isInteger(saved.veilStacks) || saved.veilStacks<0 || saved.veilStacks>artifactRule('fortunes_veil','maxStacks') ||
        !Number.isInteger(saved.veilTurn) || saved.veilTurn < -1 || !Array.isArray(saved.dreamedZ) ||
        !saved.dreamedZ.every(z=>Number.isInteger(z)&&z!==0) ||
        new Set(saved.dreamedZ).size!==saved.dreamedZ.length ||
        !Array.isArray(saved.signals) || !saved.signals.every(id=>ids.includes(id)) ||
        new Set(saved.signals).size!==saved.signals.length ||
        !Array.isArray(saved.phantomTargets) || !saved.phantomTargets.every(id=>typeof id==='string'&&id.length>0) ||
        new Set(saved.phantomTargets).size!==saved.phantomTargets.length ||
        (saved.vision!==null && (!saved.vision || !Number.isInteger(saved.vision.originZ) ||
          !saved.dreamedZ.includes(saved.vision.originZ) || !['chain','crypt2','tower'].includes(saved.vision.originKind) ||
          !Number.isInteger(saved.vision.x) || !Number.isInteger(saved.vision.y) ||
          !Number.isInteger(saved.vision.size) || saved.vision.size<artifactRule('farsight','baseSize') || saved.vision.size>artifactRule('farsight','maxSize') ||
          saved.vision.x<0 || saved.vision.y<0 || saved.vision.x+saved.vision.size>width || saved.vision.y+saved.vision.size>height ||
          !Number.isInteger(saved.vision.until) || saved.vision.until<0)))
      throw new Error('Invalid Omens state')
  }
  const distance = obj => Math.max(Math.abs(obj.x-player.x),Math.abs(obj.y-player.y))
  const live = e => e.alive && e.hp>0 && presentOnCurrentLevel(e)
  function visible(e) {
    return live(e) && enemyCanBeSeen(e) && undergroundTileVisible(e.x,e.y) &&
      (currentZ!==0 || (e.x-player.x)**2+(e.y-player.y)**2<=UndergroundFov.RADIUS**2)
  }
  function pursuing(e) {
    // Awareness is the acquired player target, not merely a noise alarm.
    if (!live(e) || !e.aware || enemyIsPassive(e) || playerHiddenFromEnemy(e) || concealCached(e) ||
        e.mimicStationary || Frostwalker.stranded(e) ||
        (ArtifactWayfaring.phantomPosition() && state().phantomTargets.includes(e.id)) ||
        enemyInsideSanctuary(e) || e.profanumBaitId || ArtifactProfanum.sleeping(e) || e.fearTurns>0 || e.fleeingHoly ||
        enemyIsFleeing(e) || e.rareFleeTurns>0 || e.bowRetreatHold || e.bowEvasion ||
        e.hungryTargetMeat || collectiveMindSearchingScout(e) || ArtifactWayfaring.truce(e) ||
        ArtifactGeomancy.petrified(e) || ArtifactGeomancy.buried(e) || enemyShellRetreating(e)) return false
    const hunter = AdaptivePlayerTrolling.active() &&
      (['hungry_monster','low_hp_carrion','reckless_fighter','beast_hunter','forest_spirit'].includes(e.adaptiveEventId) ||
        (e.adaptiveEventId==='gold_imp' && !e.theftUsed))
    return hunter || distance(e)<=Math.max(ATTACK_RANGE,effectiveAggroRange(e))
  }
  function markPhantomTarget(e) {
    if(typeof e.id==='string' && !state().phantomTargets.includes(e.id))state().phantomTargets.push(e.id)
  }
  function clearPhantomTarget(e) {
    const i=state().phantomTargets.indexOf(e.id)
    if(i>=0)state().phantomTargets.splice(i,1)
  }
  function nearest(objects, radius, qualifies) {
    let target=null, best=Infinity
    for(const obj of objects) {
      const d=distance(obj)
      if(d>radius || d>best || !qualifies(obj))continue
      // Stable coordinate tie break, independent of array ordering/camera.
      if(d===best && (obj.y>target.y || (obj.y===target.y && obj.x>=target.x)))continue
      target=obj;best=d
    }
    return target
  }
  function direction(target) {
    const angle=Math.atan2(target.y-player.y,target.x-player.x)
    const sector=Math.round(angle/(Math.PI/4))*Math.PI/4
    return {dx:Math.round(Math.cos(sector)),dy:Math.round(Math.sin(sector))}
  }
  function signs() {
    const result=[]
    if (!state() || player.hp<=0 || deathTransition || !map?.[player.y]?.[player.x])return result
    if(has('premonition') && enemies.some(e=>pursuing(e)&&!visible(e)))
      result.push({id:'premonition',dx:0,dy:-1,distance:0.65})
    for(const [id,objects,qualifies] of [
      ['death_omen',enemies,e=>live(e)&&artifactStrongEnemy(e)],
      ['fortune_seeker',groundItems,g=>onCurrentLevel(g)&&g.kind==='chest'&&!g.opened]
    ]) {
      if(!has(id))continue
      const target=nearest(objects,artifactRule(id,'radius'),qualifies)
      if(target)result.push({id,...direction(target),distance:artifactRule(id,'distance')})
    }
    return result
  }
  // Assign provenance when a curse actually creates a penalty, never on a UI read.
  // The identity travels with the item through equipment, trade and ground drops.
  function curseSource(item) {
    if (!item.curseSourceId) item.curseSourceId=++state().curseSourceSerial
    return item.curseSourceId
  }
  function curseweaverStacks() {
    if (!state() || !has('curseweaver')) return 0
    const activeSources=new Set()
    let count=0
    forEachActiveArtifact(item=>{
      if (!artifactIsCursed(item)) return
      count++
      if (item.curseSourceId) activeSources.add(item.curseSourceId)
    })
    // Multiple penalties from one curse are one source, including while its
    // item is inactive. Distinct non-equipment statuses count by status kind.
    const residual=new Set()
    for (const debuff of player.curseDebuffs) {
      if (debuff.turnsLeft<=0 || debuff.amt>=0 || activeSources.has(debuff.curseSourceId)) continue
      residual.add(debuff.curseSourceId)
    }
    const debtSource=ArtifactSpirits.residualDebtSource()
    if (debtSource!==null && !activeSources.has(debtSource)) residual.add(debtSource)
    const linkSource=ArtifactSpirits.residualLinkSource()
    if (linkSource!==null && !activeSources.has(linkSource)) residual.add(linkSource)
    count+=residual.size
    for (const {key} of PLAYER_MONSTER_STATUS_DEFS)
      if (player[key]>0 && (key!=='slowTurns' || !has('fleetfoot'))) count++
    if (luckStatus()?.phase==='unlucky' || state().wheelUnlucky>0) count++
    if (wheelWeakness()) count++
    return Math.min(artifactRule('curseweaver','maxStacks'),count)
  }
  // Count cursed items, not the number of copies of the Reflection power.
  function reflectionChance() {
    const id='cursed_reflection'
    if (!has(id)) return 0
    let count=0
    forEachActiveArtifact(item=>{if(artifactIsCursed(item))count++})
    return Math.min(artifactRule(id,'maxChance'),artifactRule(id,'chance')+count*artifactRule(id,'chancePerCurse'))
  }
  function enemyRooted(e, atTurn=turnCount) {return (e.omensRootUntil||0)>atTurn}
  function enemyCursePenalty(e) {return (e.omensCurseUntil||0)>turnCount?2:0}
  function enemyWeakenFraction(e) {
    return Math.max((e.omensWeakenUntil||0)>turnCount?.10:0,
      (e.spiritsWeakenUntil||0)>turnCount?artifactRule('soul_vessel','soulPowerDefinitions').weaken.fraction:0)
  }
  function enemyMaxHp(e) {
    return Math.max(1,e.maxHp-Math.ceil(e.maxHp*enemyWeakenFraction(e)))
  }
  function reflect(e, key, duration) {
    const id='cursed_reflection', odds=reflectionChance()
    if (!PLAYER_MONSTER_STATUS_DEFS.some(s=>s.key===key) || !odds || !live(e) || player.hp<=0 || deathTransition || !proc(id,odds)) return false
    const until=turnCount+duration+1
    const extend=field=>{e[field]=Math.max(e[field]||0,until)}
    switch(key) {
      case 'rootTurns': applyEnemyImmobilization(e,'root',duration);break
      case 'gazeTurns': applyEnemyImmobilization(e,'petrify',duration);break
      case 'mummyCurseTurns': extend('omensCurseUntil');break
      case 'confusionTurns': extend('artifactConfusedUntilTurn');break
      case 'weakenTurns': extend('omensWeakenUntil');e.hp=Math.min(e.hp,enemyMaxHp(e));break
      case 'slowTurns': extend('artifactSlowUntilTurn');break
      case 'poisonTurns': setEnemyPoisonBudget(e);break
      default: throw new Error('Unsupported reflected status '+key)
    }
    const label=PLAYER_MONSTER_STATUS_DEFS.find(s=>s.key===key).label
    const visibleTarget=enemyIsVisibleOnMainView(e)
    artifactAbilityMessage(id,`Cursed Reflection turns ${label} back on ${visibleTarget?'the '+e.name:'its source'}!`,
      'A strange magic turns the harmful effect aside!')
    if (visibleTarget && !replayAnimationsDisabled && !replaySimulationMode) {
      const duration=220
      spawnProjectileAnim(projectilePathBetween(player.x,player.y,e.x,e.y),'omenReflection',duration)
      spawnDamageNumber(e.x,e.y,playerKnowsArtifactAbility(id)?'Reflected!':
        (ARTIFACT_ABILITIES.abilities[id]?.name||'Reflected!'),'#c7a5f6',duration)
    }
    return true
  }
  function curseweaverStats() {return curseweaverStacks()*(artifactRule('curseweaver','statPerStack')||0)}
  function curseweaverDamage() {return curseweaverStacks()*(artifactRule('curseweaver','damagePerStack')||0)}
  function syncCurseweaver() {
    const next=curseweaverStacks(), previous=state().curseweaverStacks
    if (next===previous) return
    state().curseweaverStacks=next
    if (!has('curseweaver') || player.hp<=0 || deathTransition) return
    const stat=next*artifactRule('curseweaver','statPerStack'), pct=Math.round(next*artifactRule('curseweaver','damagePerStack')*100)
    artifactAbilityMessage('curseweaver',`Curseweaver: +${stat} ATK, +${stat} DEF, +${pct}% damage.`,next>previous?'A strange power strengthens you.':'A strange power recedes.')
  }
  // Every genuine curse consequence awards one independent timed stack.
  // Reads of stats and the HUD never roll RNG or mutate this list.
  function curseHarm() {
    if (!has('blessing_in_disguise') || player.hp<=0 || deathTransition) return false
    const id='blessing_in_disguise', stat=pick(['atk','def','crit'])
    const amount=artifactRule(id,stat==='crit'?'critBonus':'statBonus')
    state().blessings.push({stat,until:turnCount+artifactRule(id,'duration')+1})
    const effect=stat==='crit'?`+${Math.round(amount*100)}% crit`:`+${amount} ${stat.toUpperCase()}`
    artifactAbilityMessage(id,`Blessing in Disguise: a curse grants ${effect}.`,'A strange power strengthens you.')
    return true
  }
  function blessingBonus(stat) {
    const id='blessing_in_disguise'
    return (state()?.blessings||[]).filter(b=>b.stat===stat&&b.until>turnCount).length*
      (artifactRule(id,stat==='crit'?'critBonus':'statBonus')||0)
  }
  function tickBlessings() {
    state().blessings=state().blessings.filter(b=>b.until>turnCount)
  }
  // Called after the hit has removed real HP and been reported, but before
  // any fatal-damage rescue can turn zero HP into a surviving character.
  function defianceAfterHit(hpLost, maxHp) {
    const id='defiance'
    if (!has(id) || player.hp<=0 || deathTransition || hpLost<=0 ||
        100*hpLost<maxHp*Math.round(100*artifactRule(id,'damageThreshold')) ||
        100*player.hp>=maxHp*Math.round(100*artifactRule(id,'hpThreshold'))) return false
    state().defianceUntil=turnCount+artifactRule(id,'duration')+1
    artifactAbilityMessage(id, 'Defiance: you gain +'+artifactRule(id,'defBonus')+' DEF for '+artifactRule(id,'duration')+' turns.',
      'A strange power steels you against further blows!')
    return true
  }
  function defianceBonus() {
    return state()?.defianceUntil>turnCount ? artifactRule('defiance','defBonus') : 0
  }
  function tickDefiance() {
    if (state().defianceUntil<=turnCount) state().defianceUntil=0
  }
  // A pact created by an immediate ambush before the world clock advances
  // must not count that action's enemy response as its first full turn.
  let resolvingWorldTurn=false
  function beginWorldTurn() {
    resolvingWorldTurn=true
    // Only the opening action's own world turn is excluded. A free step
    // with an ambush may not advance time at all.
    if (state().grimPact && actionContext?.grimOpeningPact===state().grimPact) {
      state().grimPact.until++
      delete actionContext.grimOpeningPact
    }
  }
  function grimRemaining() {
    const pact=state()?.grimPact
    return pact?Math.max(0,Math.min(artifactRule('grim_bargain','duration'),pact.until-turnCount)):0
  }
  function grimTarget(e) { return !!e?.id && state()?.grimPact?.targetId===e.id }
  // Exactly one rescue candidate per failed defense or usable scroll kind.
  // The pending damage has not touched HP, the temporary buffer, or on-hit effects.
  function divineIntervention(attacker,incoming,fate,{glancing=false,blocked=false,ranged=false,range=1}={}) {
    const id='divine_intervention', result={damage:incoming.damage,cancelled:false}
    if (!has(id) || ArtifactWayfaring.cooldownRemaining(id) || player.hp<=0 || deathTransition ||
        !attacker?.alive || !presentOnCurrentLevel(attacker) || !artifactHpLossPlan(incoming.damage,{directHit:true}).fatal ||
        player.deathShieldReady || ArtifactWayfaring.castawayShore()) return result
    const candidates=(fate.failedDefenses||[]).filter(d=>!(glancing||blocked)||!['glance','block'].includes(d.kind))
      .map(d=>({...d,type:'defense'}))
    // Automatic use bypasses the presentation/input gate, not the physical swimming restriction.
    if (!isActuallySwimming() || raceHas('swims')) {
      for (const kind of ['scrollOfDeathShield','scrollOfInvisibility','scrollOfFear','scrollOfChaos']) {
        if (!player.inventory.some(it=>it.kind===kind && (it.count??1)>0) || !validateScrollEffect({kind}).valid) continue
        const effect=itemDefinition(kind).effect
        if (kind==='scrollOfInvisibility' && (playerIsInvisible() || enemyHasAbility(attacker,'trueSight') || enemyHasAbility(attacker,'blind'))) continue
        if (kind==='scrollOfFear' && (attacker.tier<1 || attacker.tier>effect.maxTier ||
            Math.max(Math.abs(attacker.x-player.x),Math.abs(attacker.y-player.y))>effect.radius ||
            !enemyCanReceivePlayerFear(attacker) ||
            (!enemyEscapeDestination(attacker) && !(ranged && Math.max(Math.abs(attacker.x-player.x),Math.abs(attacker.y-player.y))>ATTACK_RANGE)))) continue
        if (kind==='scrollOfChaos' && !chaosCanDisplace(attacker,effect)) continue
        candidates.push({type:'scroll',kind})
      }
    }
    if (!candidates.length) return result
    const selected=pick(candidates)
    ArtifactWayfaring.startCooldown(id)
    const announce=(detail,hidden,tone='good')=>artifactAbilityMessage(id,`Divine Intervention: ${detail}`,hidden,tone)
    if (selected.type==='defense') {
      const success=proc(id,selected.probability)
      if (!success) {announce('the last defense fails!','A mysterious last defense fails!','bad');return result}
      if (selected.kind==='dodge'||selected.kind==='evade') {
        announce('you evade the fatal blow!','A mysterious force turns aside the blow!')
        ArtifactWayfaring.onDodge()
        return {...result,cancelled:true,defense:selected.kind}
      }
      const rawDamage=Math.floor(fate.normalDamage/3), damage=incoming.reduce(rawDamage)
      const saved=!artifactHpLossPlan(damage,{directHit:true}).fatal
      announce(`a last ${selected.kind==='block'?'block':'armor deflection'} reduces the blow${saved?'!':', but it is still fatal!'}`,
        saved?'A mysterious force softens the blow!':'A mysterious force softens the blow, but not enough!',saved?'good':'bad')
      return {...result,damage,rawDamage,defense:selected.kind}
    }
    const index=player.inventory.findIndex(it=>it.kind===selected.kind&&(it.count??1)>0)
    const item=player.inventory[index]
    item.count=(item.count??1)-1
    if (!item.count) player.inventory.splice(index,1)
    announce(`consumes ${itemDefinition(selected.kind).name} against a fatal attack!`,`${itemDefinition(selected.kind).name} is consumed by a mysterious force!`)
    AdaptivePlayerTrolling.onScrollUsed(selected.kind)
    resolveScrollEffect({kind:selected.kind},{source:'intervention'})
    if (selected.kind==='scrollOfDeathShield') return {...result,usedScroll:true}
    const distance=Math.max(Math.abs(attacker.x-player.x),Math.abs(attacker.y-player.y))
    const path=ranged?clearProjectilePath(attacker):null
    const cancelled=player.hp<=0 || !!deathTransition || !attacker.alive || attacker.hp<=0 || !presentOnCurrentLevel(attacker) ||
      playerHiddenFromEnemy(attacker) || (ranged?distance>range||!path:distance>ATTACK_RANGE||!enemyHasSight(attacker)) ||
      (selected.kind==='scrollOfFear' && attacker.fearTurns>0 && (!!enemyEscapeDestination(attacker)||ranged&&distance>ATTACK_RANGE))
    if (cancelled && player.hp>0 && !deathTransition) log('The fatal attack is interrupted.','good')
    else if (!cancelled) log('The attack still reaches you.','bad')
    return {...result,cancelled,path,usedScroll:true}
  }
  function grimRescue(attacker) {
    const id='grim_bargain'
    if (player.hp>0 || deathTransition || !attacker?.alive || attacker.hp<=0 || !attacker.id ||
        !presentOnCurrentLevel(attacker) || !has(id) || state().grimPact || ArtifactWayfaring.cooldownRemaining(id)) return false
    const duration=artifactRule(id,'duration')
    state().grimPact={targetId:attacker.id,until:turnCount+duration}
    if (!resolvingWorldTurn && actionContext) actionContext.grimOpeningPact=state().grimPact
    player.hp=1
    artifactAbilityMessage(id,`Grim Bargain: the ${attacker.name} must die within ${duration} turns!`,
      `A dark bond ties your life to the ${attacker.name}.`,'bad')
    return true
  }
  function clearGrimPact() {
    if (!state()?.grimPact) return false
    state().grimPact=null
    ArtifactWayfaring.startCooldown('grim_bargain')
    return true
  }
  function grimEnemyKilled(e) {
    if (!grimTarget(e) || !clearGrimPact()) return
    artifactAbilityMessage('grim_bargain','Grim Bargain is fulfilled. Your life is yours again.',
      'The dark bond dissolves.')
  }
  function finishWorldTurn() {
    const wasResolving=resolvingWorldTurn
    resolvingWorldTurn=false
    if (!wasResolving || !state()?.grimPact || player.hp<=0 || deathTransition ||
        turnCount<state().grimPact.until) return
    clearGrimPact()
    artifactAbilityMessage('grim_bargain','Grim Bargain expires. Death claims its due!',
      'The dark bond claims your life!','bad')
    // This is the price of an unfulfilled pact, not another attack or hazard.
    player.hp=0
    die(null,'grim bargain')
  }
  function inventoryChanged() {
    if (!state()) return
    if (actionContext && !has('chain_of_fate')) actionContext.linked=false
    if (!has('marked_by_fate')) state().markedByFate=[]
    if (!has('foresight')) state().foresight=[]
    if (!has('cruel_destiny')) state().cruelDestiny=[]
    if (!has('fortunes_veil')) state().veilStacks=0
    if (!has('twist_of_fate') && ['armed','stolen'].includes(state().twist)) state().twist='idle'
    if (!has('patient_fortune')) {state().patientFailures=0;state().patientArmed=false}
    if (!has('tides_of_fate')) {resetTideSwim();state().tideAttack=0;state().tideDefense=0}
    if (!has('destinys_chosen')) state().prophecyXp=0
  }
  function forgetEnemy(e) {
    for (const key of ['foresight','cruelDestiny','markedByFate']) state()[key]=state()[key].filter(id=>id!==e.id)
    clearPhantomTarget(e)
  }
  // Run only for genuine accuracy/concealment rolls. Never repeat an attack,
  // ammunition consumption, active evasion or a cached concealment outcome.
  function rollWithSecondChance(probability, successOnTrue=true) {
    const first=chance(probability)
    if (first===successOnTrue || !has('second_chance') || !proc('second_chance',artifactRule('second_chance','chance'))) return first
    const result=chance(probability)
    artifactAbilityMessage('second_chance',result===successOnTrue?'Second Chance turns failure into success!':'Second Chance grants another try.',
      result===successOnTrue?'Fortune smiles upon you!':'A fleeting sensation passes.')
    return result
  }
  function mark(key,id,e) {
    if (!has(id) || !e.alive || e.hp<=0 || !e.id || state()[key].includes(e.id)) return
    state()[key].push(e.id)
    artifactAbilityMessage(id,id==='foresight'?'Foresight prepares a defense against your foe.':'Cruel Destiny marks your foe.',
      id==='foresight'?'You feel a moment of clarity.':'You sense a shift in fortune.')
  }
  function missed(e,kind,extraAttackKind=null) {
    if (kind==='ordinary' || kind==='evaded') patientFailure()
    if (kind==='ordinary' && extraAttackKind==='grace') mark('foresight','foresight',e)
    if (kind==='ordinary' || kind==='evaded') mark('cruelDestiny','cruel_destiny',e)
  }
  function takeForesight(e) {
    if (!has('foresight') || !state().foresight.includes(e.id)) return false
    state().foresight=state().foresight.filter(id=>id!==e.id)
    artifactAbilityMessage('foresight','Foresight makes your foe miss!','You narrowly escape the attack!')
    return true
  }
  const meleeProcs=new Set(['martial_evasion','dreadful_strike','petrifying_strike','silence','confusion','disarm','slow','poison','blindness','lifesteal','soul_eater'])
  function cruelDestinyHit(e,weapon,ranged,damage) {
    const id=weapon?.abilityId
    if (!has('cruel_destiny') || !state().cruelDestiny.includes(e.id) || damage<=0 ||
        !artifactAbilityDefinition(weapon) || !(ranged?id==='crippling_shot':meleeProcs.has(id))) return null
    return {id,targetId:e.id,used:false}
  }
  function weaponProcChance(id,boost,base=artifactRule(id,'chance')) {
    if (id!==boost?.id) return base
    // Only a genuinely eligible proc spends the mark. Multiple rolls of the
    // used weapon in this hit would share the same boost; secondary choices do not.
    if (!boost.used) {
      boost.used=true
      state().cruelDestiny=state().cruelDestiny.filter(target=>target!==boost.targetId)
      artifactAbilityMessage('cruel_destiny','Cruel Destiny empowers your weapon against the marked foe!','Your weapon surges with magic!')
    }
    return Math.min(1,base*artifactRule('cruel_destiny','chanceMultiplier'))
  }
  function concealmentSuccess() {
    if (!has('fortunes_veil') || state().veilTurn===turnCount) return
    state().veilTurn=turnCount
    const max=artifactRule('fortunes_veil','maxStacks')
    if (state().veilStacks>=max) return
    state().veilStacks++
    if (state().veilStacks===max) artifactAbilityMessage('fortunes_veil',"Fortune's Veil is fully charged!",'You feel a surge of hidden power!')
  }
  function veilBonus() {return has('fortunes_veil')?state().veilStacks*artifactRule('fortunes_veil','damagePerStack'):0}
  function takeVeil(e,phantom=false) {
    if (!veilBonus() || !(!e.aware || playerHiddenFromEnemy(e) || concealCached(e) || phantom)) return 0
    const bonus=veilBonus()
    state().veilStacks=0
    artifactAbilityMessage('fortunes_veil',`Fortune's Veil commits its +${Math.round(bonus*100)}% damage to your surprise attack.`, 'Your surprise attack releases stored power!')
    return bonus
  }
  function temptingTier() {
    if (!has('tempting_fate') || player.hp<=0) return 0
    const ratio=player.hp/playerMaxHp()
    return ratio<artifactRule('tempting_fate','deepThreshold')?2:ratio<artifactRule('tempting_fate','threshold')?1:0
  }
  function temptingMf() {return temptingTier()*artifactRule('tempting_fate','mfPerTier')}
  function temptingCrit() {return temptingTier()*artifactRule('tempting_fate','critPerTier')}
  function syncTemptingFate() {
    if (!state()) return
    const tier=temptingTier(), previous=state().temptingTier
    if (tier===previous) return
    state().temptingTier=tier
    if (!has('tempting_fate') || player.hp<=0) return
    artifactAbilityMessage('tempting_fate',tier?`Tempting Fate: +${temptingMf()} kill MF, +${Math.round(temptingCrit()*100)} pp critical chance.`:'Tempting Fate subsides.',
      tier?'You feel fortune shift as your life dwindles.':'The strange sensation fades.')
  }
  function patientFailure(context=null) {
    if (!has('patient_fortune') || state().patientArmed || context?.patientFailed) return
    if (context) context.patientFailed=true
    const cap=artifactRule('patient_fortune','failures')
    if (state().patientFailures>=cap) return
    if (++state().patientFailures===cap)
      artifactAbilityMessage('patient_fortune','Patient Fortune is ready!','A strange power is gathering.')
  }
  function defenseRoll(probability,context,abilityId=null,kind=null) {
    const success=abilityId?proc(abilityId,probability):chance(probability)
    if (!success && probability>0 && probability<1) {
      patientFailure(context)
      if (kind) context?.failedDefenses?.push({kind,probability})
    }
    return success
  }
  function playerMiss(probability) {
    if (has('patient_fortune') && state().patientArmed) {
      state().patientArmed=false
      artifactAbilityMessage('patient_fortune','Patient Fortune guides your attack!','Your attack is guided by magic!')
      return false
    }
    return rollWithSecondChance(probability,false)
  }
  function stealCritical(context) {
    const fromScroll = state().twist==='scrollArmed'
    if (!context?.critical || !(fromScroll || (state().twist==='armed' && has('twist_of_fate')))) return false
    state().twist=fromScroll ? 'scrollStolen' : 'stolen'
    context.critical=false
    artifactAbilityMessage('twist_of_fate','Twist of Fate steals your foe’s critical hit!','The force of the blow mysteriously ebbs!')
    return true
  }
  function playerCritical(eligible,rolled) {
    if (!eligible) return false
    if (state().twist==='scrollStolen' || (has('twist_of_fate') && state().twist==='stolen')) {
      state().twist='idle'
      artifactAbilityMessage('twist_of_fate','Twist of Fate releases the stolen critical hit!','Your strike surges with stored power!')
      return true
    }
    return rolled
  }
  // The swimming session is reset by the existing swimming lifecycle, including
  // level changes and teleports. Only a genuine moved swimming tile earns progress.
  function resetTideSwim() {if (state()) state().tideTiles=[]}
  function onSwimStep() {
    if (!has('tides_of_fate')) return
    const s=state(), id='tides_of_fate', per=artifactRule(id,'tilesPerCharge'), cap=artifactRule(id,'maxCharges')
    const key=player.y*map[0].length+player.x
    if (s.tideTiles.length>=per*cap || s.tideTiles.includes(key)) return
    s.tideTiles.push(key)
    if (s.tideTiles.length%per!==0) return
    const oldAttack=s.tideAttack,oldDefense=s.tideDefense
    s.tideAttack=Math.min(cap,s.tideAttack+1);s.tideDefense=Math.min(cap,s.tideDefense+1)
    if (s.tideAttack!==oldAttack || s.tideDefense!==oldDefense)
      artifactAbilityMessage(id,'Tides of Fate gathers a charge for the next battles on land.','You feel a surge of power in the water!')
  }
  function onDryLand() {
    const tile=map[player.y]?.[player.x]
    return !!tile && !['water','river','frozenriver','lava'].includes(tile) && !isLakeIce(tile)
  }
  function tideDamageReady(defensive=false) {
    return has('tides_of_fate') && state()[defensive?'tideDefense':'tideAttack']>0 && onDryLand()
  }
  function spendTideDamage(defensive=false) {
    state()[defensive?'tideDefense':'tideAttack']--
    artifactAbilityMessage('tides_of_fate',defensive?'Tides of Fate softens the incoming hit!':'Tides of Fate empowers your hit!',
      defensive?'A mysterious power softens the impact!':'A mysterious power strengthens your hit!')
  }
  function tideDamage(damage,defensive=false) {
    if (!(damage>0) || !tideDamageReady(defensive)) return damage
    const result=Math.round(damage*(1+(defensive?-artifactRule('tides_of_fate','damageReduction'):artifactRule('tides_of_fate','damageBonus'))))
    spendTideDamage(defensive)
    return result
  }
  function gainXp(amount) {
    const id='destinys_chosen',cost=artifactRule(id,'xpCost')
    if (!has(id) || !(amount>0) || state().prophecyXp>=cost) return
    state().prophecyXp=Math.min(cost,state().prophecyXp+amount)
    if (state().prophecyXp===cost)
      artifactAbilityMessage(id,"Destiny's Chosen has a prophecy ready!",'You feel a mysterious power is ready!')
  }
  function prophecyTargets() {
    return PLAYER_MONSTER_STATUS_DEFS.filter(({key})=>player[key]>0 &&
      (key!=='confusionTurns' || !!player.confusionSourceId) &&
      (key!=='poisonTurns' || state().enemyPoison) &&
      (key!=='slowTurns' || !has('fleetfoot')))
  }
  function setEnemyPoison(value) {if (state()) state().enemyPoison=value}
  function isMarked(e) {
    return has('marked_by_fate') && state().markedByFate.includes(e.id)
  }
  function markedLootStrength(e, strength) {
    return isMarked(e) ? Math.round(strength*artifactRule('marked_by_fate','strengthMultiplier')) : strength
  }
  function markTargets() {
    return enemies.filter(e=>visible(e) && distance(e)<=artifactRule('marked_by_fate','radius') && !isMarked(e))
  }
  function activeItem(item) {
    const id=SpellScrolls.powerId(item)
    return SpellScrolls.trinketSource(item) && ['borrowed_luck','twist_of_fate','patient_fortune','destinys_chosen','marked_by_fate','wheel_of_fortune'].includes(id) &&
      artifactAbilityUsesButton(SpellScrolls.definition(item))
  }
  function canActivate(idx) {
    const item=player.inventory[idx], id=SpellScrolls.powerId(item)
    if (!activeItem(item) || !SpellScrolls.readySource(item) || player.hp<=0 || deathTransition || ArtifactWayfaring.rushRemaining() ||
      (isActuallySwimming() && !raceHas('swims')) || SpellScrolls.cooldownRemaining(item)) return false
    if (id==='wheel_of_fortune') {const pool=wheelOutcomes();return pool.good.length>0&&pool.bad.length>0}
    if (id==='marked_by_fate') return markTargets().length>0
    if (id==='borrowed_luck') return !state().borrowedLuck
    if (id==='twist_of_fate') return state().twist==='idle'
    if (id==='destinys_chosen') return (SpellScrolls.power(item) || state().prophecyXp===artifactRule(id,'xpCost')) && prophecyTargets().length>0
    return !state().patientArmed && state().patientFailures===artifactRule('patient_fortune','failures')
  }
  function activate(idx) {
    if (!canActivate(idx) || !canUseItemsWhileSwimming()) return false
    const item=player.inventory[idx],id=SpellScrolls.powerId(item)
    const wheelPool=id==='wheel_of_fortune'?wheelOutcomes():null
    if (wheelPool && (!wheelPool.good.length || !wheelPool.bad.length)) return false
    ensureReplayItemIds()
    const scope=recordReplayAction({type:'useItem',action:'omensPower',idx,replayId:item.replayId})
    try {
      SpellScrolls.consume(item)
      playLootSound('magic')
      if (id!=='destinys_chosen') ArtifactWayfaring.baselinePosition()
      clearAutoPath();pendingMove=null;bowAimTarget=null;toggleInv(false)
      if (id==='wheel_of_fortune') {
        spinWheel(wheelPool)
        SpellScrolls.startCooldown(id,item)
      } else if (id==='marked_by_fate') {
        const targets=markTargets(), target=targets.length===1?targets[0]:pick(targets)
        state().markedByFate.push(target.id)
        SpellScrolls.startCooldown(id,item)
        artifactAbilityMessage(id,`Marked by Fate marks the ${target.name}.`,'A mysterious sign appears.')
      } else if (id==='borrowed_luck') {
        SpellScrolls.startCooldown(id,item)
        state().borrowedLuck=artifactRule(id,'luckAttempts')+artifactRule(id,'unluckyAttempts')
        artifactAbilityMessage(id,'Borrowed Luck grants good fortune for 20 attack attempts!','Fortune smiles upon you!')
      } else if (id==='twist_of_fate') {
        SpellScrolls.startCooldown(id,item)
        state().twist=SpellScrolls.power(item) ? 'scrollArmed' : 'armed'
        artifactAbilityMessage(id,'Twist of Fate is armed!','You feel a mysterious power stir!')
      } else if (id==='destinys_chosen') {
        const targets=prophecyTargets(), selected=targets.length===1?targets[0]:pick(targets)
        if (!SpellScrolls.power(item)) state().prophecyXp=0
        clearPlayerMonsterStatus(selected.key)
        artifactAbilityMessage(id,`Destiny's Chosen removes ${selected.label}!`,`A mysterious power removes ${selected.label}!`)
        updateHud();render();runAnimationLoop();updateTooltip()
        if (SpellScrolls.power(item)) renderInventory()
        return true
      } else {
        state().patientFailures=0;state().patientArmed=true
        artifactAbilityMessage(id,'Patient Fortune prepares your next attack!','You feel a mysterious power stir!')
      }
      if (player.hp>0&&!deathTransition) consumeItemTurn()
      return true
    } finally {finishRecordedReplayAction(scope)}
  }
  // The returned modifier belongs to the whole attempt, even on the last
  // attempt of a phase. Never take another step for a retry or a critical roll.
  function luckStatus() {
    const remaining=state()?.borrowedLuck||0, debt=artifactRule('borrowed_luck','unluckyAttempts')
    return remaining>debt?{phase:'luck',remaining:remaining-debt,modifier:artifactRule('borrowed_luck','luckBonus')}:
      remaining>0?{phase:'unlucky',remaining,modifier:-artifactRule('borrowed_luck','unluckyPenalty')}:null
  }
  function wheelWeakness() {
    return state()?.wheelWeaknessUntil>turnCount?artifactRule('wheel_of_fortune','weaknessPenalty'):0
  }
  function tickWheel() {
    if (state().wheelWeaknessUntil && state().wheelWeaknessUntil<=turnCount) {
      state().wheelWeaknessUntil=0
      artifactAbilityMessage('wheel_of_fortune','The Wheel of Fortune weakness fades.','Your weakness fades.')
    }
  }
  // Match the native habitat, not merely the Z coordinate. A nearby spawn
  // never crosses the Tower/Labyrinth boundary, a wall or a stair landing.
  function wheelHabitat(x,y) {
    if (currentLevelKind()==='crypt2' || (currentZ===-1 && ['cryptfloor','cryptstairsdown','cryptrubble','crypt2floor','mausoleumstairsup','sarcophagus'].includes(map[y]?.[x]))) return 'crypt'
    if (currentLevelKind()==='chain' && TowerMaze.inRegion(currentZ,x,y)) return 'maze'
    if (currentZ>0 || (currentZ===0 && towerInterior(x,y))) return 'tower'
    return currentZ===0?'surface':currentDungeonPackageId()||'cave'
  }
  function wheelTemplates(habitat) {
    const ordinary=t=>t && t.rarity>0&&!t.ultraRare&&!t.adaptiveOnly&&(t.aggro??AGGRO_RANGE)>0&&
      !t.abilities?.includes('swimOnly')
    let candidates=ENEMY_TEMPLATES
    if (habitat==='tower') candidates=towerEncounterRoster(currentZ).map(n=>ENEMY_TEMPLATE_BY_NAME[n])
    else if (habitat==='maze') candidates=TowerMaze.wheelEncounterTemplates(currentZ)
    else if (habitat==='crypt') candidates=candidates.filter(t=>['Skeleton','Ghoul','Ghost','Vampire'].includes(t.name))
    else if (habitat==='cave') {
      const shallow=new Set(CAVE_SCENARIOS.flatMap(s=>s.surface.mobs.map(([name])=>name)))
      const ecosystem=WORLD_GEN_CONFIG.cavePopulation.ecosystem
      candidates=candidates.filter(t=>currentZ===-1?(shallow.has(t.name)||enemyBiomes(t).includes('cave')):
        ecosystem.allowedSpecies.includes(t.name)&&!ecosystem.excludedSpecies.includes(t.name))
    } else if (habitat==='dwarvenMines') {
      const cfg=minePackageConfig(),ec=cfg.encounters,index=dwarvenMinesFirstZ()-currentZ
      const names=index===0?[...ec.respiteSpecies,'Giant Spider']:[...(ec.deeperRespiteSpecies||[]),
        ...['early','middle','late'].flatMap((key,i)=>ec.groupWeights[index]?.[i]>0?ec.groups[key]:[])]
      // Xibal's ordinary mine spawn requires flooded terrain; the wheel
      // only places monsters on dry walkable ground.
      candidates=names.filter(name=>name!=='Xibal').map(name=>ENEMY_TEMPLATE_BY_NAME[name])
        .filter(t=>t&&(enemyDepthBiomeMinimum(t)===null||enemyDepthBiomeEligible(t,currentZ)))
    } else if (habitat!=='surface') candidates=dungeonEncounterTemplatesForDepth(habitat,currentZ,dungeonPackageConfig(habitat)?.encounters)
    else candidates=candidates.filter(surfaceSpawnEligible)
    return [...new Set(candidates)].filter(ordinary)
  }
  function wheelSummons() {
    if (playerInsideSanctuary()) return []
    const habitat=wheelHabitat(player.x,player.y)
    const source={x:player.x,y:player.y,level:currentZ,levelKind:currentLevelKind(),caveIndex:currentCave}
    const result=[]
    for (const template of wheelTemplates(habitat)) {
      const spots=summonAdjacentSpots(source,template,true).filter(p=> {
        const tile=map[p.y]?.[p.x]
        if (wheelHabitat(p.x,p.y)!==habitat || CAVE_TRANSITION_TILES.has(tile) ||
            !['grass','forest','hill','sand','snow','taiga','ancientForest','cavefloor','cavefloor2','cryptfloor','crypt2floor','marble'].includes(tile) ||
            Mining.blocksPathAt(p.x,p.y) || DungeonHazards.isCrusherTrigger(p.x,p.y) || occupied.has(keyXY(p.x,p.y)) ||
            enemies.some(e=>e.alive&&!e.nightDormant&&(e.level||0)===currentZ&&(!e.levelKind||e.levelKind===currentLevelKind())&&e.x===p.x&&e.y===p.y) ||
            groundItems.some(g=>onCurrentLevel(g)&&g.x===p.x&&g.y===p.y) ||
            (currentZ===0&&sanctuaryDistance(p.x,p.y)<=FLEE_DISTANCE) ||
            (habitat==='surface'&&!enemyBiomes(template).includes(tile))) return false
        // The constructor's exact initial combat stats, before any RNG or
        // mutation, must beat the player's existing four-stat comparison.
        return artifactStrongEnemy(summonedEnemyDraft(template,source,p))
      })
      if (spots.length) result.push({template,source,spots})
    }
    return result
  }
  function wheelOutcomes() {
    const good=[],bad=[]
    if (player.hp<playerMaxHp()) good.push('heal')
    if (!player.deathShieldReady) good.push('shield')
    if (!state().wheelLuck) good.push('luck')
    if (!wheelWeakness()) bad.push('weakness')
    if (!state().wheelUnlucky) bad.push('unlucky')
    const summons=wheelSummons()
    if (summons.length) bad.push('summon')
    return {good,bad,summons}
  }
  function spinWheel(pool) {
    const id='wheel_of_fortune'
    if (!pool.good.length || !pool.bad.length) return false
    const favorable=chance(0.5), outcome=pick(favorable?pool.good:pool.bad)
    let message
    if (outcome==='heal') message=`restores ${healPlayer(Math.ceil(playerMaxHp()*artifactRule(id,'healFraction')))} HP.`
    else if (outcome==='shield') {player.deathShieldReady=true;message='grants Death Shield.'}
    else if (outcome==='luck') {state().wheelLuck=artifactRule(id,'luckAttempts');message='grants Luck.'}
    else if (outcome==='unlucky') {state().wheelUnlucky=artifactRule(id,'unluckyAttempts');message='brings Unlucky.'}
    else if (outcome==='weakness') {state().wheelWeaknessUntil=turnCount+artifactRule(id,'weaknessTurns')+1;message='inflicts Weakness (−3 ATK, −3 DEF).'}
    else {
      const {template,source,spots}=pick(pool.summons)
      const enemy=createSummonedEnemy(template,source,pick(spots))
      enemy.summonedTurn=turnCount+1 // do not attack during the activation itself
      if (wheelHabitat(enemy.x,enemy.y)==='maze') enemy.towerMazeResident=true
      message=`summons a ${enemy.name}!`
    }
    artifactAbilityMessage(id,`Wheel of Fortune ${message}`,`Fate ${message}`,favorable?'good':'bad')
    return true
  }
  function beginAttempt() {
    const phase=luckStatus(),s=state(),id='wheel_of_fortune'
    const wheelLuck=s.wheelLuck>0,wheelUnlucky=s.wheelUnlucky>0
    if (!phase&&!wheelLuck&&!wheelUnlucky) return 0
    if (phase) s.borrowedLuck--
    if (wheelLuck) s.wheelLuck--
    if (wheelUnlucky) s.wheelUnlucky--
    return {modifier:(phase?.modifier||0)+(wheelLuck?artifactRule(id,'luckBonus'):0)-(wheelUnlucky?artifactRule(id,'unluckyPenalty'):0),
      borrowed:phase?.phase,wheelLuck,wheelUnlucky}
  }
  function finishAttempt(attempt) {
    if (!attempt) return
    const s=state(),remaining=s.borrowedLuck
    if (attempt.borrowed==='luck' && remaining===artifactRule('borrowed_luck','unluckyAttempts'))
      artifactAbilityMessage('borrowed_luck','Borrowed Luck turns to Unlucky. The debt is due.','Your good fortune turns sour.','bad')
    else if (attempt.borrowed==='unlucky' && remaining===0)
      artifactAbilityMessage('borrowed_luck','Your Borrowed Luck debt is paid.','Your ill fortune passes.')
    if (attempt.wheelLuck && !s.wheelLuck) artifactAbilityMessage('wheel_of_fortune','The Wheel of Fortune Luck fades.','Your good fortune fades.')
    if (attempt.wheelUnlucky && !s.wheelUnlucky) artifactAbilityMessage('wheel_of_fortune','The Wheel of Fortune Unlucky fades.','Your ill fortune fades.')
  }
  function adjustChance(base, attempt) {
    const modifier=typeof attempt==='number'?attempt:attempt?.modifier||0
    return modifier?Math.max(0,Math.min(1,base+modifier)):base
  }
  function syncSigns() {
    if (!state())return
    syncTemptingFate()
    syncCurseweaver()
    if (!ArtifactWayfaring.phantomPosition()) state().phantomTargets=[]
    const next=signs().map(s=>s.id)
    for(const id of next)if(!state().signals.includes(id)) {
      const message={premonition:['Premonition warns you of an unseen threat.','You feel a sudden unease.'],
        death_omen:['Death Omen manifests.','A strange skull appears.'],
        fortune_seeker:['Fortune Seeker manifests.','A strange sign appears.']}[id]
      artifactAbilityMessage(id,...message)
    }
    state().signals=next
  }
  function hasDirectionalSigns() {
    return state()?.signals.some(id=>id!=='premonition')
  }
  function drawSigns(now,px,py) {
    if (state()?.grimPact && player.hp>0) {
      ctx.save()
      ctx.strokeStyle='#a94d76';ctx.shadowColor='#772442';ctx.shadowBlur=6
      ctx.lineWidth=Math.max(2,TILE_PX*.07)
      ctx.beginPath();ctx.arc((px-camX+.5)*TILE_PX,(py-camY+.5)*TILE_PX,TILE_PX*.48,0,Math.PI*2);ctx.stroke()
      ctx.restore()
    }
    const marks=signs()
    if(!marks.length)return
    const directional=marks.filter(s=>s.id!=='premonition')
    const overlap=directional.length===2 && directional[0].dx===directional[1].dx && directional[0].dy===directional[1].dy
    // Draw above terrain darkness and canopies. This is purely cosmetic.
    const clamp=(n,max)=>Math.max(0,Math.min(Math.max(0,max-TILE_PX),n))
    const drawn=[]
    for(const sign of marks) {
      const warning=sign.id==='premonition', offset=overlap&&!warning?(sign.id==='death_omen'?-0.6:0.6):0
      let x=(px-camX+sign.dx*sign.distance-sign.dy*offset)*TILE_PX
      let y=(py-camY+sign.dy*sign.distance+sign.dx*offset)*TILE_PX
      if(!warning)y+=Math.sin(now/260)*TILE_PX*.16
      x=clamp(x,canvas.width);y=clamp(y,canvas.height)
      const free=(px,py)=>drawn.every(p=>Math.abs(p.x-px)>=TILE_PX*.8||Math.abs(p.y-py)>=TILE_PX*.8)
      if(!free(x,y)) {
        const alternate=DIRS8.map(([dx,dy])=>({x:clamp(x+dx*TILE_PX,canvas.width),y:clamp(y+dy*TILE_PX,canvas.height)}))
          .find(p=>free(p.x,p.y))
        if(alternate){x=alternate.x;y=alternate.y}
      }
      drawn.push({x,y})
      const visual=sign.id==='death_omen'?RENDER_STYLE.projectiles.deathBolt:RENDER_STYLE.groundItems.chest
      ctx.save()
      if(warning || !USE_TILE_IMAGES || !drawImageVisual(x,y,visual)) {
        ctx.font=`bold ${Math.max(12,Math.floor(TILE_PX*.8))}px Consolas, monospace`
        ctx.textAlign='center';ctx.textBaseline='middle'
        ctx.fillStyle=warning?'#ef9b76':visual.color
        ctx.shadowColor='#16101c';ctx.shadowBlur=4
        ctx.fillText(warning?'!':sign.id==='death_omen'?'☠':visual.glyph,x+TILE_PX/2,y+TILE_PX/2)
      }
      ctx.restore()
    }
  }
  function dreamTargets() {
    if(!has('prophetic_dreams') || currentZ===0 || state().dreamedZ.includes(currentZ))return null
    const surface=currentZ>0, terrain=surface?surfaceMap:map, seen=surface?discovered:undergroundDiscovered
    const size=ArtifactWayfaring.farsightSize()
    // Do not expose enclosed Tower rooms on the surface through a dream.
    const targets=ArtifactWayfaring.surveyTargets(terrain,seen,size,
      surface?null:ArtifactWayfaring.surveyComponent(map,player.x,player.y),surface?towerContains:null)
    return targets.length?{surface,terrain,seen,size,targets}:null
  }
  function canDream() {return !!dreamTargets()}
  function dreamRegion() {
    const v=state()?.vision
    return v && v.originZ===currentZ && v.originKind===currentLevelKind() && v.until>turnCount
      ? {...v,dream:true,z:v.originZ>0?0:v.originZ} : null
  }
  function dreamEnemies(v=dreamRegion()) {
    if(!v)return []
    return enemies.filter(e=>e.alive&&e.hp>0&&e.pendingAbility?.type!=='burrow'&&
      !ArtifactGeomancy.buried(e)&&!e.wallAmbushHidden&&
      (v.z===0?((e.level||0)===0&&(!e.levelKind||e.levelKind==='surface')&&!e.forestSpiritDormant&&!e.nightDormant):presentOnCurrentLevel(e))&&
      e.x>=v.x&&e.x<v.x+v.size&&e.y>=v.y&&e.y<v.y+v.size)
  }
  function dream() {
    const d=dreamTargets()
    if(!d)return false
    const index=pick(d.targets), w=d.terrain[0].length, x=index%w,y=Math.floor(index/w)
    for(let dy=0;dy<d.size;dy++)for(let dx=0;dx<d.size;dx++) {
      if(d.surface)d.seen[y+dy][x+dx]=true
      else markDiscovered(x+dx,y+dy)
    }
    if(d.surface){mapPreviewBase=null;minimapDirty=true}
    state().dreamedZ.push(currentZ)
    state().vision={originZ:currentZ,originKind:currentLevelKind(),x,y,size:d.size,until:turnCount+artifactRule('farsight','visionTurns')}
    artifactAbilityMessage('prophetic_dreams','Prophetic Dreams: you glimpse a distant place.','A vivid dream reveals a distant place.')
    return true
  }
  return {beginAction,ensureAction,endAction,pendingChainAction,proc,freshState,validate,beginWorldTurn,finishWorldTurn,divineIntervention,grimRescue,grimTarget,grimRemaining,grimEnemyKilled,clearGrimPact,defianceAfterHit,defianceBonus,tickDefiance,reflectionChance,reflect,enemyRooted,enemyCursePenalty,enemyMaxHp,enemyWeakenFraction,curseHarm,blessingBonus,tickBlessings,curseSource,curseweaverStacks,curseweaverStats,curseweaverDamage,wheelWeakness,tickWheel,wheelOutcomes,inventoryChanged,isMarked,markedLootStrength,resetTideSwim,onSwimStep,tideDamageReady,spendTideDamage,tideDamage,gainXp,prophecyTargets,setEnemyPoison,patientFailure,defenseRoll,playerMiss,stealCritical,playerCritical,temptingTier,temptingMf,temptingCrit,syncTemptingFate,activeItem,canActivate,activate,luckStatus,beginAttempt,finishAttempt,adjustChance,forgetEnemy,rollWithSecondChance,missed,takeForesight,cruelDestinyHit,weaponProcChance,concealmentSuccess,veilBonus,takeVeil,visible,pursuing,markPhantomTarget,clearPhantomTarget,signs,syncSigns,drawSigns,hasDirectionalSigns,canDream,dream,dreamRegion,dreamEnemies}
})()
