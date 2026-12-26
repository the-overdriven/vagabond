'use strict'

// A read-only view of existing gameplay counters; never advances a turn or RNG.
function activePlayerStatuses() {
  if (player.hp <= 0) return []
  const statuses = []
  if (surfaceIsNight() || (currentZ === 4 && tower && worldIsNight())) {
    const detail = surfaceIsNight()
      ? 'Shorter sight, stronger forest concealment, lower Forage yields, more frequent forest ambushes and −1 SPD.'
      : 'Night shortens your view from the summit.'
    statuses.push({id:'night', icon:'☾', label:'Night', tone:'down',
      counter:`${DAY_CYCLE_TURNS - worldCycleTurn()}t until dawn`, detail})
  }
  if (ArtifactProfanum.prone(player)) statuses.push({id:'profanum-prone',icon:'↷',label:'Prone',tone:'down',
    counter:`${player.profanumProneActions} actions`,detail:'Move or wait to recover your footing.'})
  if (ArtifactProfanum.playingDead()) statuses.push({id:'profanum-playing-dead',icon:'\u21b7',label:'Playing Dead',tone:'up',
    counter:`${player.profanumPlayingDeadUntil-turnCount-1}t`,detail:'Wait to remain still. Another action or damage ends the trick; you cannot dodge.'})
  const disguise=ArtifactProfanum.disguise()
  if (disguise) statuses.push({id:'profanum-disguise',icon:'\u25c8',label:disguise.power==='impersonation'?'Impersonation':'Chameleon',tone:'up',
    counter:`${disguise.until-turnCount-1}t`,detail:`Disguised as ${ArtifactProfanum.formName(disguise)}. Attacking ends the disguise.`})
  const time=ArtifactSpirits.timeShift()
  if(time.remainingActions) statuses.push({id:'spirits-time-shift',icon:'⌛',label:'Time Shift',tone:'up',counter:`${time.remainingActions} actions`,detail:'Enemy actions are stopped; world turns continue.'})
  if(time.remainingDebt) statuses.push({id:'spirits-temporal-debt',icon:'⌛',label:'Temporal Debt',tone:'down',counter:`${time.remainingDebt} phases`,detail:'Extra enemy phases while threatened, even without the trinket.'})
  const link=ArtifactSpirits.link()
  if(ArtifactSpirits.validLink()) statuses.push({id:'spirits-soul-link',icon:'⛓',label:'Soul Link',tone:link.ids.includes('player')?'down':'up',counter:`${ArtifactSpirits.linkRemaining()}t`,detail:link.ids.includes('player')?'Your soul is bound to an enemy.':'Two enemy souls share HP loss.'})
  if(ArtifactSpirits.validCommand()) statuses.push({id:'spirits-command',icon:'\u2727',label:'Command',tone:'up',counter:`${ArtifactSpirits.commandRemaining()}t`,detail:ArtifactSpirits.command().targetId===null?'A creature is under your control, awaiting a target.':'A creature is pursuing another enemy.'})
  const rite = ArtifactSpirits.blessing()
  if (rite) statuses.push({id:'spirits-last-rites',icon:'✧',label:playerKnowsArtifactAbility('last_rites')?'Last Rites':'Blessing',tone:'up',
    counter:rite==='regen'?'Regeneration':`+${ArtifactSpirits.lastRitesBonus(rite)} ${rite.toUpperCase()}`,
    detail:playerKnowsArtifactAbility('last_rites')?'Blessing lasts until death, another ritual or loss of the last Last Rites trinket.':'A spiritual blessing remains active.'})
  const veil=ArtifactOmens.veilBonus()
  if (veil>0) {
    const known=playerKnowsArtifactAbility('fortunes_veil')
    statuses.push({id:'omens-veil',icon:'✧',label:known?"Fortune's Veil":'Magic',counter:known?`+${Math.round(veil*100)}%`:'',tone:'up',
      detail:known?'Stored damage bonus for your next surprise attack.':'A mysterious power is gathering.'})
  }
  const luck=ArtifactOmens.luckStatus()
  if (luck) statuses.push({id:'omens-luck',icon:'♣',label:luck.phase==='luck'?'Luck':'Unlucky',counter:`${luck.remaining} attempts`,tone:luck.phase==='luck'?'up':'down',
    detail:`Borrowed Luck: ${luck.modifier>0?'+':''}${Math.round(luck.modifier*100)} percentage points to your critical chance and enemy miss chance. Each direct attack attempt counts.`})
  if (ArtifactOmens.temptingTier()) {
    const known=playerKnowsArtifactAbility('tempting_fate')
    statuses.push({id:'omens-tempting',icon:'✧',label:known?'Tempting Fate':'Magic',counter:known?`+${ArtifactOmens.temptingMf()} MF · +${Math.round(ArtifactOmens.temptingCrit()*100)}% crit`:'',tone:'up',
      detail:known?'Extra magic find applies only to loot from your kills.':'A mysterious power responds to your condition.'})
  }
  const fate=player.omens
  if (fate.grimPact) {
    const known=playerKnowsArtifactAbility('grim_bargain')
    const target=enemies.find(e=>e.id===fate.grimPact.targetId)
    statuses.push({id:'omens-grim-pact',icon:'☠',label:known?'Grim Bargain':'Dark bond',counter:`${ArtifactOmens.grimRemaining()}t`,tone:'down',
      detail:known?`Your life is forfeit unless ${target?.name || 'the bound enemy'} dies before the pact ends.`:'A dark bond binds your life.'})
  }
  if (ArtifactOmens.defianceBonus()) {
    const known=playerKnowsArtifactAbility('defiance')
    statuses.push({id:'omens-defiance',icon:'✧',label:known?'Defiance':'Magic',counter:known?`+${ArtifactOmens.defianceBonus()} DEF · ${Math.min(artifactRule('defiance','duration'),fate.defianceUntil-turnCount)}t`:'',tone:'up',
      detail:known?'Temporary defense against further blows.':'A mysterious power is protecting you.'})
  }
  const blessings=[['ATK',ArtifactOmens.blessingBonus('atk')],['DEF',ArtifactOmens.blessingBonus('def')],['% crit',Math.round(ArtifactOmens.blessingBonus('crit')*100)]]
  if (blessings.some(([,n])=>n>0)) {
    const known=playerKnowsArtifactAbility('blessing_in_disguise')
    const counter=blessings.filter(([,n])=>n>0).map(([label,n])=>`+${n}${label.startsWith('%')?'':' '}${label}`).join(' · ')
    statuses.push({id:'omens-blessings',icon:'✧',label:known?'Blessing in Disguise':'Magic',counter:known?counter:'',tone:'up',
      detail:known?'Temporary curse blessings stack and expire independently.':'A mysterious power is strengthening you.'})
  }
  const curseStats=ArtifactOmens.curseweaverStats()
  if (curseStats) {
    const known=playerKnowsArtifactAbility('curseweaver')
    statuses.push({id:'omens-curseweaver',icon:'✧',label:known?'Curseweaver':'Magic',counter:known?`+${curseStats} ATK · +${curseStats} DEF · +${Math.round(ArtifactOmens.curseweaverDamage()*100)}% dmg`:'',tone:'up',
      detail:known?'Active curses and distinct harmful statuses increase combat stats and direct damage.':'A mysterious power is strengthening you.'})
  }
  for (const [key,label,modifier,tone] of [['wheelLuck','Luck',artifactRule('wheel_of_fortune','luckBonus'),'up'],
      ['wheelUnlucky','Unlucky',-artifactRule('wheel_of_fortune','unluckyPenalty'),'down']]) {
    if (fate[key]) statuses.push({id:`omens-${key}`,icon:'♣',label:`Wheel: ${label}`,counter:`${fate[key]} attempts`,tone,
      detail:`Wheel of Fortune: ${modifier>0?'+':''}${Math.round(modifier*100)} percentage points to your critical chance and enemy miss chance. Stacks with Borrowed Luck.`})
  }
  if (ArtifactOmens.wheelWeakness()) statuses.push({id:'omens-wheel-weakness',icon:'↓',label:'Wheel: Weakness',
    counter:`${fate.wheelWeaknessUntil-turnCount}t`,tone:'down',detail:`−${ArtifactOmens.wheelWeakness()} ATK and DEF.`})
  const scrollTwist=['scrollArmed','scrollStolen'].includes(fate.twist)
  if (scrollTwist || (['armed','stolen'].includes(fate.twist) && playerHasArtifactAbility('twist_of_fate'))) {
    const known=scrollTwist || playerKnowsArtifactAbility('twist_of_fate')
    const armed=['armed','scrollArmed'].includes(fate.twist)
    statuses.push({id:'omens-twist',icon:'✧',label:known?'Twist of Fate':'Magic',counter:known?(armed?'Armed':'Critical ready'):'',tone:'up',
      detail:known?(armed?'The next qualifying enemy critical is stolen.':'Your next eligible hit becomes critical.'):'A mysterious power is waiting.'})
  }
  if ((fate.patientFailures || fate.patientArmed) && playerHasArtifactAbility('patient_fortune')) {
    const known=playerKnowsArtifactAbility('patient_fortune')
    statuses.push({id:'omens-patient',icon:'✧',label:known?'Patient Fortune':'Magic',counter:known?(fate.patientArmed?'Armed':`${fate.patientFailures}/${artifactRule('patient_fortune','failures')}`):'',tone:'up',
      detail:known?'Combat failures prepare an attack that skips the ordinary miss roll.':'A mysterious power is gathering.'})
  }
  if ((fate.tideTiles.length || fate.tideAttack || fate.tideDefense) && playerHasArtifactAbility('tides_of_fate')) {
    const known=playerKnowsArtifactAbility('tides_of_fate')
    const progress=isActuallySwimming()?` · ${fate.tideTiles.length}/${artifactRule('tides_of_fate','tilesPerCharge')*artifactRule('tides_of_fate','maxCharges')} tiles`:''
    statuses.push({id:'omens-tides',icon:'≈',label:known?'Tides of Fate':'Magic',counter:known?`Hits ${fate.tideAttack} · Guards ${fate.tideDefense}${progress}`:'',tone:'up',
      detail:known?'Stored offensive and defensive charges are spent separately on damaging direct hits on dry land.':'A mysterious power is gathering.'})
  }
  if (fate.prophecyXp && playerHasArtifactAbility('destinys_chosen')) {
    const known=playerKnowsArtifactAbility('destinys_chosen'),cost=artifactRule('destinys_chosen','xpCost')
    statuses.push({id:'omens-prophecy',icon:'✧',label:known?"Destiny's Chosen":'Magic',counter:known?(fate.prophecyXp===cost?'Ready':`${fate.prophecyXp}/${cost} XP`):'',tone:'up',
      detail:known?'Use the prophecy to remove a random active enemy debuff without spending a turn.':'A mysterious power is gathering.'})
  }
  const madness=player.makersMadness
  if (madness?.stage==='awake' && madness.until>turnCount) {
    const known=playerKnowsArtifactAbility('makers_madness')
    statuses.push({id:'makers-madness',icon:'⚒',label:known?'Maker’s Madness':'Restlessness',
      counter:`${madness.until-turnCount}t`,tone:'up',
      detail:known?'Time remaining to begin forging at a Dwarven Workshop.':'A mysterious urge is stirring; it will pass when the countdown ends.'})
  } else if (madness?.stage==='workshop') {
    const known=playerKnowsArtifactAbility('makers_madness')
    statuses.push({id:'makers-madness',icon:'⚒',label:known?'Maker’s Madness':'Restlessness',
      counter:known?'Workshop':'',tone:'up',
      detail:known?'Forging has begun. The time limit no longer applies while you stay within reach of the Workshop.':'The urge remains active.'})
  }
  const rushSteps = ArtifactWayfaring.rushRemaining()
  if (rushSteps) statuses.push({id:'artifact-rush',icon:'➤',label:'Rush',counter:`${rushSteps} steps`,tone:'up',
    detail:'Rush: move using WASD, QEZC, D-pad or adjacent tiles. Press T, Enter or Escape, or tap your character to finish early.'})
  const terrain = playerTerrainEffects()
  const terrainChanges = {speed: terrain.speed, defense: terrain.defense}
  const effectiveTerrainChanges = playerEffectiveTerrainStatChanges()
  const terrainBonus = terrainModifierText(terrainChanges)
  if (terrainBonus) {
    const absorbedSpeed = terrainChanges.speed < 0 && effectiveTerrainChanges.speed === 0
    statuses.push({id:'terrain', icon:'⌁', label:`${terrainDisplayName(terrain.tile)} · ${terrainBonus}`,
      counter:'', tone: terrainChanges.speed * terrainChanges.defense < 0 ? 'mixed' :
        terrainChanges.speed > 0 || terrainChanges.defense > 0 ? 'up' : 'down',
      detail:`${terrainDisplayName(terrain.tile)} applies ${terrainBonus.replace(', ', ' and ')}. ` +
        (absorbedSpeed ? 'Your effective SPD is already at its minimum, so the penalty is currently absorbed. '
          : '') + 'Leaving this terrain removes the modifier.'})
  }
  if (['forest','ancientForest'].includes(terrain.tile) && Campfires.litAt(player.x,player.y))
    statuses.push({id:'firelight',icon:'♨',label:'Exposed by firelight',counter:'',tone:'down',
      detail:'The nearby fire lights this ground and prevents forest concealment.'})
  if (ArtifactWayfaring.coverAvailable()) {
    const concealedFrom = playerConcealedFromVisibleEnemies()
    const hidden = concealedFrom.length > 0
    statuses.push({id:'forest-cover', icon:'♣', label: hidden ? 'Concealed' : playerHasForestCover() ? 'Forest Cover' : 'Cover', counter:'', tone:'up',
      detail: hidden
        ? `Cover conceals you from ${concealedFrom.map(e => e.name).join(', ')}. It lasts until the enemy can detect you or you lose cover.`
        : 'Cover offers a chance to hide from unaware enemies at least two tiles away. It does not guarantee concealment against enemies that already noticed you or are adjacent.'})
  }
  if (playerHasArtifactAbility('forestwalker') && player.wayfaring.stealth.dodgeReady && (playerHasForestCover()||ArtifactWayfaring.forestGap()))
    statuses.push({id:'forest-dodge',icon:'♣',label:'Dodge ready',counter:'',tone:'up',detail:'Your next direct melee or projectile attack will miss while cover holds.'})
  if (playerHasArtifactAbility('one_with_the_wild') && ArtifactWayfaring.cooldownRemaining('one_with_the_wild'))
    statuses.push({id:'wild-truce',icon:'♣',label:'Truce broken',counter:`${ArtifactWayfaring.cooldownRemaining('one_with_the_wild')}t`,tone:'down',detail:'The wild has turned against you.'})
  const gas = DungeonHazards.activeGasStatus()
  if (gas) statuses.push({id:'gas',icon:'☠',label:'Poison gas',counter:`${gas.remainingTurns}t`,
    detail:`The chamber vents in ${gas.remainingTurns} turns. The emergency valve takes two turns; alternatively breach the exit with a weapon.`})
  const crusher = DungeonHazards.activeCrusherStatus()
  if (crusher) statuses.push({id:'crusher',icon:'⚠',label:'Moving walls',counter:`${crusher.geometry.jawStages.length-crusher.step}t`,
    detail:'Stone walls advance inward by one tile per action. Escape beyond the pressure-plate row before they meet.'})
  if (isDrowning()) statuses.push({id: 'drowning', icon: '≈', label: 'Drowning', counter: '',
    detail: 'Drowning: lose 5% of maximum HP (at least 1) each swimming step or wait. Reach shore to recover.'})
  if (ArtifactWayfaring.walkingOnWater()) {
    const known=playerKnowsArtifactAbility('water_walking')
    statuses.push({id:'water-walking',icon:'≈',label:known?'Water Walking':'Magic',counter:`${ArtifactWayfaring.waterRemaining()}t`,
      detail:'The remaining turns of walking on deep water. Reach land to renew the reserve.'})
  }
  const turns = n => `${n} turn${n === 1 ? '' : 's'}`
  if (player.freezing?.active) {
    const left = WORLD_GEN_CONFIG.environment.freezingDamageIntervalTurns - player.freezing.turns
    statuses.push({id: 'freezing', icon: '❄', label: 'Freezing', counter: `${left}t`,
      detail: `Freezing: −${WORLD_GEN_CONFIG.environment.freezingDamage} HP in ${turns(left)}. Ends when you leave cold terrain.`})
  }
  // Combine penalties only when both their stat and expiry match. Different
  // expiry times remain visible, without revealing an unidentified artifact.
  const penalties = new Map()
  for (const debuff of player.curseDebuffs) {
    if (debuff.turnsLeft <= 0) continue
    const key = `${debuff.stat}-${debuff.turnsLeft}`
    const entry = penalties.get(key)
    if (entry) entry.amt += debuff.amt
    else penalties.set(key, {...debuff})
  }
  for (const [key, debuff] of penalties) {
    const label = `${debuff.stat.toUpperCase()} ${debuff.amt}`
    statuses.push({id: `penalty-${key}`, icon: '↓', label, counter: `${debuff.turnsLeft}t`,
      detail: `${label}: temporary penalty, ${turns(debuff.turnsLeft)} remaining.`})
  }
  for (const [id, icon, label, counter, detail] of [
    ['root', '⛓', 'Rooted', player.rootTurns, 'Cannot move, but can attack or use items.'],
    ['gaze', '◈', 'Petrified', player.gazeTurns, 'Petrifying Gaze: −3 SPD and −3 GRACE.'],
    ['mummy-curse', '☾', 'Cursed', player.mummyCurseTurns, 'Mummy curse: −2 ATK.'],
    ['confused', '⁇', 'Confused', player.confusionTurns, player.confusionSourceId
      ? '40% chance to redirect a move or melee attack when a legal alternative is nearby. Kill the Banshee to end early.'
      : '40% chance to redirect a move or melee attack when a legal alternative is nearby. It fades over time.'],
    ['weaken', '↓', 'Weakened', player.weakenTurns, 'Maximum HP reduced by 10%.'],
    ['slow', '↓', 'Slowed', playerHasArtifactAbility('fleetfoot') ? 0 : player.slowTurns, 'SPD reduced by 10%.']
  ]) if (counter > 0) statuses.push({id,icon,label,counter:`${counter}t`,detail:`${detail} ${turns(counter)} remaining.`})
  if (Cabalist.playerCursed()) {
    statuses.push({id:'cabalist-curse', icon:'🕯', label:'Cursed', counter:'', tone:'down',
      detail:'Cabalist curse: standing in the crimson ritual square reduces your effective ATK by 90%. ' +
        'Leaving the square removes this status; the square persists until its Cabalist dies, flees, or recasts it. ' +
        'This is separate from Mummy Curse.'})
  }
  if (Waterskins.drunk()) statuses.push({id:'drunk',icon:'♧',label:'Drunk',counter:`${player.drunkTurns}t`,
    detail:`${Waterskins.courageous()?'+2 ATK; −15 percentage points melee and ranged accuracy.':'40% chance to redirect a walking attempt.'} ${turns(player.drunkTurns)} remaining.`})
  if (player.poisonTurns > 0) {
    statuses.push({id: 'poison', icon: '☠', label: 'Poisoned', counter: `${player.poisonTurns}t`,
      detail: `Poison: ${turns(player.poisonTurns)} remaining. Lose 1 HP each turn. A Healing Herb or Life Potion cures it.`})
  }
  if (player.witchWardTurns > 0) statuses.push({id:'witch-ward',icon:'◈',label:'Venom Ward',
    counter:`${player.witchWardTurns}t`,tone:'up',
    detail:`Prevents new poisoning and poisonous mushroom or gas damage, not existing poison; DEF −2. ${turns(player.witchWardTurns)} remaining.`})
  if (Campfires.warm()) statuses.push({id:'warmth',icon:'♨',label:'Warm',counter:'',tone:'up',
    detail:'The nearby fireplace protects against environmental freezing.'})
  if (player.berryRegenTurns > 0) {
    statuses.push({id: 'regen', icon: '✚', label: 'Regen', counter: `${player.berryRegenTurns}t`,
      detail: `Food recovery: ${Campfires.foodRemaining()} HP remaining; 1 HP every 5 turns, or up to ${Campfires.rate()} HP per turn while resting at a fire. Eating more extends the effect.`})
  }
  if (playerIsInvisible()) {
    statuses.push({id: 'invisible', icon: '◇', label: 'Invisible', counter: player.godMode ? '∞' : `${player.invisibleTurns}t`,
      detail: player.godMode ? 'Invisibility: active until god-mode invisibility is toggled off.'
        : `Invisibility: ${turns(player.invisibleTurns)} remaining. Enemies cannot normally detect you, but an enemy you hit might retaliate.`})
  }
  if (player.speedPotionTurns > 0) {
    statuses.push({id: 'speed', icon: 'ϟ', label: 'Speed', counter: `${player.speedPotionTurns}t`,
      detail: `Speed potion: ${turns(player.speedPotionTurns)} remaining.`})
  }
  if (player.deathShieldReady) statuses.push({id: 'death-shield', icon: '⛨', label: 'Death Shield', counter: '',
    detail: 'Death Shield ready: survive one fatal damage event at 1 HP. Further damage can kill you immediately.'})
  // Active powers still work on unidentified gear, but their names stay hidden.
  const knownArtifactPower = playerKnowsArtifactAbility
  if (knownArtifactPower('enrage') && playerHasArtifactAbility('enrage') &&
      player.hp < playerMaxHp() * 0.30)
    statuses.push({id:'artifact-enrage',icon:'⚔',label:'Enraged',counter:'',tone:'up',
      detail:'Enrage: melee attack power is 25% higher while below 30% maximum HP.'})
  if (knownArtifactPower('deadeye') && playerHasArtifactAbility('deadeye') && playerHeldPosition())
    statuses.push({id:'artifact-deadeye',icon:'◎',label:'Deadeye',counter:'',tone:'up',
      detail:'Deadeye ready: the next bow shot gains +15 percentage points to hit and deals 50% more damage.'})
  if (knownArtifactPower('bulwark_bravery') && playerHasArtifactAbility('bulwark_bravery') && player.artifactBraveryCharge)
    statuses.push({id:'artifact-bravery',icon:'⚔',label:'Bravery',counter:'',tone:'up',
      detail:'Bravery: the next successful melee hit deals 25% more damage.'})
  if (knownArtifactPower('alchemists_vest_hp') &&
      artifactEquippedInSlot('armor','alchemists_vest_hp') && player.artifactAlchemistTempHp > 0)
    statuses.push({id:'artifact-alchemist-vitality',icon:'✚',
      label:`Vitality · ${Math.min(player.artifactAlchemistTempHp,artifactAlchemistHpCap())} temporary HP`,
      counter:'',tone:'up',detail:'Absorbs ordinary incoming damage before normal HP; explicit HP costs bypass it. Removing the armor clears it.'})
  if (knownArtifactPower('alchemists_vest_guard') && artifactAlchemistGuardBonus() > 0)
    statuses.push({id:'artifact-alchemist-guard',icon:'⛨',
      label:`Guard · +${artifactAlchemistGuardBonus()} DEF`,
      counter:`${player.artifactAlchemistGuardHits}`,tone:'up',
      detail:'Defense from excess consumable healing, lasting for the remaining DEF-applicable hits. A stronger grant replaces it; lesser grants cannot extend it.'})
  if (knownArtifactPower('dancer') && artifactDancerActive())
    statuses.push({id:'artifact-dancer',icon:'◇',label:'Dancer · +20% DEF',
      counter:'',tone:'up',detail:'Moving prepares a defense worth 20% of pre-conditional DEF; move again to maintain it.'})
  if (knownArtifactPower('growing_malice') && artifactEquippedInSlot('weapon','growing_malice') &&
      player.artifactMaliceHits > 0)
    statuses.push({id:'artifact-growing-malice',icon:'⚔',label:`Growing Malice · +${Math.min(10,player.artifactMaliceHits*artifactRule('growing_malice','critPerHitPP'))}% crit`,
      counter:'',tone:'up',detail:'Additional landed strikes against the same living enemy build critical chance. A miss or target change resets it.'})
  if (knownArtifactPower('reaper') && artifactEquippedInSlot('weapon','reaper') && player.artifactReaperStored > 0)
    statuses.push({id:'artifact-reaper',icon:'⚔',label:`Reaper · +${player.artifactReaperStored} damage`,
      counter:'',tone:'up',detail:'Stored killing-blow overkill adds to your next landed strike against another enemy.'})
  const preparedPowers = [
    ['vengeful_precision', player.artifactVengefulPrecisionReady, 'Vengeful Precision ready', '⚔', '+8 percentage points critical chance for the next melee weapon strike, even if it misses.'],
    ['riposte', player.artifactRiposteReady, 'Riposte ready', '⚔', '+50% on next damaging melee hit.'],
    ['retribution', player.artifactRetributionStored > 0, `Retribution · ${player.artifactRetributionStored || 0} HP`, '⚔', 'Half of stored HP loss boosts the next damaging melee hit.'],
    ['blood_reservoir', player.artifactBloodReservoirStored > 0, `Blood Reservoir · ${Math.floor(player.artifactBloodReservoirStored || 0)}`, '◆', 'Stored damage boosts the next damaging melee hit.'],
    ['pain_eater', player.artifactPainEaterHits > 0, `Pain Eater · +${player.artifactPainEaterHits || 0}`, '⚔', 'Charged damage for the next attack action.'],
    ['rhythm_guard', player.artifactRhythmGuardReady, 'Rhythm Guard ready', '⛨', 'Halves the next incoming blow.'],
    ['bulwark_evasion', player.artifactEvasionPrepared, 'Evasion prepared', '◇', 'A 30% chance to dodge the next landed blow.'],
    ['sacred_aegis', turnCount >= (player.artifactSacredReadyTurn || 0), 'Sacred Aegis ready', '⛨', 'Absorbs the next eligible damaging hit.'],
    ['windwalker', player.wayfaring.windwalkerReady, 'Windwalker step ready', '◇', 'Your next movement can be a free step. Another turn-consuming action forfeits it.'],
    ['skirmisher', player.wayfaring.skirmisherReady, 'Skirmisher ready', '⚔', '+20 percentage points critical chance on your next bow shot.'],
    ['tidefang', player.wayfaring.tidefangReady, 'Tidefang ready', '⚔', '+20 percentage points critical chance on your next melee strike.'],
    ['elusive', player.artifactElusiveReady, 'Elusive step ready', '◇', 'Your next movement can be a free step. Another action forfeits it.'],
  ]
  for (const [id, ready, label, icon, detail] of preparedPowers)
    if (ready && knownArtifactPower(id) && playerHasArtifactAbility(id))
      statuses.push({id:'artifact-'+id,icon,label,counter:'',tone:'up',detail})
  if (knownArtifactPower('last_stand') && artifactLastStandActive())
    statuses.push({id:'artifact-last-stand',icon:'⛨',label:'Last Stand',
      counter:`${player.artifactLastStandUntilTurn-turnCount}t`,tone:'up',
      detail:'Incoming damage reduced by 50% while this protection lasts.'})
  if (knownArtifactPower('last_stand') && playerHasArtifactAbility('last_stand') &&
      !artifactLastStandActive() && turnCount < (player.artifactLastStandCooldownUntil || 0))
    statuses.push({id:'artifact-last-stand-cooldown',icon:'⛨',label:'Last Stand recharging',
      counter:`${player.artifactLastStandCooldownUntil-turnCount}t`,tone:'down',
      detail:'Last Stand cannot trigger again until its fifty-turn cooldown ends.'})
  const soulFed = artifactSoulFedStacks()
  if (soulFed) {
    const left = player.artifactSoulFedExpiries.reduce((earliest, expiry) =>
      expiry > turnCount ? Math.min(earliest,expiry) : earliest,Infinity) - turnCount
    const named = knownArtifactPower('soul_eater')
    statuses.push({id:'artifact-soul-fed',icon:'☾',label: named ? `Soul Fed · +${soulFed} ATK` : `Empowered · +${soulFed} ATK`,
      counter:`${left}t`,tone:'up',detail:named
        ? `Soul Fed grants +${soulFed} ATK. The next stack expires in ${turns(left)}; other stacks expire independently.`
        : `A spirit's fading power grants +${soulFed} ATK for a limited time.`})
  }
  if (knownArtifactPower('boneplate') && playerHasArtifactAbility('boneplate') && artifactBoneplateStacks())
    statuses.push({id:'artifact-boneplate',icon:'▣',label:`Boneplate +${artifactBoneplateStacks()} DEF`,
      counter:'',tone:'up',detail:'Each stack expires independently five turns after its source dies.'})
  if (knownArtifactPower('sacred_aegis') && playerHasArtifactAbility('sacred_aegis') &&
      turnCount < (player.artifactSacredReadyTurn || 0))
    statuses.push({id:'artifact-aegis-cooldown',icon:'⛨',label:'Sacred Aegis recharging',
      counter:`${player.artifactSacredReadyTurn-turnCount}t`,tone:'down',
      detail:'Sacred Aegis cannot absorb another hit until its ten-turn recharge completes.'})
  for (const [id, label, icon, duration, detail] of [
    ['stone-skin', 'Stone Skin', '▣', player.stoneSkinTurns, `+${player.stoneSkinBonus} DEF, −3 GRACE`],
    ['berserk', 'Berserk', '⚔', player.berserkTurns, `+${player.berserkBonus} ATK, −3 DEF, −2 GRACE; 25% chance per turn to attack a random adjacent enemy instead of acting`]
  ]) if (duration > 0) statuses.push({id, icon, label, counter: `${duration}t`,
    detail: `${label}: ${detail}; ${turns(duration)} remaining.`})
  return statuses
}

