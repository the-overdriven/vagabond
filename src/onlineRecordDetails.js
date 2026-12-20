'use strict'

// Shared public presentation and item redaction for Graveyard and Highscores.
const OnlineRecordDetails = (() => {
  function text(value, fallback = '-') {
    return typeof value === 'string' && value.trim() ? value : fallback
  }

  function number(value, round = true) {
    return Number.isFinite(value) ? String(round ? Math.round(value) : value) : '-'
  }

  function detail(label, value) {
    const line = document.createElement('div')
    line.textContent = `${label}: ${value}`
    return line
  }

  function isUnidentified(item) {
    return item?.identified === false || (item?.kind === 'artifact' && item.identified !== true)
  }

  function unidentifiedName(item) {
    if (Wands.isKind(item?.kind)) return Wands.displayName({kind:item.kind, identified:false})
    const noun = text(item.noun, text(item.base, '')).trim()
    if (noun) return `Unidentified ${noun}`
    const name = text(item.name, '').trim()
    // Older public records may only have a display name, without the noun.
    const owned = /^(?:The )?(.+?) of .+$/.exec(name.replace(/^Unidentified /i, ''))
    if (owned) return `Unidentified ${owned[1]}`
    if (/^Unidentified \S/i.test(name)) return name
    return 'Unidentified artifact'
  }

  function publicItem(item) {
    if (!isUnidentified(item)) return item
    if (Wands.isKind(item.kind))
      return {kind:item.kind, identified:false, name:unidentifiedName(item), stat_line:'???'}
    const noun = text(item.noun, text(item.base, '')).trim()
    return {kind:'artifact', identified:false, ...(noun ? {noun} : {}),
      name:unidentifiedName(item), stat_line:'???'}
  }

  function redactRecordItems(record) {
    if (record.equipment && typeof record.equipment === 'object') {
      record.equipment = {...record.equipment}
      for (const slot of ['weapon', 'armor', 'shield'])
        if (Object.hasOwn(record.equipment, slot)) record.equipment[slot] = publicItem(record.equipment[slot])
    }
    if (Array.isArray(record.artifacts)) record.artifacts = record.artifacts.map(publicItem)
    if (Object.hasOwn(record, 'dropped_item')) record.dropped_item = publicItem(record.dropped_item)
  }

  function gearLabel(item, fallback) {
    if (isUnidentified(item)) return `${unidentifiedName(item)} (???)`
    const name = text(item?.name, text(fallback))
    const stats = text(item?.stat_line, '')
    return name + (stats ? ` (${stats})` : '')
  }

  function fields(row, highscore) {
    const stat = value => number(value, highscore)
    return [
      ['ATK', stat(row.atk)], ['DEF', stat(row.def)],
      ['SPD', stat(row.spd)], ['GRACE', stat(row.grace)],
      ['Max HP', stat(row.max_hp)],
      ...(highscore ? [
        ['MF', number(row.mf)],
        ['One-Handed', number(row.combat_skills?.oneHanded)],
        ['Two-Handed', number(row.combat_skills?.twoHanded)],
        ['Shielding', number(row.combat_skills?.shielding)],
        ['Marksmanship', number(row.combat_skills?.marksmanship)],
        ['Swimming', number(row.combat_skills?.swimming)],
        ['Mining', number(row.combat_skills?.mining)],
        ['Life Potions', number(row.life_potions)]
      ] : []),
      ['Weapon', gearLabel(row.equipment?.weapon, row.weapon)],
      ['Armor', gearLabel(row.equipment?.armor, row.armor)],
      ['Shield', gearLabel(row.equipment?.shield, row.shield)],
      ...(!highscore ? [['Dropped item', gearLabel(row.dropped_item, null)]] : []),
      ['Artifacts', Array.isArray(row.artifacts) && row.artifacts.length
        ? row.artifacts.map(item => gearLabel(item, null)).join('; ') : 'None'],
      ['Gold', number(row.gold)], ['Cumulated XP', number(row.cumulated_xp)],
      ['Deaths', number(row.death_number)], ['Steps', number(row.steps_taken)],
      ['Creatures slain', number(row.creatures_slain)],
      ['Strongest slain enemy', row.strongest_enemy_killed
        ? `${text(row.strongest_enemy_killed.name, 'Unknown')} (strength ${number(row.strongest_enemy_killed.strength)})` : 'None'],
      ['World seed', number(row.world_seed)],
      ['World size', text(row.world_size)],
      ['World traits', Array.isArray(row.world_traits)
        ? row.world_traits.map(trait => text(trait?.name, '')).filter(Boolean).join(', ') || 'None' : 'None'],
      ['Game version', text(row.game_version)],
      ...(highscore ? [['Date', dateLabel(row.created_at)]] : [])
    ]
  }

  function dateLabel(value) {
    const date = new Date(value ?? '')
    return Number.isFinite(date.valueOf()) ? date.toLocaleString() : '-'
  }

  function render(row, highscore = false) {
    const extras = document.createElement('div')
    extras.className = 'graveyard-details'
    for (const [label, value] of fields(row, highscore)) extras.appendChild(detail(label, value))
    return extras
  }

  return {text, number, detail, isUnidentified, publicItem, redactRecordItems, dateLabel, render}
})()
