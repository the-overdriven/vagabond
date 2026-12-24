'use strict'

const PLAYER_MONSTER_STATUS_DEFS = [
  {key:'rootTurns',label:'rooting'}, {key:'gazeTurns',label:'petrification'},
  {key:'mummyCurseTurns',label:'the curse'}, {key:'confusionTurns',label:'confusion'},
  {key:'weakenTurns',label:'weakness'}, {key:'slowTurns',label:'slowness'},
  {key:'poisonTurns',label:'poison'}
]
const MUMMY_CURSE_RANGE = 4

function clearPlayerMonsterStatus(key) {
  player[key]=0
  if (key==='rootTurns') {player.rootFlavor=null;player.rootSourceId=null}
  if (key==='confusionTurns') player.confusionSourceId=null
  if (key==='poisonTurns') ArtifactOmens.setEnemyPoison(false)
}

// Shared absolute deadlines for player-inflicted immobilization. The activation
// turn is followed by the full configured number of affected world turns.
function applyEnemyImmobilization(enemy, type, duration) {
  const field = type==='root' ? 'omensRootUntil' : type==='petrify' ? 'geomancyPetrifiedUntil' : null
  if (!field || !enemy.alive || enemy.hp<=0) return false
  enemy[field]=Math.max(enemy[field]||0,turnCount+duration+1)
  cancelPreparedEnemyAbility(enemy)
  return true
}

function resolveMummyCurse(e) {
  if (ArtifactOmens.reflect(e,'mummyCurseTurns',4)) return false
  player.mummyCurseTurns = 4
  log(`The ${e.name} lays a curse upon you! (−2 ATK)`, 'bad')
  spawnDamageNumber(player.x, player.y, 'Cursed!', '#c7a5f6')
  return true
}

// Each status starts on the monster's action and ticks at the start of the
// following world turns. Absolute cooldown deadlines avoid animation races.
function applyEnemyContactStatuses(e) {
  if (!ArtifactWayfaring.rootImmune() && enemyHasAbility(e, 'root') && turnCount >= e.rootReadyTurn && chance(ROOT_CONFIG.hitChance ?? 0.25)) {
    const duration = ROOT_CONFIG.durationTurns ?? 3
    e.rootReadyTurn = turnCount + (ROOT_CONFIG.cooldownTurns ?? 5) + 1
    if (!ArtifactOmens.reflect(e,'rootTurns',duration) && !ArtifactCraftwork.resists('root')) {
      player.rootTurns = duration
      player.rootSourceId = e.id
      player.rootFlavor = ENEMY_TEMPLATE_BY_NAME[e.baseName || e.name]?.rootFlavor || 'generic'
      clearAutoPath()
      const messages = ROOT_CONFIG.flavors?.[player.rootFlavor] || ROOT_CONFIG.flavors?.generic
      log((messages?.applied || 'You are immobilized!').replace(/<enemy>/g,e.name), 'bad')
      spawnDamageNumber(player.x, player.y, 'Rooted!', '#a4cf70')
    }
  }
  if (enemyHasAbility(e, 'mummyCurse') && chance(0.25)) resolveMummyCurse(e)
}

// Silence suppresses supernatural actions before ability rolls or cooldowns.
// This includes Wail and Gaze, not merely the ordinary spell list.
function enemyMagicSilenced(e) {
  return (e.artifactSilencedUntilTurn || 0) > turnCount
}