const playerStatusRoot = document.getElementById('playerStatuses')
const playerStatusList = document.getElementById('playerStatusList')
const playerStatusDetail = document.getElementById('playerStatusDetail')
let inspectedPlayerStatus = null
let pinnedPlayerStatus = null
let playerStatusSignature = null
let playerStatusLayoutFrame = 0

function positionPlayerStatusesOverCanvas() {
  const stage = playerStatusRoot.parentElement
  const canvas = stage?.querySelector('canvas#game')
  if (!stage || !canvas) return
  const stageRect = stage.getBoundingClientRect()
  const canvasRect = canvas.getBoundingClientRect()
  if (!stageRect.width || !stageRect.height || !canvasRect.width || !canvasRect.height) return

  // Absolute children of #stage are positioned from its padding box. Anchor the
  // status strip to the live CSS canvas rectangle rather than cached buffer/CSS
  // variables, so it stays over the map even between a browser resize and the
  // next camera-size calculation. If the canvas overfills the clipped stage, the
  // ordinary 8px visible-stage inset is already inside the rendered map.
  const originLeft = stageRect.left + stage.clientLeft
  const originTop = stageRect.top + stage.clientTop
  const visibleRight = originLeft + stage.clientWidth
  const visibleBottom = originTop + stage.clientHeight
  const left = Math.max(8, canvasRect.left - originLeft + 8)
  const right = Math.max(8, visibleRight - canvasRect.right + 8)
  const bottom = Math.max(8, visibleBottom - canvasRect.bottom + 8)
  playerStatusRoot.style.left = `${left}px`
  playerStatusRoot.style.right = `${right}px`
  playerStatusRoot.style.bottom = `${bottom}px`
}

