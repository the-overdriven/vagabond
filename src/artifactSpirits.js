/* Spirits: racial gifts, supernatural defenses and rites. Gameplay state is
   independent of presentation and uses the existing global level identity. */
const ArtifactSpirits = (() => {
  const has = id => playerHasArtifactAbility(id)
  const rite = 'last_rites'
  const blessings = ['atk','def','regen']
  const names = {atk:'Strength',def:'Protection',regen:'Regeneration'}
  function freshTimeShift() { return {remainingActions:0,remainingDebt:0,curseSourceId:null} }
  function freshState() { return {lastRitesBlessing:null,timeShift:freshTimeShift(),soulLink:null,command:null,vesselSerial:0,pendingRupture:null} }
  function timeShift() { return player.spirits.timeShift }
  function blocksEnemyActions() { return timeShift().remainingActions>0 }
  function debtOwed() { return timeShift().remainingDebt }
  function clearTimeShift() { player.spirits.timeShift=freshTimeShift() }
  function residualDebtSource() { return debtOwed()>0 ? timeShift().curseSourceId : null }
  function debtQualifies() {
    return debtOwed()>0 && !blocksEnemyActions() && !playerInsideSanctuary() && enemies.some(e=>
      e.alive && e.hp>0 && e.alarmed && !isCommanded(e) && !enemyIsPassive(e) && presentOnCurrentLevel(e) &&
      Math.max(Math.abs(e.x-player.x),Math.abs(e.y-player.y))<=effectiveAggroRange(e))
  }
  function feedback(message,popup,tone='info') {
    log(message,tone)
    if (!replayAnimationsDisabled && !replaySimulationMode)
      spawnDamageNumber(player.x,player.y,popup,'#B4D7FF',0,1050)
  }
  // Called only after a consumed world turn finishes; even the fifth action
  // retains its reaction protection until the resolver has fully returned.
  function finishStoppedAction() {
    if (!blocksEnemyActions() || player.hp<=0 || deathTransition) return
    if (--timeShift().remainingActions===0) {
      timeShift().remainingDebt=artifactRule('time_shift','debtPhases')
      feedback('Borrowed time demands its price.','Temporal Debt!','bad')
    }
  }
  function payDebtPhase() {
    if (!debtOwed()) return
    ArtifactOmens.curseHarm()
    if (--timeShift().remainingDebt===0) {
      timeShift().curseSourceId=null
      feedback('Time returns to its natural course.','Debt repaid!','good')
    }
  }
  function sacrificeCost(kind) {
    const fraction=artifactRule('soul_sacrifice','hpCosts')?.[kind]
    return fraction ? Math.ceil(playerMaxHp()*fraction) : 0
  }
  function sacrificeScrolls() {
    return player.inventory.filter(i=>sacrificeCost(i.kind)>0 && (i.count||0)>0)
  }
  function canPaySacrifice(item,scroll,context={}) {
    return commonReady(item) && item.abilityId==='soul_sacrifice' && player.inventory.includes(item) &&
      player.inventory.includes(scroll) && scroll.count>0 && sacrificeCost(scroll.kind)>0 &&
      player.hp>sacrificeCost(scroll.kind) && (scroll.kind!=='scrollOfFireball' || !playerInsideSanctuary()) &&
      (scroll.kind==='scrollOfFireball' && context.aiming || validateScrollEffect(scroll,context).valid)
  }
  function paySacrifice(kind) {
    const cost=sacrificeCost(kind)
    artifactLosePlayerHp(cost,{cost:true,voluntaryOffering:true})
    feedback(`You sacrifice ${cost} HP to unleash the scroll's magic without consuming it.`,'Sacrificed!','bad')
  }
  function performSacrifice(idx,option) {
    const item=player.inventory[idx],scroll=player.inventory.find(i=>i.replayId===option?.scrollReplayId)
    if (!option?.scrollReplayId || !canPaySacrifice(item,scroll,{aiming:true})) return false
    if (scroll.kind==='scrollOfFireball') return beginFireballTargeting(player.inventory.indexOf(scroll),item)
    const scope=recordReplayAction({type:'useItem',action:'spiritsPower',idx,replayId:item.replayId,option:{scrollReplayId:scroll.replayId}})
    try {
      ArtifactWayfaring.baselinePosition()
      clearAutoPath();pendingMove=null;bowAimTarget=null;toggleInv(false)
      paySacrifice(scroll.kind)
      AdaptivePlayerTrolling.onScrollUsed(scroll.kind)
      resolveScrollEffect(scroll,{source:'read',paymentMode:'hp'})
      ArtifactOmens.curseHarm()
      consumeItemTurn(null,true)
      return true
    } finally { finishRecordedReplayAction(scope) }
  }
  // Links are character state, not item state. Only committed HP loss reaches
  // this hook. The transfer never becomes an additional direct attack.
  const link = () => player.spirits.soulLink
  const playerEndpoint = 'player'
  const endpointId = actor => actor===player ? playerEndpoint : actor.id
  function endpoint(id) { return id===playerEndpoint ? player : enemies.find(e=>e.id===id && e.alive) }
  function linkRemaining() { return link() ? Math.max(0,Math.min(artifactRule('soul_link','duration'),link().until-turnCount)) : 0 }
  function linkTargets() { return enemies.filter(e=>!enemyIsPassive(e) && !enemyInvisibleActive(e) && ArtifactOmens.visible(e)) }
  function knownEndpoint(e) {
    return presentOnCurrentLevel(e) && !(enemyHasAbility(e,'invisibility') && e.invisibleUntilTurn>turnCount) && enemyCanBeSeen(e) && undergroundTileVisible(e.x,e.y) &&
      (currentZ!==0 || (e.x-player.x)**2+(e.y-player.y)**2<=UndergroundFov.RADIUS**2)
  }
  function validLink() {
    const l=link()
    return !!l && l.until>=turnCount && l.z===currentZ && l.levelKind===currentLevelKind() &&
      l.ids.every(id=>id===playerEndpoint || (endpoint(id) && presentOnCurrentLevel(endpoint(id))))
  }
  function clearLink(announce=true) {
    if (!link()) return
    player.spirits.soulLink=null
    if (announce) log('The spectral bond dissolves.','info')
  }
  function syncLink(endOfTurn=false) { if (link() && (!validLink() || (endOfTurn && link().until<=turnCount))) clearLink() }
  function forgetEnemy(e) {
    if (link()?.ids.includes(e.id)) clearLink()
    if (command()?.ghostId===e.id) {
      log(knownEndpoint(e) ? `Your commanded ${e.name} falls. The command ends.` :
        'Your commanded creature falls. The command ends.', 'bad')
      clearCommand(false)
    } else if (command()?.targetId===e.id) clearCommandTarget()
  }
  function residualLinkSource() { return validLink() && link().ids.includes(playerEndpoint) ? link().curseSourceId : null }
  // Fatal linked damage is settled at the synchronous action boundary, after
  // primary hit/kill callbacks. It may not be undone by ordinary healing.
  let pendingLinkDeath=false, pendingPlayerLoss=null
  function linkDeathPending() { return pendingLinkDeath }
  function clearLinkDeath() { pendingLinkDeath=false;pendingPlayerLoss=null }
  function eligibleDamage(target, context) {
    return !context.cost && !context.curse && !context.linked && !!link()?.ids.includes(endpointId(target))
  }
  function recordPlayerDamage(before, actual, context) {
    if (!eligibleDamage(player,context) || actual<=0) return
    // The existing fatal-damage resolver owns Death Shield, Castaway and
    // Grim Bargain. A rescue may leave real HP that must not be transferred.
    if (player.hp<=0) pendingPlayerLoss={before,context}
    else damageResolved(player,actual,context)
  }
  function resolveFatalPlayerLoss() {
    const event=pendingPlayerLoss;pendingPlayerLoss=null
    if (event) damageResolved(player,Math.max(0,event.before-player.hp),event.context)
  }
  function flushLinkDeath() {
    if (!pendingLinkDeath) return false
    pendingLinkDeath=false;player.hp=0;die(null,'soul link');return true
  }
  function damageResolved(target, actual, context={}) {
    if (actual<=0 || !eligibleDamage(target,context)) return
    syncLink()
    const l=link(), id=endpointId(target)
    if (!l || !l.ids.includes(id)) return
    const other=endpoint(l.ids.find(i=>i!==id))
    if (!other || other.hp<=0 || deathTransition) return
    const amount=Math.ceil(actual*artifactRule('soul_link','damageFraction'))
    if (other===player) {
      const before=player.hp
      artifactLosePlayerHp(amount,{linked:true})
      if (player.hp<=0) {
        absorbPlayerFatalDamage()
        if (player.hp<=0) pendingLinkDeath=true
      }
      const lost=Math.max(0,before-player.hp)
      if (lost>0) {
        spawnDamageNumber(player.x,player.y,`-${lost}`,'#B4D7FF')
        if (!l.harmAwarded) {l.harmAwarded=true;ArtifactOmens.curseHarm()}
      }
      checkPlayerHealthWarning()
    } else {
      if (enemyImmunityActive(other)) return
      const before=other.hp
      damageEnemyHp(other,amount,{linked:true})
      absorbEnemyFatalHit(other,!knownEndpoint(other))
      if (knownEndpoint(other) && enemyIsVisibleOnMainView(other))
        spawnDamageNumber(other.x,other.y,`-${Math.max(0,before-Math.max(0,other.hp))}`,'#B4D7FF')
      if (other.hp<=0) killEnemy(other,!!context.playerCredit,context.command?'command_link':'soul_link',
        0,null,{onKillPowers:context.onKillPowers})
      else {breakEnemyFear(other);triggerEnemyShellRetreat(other);if(context.playerCredit) alarmEnemy(other)}
    }
  }
  function drawLink(now) {
    if (!validLink()) return
    const [a,b]=link().ids.map(endpoint)
    // Never draw a line towards an unseen or invisible endpoint, or across
    // unexplored cells. The HUD still indicates the active duration.
    if (![a,b].every(e=>e===player || (!enemyInvisibleActive(e) && enemyIsVisibleOnMainView(e)))) return
    const points=UndergroundFov.traceLine(a.x,a.y,b.x,b.y)
    if (points.some(p=>!undergroundTileVisible(p.x,p.y))) return
    ctx.save();ctx.globalAlpha=.55+.18*Math.sin(now/220);ctx.strokeStyle='#B4D7FF';ctx.lineWidth=2
    ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo((a.x-camX+.5)*TILE_PX,(a.y-camY+.5)*TILE_PX)
    ctx.lineTo((b.x-camX+.5)*TILE_PX,(b.y-camY+.5)*TILE_PX);ctx.stroke();ctx.restore()
  }
  // Command uses the same global actor IDs and pathing as ordinary pursuit.
  const command = () => player.spirits.command
  const isGhost = e => (e?.baseName || e?.name)==='Ghost' || e?.artifactSoulGhost===true
  const commandEligible = e => Number.isInteger(e?.tier) && e.tier>=1 && e.tier<=artifactRule('command','maxEnemyTier')
  function commandPairs() {
    const targets=linkTargets().filter(e=>!enemyInsideSanctuary(e))
    return {targets,actors:targets.filter(commandEligible)}
  }
  function commandPairReason() {
    const {actors}=commandPairs()
    return !actors.length ? `Needs a visible tier 1–${artifactRule('command','maxEnemyTier')} enemy` : ''
  }
  function validCommand() {
    const c=command()
    const actor=c && endpoint(c.ghostId)
    return !!actor && actor.hp>0 && presentOnCurrentLevel(actor) && c.until>=turnCount && c.z===currentZ && c.levelKind===currentLevelKind()
  }
  function isCommanded(e) { return !!e && command()?.ghostId===e.id && validCommand() }
  function commandRemaining() { return validCommand()?Math.max(0,Math.min(artifactRule('command','duration'),command().until-turnCount)):0 }
  function clearCommand(announce=true) {
    if (!command()) return
    player.spirits.command=null
    if (announce) log('Your command fades.','info')
  }
  function clearCommandTarget() {
    const c=command()
    if (c) {c.targetId=null;c.engaged=false}
  }
  function syncCommand(endOfTurn=false) {
    const c=command()
    if (!c) return
    if (!validCommand() || (endOfTurn && c.until<=turnCount)) {clearCommand();return}
    if (c.targetId!==null) {
      const target=endpoint(c.targetId)
      if (!target || target.hp<=0 || !presentOnCurrentLevel(target) || enemyInsideSanctuary(target)) clearCommandTarget()
    }
  }
  function commandPlayerAggression(e) {
    if (!isCommanded(e)) return
    clearCommand(false)
    // Do not disclose a hidden controlled creature's identity or position.
    log('Your attack breaks the command.','bad')
    alarmEnemy(e)
  }
  function chooseCommandTarget(actor, candidates=commandPairs().targets) {
    const targets=candidates.filter(e=>e!==actor)
    return targets.length ? pick(targets) : null
  }
  function commandAttack(actor,target,shot=null,path=null) {
    const credit=isCommanded(actor)
    if (switchEnemyShooterMode(actor,shot?'ranged':'melee',!knownEndpoint(actor))) return
    revealEnemyInvisibility(actor,!knownEndpoint({...actor,invisibleUntilTurn:0}))
    if (!shot) exposeEnemyAfterMelee(actor)
    const visible=knownEndpoint(target), actorVisible=knownEndpoint(actor)
    const animateBoth=actorVisible && visible
    let impactDelay=0
    if (animateBoth && !replayAnimationsDisabled && !replaySimulationMode) {
      if (shot) {
        const presentation=queueEnemyAttackPresentation(RANGED_CONFIG.projectileAnimationMs,true)
        spawnProjectileAnim(path,shot.projectile,RANGED_CONFIG.projectileAnimationMs,presentation.delay)
        impactDelay=presentation.delay+RANGED_CONFIG.projectileAnimationMs
      } else {
        const presentation=beginEnemyAttackAnim(actor,target)
        impactDelay=presentation.delay+100
      }
    }
    if (shot) actor.shotsRemaining--
    const attacker = credit ? (actorVisible ? `Your commanded ${actor.name}` : 'Your commanded creature') :
      (actorVisible ? `The ${actor.name}` : 'An unseen foe')
    const defender = credit ? (visible ? `the ${target.name}` : 'an unseen foe') :
      (visible ? `your commanded ${target.name}` : 'your commanded creature')
    const report = text => {
      if (actorVisible || visible) log(`${attacker} ${text}`,credit?'info':'bad')
    }
    // Invisibility still protects the target against enemies without True Sight.
    const miss=Math.min(1,missChance(enemySpd(actor),enemySpd(target))*(shot?RANGED_CONFIG.dodgeMultiplier:1))
    if (chance(miss) || (enemyInvisibleActive(target) && !enemyHasAbility(actor,'trueSight') && chance(MONSTER_INVISIBILITY_MISS_CHANCE))) {
      if (shot && animateBoth) playLootSound('projectileMiss', impactDelay)
      report(`misses ${defender}.`)
      if (visible) spawnDamageNumber(target.x,target.y,'Miss!','#B4D7FF',impactDelay)
      return
    }
    // A commanded ethereal creature is vulnerable to mundane monster attacks.
    const weapon=isWeaponItem(actor.equipment)?actor.equipment:null
    if (enemyImmunityActive(target) || (enemyHasAbility(target,'ethereal') && !isCommanded(target) && !ArtifactCraftwork.isMagicalGear(weapon))) {
      report(`cannot harm ${defender}.`)
      if (visible) spawnDamageNumber(target.x,target.y,'Immune!','#B4D7FF',impactDelay)
      return
    }
    const glancing=!!equippedArmor(target.equipment) && chance(missChance(enemySpd(actor),enemySpd(target)))
    let damage=damageRoll(shot?shot.atk:enemyAtk(actor),enemyDef(target),shot?null:actor)
    const crit=chance(enemyCriticalHitChance(actor))
    if (glancing) damage=Math.floor(damage/3)
    else if (crit) damage=Math.round(damage*2)
    const lost=damageEnemyHp(target,damage,{playerCredit:credit,command:true})
    absorbEnemyFatalHit(target,!visible)
    report(lost > 0 ? `hits ${defender} for ${lost} damage.` : `hits ${defender} without dealing damage.`)
    const arrowHit = shot?.projectile === 'arrow' && visible && lost > 0
    const arrowDelay = arrowHit ? RANGED_CONFIG.projectileAnimationMs : 0
    if (visible && lost>0) {
      if (arrowHit) playLootSound('arrowHit', animateBoth ? impactDelay : arrowDelay)
      spawnDamageNumber(target.x,target.y,`-${lost}`,'#B4D7FF',impactDelay)
    }
    if (target.alive && target.hp<=0) killEnemy(target,credit,'command',animateBoth ? impactDelay : arrowDelay)
    else if (target.alive && lost>0) {breakEnemyFear(target);triggerEnemyShellRetreat(target)}
  }
  function commandTurn(e) {
    const c=command()
    if (!c || (e.id!==c.ghostId && (e.id!==c.targetId || !c.engaged))) return false
    syncCommand()
    if (command()!==c || (e.id!==c.ghostId && (e.id!==c.targetId || !c.engaged))) return false
    const actor=endpoint(c.ghostId), controlling=e===actor
    expireEnemyInvisibility(e,!knownEndpoint({...e,invisibleUntilTurn:0}))
    // Only the controlled actor's own phase acquires another target. Rendering,
    // validation and deaths never select targets or consume random numbers.
    if (controlling && c.targetId===null) {
      const next=chooseCommandTarget(actor)
      if (!next) return true
      c.targetId=next.id
    }
    const foe=controlling?endpoint(c.targetId):actor
    // A commanded creature never falls through to player-targeted AI, even if
    // it has no route or is temporarily disabled. The victim may fall back.
    if (enemyInsideSanctuary(e) || enemyInsideSanctuary(foe) || ArtifactWayfaring.truce(e) ||
        enemyShellRetreating(e) || ArtifactProfanum.sleeping(e) || e.wallAmbushHidden || e.wallAmbushNoActionTurn===turnCount || enemyIsPassive(e) ||
        ArtifactGeomancy.buried(foe) || foe.pendingAbility?.type==='burrow') return controlling
    if (e.fearTurns>0) {if (controlling) takeFearTurn(e);return controlling}
    if (!controlling && e.pendingAbility) return false
    const distance=Math.max(Math.abs(e.x-foe.x),Math.abs(e.y-foe.y))
    if (distance===ATTACK_RANGE && enemyHasSight(e,foe) && !ArtifactGeomancy.buried(foe) && !foe.wallAmbushHidden) {
      if (controlling) {c.engaged=true;wakeSleepingEnemy(foe)}
      commandAttack(e,foe)
      return true
    }
    const shot=shooterDefinition(e)
    const path=enemyIsShooter(e) && distance<=(shot.range||effectiveAggroRange(e)) &&
      enemyHasSight(e,foe) && !foe.wallAmbushHidden && !projectileTerrainBlocks(e,foe.x,foe.y) && clearProjectilePath(e,foe)
    if (path) {
      if (controlling) {c.engaged=true;wakeSleepingEnemy(foe)}
      commandAttack(e,foe,shot,path)
      return true
    }
    if (!controlling) return false
    if (ArtifactOmens.enemyRooted(e) || e.mimicStationary) return true
    if (tryEnemyVanish(e,foe)) return true
    enemyStepTowardPlayer(e,enemyFindStep(e,true,foe))
    return true
  }
  function drawCommand(now) {
    if (!validCommand()) return
    for (const [id,color] of [[command().ghostId,'#B4D7FF'],[command().targetId,'#dfad86']]) {
      const e=endpoint(id)
      if (!e || !knownEndpoint(e) || !enemyIsVisibleOnMainView(e)) continue
      ctx.save();ctx.strokeStyle=color;ctx.globalAlpha=.65+.2*Math.sin(now/220);ctx.lineWidth=2
      ctx.strokeRect((e.x-camX)*TILE_PX+2,(e.y-camY)*TILE_PX+2,TILE_PX-4,TILE_PX-4);ctx.restore()
    }
  }
  // Independent identity: replay IDs are assigned lazily and do not cover nested loot.
  const vessel = item => item?.kind==='artifact' && item.artifactSlot==='trinket' && item.abilityId==='soul_vessel'
  function vesselItems(inventory, stock, ground, actors) {
    return [...new Set([...(inventory||[]), ...(stock||[]), ...(ground||[]).flatMap(g=>[g,g.item,g.gear]),
      ...(actors||[]).flatMap(e=>[e.stolenItem,...(e.stolenExtraItems||[]),e.equipment])].filter(vessel))]
  }
  function allVessels() { return vesselItems(player.inventory,[...merchantStock,...npcs.flatMap(n=>n.traveller?n.stock:[])],groundItems,enemies) }
  function emptyVessel(id) { return {vesselId:id,state:'empty',soul:null,escapeTurnsRemaining:0,escapedEnemyId:null} }
  function initVessel(item) {
    // Permadeath reuses world items and ghosts; never reuse an outstanding ID.
    const high=allVessels().reduce((max,i)=>Math.max(max,i.soulVessel.vesselId),
      enemies.reduce((max,e)=>Math.max(max,e.soulVesselId||0),player.spirits.vesselSerial))
    player.spirits.vesselSerial=high+1
    item.soulVessel=emptyVessel(high+1)
  }
  const escapeInterval=()=>randInt(artifactRule('soul_vessel','escapeMin'),artifactRule('soul_vessel','escapeMax'))
  function vesselFeedback(item,known,hidden,popup,tone='good') {
    if (!player.inventory.includes(item)) return
    log(item.identified?known:hidden,tone)
    if (!replayAnimationsDisabled && !replaySimulationMode)
      spawnDamageNumber(player.x,player.y,item.identified?popup:
        (ARTIFACT_ABILITIES.abilities[item.abilityId]?.name||'Soul Vessel'),'#B4D7FF')
  }
  function captureSoul(enemy) {
    const template=enemyTemplateForSavedEnemy(enemy)
    if (template?.family!=='living' || !template.soulPower || enemy.summonedTurn!=null || enemy.artifactSoulGhost || enemy.soulVesselGhost) return false
    const item=player.inventory.find(i=>vessel(i)&&i.soulVessel.state==='empty')
    if (!item) return false
    const v=item.soulVessel
    v.soul={species:template.name,displayName:enemy.name,powerId:template.soulPower,
      originalStats:{maxHp:enemy.maxHp,atk:enemy.atk,def:enemy.def,spd:enemy.spd,grace:enemy.grace??template.grace??0}}
    v.state='contained';v.escapeTurnsRemaining=escapeInterval()
    vesselFeedback(item,knownEndpoint(enemy)?`Soul Vessel captures the soul of ${enemy.name}!`:'Soul Vessel captures a soul!','You sense a strange presence.','Soul captured!')
    return true
  }
  function tickVessels() {
    for (const item of player.inventory) {
      if (!vessel(item) || item.soulVessel.state!=='contained') continue
      const v=item.soulVessel
      if (v.escapeTurnsRemaining>0) v.escapeTurnsRemaining--
      if (v.escapeTurnsRemaining>0 || playerInsideSanctuary()) continue
      const template=ENEMY_TEMPLATE_BY_NAME.Ghost, spots=summonAdjacentSpots(player,template,true).filter(p=>
        (currentZ!==0 || sanctuaryDistance(p.x,p.y)>FLEE_DISTANCE) &&
        !['water','river','lava'].includes(map[p.y][p.x]) && !DungeonTraps.isTrigger(map[p.y][p.x]) &&
        !DungeonHazards.isCrusherTrigger(p.x,p.y))
      if (!spots.length) continue
      const ghost=createSummonedEnemy(template,{level:currentZ,levelKind:currentLevelKind(),caveIndex:currentCave},pick(spots),{
        ...halfSoulStats(v.soul.originalStats),name:'Ghost',soulVesselId:v.vesselId,quiet:true})
      v.state='escaped';v.escapedEnemyId=ghost.id
      vesselFeedback(item,'The imprisoned soul breaks free!','A hostile presence appears nearby.','Soul escaped!','bad')
      ArtifactOmens.curseHarm()
    }
  }
  function recoverSoul(enemy) {
    if (enemy.soulVesselId===null) return
    const item=allVessels().find(i=>i.soulVessel.vesselId===enemy.soulVesselId && i.soulVessel.state==='escaped' && i.soulVessel.escapedEnemyId===enemy.id)
    if (!item) return
    const v=item.soulVessel
    v.state='contained';v.escapedEnemyId=null;v.escapeTurnsRemaining=escapeInterval()
    vesselFeedback(item,'The soul returns to its vessel.','The strange presence returns.','Soul reclaimed!')
  }
  // Cooldowns use the character's existing absolute deadline store, with a
  // namespace disjoint from artifact IDs. No per-vessel reset is possible.
  const powerDefinition = id => artifactRule('soul_vessel','soulPowerDefinitions')?.[id]
  const powerId = item => vessel(item) && item.soulVessel.state==='contained' ? item.soulVessel.soul.powerId : null
  const soulCooldown = id => ArtifactWayfaring.cooldownRemaining(`soul:${id}`)
  // One deterministic specimen per completed power, no gameplay RNG and
  // no spawned donor. Ordinary capture still rolls its escape interval.
  function testSoulTemplates() {
    const represented=new Set()
    return ENEMY_TEMPLATES.filter(t=>powerDefinition(t.soulPower) && !represented.has(t.soulPower) && represented.add(t.soulPower))
  }
  function prepareTestSoul(item,template) {
    if (!vessel(item) || !item.godTestArtifact || !powerDefinition(template.soulPower)) throw Error('Invalid test soul')
    const v=item.soulVessel
    v.state='contained';v.escapeTurnsRemaining=artifactRule('soul_vessel','escapeMax')
    v.soul={species:template.name,displayName:template.name,powerId:template.soulPower,
      originalStats:{maxHp:template.hp,atk:template.atk,def:template.def,spd:template.spd,grace:template.grace??0}}
    item.name+=` (${powerDefinition(template.soulPower).name})`
  }
  function hasSoulPower(id) {
    return !!powerDefinition(id) && player.inventory.some(i=>powerId(i)===id)
  }
  function dist(a,b) { return Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y)) }
  function freeOfActors(x,y,except=null) {
    return !ArtifactCraftwork.weaponAt(x,y) && !Mimics.hiddenAt(x,y) && !enemies.some(e=>e!==except && e.alive && presentOnCurrentLevel(e) && e.x===x && e.y===y) &&
      !(currentZ===0 && npcs.some(n=>n.x===x && n.y===y))
  }
  function ordinaryFloor(x,y) {
    return isWalkable(x,y) && !grasslandTrees.has(keyXY(x,y)) && !Mining.blocksPathAt(x,y) && !isClosedDungeonDoorTile(map[y]?.[x]) && !isLockedDungeonDoorTile(map[y]?.[x])
  }
  function transitionTile(x,y) {
    const tile=map[y]?.[x]
    return CAVE_TRANSITION_TILES.has(tile) || /stairs|entrance|dwarvenlift|dwarvengate|dwarvenhole|maze.*gate/i.test(tile||'') ||
      ENEMY_TELEGRAPH_CONFIG.forbiddenLandingTiles.includes(tile)
  }
  function rushLine(target,id,def) {
    if (id==='charge' && player.rootTurns>0) return null
    if (id==='web_pull' && (ArtifactGeomancy.petrified(target)||ArtifactGeomancy.buried(target))) return null
    const clear=(x,y)=>ordinaryFloor(x,y) && !transitionTile(x,y) && freeOfActors(x,y,target) &&
      (id==='web_pull' ? (x===player.x&&y===player.y || enemyKnockbackTerrainOpen(target,x,y)) : true)
    return straightRushLine(player,target,def.minRange,def.range,clear,ordinaryFloor)
  }
  function soulTiles(item) {
    const id=powerId(item),def=powerDefinition(id)
    if (!def?.tileTarget || playerInsideSanctuary()) return []
    const options=[]
    if (id==='jump') {
      if (player.rootTurns>0) return options
      const pass=(x,y)=>!transitionTile(x,y) && !grasslandTrees.has(keyXY(x,y)) && !Mining.blocksPathAt(x,y) && jumpPathPassable(player,x,y) &&
        (ordinaryFloor(x,y) || (enemyTelegraphConfig('jump')?.crossableTiles||[]).includes(map[y]?.[x]))
      for (const [dx,dy] of DIRS8) for(let d=1;d<=def.range;d++) {
        const x=player.x+dx*d,y=player.y+dy*d
        if (!pass(x,y) || !enemyAbilityDiagonalCanPass(x-dx,y-dy,dx,dy,pass)) break
        if (d>=def.minRange && ordinaryFloor(x,y) && !transitionTile(x,y) && freeOfActors(x,y) && undergroundTileVisible(x,y)) options.push({x,y})
      }
    } else if (id==='rupture' && !player.spirits.pendingRupture) {
      for(let y=player.y-def.range;y<=player.y+def.range;y++) for(let x=player.x-def.range;x<=player.x+def.range;x++)
        if (ruptureLegalFloor(x,y) && undergroundTileVisible(x,y)) options.push({x,y})
    }
    return options
  }
  function clearRupture() {player.spirits.pendingRupture=null}
  function syncRupture() {
    const p=player.spirits.pendingRupture
    if(p && (p.z!==currentZ || p.levelKind!==currentLevelKind())) clearRupture()
  }
  function ruptureTiles() {
    const p=player.spirits.pendingRupture
    return p && p.z===currentZ && p.levelKind===currentLevelKind()?p.tiles:[]
  }
  function resolveRupture() {
    syncRupture()
    const p=player.spirits.pendingRupture
    if(!p || p.resolveAtTurn>turnCount) return
    clearRupture()
    resolveRuptureDamage(p.tiles,playerAtk()*powerDefinition('rupture').damageMultiplier)
  }
  function prepareRupture(tile,def) {
    const options=ruptureCandidateTiles(tile),tiles=[tile]
    for(let i=0;i<def.extraTiles && options.length;i++) tiles.push(options.splice(Math.floor(rng()*options.length),1)[0])
    player.spirits.pendingRupture={z:currentZ,levelKind:currentLevelKind(),tiles,resolveAtTurn:turnCount+2}
    feedback('The ground begins to crack.','Rupture!','good')
  }
  // Resolve the complete movement and single attack before advancing time.
  async function rushAttack(target,id,def,line) {
    const z=currentZ,kind=currentLevelKind()
    if(id==='charge') {
      feedback('You charge at your foe!','Charge!','good')
      const x=player.x,y=player.y
      for(let d=1;d<line.distance;d++) {
        const nx=x+line.sx*d,ny=y+line.sy*d
        if(!ordinaryFloor(nx,ny)||!freeOfActors(nx,ny)) break
        forcePlayerPosition(nx,ny)
        if(player.hp<=0||deathTransition||currentZ!==z||currentLevelKind()!==kind||player.x!==nx||player.y!==ny) return
        alarmGalleryShootersAt(nx,ny)
        Mimics.revealAdjacent()
        if(ArtifactProfanum.prone(player)) break
        if(player.hp<=0||deathTransition||currentZ!==z||currentLevelKind()!==kind||player.x!==nx||player.y!==ny) return
      }
      if(player.x!==x||player.y!==y) animateCameraToPlayer({x,y},{kind:'charge',duration:line.distance*CHARGE_STEP_MS})
    } else {
      feedback('You pull your foe closer!','Web Pull!','good')
      const fromX=target.x,fromY=target.y
      for(let d=1;d<line.distance;d++) {
        const x=target.x-line.sx,y=target.y-line.sy
        if(!enemyKnockbackTerrainOpen(target,x,y)||!freeOfActors(x,y,target)) break
        forceEnemyPosition(target,x,y)
        if(!target.alive||target.hp<=0||player.hp<=0||deathTransition||currentZ!==z||currentLevelKind()!==kind||!presentOnCurrentLevel(target)||target.x!==x||target.y!==y||Frostwalker.stranded(target)) return
      }
      if(target.x!==fromX||target.y!==fromY) beginEnemyMoveAnim(target,fromX,fromY)
    }
    if(!ArtifactProfanum.prone(player) && target.alive && target.hp>0 && presentOnCurrentLevel(target) && dist(player,target)===1 && player.hp>0 && !deathTransition) {
      await playerAttackEnemy(target,null,id==='charge'?{single:true,atkMultiplier:1+def.atkPerTile*(line.distance-1),dodgeMultiplier:.5,knockback:true}:{single:true})
      if(id==='web_pull' && target.alive && target.hp>0 && presentOnCurrentLevel(target) && !enemyImmunityActive(target)) applyEnemyImmobilization(target,'root',def.duration)
    }
  }
  function soulTargets(item) {
    const def=powerDefinition(powerId(item))
    if (!def?.range || def.tileTarget || playerInsideSanctuary()) return []
    return linkTargets().filter(e=>!isCommanded(e) && !enemyInsideSanctuary(e) &&
      dist(player,e)<=def.range && (!['charge','web_pull'].includes(powerId(item)) || rushLine(e,powerId(item),def)))
  }
  function soulPowerReady(idx) {
    const item=player.inventory[idx],id=powerId(item),def=powerDefinition(id)
    return commonReady(item) && !!def && !def.passive && !soulCooldown(id) &&
      (!def.range || (def.tileTarget?soulTiles(item):soulTargets(item)).length>0)
  }
  function useSoulPower(idx,option) {
    if (!soulPowerReady(idx)) return false
    const item=player.inventory[idx],id=powerId(item),def=powerDefinition(id)
    const tile=def.tileTarget?soulTiles(item).find(t=>t.x===option.x && t.y===option.y):null
    const target=def.range && !def.tileTarget ? soulTargets(item).find(e=>e.id===option.targetId) : null
    if (def.range && !target && !tile) return false
    ensureReplayItemIds()
    const scope=recordReplayAction({type:'useItem',action:'spiritsPower',idx,replayId:item.replayId,
      option:{vesselAction:'power',...(target?{targetId:target.id}:tile?{x:tile.x,y:tile.y}:{})}})
    try {
      ArtifactWayfaring.baselinePosition();clearAutoPath();pendingMove=null;bowAimTarget=null;toggleInv(false)
      ArtifactWayfaring.startCooldown(`soul:${id}`,def.cooldown)
      playLootSound('magic')
      if (id==='charge'||id==='web_pull') {
        const line=rushLine(target,id,def)
        return rushAttack(target,id,def,line).then(()=>{
          if(player.hp>0&&!deathTransition) consumeItemTurn()
          return true
        }).finally(()=>finishRecordedReplayAction(scope))
      }
      if (id==='jump') {
        feedback('You leap through the air!','Jump!','good')
        forcePlayerPosition(tile.x,tile.y)
        if(player.hp>0&&!deathTransition&&player.x===tile.x&&player.y===tile.y) {alarmGalleryShootersAt(tile.x,tile.y);Mimics.revealAdjacent()}
      } else if (id==='rupture') {
        prepareRupture(tile,def)
      } else if(id==='weaken') {
        target.spiritsWeakenUntil=Math.max(target.spiritsWeakenUntil||0,turnCount+def.duration+1)
        target.hp=Math.min(target.hp,ArtifactOmens.enemyMaxHp(target))
        log(`The ${target.name} weakens!`,'good')
        if(!replayAnimationsDisabled&&!replaySimulationMode) spawnDamageNumber(target.x,target.y,'Weakened!','#B4D7FF')
      } else if (id==='healing') {
        const healed=healPlayer(Math.ceil(playerMaxHp()*def.healFraction))
        const statuses=ArtifactOmens.prophecyTargets()
        const selected=statuses.length>1?pick(statuses):statuses[0]
        if (selected) clearPlayerMonsterStatus(selected.key)
        const message=selected?`The soul lends you its healing power and removes ${selected.label}.`:'The soul lends you its healing power.'
        if (healed>0) log(message,'good') // healPlayer already presents the HP popup
        else feedback(message,'Healing!','good')
      } else if (id==='invisibility') {
        player.invisibleTurns+=def.duration
        feedback('The soul wraps you in invisibility.','Invisible!','good')
      } else if (id==='venom') {
        applyPlayerVenomToEnemy(target)
      } else {
        const petrify=id==='petrifying_gaze'
        applyEnemyImmobilization(target,petrify?'petrify':'root',def.duration)
        log(petrify?`The ${target.name} turns to stone!`:`The ${target.name} is rooted!`,'good')
        if (!replayAnimationsDisabled && !replaySimulationMode)
          spawnDamageNumber(target.x,target.y,petrify?'Petrified!':'Rooted!','#B4D7FF')
      }
      if(player.hp>0&&!deathTransition) consumeItemTurn();return true
    } finally {if(id!=='charge'&&id!=='web_pull') finishRecordedReplayAction(scope)}
  }
  function vesselDescription(item) {
    if (!vessel(item) || !item.identified) return ''
    const v=item.soulVessel
    if (v.state==='empty') return 'Soul Vessel: empty.'
    if (v.state==='escaped') return 'Soul Vessel: soul escaped.'
    const def=powerDefinition(v.soul.powerId)
    return `Captured soul: ${v.soul.species}. Power: ${def?.name || v.soul.powerId.replaceAll('_',' ')}.${def?.cooldown?` Cooldown: ${soulCooldown(v.soul.powerId)} / ${def.cooldown} turns.`:''}`
  }
  function releaseVessel(idx) {
    const item=player.inventory[idx]
    if (!commonReady(item) || !vessel(item) || item.soulVessel.state==='empty') return false
    ensureReplayItemIds()
    const scope=recordReplayAction({type:'useItem',action:'spiritsPower',idx,replayId:item.replayId,option:{vesselAction:'release'}})
    try {
      ArtifactWayfaring.baselinePosition();clearAutoPath();pendingMove=null;bowAimTarget=null;toggleInv(false)
      const escaped=item.soulVessel.state==='escaped'
      if (escaped) {
        const ghost=enemies.find(e=>e.id===item.soulVessel.escapedEnemyId && e.soulVesselId===item.soulVessel.vesselId)
        if (ghost) ghost.soulVesselId=null // provenance remains, even without a bond
      }
      item.soulVessel=emptyVessel(item.soulVessel.vesselId)
      playLootSound('magic')
      feedback(escaped?'You sever the bond with the wandering spirit.':'You release the imprisoned soul.','Soul released!')
      consumeItemTurn();return true
    } finally { finishRecordedReplayAction(scope) }
  }
  function validateVessels(saved, inventory, world) {
    if (!Number.isSafeInteger(saved?.vesselSerial)||saved.vesselSerial<0) throw Error('Invalid vessel serial')
    const ids=new Set(), ghosts=new Set()
    for (const e of world.enemies||[]) {
      if (typeof e.soulVesselGhost!=='boolean' || (e.soulVesselGhost ? e.artifactSoulGhost||!isGhost(e)||(e.soulVesselId!==null && (!Number.isSafeInteger(e.soulVesselId)||e.soulVesselId<=0||ghosts.has(e.soulVesselId))) : e.soulVesselId!==null)) throw Error('Invalid vessel ghost')
      if (e.soulVesselGhost && e.soulVesselId!==null) ghosts.add(e.soulVesselId)
    }
    for (const item of vesselItems(inventory,[...(world.merchantStock||[]),...(world.npcs||[]).flatMap(n=>n.traveller?n.stock:[])],world.groundItems,world.enemies)) {
      const v=item.soulVessel, soul=v?.soul, stats=soul?.originalStats
      if (!v || !Number.isSafeInteger(v.vesselId)||v.vesselId<=0||ids.has(v.vesselId)||!['empty','contained','escaped'].includes(v.state)||
        !Number.isSafeInteger(v.escapeTurnsRemaining)||v.escapeTurnsRemaining<0||v.escapeTurnsRemaining>artifactRule('soul_vessel','escapeMax')||
        (v.state==='empty' ? soul!==null||v.escapeTurnsRemaining!==0 : !soul||ENEMY_TEMPLATE_BY_NAME[soul.species]?.soulPower!==soul.powerId||typeof soul.displayName!=='string'||!stats||!['maxHp','atk','def','spd','grace'].every(k=>Number.isFinite(stats[k])&&stats[k]>=0)||stats.maxHp<=0)||
        (v.state==='escaped' ? v.escapeTurnsRemaining!==0||!world.enemies.some(e=>e.soulVesselGhost&&e.soulVesselId===v.vesselId&&e.id===v.escapedEnemyId) : v.escapedEnemyId!==null)) throw Error('Invalid Soul Vessel state')
      ids.add(v.vesselId)
    }
  }
  function validate(saved, inventory, omens, world) {
    validateVessels(saved,inventory,world)
    const p=saved?.pendingRupture
    if (!Object.hasOwn(saved,'pendingRupture') || (p!==null && (!p || p.z!==world.currentZ || p.levelKind!==world.currentLevelKind ||
      p.resolveAtTurn!==world.turnCount+1 || !Array.isArray(p.tiles) || p.tiles.length<1 || p.tiles.length>3 ||
      p.tiles.some(t=>!Number.isSafeInteger(t.x)||!Number.isSafeInteger(t.y)||t.x<0||t.y<0||t.x>=world.mapWidth||t.y>=world.mapHeight||dist(t,p.tiles[0])>1) ||
      new Set(p.tiles.map(t=>keyXY(t.x,t.y))).size!==p.tiles.length))) throw Error('Invalid player Rupture state')
    const t=saved?.timeShift
    if (!t || !Number.isSafeInteger(t.remainingActions) || t.remainingActions<0 || t.remainingActions>artifactRule('time_shift','stoppedActions') ||
        !Number.isSafeInteger(t.remainingDebt) || t.remainingDebt<0 || t.remainingDebt>artifactRule('time_shift','debtPhases') ||
        (t.remainingActions>0 && t.remainingDebt>0) ||
        (t.remainingActions||t.remainingDebt ? !Number.isSafeInteger(t.curseSourceId)||t.curseSourceId<=0||t.curseSourceId>omens.curseSourceSerial : t.curseSourceId!==null))
      throw Error('Invalid Time Shift state')
    if (!saved || !Object.hasOwn(saved,'lastRitesBlessing') ||
        (saved.lastRitesBlessing !== null && (!blessings.includes(saved.lastRitesBlessing) ||
          !inventory?.some(i=>i.kind==='artifact' && i.artifactSlot==='trinket' && i.abilityId===rite))))
      throw new Error('Invalid Spirits state')
    const l=saved.soulLink
    if (!Object.hasOwn(saved,'soulLink') || (l!==null && (!l || !Array.isArray(l.ids) || l.ids.length!==2 ||
      l.ids[0]===l.ids[1] || !l.ids.every(id=>typeof id==='string' && (id===playerEndpoint || world.enemies?.some(e=>e.id===id && e.hp>0 && (e.level||0)===l.z && (!e.levelKind || e.levelKind===l.levelKind)))) ||
      l.z!==world.currentZ || l.levelKind!==world.currentLevelKind || !Number.isSafeInteger(l.until) || l.until<=world.turnCount || l.until>world.turnCount+artifactRule('soul_link','duration')+1 ||
      typeof l.harmAwarded!=='boolean' || (l.ids.includes(playerEndpoint) ? !Number.isSafeInteger(l.curseSourceId)||l.curseSourceId<=0||l.curseSourceId>omens.curseSourceSerial : l.curseSourceId!==null || l.harmAwarded))))
      throw Error('Invalid Soul Link state')
    const c=saved.command
    if (!Object.hasOwn(saved,'command') || (c!==null && (!c || typeof c.ghostId!=='string' || (c.targetId!==null && typeof c.targetId!=='string') ||
      c.ghostId===c.targetId || c.z!==world.currentZ || c.levelKind!==world.currentLevelKind ||
      !Number.isSafeInteger(c.until) || c.until<=world.turnCount || c.until>world.turnCount+artifactRule('command','duration')+1 ||
      typeof c.engaged!=='boolean' || (c.targetId===null && c.engaged) || ![c.ghostId,...(c.targetId===null?[]:[c.targetId])].every(id=>world.enemies?.some(e=>e.id===id && e.hp>0 && (e.level||0)===c.z && (!e.levelKind || e.levelKind===c.levelKind) && (id!==c.ghostId || commandEligible(e)))))))
      throw Error('Invalid Command state')
  }
  function racialMultiplier() { return has('ancestral_spirit') ? artifactRule('ancestral_spirit','racialMultiplier') : 1 }
  function hasExorcism() { return has('exorcism') }
  function etherealBlocksWeapon(enemy, weapon, useExorcism = true) {
    return enemyHasAbility(enemy,'ethereal') && !ArtifactCraftwork.isMagicalGear(weapon) && !(useExorcism && hasExorcism())
  }
  function merlingSwimming() { return player.race==='merling' && has('ancestral_spirit') && isActuallySwimming() }
  function swimDefense() { return merlingSwimming() ? artifactRule('ancestral_spirit','swimDefense') : 0 }
  function blessing() { return has(rite) ? player.spirits?.lastRitesBlessing || null : null }
  function lastRitesBonus(stat) {
    if (blessing()!==stat) return 0
    const base=stat==='atk'?playerAtk(true):playerDef(true)
    return Math.max(0,Math.floor(base*artifactRule(rite,'statFraction')))
  }
  function clearBlessing(announce=true) {
    if (!player.spirits?.lastRitesBlessing) return
    player.spirits.lastRitesBlessing=null
    if (announce) log('Your blessing fades.','info')
  }
  function inventoryChanged() {
    if (player.spirits?.lastRitesBlessing && !has(rite)) clearBlessing()
  }
  function tickRegeneration() {
    if (merlingSwimming() && turnCount%artifactRule('ancestral_spirit','swimRegenEvery')===0)
      ArtifactWayfaring.healRegeneration(1)
    if (blessing()==='regen' && turnCount%artifactRule(rite,'regenEvery')===0) healPlayer(1)
  }
  function activeItem(item) {
    const id=SpellScrolls.powerId(item)
    return SpellScrolls.trinketSource(item) && ['last_rites','time_shift','soul_sacrifice','soul_link','command','soul_vessel'].includes(id) && !!SpellScrolls.definition(item)
  }
  // The ordinary Forage action searches these same kinds. Do not generate
  // speculative loot: explorer bodies and all existing deadbody records are
  // reserved for progression, events or previous characters.
  function eligibleRemains() {
    const here=groundItems.filter(g=>g.x===player.x && g.y===player.y && onCurrentLevel(g))
    const target=here.find(g=>['dwarvenremains','ruinprop'].includes(g.kind)) || here.find(g=>g.kind==='skeleton')
    if (!target || target.looted || target.dungeonKey || target.adaptiveEventId || target.item || target.gear ||
        target.questItem || target.progressionKey || here.some(g=>['explorerremains','deadbody','playerremains','stolenloot','droppeditem'].includes(g.kind))) return null
    return target
  }
  function commonReady(item) {
    return activeItem(item) && SpellScrolls.readySource(item) && player.hp>0 && !deathTransition && !ArtifactWayfaring.rushRemaining() &&
      (!isActuallySwimming() || raceHas('swims'))
  }
  function canActivate(idx) {
    const item=player.inventory[idx]
    if (!commonReady(item)) return false
    const id=SpellScrolls.powerId(item)
    if (vessel(item)) return item.soulVessel.state!=='empty'
    if (id==='command') return !validCommand() && !SpellScrolls.cooldownRemaining(item) && commandPairs().actors.length>0
    if (id==='soul_link') return !validLink() && !SpellScrolls.cooldownRemaining(item) && linkTargets().length>=2
    if (id==='time_shift') return !blocksEnemyActions() && !debtOwed() && !SpellScrolls.cooldownRemaining(item)
    if (id==='soul_sacrifice') return sacrificeScrolls().some(s=>canPaySacrifice(item,s,{aiming:true}))
    return !!eligibleRemains()
  }
  function activate(idx,option) {
    if (!canUseItemsWhileSwimming()) return false
    const active=player.inventory[idx], id=SpellScrolls.powerId(active)
    if (vessel(active)) return option?.vesselAction==='power' ? useSoulPower(idx,option) : option?.vesselAction==='release' && releaseVessel(idx)
    if (id==='soul_sacrifice') return performSacrifice(idx,option)
    if (id==='command') {
      if (!canActivate(idx)) return false
      ensureReplayItemIds()
      const scope=recordReplayAction({type:'useItem',action:'spiritsPower',idx,replayId:active.replayId})
      try {
        const {targets,actors}=commandPairs(),actor=pick(actors),target=chooseCommandTarget(actor,targets)
        // ghostId is the existing serialized actor identifier, regardless of species.
        player.spirits.command={ghostId:actor.id,targetId:target?.id??null,z:currentZ,levelKind:currentLevelKind(),until:turnCount+artifactRule('command','duration')+1,engaged:false}
        cancelPreparedEnemyAbility(actor);actor.aware=false;actor.farPath=null
        wakeSleepingEnemy(actor)
        SpellScrolls.startCooldown('command',active)
        SpellScrolls.consume(active)
        playLootSound('magic')
        ArtifactWayfaring.baselinePosition();clearAutoPath();pendingMove=null;bowAimTarget=null;toggleInv(false)
        feedback('You bind a creature to your will.','Commanded!','good')
        consumeItemTurn();return true
      } finally {finishRecordedReplayAction(scope)}
    }
    if (id==='soul_link') {
      if (!canActivate(idx)) return false
      ensureReplayItemIds()
      const scope=recordReplayAction({type:'useItem',action:'spiritsPower',idx,replayId:active.replayId})
      try {
        const targets=linkTargets(), cursed=chance(artifactRule('soul_link','curseChance'))
        const first=pick(targets), second=cursed?player:pick(targets.filter(e=>e!==first))
        player.spirits.soulLink={ids:[endpointId(first),endpointId(second)],z:currentZ,levelKind:currentLevelKind(),
          until:turnCount+artifactRule('soul_link','duration')+1,curseSourceId:cursed?ArtifactOmens.curseSource(active):null,harmAwarded:false}
        SpellScrolls.startCooldown('soul_link',active)
        SpellScrolls.consume(active)
        playLootSound('magic')
        ArtifactWayfaring.baselinePosition();clearAutoPath();pendingMove=null;bowAimTarget=null;toggleInv(false)
        feedback(cursed?'A spectral bond ensnares your soul!':'A spectral bond binds two enemies.','Soul Link!',cursed?'bad':'good')
        consumeItemTurn();return true
      } finally {finishRecordedReplayAction(scope)}
    }
    if (id==='time_shift') {
      if (!canActivate(idx)) return false
      ensureReplayItemIds()
      const scope=recordReplayAction({type:'useItem',action:'spiritsPower',idx,replayId:active.replayId})
      try {
        SpellScrolls.startCooldown('time_shift',active)
        SpellScrolls.consume(active)
        playLootSound('magic')
        timeShift().remainingActions=artifactRule('time_shift','stoppedActions')
        timeShift().curseSourceId=ArtifactOmens.curseSource(active)
        clearAutoPath();pendingMove=null;bowAimTarget=null;toggleInv(false)
        feedback('Time stands still around you!','Time stops!','good')
        updateHud();render();runAnimationLoop();renderInventory();updateTooltip()
        return true
      } finally { finishRecordedReplayAction(scope) }
    }
    if (!canActivate(idx)) {
      if (activeItem(player.inventory[idx]) && player.inventory[idx].identified) log('You cannot perform the ritual here.','info')
      return false
    }
    const item=player.inventory[idx], target=eligibleRemains()
    ensureReplayItemIds()
    const scope=recordReplayAction({type:'useItem',action:'spiritsPower',idx,replayId:item.replayId})
    try {
      ArtifactWayfaring.baselinePosition()
      clearAutoPath();pendingMove=null;bowAimTarget=null;toggleInv(false)
      target.looted=true
      const result=pick(blessings)
      player.spirits.lastRitesBlessing=result
      playLootSound('magic')
      log(`You perform the last rites and receive a blessing of ${names[result].toLowerCase()}.`,'good')
      if (!replayAnimationsDisabled && !replaySimulationMode)
        spawnDamageNumber(player.x,player.y,`${names[result]}!`,'#B4D7FF',0,1050)
      consumeItemTurn()
      return true
    } finally { finishRecordedReplayAction(scope) }
  }
  return {freshState,validate,testSoulTemplates,prepareTestSoul,powerDefinition,powerId,soulCooldown,hasSoulPower,soulTargets,soulTiles,ruptureTiles,clearRupture,syncRupture,resolveRupture,soulPowerReady,vessel,initVessel,captureSoul,tickVessels,recoverSoul,vesselDescription,command,commandPairReason,validCommand,isCommanded,commandRemaining,syncCommand,clearCommand,commandPlayerAggression,commandTurn,drawCommand,link,linkRemaining,validLink,syncLink,clearLink,forgetEnemy,residualLinkSource,damageResolved,recordPlayerDamage,resolveFatalPlayerLoss,knownEndpoint,drawLink,linkDeathPending,clearLinkDeath,flushLinkDeath,racialMultiplier,hasExorcism,etherealBlocksWeapon,swimDefense,blessing,lastRitesBonus,clearBlessing,inventoryChanged,tickRegeneration,activeItem,canActivate,activate,blocksEnemyActions,debtOwed,clearTimeShift,residualDebtSource,debtQualifies,finishStoppedAction,payDebtPhase,timeShift,sacrificeCost,sacrificeScrolls,canPaySacrifice,paySacrifice}
})()
