'use strict'

// Presentation only: never advance the game RNG or mutate saved world state.
const HunterGossip = (() => {
  const directions = ['north','north-east','east','south-east','south','south-west','west','north-west']
  const model = 'Qwen2.5-3B-Instruct-q4f16_1-MLC'
  let worker = null, consent = null, pending = null, sequence = 0
  let status = 'Preparing local AI…'

  // Cosmetic randomness only; never consume the gameplay RNG.
  function loreRoll() { return Math.random() < 0.1 }

  function observations(npc, creatures, terrain, eligible) {
    const groups = new Map()
    for (const e of creatures) {
      if (!e.alive || !eligible(e)) continue
      const dx = e.x - npc.x, dy = e.y - npc.y
      const distance = Math.round(Math.hypot(dx, dy))
      if (!distance || distance > 100) continue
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
    return [...groups.values()].sort((a,b) => a.distance-b.distance).slice(0,8)
  }

  function prompt(groups) {
    return `You are a villager living in Vagabond, a dark medieval fantasy world. A passing adventurer asks you what is worth knowing about the surrounding lands.

Here is your personality:
${JSON.stringify({speaker:{occupation:'hunter',personality:'grumpy',temperament:'fearless',speech_style:'colloquial',attitude_towards_player:'friendly'}},null,2)}

Here is what you know:
${JSON.stringify({location:'village',nearby_creatures:groups},null,2)}

Distances are measured in map tiles from your position:
- Below 30: nearby.
- Between 30 and 60: farther away.
- Above 60: distant.

Describe creature abundance using natural language instead of exact numbers. Creatures are potential threats, not protectors of the village.
Speak naturally and spontaneously, reflecting your occupation, personality and temperament. Share personal opinions and practical advice.
Mention two or three creature groups if available, prioritizing nearby threats. Use full compass direction names, never abbreviations. Preserve geographical directions and current creature locations. The JSON is your only source of world facts. Mention only creatures, terrain and locations explicitly supplied. Never invent bridges, roads, tracks, buildings, landmarks, creature movements or past encounters. Invent only personal opinions and advice.
Sound like an ordinary NPC from Gothic or Diablo.
Write a single paragraph of three or four short sentences, totaling 40–60 words. Be concise. Avoid greetings, generic introductions, repetitive warnings, conclusions and follow-up questions.
Return only the dialogue.`
  }

  function normalizeDirections(text) {
    const names = {N:'north',NE:'north-east',E:'east',SE:'south-east',S:'south',SW:'south-west',W:'west',NW:'north-west'}
    return text.replace(/\b(?:NE|SE|SW|NW|N|E|S|W)\b/g, abbreviation => names[abbreviation])
      .replace(/\b(north|south)[ -]?(east|west)\b/gi, (_, a, b) => `${a.toLowerCase()}-${b.toLowerCase()}`)
  }

  function groundedDialogue(text, groups) {
    if (!text) return null
    // Conservative guard for common invented landmarks, not a general fact checker.
    const unsupported = /\b(?:bridges?|roads?|tracks?|trails?|paths?|buildings?|huts?|towers?|ruins?|camps?|villages?|rivers?|lakes?|caves?|trees?)\b/gi
    const terrainWords = new Set(groups.flatMap(g => g.terrain.toLowerCase().match(/[a-z]+/g) || []))
    if ([...text.matchAll(unsupported)].some(m => !terrainWords.has(m[0].toLowerCase()))) return null
    return normalizeDirections(text)
  }

  function cancel() {
    // Detach the conversation, not the model download or resident engine.
    pending = null
  }

  function generate(groups, progress, done) {
    cancel()
    if (!groups.length || !navigator.gpu || typeof Worker === 'undefined') {
      console.warn('[HunterGossip] Local AI unavailable', {groups:groups.length, webGPU:!!navigator.gpu, secureContext:window.isSecureContext})
      return false
    }
    if (consent === null) consent = window.confirm('Enable experimental local AI gossip? The first use downloads a large language model (roughly 2 GB) and may use substantial memory. No game data is sent to an AI service. Continue?')
    if (!consent) return false
    try {
      if (!worker) {
        status = 'Preparing local AI…'
        const active = new Worker(new URL('src/hunterGossipWorker.js', document.baseURI), {type:'module'})
        worker = active
        const fail = error => {
          if (worker !== active) return
          console.warn('[HunterGossip] Local AI failed:', error)
          const request = pending
          pending = null
          active.terminate()
          worker = null
          request?.done(null)
        }
        active.onmessage = ({data}) => {
          if (worker !== active) return
          if (data.type === 'progress') {
            status = data.text
            pending?.progress(status)
          } else if (data.type === 'error') fail(data.error)
          else if (data.type === 'result' && pending?.id === data.id) {
            const request = pending
            pending = null
            const text = groundedDialogue(data.text, request.groups)
            if (!text) console.warn('[HunterGossip] Rejected unsupported landmark in dialogue:', data.text)
            request.done(text)
          }
        }
        active.onerror = event => fail(event.message)
        active.onmessageerror = () => fail('Worker message could not be decoded')
      }
      const id = ++sequence
      pending = {id, progress, done, groups}
      progress(status)
      worker.postMessage({id, model, prompt:prompt(groups)})
      return true
    } catch (error) {
      console.warn('[HunterGossip] Could not start local AI:', error)
      pending = null
      worker?.terminate()
      worker = null
      return false
    }
  }
  return {loreRoll, observations, prompt, normalizeDirections, groundedDialogue, generate, cancel}
})()