function schedulePlayerStatusLayout() {
  if (playerStatusLayoutFrame) return
  playerStatusLayoutFrame = requestAnimationFrame(() => {
    playerStatusLayoutFrame = 0
    positionPlayerStatusesOverCanvas()
  })
}

window.addEventListener('resize', schedulePlayerStatusLayout)
if (typeof ResizeObserver !== 'undefined') {
  const statusLayoutObserver = new ResizeObserver(schedulePlayerStatusLayout)
  statusLayoutObserver.observe(playerStatusRoot.parentElement)
  const statusCanvas = document.getElementById('game')
  if (statusCanvas) statusLayoutObserver.observe(statusCanvas)
}

function inspectPlayerStatus(id) {
  inspectedPlayerStatus = id
  const button = Array.from(playerStatusList.children).find(el => el.dataset.status === id)
  playerStatusDetail.hidden = !button
  playerStatusDetail.textContent = button?.dataset.detail || ''
  for (const el of playerStatusList.children) {
    el.setAttribute('aria-expanded', String(el === button))
  }
}

function updatePlayerStatuses() {
  schedulePlayerStatusLayout()
  const statuses = activePlayerStatuses()
  const signature = JSON.stringify(statuses)
  if (signature === playerStatusSignature) return
  playerStatusSignature = signature
  const ids = new Set(statuses.map(status => status.id))
  for (const button of Array.from(playerStatusList.children)) {
    if (!ids.has(button.dataset.status)) button.remove()
  }
  statuses.forEach((status, index) => {
    let button = Array.from(playerStatusList.children).find(el => el.dataset.status === status.id)
    if (!button) {
      button = document.createElement('button')
      button.type = 'button'
      button.className = 'player-status'
      button.dataset.status = status.id
      button.setAttribute('aria-controls', 'playerStatusDetail')
      const icon = document.createElement('span')
      icon.className = 'player-status-icon'
      icon.setAttribute('aria-hidden', 'true')
      const label = document.createElement('span')
      button.append(icon, label)
    }
    button.children[0].textContent = status.icon
    button.dataset.tone = status.tone || ''
    const text = status.counter ? `${status.label} · ${status.counter}` : status.label
    if (button.children[1].textContent !== text) button.children[1].textContent = text
    button.dataset.detail = status.detail
    button.setAttribute('aria-label', status.detail)
    if (playerStatusList.children[index] !== button) {
      playerStatusList.insertBefore(button, playerStatusList.children[index] || null)
    }
  })
  playerStatusRoot.hidden = !statuses.length
  if (!ids.has(pinnedPlayerStatus)) pinnedPlayerStatus = null
  inspectPlayerStatus(ids.has(inspectedPlayerStatus) ? inspectedPlayerStatus : null)
}

