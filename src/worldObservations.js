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

  return {nearbyCreatures: observations}
})()
