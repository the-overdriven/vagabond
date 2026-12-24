// Cabalist is a humanoid-only prefix ability. Its curse belongs to the caster,
// covers a fixed square on one floor, and ends when that caster dies or flees.
const Cabalist = (() => {
  const DEFAULT_COOLDOWN = 10
  const DEFAULT_AREA_SIZE = 5
  const DEFAULT_ATK_MULTIPLIER = 0.1
  const RUNES = ['ᚱ','ᛉ','ᛟ','ᛏ','ᛒ','ᛞ','ᚨ','ᚦ','ᛇ','ᛖ','ᛚ','ᛜ','ᛗ','ᛋ','ᚹ','✶','◈','✦','◇','△','▽','▣']

  function cooldownTurns() {
    return CABALIST_CONFIG.cooldownTurns ?? DEFAULT_COOLDOWN
  }

  function areaSize() {
    return CABALIST_CONFIG.areaSize ?? DEFAULT_AREA_SIZE
  }

  function halfArea() {
    return Math.floor(areaSize() / 2)
  }

  function curseAtkMultiplier() {
    return CABALIST_CONFIG.atkMultiplier ?? DEFAULT_ATK_MULTIPLIER
  }

  function isFleeing(e) {
    return enemyIsFleeing(e) || (e.rareFleeTurns || 0) > 0 || (e.fearTurns || 0) > 0 ||
      e.fleeingHoly === true
  }

  function activeCurses() {
    const out = []
    for (const owner of enemies) if (owner.alive && owner.hp > 0 && owner.cabalistCurse && !isFleeing(owner))
      out.push({owner, curse:owner.cabalistCurse})
    return out
  }

  function hasActiveCurse(e) {
    return !!e && e.alive !== false && !!e.cabalistCurse && !isFleeing(e)
  }

  function curseOnCurrentFloor() {
    return activeCurses().find(({curse}) =>
      curse.z === currentZ && curse.levelKind === currentLevelKind()) || null
  }

  function curseCovers(curse, x, y) {
    const half = halfArea()
    return Math.abs(x - curse.x) <= half && Math.abs(y - curse.y) <= half
  }

  function playerCursed() {
    return activeCurses().some(({curse}) => curse.z === currentZ &&
      curse.levelKind === currentLevelKind() && curseCovers(curse, player.x, player.y))
  }

  function atkMultiplier() {
    return playerCursed() ? curseAtkMultiplier() : 1
  }

  function update() {
    for (const e of enemies) {
      if (e.cabalistCurse && (!e.alive || e.hp <= 0 || isFleeing(e))) e.cabalistCurse = null
    }
  }

  function onEnemyDeath(e) {
    if (!e?.cabalistCurse) return false
    e.cabalistCurse = null
    return true
  }

  // The caller invokes this from the Cabalist's ordinary in-aggro action, after
  // acquisition. True means the cast consumed that action.
  function tryCast(e) {
    if (!enemyHasAbility(e, 'cabalist') || !e.alive || e.hp <= 0 || enemyIsPassive(e) ||
        ArtifactProfanum.cannotAct(e) || enemyMagicSilenced(e) || isFleeing(e) ||
        playerHiddenFromEnemy(e) || playerInsideSanctuary() || enemyInsideSanctuary(e) ||
        !playerHeldPosition()) return false
    if (turnCount < (e.cabalistReadyTurn || 0)) return false
    const distance = Math.max(Math.abs(e.x - player.x), Math.abs(e.y - player.y))
    if (distance <= ATTACK_RANGE || distance > effectiveAggroRange(e) || !enemyHasSight(e)) return false
    if (forestCached(e) && forestHideChance(e, distance) > 0) return false
    const here = curseOnCurrentFloor()
    if (here && (here.owner !== e || curseCovers(here.curse, player.x, player.y))) return false
    const movingCurse = !!e.cabalistCurse
    e.cabalistCurse = {x:player.x, y:player.y, z:currentZ, levelKind:currentLevelKind()}
    e.cabalistReadyTurn = turnCount + cooldownTurns()
    log(movingCurse
      ? `The ${e.name} shifts its crimson curse to the ground beneath you!`
      : `The ${e.name} curses the ground beneath you with crimson sigils!`, 'bad')
    return true
  }

  function drawCurseFloor(visibleAt, now) {
    const curses = activeCurses().filter(({curse}) =>
      curse.z === currentZ && curse.levelKind === currentLevelKind())
    if (!curses.length) return
    const half = halfArea(), size = areaSize()
    for (const {curse} of curses) {
      for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
        const x = curse.x + dx, y = curse.y + dy
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H || (visibleAt && !visibleAt(x, y))) continue
        const px = Math.round((x - camX) * TILE_PX), py = Math.round((y - camY) * TILE_PX)
        if (px < -TILE_PX || py < -TILE_PX || px > canvas.width || py > canvas.height) continue
        const pulse = 0.5 + 0.5 * Math.sin(now / 430 + dx * 1.7 + dy * 2.3)
        const rune = RUNES[(dx + half + size * (dy + half) + curse.x * 3 + curse.y * 5) % RUNES.length]
        ctx.save()
        ctx.globalAlpha = 0.10 + 0.10 * pulse
        ctx.fillStyle = '#b1122a'
        ctx.fillRect(px, py, TILE_PX, TILE_PX)
        ctx.globalAlpha = 0.55 + 0.35 * pulse
        ctx.fillStyle = '#ff5a5a'
        ctx.strokeStyle = 'rgba(70, 0, 10, 0.9)'
        ctx.lineWidth = Math.max(1, TILE_PX * 0.035)
        ctx.font = `bold ${Math.max(10, Math.round(TILE_PX * 0.46))}px "Segoe UI Symbol", "Noto Sans Runic", serif`
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        ctx.strokeText(rune, px + TILE_PX / 2, py + TILE_PX * 0.54)
        ctx.fillText(rune, px + TILE_PX / 2, py + TILE_PX * 0.54)
        ctx.restore()
      }
    }
  }

  return {tryCast, update, onEnemyDeath, hasActiveCurse, playerCursed, curseCovers, atkMultiplier,
    drawCurseFloor, activeCurses, isFleeing, cooldownTurns, areaSize}
})()
