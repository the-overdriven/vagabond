'use strict'

/* ============================== SAVE / LOAD ============================== */
const SAVE_VERSION = self.VAGABOND_SAVE_VERSION

// Run-length encoding for the save file's map/discovery grids. Every
// such grid (surfaceMap, each cave's full-map-sized caveMaps entry,
// fog-of-war discovered/undergroundDiscovered bitmasks, ...) is MAP_W x
// MAP_H of mostly one repeated character (background cavewall,
// undiscovered '0', ...), so collapsing runs of the same character
// shrinks the save file drastically without touching any of the
// in-memory grid representations - only the encode/decode helpers below
// (and their call sites in buildSaveObject/loadGameFromObject) know
// about it. Each run is written as <char><count> and runs are joined
// with '|', so decoding is unambiguous even if a tile code is itself a
// digit (TILE_CODE's characters are content-defined, not under our control).
function rleEncode(str) {
  const out = []
  let i = 0
  while (i < str.length) {
    const ch = str[i]
    let j = i + 1
    while (j < str.length && str[j] === ch) j++
    out.push(ch + (j - i))
    i = j
  }
  return out.join('|')
}

function rleDecode(str) {
  if (!str) return ''
  let out = ''
  for (const token of str.split('|')) out += token[0].repeat(Number(token.slice(1)))
  return out
}

// Encodes a MAP_H x MAP_W grid of tile names as one RLE string.
function encodeTileGrid(grid, fallbackCode) {
  return rleEncode(grid.map(row => row.map(t => TILE_CODE[t] || fallbackCode).join('')).join(''))
}

// Decodes either the new single-string RLE format or the legacy
// array-of-row-strings format (pre-compression saves) back into a
// MAP_H x MAP_W grid of tile names. Returns null on a dimension
// mismatch so callers can fall back the same way they did before.
function decodeTileGrid(encoded, fallbackTile) {
  if (typeof encoded === 'string') {
    const flat = rleDecode(encoded)
    if (flat.length !== MAP_W * MAP_H) return null
    const rows = []
    for (let y = 0; y < MAP_H; y++) rows.push([...flat.slice(y * MAP_W, (y + 1) * MAP_W)].map(ch => CODE_TILE[ch] || fallbackTile))
    return rows
  }
  if (!Array.isArray(encoded) || encoded.length !== MAP_H) return null
  const rows = []
  for (const rowStr of encoded) {
    const row = []
    for (const ch of rowStr) row.push(CODE_TILE[ch] || fallbackTile)
    if (row.length !== MAP_W) return null
    rows.push(row)
  }
  return rows
}

// Same idea as encodeTileGrid/decodeTileGrid, for the boolean fog-of-war grids.
function encodeBoolGrid(grid) {
  return rleEncode(grid.map(row => row.map(b => b ? '1' : '0').join('')).join(''))
}

function decodeBoolGrid(encoded) {
  if (typeof encoded === 'string') {
    const flat = rleDecode(encoded)
    if (flat.length !== MAP_W * MAP_H) return null
    const rows = []
    for (let y = 0; y < MAP_H; y++) rows.push([...flat.slice(y * MAP_W, (y + 1) * MAP_W)].map(ch => ch === '1'))
    return rows
  }
  if (!Array.isArray(encoded) || encoded.length !== MAP_H) return null
  return encoded.map(rowStr => {
    const row = []
    for (const ch of rowStr) row.push(ch === '1')
    return row
  })
}

