'use strict'
const NpcDialogue = (() => {
  let profiles = {}
  function configure(value) { profiles = value }
  function profile(key) { return profiles[key] }
  function loreRoll(key) { return Math.random() < profile(key).dialogue.lore_chance }
  function prompt(key, knowledge) {
    const p = profile(key)
    return p.dialogue.prompt.replace(/\{\{(speaker|knowledge)\}\}/g, (_, field) => JSON.stringify(field === 'speaker' ? {speaker:p.speaker} : knowledge,null,2))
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

  function generate(key, knowledge, progress, done) {
    const p = profile(key)
    const groups = knowledge.nearby_creatures || []
    if (p.knowledge.nearby_creatures && !groups.length) return false
    const {temperature, top_p, max_tokens} = p.dialogue
    return LocalAI.generate(prompt(key, knowledge), {temperature, top_p, max_tokens}, progress, raw => {
      const text = p.dialogue.validation === 'creature_landmarks' ? groundedDialogue(raw, groups) : raw
      if (raw && !text) console.warn('[NpcDialogue] Rejected unsupported landmark:', raw)
      done(text)
    })
  }
  function cancel() { LocalAI.cancel() }
  return {configure, profile, loreRoll, prompt, groundedDialogue, generate, cancel}
})()
