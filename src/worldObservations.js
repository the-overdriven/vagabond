'use strict'
const WorldObservations = (() => {
  const directions = ['north','north-east','east','south-east','south','south-west','west','north-west']
  function observations(npc, creatures, terrain, eligible, {radius, max_groups}) {
    const groups = new Map()
    for (const e of creatures) {
      if (!e.alive || !eligible(e)) continue
      const dx = e.x - npc.x, dy = e.y - npc.y
      const distance = Math.round(Math.hypot(dx, dy))
      if (!distance || distance > radius) continue
      const direction = directions[(Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) % 8]
      const species = e.baseName || e.name
      const tile = terrain[e.y]?.[e.x]
      if (!species || !tile) continue
      const biome = ({grass:'grassland', ancientForest:'ancient forest', hill:'hills', mountain:'mountains', grasslandTree:'grassland'})[tile] || tile
      const band = distance < 30 ? 0 : distance <= 60 ? 1 : 2
      const key = JSON.stringify([species, direction, biome, band])
      const group = groups.get(key)
      if (group) { group.count++; group.distance = Math.min(group.distance, distance) }
      else groups.set(key, {species, count:1, direction, distance, terrain:biome})
    }
    return [...groups.values()].sort((a,b) => a.distance-b.distance).slice(0,max_groups)
  }

  const geographyCache = new WeakMap()
  function surfaceGeography(npc, terrain) {
    if (!terrain?.length) return []
    const cached = geographyCache.get(terrain)
    if (cached?.x === npc.x && cached?.y === npc.y) return cached.facts
    const categories = [
      ['forests', ['forest','ancientForest','taiga']],
      ['mountains', ['mountain','snowmountain']],
      ['cold lands', ['snow','taiga','snowmountain','frozenriver','frozenlake']],
      ['sandy lands', ['sand']],
      ['bodies of water', ['water','river','lake','frozenriver','frozenlake']]
    ]
    const lookup = new Map()
    categories.forEach(([,tiles], i) => tiles.forEach(tile => {
      if (!lookup.has(tile)) lookup.set(tile, [])
      lookup.get(tile).push(i)
    }))
    const counts = categories.map(() => Array(8).fill(0))
    let nearestCave = null
    for (let y=0; y<terrain.length; y++) for (let x=0; x<terrain[y].length; x++) {
      if (terrain[y][x] === 'caveentrance') {
        const distance = Math.hypot(x-npc.x, y-npc.y)
        if (!nearestCave || distance < nearestCave.distance) nearestCave = {x,y,distance}
      }
      const kinds = lookup.get(terrain[y][x])
      if (!kinds || (x === npc.x && y === npc.y)) continue
      const sector = (Math.round(Math.atan2(x-npc.x, npc.y-y)/(Math.PI/4))+8)%8
      for (const i of kinds) counts[i][sector]++
    }
    const facts = categories.flatMap(([name], i) => {
      const max = Math.max(...counts[i])
      if (!max) return []
      const tied = directions.map((_, j) => j).filter(j => counts[i][j] === max)
      const neighboring = j => counts[i][(j+7)%8] + counts[i][(j+1)%8]
      const strongestNeighbors = Math.max(...tied.map(neighboring))
      const sectors = tied.filter(j => neighboring(j) === strongestNeighbors).map(j => directions[j])
      return [`Most ${name} lie ${sectors.join(' or ')} of your position.`]
    })
    if (nearestCave) {
      const {x,y,distance} = nearestCave
      const direction = directions[(Math.round(Math.atan2(x-npc.x,npc.y-y)/(Math.PI/4))+8)%8]
      const side = Math.max(terrain.length, terrain[0]?.length || 0)
      const fraction = distance / side
      const band = fraction <= 0.05 ? 'very close' : fraction <= 0.25 ? 'nearby' : fraction <= 0.5 ? 'farther away' : fraction <= 0.75 ? 'distant' : 'very distant'
      facts.unshift(distance === 0 ? 'The nearest cave entrance is at your position.' : `The nearest cave entrance lies ${direction} of your position (${band}, about ${Math.round(distance)} paces in a straight line).`)
    } else facts.unshift('No known surface cave entrance.')
    geographyCache.set(terrain, {x:npc.x,y:npc.y,facts})
    return facts
  }
  // Approximate duel pressure, not a combat simulation. No RNG or hidden powers.
  function threatRatio(traveler, enemy) {
    const damage = (atk, def) => Math.max(1, atk * 10 / (10 + Math.max(0, def)))
    const speed = Math.max(0.65, Math.min(1.35, 1 + (enemy.spd - traveler.spd) * 0.025))
    const grace = (1 + Math.max(0, enemy.grace || 0) * 0.025) / (1 + Math.max(0, traveler.grace || 0) * 0.025)
    return enemy.maxHp / Math.max(1, traveler.maxHp) * damage(enemy.atk, traveler.def) / damage(traveler.atk, enemy.def) * speed * grace
  }
  function threatLabel(ratio) {
    return ratio >= 1.5 ? 'very dangerous' : ratio >= 0.65 ? 'dangerous' : ratio >= 0.25 ? 'challenging' : 'relatively low risk'
  }
  function travelerContext(traveler, reference) {
    const ratio = threatRatio(traveler, reference)
    const strength = ratio >= 1.5 ? 'weak' : ratio >= 0.65 ? 'modest' : ratio >= 0.25 ? 'capable' : 'formidable'
    const experience = traveler.level <= 4 ? 'novice' : traveler.level <= 14 ? 'experienced' : 'veteran'
    return `Traveler: ${traveler.race}; combat experience: ${experience}; combat strength: ${strength}.`
  }
  function riskAdvice(risk) {
    return risk === 'very dangerous' ? 'traveler is not strong enough for this region; avoid combat with its strongest creatures' : risk === 'dangerous' ? 'traveler should avoid unnecessary combat' : risk === 'challenging' ? 'traveler should fight cautiously' : risk === 'relatively low risk' ? 'traveler may attempt combat cautiously' : 'combat readiness for this region is unknown'
  }
  function requestedDirections(question) {
    return [...new Set((question.toLowerCase().match(/\b(?:north|south)[ -]?(?:east|west)(?:ern|ward(?:s)?)?\b|\b(?:north|south|east|west)(?:ern|ward(?:s)?)?\b/g) || []).map(d => d.replace(/(?:ern|wards?)$/, '').replace(/^(north|south)[ -]?(east|west)$/, '$1-$2')))]
  }
  function questionSources(question) {
    const q = question.toLowerCase()
    const travel = /\b(direction|where|regions?|areas?|world|lands?|travel|go|head|route|journey|north|south|east|west|explore)\b/.test(q) || requestedDirections(q).length > 0
    const danger = /\b(avoid|safe|safest|danger\w*|risk\w*|threat\w*|survive|deadly|deadliest|challenge|peaceful)\b/.test(q)
    const quest = /\b(task|quest|assignment|reward|objective|retrieval)\b|\b(you (asked|sent|want)|your hunt|my hunt|rare hunt|what did you ask)\b/.test(q)
    const nearby = /\b(nearby|around here|close by|local|surroundings|in this area|near the village|near the|close to|short distance|short trip)\b/.test(q)
    const creatures = /\b(creatures?|monsters?|beasts?|animals?|enemies|wildlife|hunt\w*)\b/.test(q)
    const geography = /\b(forests?|woods|mountains?|hills?|cold|warm\w*|snow|desert|sand\w*|water|rivers?|lakes?|terrain|geography)\b/.test(q)
    const sectors = requestedDirections(q)
    const expedition = /\b(travel|journey|trip|venture|explore|expedition|head|trek|wilderness)\b/.test(q)
    const directional = sectors.length > 0 && (creatures || danger || expedition || !geography)
    const regional = directional || (expedition && !quest && !geography) || (travel || nearby || /\b(far away|farther away|further away|distant|far from|farther|further|long expedition)\b/.test(q)) && danger || /\b(worthy opponent|gain experience|become stronger|where should i go)\b/.test(q)
    const traveler = regional || /\b(am i|do i look|my strength|my equipment|my weapon|my armor|my armour|ready|strong enough|better equipment|would i survive)\b/.test(q)
    const local = !directional && (nearby && !regional && (creatures || danger || !geography) || travel && creatures && !quest && !regional)
    const caveLocation = /\b(caves?|caverns?|grottoes?|grottos?)\b/.test(q) && (travel || nearby || /\b(nearest|closest|find|entrances?|located)\b/.test(q))
    const geo = caveLocation || travel && geography || travel && !regional && !quest && !local
    const distant = /\b(distant|far away|far from|far reaches|far end|edge of|remote)\b/.test(q)
    const farther = /\b(regional|farther|further|long journey|long expedition|longer journey|long trip|long trek|longer expedition)\b/.test(q)
    const allRanges = /\b(all distances|whole world|entire world|across the world|all regions)\b/.test(q)
    const threatRanges = allRanges ? ['local','regional','distant'] : distant ? ['distant'] : farther ? ['regional','distant'] : nearby ? ['local'] : directional ? ['local','regional','distant'] : ['local']
    return {regional, sectors, regionalDetails: directional || expedition || farther || distant, threatRanges, traveler, quest, local, geography:geo, lore: !(regional || quest || local || geo || traveler) || /\b(why|how does|how do|what is|what are|tell me about)\b/.test(q) && !regional && !quest && !local && !geo}
  }
  function regionalThreats(npc, terrain, creatures, eligible, traveler, ranges = ['local'], selected = [], details = false) {
    const side = Math.max(terrain.length, terrain[0]?.length || 0)
    const localLimit = Math.round(side * 30 / 260), regionalLimit = Math.round(side * 90 / 260)
    const names = ['local','regional','distant']
    const bands = names.map(() => Array.from({length:8}, () => ({tiles:0, weight:0, sum:0, peak:0, count:0, species:new Map(), terrain:new Map()})))
    const band = (x,y) => { const d = Math.hypot(x-npc.x,y-npc.y); return d <= localLimit ? 0 : d <= regionalLimit ? 1 : 2 }
    const area = (x,y) => bands[band(x,y)][sector(x,y)]
    const sector = (x,y) => (Math.round(Math.atan2(x-npc.x,npc.y-y)/(Math.PI/4))+8)%8
    const weight = (x,y) => 1 / (1 + Math.hypot(x-npc.x,y-npc.y)/Math.max(1,side*60/260))
    for (let y=0;y<terrain.length;y++) for(let x=0;x<terrain[y].length;x++) {
      if (terrain[y][x] && (x !== npc.x || y !== npc.y)) { const a = area(x,y), tile = terrain[y][x]; a.tiles += weight(x,y); if (details) a.terrain.set(tile,(a.terrain.get(tile)||0)+1) }
    }
    for (const e of creatures) {
      if (!e.alive || !eligible(e) || !terrain[e.y]?.[e.x] || (e.x===npc.x && e.y===npc.y)) continue
      const ratio = threatRatio(traveler,e)
      if (!Number.isFinite(ratio)) continue
      const a = area(e.x,e.y), w = weight(e.x,e.y), pressure = Math.log1p(Math.max(0,ratio))
      a.count++; a.weight += w; a.sum += w*pressure; a.peak = Math.max(a.peak,w*pressure)
      const species = e.baseName || e.name
      if (details && species) {
        const entry = a.species.get(species) || {name:species,count:0,peak:0}
        entry.count++; entry.peak = Math.max(entry.peak,ratio); a.species.set(species,entry)
      }
    }
    return names.flatMap((name, i) => {
    if (!ranges.includes(name)) return []
    const areas = bands[i]
    const label = `${name} danger (${i === 0 ? `within ${localLimit}` : i === 1 ? `beyond ${localLimit}, within ${regionalLimit}` : `beyond ${regionalLimit}`} paces from your position)`
    if (details && selected.length) return selected.map(direction => {
      const a = areas[directions.indexOf(direction)]
      if (!a?.tiles) return `${label}, ${direction}: no land or water mapped in this sector.`
      const terrainNames = [...a.terrain].sort((a,b)=>b[1]-a[1]).slice(0,2).map(([tile])=>({grass:'grassland',ancientForest:'ancient forest',snowmountain:'snowy mountains',grasslandTree:'grassland',mountain:'mountains',hill:'hills'})[tile] || tile)
      const species = [...a.species.values()]
      const common = [...species].sort((a,b)=>b.count-a.count || a.name.localeCompare(b.name)).slice(0,3).map(e=>e.name)
      const strongest = [...species].sort((a,b)=>b.peak-a.peak || a.name.localeCompare(b.name)).slice(0,2).map(e=>e.name)
      const risk = a.count ? threatLabel(Math.expm1(0.6*a.sum/a.weight + 0.25*a.peak + 0.15*Math.log1p(100*a.sum/a.tiles))) : 'unknown; no known hostile sightings, not necessarily safe'
      return `${label}, ${direction}: terrain: ${terrainNames.join(', ')}; combat risk: ${risk}; ${riskAdvice(risk)}${common.length ? `; commonly sighted: ${common.join(', ')}; strongest sighted: ${strongest.join(', ')}` : ''}.`
    })
    const ranked = areas.flatMap((a,i) => a.tiles && a.count ? [{direction:directions[i], score:0.6*a.sum/a.weight + 0.25*a.peak + 0.15*Math.log1p(100*a.sum/a.tiles)}] : []).sort((a,b)=>b.score-a.score)
    const unknown = areas.flatMap((a,i)=>a.tiles && !a.count ? [directions[i]] : [])
    if (!ranked.length) return [`${label}: no known hostile sightings; safety is uncertain.`]
    const high = ranked[0].score, low = ranked[ranked.length-1].score
    const tied = (a,b) => Math.abs(a-b) <= 0.05*Math.max(a,b)
    const facts = ranked.map(a=>`${a.direction}: ${threatLabel(Math.expm1(a.score))}`)
    if (details) for (const a of [...new Set([ranked[0], ranked[ranked.length-1]])]) {
      const species = [...areas[directions.indexOf(a.direction)].species.values()].sort((a,b)=>b.peak-a.peak || a.name.localeCompare(b.name)).slice(0,2)
      if (species.length) facts.push(`${a.direction} strongest sighted: ${species.map(e=>e.name).join(', ')}`)
    }
    if (ranked.length === 1) facts.unshift(`Only ${ranked[0].direction} has known hostile sightings; other directions are uncertain.`)
    else if (tied(high,low)) facts.unshift('Known regions have similar estimated danger; no clear safest direction.')
    else facts.unshift(`Highest estimated danger: ${ranked.filter(a=>tied(a.score,high)).map(a=>a.direction).join(' and ')}. Lowest estimated danger: ${ranked.filter(a=>tied(a.score,low)).map(a=>a.direction).join(' and ')} (not necessarily safe).`)
    facts.push(`Highest-risk advice: ${riskAdvice(threatLabel(Math.expm1(high)))}; lowest-risk advice: ${riskAdvice(threatLabel(Math.expm1(low)))}`)
    if (unknown.length) facts.push(`No known hostile sightings: ${unknown.join(', ')}; safety uncertain`)
    return [`${label}: ${facts.map(f=>f.replace(/\.$/, '')).join('; ')}.`]
    })
  }
  function questContext(q, ready, rareAvailable, direction) {
    if (!q) return 'Your own task: no hunt accepted yet.'
    if (q.state === 'completed') return `Your own task: reward already claimed.${rareAvailable ? ' You can offer a rare hunt.' : ''}`
    let objective
    switch(q.type) {
      case 'kill_specific': objective = `hunt the particular ${q.targetName}`; break
      case 'kill_group': objective = `hunt ${q.targetBaseName} (${q.progress || 0} of ${q.required} completed)`; break
      case 'rare_hunt': objective = `hunt the rare ${q.targetName}`; break
      case 'investigate_area': objective = 'investigate the cave entrance'; break
      case 'recover_item': objective = `retrieve ${q.targetItemName} from ${q.targetName}`; break
      case 'deliver_item': objective = `retrieve ${q.targetItemName}`; break
      default: return ''
    }
    return `Your own task: ${objective}; ${ready ? 'ready to claim reward' : 'not yet complete'}.${!ready && direction ? ` Last known direction: ${direction}.` : ''}`
  }
  function dialogueContext(groups, geography) {
    const local = groups.map(g => `${g.count === 1 ? 'One' : 'Several'} ${g.species} (${g.distance < 30 ? 'nearby' : g.distance <= 60 ? 'farther away' : 'distant'}, ${g.direction}, ${g.terrain})`)
    return [local.length ? `Recent creature sightings from your position: ${local.join('; ')}.` : '', geography.length ? `Regional geography: ${geography.join(' ')}` : ''].filter(Boolean).join('\n')
  }
  return {nearbyCreatures: observations, surfaceGeography, dialogueContext, threatRatio, travelerContext, regionalThreats, questContext, questionSources}
})()
