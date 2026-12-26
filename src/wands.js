'use strict'

// Wands reuse the existing spell handlers and their validation/cancellation
// rules. Their spell identity belongs to the whole game, while uses and
// identification belong to each physical wand.
const Wands = (() => {
  const MAX_USES = 10
  const CASTER_ABILITIES = Object.freeze([
    'weaken', 'slow', 'disarm', 'dispel', 'deathBolt', 'immunity',
    'lowHpTeleport', 'sacrifice'
  ])
  // Keep dedicated reward chests out of the wand pool. They already have
  // dedicated reward rules and their own reward-granting branches.
  const PROTECTED_CHEST_FLAGS = Object.freeze([
    'artifactGuaranteed', 'royalThroneChest', 'ruinsTreasurePocket', 'towerMazeTreasure',
    'gasChamberId', 'crusherReward', 'progressionKey', 'galleryChest', 'vaultId',
    'prisonChest', 'galleryReward', 'galleryBonusChest'
  ])
  let config = null
  let kinds = []
  let kindSet = new Set()
  let spellPool = []
  let featuredSpells = []
  let featuredSet = new Set()
  let assignmentCache = {key:null, value:null}

  function hashUnit(text) {
    let h = 2166136261
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    h ^= h >>> 16
    h = Math.imul(h, 0x85ebca6b)
    h ^= h >>> 13
    h = Math.imul(h, 0xc2b2ae35)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }

  function randomGenerator(seed) {
    let value = seed >>> 0
    return () => {
      value = (value + 0x6D2B79F5) | 0
      let t = Math.imul(value ^ (value >>> 15), 1 | value)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  function configure(cfg, abilities, items) {
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg))
      throw new Error('Missing wand configuration')
    if (!Array.isArray(cfg.kinds) || !cfg.kinds.length ||
        new Set(cfg.kinds).size !== cfg.kinds.length ||
        cfg.kinds.some(kind => typeof kind !== 'string' || !items[kind] || items[kind].wand !== true))
      throw new Error('Invalid wand kinds')
    if (!Array.isArray(cfg.spellPool) || cfg.spellPool.length < 10 ||
        new Set(cfg.spellPool).size !== cfg.spellPool.length || cfg.kinds.length > cfg.spellPool.length)
      throw new Error('The wand spell pool must contain at least ten unique enabled powers')
    if (!cfg.newSpells || typeof cfg.newSpells !== 'object' || Array.isArray(cfg.newSpells) ||
        !Object.keys(cfg.newSpells).length)
      throw new Error('Missing new wand spells')
    const newIds = Object.keys(cfg.newSpells)
    for (const id of newIds) {
      if (!WandSpells.has(id) || !cfg.spellPool.includes(id) || abilities.abilities?.[id])
        throw new Error('Invalid new wand spell: ' + id)
    }
    for (const id of cfg.spellPool) {
      if (WandSpells.has(id)) continue
      const ability = abilities.abilities?.[id]
      const domain = Object.keys(abilities.domains || {}).find(name =>
        abilities.domains[name].includes(id))
      if (!ability || ability.enabled !== true || ability.passive === true ||
          ability.workshop === true || !(ability.priceBonus > 0) ||
          !domain || !SpellScrolls.actionForPower(id))
        throw new Error('Invalid wand spell: ' + id)
    }
    const featured = (cfg.featuredSpells || newIds).slice()
    if (!featured.length || new Set(featured).size !== featured.length ||
        featured.some(id => !newIds.includes(id) || !cfg.spellPool.includes(id)))
      throw new Error('Wand featured spells must be unique new spells from the pool')
    if (!Number.isInteger(cfg.usesMin) || !Number.isInteger(cfg.usesMax) ||
        cfg.usesMin < 1 || cfg.usesMax < cfg.usesMin || cfg.usesMax > MAX_USES)
      throw new Error('Invalid wand uses range')
    if (!Number.isInteger(cfg.priceBaseUses) || cfg.priceBaseUses < 1 ||
        !Number.isFinite(cfg.priceBaseValue) || cfg.priceBaseValue < 0 ||
        !Number.isFinite(cfg.pricePerUse) || cfg.pricePerUse < 0)
      throw new Error('Invalid wand pricing')
    if (!Number.isInteger(cfg.looseCount) || cfg.looseCount < 0)
      throw new Error('Invalid loose wand count')
    if (!Number.isFinite(cfg.casterDropChance) ||
        cfg.casterDropChance < 0 || cfg.casterDropChance > 1)
      throw new Error('Invalid wand caster drop chance')
    const chestChances = [0]
    for (let tier = 1; tier <= 5; tier++) {
      const chance = cfg.chestChanceByTier?.[String(tier)]
      if (!Number.isFinite(chance) || chance < 0 || chance > 1)
        throw new Error('Invalid wand chest chance for tier ' + tier)
      chestChances[tier] = chance
    }
    kinds = cfg.kinds.slice()
    kindSet = new Set(kinds)
    spellPool = cfg.spellPool.slice()
    featuredSpells = featured.slice()
    featuredSet = new Set(featuredSpells)
    config = {
      usesMin:cfg.usesMin,
      usesMax:cfg.usesMax,
      priceBaseUses:cfg.priceBaseUses,
      priceBaseValue:cfg.priceBaseValue,
      pricePerUse:cfg.pricePerUse,
      looseCount:cfg.looseCount,
      casterDropChance:cfg.casterDropChance,
      chestChances
    }
    assignmentCache = {key:null, value:null}
  }

  function isKind(kind) {
    return kindSet.has(kind)
  }

  function gameKey() {
    const character = player && player.characterId ? String(player.characterId) : 'anonymous'
    return `${WORLD_SEED}|${character}`
  }

  // Deliberately separate from the gameplay RNG stream. The mapping is a pure
  // function of saved game identity, so loads and replays never reroll a spell.
  function assignment() {
    const key = gameKey()
    if (assignmentCache.key === key && assignmentCache.value) return assignmentCache.value
    const random = randomGenerator(Math.floor(hashUnit('vagabond-wands:' + key) * 4294967296) >>> 0)
    const shuffled = spellPool.slice()
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      const swap = shuffled[i]
      shuffled[i] = shuffled[j]
      shuffled[j] = swap
    }
    if (featuredSet.size && !shuffled.slice(0, kinds.length).some(id => featuredSet.has(id))) {
      const featured = shuffled.findIndex((id, index) => index >= kinds.length && featuredSet.has(id))
      if (featured >= 0) {
        const last = kinds.length - 1
        const swap = shuffled[last]
        shuffled[last] = shuffled[featured]
        shuffled[featured] = swap
      }
    }
    const value = Object.create(null)
    kinds.forEach((kind, index) => { value[kind] = shuffled[index] })
    assignmentCache = {key, value}
    return value
  }

  function spellFor(kind) {
    return isKind(kind) ? assignment()[kind] : null
  }

  function spellName(id) {
    if (WandSpells.has(id)) return WandSpells.definition(id).name
    return id ? ARTIFACT_ABILITIES.abilities[id]?.name || '' : ''
  }

  function spellDescription(id) {
    if (WandSpells.has(id)) return WandSpells.definition(id).description
    return id ? SpellScrolls.powerDescription(id) : ''
  }

  function artifactSpellFor(kind) {
    const id = spellFor(kind)
    return id && !WandSpells.has(id) ? id : null
  }

  function actionForItem(item) {
    const id = item && spellFor(item.kind)
    if (!id) return null
    return WandSpells.has(id) ? 'wandSpell' : SpellScrolls.actionForPower(id)
  }

  function displayName(item) {
    const definition = itemDefinition(item.kind)
    if (!definition) return item.name || ''
    if (!item.identified) return `Unidentified ${definition.name}`
    const name = spellName(spellFor(item.kind))
    return name ? `${definition.name} of ${name}` : definition.name
  }

  function description(item) {
    const definition = itemDefinition(item.kind)
    if (!definition) return ''
    if (!item.identified) return definition.description || ''
    const id = spellFor(item.kind)
    return `${spellDescription(id)} Uses remaining: ${item.uses} of ${item.maxUses}.`
  }

  function statLine(item) {
    return `Uses ${item.uses}/${item.maxUses}`
  }

  function prepare(item) {
    const uses = Number.isInteger(item.uses) ? item.uses : randInt(config.usesMin, config.usesMax)
    const maxUses = Number.isInteger(item.maxUses) ? item.maxUses : uses
    if (!Number.isInteger(uses) || uses < 1 || !Number.isInteger(maxUses) ||
        maxUses < uses || maxUses > MAX_USES)
      throw new Error('Invalid wand uses: ' + item.kind)
    item.uses = uses
    item.maxUses = maxUses
    if (typeof item.identified !== 'boolean') item.identified = false
    return item
  }

  // Remaining charges determine value: 300g at five charges, then -50g per
  // missing charge and +50g per extra charge. Uses are read live, so spending
  // a charge lowers the wand's merchant and resale value.
  function priceForUses(uses) {
    const charges = Number.isInteger(uses) ? Math.max(0, uses) : config.priceBaseUses
    return Math.max(0, config.priceBaseValue + (charges - config.priceBaseUses) * config.pricePerUse)
  }

  function consumeUse(item) {
    const index = player.inventory.indexOf(item)
    if (index < 0 || !Number.isInteger(item.uses) || item.uses <= 0)
      throw new Error('Wand is no longer in the inventory')
    const definition = itemDefinition(item.kind)
    const name = spellName(spellFor(item.kind))
    const reveal = !item.identified
    item.uses--
    if (reveal) item.identified = true
    if (reveal && name) log(`The ${definition.name} awakens: ${name}!`, 'good')
    if (item.uses <= 0) {
      player.inventory.splice(index, 1)
      log(`The ${definition.name} falls still as its last charge is spent.`, 'info')
    }
  }

  function rollKind() {
    return pick(kinds)
  }

  function isCaster(enemy) {
    return Array.isArray(enemy?.abilities) &&
      CASTER_ABILITIES.some(ability => enemy.abilities.includes(ability))
  }

  // Hash placement keeps the new loose supply count from shifting every later
  // world-generation roll. The results themselves still persist as ground items.
  function looseWandDrops(candidates) {
    if (!config || !Array.isArray(candidates)) return []
    const pool = candidates.slice()
    const drops = []
    for (let i = 0; i < config.looseCount && pool.length; i++) {
      const index = Math.floor(hashUnit(`loose-wand-pos|${WORLD_SEED}|${i}|${pool.length}`) * pool.length)
      const spot = pool.splice(index, 1)[0]
      const kind = kinds[Math.floor(hashUnit(
        `loose-wand-kind|${WORLD_SEED}|${i}|${spot.x}|${spot.y}`) * kinds.length)]
      if (kind) drops.push({...spot, kind})
    }
    return drops
  }

  function chestWandKind(chest) {
    if (!config || !chest || chest.kind !== 'chest' || chest.opened ||
        PROTECTED_CHEST_FLAGS.some(flag => chest[flag])) return null
    const tier = Math.max(1, Math.min(5, chest.tier || 1))
    const key = `${WORLD_SEED}|${chest.levelKind || 'surface'}|${chest.level ?? 0}|${chest.x}|${chest.y}|${tier}`
    if (hashUnit('chest-wand|' + key) >= config.chestChances[tier]) return null
    return kinds[Math.floor(hashUnit('chest-wand-kind|' + key) * kinds.length)]
  }

  function markGeneratedChests(items) {
    let marked = 0
    for (const chest of items || []) {
      if (!chest || chest.kind !== 'chest' || chest.opened || chest.wandKind) continue
      const kind = chestWandKind(chest)
      if (!kind) continue
      chest.wandKind = kind
      marked++
    }
    return marked
  }

  return {
    configure, isKind, spellFor, artifactSpellFor, spellName, spellDescription,
    assignment, actionForItem, displayName, description,
    statLine, prepare, consumeUse, priceForUses, rollKind, isCaster, looseWandDrops,
    markGeneratedChests, chestWandKind,
    kinds: () => kinds.slice(),
    spellPool: () => spellPool.slice(),
    looseCount: () => config?.looseCount || 0,
    casterDropChance: () => config?.casterDropChance || 0
  }
})()
