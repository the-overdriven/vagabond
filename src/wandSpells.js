'use strict'

// Wand-only damage spells. These deliberately do not enter the artifact
// ability catalog: they have no cooldown and only wands can cast them.
const WandSpells = (() => {
  const KINDS = Object.freeze([
    'arcane_missiles', 'chain_lightning', 'frost_lance', 'crimson_siphon', 'thunderclap'
  ])
  const DIRECTIONS = Object.freeze([
    [0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]
  ])
  const SOUNDS = new Set(['magic','geomancy','fireball','combatHit'])
  const IMPACT_DELAYS = {
    arcane_missiles:140, chain_lightning:180, frost_lance:150,
    crimson_siphon:180, thunderclap:140
  }
  let definitions = new Map()
  let animations = []

  function integer(value, min, max, label) {
    if (!Number.isInteger(value) || value < min || value > max)
      throw new Error(`Invalid ${label} for wand spell`)
  }

  function validateDefinition(id, raw) {
    if (!/^[a-z][a-z0-9_]*$/.test(id)) throw new Error('Invalid wand spell id: ' + id)
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      throw new Error('Invalid wand spell definition: ' + id)
    if (!KINDS.includes(raw.kind)) throw new Error('Unknown wand spell kind: ' + id)
    if (typeof raw.name !== 'string' || !raw.name.trim() ||
        typeof raw.description !== 'string' || !raw.description.trim())
      throw new Error('Missing wand spell name or description: ' + id)
    if (typeof raw.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(raw.color))
      throw new Error('Invalid wand spell color: ' + id)
    if (!SOUNDS.has(raw.sound)) throw new Error('Invalid wand spell sound: ' + id)
    integer(raw.minDamage, 1, 999, 'minimum damage')
    integer(raw.maxDamage, raw.minDamage, 999, 'maximum damage')
    if (raw.kind === 'thunderclap') {
      integer(raw.radius, 1, 5, 'radius')
      return
    }
    integer(raw.range, 1, 12, 'range')
    if (raw.kind === 'chain_lightning') {
      integer(raw.chainCount, 1, 5, 'chain count')
      integer(raw.chainRange, 1, 10, 'chain range')
      if (typeof raw.chainMultiplier !== 'number' || raw.chainMultiplier <= 0 || raw.chainMultiplier > 1)
        throw new Error('Invalid chain multiplier: ' + id)
      if (typeof raw.waterMultiplier !== 'number' || raw.waterMultiplier < 1 || raw.waterMultiplier > 3)
        throw new Error('Invalid water multiplier: ' + id)
    } else if (raw.kind === 'frost_lance') {
      integer(raw.slowTurns, 1, 10, 'slow duration')
    } else if (raw.kind === 'crimson_siphon') {
      if (typeof raw.healFraction !== 'number' || raw.healFraction <= 0 || raw.healFraction > 1)
        throw new Error('Invalid siphon heal fraction: ' + id)
    }
  }

  function configure(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Object.keys(raw).length)
      throw new Error('Missing new wand spell definitions')
    const next = new Map()
    for (const [id, definition] of Object.entries(raw)) {
      validateDefinition(id, definition)
      next.set(id, {...structuredClone(definition), id})
    }
    definitions = next
    animations = []
  }

  function has(id) {
    return definitions.has(id)
  }

  function definition(id) {
    return definitions.get(id) || null
  }

  function isSelfCentered(id) {
    return definition(id)?.kind === 'thunderclap'
  }

  function distance(a, b) {
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
  }

  function visibleTarget(enemy) {
    return !!enemy && enemy.alive && enemy.hp > 0 && presentOnCurrentLevel(enemy) &&
      !ArtifactGeomancy.buried(enemy) && enemyCanBeSeen(enemy) &&
      undergroundTileVisible(enemy.x, enemy.y)
  }

  function wetTarget(enemy) {
    const tile = map[enemy.y]?.[enemy.x]
    return tile === 'water' || tile === 'river'
  }

  function singleTarget(id, x, y) {
    const def = definition(id)
    if (!def || def.kind === 'frost_lance' || def.kind === 'thunderclap' ||
        !Number.isInteger(x) || !Number.isInteger(y) || !map[y]?.[x]) return null
    if (Math.max(Math.abs(x - player.x), Math.abs(y - player.y)) > def.range) return null
    if (!undergroundTileVisible(x, y) || !fireballClearLine(player.x, player.y, x, y)) return null
    return enemies.find(enemy => enemy.x === x && enemy.y === y && visibleTarget(enemy)) || null
  }

  function singleTargets(id) {
    const def = definition(id)
    if (!def || def.kind === 'frost_lance' || def.kind === 'thunderclap') return []
    return enemies.filter(enemy => visibleTarget(enemy) &&
      distance(enemy, player) <= def.range && fireballClearLine(player.x, player.y, enemy.x, enemy.y))
  }

  function frostLancePlan(id, x, y) {
    const def = definition(id)
    if (!def || def.kind !== 'frost_lance' || !Number.isInteger(x) || !Number.isInteger(y)) return null
    const dx = x - player.x, dy = y - player.y
    if ((!dx && !dy) || (dx && dy && Math.abs(dx) !== Math.abs(dy))) return null
    const length = Math.max(Math.abs(dx), Math.abs(dy))
    if (length > def.range) return null
    const stepX = Math.sign(dx), stepY = Math.sign(dy)
    const path = []
    for (let i = 1; i <= length; i++) {
      const p = {x:player.x + stepX * i, y:player.y + stepY * i}
      if (!map[p.y]?.[p.x] || !undergroundTileVisible(p.x, p.y) ||
          fireballOpaque(p.x, p.y) || !fireballClearLine(player.x, player.y, p.x, p.y)) return null
      path.push(p)
    }
    const cells = new Set(path.map(point => keyXY(point.x, point.y)))
    const targets = enemies.filter(enemy => visibleTarget(enemy) && cells.has(keyXY(enemy.x, enemy.y)))
      .sort((a, b) => distance(a, player) - distance(b, player) || a.y - b.y || a.x - b.x)
    return targets.length ? {path, targets} : null
  }

  function chainPlan(id, x, y) {
    const def = definition(id)
    const primary = singleTarget(id, x, y)
    if (!def || def.kind !== 'chain_lightning' || !primary) return null
    const targets = [{enemy:primary, multiplier:1}]
    const used = new Set([primary])
    let from = primary
    for (let jump = 0; jump < def.chainCount; jump++) {
      const choices = enemies.filter(enemy => !used.has(enemy) && visibleTarget(enemy) &&
        distance(enemy, from) <= def.chainRange &&
        UndergroundFov.canSee(map, from.x, from.y, enemy.x, enemy.y))
        .sort((a, b) => distance(a, from) - distance(b, from) || a.y - b.y || a.x - b.x)
      if (!choices.length) break
      from = choices[0]
      used.add(from)
      targets.push({enemy:from, multiplier:def.chainMultiplier})
    }
    return {targets, path:targets.map(entry => ({x:entry.enemy.x, y:entry.enemy.y}))}
  }

  function thunderPlan(id) {
    const def = definition(id)
    if (!def || def.kind !== 'thunderclap') return null
    const targets = enemies.filter(enemy => visibleTarget(enemy) &&
      distance(enemy, player) <= def.radius &&
      UndergroundFov.canSee(map, player.x, player.y, enemy.x, enemy.y))
      .sort((a, b) => distance(a, player) - distance(b, player) || a.y - b.y || a.x - b.x)
    return targets.length ? {targets:targets.map(enemy => ({enemy, multiplier:1}))} : null
  }

  function buildPlan(id, option) {
    const def = definition(id)
    if (!def) return null
    if (def.kind === 'thunderclap') return thunderPlan(id)
    if (!option || !Number.isInteger(option.x) || !Number.isInteger(option.y)) return null
    if (def.kind === 'frost_lance') {
      const plan = frostLancePlan(id, option.x, option.y)
      return plan ? {targets:plan.targets.map(enemy => ({enemy, multiplier:1})), path:plan.path} : null
    }
    if (def.kind === 'chain_lightning') return chainPlan(id, option.x, option.y)
    const target = singleTarget(id, option.x, option.y)
    return target ? {targets:[{enemy:target, multiplier:1}], path:[{x:target.x, y:target.y}]} : null
  }

  function validTarget(id, x, y) {
    return Boolean(buildPlan(id, {x, y}))
  }

  function highlightTargets(id) {
    const def = definition(id)
    if (!def) return []
    if (def.kind === 'thunderclap') return thunderPlan(id)?.targets.map(entry => entry.enemy) || []
    if (def.kind === 'frost_lance') {
      return enemies.filter(enemy => visibleTarget(enemy) &&
        !!frostLancePlan(id, enemy.x, enemy.y)?.targets.includes(enemy))
    }
    return singleTargets(id)
  }

  function targetHint(id, valid, hiddenWand) {
    const def = definition(id)
    if (!def) return ''
    if (hiddenWand) return def.kind === 'frost_lance' ? 'Choose a line.' : 'Choose a visible enemy.'
    if (valid) return 'Ready to cast.'
    return def.kind === 'frost_lance'
      ? `Choose a line with a visible enemy up to ${def.range} tiles away.`
      : `Choose a visible enemy within ${def.range} tiles.`
  }

  function canActivate(item) {
    if (!item || !Wands.isKind(item.kind)) return false
    const id = Wands.spellFor(item.kind), def = definition(id)
    if (!def || player.hp <= 0 || deathTransition || playerInsideSanctuary() ||
        ArtifactProfanum.prone(player) || ArtifactWayfaring.rushRemaining() ||
        !canUseItemsWhileSwimming()) return false
    if (def.kind === 'thunderclap') return Boolean(thunderPlan(id))
    if (def.kind === 'frost_lance') return DIRECTIONS.some(([dx, dy]) => {
      for (let distance = 1; distance <= def.range; distance++)
        if (frostLancePlan(id, player.x + dx * distance, player.y + dy * distance)) return true
      return false
    })
    return singleTargets(id).length > 0
  }

  function activate(idx, option) {
    const item = player.inventory[idx]
    if (!item || !Wands.isKind(item.kind)) return false
    const id = Wands.spellFor(item.kind), def = definition(id)
    if (!def) return false
    if (!canUseItemsWhileSwimming() || player.hp <= 0 || deathTransition ||
        ArtifactProfanum.prone(player) || ArtifactWayfaring.rushRemaining()) return false
    if (playerInsideSanctuary()) {
      log('You cannot cast an attack spell from sacred ground.', 'info')
      return false
    }
    if (!option && !isSelfCentered(id)) {
      if (replayPlaying || replaySimulationMode || onlineRecordsBlockActions() ||
          enemyAttackPresentationPending()) return false
      return beginWorldTargeting({item, wandSpell:id})
    }
    return cast(idx, id, option)
  }

  function applyHit(enemy, amount, def, impactDelay) {
    if (!enemy.alive || enemy.hp <= 0) return {lost:0}
    ArtifactWayfaring.playerAggression(enemy)
    AdaptivePlayerTrolling.onHungryMonsterAttacked(enemy)
    if (enemyImmunityActive(enemy)) {
      spawnDamageNumber(enemy.x, enemy.y, 'Immune!', '#c7a5f6', impactDelay)
      log(`The ${enemy.name} is immune to the spell.`, 'info')
      return {lost:0}
    }
    const wasEnraged = enemyIsEnraged(enemy)
    const wasSlowed = enemySlowed(enemy)
    const lost = damageEnemyHp(enemy, amount, {playerCredit:true})
    if (lost > 0 && !player.godMode && player.invisibleTurns > 0)
      AdaptivePlayerTrolling.onPlayerInvisibleHit(enemy, turnCount)
    revealEnemyInvisibility(enemy)
    breakEnemyFear(enemy)
    wakeSleepingEnemy(enemy)
    absorbEnemyFatalHit(enemy, false, impactDelay)
    AdaptivePlayerTrolling.onPlayerWoundedEnemy(enemy, amount)
    triggerEnemyShellRetreat(enemy)
    alarmEnemy(enemy)
    alarmEnemiesNearHit(enemy)
    spawnDamageNumber(enemy.x, enemy.y, amount, RENDER_STYLE.damage.enemyHit, impactDelay)
    log(`${def.name} hits the ${enemy.name} for ${amount} damage.`, 'good')
    logEnemyEnrageTransition(enemy, wasEnraged)
    if (def.kind === 'frost_lance' && enemy.alive && enemy.hp > 0) {
      enemy.artifactSlowUntilTurn = Math.max(enemy.artifactSlowUntilTurn || 0,
        turnCount + def.slowTurns + 1)
      log(wasSlowed ? `The ${enemy.name} remains slowed.` : `Frost Lance slows the ${enemy.name}.`,
        'good')
      if (!wasSlowed) spawnDamageNumber(enemy.x, enemy.y, 'Slowed!', '#a9c6dd', impactDelay)
    }
    return {lost}
  }

  function cast(idx, id, option = null) {
    const item = player.inventory[idx], def = definition(id)
    if (!item || !def || !Wands.isKind(item.kind) || Wands.spellFor(item.kind) !== id) return false
    if (player.hp <= 0 || deathTransition || !canUseItemsWhileSwimming() ||
        playerInsideSanctuary() || ArtifactProfanum.prone(player) ||
        ArtifactWayfaring.rushRemaining() || onlineRecordsBlockActions() ||
        (!replayAnimationsDisabled && (cameraAnimating || attackAnim || enemyAttackPresentationPending())))
      return false
    const plan = buildPlan(id, option)
    if (!plan) return false
    ensureReplayItemIds()
    const scope = recordReplayAction({type:'useItem', action:'wandSpell', idx, replayId:item.replayId,
      ...(option ? {option:{x:option.x, y:option.y}} : {})})
    try {
      const origin = {x:player.x, y:player.y}
      const now = performance.now()
      const showAnimation = !replayAnimationsDisabled && !replaySimulationMode
      const impactDelay = showAnimation ? (IMPACT_DELAYS[def.kind] || 140) : 0
      cancelFireballTargeting()
      clearAutoPath(); pendingMove = null; bowAimTarget = null; toggleInv(false)
      SpellScrolls.consume(item)
      ArtifactWayfaring.fighting()
      AdaptivePlayerTrolling.onCombatAttack(turnCount)
      const canShow = !replayAnimationsDisabled && !replaySimulationMode
      if (canShow) pushAnimation(def, plan, origin, now)
      const rolls = plan.targets.map(hit => {
        let damage = randInt(def.minDamage, def.maxDamage)
        damage = Math.max(1, Math.round(damage * hit.multiplier))
        if (def.kind === 'chain_lightning' && wetTarget(hit.enemy))
          damage = Math.max(1, Math.round(damage * def.waterMultiplier))
        return {...hit, damage}
      })
      playLootSound(def.sound)
      let siphonLost = 0, nearest = null, nearestLost = 0
      for (const hit of rolls) {
        const result = applyHit(hit.enemy, hit.damage, def, impactDelay)
        if (result.lost <= 0) continue
        if (def.kind === 'crimson_siphon') siphonLost += result.lost
        if (!nearest || distance(hit.enemy, origin) < distance(nearest, origin)) {
          nearest = hit.enemy
          nearestLost = result.lost
        }
      }
      if (nearest) ArtifactGeomancy.groundingHit(nearest, nearestLost, impactDelay)
      if (def.kind === 'crimson_siphon' && siphonLost > 0) {
        const restored = healPlayer(Math.floor(siphonLost * def.healFraction))
        if (restored > 0) log(`Crimson Siphon restores ${restored} HP.`, 'good')
      }
      for (const hit of rolls)
        if (hit.enemy.hp <= 0) killEnemy(hit.enemy, true, 'wand_' + def.id, impactDelay)
      if (player.hp > 0 && !deathTransition) consumeItemTurn()
      updateHud(); render(); runAnimationLoop()
      return true
    } finally { finishRecordedReplayAction(scope) }
  }

  function rgba(hex, alpha) {
    const value = parseInt(hex.slice(1), 16)
    return `rgba(${value >> 16},${(value >> 8) & 255},${value & 255},${alpha})`
  }

  function center(x, y) {
    return {x:(x - camX + 0.5) * TILE_PX, y:(y - camY + 0.5) * TILE_PX}
  }

  function pushAnimation(def, plan, origin, now) {
    const hits = plan.targets.map(hit => ({x:hit.enemy.x, y:hit.enemy.y}))
    animations.push({
      id:def.id, kind:def.kind, color:def.color, start:now, radius:def.radius || 0,
      duration:def.kind === 'chain_lightning' ? 500 : def.kind === 'thunderclap' ? 480 : 440,
      mapKey:currentMapViewKey(), origin:{...origin},
      path:(plan.path || hits).map(p => ({x:p.x, y:p.y})), hits
    })
  }

  function drawImpact(point, color, elapsed, base = 12, spread = 20) {
    if (elapsed < 0) return
    const p = Math.min(1, elapsed / 280)
    ctx.save()
    ctx.globalAlpha = (1 - p) * 0.8
    ctx.strokeStyle = color
    ctx.lineWidth = 3 - p * 2
    ctx.beginPath()
    ctx.arc(point.x, point.y, base + spread * p, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  function drawAim(id, x, y) {
    const def = definition(id)
    if (!def) return
    const valid = validTarget(id, x, y)
    const shown = highlightTargets(id)
    ctx.save()
    for (const enemy of shown) {
      if (!undergroundTileVisible(enemy.x, enemy.y)) continue
      const px = (enemy.x - camX) * TILE_PX, py = (enemy.y - camY) * TILE_PX
      ctx.fillStyle = rgba(def.color, 0.13)
      ctx.fillRect(px, py, TILE_PX, TILE_PX)
      ctx.strokeStyle = rgba(def.color, 0.85)
      ctx.lineWidth = 1.5
      ctx.strokeRect(px + 2, py + 2, TILE_PX - 4, TILE_PX - 4)
    }
    if (def.kind === 'frost_lance' && valid) {
      const plan = buildPlan(id, {x, y})
      for (const p of plan?.path || []) {
        ctx.fillStyle = rgba(def.color, 0.22)
        ctx.fillRect((p.x - camX) * TILE_PX, (p.y - camY) * TILE_PX, TILE_PX, TILE_PX)
      }
    }
    const px = (x - camX) * TILE_PX, py = (y - camY) * TILE_PX
    const cx = px + TILE_PX / 2, cy = py + TILE_PX / 2
    ctx.strokeStyle = valid ? def.color : '#ff5555'
    ctx.lineWidth = 2
    ctx.strokeRect(px + 2, py + 2, TILE_PX - 4, TILE_PX - 4)
    ctx.beginPath()
    ctx.arc(cx, cy, TILE_PX * 0.2, 0, Math.PI * 2)
    ctx.moveTo(cx - TILE_PX * 0.3, cy); ctx.lineTo(cx + TILE_PX * 0.3, cy)
    ctx.moveTo(cx, cy - TILE_PX * 0.3); ctx.lineTo(cx, cy + TILE_PX * 0.3)
    ctx.stroke()
    ctx.restore()
  }

  function drawAnimation(animation, elapsed) {
    const progress = Math.min(1, elapsed / animation.duration)
    const color = animation.color
    const origin = center(animation.origin.x, animation.origin.y)
    const hits = animation.hits.map(p => center(p.x, p.y))
    const fade = Math.max(0, 1 - progress)
    ctx.save()
    if (animation.kind === 'arcane_missiles') {
      const target = hits[0]
      if (!target) { ctx.restore(); return }
      const travel = Math.min(1, elapsed / 230)
      for (let i = 0; i < 3; i++) {
        const p = Math.max(0, Math.min(1, travel * 1.1 - i * 0.06))
        const offset = (i - 1) * 9
        const sx = origin.x + offset, sy = origin.y - Math.abs(offset) * 0.3
        const x = sx + (target.x - sx) * p, y = sy + (target.y - sy) * p
        ctx.strokeStyle = rgba(color, 0.35 + fade * 0.4)
        ctx.lineWidth = 2
        ctx.beginPath(); ctx.moveTo(x, y)
        ctx.lineTo(sx + (target.x - sx) * Math.max(0, p - 0.18), sy + (target.y - sy) * Math.max(0, p - 0.18))
        ctx.stroke()
        ctx.fillStyle = color
        ctx.beginPath(); ctx.arc(x, y, 5 - i * 0.5, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.beginPath(); ctx.arc(x - 1, y - 1, 1.6, 0, Math.PI * 2); ctx.fill()
      }
      drawImpact(target, color, elapsed - 230, 10, 26)
    } else if (animation.kind === 'chain_lightning') {
      const points = [origin, ...hits]
      const pulse = 0.58 + 0.32 * Math.abs(Math.sin(elapsed / 42 + 0.4))
      ctx.lineCap = 'round'
      for (let s = 0; s < points.length - 1; s++) {
        const from = points[s], to = points[s + 1]
        const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1
        const nx = -dy / len, ny = dx / len
        const path = [from]
        for (let j = 1; j < 6; j++) {
          const offset = (((s + 1) * 3 + j * 7) % 5 - 2) * 3.2
          path.push({x:from.x + dx * j / 6 + nx * offset, y:from.y + dy * j / 6 + ny * offset})
        }
        path.push(to)
        ctx.strokeStyle = rgba(color, fade * 0.34)
        ctx.lineWidth = 7
        ctx.beginPath(); ctx.moveTo(path[0].x, path[0].y)
        for (let j = 1; j < path.length; j++) ctx.lineTo(path[j].x, path[j].y)
        ctx.stroke()
        ctx.strokeStyle = rgba('#f4fdff', fade * pulse)
        ctx.lineWidth = 2
        ctx.stroke()
      }
      for (const hit of hits) drawImpact(hit, color, elapsed - 170, 10, 24)
    } else if (animation.kind === 'frost_lance') {
      const points = [origin, ...animation.path.map(p => center(p.x, p.y))]
      const end = points[points.length - 1]
      ctx.strokeStyle = rgba(color, fade * 0.35)
      ctx.lineWidth = 8
      ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y)
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y)
      ctx.stroke()
      const travel = Math.min(1, elapsed / 250)
      const hx = origin.x + (end.x - origin.x) * travel, hy = origin.y + (end.y - origin.y) * travel
      ctx.save()
      ctx.translate(hx, hy); ctx.rotate(Math.atan2(end.y - origin.y, end.x - origin.x) + Math.PI / 4)
      ctx.fillStyle = rgba('#f4fdff', fade)
      ctx.fillRect(-4, -4, 8, 8)
      ctx.fillStyle = color
      ctx.fillRect(-7, -2, 14, 4)
      ctx.restore()
      for (let i = 0; i < 10; i++) {
        const p = animation.path[(i * 3) % animation.path.length]
        if (!p) continue
        const base = center(p.x, p.y)
        const angle = (i * 2.399 + elapsed / 240)
        const radius = 6 + ((i * 5) % 15) * progress
        ctx.globalAlpha = fade * 0.7
        ctx.fillStyle = color
        ctx.fillRect(base.x + Math.cos(angle) * radius - 1.5, base.y + Math.sin(angle) * radius - 1.5, 3, 3)
      }
      ctx.globalAlpha = 1
      for (const hit of hits) drawImpact(hit, color, elapsed - 155, 9, 22)
    } else if (animation.kind === 'crimson_siphon') {
      const target = hits[0]
      if (!target) { ctx.restore(); return }
      const points = []
      for (let i = 0; i <= 14; i++) {
        const t = i / 14
        const bend = Math.sin(t * Math.PI) * 16 * Math.sin(elapsed / 120)
        points.push({x:target.x + (origin.x - target.x) * t - (origin.y - target.y) * 0.02 * bend,
          y:target.y + (origin.y - target.y) * t + (origin.x - target.x) * 0.02 * bend})
      }
      ctx.strokeStyle = rgba(color, fade * 0.62)
      ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y)
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y)
      ctx.stroke()
      for (let bead = 0; bead < 3; bead++) {
        const t = (elapsed / 430 + bead / 3) % 1
        const index = t * (points.length - 1), lo = Math.floor(index), hi = Math.min(points.length - 1, lo + 1)
        const x = points[lo].x + (points[hi].x - points[lo].x) * (index - lo)
        const y = points[lo].y + (points[hi].y - points[lo].y) * (index - lo)
        ctx.fillStyle = rgba(color, fade)
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = rgba('#ffe3e6', fade)
        ctx.beginPath(); ctx.arc(x - 1, y - 1, 1.4, 0, Math.PI * 2); ctx.fill()
      }
      drawImpact(target, color, elapsed - 180, 10, 22)
    } else if (animation.kind === 'thunderclap') {
      const ring = TILE_PX * (0.28 + animation.radius * progress * 1.05)
      ctx.strokeStyle = rgba(color, fade * 0.85)
      ctx.lineWidth = 2 + fade * 4
      ctx.beginPath(); ctx.arc(origin.x, origin.y, ring, 0, Math.PI * 2); ctx.stroke()
      ctx.globalAlpha = fade * 0.75
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5 + 0.2
        const reach = ring * (0.7 + ((i * 7) % 5) * 0.06)
        ctx.strokeStyle = i % 2 ? '#fff5b8' : color
        ctx.lineWidth = 1.5
        ctx.beginPath(); ctx.moveTo(origin.x + Math.cos(angle) * TILE_PX * 0.2,
          origin.y + Math.sin(angle) * TILE_PX * 0.2)
        ctx.lineTo(origin.x + Math.cos(angle + 0.08) * reach,
          origin.y + Math.sin(angle + 0.08) * reach); ctx.stroke()
      }
      ctx.globalAlpha = 1
      for (const hit of hits) drawImpact(hit, color, elapsed - 135, 9, 22)
    }
    ctx.restore()
  }

  function draw(now) {
    if (fireballAim?.wandSpell) drawAim(fireballAim.wandSpell, fireballAim.x, fireballAim.y)
    for (let i = animations.length - 1; i >= 0; i--) {
      const animation = animations[i]
      const elapsed = now - animation.start
      if (elapsed >= animation.duration || animation.mapKey !== currentMapViewKey()) {
        animations.splice(i, 1)
        continue
      }
      if (elapsed >= 0) drawAnimation(animation, elapsed)
    }
  }

  return {
    configure, has, definition, isSelfCentered, activate, cast, canActivate,
    validTarget, targetHint, buildPlan, draw,
    animating: () => animations.length > 0
  }
})()