function buildSaveObject() {
  return {
    version: SAVE_VERSION,
    newsMemory: snapshotNewsMemory(),
    savedAt: new Date().toISOString(),
    worldSeed: WORLD_SEED,
    travellerRegions: WanderingTravellers.serializeRegions(),
    travellerEscort: WanderingTravellers.serializeEscort(),
    worldTraits: activeWorldTraits,
    adaptivePlayerTrolling: AdaptivePlayerTrolling.serialize(),
    collectiveMindFloors: structuredClone(collectiveMindFloors),
    miningSurfaceProgress: {...miningSurfaceProgress},
    miningLastEchoTurn,
    geomancyWorld: ArtifactGeomancy.serialize(),
    tripwire: ArtifactProfanum.snapshot(),
    grease: ArtifactProfanum.greaseSnapshot(),
    rngState: rngState,
    nextEnemyId,
    inspectedDungeonLocks: [...inspectedDungeonLocks],
    mapWidth: MAP_W,
    mapHeight: MAP_H,
    map: encodeTileGrid(surfaceMap, 'g'),
    tower: structuredClone(tower),
    towerMaze: structuredClone(towerMaze),
    towerLevels: towerLevels.map(level => ({map: encodeTileGrid(level.map, TILE_CODE.towervoid),
      discovered: encodeBoolGrid(level.discovered)})),
    tileUnderlays: tileUnderlays,
    rubbleStrikes: {...rubbleStrikes},
    grasslandTrees: [...grasslandTrees],
    caveMaps: caveMaps.map(cm => encodeTileGrid(cm, '#')),
    // Local cave maps omit shared-only terrain and special-location overlays.
    undergroundMap: encodeTileGrid(undergroundMap, '#'),
    caves: caves,
    currentZ: currentZ,
    currentLevelKind: currentLevelKind(),
    currentCave: currentCave,
    discovered: encodeBoolGrid(discovered),
    undergroundDiscovered: encodeBoolGrid(undergroundDiscoveredL1),
    // Generic chain levels (z:-2 and z:-3). An array so adding more
    // levels later never needs another save-format field - just another entry.
    deepLevels: deepLevels.map(lvl => ({
      kind: lvl.kind || null,
      dungeonFloor: lvl.dungeonFloor ?? null,
      floorCount: lvl.floorCount ?? null,
      progress: lvl.progress ?? null,
      mineUpstairs: structuredClone(lvl.mineUpstairs || null),
      mineDownstairs: structuredClone(lvl.mineDownstairs || null),
      mineCagePad: structuredClone(lvl.mineCagePad || null),
      mineTransitions: structuredClone(lvl.mineTransitions || null),
      mineExcavations: structuredClone(lvl.mineExcavations || []),
      minePockets: structuredClone(lvl.minePockets || []),
      mineMineralValue: lvl.mineMineralValue ?? null,
      mineMineralBudget: lvl.mineMineralBudget ?? null,
      caveMaps: lvl.caveMaps.map(cm => cm ? encodeTileGrid(cm, '#') : null),
      dungeonPackage: lvl.dungeonPackage || lvl.caves?.[0]?.dungeonPackage || null,
      importedDungeonLevel: !!lvl.importedDungeonLevel,
      importedDungeonSource: structuredClone(lvl.importedDungeonSource || null),
      importedLibraryRooms: structuredClone(lvl.importedLibraryRooms || []),
      traps: structuredClone(lvl.traps || []),
      hazards: structuredClone(lvl.hazards || []),
      treasureLevers: structuredClone(lvl.treasureLevers || []),
      crates: structuredClone(lvl.crates || []),
      caves: lvl.caves,
      links: structuredClone(lvl.links || []),
      complexes: structuredClone(lvl.complexes || []),
      territories: structuredClone(lvl.territories || []),
      rooms: structuredClone(lvl.rooms || []),
      roomGraph: structuredClone(lvl.roomGraph || lvl.caves?.[0]?.roomGraph || null),
      progressionKey: structuredClone(lvl.progressionKey || null),
      vaults: structuredClone(lvl.vaults || []),
      landmarks: structuredClone(lvl.landmarks || []),
      encounterFamilies: Array.isArray(lvl.encounterFamilies) ? lvl.encounterFamilies.slice() : [],
      expectedChampions: Number.isInteger(lvl.expectedChampions) ? lvl.expectedChampions : null,
      artifactRoomId: lvl.artifactRoomId || null,
      discovered: encodeBoolGrid(lvl.discovered),
    })),
    dungeonShortcuts: structuredClone(dungeonShortcuts),
    cryptLevel2: cryptLevel2 ? {
      map: encodeTileGrid(cryptLevel2.map, '#'),
      discovered: encodeBoolGrid(cryptLevel2.discovered),
      x: cryptLevel2.x, y: cryptLevel2.y, trapSprung: cryptLevel2.trapSprung, trapPos: cryptLevel2.trapPos,
    } : null,
    treasureMapSpot: treasureMapSpot,
    treasureMapUnearthed: treasureMapUnearthed,
    spawnPoint: {x: spawnPoint.x, y: spawnPoint.y},
    villageCenter: villageCenter ? {x: villageCenter.x, y: villageCenter.y} : null,
    worldEdgesReached: Object.assign({}, worldEdgesReached),
    oldHunterQuest: oldHunterQuest,
    oldHunterQuestSerial,
    turnCount, worldCycleStartTurn, surfaceDepartureTurn, consecutiveWaitTurns,
    beastTracks: [...beastTracks.values()].map(track => ({...track})),
    caveSpoor: caveSpoor.map(track=>({...track})),
    fishermanQuest,
    fishermanHut,
    bellReturnedToChapel: bellReturnedToChapel,
    bellRung: bellRung,
    ancientBellLichSpawned: ancientBellLichSpawned,
    villageHuts: villageHuts,
    mausoleumHutPos: mausoleumHutPos,
    mausoleumQuarterTurns: mausoleumQuarterTurns,
    mausoleumDiscovered: isMausoleumDiscovered,
    player: {
      cunning: structuredClone(player.cunning),
      profanumProneActions: player.profanumProneActions || 0,
      profanumPlayingDeadUntil: player.profanumPlayingDeadUntil,
      profanumDisguise: player.profanumDisguise ? structuredClone(player.profanumDisguise) : null,
      x: player.x, y: player.y,
      name: player.name, race: player.race,
      characterId: player.characterId,
      highscoresDisqualified: player.highscoresDisqualified,
      permadeath: player.permadeath,
      lvl: player.lvl, xp: player.xp,
      totalXpEarned: player.totalXpEarned, lastTempleHealXp: player.lastTempleHealXp,
      maxHp: player.maxHp, hp: player.hp,
      baseAtk: player.baseAtk, baseDef: player.baseDef, baseSpd: player.baseSpd, baseMf: player.baseMf,
      gold: player.gold, deaths: player.deaths, steps: player.steps, kills: player.kills,
      trackingLearned: player.trackingLearned,
      killsBySpecies: {...player.killsBySpecies},
      bestiaryZ5EncounterResolved: player.bestiaryZ5EncounterResolved === true,
      strongestEnemyKilled: player.strongestEnemyKilled ? structuredClone(player.strongestEnemyKilled) : null,
      invisibleTurns: player.invisibleTurns,
      spiderWebSourceId: player.spiderWebSourceId,
      godMode: player.godMode,
      godArtifactStockGranted: player.godArtifactStockGranted === true,
      godCunningStockGranted: player.godCunningStockGranted === true,
      wayfaring: structuredClone(player.wayfaring),
      omens: structuredClone(player.omens),
      spirits: structuredClone(player.spirits),
      godInvisible: player.godMode ? player.godInvisible !== false : false,
      lastPositionChangeTurn: player.lastPositionChangeTurn,
      forestAmbushCooldownUntil: player.forestAmbushCooldownUntil,
      nextPatrolFootstepTurn: player.nextPatrolFootstepTurn ?? 0,
      artifactBraveryCharge: player.artifactBraveryCharge === true,
      groundingArmed: player.groundingArmed === true,
      artifactRiposteReady: player.artifactRiposteReady === true,
      artifactRetributionStored: player.artifactRetributionStored,
      artifactBloodReservoirStored: player.artifactBloodReservoirStored,
      artifactPainEaterHits: player.artifactPainEaterHits,
      artifactPainAttackBonus: player.artifactPainAttackBonus,
      artifactRhythmHitsThisAction: player.artifactRhythmHitsThisAction,
      artifactRhythmGuardReady: player.artifactRhythmGuardReady === true,
      artifactEvasionPrepared: player.artifactEvasionPrepared === true,
      artifactMartialEvasionPending: player.artifactMartialEvasionPending === true,
      artifactElusiveReady: player.artifactElusiveReady === true,
      artifactLastStandUntilTurn: player.artifactLastStandUntilTurn,
      artifactLastStandCooldownUntil: player.artifactLastStandCooldownUntil,
      artifactSacredReadyTurn: player.artifactSacredReadyTurn,
      artifactBoneplateExpiries: [...player.artifactBoneplateExpiries],
      artifactSoulFedExpiries: [...player.artifactSoulFedExpiries],
      artifactDancerUntilTurn: player.artifactDancerUntilTurn,
      artifactMaliceTargetId: player.artifactMaliceTargetId,
      artifactMaliceHits: player.artifactMaliceHits,
      artifactVengefulPrecisionReady: player.artifactVengefulPrecisionReady === true,
      artifactReaperStored: player.artifactReaperStored,
      artifactReaperOriginId: player.artifactReaperOriginId,
      artifactAlchemistTempHp: player.artifactAlchemistTempHp,
      artifactAlchemistGuardDef: player.artifactAlchemistGuardDef,
      artifactAlchemistGuardHits: player.artifactAlchemistGuardHits,
      speedPotionTurns: player.speedPotionTurns,
      speedPotionBonus: player.speedPotionBonus,
      stoneSkinTurns: player.stoneSkinTurns, stoneSkinBonus: player.stoneSkinBonus,
      berserkTurns: player.berserkTurns, berserkBonus: player.berserkBonus,
      rootTurns: player.rootTurns, rootFlavor: player.rootFlavor, rootSourceId: player.rootSourceId,
      gazeTurns: player.gazeTurns, mummyCurseTurns: player.mummyCurseTurns,
      confusionTurns: player.confusionTurns, confusionSourceId: player.confusionSourceId,
      drunkTurns: player.drunkTurns, drunkMode: player.drunkMode,
      weakenTurns: player.weakenTurns, slowTurns: player.slowTurns,
      deathShieldReady: player.deathShieldReady,
      berryRegenTurns: player.berryRegenTurns,
      campRestProgress: player.campRestProgress,
      crafting: player.crafting ? structuredClone(player.crafting) : null,
      makersMadness: structuredClone(player.makersMadness),
      orbitingShields: structuredClone(player.orbitingShields),
      animatedWeapons: structuredClone(player.animatedWeapons),
      poisonTurns: player.poisonTurns,
      witchMet: player.witchMet,
      witchUnlocked: player.witchUnlocked,
      witchFreeService: player.witchFreeService,
      witchWardTurns: player.witchWardTurns,
      lowHpWarningActive: player.lowHpWarningActive,
      swimming: player.swimming,
      mining: player.mining,
      miningXpUnits: player.miningXpUnits,
      minedSurfaceStones: player.minedSurfaceStones,
      miningArmedTarget: player.miningArmedTarget,
      miningTutorialSeen: player.miningTutorialSeen,
      combatSkills: {...player.combatSkills},
      combatSkillXp: {...player.combatSkillXp},
      fishermanRewardClaimed: !!player.fishermanRewardClaimed,
      fishermanLessonPending: !!player.fishermanLessonPending,
      fishermanFishGiftGiven: !!player.fishermanFishGiftGiven,
      swimmingPractice: player.swimmingPractice,
      swimTurns: player.swimTurns,
      drowning: player.drowning,
      swimPosition: player.swimPosition,
      freezing: player.freezing,
      curseDebuffs: player.curseDebuffs,
      equip: player.equip,
      inventory: player.inventory,
    },
    enemies: enemies.filter(e => e.alive).map(e => ({
      id: e.id,
      ordinarySurface: !!e.ordinarySurface,
      towerMazeResident: e.towerMazeResident === true,
      name: e.name,
      baseName: e.baseName,
      adaptiveEventId: e.adaptiveEventId || null,
      forestSpiritDormant: e.adaptiveEventId === 'forest_spirit' && e.forestSpiritDormant === true,
      hiddenLeaderRole: ['leader','guard'].includes(e.hiddenLeaderRole) ? e.hiddenLeaderRole : null,
      hiddenLeaderGroupId: typeof e.hiddenLeaderGroupId === 'string' ? e.hiddenLeaderGroupId : null,
      shieldGuardHits: Number.isInteger(e.shieldGuardHits) ? e.shieldGuardHits : 0,
      shieldGuardBroken: e.shieldGuardBroken === true,
      prophetWarnedAtTurn: Number.isInteger(e.prophetWarnedAtTurn) ? e.prophetWarnedAtTurn : null,
      debtDemandState: e.debtDemandState || null,
      debtDemandLootId: e.debtDemandLootId || null,
      previousOwnerRelicName: e.adaptiveEventId==='previous_owner' ? e.previousOwnerRelicName : null,
      previousOwnerRecognized: e.adaptiveEventId==='previous_owner' && e.previousOwnerRecognized===true,
      previousOwnerProvoked: e.adaptiveEventId==='previous_owner' && e.previousOwnerProvoked===true,
      guestDisposition: e.guestDisposition || null,
      guestMealKind: e.guestMealKind || null,
      guestHostileAtTurn: e.guestHostileAtTurn ?? null,
      hungryTargetMeat: e.hungryTargetMeat || null,
      hungryIgnoredMeatKeys: Array.isArray(e.hungryIgnoredMeatKeys) ? e.hungryIgnoredMeatKeys.slice() : [],
      hungryAngryThroughTurn: Number.isInteger(e.hungryAngryThroughTurn) ? e.hungryAngryThroughTurn : -1,
      hungryEatingActionsRemaining: Number.isInteger(e.hungryEatingActionsRemaining) ? e.hungryEatingActionsRemaining : 0,
      family: e.family,
      tier: e.tier,
      level: e.level || 0,
      levelKind: e.levelKind || null,
      caveIndex: e.caveIndex,
      hp: e.hp,
      maxHp: e.maxHp,
      poisonTurns: e.poisonTurns,
      poisonDamageRemaining: e.poisonDamageRemaining,
      poisonDamagePerTurn: e.poisonDamagePerTurn,
      poisonAppliedTurn: e.poisonAppliedTurn,
      weaponStunActions: Math.min(1, Math.max(0, Math.floor(e.weaponStunActions || 0))),
      bleedDamageRemaining: Math.max(0, Math.floor(e.bleedDamageRemaining || 0)),
      bleedDamagePerTurn: Math.max(0, Math.floor(e.bleedDamagePerTurn || 0)),
      bleedAppliedTurn: Number.isInteger(e.bleedAppliedTurn) ? e.bleedAppliedTurn : -1,
      poisonStrength: e.poisonStrength || null,
      omensRootUntil: e.omensRootUntil,
      omensCurseUntil: e.omensCurseUntil,
      omensWeakenUntil: e.omensWeakenUntil,
      spiritsWeakenUntil: e.spiritsWeakenUntil,
      artifactSlowUntilTurn: e.artifactSlowUntilTurn,
      artifactSunderStacks: e.artifactSunderStacks,
      artifactBlindAtkPenalty: e.artifactBlindAtkPenalty,
      artifactBlindAggroPenalty: e.artifactBlindAggroPenalty === true,
      artifactExecutionerUsed: e.artifactExecutionerUsed === true,
      artifactBound: e.artifactBound === true,
      artifactPetrified: e.artifactPetrified === true,
      geomancyBuriedUntil: e.geomancyBuriedUntil || 0,
      geomancyPetrifiedUntil: e.geomancyPetrifiedUntil || 0,
      groundingLostAbilities: [...e.groundingLostAbilities],
      artifactSilencedUntilTurn: e.artifactSilencedUntilTurn || 0,
      artifactConfusedUntilTurn: e.artifactConfusedUntilTurn || 0,
      artifactDisarmed: e.artifactDisarmed === true,
      artifactRangedDisarmed: e.artifactRangedDisarmed === true,
      gearArtifactConversionChecked: e.gearArtifactConversionChecked === true,
      equipmentPrepared: e.equipmentPrepared === true,
      artifactFearAuraOnly: e.artifactFearAuraOnly === true,
      artifactFearAuraCheckedTurn: e.artifactFearAuraCheckedTurn ?? -1,
      artifactSoulGhost: e.artifactSoulGhost === true,
      soulVesselGhost: e.soulVesselGhost === true,
      soulVesselId: e.soulVesselId ?? null,
      meleeHitXpGranted: e.meleeHitXpGranted,
      meleeHitXpPending: e.meleeHitXpPending,
      combatSkillXp: e.combatSkillXp ? {...e.combatSkillXp} : null,
      victoryLevel: e.victoryLevel || 0,
      atk: e.atk,
      def: e.def,
      spd: e.spd,
      // Save the raw detection range. A Blindness penalty is saved separately.
      aggro: typeof e.aggro === 'number' ? e.aggro : AGGRO_RANGE,
      abilities: [...e.abilities],
      stolenItemEquipped: e.stolenItemEquipped === true,
      bowRetreatHold: e.bowRetreatHold === true,
      bowEvasion: e.bowEvasion ? structuredClone(e.bowEvasion) : null,
      bowEvasionSpent: e.bowEvasionSpent === true,
      theftUsed: e.theftUsed === true,
      theftEscapeSteps: e.theftEscapeSteps,
      ...(e.cowardEncounter ? {cowardEncounter: e.cowardEncounter} : {}),
      stolenItem: e.stolenItem ? structuredClone(e.stolenItem) : null,
      stolenExtraItems: structuredClone(e.stolenExtraItems || []),
      profanumSleepUntil: e.profanumSleepUntil || 0,
      profanumBaitId: e.profanumBaitId ?? null,
      stolenGold: Number.isInteger(e.stolenGold) ? Math.max(0,e.stolenGold) : 0,
      carriedDungeonKey: e.carriedDungeonKey ? structuredClone(e.carriedDungeonKey) : null,
      summonUsed: e.summonUsed === true,
      exposedUntilTurn: Number.isInteger(e.exposedUntilTurn) ? e.exposedUntilTurn : 0,
      shellRetreatTurns: Number.isInteger(e.shellRetreatTurns) ? Math.max(0,e.shellRetreatTurns) : 0,
      shellRetreatUsed: e.shellRetreatUsed === true,
      regenPhase: Number.isInteger(e.regenPhase) ? Math.max(0,e.regenPhase) : 0,
      pendingAbility: e.pendingAbility ? structuredClone(e.pendingAbility) : null,
      abilityCooldowns: {...(e.abilityCooldowns || {})},
      abilityCooldownStartedTurn: {...(e.abilityCooldownStartedTurn || {})},
      wallAmbushHidden: e.wallAmbushHidden === true,
      wallAmbushSpent: e.wallAmbushSpent === true,
      wallAmbushNoActionTurn: Number.isInteger(e.wallAmbushNoActionTurn) ? e.wallAmbushNoActionTurn : 0,
      collectiveMindPackId: e.collectiveMindPackId,
      collectiveMindRetreat: e.collectiveMindRetreat ? structuredClone(e.collectiveMindRetreat) : null,
      collectiveMindRetreatAnnounced: e.collectiveMindRetreatAnnounced === true,
      wrestleReadyTurn: e.wrestleReadyTurn,
      rootReadyTurn: e.rootReadyTurn, gazeReadyTurn: e.gazeReadyTurn, wailReadyTurn: e.wailReadyTurn,
      hasteReadyTurn: e.hasteReadyTurn, healSelfReadyTurn: e.healSelfReadyTurn,
      healSelfUsed: e.healSelfUsed === true,
      consumableHealUsed: e.consumableHealUsed === true,
      invisibleUntilTurn: e.invisibleUntilTurn, invisibilityReadyTurn: e.invisibilityReadyTurn,
      summonedTurn: e.summonedTurn,
      wolfPackLeaderId: e.wolfPackLeaderId ?? null,
      grace: e.grace ?? null,
      humanoid: !!e.humanoid,
      equipment: e.equipment || null,
      x: e.x,
      y: e.y,
      homeTileType: e.homeTileType || null,
      prefix: e.prefix || null,
      prefixBase: e.prefixBase || null,
      crit: !!e.crit,
      sleeping: e.sleeping === true,
      ...(e.nightDormant ? {nightDormant: true} : {}),
      ...(e.nightSleepIndex >= 0 ? {nightSleepIndex: e.nightSleepIndex, nightSleeping: e.nightSleeping === true} : {}),
      gearScale: e.gearScale,
      gearBonuses: e.gearBonuses ? {...e.gearBonuses} : null,
      deathShieldUsed: e.deathShieldUsed === true,
      immunityUsed: e.immunityUsed === true,
      lastHitTurn: Number.isInteger(e.lastHitTurn) ? e.lastHitTurn : null,
      lowHpTeleportUsed: e.lowHpTeleportUsed === true,
      immunityUntilTurn: e.immunityUntilTurn,
      fearTurns: e.fearTurns,
      gangFleeTurns: Number.isInteger(e.gangFleeTurns) ? Math.max(0, e.gangFleeTurns) : 0,
      aware: !!e.aware,
      forestConcealX: Number.isInteger(e.forestConcealX) ? e.forestConcealX : null,
      forestConcealY: Number.isInteger(e.forestConcealY) ? e.forestConcealY : null,
      alarmed: !!e.alarmed,
      alarmedZ: e.alarmed ? e.alarmedZ : null,
      alarmedLevelKind: e.alarmed ? e.alarmedLevelKind : null,
      homeX: e.homeX,
      homeY: e.homeY,
      wander: enemyWanderMode(e),
      homeRadius: Number.isFinite(e.homeRadius) ? e.homeRadius : null,
      farPath: e.farPath ? e.farPath.map(step => ({...step})) : null,
      patrolPoints: Array.isArray(e.patrolPoints) ? e.patrolPoints.map(p => ({x:p.x, y:p.y})) : null,
      patrolPath: Array.isArray(e.patrolPath) ? e.patrolPath.map(p => ({x:p.x, y:p.y})) : null,
      patrolGoal: Number.isInteger(e.patrolGoal) ? e.patrolGoal : null,
      farTargetX: Number.isInteger(e.farTargetX) ? e.farTargetX : null,
      farTargetY: Number.isInteger(e.farTargetY) ? e.farTargetY : null,
      farPrevX: Number.isInteger(e.farPrevX) ? e.farPrevX : null,
      farPrevY: Number.isInteger(e.farPrevY) ? e.farPrevY : null,
      fleeingHoly: !!e.fleeingHoly,
      ...rareFleeSaveState(e),
      shooterAbility: e.shooterAbility || null,
      shotsRemaining: Number.isFinite(e.shotsRemaining) ? Math.max(0, e.shotsRemaining | 0) : 0,
      shooterMode: e.shooterMode === 'melee' ? 'melee' : e.shooterAbility ? 'ranged' : null,
      dungeonRole: e.dungeonRole || null,
      encounterFamily: e.encounterFamily || null,
      dungeonRoomId: e.dungeonRoomId || null,
      dungeonVaultId: e.dungeonVaultId || null,
      profanumProneActions: e.profanumProneActions || 0,
      miningInvestigation: e.miningInvestigation ? structuredClone(e.miningInvestigation) : null,
      noisyRolledTurn: Number.isInteger(e.noisyRolledTurn) ? e.noisyRolledTurn : -1,
      noisyScreamTurn: Number.isInteger(e.noisyScreamTurn) ? e.noisyScreamTurn : -1,
      cabalistReadyTurn: Number.isInteger(e.cabalistReadyTurn) ? Math.max(0, e.cabalistReadyTurn) : 0,
      cabalistCurse: e.cabalistCurse ? structuredClone(e.cabalistCurse) : null,
      mimicStationary: e.mimicStationary === true,
      mimicSkipTurn: Number.isInteger(e.mimicSkipTurn) ? e.mimicSkipTurn : 0,
      mimicLoot: e.mimicLoot ? structuredClone(e.mimicLoot) : null,
    })),
    caveDecorations: caveDecorations.map(prop => ({...prop})),
    groundItems: groundItems.map(g => ({...g})),
    // NPC talkFreezeTurns affects whether npcTurn() consumes wander RNG, so it
    // is part of deterministic gameplay state and must survive save/load and
    // replay live-state restoration.
    npcs: npcs.map(n => n.traveller ? {
      traveller:true,name:n.name,x:n.x,y:n.y,homeX:n.homeX,homeY:n.homeY,
      portraitSeed:n.portraitSeed,homelandId:n.homelandId,traits:[...n.traits],
      wealth:n.wealth,stockBudget:n.stockBudget,stock:structuredClone(n.stock),specialty:n.specialty,
      travelTarget:{...n.travelTarget},travelArrived:n.travelArrived,travelPath:n.travelPath.map(p=>({...p})),talkFreezeTurns:n.talkFreezeTurns
    } : ({
      name: n.name, x: n.x, y: n.y, homeX: n.homeX, homeY: n.homeY,
      talkFreezeTurns: Number.isFinite(n.talkFreezeTurns) ? Math.max(0, n.talkFreezeTurns | 0) : 0
    })),
    tombstonesRemaining: tombstonesRemaining,
    tombstoneOrder: tombstoneOrder,
    merchantStock: merchantStock,
    herbalistGiftGiven: herbalistGiftGiven,
    merchantFortHintGiven: merchantFortHintGiven,
    worldKilledSpecies: [...worldKilledSpecies],
    foragedTiles: [...foragedTiles],
    dugSandTiles: [...dugSandTiles],
    gravediggerGraveKey: gravediggerGraveKey,
    cemeteryTombstones: cemeteryTombstones,
    // Preserve recordings across playback; unrecorded characters have no replay.
    replay: replayForSave(),
  }
}

