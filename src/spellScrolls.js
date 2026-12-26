'use strict'

const SpellScrolls = (() => {
  const kindFor = id => 'scrollOf' + id.split('_').map(word => word[0].toUpperCase() + word.slice(1)).join('')
  let config, kinds, chestTables, geomancyKinds
  const domainActions = {
    wayfaring:'wayfaringPower', geomancy:'geomancyPower', profanum:'profanumPower',
    cunning:'cunningPower', spirits:'spiritsPower', omens:'omensPower', craftwork:'craftworkPower'
  }

  function actionForPower(id) {
    const domain = Object.keys(domainActions).find(name =>
      ARTIFACT_ABILITIES.domains?.[name]?.includes(id))
    return domain ? domainActions[domain] : null
  }

  function powerDescription(id) {
    const ability = ARTIFACT_ABILITIES.abilities[id]
    return id === 'destinys_chosen'
      ? ability.description.replace(/^Earn \d+ XP to prepare one prophecy\. Use it/, 'Read this scroll')
      : ability.description.replace(/ Recovers after \d+ turns\.$/, '')
  }

  function chestTable(chest, ruins) {
    let previous = 0
    const entries = chest.table.map(({upTo,...entry}) => {
      const weight = upTo - previous
      previous = upTo
      return {...entry,weight}
    })
    entries.push({result:chest.elseResult,weight:chest.scale-previous})
    const ordinaryScrolls = entries.filter(({result}) => isScrollKind(result) && result !== 'scrollOfChaos')
    const ordinaryWeight = ordinaryScrolls.reduce((sum,{weight}) => sum+weight,0)
    const arrowsReduction = ruins ? 0 : config.chestArrowReduction
    const goldReduction = ruins ? config.ruinsGoldReduction : config.chestGoldReduction
    const chaos = entries.find(({result}) => result==='scrollOfChaos')
    const scrollChance = (ordinaryWeight + chaos.weight + goldReduction + arrowsReduction) / 2
    for (const entry of ordinaryScrolls) entry.weight *= (scrollChance-config.chaosChance)/ordinaryWeight
    chaos.weight = config.chaosChance
    entries.find(({result}) => result==='gold').weight -= goldReduction
    entries.find(({result}) => result==='arrows').weight -= arrowsReduction
    entries.push({result:'spellScroll',weight:scrollChance})
    let threshold = 0
    return entries.map(({weight,...entry}) => ({...entry,upTo:threshold+=weight}))
  }

  function configure(loot, abilities, items) {
    config = loot.spellScrolls
    kinds = config.powers.map(id => {
      const ability = abilities.abilities[id]
      const domain = Object.keys(domainActions).find(domain => abilities.domains[domain].includes(id))
      const kind = kindFor(id)
      if (!domain || !ability?.enabled || !artifactAbilityUsesButton(ability) ||
          !Number.isFinite(ability.priceBonus) || ability.priceBonus <= 0 || Object.hasOwn(items,kind))
        throw new Error('Invalid spell scroll power: ' + id)
      const inexpensive = domain==='profanum' || domain==='wayfaring'
      const value = inexpensive ? 70+.2*(ability.priceBonus-100) : 120+.48*(ability.priceBonus-300)
      const baseValue = Math.round(value/10)*10
      const description = powerDescription(id)
      items[kind] = {name:'Scroll of '+ability.name,description,
        icon:'img/icons/scroll-'+id.replaceAll('_','-')+'.svg',
        category:'supplies',stackable:true,baseValue,sellValue:baseValue/2,
        spellPower:id,spellAction:domainActions[domain],
        actions:[{label:'Read',handler:domainActions[domain]},{label:'?',handler:'inspect',title:'Inspect effect'}]}
      return kind
    })
    geomancyKinds = new Set((abilities.domains?.geomancy || []).map(kindFor).filter(kind => kinds.includes(kind)))
    chestTables = [chestTable(loot.chestLoot,false),chestTable(loot.chestLoot,true)]
  }

  const power = item => Wands.isKind(item?.kind)
    ? Wands.artifactSpellFor(item.kind)
    : (item?.kind && itemDefinition(item.kind)?.spellPower)
  const replayPower = item => Wands.isKind(item?.kind)
    ? Wands.spellFor(item.kind)
    : power(item)
  const isKind = kind => Boolean(itemDefinition(kind)?.spellPower)
  const actionForItem = item => Wands.isKind(item?.kind)
    ? Wands.actionForItem(item)
    : (item?.kind && itemDefinition(item.kind)?.spellAction) || null
  const trinketSource = item => Boolean(power(item) || (item?.kind==='artifact' && item.artifactSlot==='trinket'))
  const readySource = item => Boolean(power(item) || item?.identified)
  const powerId = item => power(item) || item?.abilityId
  const definition = item => power(item) ? ARTIFACT_ABILITIES.abilities[power(item)] : artifactAbilityDefinition(item)
  // Scrolls pay with a copy, never with the artifact's shared cooldown.
  const cooldownRemaining = item => power(item) ? 0 : ArtifactWayfaring.cooldownRemaining(powerId(item))
  const startCooldown = (id,item) => Boolean(power(item)) || ArtifactWayfaring.startCooldown(id)
  const priceBonus = kind => definition({kind}).priceBonus

  function roll(tier, pool=kinds) {
    const a = .45 - .075*(tier-1)
    return pickWeighted(pool, kind => {
      const weight = 1-a+a*350/priceBonus(kind)
      return kind===kindFor('blink') ? weight*config.blinkWeightMultiplier : weight
    })
  }

  function libraryScrollKind(library) {
    if (rng() < library.identificationChance) return 'idscroll'
    // Geomancy is the scholarly domain of the libraries: each Geomancy scroll
    // is 1.5x as likely as any other spell scroll, while Identification keeps
    // its separate first roll.
    const geomancyWeight = Number(library.geomancyWeight ?? 1.5)
    return pickWeighted([...library.kinds, ...kinds],
      kind => geomancyKinds.has(kind) ? geomancyWeight : 1)
  }

  function libraryKind(library) {
    if (rng() >= library.chance) return null
    return libraryScrollKind(library)
  }

  // A library that yields its first scroll rolls for a second one and, if that
  // also appears, for a third. Extras use the same kind/Identification roll.
  function libraryScrollKinds(library) {
    const first = libraryKind(library)
    if (!first) return []
    const scrollKinds = [first]
    if (!chance(library.secondScrollChance ?? 0)) return scrollKinds
    scrollKinds.push(libraryScrollKind(library))
    if (chance(library.thirdScrollChance ?? 0)) scrollKinds.push(libraryScrollKind(library))
    return scrollKinds
  }

  function replaySource(action) {
    const matches = item => item?.kind === action.spellKind &&
      (action.type==='useItem' ? actionForItem(item)===action.action :
        power(item)===(action.type==='callToArms' ? 'call_to_arms' : 'shields_up'))
    const owned = player.inventory.find(item => item.replayId===action.replayId)
    if (owned) return matches(owned) ? owned : null
    const item = player.inventory[action.idx]
    if (!matches(item) || item.replayId || !action.replayId) return null
    item.replayId=action.replayId
    return item
  }

  function consume(item) {
    if (Wands.isKind(item?.kind)) {
      Wands.consumeUse(item)
      return
    }
    if (!power(item)) return
    const idx = player.inventory.indexOf(item)
    if (idx<0 || item.count<=0) throw new Error('Spell scroll is no longer in the inventory')
    if (--item.count===0) player.inventory.splice(idx,1)
    AdaptivePlayerTrolling.onScrollUsed(item.kind)
    AdaptivePlayerTrolling.onScrollInventoryChanged()
  }

  return {configure,actionForPower,powerDescription,power,replayPower,powerId,actionForItem,definition,trinketSource,readySource,isKind,cooldownRemaining,startCooldown,consume,roll,libraryKind,libraryScrollKind,libraryScrollKinds,replaySource,
    chestEntries:ruins => chestTables[Number(ruins)],
    rareReward:() => roll(5,kinds.filter(kind => priceBonus(kind)>=config.mazeMinPriceBonus)),
    rollMerchant:() => chance(config.merchantChance),
    thiefDrop:template => template?.humanoid && template.abilities?.includes('thief')
      ? [{kind:kindFor('kleptomania'),chance:config.thiefDropChance}] : []}
})()