function tryEnemyGazeOrWail(e) {
  if (enemyMagicSilenced(e)) return false
  if (ArtifactProfanum.cannotAct(e) || !e.alive || enemyIsPassive(e) || e.summonedTurn === turnCount ||
      playerHiddenFromEnemy(e) || playerInsideSanctuary() || enemyInsideSanctuary(e) ||
      !enemyHasSight(e)) return false
  const distance = Math.max(Math.abs(e.x - player.x), Math.abs(e.y - player.y))
  if (enemyHasAbility(e, 'petrifyingGaze') && distance <= 3 &&
      turnCount >= e.gazeReadyTurn && chance(0.25)) {
    WanderingTravellers.escortPlayerAttacked()
    noteNewAutoFightAttacker(e)
    e.gazeReadyTurn = turnCount + 6
    if (ArtifactOmens.reflect(e,'gazeTurns',3)) return true
    player.gazeTurns = 3
    interruptAutoPathFromEnemyAttack(e)
    log(`The ${e.name}'s petrifying gaze stiffens your limbs! (−3 SPD, −3 GRACE)`, 'bad')
    spawnDamageNumber(player.x, player.y, 'Petrified!', '#b8b8b8')
    return true
  }
  if (enemyHasAbility(e, 'wail') && distance <= 4 && turnCount >= e.wailReadyTurn && chance(0.25)) {
    WanderingTravellers.escortPlayerAttacked()
    noteNewAutoFightAttacker(e)
    e.wailReadyTurn = turnCount + 8
    if (ArtifactOmens.reflect(e,'confusionTurns',5)) return true
    player.confusionTurns = 5
    player.confusionSourceId = e.id
    interruptAutoPathFromEnemyAttack(e)
    log(`The ${e.name} unleashes a piercing wail! You are confused!`, 'bad')
    spawnDamageNumber(player.x, player.y, 'Confused!', '#dba3fa')
    return true
  }
  if (enemyHasAbility(e, 'mummyCurse') && distance > ATTACK_RANGE &&
      distance <= MUMMY_CURSE_RANGE && chance(0.25)) {
    WanderingTravellers.escortPlayerAttacked()
    noteNewAutoFightAttacker(e)
    resolveMummyCurse(e)
    return true
  }
  return false
}

function clearBansheeConfusion(e) {
  if (!e || player.confusionSourceId !== e.id || player.confusionTurns <= 0) return
  player.confusionTurns = 0
  player.confusionSourceId = null
  log(`The ${e.name}'s death clears your mind.`, 'good')
  spawnDamageNumber(player.x, player.y, 'Clear mind!', '#b9e6bc')
}

function clearDeadEnemyRoot(e) {
  if (!e || player.rootSourceId !== e.id || player.rootTurns <= 0) return
  const release = ROOT_CONFIG.flavors?.[player.rootFlavor]?.release ||
    ROOT_CONFIG.flavors?.generic?.release || 'You can move again.'
  player.rootTurns = 0
  player.rootSourceId = null
  player.rootFlavor = null
  log(release, 'good')
  spawnDamageNumber(player.x, player.y, 'Freed!', '#9fe3bf')
}

function tickMonsterStatuses() {
  for (const [key, message] of [
    ['rootTurns',ROOT_CONFIG.flavors?.[player.rootFlavor]?.release ||
      ROOT_CONFIG.flavors?.generic?.release || 'You can move again.'],
    ['gazeTurns','Your limbs regain their flexibility.'],
    ['mummyCurseTurns','The Mummy’s curse fades.'],
    ['confusionTurns','The Banshee’s wail fades from your mind.'],
    ['weakenTurns','The weakening spell fades.'],
    ['slowTurns','The slowing spell fades.']
  ]) if (player[key] > 0 && --player[key] === 0) {
    if (key === 'confusionTurns') player.confusionSourceId = null
    if (key === 'rootTurns') {player.rootFlavor=null;player.rootSourceId=null}
    log(message, 'good')
  }
}

function playerMovementConfused() {
  return player.confusionTurns>0 || Waterskins.unsteady()
}