// Device-local recovery is deliberately outside buildSaveObject and replay.
// One transaction replaces the previous snapshot only after a successful write.
const RECOVERY_DB_NAME = 'vagabond-save-recovery'
const RECOVERY_STORE = 'manualSaves'
const RECOVERY_KEY = 'latest'
const SAVE_DOWNLOAD_URL_LIFETIME_MS = 60000
let recoverySaveQueue = Promise.resolve()

function recoverySaveTransaction(mode, operation) {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB is unavailable')); return }
    const request = window.indexedDB.open(RECOVERY_DB_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(RECOVERY_STORE))
        request.result.createObjectStore(RECOVERY_STORE)
    }
    let blocked = false
    request.onblocked = () => { blocked = true; reject(new Error('Local save database is blocked')) }
    request.onerror = () => reject(request.error || new Error('Cannot open local save database'))
    request.onsuccess = () => {
      const db = request.result
      if (blocked) { db.close(); return }
      try {
        const transaction = db.transaction(RECOVERY_STORE, mode)
        let result
        transaction.oncomplete = () => { db.close(); resolve(result) }
        transaction.onabort = () => { db.close(); reject(transaction.error || new Error('Local save transaction aborted')) }
        const action = operation(transaction.objectStore(RECOVERY_STORE))
        action.onsuccess = () => { result = action.result }
        // Request errors abort the transaction; success is only reported on commit.
      } catch (err) { db.close(); reject(err) }
    }
  })
}

function storeRecoverySave(json, version) {
  // Preserve click order even when several saves are requested before IndexedDB opens.
  const write = recoverySaveQueue.then(() => recoverySaveTransaction('readwrite', store =>
    store.put({version, json}, RECOVERY_KEY)))
  recoverySaveQueue = write.catch(() => {})
  return write
}

function readRecoverySave() {
  return recoverySaveQueue.then(() => recoverySaveTransaction('readonly', store => store.get(RECOVERY_KEY)))
}

function refreshRecoverySaveButton() {
  const button = document.getElementById('btnRaceRecover')
  button.hidden = true
  return readRecoverySave().then(record => {
    if (raceOpen && record?.version === SAVE_VERSION && typeof record.json === 'string')
      button.hidden = false
  }).catch(() => {}) // Storage may be unavailable in private/restricted browsing.
}

async function loadRecoverySave() {
  if (!raceOpen || worldGenerating) return
  const button = document.getElementById('btnRaceRecover')
  if (button.disabled) return
  button.disabled = true
  try {
    const record = await readRecoverySave()
    if (!raceOpen || worldGenerating) return
    if (record?.version !== SAVE_VERSION || typeof record.json !== 'string')
      throw new Error('No local save with the current game format was found.')
    loadGameFromObject(JSON.parse(record.json))
  } catch (err) {
    console.error(err)
    window.alert('Failed to load local save: ' + (err?.message || err))
  } finally {
    button.disabled = false
  }
}

function requestSaveDownload(json, filename) {
  const blob = new Blob([json], {type: 'application/json'})
  const url = URL.createObjectURL(blob)
  let anchor, requested = false
  try {
    anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    requested = true
  } finally {
    if (anchor) anchor.remove()
    // Android download managers may consume the Blob URL after click returns.
    if (requested) setTimeout(() => URL.revokeObjectURL(url), SAVE_DOWNLOAD_URL_LIFETIME_MS)
    else URL.revokeObjectURL(url)
  }
}

function saveGame() {
  stopAutoFight()
  if (autoFightExchangePending) {
    log('Finish the current attack before saving.', 'info')
    return
  }
  if (replayPlaying) {
    log('Cannot save while watching a replay.', 'info')
    return
  }
  // Chain of Fate is action-local; never export a partially resolved chain
  // between asynchronous follow-up strikes. Ordinary stable saves are unchanged.
  if (ArtifactOmens.pendingChainAction()) {
    log('Finish the current action before saving.', 'info')
    return
  }
  let json
  try {
    json = JSON.stringify(buildSaveObject())
  } catch (err) {
    console.error(err)
    log('Failed to save the game.', 'bad')
    window.alert('Failed to save the game: ' + (err?.message || err))
    return
  }
  // Request the download synchronously while the button's user activation is
  // still valid. Do not wait for the database or claim the browser wrote a file.
  const ts = new Date().toISOString().replace(/[:.]/g, '-')
  let downloadError = null
  try {
    requestSaveDownload(json, `vagabond-save-${ts}.json`)
    log('Save download requested.', 'info')
  } catch (err) {
    downloadError = err
    console.error(err)
  }
  return storeRecoverySave(json, SAVE_VERSION).then(() => {
    log(`Game saved locally. Version: ${self.VAGABOND_BUILD_VERSION}`, 'good')
    if (raceOpen) refreshRecoverySaveButton()
    if (downloadError) {
      log('Save download failed; the local save is available.', 'bad')
      window.alert('Save download failed: ' + (downloadError?.message || downloadError) +
        '\nYour game was saved locally. Use Load local save on character selection to recover it.')
    }
  }, err => {
    console.error(err)
    if (downloadError) {
      log('Failed to save the game.', 'bad')
      window.alert('Failed to save the game: ' + (downloadError?.message || downloadError) +
        '\nLocal backup also failed: ' + (err?.message || err))
    } else {
      log('Local save failed. Check that the downloaded save file exists.', 'bad')
    }
  })
}