playerStatusList.addEventListener('pointerover', event => {
  if (event.pointerType !== 'mouse' || pinnedPlayerStatus) return
  const button = event.target.closest('button')
  if (button) inspectPlayerStatus(button.dataset.status)
})
playerStatusRoot.addEventListener('pointerleave', () => {
  if (!pinnedPlayerStatus) inspectPlayerStatus(null)
})
playerStatusList.addEventListener('focusin', event => inspectPlayerStatus(event.target.dataset.status))
playerStatusList.addEventListener('focusout', () => {
  if (!pinnedPlayerStatus) inspectPlayerStatus(null)
})
playerStatusList.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (!button) return
  pinnedPlayerStatus = pinnedPlayerStatus === button.dataset.status ? null : button.dataset.status
  inspectPlayerStatus(pinnedPlayerStatus)
  event.stopPropagation()
})
playerStatusRoot.addEventListener('keydown', event => {
  // Space activates the focused badge, rather than inspecting the terrain.
  if (event.key === ' ' || event.key === 'Enter') event.stopPropagation()
  if (event.key === 'Escape') {
    pinnedPlayerStatus = null
    inspectPlayerStatus(null)
    if (resetCameraBrowse()) render(undefined, null, false)
    event.stopPropagation()
  }
})
document.addEventListener('pointerdown', event => {
  if (!playerStatusRoot.contains(event.target)) {
    pinnedPlayerStatus = null
    inspectPlayerStatus(null)
  }
})