function confusionDirection(dx, dy) {
  if (!playerMovementConfused()) return {dx, dy}
  const natural = player.confusionTurns > 0
  const intended = enemies.find(e => e.alive && presentOnCurrentLevel(e) &&
    e.x === player.x + dx && e.y === player.y + dy)
  if (intended) {
    // Drunkenness affects walking only. A rooted player can still swing.
    if (!natural || playerInsideSanctuary() || !enemyCanBeSeen(intended) ||
        ArtifactCraftwork.weaponAt(intended.x,intended.y)) return {dx, dy}
    const alternatives = enemies.filter(e => e !== intended && e.alive && e.hp > 0 &&
      presentOnCurrentLevel(e) && Math.max(Math.abs(e.x-player.x),Math.abs(e.y-player.y)) === 1 &&
      enemyCanBeSeen(e) && !enemyInvisibleActive(e) && undergroundTileVisible(e.x,e.y) &&
      !enemyIsPassive(e) && !ArtifactSpirits.isCommanded(e) && !ArtifactWayfaring.truce(e) &&
      !ArtifactCraftwork.weaponAt(e.x,e.y))
    if (!alternatives.length || !chance(0.40)) return {dx, dy}
    const other = alternatives.length === 1 ? alternatives[0] : pick(alternatives)
    stopAutoFight()
    clearAutoPath()
    log('Confusion turns your strike aside!', 'bad')
    spawnDamageNumber(player.x,player.y,'Confused!','#dba3fa')
    return {dx:other.x-player.x, dy:other.y-player.y}
  }
  if (player.rootTurns > 0 ||
      !chance(natural ? 0.40 : itemDefinition('waterskin').effect.drunkRedirectChance)) return {dx, dy}
  const choices = DIRS8.filter(([sx, sy]) => {
    if (sx === dx && sy === dy) return false
    const x = player.x + sx, y = player.y + sy
    return isWalkableForPlayer(x, y) && !grasslandTrees.has(keyXY(x,y)) &&
      !enemies.some(e => e.alive && presentOnCurrentLevel(e) && e.x === x && e.y === y) &&
      !(currentZ === 0 && npcs.some(n => n.x === x && n.y === y)) &&
      !isClosedDungeonDoorTile(map[y]?.[x]) && !isLockedDungeonDoorTile(map[y]?.[x])
  })
  if (!choices.length) return {dx,dy}
  const [nextDx,nextDy] = pick(choices)
  // The planned route is no longer valid after an involuntary side-step.
  clearAutoPath()
  log(natural?'You stumble in confusion!':'You stumble drunkenly!', 'bad')
  spawnDamageNumber(player.x, player.y, natural?'Confused!':'Drunk!', '#dba3fa')
  return {dx:nextDx,dy:nextDy}
}

function frenzyTargets() {
  if (playerInsideSanctuary()) return []
  return enemies.filter(e => e.alive && presentOnCurrentLevel(e) &&
    Math.max(Math.abs(e.x-player.x),Math.abs(e.y-player.y)) === 1)
}

async function performBerserkFrenzy() {
  const targets = frenzyTargets()
  if (!targets.length) return false
  const target = pick(targets)
  stopAutoFight()
  clearAutoPath()
  consecutiveWaitTurns = 0
  log(`Berserk rage overwhelms you! You lash out at the ${target.name}!`, 'bad')
  spawnDamageNumber(player.x, player.y, 'Frenzy!', '#f48a55')
  ArtifactProfanum.endPlayingDead()
  ArtifactProfanum.endDisguise()
  const invisibleAttack = playerHiddenFromEnemy(target), targetHp = target.hp
  const hit = await playerAttackEnemy(target,null,{forced:true})
  if (invisibleAttack && target.alive && hit) reactToInvisibleAttack(target,Math.max(0,targetHp-target.hp))
  enemyTurn(invisibleAttack && hit ? target : null)
  npcTurn()
  updateHud();render();runAnimationLoop();updateTooltip();flushPendingMove()
  return true
}

function tryBerserkFrenzy() {
  return player.berserkTurns > 0 && frenzyTargets().length > 0 && chance(0.25)
    ? performBerserkFrenzy() : false
}