function loadGameFromObject(data, opts = {}) {
  if (autoFightExchangePending) throw new Error('Finish the current attack before loading.')
  stopAutoFight()
  WanderingTravellers.resetDebugCycle()
  toggleTrade(false)
  serviceNpc = null
  ArtifactOmens.endAction()
  ArtifactSpirits.clearLinkDeath()
  setAutoForage(false)
  clearLevelUpPopup()
  closeNpcMenu()
  Campfires.close()
  Crafting.close(true)
  clearAutoPath()
  const isReplayInit = !!opts.isReplayInit
  if (!data || typeof data !== 'object' || (!Array.isArray(data.map) && typeof data.map !== 'string')) {
    throw new Error('That does not look like a Vagabond save file.')
  }
  if (data.version !== SAVE_VERSION) {
    throw new Error('This save uses a different game format. Please start a new world.')
  }
  ArtifactWayfaring.validate(data.player?.wayfaring,data.player?.inventory)
  ArtifactOmens.validate(data.player?.omens,data.mapWidth,data.mapHeight)
  if (!Array.isArray(data.npcs) || data.npcs.some(n=>n.traveller &&
      (!['poor','modest','average','wealthy','rich'].includes(n.wealth) ||
       !Number.isSafeInteger(n.stockBudget) || n.stockBudget<100 || n.stockBudget>2500 ||
       !Array.isArray(n.stock) || n.stock.some(it=>!it || typeof it.kind!=='string'))))
    throw new Error('Invalid wandering merchant stock')
  ArtifactSpirits.validate(data.player?.spirits,data.player?.inventory,data.player.omens,data)
  if (typeof data.player.witchMet !== 'boolean' ||
      typeof data.player.witchUnlocked !== 'boolean' ||
      typeof data.player.witchFreeService !== 'boolean' ||
      !Number.isSafeInteger(data.player.witchWardTurns) ||
      data.player.witchWardTurns < 0 || data.player.witchWardTurns > 100 ||
      (data.player.witchUnlocked && !data.player.witchMet) ||
      (data.player.witchFreeService && !data.player.witchUnlocked))
    throw new Error('Invalid saved Witch state')
  if (!Array.isArray(data.enemies) ||
      data.enemies.some(enemy => !enemy ||
        ![null,'ordinary','witch'].includes(enemy.poisonStrength)))
    throw new Error('Invalid saved venom strength')
  if (!Array.isArray(data.player.curseDebuffs) || data.player.curseDebuffs.some(d=>
      !Number.isSafeInteger(d.curseSourceId) || d.curseSourceId<=0 || d.curseSourceId>data.player.omens.curseSourceSerial))
    throw new Error('Invalid saved artifact curse provenance')
  ArtifactGeomancy.verifyCairnInventory(data.player?.inventory,data.player?.equip)
  // Stone lifetime, underlays, and mining progress affect future movement.
  // Reject missing fields rather than silently accepting an incompatible save.
  ArtifactGeomancy.restore(data.geomancyWorld)
  ArtifactProfanum.restore(data.tripwire,data.mapWidth,data.mapHeight)
  ArtifactProfanum.restoreGrease(data.grease,data.mapWidth,data.mapHeight)
  ArtifactProfanum.validatePersona(data.player)
  ArtifactCraftwork.validateMadness(data)
  ArtifactCraftwork.validateShields(data)
  ArtifactCraftwork.validateWeapons(data)
  ArtifactCunning.validate(data)
  Crafting.validateSaved(data)
  Waterskins.validateSaved(data)
  if (!Array.isArray(data.enemies) || data.enemies.some(e=>
      !Number.isInteger(e.geomancyBuriedUntil) || e.geomancyBuriedUntil<0))
    throw Error('Invalid saved Earthmaw monster state')
  for (const e of data.enemies) ArtifactProfanum.validateEnemyState(e)
  if ([data.player,...data.enemies].some(e => e.profanumProneActions !== undefined &&
      (!Number.isInteger(e.profanumProneActions) || e.profanumProneActions < 0 ||
        e.profanumProneActions > artifactRule('tripwire','proneActions'))))
    throw new Error('Invalid saved Profanum knockdown')
  if (typeof data.player?.highscoresDisqualified !== 'boolean') {
    throw new Error('Save data is missing Highscores eligibility.')
  }
  if (!Array.isArray(data.worldKilledSpecies) || data.worldKilledSpecies.some(species => typeof species !== 'string')) {
    throw new Error('Save data is missing valid world species history.')
  }
  // A load (manual, or the internal rewind-to-start a replay performs)
  // always supersedes whatever playback might currently be running.
  if (!Number.isSafeInteger(data.worldCycleStartTurn) || data.worldCycleStartTurn < 0 ||
      data.worldCycleStartTurn > data.turnCount)
    throw new Error('Invalid saved world clock.')
  stopReplayPlayback()
  inspectedDungeonLocks = new Set(data.inspectedDungeonLocks)
  AdaptivePlayerTrolling.restore(data.adaptivePlayerTrolling)
  collectiveMindFloors = structuredClone(data.collectiveMindFloors || {})
  applyWorldTraits(Array.isArray(data.worldTraits) ? data.worldTraits : data.worldTrait ? [data.worldTrait] : [])
  if (!isReplayInit && !opts.isReplayRestore) {
    preReplaySnapshot = null
    preReplayCounters = null
  }

  // Older saves predate dimension metadata; their worlds share the current
  // width, while the encoded map length determines their original height.
  const savedWidth = data.mapWidth ?? (Array.isArray(data.map) ? data.map[0]?.length : MAP_W)
  const savedHeight = data.mapHeight ?? (Array.isArray(data.map)
    ? data.map.length
    : rleDecode(data.map).length / savedWidth)
  if (!Number.isInteger(savedWidth) || !Number.isInteger(savedHeight) ||
      savedWidth <= 0 || savedHeight <= 0) {
    throw new Error('Save file map dimensions do not match.')
  }
  const configuredWidth = MAP_W, configuredHeight = MAP_H
  MAP_W = savedWidth
  MAP_H = savedHeight
  const decoded = decodeTileGrid(data.map, 'grass')
  if (!decoded) {
    MAP_W = configuredWidth
    MAP_H = configuredHeight
  }
  if (!decoded) throw new Error('Save file map dimensions do not match.')
  surfaceMap = decoded
  // Save/replay restores the world size as well as the current map. Subsequent
  // world-level operations must not fall back to the default L dimensions.
  unrotatedWorldWidth = savedWidth
  unrotatedWorldHeight = savedHeight
  dwarvenRuin = null
  for (let y = 0; y < MAP_H && !dwarvenRuin; y++) for (let x = 0; x < MAP_W; x++) {
    if (surfaceMap[y][x] === 'dwarvengate') {
      dwarvenRuin = {x, y, caveIndex: -1}
      break
    }
  }
  tileUnderlays = (data.tileUnderlays && typeof data.tileUnderlays === 'object')
    ? Object.assign({}, data.tileUnderlays) : {}
  rubbleStrikes = {...(data.rubbleStrikes || {})}
  grasslandTrees = new Set(Array.isArray(data.grasslandTrees) ? data.grasslandTrees : [])
  // Saves from before v8 did not record the transparent tile's base terrain.
  // Taiga is always generated from snow; old graves get a nearby hill/terrain
  // fallback so they do not render as a solid black square.
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const tileKey = surfaceMap[y][x]
      const k = keyXY(x, y)
      if (tileKey === 'taiga' && !tileUnderlays[k]) tileUnderlays[k] = 'snow'
      if (tileKey === 'grave' && !tileUnderlays[k]) {
        let fallback = null
        for (const [dx, dy] of DIRS8) {
          const nx = x + dx, ny = y + dy
          if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue
          const neighbor = surfaceMap[ny][nx]
          if (neighbor === 'hill') {
            fallback = 'hill'
            break
          }
          if (!fallback && TILE[neighbor] && TILE[neighbor].walk) fallback = neighbor
        }
        tileUnderlays[k] = fallback || 'grass'
      }
    }
  }
  caves = Array.isArray(data.caves) ? data.caves : []
  caves = caves.map(c => ({
    ...c,
    entrances: Array.isArray(c.entrances) && c.entrances.length
      ? c.entrances
      : [{x: c.x, y: c.y}],
  }))
  cryptCaveIndex = caves.findIndex(c => c.crypt)
  if (cryptCaveIndex >= 0) {
    const cryptEntrance = caves[cryptCaveIndex].entrances[0]
    if (surfaceMap[cryptEntrance.y]?.[cryptEntrance.x]) surfaceMap[cryptEntrance.y][cryptEntrance.x] = 'ruinedchapel'
  }
  // The surface gate still has a z:-1 link cave, but the fort itself lives
  // on chain depth 3 (z:-3). Its real caveIndex is restored after deepLevels
  // have been decoded below.
  if (dwarvenRuin) {
    dwarvenRuin.caveIndex = -1
    dwarvenRuin.level = -3
  }
  caveMaps = (data.caveMaps || []).map(cm => decodeTileGrid(cm, 'cavewall') || blankCaveMap())
  if (cryptCaveIndex >= 0 && caveMaps[cryptCaveIndex]) {
    const crypt = caves[cryptCaveIndex]
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      const key = keyXY(x, y), tile = caveMaps[cryptCaveIndex][y][x]
      if (tile === 'grave') caveMaps[cryptCaveIndex][y][x] = 'coffin'
      else if (tile === 'cavefloor') caveMaps[cryptCaveIndex][y][x] = 'cryptfloor'
    }
    // Current saves retain the generated inscription-to-coffin assignment.
    // Re-stamp declared burial tiles without reassigning those inscriptions.
    for (const key of crypt.graves) {
      const [x, y] = key.split(',').map(Number)
      if (caveMaps[cryptCaveIndex][y]?.[x] !== undefined) caveMaps[cryptCaveIndex][y][x] = 'coffin'
    }
  }
  for (let i = 0; i < caveMaps.length; i++) {
    const entrances = caves[i] && caves[i].entrances ? caves[i].entrances : []
    for (const entrance of entrances) {
      if (caveMaps[i][entrance.y] && caveMaps[i][entrance.y][entrance.x] !== undefined) {
        caveMaps[i][entrance.y][entrance.x] = surfaceMap[entrance.y]?.[entrance.x] === 'dwarvengate' ? 'dwarvengate' : 'caveentrance'
      }
    }
  }
  undergroundMap = blankCaveMap()
  for (const cm of caveMaps) {
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      if (cm[y][x] !== 'cavewall') undergroundMap[y][x] = cm[y][x]
    }
  }
  // Crypt burial positions are authoritative descriptor data. Re-stamp
  // them after merging so the final map matches the crypt layout.
  if (cryptCaveIndex >= 0) {
    for (const key of caves[cryptCaveIndex].graves || []) {
      const [x, y] = key.split(',').map(Number)
      if (undergroundMap[y]?.[x] !== undefined) undergroundMap[y][x] = 'coffin'
    }
  }
  // See generateCaves(): overlapping cave floors can clobber a
  // neighboring cave's entrance tile during the merge above, so re-stamp
  // every declared entrance last.
  for (const cave of caves) {
    for (const entrance of cave.entrances || []) {
      if (undergroundMap[entrance.y] && undergroundMap[entrance.y][entrance.x] !== undefined) {
        undergroundMap[entrance.y][entrance.x] = surfaceMap[entrance.y]?.[entrance.x] === 'dwarvengate' ? 'dwarvengate' : 'caveentrance'
      }
    }
  }
  // Rebuild each generic-chain level from its encoded local maps. Dwarven
  // Ruins floors use one persistent local map per floor, so keep the shared
  // map and that local map as the same object: future terrain-state changes
  // (doors, mechanisms, traps) then serialize through the existing caveMaps
  // field without a parallel copy drifting out of sync.
  deepLevels = (Array.isArray(data.deepLevels) ? data.deepLevels : []).map((lvlData, levelIndex, allLevels) => {
    const isDwarvenRuins = lvlData.dungeonPackage === 'dwarvenRuins'
    const isMine = lvlData.dungeonPackage === 'dwarvenMines'
    const entranceTile = (x, y) => levelIndex === 1 && dwarvenRuin &&
      x === dwarvenRuin.x && y === dwarvenRuin.y ? 'dwarvenfortexit' : 'caveup'
    const lvlCaveMaps = (lvlData.caveMaps || []).map(cm => decodeTileGrid(cm, 'cavewall') || blankCaveMap())
    let lvlCaves = Array.isArray(lvlData.caves) ? lvlData.caves : []
    lvlCaves = lvlCaves.map(c => ({
      ...c,
      entrances: Array.isArray(c.entrances) && c.entrances.length ? c.entrances : [{x: c.x, y: c.y}],
    }))

    // The ordinary z:-2 caves and Dwarven Fort predate explicit transition
    // tiles in their descriptors, so their declared entrances are still
    // re-stamped. New Ruins floors already encode dwarven stairs exactly and
    // must not have those tiles replaced with generic cave stairs.
    if (!isDwarvenRuins && !isMine && lvlData.kind !== 'unused') {
      for (let i = 0; i < lvlCaveMaps.length; i++) {
        const entrances = lvlCaves[i] ? lvlCaves[i].entrances : []
        for (const entrance of entrances) {
          if (lvlCaveMaps[i][entrance.y] && lvlCaveMaps[i][entrance.y][entrance.x] !== undefined) {
            lvlCaveMaps[i][entrance.y][entrance.x] = entranceTile(entrance.x, entrance.y)
          }
        }
      }
    }

    let lvlMap
    if ((isDwarvenRuins || isMine || lvlData.kind === 'unused') && lvlCaveMaps.length === 1) {
      lvlMap = lvlCaveMaps[0]
    } else {
      lvlMap = blankCaveMap()
      for (const cm of lvlCaveMaps) {
        for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
          if (cm[y][x] !== 'cavewall') lvlMap[y][x] = cm[y][x]
        }
      }
      // Optional connectors are shared-map floor cells only. Do not paint
      // them into source caveMaps: silhouette geometry and burrow color identity
      // must survive save/load unchanged.
      if (levelIndex === 0) for (const link of lvlData.links) {
        for (const p of link.cells) {
          if (lvlMap[p.y]?.[p.x] !== 'cavewall')
            throw new Error('Invalid saved deep-cave connector overlap')
          lvlMap[p.y][p.x] = 'cavefloor2'
        }
        const connectorKeys=new Set(link.cells.map(p=>`${p.x},${p.y}`))
        for(const p of link.waterCells || []){
          const tile=lvlMap[p.y]?.[p.x]
          if(tile!=='cavewall' && !(tile==='cavefloor2' && connectorKeys.has(`${p.x},${p.y}`)))
            throw new Error('Invalid saved deep-cave connector water overlap')
          lvlMap[p.y][p.x]='water'
        }
      }
      if (!isDwarvenRuins && !isMine && lvlData.kind !== 'unused') {
        for (const cave of lvlCaves) {
          for (const entrance of cave.entrances || []) {
            if (lvlMap[entrance.y] && lvlMap[entrance.y][entrance.x] !== undefined) {
              lvlMap[entrance.y][entrance.x] = entranceTile(entrance.x, entrance.y)
            }
          }
        }
      }
    }

    const lvlDiscovered = decodeBoolGrid(lvlData.discovered) || Array.from({length: MAP_H}, () => new Array(MAP_W).fill(false))
    const dungeonFloor = Number.isInteger(lvlData.dungeonFloor) ? lvlData.dungeonFloor : null
    const floorCount = Number.isInteger(lvlData.floorCount) ? lvlData.floorCount : null
    const progress = Number.isFinite(lvlData.progress) ? lvlData.progress : 0
    return {
      map: lvlMap,
      traps: structuredClone(lvlData.traps),
      hazards: structuredClone(lvlData.hazards),
      treasureLevers: structuredClone(lvlData.treasureLevers || []),
      crates: structuredClone(lvlData.crates),
      caveMaps: lvlCaveMaps,
      caves: lvlCaves,
      links: structuredClone(lvlData.links || []),
      complexes: structuredClone(lvlData.complexes || []),
      territories: structuredClone(lvlData.territories || []),
      discovered: lvlDiscovered,
      kind: lvlData.kind || (isDwarvenRuins ? 'dwarvenRuins' : isMine ? 'dwarvenMines' : levelIndex === 1 ? 'dwarvenFort' : 'caves'),
      dungeonPackage: lvlData.dungeonPackage || lvlCaves[0]?.dungeonPackage || null,
      importedDungeonLevel: !!lvlData.importedDungeonLevel,
      importedDungeonSource: structuredClone(lvlData.importedDungeonSource || null),
      importedLibraryRooms: structuredClone(lvlData.importedLibraryRooms || []),
      mineUpstairs: structuredClone(lvlData.mineUpstairs || null),
      mineDownstairs: structuredClone(lvlData.mineDownstairs || null),
      mineCagePad: structuredClone(lvlData.mineCagePad || null),
      mineTransitions: structuredClone(lvlData.mineTransitions || null),
      mineExcavations: structuredClone(lvlData.mineExcavations || []),
      minePockets: structuredClone(lvlData.minePockets || []),
      mineMineralValue: lvlData.mineMineralValue ?? null,
      mineMineralBudget: lvlData.mineMineralBudget ?? null,
      rooms: structuredClone(lvlData.rooms || lvlCaves[0]?.rooms || []),
      roomGraph: structuredClone(lvlData.roomGraph || lvlCaves[0]?.roomGraph || null),
      progressionKey: structuredClone(lvlData.progressionKey || null),
      vaults: structuredClone(lvlData.vaults || lvlCaves[0]?.vaults || []),
      landmarks: structuredClone(lvlData.landmarks || lvlCaves[0]?.landmarks || []),
      encounterFamilies: Array.isArray(lvlData.encounterFamilies)
        ? lvlData.encounterFamilies.slice()
        : (Array.isArray(lvlCaves[0]?.encounterFamilies) ? lvlCaves[0].encounterFamilies.slice() : []),
      expectedChampions: Number.isInteger(lvlData.expectedChampions)
        ? lvlData.expectedChampions
        : (Number.isInteger(lvlCaves[0]?.expectedChampions) ? lvlCaves[0].expectedChampions : null),
      artifactRoomId: lvlData.artifactRoomId || lvlCaves[0]?.artifactRoomId || null,
      ...(dungeonFloor !== null ? {dungeonFloor, floorCount, progress} : {})
    }
  })

  // Older imported Ruins saves inferred doors with the obsolete, stricter
  // rule. Add missing doors in place while preserving every opened/breached
  // door and every other terrain change already recorded in the save.
  if (typeof DwarvenRuinsLevels !== 'undefined')
    for (let levelIndex = 0; levelIndex < deepLevels.length; levelIndex++) {
      const level = deepLevels[levelIndex]
      DwarvenRuinsLevels.repairPassages(level)
      DwarvenRuinsLevels.repairFortifications(level)
      if (level.importedDungeonLevel) {
        const meta = level.importedDungeonSource, entrances = level.caves?.[0]?.entrances || []
        // Saves written while carved passages still used walkable marble
        // centres are migrated to the complete rubble collapse now.
        if (meta?.carvedPassage?.length && entrances.length === 2) {
          const sdx = meta.exit.x - meta.entry.x, sdy = meta.exit.y - meta.entry.y
          const wdx = entrances[1].x - entrances[0].x, wdy = entrances[1].y - entrances[0].y
          let turns = -1
          for (let t = 0; t < 4; t++) {
            const rx = t === 0 ? sdx : t === 1 ? -sdy : t === 2 ? -sdx : sdy
            const ry = t === 0 ? sdy : t === 1 ? sdx : t === 2 ? -sdy : -sdx
            if (rx === wdx && ry === wdy) { turns = t; break }
          }
          if (turns >= 0) for (const p of meta.carvedPassage) {
            const dx = p.x - meta.entry.x, dy = p.y - meta.entry.y
            const rx = turns === 0 ? dx : turns === 1 ? -dy : turns === 2 ? -dx : dy
            const ry = turns === 0 ? dy : turns === 1 ? dx : turns === 2 ? -dy : -dx
            const wx = entrances[0].x + rx, wy = entrances[0].y + ry
            if (level.map[wy]?.[wx] === 'marble') level.map[wy][wx] = 'dwarvenrubble'
          }
        }
        // Run door inference after all terrain repairs: add doorway panels
        // that now qualify and remove old dead-end doors with solid wall on
        // one side (or with a flanking wall surrounded on the wrong sides).
        DwarvenRuinsLevels.repairDoors(level)
        const z = chainZForDepth(levelIndex + 2)
        for (let y = 0; y < level.map.length; y++) for (let x = 0; x < level.map[y].length; x++) {
          if (level.map[y][x] === 'dwarvenrubble')
            tileUnderlays[tileUnderlayKey(x, y, z)] = 'marble'
          else if (level.map[y][x] === 'boulder' && !tileUnderlays[tileUnderlayKey(x, y, z)] &&
              typeof importedBoulderUnderlay === 'function')
            tileUnderlays[tileUnderlayKey(x, y, z)] = importedBoulderUnderlay(level.map, x, y)
        }
      }
    }

  dungeonShortcuts = structuredClone(data.dungeonShortcuts)

  // The shortcut registry is authoritative for persistent lever state. Reassert
  // the pulled terrain at the registered coordinate after map decoding so saves
  // written while lava and dwarvenleverpulled shared a tile code restore both
  // terrains correctly without changing any display glyphs.
  for (const shortcut of (dungeonShortcuts || [])) {
    if (shortcut?.packageId !== 'dwarvenRuins' || !shortcut.unlocked || !shortcut.lever) continue
    const leverDepth = chainDepthForZ(shortcut.lever.z)
    const leverMap = depthUndergroundMap(leverDepth)
    if (leverMap?.[shortcut.lever.y]?.[shortcut.lever.x] !== undefined) {
      leverMap[shortcut.lever.y][shortcut.lever.x] = 'dwarvenleverpulled'
    }
  }
  // Cage platform artwork is derived from the single saved unlock flag; it
  // must not depend on which floor was active when the save was written.
  if (dwarvenMinesCageShortcut())
    setDwarvenMinesCageUnlocked(dwarvenMinesCageShortcut().unlocked)

  if (dwarvenRuin && deepLevels[1]) {
    const fortCaveIndex = deepLevels[1].caves.findIndex(c =>
      (c.entrances || []).some(e => e.x === dwarvenRuin.x && e.y === dwarvenRuin.y)
    )
    dwarvenRuin.caveIndex = fortCaveIndex
    dwarvenRuin.level = -3
  }

  cryptLevel2 = null
  if (data.cryptLevel2) {
    const lvlMap = decodeTileGrid(data.cryptLevel2.map, 'cavewall')
    if (lvlMap) {
      const lvlDiscovered = decodeBoolGrid(data.cryptLevel2.discovered) || Array.from({length: MAP_H}, () => new Array(MAP_W).fill(false))
      cryptLevel2 = {
        map: lvlMap, discovered: lvlDiscovered,
        x: data.cryptLevel2.x, y: data.cryptLevel2.y,
        trapSprung: !!data.cryptLevel2.trapSprung, trapPos: data.cryptLevel2.trapPos || null,
      }
    }
  }
  treasureMapSpot = (data.treasureMapSpot && Number.isFinite(data.treasureMapSpot.x)) ? data.treasureMapSpot : null
  treasureMapUnearthed = !!data.treasureMapUnearthed
  const decodedDiscovered = decodeBoolGrid(data.discovered)
  if (decodedDiscovered) {
    discovered = decodedDiscovered
  } else {
    // older save from before fog-of-war existed - start fresh, the player's
    // current surroundings get marked seen automatically by the render() below
    initDiscovered()
  }
  undergroundDiscoveredL1 = decodeBoolGrid(data.undergroundDiscovered) || Array.from({length: MAP_H}, () => new Array(MAP_W).fill(false))

  tower = structuredClone(data.tower)
  towerLevels = data.towerLevels.map(level => ({map: decodeTileGrid(level.map, 'towervoid'),
    discovered: decodeBoolGrid(level.discovered)}))
  TowerMaze.restore(data.towerMaze)
  // Resolve currentZ/map/currentCave for whatever z the save was on.
  // New saves also record currentLevelKind because z:-2 is shared by the
  // generic deep cave map and the crypt's dedicated second map. Older saves
  // used z:-2 exclusively for crypt2, so they retain that interpretation.
  let savedZ = typeof data.currentZ === 'number' ? data.currentZ : 0
  const savedKind = typeof data.currentLevelKind === 'string' ? data.currentLevelKind : null
  // Migrate the old generic chain numbering: z:-3 -> z:-2, z:-4 -> z:-3.
  if (!savedKind && savedZ === -3) savedZ = -2
  else if (!savedKind && savedZ === -4) savedZ = -3
  const savedChainDepth = chainDepthForZ(savedZ)
  const savedChainMap = savedChainDepth ? depthUndergroundMap(savedChainDepth) : null
  const loadCrypt2 = savedKind === 'crypt2' || (!savedKind && data.currentZ === -2)
  if (savedZ > 0 && towerLevels[savedZ-1]) {
    currentZ = savedZ
    map = towerLevels[savedZ-1].map
    undergroundDiscovered = towerLevels[savedZ-1].discovered
    currentCave = -1
  } else if (loadCrypt2 && cryptLevel2) {
    currentZ = -2
    map = cryptLevel2.map
    currentCave = -1
    undergroundDiscovered = cryptLevel2.discovered
  } else if (savedChainDepth && savedChainMap) {
    currentZ = savedZ
    map = savedChainMap
    currentCave = savedChainDepth === 1 ? data.currentCave : -1
    undergroundDiscovered = depthUndergroundDiscovered(savedChainDepth)
  } else {
    currentZ = 0
    map = surfaceMap
    currentCave = -1
    undergroundDiscovered = undergroundDiscoveredL1
  }
  // Foraged forest and dug sand both affect minimap colors. Restore their
  // saved state before rebuilding the cached minimap bases.
  foragedTiles = new Set(Array.isArray(data.foragedTiles) ? data.foragedTiles : [])
  dugSandTiles = new Set(Array.isArray(data.dugSandTiles) ? data.dugSandTiles : [])

  spawnPoint = {x: data.spawnPoint.x, y: data.spawnPoint.y}
  rngState = data.rngState | 0
  if (Number.isInteger(data.worldSeed)) WORLD_SEED = data.worldSeed
  Object.assign(worldEdgesReached, data.worldEdgesReached || {})
  beastTracks = new Map(data.beastTracks.map(track => [keyXY(track.x, track.y), {...track}]))
  caveSpoor = data.caveSpoor.map(track=>({...track}))
  turnCount = data.turnCount
  worldCycleStartTurn = data.worldCycleStartTurn
  surfaceDepartureTurn = data.surfaceDepartureTurn
  consecutiveWaitTurns = data.consecutiveWaitTurns
  oldHunterQuestSerial = data.oldHunterQuestSerial
  oldHunterQuest = data.oldHunterQuest || null
  fishermanQuest = data.fishermanQuest || null
  fishermanHut = data.fishermanHut || null
  // Current saves preserve exact quest targets and progress.

  // The generated village center is gameplay state: several quest/world rules use
  // distance from this exact origin. Reconstructing it from the first village tile
  // can choose a different coordinate and desynchronize save/replay decisions.
  villageCenter = data.villageCenter ? {x: data.villageCenter.x, y: data.villageCenter.y} : null

  // bigBellPos likewise isn't stored explicitly - recover it from the
  // restored map so the Drunk's rumor line still points the right way.
  bigBellPos = null
  outer2:
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (map[y][x] === 'bigbell') {
          bigBellPos = {x, y}
          break outer2
        }
      }
    }

  Object.assign(player, data.player)
  player.nextPatrolFootstepTurn = data.player.nextPatrolFootstepTurn ?? 0
  restoreNewsMemory(data.newsMemory)
  player.wayfaring = structuredClone(data.player.wayfaring)
  player.omens = structuredClone(data.player.omens)
  player.spirits = structuredClone(data.player.spirits)
  Frostwalker.restore()
  ArtifactGeomancy.resetDerivedState()
  ArtifactGeomancy.syncLodestone(true)
  miningSurfaceProgress = {...data.miningSurfaceProgress}
  miningLastEchoTurn = data.miningLastEchoTurn
  player.mining = data.player.mining
  player.miningXpUnits = data.player.miningXpUnits
  player.minedSurfaceStones = data.player.minedSurfaceStones
  player.miningArmedTarget = data.player.miningArmedTarget
  player.miningTutorialSeen = data.player.miningTutorialSeen
  player.combatSkills = {...data.player.combatSkills}
  player.combatSkillXp = {...data.player.combatSkillXp}
  player.killsBySpecies = {...data.player.killsBySpecies}
  if (typeof data.player.bestiaryZ5EncounterResolved !== 'boolean')
    throw new Error('Invalid saved z:-5 bestiary encounter state')
  player.bestiaryZ5EncounterResolved = data.player.bestiaryZ5EncounterResolved
  player.strongestEnemyKilled = data.player.strongestEnemyKilled ? structuredClone(data.player.strongestEnemyKilled) : null
  player.swimming = data.player.swimming || 0
  // Older completed saves awarded this character before reward tracking existed.
  player.fishermanRewardClaimed = data.player.fishermanRewardClaimed ??
    (fishermanQuest?.state === 'completed' && (player.swimming > 0 || raceHas('swims')))
  player.fishermanLessonPending = !!data.player.fishermanLessonPending && !player.fishermanRewardClaimed
  player.fishermanFishGiftGiven = data.player.fishermanFishGiftGiven ??
    (player.fishermanRewardClaimed || player.fishermanLessonPending)
  player.swimmingPractice = data.player.swimmingPractice || 0
  player.swimTurns = data.player.swimTurns || 0
  player.drowning = !!data.player.drowning
  player.swimPosition = data.player.swimPosition || null
  player.characterId = typeof data.player.characterId === 'string' ? data.player.characterId : null
  player.totalXpEarned = Number.isFinite(data.player.totalXpEarned) ? data.player.totalXpEarned : 0
  player.lastTempleHealXp = Number.isFinite(data.player.lastTempleHealXp) ? data.player.lastTempleHealXp : player.totalXpEarned
  bellReturnedToChapel = !!data.bellReturnedToChapel
  bellRung = !!data.bellRung
  ancientBellLichSpawned = !!data.ancientBellLichSpawned
  isMausoleumDiscovered = !!(data.mausoleumDiscovered ?? data.isMausoleumDiscovered)
  mausoleumHutPos = data.mausoleumHutPos && Number.isFinite(data.mausoleumHutPos.x) && Number.isFinite(data.mausoleumHutPos.y)
    ? {x: data.mausoleumHutPos.x, y: data.mausoleumHutPos.y}
    : null
  // Tombstone metadata must be restored before hut reconciliation so the
  // anomalous dwarven name can identify the matching hut.
  cemeteryTombstones = (data.cemeteryTombstones && typeof data.cemeteryTombstones === 'object') ? data.cemeteryTombstones : {}
  villageHuts = Array.isArray(data.villageHuts) ? data.villageHuts : villageHuts
  reconcileVillageHuts()
  syncMausoleumHutToOddTombstone()
  // The mausoleum is not part of caveMaps. Re-stamp its generated footprint
  // in the original orientation, but leave saved loot (including opened chests)
  // untouched. Rotation is game state, never inferred from animation timing.
  const mausoleumHut = villageHuts.find(h => h.mausoleum)
  mausoleumQuarterTurns = Number.isInteger(data.mausoleumQuarterTurns) && data.mausoleumQuarterTurns >= 0 && data.mausoleumQuarterTurns < 4
    ? data.mausoleumQuarterTurns
    : mausoleumHut ? inferMausoleumQuarterTurns(mausoleumHut, data.groundItems, undergroundDiscoveredL1) : 0
  mausoleumMap = null
  initializeMausoleum({restore: true})
  // The saved shared z:-1 terrain is authoritative. Local cave maps, maze
  // patches and mausoleum metadata have already been restored above; loading
  // the final grid last preserves terrain edits not owned by any local cave.
  // Update in place because `map` can already reference `undergroundMap`.
  if (data.undergroundMap !== undefined) {
    const restoredShallow = decodeTileGrid(data.undergroundMap, 'cavewall')
    if (!restoredShallow) throw new Error('Save file shallow map dimensions do not match.')
    for (let y = 0; y < MAP_H; y++) undergroundMap[y] = restoredShallow[y]
  }
  rebuildMinimapBases()
  // Reconcile progression for saves made before the explicit quest fields
  // existed, or saves where only one side of the event was serialized.
  if (!bellRung && Array.isArray(data.npcs) && data.npcs.some(n => n.name === 'Ancient Lich')) bellRung = true
  if (bellRung) bellReturnedToChapel = true
  // pre-v7 saves have no race/name - those characters were all plain humans
  if (!RACES.some(r => r.id === player.race)) player.race = DEFAULT_RACE
  if (typeof player.name !== 'string' || !player.name.trim()) player.name = 'Vagabond'
  if (!isReplayInit) Graveyard.reconcileDeathCount(player, WORLD_SEED)
  player.equip = (data.player && data.player.equip) || {weapon: null, shield: null, armor: null}
  player.inventory = (data.player && data.player.inventory) || []
  // Migrate saves from the earlier Black Key implementation, which
  // removed the key from inventory when it was equipped.
  player.equip.blackkey = player.equip.blackkey || null
  if (player.equip.blackkey && !player.inventory.some(i => i.kind === 'blackkey')) {
    addInventoryItem('blackkey')
  }
  if (player.equip.blackkey) {
    // The saved equipment and inventory are distinct JSON objects; restore
    // the shared identity so dropping a different Black Key keeps this one worn.
    player.equip.blackkey = player.inventory.find(i => i.kind === 'blackkey' &&
      i.replayId && i.replayId === player.equip.blackkey.replayId) ||
      player.inventory.find(i => i.kind === 'blackkey') || null
  }
  player.invisibleTurns = Number.isFinite(player.invisibleTurns) ? Math.max(0, player.invisibleTurns | 0) : 0
  if (typeof player.groundingArmed !== 'boolean')
    throw new Error('Invalid saved Grounding status')
  player.artifactBraveryCharge = player.artifactBraveryCharge === true
  for (const field of ['artifactRetributionStored','artifactBloodReservoirStored','artifactPainEaterHits',
    'artifactPainAttackBonus','artifactRhythmHitsThisAction','artifactLastStandUntilTurn',
    'artifactLastStandCooldownUntil','artifactSacredReadyTurn',
    'artifactDancerUntilTurn','artifactMaliceHits','artifactReaperStored',
    'artifactAlchemistTempHp','artifactAlchemistGuardDef','artifactAlchemistGuardHits']) {
    if (!Number.isFinite(player[field])) throw new Error('Invalid saved artifact combat state: ' + field)
  }
  player.artifactRiposteReady = player.artifactRiposteReady === true
  player.artifactRhythmGuardReady = player.artifactRhythmGuardReady === true
  player.artifactEvasionPrepared = player.artifactEvasionPrepared === true
  player.artifactMartialEvasionPending = player.artifactMartialEvasionPending === true
  player.artifactElusiveReady = player.artifactElusiveReady === true
  player.artifactVengefulPrecisionReady = player.artifactVengefulPrecisionReady === true
  if (!Number.isSafeInteger(player.artifactDancerUntilTurn) || player.artifactDancerUntilTurn < 0 ||
      !Number.isSafeInteger(player.artifactMaliceHits) || player.artifactMaliceHits < 0 ||
      !Number.isSafeInteger(player.artifactReaperStored) || player.artifactReaperStored < 0 ||
      (player.artifactMaliceTargetId !== null && typeof player.artifactMaliceTargetId !== 'string') ||
      (player.artifactReaperOriginId !== null && typeof player.artifactReaperOriginId !== 'string') ||
      !Number.isSafeInteger(player.artifactAlchemistTempHp) || player.artifactAlchemistTempHp < 0 ||
      !Number.isSafeInteger(player.artifactAlchemistGuardDef) || player.artifactAlchemistGuardDef < 0 ||
      !Number.isSafeInteger(player.artifactAlchemistGuardHits) || player.artifactAlchemistGuardHits < 0 ||
      player.artifactAlchemistGuardHits > artifactRule('alchemists_vest_guard','hitCharges'))
    throw new Error('Invalid saved artifact combat state')
  if (!Array.isArray(player.artifactSoulFedExpiries) ||
      !player.artifactSoulFedExpiries.every(Number.isSafeInteger)) throw new Error('Invalid saved Soul Fed state')
  if (!Array.isArray(player.artifactBoneplateExpiries) ||
      !player.artifactBoneplateExpiries.every(Number.isFinite)) throw new Error('Invalid saved Boneplate state')
  player.spiderWebSourceId = typeof player.spiderWebSourceId === 'string' ? player.spiderWebSourceId : null
  spiderWebOverlayStart = 0
  player.godMode = !!data.player.godMode
  player.godArtifactStockGranted = data.player.godArtifactStockGranted === true
  player.godCunningStockGranted = data.player.godCunningStockGranted === true
  player.highscoresDisqualified = data.player.highscoresDisqualified
  Highscores.reconcileExclusion(player, isReplayInit || !!opts.isReplayRestore)
  player.godInvisible = player.godMode && (typeof data.player.godInvisible === 'boolean'
    ? data.player.godInvisible : true)
  player.speedPotionTurns = Number.isFinite(player.speedPotionTurns) ? Math.max(0, player.speedPotionTurns | 0) : 0
  player.stoneSkinTurns = data.player.stoneSkinTurns
  player.stoneSkinBonus = data.player.stoneSkinBonus
  player.berserkTurns = data.player.berserkTurns
  player.berserkBonus = data.player.berserkBonus
  player.cunning = structuredClone(data.player.cunning)
  player.profanumProneActions = data.player.profanumProneActions || 0
  player.profanumPlayingDeadUntil = data.player.profanumPlayingDeadUntil
  player.profanumDisguise = structuredClone(data.player.profanumDisguise)
  player.deathShieldReady = data.player.deathShieldReady
  player.speedPotionBonus = data.player.speedPotionBonus
  player.poisonTurns = Math.max(0, Math.floor(player.poisonTurns))
  player.campRestProgress = data.player.campRestProgress
  player.crafting = structuredClone(data.player.crafting)
  player.makersMadness = structuredClone(data.player.makersMadness)
  player.orbitingShields = structuredClone(data.player.orbitingShields)
  player.animatedWeapons = structuredClone(data.player.animatedWeapons)
  player.berryRegenTurns = Number.isFinite(player.berryRegenTurns) ? Math.max(0, player.berryRegenTurns | 0) : 0
  player.curseDebuffs = Array.isArray(player.curseDebuffs) ? player.curseDebuffs : []
  player.weakenTurns = data.player.weakenTurns
  if (playerHasArtifactAbility('troglodyte')) ArtifactWayfaring.syncHealth()
  else artifactAlchemistClamp()
  player.slowTurns = data.player.slowTurns
  player.permadeath = !!player.permadeath
  tombstonesRemaining = Number.isFinite(data.tombstonesRemaining) ? Math.max(0, data.tombstonesRemaining | 0) : TOMBSTONE_INSCRIPTIONS.length
  tombstoneOrder = (Array.isArray(data.tombstoneOrder) && data.tombstoneOrder.length === TOMBSTONE_INSCRIPTIONS.length) ? data.tombstoneOrder.slice() : TOMBSTONE_INSCRIPTIONS.map((_, i) => i)
  // The saved assortment is authoritative, including depleted or empty stock.
  // Only new-world generation initializes stock; loading must not roll gear.
  merchantStock = Array.isArray(data.merchantStock) ? data.merchantStock : []
  herbalistGiftGiven = !!data.herbalistGiftGiven
  merchantFortHintGiven = data.merchantFortHintGiven === true
  worldKilledSpecies = new Set(data.worldKilledSpecies)
  enemies = (data.enemies || []).map(e => {
    if (!['omensRootUntil','omensCurseUntil','omensWeakenUntil','spiritsWeakenUntil'].every(key=>Number.isSafeInteger(e[key])&&e[key]>=0))
      throw new Error('Invalid reflected enemy status deadlines')
    const tmpl = enemyTemplateForSavedEnemy(e)
    let level = e.level || 0
    let levelKind = e.levelKind || null
    // v13+ saves preserve levelKind directly. v11/v12 already use the new
    // z:-1/-2/-3 chain numbering but accidentally omitted enemy.levelKind,
    // so never remap their z values. For z:-2, distinguish the dedicated
    // crypt map by its saved home tile. Only pre-v11 saves need the old
    // z:-3 -> -2 and z:-4 -> -3 migration.
    if (!levelKind) {
      if ((data.version || 0) >= 11) {
        levelKind = (level === -2 && e.homeTileType === 'crypt2floor') ? 'crypt2' : (level < 0 ? 'chain' : null)
      } else if (level === -3) {
        level = -2
        levelKind = 'chain'
      } else if (level === -4) {
        level = -3
        levelKind = 'chain'
      } else if (level === -2) {
        levelKind = 'crypt2'
      } else if (level < 0) {
        levelKind = 'chain'
      }
    }
    return ({
      id: e.id,
      ordinarySurface: !!e.ordinarySurface,
      towerMazeResident: e.towerMazeResident === true,
      name: e.name, baseName: e.baseName, adaptiveEventId: e.adaptiveEventId || null,
      forestSpiritDormant: e.adaptiveEventId === 'forest_spirit' && e.forestSpiritDormant === true,
      hiddenLeaderRole: ['leader','guard'].includes(e.hiddenLeaderRole) ? e.hiddenLeaderRole : null,
      hiddenLeaderGroupId: typeof e.hiddenLeaderGroupId === 'string' ? e.hiddenLeaderGroupId : null,
      shieldGuardHits: Number.isInteger(e.shieldGuardHits) ? Math.max(0,e.shieldGuardHits) : 0,
      shieldGuardBroken: e.shieldGuardBroken === true,
      prophetWarnedAtTurn: Number.isInteger(e.prophetWarnedAtTurn) ? e.prophetWarnedAtTurn : null,
      debtDemandState: e.debtDemandState || null, debtDemandLootId: e.debtDemandLootId || null,
      previousOwnerRelicName: e.adaptiveEventId==='previous_owner' ? e.previousOwnerRelicName : null,
      previousOwnerRecognized: e.adaptiveEventId==='previous_owner' && e.previousOwnerRecognized===true,
      previousOwnerProvoked: e.adaptiveEventId==='previous_owner' && e.previousOwnerProvoked===true,
      guestDisposition: e.guestDisposition || null, guestMealKind: e.guestMealKind || null,
      guestHostileAtTurn: e.guestHostileAtTurn ?? null,
      hungryTargetMeat: typeof e.hungryTargetMeat === 'string' ? e.hungryTargetMeat : null,
      hungryIgnoredMeatKeys: Array.isArray(e.hungryIgnoredMeatKeys) ? e.hungryIgnoredMeatKeys.slice() : [],
      hungryAngryThroughTurn: Number.isInteger(e.hungryAngryThroughTurn) ? e.hungryAngryThroughTurn : -1,
      hungryEatingActionsRemaining: Number.isInteger(e.hungryEatingActionsRemaining) ? e.hungryEatingActionsRemaining : 0,
      family: e.family, tier: e.tier, level, levelKind, caveIndex: e.caveIndex,
      hp: e.hp, maxHp: e.maxHp,
      poisonTurns: e.poisonTurns,
      poisonDamageRemaining: e.poisonDamageRemaining,
      poisonDamagePerTurn: e.poisonDamagePerTurn,
      poisonAppliedTurn: e.poisonAppliedTurn,
      weaponStunActions: Math.min(1, Math.max(0, Math.floor(e.weaponStunActions || 0))),
      bleedDamageRemaining: Math.max(0, Math.floor(e.bleedDamageRemaining || 0)),
      bleedDamagePerTurn: Math.max(0, Math.floor(e.bleedDamagePerTurn || 0)),
      bleedAppliedTurn: Number.isInteger(e.bleedAppliedTurn) ? e.bleedAppliedTurn : -1,
      poisonStrength: e.poisonStrength,
      omensRootUntil: e.omensRootUntil,
      omensCurseUntil: e.omensCurseUntil,
      omensWeakenUntil: e.omensWeakenUntil,
      spiritsWeakenUntil: e.spiritsWeakenUntil,
      artifactSlowUntilTurn: e.artifactSlowUntilTurn,
      artifactSunderStacks: e.artifactSunderStacks,
      artifactBlindAtkPenalty: e.artifactBlindAtkPenalty,
      artifactBlindAggroPenalty: e.artifactBlindAggroPenalty === true,
      artifactExecutionerUsed: e.artifactExecutionerUsed === true,
      artifactBound: e.artifactBound === true,
      artifactPetrified: e.artifactPetrified === true,
      geomancyBuriedUntil: e.geomancyBuriedUntil || 0,
      geomancyPetrifiedUntil: e.geomancyPetrifiedUntil || 0,
      groundingLostAbilities: [...e.groundingLostAbilities],
      artifactSilencedUntilTurn: e.artifactSilencedUntilTurn || 0,
      artifactConfusedUntilTurn: e.artifactConfusedUntilTurn || 0,
      artifactDisarmed: e.artifactDisarmed === true,
      artifactRangedDisarmed: e.artifactRangedDisarmed === true,
      gearArtifactConversionChecked: e.gearArtifactConversionChecked === true,
      equipmentPrepared: e.equipmentPrepared === true,
      artifactFearAuraOnly: e.artifactFearAuraOnly === true,
      artifactFearAuraCheckedTurn: e.artifactFearAuraCheckedTurn ?? -1,
      artifactSoulGhost: e.artifactSoulGhost === true,
      soulVesselGhost: e.soulVesselGhost === true,
      soulVesselId: e.soulVesselId ?? null,
      meleeHitXpGranted: Number.isInteger(e.meleeHitXpGranted) ? Math.max(0, e.meleeHitXpGranted) : 0,
      meleeHitXpPending: Number.isInteger(e.meleeHitXpPending) && Number.isInteger(e.meleeHitXpGranted)
        ? Math.max(0, Math.min(e.meleeHitXpPending, e.meleeHitXpGranted)) : 0,
      combatSkillXp: e.combatSkillXp ? {...e.combatSkillXp} : null,
      victoryLevel: e.victoryLevel || 0, atk: e.atk, def: e.def, spd: e.spd,
      aggro: typeof e.aggro === 'number' ? e.aggro : AGGRO_RANGE,
      abilities: [...e.abilities],
      stolenItemEquipped: e.stolenItemEquipped === true,
      bowRetreatHold: e.bowRetreatHold === true,
      bowEvasion: e.bowEvasion ? structuredClone(e.bowEvasion) : null,
      bowEvasionSpent: e.bowEvasionSpent === true,
      theftUsed: e.theftUsed === true,
      theftEscapeSteps: e.theftEscapeSteps,
      cowardEncounter: ['flee', 'stand'].includes(e.cowardEncounter) ? e.cowardEncounter : null,
      stolenItem: e.stolenItem ? structuredClone(e.stolenItem) : null,
      stolenExtraItems: structuredClone(e.stolenExtraItems || []),
      profanumSleepUntil: e.profanumSleepUntil || 0,
      profanumBaitId: e.profanumBaitId ?? null,
      stolenGold: Number.isInteger(e.stolenGold) ? Math.max(0,e.stolenGold) : 0,
      carriedDungeonKey: e.carriedDungeonKey ? structuredClone(e.carriedDungeonKey) : null,
      summonUsed: e.summonUsed === true,
      exposedUntilTurn: Number.isInteger(e.exposedUntilTurn) ? Math.max(0,e.exposedUntilTurn) : 0,
      shellRetreatTurns: Number.isInteger(e.shellRetreatTurns) ? Math.max(0,e.shellRetreatTurns) : 0,
      shellRetreatUsed: e.shellRetreatUsed === true,
      regenPhase: Number.isInteger(e.regenPhase) ? Math.max(0,e.regenPhase) : 0,
      pendingAbility: e.pendingAbility ? structuredClone(e.pendingAbility) : null,
      abilityCooldowns: {...(e.abilityCooldowns || {})},
      abilityCooldownStartedTurn: {...(e.abilityCooldownStartedTurn || {})},
      wallAmbushHidden: e.wallAmbushHidden === true,
      wallAmbushSpent: e.wallAmbushSpent === true,
      wallAmbushNoActionTurn: Number.isInteger(e.wallAmbushNoActionTurn) ? e.wallAmbushNoActionTurn : 0,
      collectiveMindPackId: e.collectiveMindPackId,
      collectiveMindRetreat: e.collectiveMindRetreat ? structuredClone(e.collectiveMindRetreat) : null,
      collectiveMindRetreatAnnounced: e.collectiveMindRetreatAnnounced === true,
      wrestleReadyTurn: e.wrestleReadyTurn,
      rootReadyTurn: e.rootReadyTurn, gazeReadyTurn: e.gazeReadyTurn, wailReadyTurn: e.wailReadyTurn,
      hasteReadyTurn: e.hasteReadyTurn, healSelfReadyTurn: e.healSelfReadyTurn,
      healSelfUsed: e.healSelfUsed === true,
      consumableHealUsed: e.consumableHealUsed === true,
      invisibleUntilTurn: e.invisibleUntilTurn, invisibilityReadyTurn: e.invisibilityReadyTurn,
      summonedTurn: e.summonedTurn,
      wolfPackLeaderId: e.wolfPackLeaderId ?? null,
      grace: e.grace ?? null,
      humanoid: typeof e.humanoid === 'boolean' ? e.humanoid : !!(tmpl && tmpl.humanoid),
      equipment: e.equipment || null,
      x: e.x, y: e.y, homeTileType: e.homeTileType || null, alive: true,
      prefix: e.prefix || null, prefixBase: e.prefixBase || null, crit: !!e.crit, aware: !!e.aware,
      sleeping: e.sleeping === true,
      nightDormant: e.nightDormant === true,
      nightSleepIndex: e.nightSleepIndex ?? -1,
      nightSleeping: e.nightSleeping === true,
      gearScale: e.gearScale,
      gearBonuses: e.gearBonuses ? {...e.gearBonuses} : null,
      deathShieldUsed: e.deathShieldUsed === true,
      immunityUsed: e.immunityUsed === true,
      lastHitTurn: Number.isInteger(e.lastHitTurn) ? e.lastHitTurn : null,
      lowHpTeleportUsed: e.lowHpTeleportUsed === true,
      immunityUntilTurn: e.immunityUntilTurn,
      fearTurns: e.fearTurns,
      gangFleeTurns: Number.isInteger(e.gangFleeTurns) ? Math.max(0, e.gangFleeTurns) : 0,
      forestConcealX: Number.isInteger(e.forestConcealX) ? e.forestConcealX : null,
      forestConcealY: Number.isInteger(e.forestConcealY) ? e.forestConcealY : null,
      alarmed: !!e.alarmed && (typeof e.aggro !== 'number' || e.aggro !== 0),
      alarmedZ: Number.isInteger(e.alarmedZ) ? e.alarmedZ : null,
      alarmedLevelKind: typeof e.alarmedLevelKind === 'string' ? e.alarmedLevelKind : null,
      homeX: e.homeX, homeY: e.homeY,
      wander: enemyWanderForLevel(Object.prototype.hasOwnProperty.call(e, 'wander')
        ? (e.wander === 'home' ? 'homeReanchored' : e.wander)
        : (tmpl && Object.prototype.hasOwnProperty.call(tmpl, 'wander') ? tmpl.wander : defaultEnemyWanderMode()), level),
      homeRadius: Number.isFinite(e.homeRadius)
        ? Math.max(0, e.homeRadius)
        : (Number.isFinite(tmpl?.homeRadius) ? Math.max(0, tmpl.homeRadius) : null),
      farTargetX: level >= 0 && Number.isInteger(e.farTargetX) ? e.farTargetX : null,
      farTargetY: level >= 0 && Number.isInteger(e.farTargetY) ? e.farTargetY : null,
      farPrevX: level >= 0 && Number.isInteger(e.farPrevX) ? e.farPrevX : null,
      farPrevY: level >= 0 && Number.isInteger(e.farPrevY) ? e.farPrevY : null,
      farPath: e.farPath ? e.farPath.map(step => ({...step})) : null,
      patrolPoints: Array.isArray(e.patrolPoints) ? e.patrolPoints.map(p => ({x:p.x, y:p.y})) : null,
      patrolPath: Array.isArray(e.patrolPath) ? e.patrolPath.map(p => ({x:p.x, y:p.y})) : null,
      patrolGoal: Number.isInteger(e.patrolGoal) ? e.patrolGoal : null,
      fleeingHoly: !!e.fleeingHoly,
      ...rareFleeDefaults(e),
      shooterAbility: typeof e.shooterAbility === 'string' ? e.shooterAbility : null,
      shotsRemaining: Number.isFinite(e.shotsRemaining) ? Math.max(0, e.shotsRemaining | 0) : 0,
      shooterMode: e.shooterMode === 'melee' ? 'melee' : e.shooterAbility ? 'ranged' : null,
      dungeonRole: typeof e.dungeonRole === 'string' ? e.dungeonRole : null,
      encounterFamily: typeof e.encounterFamily === 'string' ? e.encounterFamily : null,
      dungeonRoomId: typeof e.dungeonRoomId === 'string' ? e.dungeonRoomId : null,
      dungeonVaultId: typeof e.dungeonVaultId === 'string' ? e.dungeonVaultId : null,
      profanumProneActions: e.profanumProneActions || 0,
      miningInvestigation: e.miningInvestigation ? structuredClone(e.miningInvestigation) : null,
      noisyRolledTurn: Number.isInteger(e.noisyRolledTurn) ? e.noisyRolledTurn : -1,
      noisyScreamTurn: Number.isInteger(e.noisyScreamTurn) ? e.noisyScreamTurn : -1,
      cabalistReadyTurn: Number.isInteger(e.cabalistReadyTurn) ? Math.max(0, e.cabalistReadyTurn) : 0,
      cabalistCurse: e.cabalistCurse ? structuredClone(e.cabalistCurse) : null,
      mimicStationary: e.mimicStationary === true,
      mimicSkipTurn: Number.isInteger(e.mimicSkipTurn) ? e.mimicSkipTurn : 0,
      mimicLoot: e.mimicLoot ? structuredClone(e.mimicLoot) : null,
    })
  })
  for (const enemy of enemies) removeInvalidEnemyBow(enemy)
  occupied = new Set()
  nextEnemyId = 1
  hunterEnsureIds()
  nextEnemyId = Math.max(nextEnemyId, data.nextEnemyId || 1)
  // Burrowed monsters exist only in their pending ability state until they
  // emerge. Loading a save must not reserve their former or off-map tile.

  WanderingTravellers.restoreRegions(data.travellerRegions)
  if (Array.isArray(data.npcs)) {
    npcs = data.npcs.map(n => {
      if (n.traveller) return WanderingTravellers.restore(n)
      if (n.name === 'Ancient Lich') return {
        ...ANCIENT_BELL_LICH,
        x: n.x,
        y: n.y,
        homeX: n.homeX ?? n.x,
        homeY: n.homeY ?? n.y,
        talkFreezeTurns: Number.isFinite(n.talkFreezeTurns) ? Math.max(0, n.talkFreezeTurns | 0) : 0
      }
      const tmpl = NPC_TEMPLATES.find(t => t.name === n.name)
      return {
        name: n.name,
        lines: tmpl ? linesForNpcTemplate(tmpl) : ['...'],
        free: tmpl ? !!tmpl.free : false,
        static: tmpl ? !!tmpl.static : false,
        trades: tmpl ? !!tmpl.trades : false,
        services: tmpl ? !!tmpl.services : false,
        portrait: tmpl ? tmpl.portrait : slug(n.name),
        x: n.x,
        y: n.y,
        homeX: n.homeX ?? n.x,
        homeY: n.homeY ?? n.y,
        talkFreezeTurns: Number.isFinite(n.talkFreezeTurns) ? Math.max(0, n.talkFreezeTurns | 0) : 0,
      }
    })
  } else {
    throw new Error('Save data is missing NPC state.')
  }
  WanderingTravellers.restoreEscort(data.travellerEscort, !isReplayInit)
  // Restore occupancy from the active map only; an enemy on another floor
  // must not block pathfinding here simply because it shares coordinates.
  rebuildActiveLevelOccupancy()
  if (treasureMapUnearthed) completeTreasureMapBurial()
  if (bellRung) {
    const lich = npcs.find(n => n.name === 'Ancient Lich')
    if (lich) ancientBellLichSpawned = true
    else {
      // A saved bell event must always have its awakened lich available.
      ancientBellLichSpawned = false
      spawnAncientBellLich()
    }
  }
  // Restore the grave key so ensureGravediggerGrave() recognizes the grave
  // that's already sitting in the restored map instead of placing a new
  // one. Older saves (pre this field) fall back to the map scan inside
  // ensureGravediggerGrave() itself.
  gravediggerGraveKey = typeof data.gravediggerGraveKey === 'string' ? data.gravediggerGraveKey : null
  // Cemetery tombstone names/dates/inscriptions live only in this dict -
  // they cannot be reconstructed from the map's plain 'grave' tiles.
  // Older saves predating this field will show generic grave text for
  // existing tombstones (data genuinely wasn't saved), but going forward
  // this keeps inscriptions intact across save/load.
  cemeteryTombstones = (data.cemeteryTombstones && typeof data.cemeteryTombstones === 'object') ? data.cemeteryTombstones : {}
  ensureGravediggerGrave()

  caveDecorations = data.caveDecorations.map(prop => ({...prop}))
  groundItems = (data.groundItems || []).map(g => {
    const item = {...g}
    if (!item.levelKind && item.level === -3) {
      item.level = -2
      item.levelKind = 'chain'
    } else if (!item.levelKind && item.level === -4) {
      item.level = -3
      item.levelKind = 'chain'
    } else if (!item.levelKind && item.level === -2) item.levelKind = 'crypt2'
    // Skip description backfills during replay initialization so these
    // random choices cannot consume RNG outside the recorded action stream.
    if (!isReplayInit) {
      if (!item.description && item.kind === 'campfire') item.description = pick(CAMPFIRE_INSPECTIONS)
      if (!item.description && item.kind === 'skeleton') item.description = pick(SKELETON_INSPECTIONS)
    }
    return item
  })
  Mimics.onLoad()
  clearGroundItemsUnderMerchant()
  if (dwarvenRuin && dwarvenRuin.caveIndex >= 0 && deepLevels[1]) {
    const fortMap = deepLevels[1].caveMaps[dwarvenRuin.caveIndex]
    // Correct transitional metadata ONLY on the actual guaranteed chest.
    // Looting removes it from groundItems; absence means it was already taken,
    // not permission to recreate it or promote an ordinary fort chest.
    const chest = groundItems.find(g => g.kind === 'chest' && !g.opened &&
      g.artifactGuaranteed === true && fortMap?.[g.y]?.[g.x] === 'marble' &&
      (g.level === -3 || g.level === -1))
    if (chest) {
      chest.level = -3
      chest.levelKind = 'chain'
      chest.caveIndex = dwarvenRuin.caveIndex
    }
  }

  // Restore whatever replay recording state this save carries. A save
  // made with "Save replay" off simply has no data.replay, so this
  // correctly clears any replay from whatever was previously loaded.
  if (data.replay && typeof data.replay === 'object' && data.replay.initialState &&
    Array.isArray(data.replay.actions) && Array.isArray(data.replay.rng)) {
    replayData = RNG_DEBUG ? data.replay : {
      version: data.replay.version,
      initialState: data.replay.initialState,
      actions: data.replay.actions,
      rng: data.replay.rng,
      idleRng: Array.isArray(data.replay.idleRng) ? data.replay.idleRng : []
    }
    // Action scope is an in-flight runtime reference, not serialized metadata.
    recordingAction = null
    // Keep an incompatible recording in exports, but never append actions
    // resolved under different combat rules or attempt to replay its tape.
    replayRecording = replayData.version === REPLAY_VERSION
  } else {
    replayData = null
    recordingAction = null
    replayRecording = false
  }
  replayRngCallers = []
  updateReplayButton()

  toggleInv(false)
  toggleMap(false)
  closeRaceSelect() // a loaded character already has a name and a race
  reusingWorldAfterPermadeath = false

  stopCameraAnimation()
  stopAttackAnimation()
  clearEnemyAnims()
  projectileAnims = []
  ArtifactProfanum.refreshTripwire()
  cancelFireballTargeting()
  fireballAnims = []
  stopDeathTransition()
  snapCameraToPlayer()
  reconcileSwimming()
  // Restored ground items may add or remove death markers even if the
  // player's position (and therefore the side map's origin) is unchanged.
  rebuildMinimapBases()
  minimapDirty = true
  updateHud()
  render()
  if (!isReplayInit && !opts.isReplayRestore) {
    log(`Game loaded. Version: ${self.VAGABOND_BUILD_VERSION}`, 'good')
    if (replayData && replayData.version !== REPLAY_VERSION)
      log('The saved replay uses incompatible combat rules and cannot be played or extended.', 'info')
  }
}

function loadGame(file) {
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result)
      loadGameFromObject(data)
    } catch (err) {
      console.error(err)
      log('Failed to load save file: ' + err.message, 'bad')
    }
  }
  reader.onerror = () => {
    log('Failed to read the file.', 'bad')
  }
  reader.readAsText(file)
}

document.getElementById('btnSave').addEventListener('click', saveGame)
document.getElementById('btnRaceRecover').addEventListener('click', loadRecoverySave)
document.getElementById('btnLoad').addEventListener('click', () => {
  document.getElementById('fileLoad').click()
})
document.getElementById('fileLoad').addEventListener('change', (event) => {
  const file = event.target.files[0]
  if (file) loadGame(file)
  event.target.value = '' // allow re-selecting the same file later
})
