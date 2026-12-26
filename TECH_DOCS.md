# Vagabond - Current Game Specification

**Document status:** Current implementation snapshot  
**Source of truth:** `index.html` + `src/*.js` + `content/*.json` from the supplied project  
**Purpose:** Cross-check future features against the existing game.

---

## 1. Game Identity

**Vagabond** is an exploration/combat game built around:

- exploration of a generated world
- turn-driven player/enemy interaction
- equipment and stat optimization
- dangerous enemies with speed and aggro differences
- same enemy types can have different variants
- caves and progressively deeper underground areas
- procedural artifacts with unknown buffs and debuffs (curses) - unknown unless
  identified
- NPCs and environmental lore
- deliberately unexplained landmarks and mysteries
- normal-mode death returning the player to the Temple rather than ending the
  character

Generic roguelike mechanics are not assumed unless implemented.

## Offline updates

GitHub Pages publishes a release marker containing the deployed commit SHA
(`release.txt`, rendered by its standard Jekyll build). On launch, Vagabond
checks this marker using a cache-busting request, independently of the displayed
game version. The worker downloads the HTML, required scripts, stylesheet and
startup JSON as one release before activation. If the connection fails or the
deployment changes during installation, the last complete release remains
available offline. Optional graphics and audio are warmed separately and may
fall back to earlier cached media when offline.

An update switches the worker and reloads the launching page before game
initialization. Returning to an untouched character-selection screen can
apply an update automatically; a running game only prepares it in the
background and is never reloaded automatically. If other Vagabond tabs are open,
activation waits for them to close. Local static servers without a rendered
release marker use network-first loading. Cache maintenance affects only
Vagabond's file caches, never local saves, character records or replay state.
No manual cache revision is required for GitHub Pages releases.

The character-selection footer and successful manual save/load messages show
the running build's seven-character commit hash, obtained from the controlling
service worker. Uncontrolled or local pages show an unknown build identity.
The displayed hash identifies the running game, not the save format or the
build that originally created a loaded save.

---

# 2. Core Game State

The player has:

| Property | Current behavior             |
|---|------------------------------|
| Name | Chosen at character creation |
| Race | Chosen at character creation |
| Level | Starts at 1                  |
| XP | Earned from enemies          |
| HP | Current HP                   |
| Max HP | Base max HP + bonuses        |
| ATK | Attack                       |
| DEF | Defense                      |
| SPD | Speed                        |
| MF | Magic Find                   |
| GRACE | Weapon hit speed             |
| Gold | Currency                     |
| Deaths | Persistent counter           |
| Steps | Persistent movement counter  |
| Inventory | Items carried                |
| Weapon | Equipped weapon              |
| Shield | Equipped shield              |
| Armor | Equipped armor               |
| Invisibility | Temporary turn counter       |
| Speed potion | Temporary turn counter       |
| Freezing | Temporary cold status        |
| Curse debuffs | Temporary stat penalties     |

Initial player values include:

```text
Level: 1
XP: 0
Max HP: 50
HP: 50
ATK: 2
DEF: 2
SPD: 5
MF: 0
Gold: 0
Deaths: 0
Steps: 0
```

---

# 3. Character Creation

The player chooses:

1. Name
2. Race

The world is generated **only after Begin confirms a valid name and race**.
Startup loads content and essential images under a rotating skull with
`Loading...`; after confirmation, the overlay says `Generating world...`. The
overlay blocks input and allows a paint before synchronous generation. Content
and image requests retry a transient transport failure once after a bounded
request timeout. Missing or invalid content is still reported as an error.
Essential sprites are prioritized before character selection opens. Image
decoding has a 10-second timeout per image; optional startup visuals have a
shared 30-second deadline. If visuals stall, character selection and local save
recovery remain accessible using available images and existing fallbacks.
Remaining visuals warm in the background with bounded concurrency, share
in-flight requests, and stop queuing new work when the page is discarded.
Animated terrain frames are also prepared at the current zoom when a late image
load succeeds. If animation frames are suspended, startup and game operations
continue after a short presentation-only fallback instead of waiting
indefinitely for a paint. Character race and Permadeath are set before world
generation. Invalid names and duplicate Begin clicks cannot start another
world.

**World size** is independently selectable at character creation (XS, S, M, L,
XL, XXL); **L** is the default 260×260 surface. See [§9. World](#9-world). The
optional **Cursed world** setting is described in
[§85. Cursed World](#85-cursed-world), including its
[Adaptive Player Trolling](#adaptive-player-trolling) reactions. Loading a save
bypasses character creation. While race selection is open, the HUD hides the
not-yet-created player's stats entirely, without reserving their space. On
desktop the remaining Save/Load and other HUD actions occupy a compact bar at
the upper right; on touch layouts they keep the normal tap-sized header. The
full centered HUD returns during play. Race cards still explain each race's
gameplay bonuses. On desktop, the selection overlay cycles through eight static
1920×1080 WebP panoramas captured offline from Vagabond's surface world
generation and tile renderer. The images show terrain blending, biomes, trees,
and small creatures; some scenes use arranged creatures for composition, while
others show only monsters in their naturally generated spawn positions. Neither
the player nor the gameplay HUD, messages, or pointer are visible. The backdrops
drift slowly through CSS and advance on successive race-selection openings,
including after page reloads when browser storage is available. These
visual-only assets never advance gameplay RNG, change world geometry, or affect
replay or saving. No preview world is generated at runtime: world generation
happens only after confirming **Begin your journey**. All eight WebPs are
precached by the service worker and prioritized for desktop decoding during
`Loading...`, avoiding a black flash under normal conditions. If decoding
stalls, selection can open before all images are ready. Subsequent visits can
use the cache. On mobile/touch layouts the original static dark background
remains and the large-image preload is skipped. The 🎲 button next to the name
input chooses a random name from `content/random_names_human.json`; this is
cosmetic and does not consume the game's seeded RNG or affect replay. On desktop
the character-selection overlay stays above gameplay-only overlays (the side
minimap, keyboard hints and message log) while the top HUD remains visible; the
viewport-anchored form itself stays below the HUD even when a field is focused
or scrolled into view. On narrow windows, only the character form scrolls within
the space below the HUD so its fields remain accessible without covering the
Load button. Desktop form height includes its padding and borders within that
available space, including short windows with a wrapped HUD.

There are currently **10 races**.

## Human

**+20% XP gain**

## Halfling

**-1 AGGRO range from all enemies; +20 percentage points to forest concealment
(spotting checks), including against alarmed unaware enemies (alarmed but not
chasing the player).**

## Catling

**+2 SPD, plus +1 SPD at levels 5, 10, 15, ...**

## Dwarf

**+3 DEF, plus +1 DEF at levels 5, 10, 15, ...**

## Orc

**+2 ATK, plus +1 ATK at levels 5, 10, 15, ...**

## Leprechaun

**+5 Magic Find**

## Elf

**+2 GRACE**

Also:

**Cannot be ambushed in forests.**

## Wyrdling

Consumables are **25% more effective**.

## Merling

**Unlimited swimming.**

Open water is therefore walkable for the player. Merlings also ignore the
ordinary river/water SPD penalties, but not cold-river slowdown (§11).

## Troll

Regenerates:

**1 HP every 5 turns at levels 1–4, every 4 turns at levels 5–9, and every 3
turns from level 10 onward.** The rate stays at 3 turns at higher levels.
Cooked-food regeneration and fireplace resting also benefit Trolls, alongside
this natural regeneration. The interval uses the global turn count, and
regeneration stops at full HP. The race parameters are `regenEvery: 5`,
`regenLevelStep: 5`, and `regenMinEvery: 3` in `content/races.json`.

---

# 4. Player Stats

## Bestiary

The Bestiary is opened with **B**, from the map sidebar, or from the Character
inventory panel. It lists each base species the current character has killed at
least once and shows its total count. Its introduction reports how many
different species have been slain (zero for an empty list), rather than the
total number of kills. Entries run from weakest to strongest by base
`round(ATK + DEF + SPD + GRACE + MaxHP / 10)`, with alphabetical ties. Prefixes
and random equipment do not affect the order; records without a species template
follow the known species. On desktop, hovering or keyboard- focusing an entry
shows its portrait above the Bestiary overlay; on touch screens, tapping a row
expands a small portrait below the name and count. The touch layout keeps the
title and header close control visible while entries scroll, and provides a
separate Close button below the list. Desktop retains the compact modal and
hover portrait. This character-specific record is separate from the online
Graveyard. Prefix variants share their base-species entry; unencountered species
are hidden. The list reads the saved per-species kill counters and refreshes
when opened. It does not affect gameplay, RNG or replay actions. A new
permadeath character begins with an empty Bestiary.

On the **first entry to z:-5 in the Dwarven Ruins**, one extra ordinary
monster of a species absent from that character's kill record appears in a
reachable but distant area. Candidate species must be active combatants, tier
1–4, available outside the Mines, and neither event-only nor exceptionally
rare (rarity weight 0.1 or below, or the ultra-rare flag). **Flying species
(those with the `fly` ability) are excluded**, including flying humanoids.

The game's seeded RNG first chooses a **tier**, then chooses uniformly from the
eligible un-killed species *inside that tier*:

| Tier | Weight if all tiers have eligible species |
|---|---:|
| 3 | **40%** |
| 2 | **30%** |
| 4 | **20%** |
| 1 | **10%** |

If one or more tiers have no eligible species, remaining weights are
renormalized. For example, with only tiers 2 and 3 available, their respective
odds are 3/7 and 4/7. Species quantity within a tier does not affect its tier's
chance of selection. The encounter avoids occupied positions, traps and stair
landings. The character gets only one such opportunity: if no unknown
qualifying species or safe location exists, nothing appears. The resolved
state persists in current saves and replay; changing floors cannot reroll it.


## Mobile character sheet and level feedback

Mobile inventory includes a **Character** button. It opens a fullscreen sheet
showing the character’s current stats, learned skills, kill achievement and
other existing counters. **Back to inventory** returns to the same backpack;
the close button exits inventory. The sheet uses the inventory’s existing
input blocking and consumes no turn or RNG. Desktop keeps its collapsible
character stats. Both layouts show the current reputation point total.
Mobile sheet navigation is presentation state, not save data.

Both character sheets show **Hit DMG vs Fungus**, an automatically updated
ordinary single-hit range against the unmodified Fungus template (0 DEF).
It uses the equipped melee weapon, bare fists, or a bow's per-arrow attack
and the actual damage-roll bounds and rounding. Current ATK and repeatable
damage modifiers (including Veteran, Duelist, active Enrage, and applicable
crystal bonuses) are included. Criticals, misses, effects tied to the target
or combat opening, stored charges and extra attacks are excluded. Values
are damage before the target's remaining HP cap, not DPS. Sunder and DEF
penetration do not improve this reference because its DEF is already zero.
The display reads existing state without spawning a target, spending HP,
ammunition or charges, advancing turns, or consuming RNG.

A level gain displays a brief animated **Level Up!** notice with the resulting
level and total max-HP, ATK, DEF, SPD and GRACE gains. Multiple levels earned
from one XP award share one notice. The notice requires no dismissal, does not
intercept input, and never delays stat changes or turns. Reduced-motion
preferences suppress the animation. Replay playback suppresses the notice;
recording and live play use identical gameplay rules. Loading or starting
another character clears any outstanding notice.

## Strongest kill achievement

The Character sheet records the strongest individual enemy killed by this
character, showing its actual name and strength. The shared loot and achievement
strength is:

`strength = round(ATK + DEF + SPD + GRACE + MaxHP / 10)`

Round the final sum, not its components (44.4 → 44; 44.5 → 45). Bestiary sorting
uses base species stats; individual kill records and enemy artifact
probabilities use a permanent enemy snapshot. It includes spawn variance,
prefixes, equipment and permanent maximum-HP changes. Equipped weapon GRACE
replaces natural GRACE; defensive gear GRACE penalties apply. Assigned shooters
use their configured ranged ATK (melee ATK after permanent ranged disarm),
regardless of current ammunition or combat mode. Remaining HP, terrain, Alarmed,
Enrage, Charge, inspiration, temporary stat penalties and temporary flight
bonuses do not contribute. Combat comparisons for AI and relative-strength
abilities retain the original four-stat formula without HP or rounding.

The highest rounded strength wins; equal rounded scores retain the first kill.
Only player-credited kills qualify. The snapshot is taken before death-time
mutations. No kills displays “None”. The record grants no gameplay bonus.

The achievement survives normal deaths, current saves and replay; a new
character starts without it. Saves retain exact permanent
ATK/DEF/SPD/GRACE/MaxHP and the authoritative rounded score. Graveyard and
Highscores upload that score unchanged with independently rounded integer
component stats; their sum need not reproduce the exact score. Invalid snapshots
are omitted rather than blocking the online record. Historical online
achievements are not recalculated. Player leaderboard ranking remains separate.

## ATK

Calculated from base ATK plus applicable:

- race bonus
- weapon
- shield
- armor
- equipment modifiers
- artifacts
- curse debuffs

## DEF

New characters start with **2 base DEF** before race, gear and terrain bonuses.

Calculated from base DEF plus applicable:

- race bonus
- weapon
- shield
- armor
- equipment modifiers
- terrain defense
- artifacts
- curse debuffs

Hill currently provides:

```text
+1 DEF
```

## SPD

Calculated from:

```text
base SPD
+ race SPD
+ floor(level / 2)
- shield penalty
- armor penalty
+ equipment SPD modifiers
+ Speed Potion
+ terrain SPD
+ curse SPD debuffs
- Big Bell carried penalty
```

Minimum effective SPD is **1**.

Level therefore provides:

```text
+1 SPD every 2 levels
```

## Magic Find

MF comes from base MF, race bonuses, equipment modifiers, and artifacts.

Magic Find influences loot chances **and** loot quality:

- Gold drops from enemies are currently disabled (see 43. Loot).
- Enemy gear conversion and independent trinket drops both use `(1 + MF*0.05)`;
  their separate strength-based probabilities and caps are defined in §43–44.
- Only humanoid enemies can wear and drop normal equipment. MF improves the
  humanoid fallback equipment roll and reduces its chance to roll one tier
  below the enemy (`35% - (tier - 1)*5% - MF*1%`, floor 5%).
- Item "quality": MF increases the chance any weapon/armor/shield rolls a
  stat modifier at all (`40% + MF*2%`, capped 90%), biases the rolled
  modifier amount upward, and reduces artifact curse chance
  (`10% - MF*0.5%`, floor 2%) while giving a chance to roll the artifact
  effect pool one tier higher (`MF*3%`, capped 50%).
- Ordinary chest artifact probability multiplies by `(1 + MF*0.05)` (see
  §45); chest gold amount, equipment quality and artifact quality also scale
  with MF. Mimic chest contents are fixed at generation MF 0.

## Max HP

Max HP receives flat bonuses first, then artifact percentage modifiers.

The HUD health bar blinks its entire frame and background red when the living
player is strictly below 20% of maximum HP; the filled portion dims in sync.
Discrete animation steps make the warning visible even when the filled portion
is only a few pixels wide. It stops at 20% or above, and on death. The warning
continues to blink with reduced-motion enabled; its earlier static-red fallback
prevented the requested blink for those players.

Crossing strictly below 20% HP while alive logs `You're hurt badly.` in red
once, immediately after the damage-source message. Recovering to 20% or above
rearms it; exactly 20% is not low HP. Fatal hits do not emit this warning.
Damage and healing resolve the warning state immediately, and its latch is
saved/restored in current saves and replay snapshots. Death closes inventory for
both ordinary and permadeath characters.

On desktop, the HUD labels **ATK**, **DEF**, **SPD**, and **MF** expose short
hover tooltips explaining their gameplay role. These are presentation-only and
do not change stat calculations.

---

# 5. Leveling

XP required for the next level uses a fixed calibration table for levels 1–15,
followed by a steep progression curve. Levels 5–10 cost 15% more XP than the
former table, while level 11 onward costs 10% less. Every threshold is strictly
greater than the previous one. This slightly slows the mid-game and makes the
late levels cheaper than before:

```text
level 1 -> 2: 60 XP
level 2 -> 3: 120 XP
level 3 -> 4: 144 XP
level 4 -> 5: 250 XP
level 5 -> 6: 414 XP
level 6 -> 7: 580 XP
level 7 -> 8: 828 XP
level 8 -> 9: 1,076 XP
level 9 -> 10: 2,070 XP
level 10 -> 11: 2,484 XP
level 11 -> 12: 3,240 XP
level 12 -> 13: 3,888 XP
level 13 -> 14: 5,832 XP
level 14 -> 15: 7,776 XP
```

The implementation uses:

```js
const XP_TO_NEXT = [
  60, 120, 144, 250, 414, 580, 828, 1076, 2070, 2484, 3240, 3888, 5832, 7776
]

function xpToNext(lvl) {
  if (lvl <= XP_TO_NEXT.length) return XP_TO_NEXT[lvl - 1]
  return Math.round(Math.round(1920 * 0.9 * Math.pow(lvl / 14, 2.2)) * 4.5)
}
```

For level 15 onward, the threshold is therefore:

```text
round(round(1,728 x (level / 14)^2.2) x 4.5)
```

On level-up:

- level increases by 1
- XP is reduced by the threshold
- maximum HP increases by 10
- SPD increases by 1 on every second level, starting from lvl 2
  (`floor(level / 2)`)
- player GRACE bonus increases by 1 on every fifth level (`floor(level / 5)`)
- Orcs gain +1 ATK, Dwarves +1 DEF, and Catlings +1 SPD on every fifth level
- derived stats are recalculated as needed

Therefore, the level-based SPD gains occur at levels 2, 4, 6, 8, etc., while
level-based GRACE gains occur at levels 5, 10, 15, 20, etc.

Racial scaling is `2 + floor(level / 5)` for Catling SPD and Orc ATK, and
`3 + floor(level / 5)` for Dwarf DEF. It stacks with ordinary level gains.
Death can create XP debt but does not lower level, so it does not remove racial
milestones. New characters restart at +2 SPD/ATK or +3 DEF respectively.
Ancestral Spirit artifact ability doubles the racial component, including these
milestones, without doubling ordinary level gains or equipment bonuses.

Monster kill XP uses permanent combat stats and an additive bonus for each
distinct monster ability, configured in `content/monster_xp_weights.json`.
Monster tiers do **not** affect the reward:

`stat XP = (max HP + 2 × ATK + 2 × DEF + 0.5 × SPD + 0.5 × GRACE) / 3`

`kill XP = max(1, round(10 + stat XP + sum(ability XP bonuses)))`

The flat 10 XP baseline keeps early kills worthwhile after removing tier XP.
ATK and DEF each contribute four times as much as SPD or GRACE per point.
Each ability in the monster's ability list contributes its configured flat
bonus exactly once, even when the monster cannot use it during that fight.
Ranged attacks have a small bonus (+3 XP); more dangerous abilities, such as
rupture (+25) and death bolt (+30), give substantially more. A passive
limitation such as blindness may have a zero bonus. The full ability table and
stat coefficients live in the JSON, and missing ability weights are rejected
rather than silently ignored.

Use the monster's maximum HP and persistent stats, including generated stat
variance, prefixes and equipment, but not temporary combat effects such as
Enrage, Charge, or Gang Power. GRACE falls back to the species template when
an enemy instance does not store it. Round the combined stat-and-ability
reward once. Prefixes have no extra XP multiplier beyond their effect on
permanent stats and abilities. Player XP multipliers (including Human +20%)
apply when XP is awarded.

Each damaging player melee hit reserves **3 additional XP** before player XP
multipliers. Ordinary and extra weapon strikes, including killing blows, count;
misses, zero-damage strikes and ranged attacks do not. Each monster has a
maximum bonus of **floor(25% of its kill XP)** across the entire fight, even
if it regenerates. The reserved XP and remaining allowance survive saves and
replay. Only a player-credited kill pays the reserved bonus, together with the
regular kill reward and the XP multiplier at death. Non-player kills pay
nothing. Configuration lives in `content/monster_xp_weights.json`. The bonus
never levels the player up while the target is still alive.

XP is affected by the player's XP multiplier.

Human currently has a permanent +20% XP multiplier.

Actual progression depends on encounter frequency, enemy composition, prefixes,
exploration, and XP multipliers.

## Combat proficiency

Four independent **0–100 use-based skills** develop through combat:
**One-Handed**, **Two-Handed**, **Shielding**, and **Marksmanship**. There is no
individual weapon familiarity or skill tree. One-Handed includes one-handed
melee weapons; Two-Handed includes two-handed melee weapons. Bows train only
Marksmanship, even though they occupy both hands; unarmed attacks train neither
melee category. Training never raises character XP or level, and weapon swaps
never remove proficiency.

At 100, each skill provides:

- **One-Handed:** −5 percentage points of melee miss chance and +3 Character
  GRACE.
- **Two-Handed:** ignore 25% of effective enemy DEF in melee and add 50% splash
  damage.
- **Shielding:** 20% chance to block a landed melee attack, reducing damage to
  one-third and preventing critical damage.
- **Marksmanship:** reduce the Short Bow's ranged miss multiplier from 2× to
  1.5× and add 100% arrow damage.

**One-Handed GRACE.** While a one-handed melee weapon is equipped, One-Handed
adds +1 Character GRACE at skill 51–75, +2 at 76–99, and +3 at 100. The bonus
joins the ordinary character GRACE total and is therefore applied through
weapon affinity when calculating effective combat GRACE (§29). Bows, two-handed
weapons and unarmed attacks do not receive it.

**Two-Handed splash.** Once Two-Handed exceeds 50, each landed two-handed melee
hit also deals splash damage to every other living, non-immune enemy on the
current level within one Chebyshev tile of the player. The splash is a
percentage of the primary hit's final damage (the target's remaining HP does
not cap this value, so overkill is included):

```text
splash = 10% + (Two-Handed - 50) × 0.8 percentage points, when Two-Handed > 50
```

The splash is 10.8% at skill 51, 30% at 75, and 50% at 100. Round the splash to
the nearest integer, with a minimum of 1 when the primary hit deals positive
damage. It is a fixed packet per target: there is no hit roll, no secondary DEF
mitigation, no on-hit status or skill training, and it never triggers another
splash. It occurs once per landed hit, including critical hits and GRACE
follow-ups; misses and zero-damage glances do not trigger it. Bows and unarmed
strikes never trigger it. It respects immunity, ethereal weapon protection,
burial and rare-monster flight protection. Splash damage uses the ordinary
player-credited kill, XP, loot and death paths and can stack with artifact
Cleave.

**Marksmanship damage.** Each landed bow hit deals 1% more arrow damage per
Marksmanship point, up to +100% at skill 100. Apply this after the hit's other
damage multipliers and round up the final result; each arrow in a forked shot
rounds separately. It does not affect melee swings with a bow.

Melee gear templates classify weapons as blunt, piercing, or
slashing. These classifications currently have no combat effect.

The melee defence, melee miss, block and ranged miss effects scale linearly with
proficiency. Shield blocks require an equipped shield and do not occur after
armor already produces a glancing hit. Shield SPD and GRACE penalties are
unchanged; passive shield DEF still applies. Successful blocks have a visible
**Block!** cue and an explanatory message.

Melee swings and bow shots train their respective skills on hits and misses,
including zero-damage glances. Attacks stopped by immunity or a target that
cannot be attacked do not train. Shielding trains on landed incoming melee
attacks while the player carries a shield. Each monster has a persistent
**2–6 XP budget per skill** of `clamp(ceil(monster kill XP / 25), 2, 6)`
. Eligible actions give 1 skill XP, or 2 against enemies at least two
tiers above the minimum relevant tier. The minimum eligible monster tier
is `clamp(floor(player level / 5), 1, 5)` ; weaker opponents and God Mode
award no combat skill XP. Budgets persist across saves and replay to prevent
indefinite training against regenerating or intentionally prolonged opponents.

For skill value `s`, the next point costs `3 × (1 + floor(s / 25))` skill XP,
for cumulative requirements **75 / 225 / 450 / 750** at levels **25 / 50 / 75 /
100**. The character sheet shows each skill simply as a **0–100 rating**. Wide
hover-capable layouts use a floating tooltip during hover or keyboard focus;
touch layouts and windows narrower than 600px expand one inline description at
a time. Descriptions explain training, the current effect and the maximum
benefit; intermediate XP stays internal. Reaching level 1 or a multiple of 25
is announced in the log; training and blocking resolve deterministically,
independently of animations.

---

# 6. Movement

The game uses an **8-direction grid**.

Directions:

```text
N
S
E
W
NE
NW
SE
SW
```

`B` opens or closes the Bestiary. On touch layouts, use the Bestiary button in
the Character inventory panel; desktop players can also open it from the map
sidebar.

Keyboard movement includes:

```text
W A S D
Q E Z C
```

A normal player move advances one grid tile. Arrow keys pan the game view
without moving the player; Escape returns the camera to its normal view.

Walking into an adjacent enemy attacks instead of entering its tile.

On desktop/fine-pointer devices, clicking an adjacent living enemy (including a
diagonal neighbor) invokes the same `tryMove(dx, dy)` combat path as keyboard
movement, so turn consumption, replay recording, combat rules, and animations
remain shared rather than duplicated. Hovering any visible living enemy, whether
adjacent or distant, changes the canvas cursor to a red diagonal sword whose
hotspot is the sword tip. Outside an enemy, the inline cursor override is
cleared so the canvas keeps its existing stylesheet/default cursor. Clicking a
visible, non-adjacent enemy previews a route to an adjacent tile. Once clicked,
auto-travel follows that creature and refreshes the route when needed. It ends
within melee range without making an attack. Clicking an adjacent enemy
directly still starts the normal attack or auto-fight. The low-HP cutoff
applies before the first auto-fight swing. The selected creature's
attacks and targeted spells do not interrupt the route. An attack
from another creature, forced movement, or a status that blocks or redirects
walking can still end the pursuit. Berserk permits auto-travel, but a Frenzy
attack cancels the route before the step. The pursuit also ends if the target dies,
becomes unseen, leaves the screen or level, or cannot be reached. Clicking empty ground still targets a fixed tile.
Unreachable targets do not start a route. Coarse-pointer/mobile input does not
use this cursor or desktop monster-click behavior. Both sword and bow SVGs are
prioritized with the essential startup images. The game rasterizes them into
ready-to-use PNG data cursors, including a greyed-out bow variant for
unavailable shots, before selection under normal conditions. If preparation is
delayed or fails, the SVG cursor is used instead. All three variants retain
their sword/arrow-tip hotspots. Touch layouts do not prepare or show desktop
cursors. The chase target and planned route are transient UI state, cleared by
loading a save or replay; the executed movement and combat actions remain
individually recorded for deterministic playback. Auto-path footsteps and the
remaining-step counter render above underground fog/darkness, remaining legible
on already-discovered tiles beyond current sight. When a planned melee route
ends on an occupied enemy tile, its last footprint is omitted in both hover
previews and active pursuit, keeping the creature's sprite unobscured. The
counter and movement/attack behavior remain unchanged. Pathfinding still refuses
unknown underground tiles, so this does not expose unexplored terrain.

On fine-pointer desktop layouts, attacking an enemy also keeps a temporary
combat inspection target. While the keyboard-hint panel is collapsed, if that
enemy is not already being inspected by hovering its glyph, the shared enemy
tooltip is pinned exactly 12 px inside the visible bottom-right edge of the
full-screen desktop game stage and refreshes as the attack changes HP or combat
status. Expanded keyboard hints suppress the pinned tooltip without discarding
the combat target; collapsing the hints can reveal it again until the player
moves. Attacking another enemy replaces the target; killing the target clears
it. A successful player movement clears the temporary inspection, matching the
mobile combat-inspection lifetime. Hovering the attacked enemy continues to use
the normal cursor-relative tooltip instead of creating a second copy. The
desktop side map and keyboard-hint panels use a tighter upper-right stack so
their collapse controls stay clear of the combat tooltip. This desktop-only
presentation state is not saved or replayed; coarse-pointer/mobile inspection
and layout remain unchanged.

Walking into an adjacent NPC opens the same conversation menu as clicking that
NPC. Opening or dismissing the menu consumes no turn, generates no dialogue RNG,
and does not commit to a quest or service. Selecting an option resolves the
corresponding interaction; mobile uses the same choices in a compact panel.

## Swimming

`src/swimming.js` owns the separate persistent `swimming` skill,
`swimmingPractice`, consecutive `swimTurns`, position anchor and drowning flag.
Ordinary characters start with Swimming unknown (zero); trying to enter deep
`water` logs **You don't know how to swim.** without advancing time. Merlings
swim naturally without skill levels, practice or a time limit. Rivers are
explicitly **not** swimming terrain; their existing player/enemy half-submerged
rendering remains unchanged. Intact/cracking lake ice and frozen rivers are
also excluded. When lake ice breaks, its tile becomes ordinary deep `water`:
Swimming/Merling rules apply immediately. The collapse deals a single
`max(1, round(playerMaxHp() × 0.08))` HP plunge hit to every non-Merling,
even one who has learned Swimming. This replaces, rather than adds to, the
ordinary drowning hit on the entry turn. Non-swimmers also enter the Drowning
state; later drowning turns use the normal 5% damage. Merlings take no plunge
hit. Forced entry grants no practice and still allows escape through adjacent
water until reaching shore. The tile remains freezing (§12).

Learning Swimming 5 allows five safe consecutive deep-water movements/waits; the
entry step counts as the first. Each subsequent movement/wait costs
`max(1, round(playerMaxHp() * 0.05))` HP and can kill. Only genuine successful
deep-water movement earns practice: every 100 points increases Swimming by one
with rollover and an improvement message. Practice is applied **before** testing
the drowning threshold, so an improvement can prevent that step's damage.
Waiting, failed movement, teleports, level changes and rendering earn no
practice. Disabling god mode while already in deep water keeps adjacent water
traversable until reaching shore or dying, but blocks entering water from land
again without Swimming. The consecutive-wait cap does not trap a non-Merling in
deep water; they can wait until drowning even with god mode's boosted HP.

Entry, first drowning and reaching shore have transition messages, not per-step
spam. Leaving deep water says "You reach the shore and catch your breath."
Landing, homecoming, death and level transitions clear the current swim session
but preserve learned skill/practice. Non-Merlings cannot use inventory items in
deep water, including consumables, equipment, and readable items; blocked
actions spend neither items nor turns. Drowning obscures the lower two thirds of
the player sprite (ordinary swimming obscures half), and a fatal step logs **You
have drown.** Drowning records the death in water, then places any remains on
the nearest available walkable shore **after** the Temple respawn; breadth-first
search and fixed direction order settle ties deterministically. The
condition-based Drowning badge has no countdown and disappears whenever the
danger no longer applies.

God mode bypasses movement/swimming restrictions only while enabled. Pressing
**G** again disables it, resets the current swim session, unlearns Swimming and
clears practice and any pending lesson. Non-Merlings can ask the Hermit for
another lesson on an already completed quest, without respawning its predator.
Merling reward entitlement is preserved. As before, god-mode stat grants and
revealed exploration are not rolled back.

Water Walking and other Wayfaring powers extend these rules (see Wayfaring).
Water Walking is not actual swimming and does not incur ordinary deep-water
movement penalties, swimming practice, or item-use restrictions. Ashen Wanderer
damage is calculated once per completed world turn spent swimming. Both new
environmental damage sources remain enabled in God Mode, use ordinary damage
mitigation and charge abilities based on actual HP loss. Autopath combines
remaining Water Walking and Swimming endurance; it avoids damaging lava, but
allows harmless lava with Ashen Wanderer. Castaway uses the same shore search
with stricter safe-landing checks, and does not relocate characters between
levels.

The character sheet displays Swimming as **Unknown**, its numeric value, or
**Natural** for Merlings, refreshing when skill or race state changes.

## Mining

Mining is a **0–100** numerical skill that improves through extracting minerals
and opening mineable stone. A carried Pickaxe is required, but does not need to
be equipped. Attempting to move manually into an adjacent cracked wall, a
crystal formation, or an overworld boulder initiates mining; all eight
directions work. Mining cannot be performed while standing in deep water or an
unfrozen river, regardless of race or God Mode. A blocked attempt displays a
message without consuming a turn, triggering noise, or changing skill or
excavation progress; solid frozen water remains valid footing. The first mining
attempt in a playthrough displays a one-time warning and costs no turn, even
when the wall looks solid. Every subsequent attempt, including one aimed at a
new target, immediately strikes once per turn. The tutorial state persists
through saves and replay. In normal play, hitting genuinely solid rock costs a
turn and creates noise, but earns no Mining progress or XP. In God Mode,
ordinary solid mine walls are traversable without a mining strike, as with other
impassable terrain; marked mineable walls and crystals retain their normal
mining interactions. Most mine walls are unbreakable. Each generated weak seam
or mineral deposit is finite and keeps its identity even while concealed from an
inexperienced miner. Partial damage persists across interruptions. Opening a
mine wall leaves gray excavated floor; extracting a crystal already exposed on a
mine floor leaves its original brown floor. Completing a **natural boulder**
has a **2.5%** chance to yield one reusable Flint Stone; individual strikes and
mineral deposits do not roll for flint. Breaking a summoned boulder grants no
Mining XP, mineral, or Flint. Both natural and summoned boulders restore their
exact underlying tile, including underground cave or marble floors, even after
save/load. On the surface, a natural boulder bordering the swamp reveals
swamp rather than its old grass, forest or sand underlay when cleared or moved.
Both minimaps immediately reflect the cleared tile, as does the
full-world map when opened.

Mining level determines the number of strikes and the ability to **recognize**
concealed geological features. A wall may be mineable even before its clue is
perceptible; improving Mining reveals additional cracks and mineral traces,
without changing the world or rolling random checks during inspection.

| Mining | Geological recognition | Weak / hard / very hard strikes |
| --- | --- | --- |
| 0–24 | Obvious cracks, exposed formations and most mineral-bearing walls | 2 / 4 / 6 |
| 25–49 | Fine cracks and clues that a known entrance leads to a hollow | 2 / 3 / 5 |
| 50–74 | Subtle ore-bearing seams and vein traces | 1 / 3 / 4 |
| 75–99 | Faint seams visible farther away along valid sightlines | 1 / 2 / 3 |
| 100 | Full geological proficiency | 1 / 2 / 2 |

Mining costs a material-dependent amount of HP **once at completion**; higher
skill reduces the cost, and a finishing strike is refused if its strain would
leave the character at zero HP. All strike counts, strain, awareness thresholds,
mineral rewards, and XP are configurable in `content/mining_config.json`.

For skill value `s`, the next level costs `3 × (1 + floor(s / 25))` Mining XP;
cumulative requirements are **75 / 225 / 450 / 750 XP** at levels **25 / 50 / 75
/ 100**. The experience multiplier is configurable. Normal underground walls and
minerals grant XP only once when completed. Natural boulder removal grants
1 XP for each of the first five such stones, then `1 / n` XP for the *n*th
stone. Fractional XP is accumulated in deterministic integer units, so
endlessly mining natural boulders barely advances the skill. Surface boulders
do not display a hover tooltip; their appearance remains the visual cue that
a pickaxe may clear them. Mining has no stamina meter, tool durability or item refining. 
Extracted gems stack in inventory and can be sold to the village merchant.

---

# 7. Turn Structure

The game is fundamentally turn-driven.

A normal player action generally causes:

1. Player action
2. Enemy turn
3. NPC turn
4. Rendering/update

Waiting also consumes a turn.

`T` is the wait action.

An attempted move into a non-walkable tile does not consume a turn. Waiting is
limited to 10 consecutive turns; after that, another wait is refused. Moving,
attacking, or interacting resets the consecutive-wait counter. This prevents
indefinitely waiting to repeatedly trigger regeneration (notably the Troll's
level-dependent healing).

During enemy turns, relevant temporary systems tick, including:

- global turn counter
- freezing
- race regeneration
- artifact curses
- potion/invisibility counters
- enemy actions

## Surface day and night

A new world starts in daylight. The clock runs on all elevations in a
**1,000-turn cycle** measured from that world's creation. Death, a replacement
character in the same world, and loading continue the same clock. A consuming
action uses the phase in which it starts. The world clock advances once before
enemy reactions, so a separate Auto-Forage action after a move can use a
different phase. Extra enemy phases do not advance the clock.

| Cycle turn | Phase | Surface announcement |
|---:|---|---|
| 0–449 | Daylight | `A new day dawns.` at the start of a subsequent cycle |
| 450–499 | Dusk | `It will be dark soon.` |
| 500–999 | Night | `The sun sinks beneath the hills. The woods grow still, and watchful.` |

Only surface turns crossing a threshold announce it. On return, sight and the
**Night** status reflect the current phase immediately. The status shows the
remaining turns until dawn and the active surface penalties and bonuses.
Inspecting the surroundings or tapping the player on the surface describes
the light at dawn, the sun's position through morning, midday and late
afternoon, and the fading light at dusk. After sunset it reports early or
late night. The night divides at turn **750**. These descriptions use the
same clock and consume no turns or RNG.

At dusk, outdoor sight contracts from **16 to 8 tiles**. It uses the dungeon
line-of-sight geometry and a circular radius, independent of display zoom. For
the first **20 turns** after dawn that circle expands back toward 16 tiles.
During the last eight turns of dawn, terrain fog fades toward ordinary
daylight. Creature visibility and targeting follow the expanding sight
circle until daylight returns. Dusk changes sight alone.
Night limits creature and item visibility, inspection, and selection of bow and
auto-approach targets. Explored terrain remains on the map in shadow. The
visible tree canopy layer drawn over surface actors, items and tracks uses the
same visibility as those objects. Remembered ground objects beneath a tree are
masked by the canopy's own alpha in tile mode, so trunks and foliage cover them
as they do in live view without brightening explored tiles. Chests are never
remembered, so real chests and disguised Mimics both disappear outside current
sight. ASCII rendering has no separate canopy layer. Discovery still uses the
ordinary eight-tile surface limit and respects the narrowed sight lines. Indoor
tower rules still apply. The summit and its view of the surface below also use
the outdoor sight radius. Travel, combat and foraging bonuses and penalties
apply only at **Z = 0**.

Turn-consuming actions that leave the player on the same tile still use the same
presentation pipeline as movement. After enemy and NPC rules resolve, the shared
animation loop must run until their movement reaches its final tile. This
includes item/equipment actions, foraging, digging, waiting, and other
stationary interactions. Animation never controls rules or RNG: actor
destinations are resolved first, and the animation loop only presents those
already-determined start/end positions and guarantees a final repaint.

Combat and healing popups place the newest visible message at the bottom. Older
overlapping messages move upward by one 24-pixel text line, independent of map
zoom; labels from adjacent tiles also avoid overlap. Delayed projectile feedback
joins the stack only when its impact is displayed. Each label remains fully
opaque and stationary for **280 ms** before drifting and fading over the rest of
its existing lifetime (850 ms for ordinary combat text, 1,000 ms for summoning).
New messages still push older ones up immediately. Popups never delay input or
affect combat resolution, saves, or replay RNG. The discovery **found!** label appears for successful foraging,
digging discoveries and successful corpse searches. It starts closer to its tile, remains fully visible for 320 ms and then rises/fades
across the rest of a 1,150 ms lifetime. Confirmed forest and cave-exit ambushes
show a **red Ambush!** banner over the player's tile with the same hold, rise
and fade. No warning appears for an ambush that fails its roll or cannot spawn,
and concealed wall ambushers keep their original reveal timing. The banner is
purely visual, consumes no seeded randomness, and is skipped during fast replay
simulation. Successful monster drops with an absolute chance below 10%, all
artifacts, and unusually strong rare equipment modifiers emit one gold sparkle
at the death tile. Equipment qualifies by the less-than-10% upper tail of the
modifier strength roll at its monster's source tier, not by the base item's
tier. The rarer 6.25% shooter Hunting Bow outcome also qualifies. Each kill
emits at most one sparkle even when several rare rewards roll; projectile kills
synchronize it with impact. These visuals do not reveal item identity in
messages, consume RNG, or change saves and replay rules. Ordinary combat popup
labels begin 5 screen pixels above their tile anchor, stay there during the
hold, and are drawn over creatures, lighting, attack telegraphs, and rectangular
range overlays in both tile and ASCII modes. Screen-fade transitions still cover
the whole scene.

Animation-only frames reuse the current status display. Actions and HUD changes
refresh it, and the animation loop refreshes it again on completion so visible
concealment information follows the settled camera. Status placement follows
canvas/stage resizing. Lighting passes share one source list within each render;
the next frame rebuilds it, preserving immediate pickup, fire and floor changes.
Current-floor object lists and enemy-cell lookups are also shared only within
one render. Each new frame reflects moves, deaths, pickups and level changes;
tower views retain their separate surface-actor pass.


---

# 8. Auto-Pathing

The player can path toward a destination by tapping or clicking on a walkable
target tile. On the full map, clicking or tapping a **discovered, reachable tile
on the current floor** closes the overlay and begins the same turn-by-turn
auto-travel. The selected destination and every tile on its route must be
explored; a route cannot use hidden terrain as a shortcut. The player cannot
issue travel orders while browsing a different floor. Fog, unreachable or
impassable destinations, and the player's own tile are ignored without consuming
a turn. Dragging pans the map, while pinching zooms; neither starts travel, even
on mobile.

Map travel follows the existing rules for hazards, enemies, interactions,
manual movement, and interruptions. It uses deterministic breadth-first
pathfinding and does not add saved or replay state. Automatic walking uses a
**100 ms** player movement pan instead of the manual **140 ms** pan (+40%
animation speed). Turn resolution, combat reactions and replay actions are
unchanged. Buffered moves and planned route steps wait until the current
presentation releases its input lock. A failed animation cancels automatic
travel and releases presentation-only locks; it never replays a completed
turn or skips combat resolution. An attack lunge also has a cosmetic completion
deadline so a missing animation frame cannot strand the attack.

Rendering can fall back to simpler tile or glyph visuals when optional canvas
buffers are unavailable. The game keeps up to five recent error reports locally
on the device, separately from saves and replay. Reports include the game
version, world seed, turn, player coordinates, presentation/input state and
error details. When reports exist, character selection offers a crash report
download. Diagnostics do not send data to a server and cannot capture a browser
process that is terminated or a main thread that never resumes.

Path searches reuse traversal and occupancy checks only within the current
synchronous search, preserving route order, swimming limits and floor-specific
blockers. Offscreen path markers are not drawn. Terrain blend caches retain
recently used tiles with lower memory budgets on touch devices and discard
old-size buffers when zoom changes; these optimizations do not change turns,
visibility or terrain geometry.

Static surface ground (mixed-biome splats, shore and ice banks, rocky scree,
diagonal water corners and each cell's resolved terrain visual) is baked per
8x8-tile chunk. A chunk snapshots the terrain and relevant underlays in the
widest neighbourhood its cells read (the dry-patch radius at maximum zoom plus
two tiles) and is rebuilt when any snapshot entry changes, so direct terrain
writes need no explicit invalidation. Each scene validates a chunk once.
Opaque splats skip the base sprite underneath. After a zoom change,
out-of-date bakes are drawn scaled and rebuilt within a per-frame time budget
of 4 ms on touch devices and 8 ms elsewhere. A day/night flip rebuilds every
visible bake in the same frame, so the whole view changes palette at once. The bake store is limited
to 24 MB (touch) or 96 MB and 256 chunks, evicting least-recently-drawn chunks.
`releaseRasterCaches` discards it. Bakes never affect gameplay state.

Surface boulders are never eligible destinations or intermediate steps for
automatic travel, whether the player has a Pickaxe or is using God Mode.
On-screen clicks and taps also do not mine an adjacent boulder; only explicit
manual directional movement initiates mining (§6). If a boulder appears on an
already planned route, auto-travel stops before striking it without using a
turn.

Auto-pathing accounts for normal walkable terrain and Swimming. For ordinary
characters, a path can contain no more than the current Swimming skill's number
of **consecutive deep-water tiles**. Each entry step counts; a dry tile resets
the count, so separate short crossings are allowed. A character already in deep
water uses the remaining allowance (`Swimming − swimTurns`), not a new full
allowance. If the direct route is too long, the pathfinder searches for a safe
land detour; if none exists, it refuses the route without spending a turn.
A swimmer with no learned skill cannot automatically enter deep water. Merlings
and God Mode ignore the limit. Rivers, frozen rivers, and intact ice do not
consume Swimming endurance. This restriction applies to map clicks, on-screen
movement, enemy chase routes, and previews alike; a route is also cancelled if
changes to the water or current endurance make it unsafe before the next step.
Manual swimming and unexpected ice collapse still follow the normal drowning
rules (§6).

Auto-travel routes around closed or locked doors, NPCs and monsters. Open doors
remain walkable. If a blocker enters the next step, travel replans toward the
original destination, or stops without spending a turn if no route remains.
Walking routes cannot open doors, start dialogue or initiate attacks.

Direct interaction cancels pathing. Keyboard movement also cancels both the
active path and its preview; the desktop preview returns when the pointer enters
a new destination tile. On touch screens, tapping another destination while a
movement animation is finishing replaces the route.

In tile mode, the full player sprite rises about one pixel at normal zoom
and settles during each land step, including automatic travel. Steps into,
through, or out of water and rivers skip the walking bob.

---

# 9. World

A newly generated world always starts at the Temple on the **surface (z:0)**,
with the active terrain map bound to the shared surface map and no active cave.
Starting a new world after exploring a tower or underground level must reset
its depth and active-map identity before generation; otherwise underground FOV
and decorations can incorrectly appear on the surface. Surface and underground
objects retain their own level identity and are rendered only on that level.

The surface size is selected independently of Cursed world at character
creation. **L** (260×260 tiles) is the default. The six square presets are
configured in `content/map_config.json`:

| XS | S | M | L (default) | XL | XXL |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 184×184 | 210×210 | 235×235 | 260×260 | 290×290 | 320×320 |

The selected dimensions remain fixed for the world. Loading a save or starting
another permadeath character in the same world preserves those dimensions;
only a newly generated world can select a different size. The surface
population and ordinary chests scale with eligible walkable terrain, while
specific landmarks and guaranteed spawns do not multiply with map area.

The world is procedurally generated. New worlds have a land boundary to the
north; inland lakes remain possible. Loaded saves retain their stored map
dimensions.

Generation uses multiple layers of interpolated random noise for things such as:

- elevation
- moisture
- roughness
- lakes
- boulders
- snow boundaries

The world has an island-style elevation falloff on low ground. The coastal
penalty fades smoothly as the raw noise rises from the lowland threshold
(0.58) to the mountain threshold (0.68); natural peaks retain their elevation
at every latitude. Southern mountains are therefore possible before world
rotation, while low coastal terrain can still become sea. The northern land
boundary retains its existing exemption from coastal falloff.

The Temple is placed near the map center.

Rivers are seeded from mountain and snow-mountain cells and follow downhill
paths toward lower terrain or the surrounding sea. They are generated as
single-tile-wide channels and may be long, but separate channels do not merge
or run alongside one another.

Each world contains one volcano, with a chance of a second. A volcano is an
impassable central cone surrounded by a small impassable lava field. Volcanoes
grow round, uneven lava pools from the cone across connected mountain or
snow-mountain tiles. Existing terrain can cut the pool short, and seeded edge
variation gives different volcanoes different outlines.

---

# 10. Surface Terrain

Current terrain includes:

- grass
- forest
- taiga
- ancient forest
- swamp and shallow swamp pools
- hill
- snow
- sand
- river
- frozen river
- water
- lake ice and cracking lake ice
- mountains
- snow mountains
- volcanoes
- lava fields
- temple
- village
- graves
- cave entrances
- boulders
- special landmarks

The following are tile-image-only, non-interactive surface scenery. Neither
movement nor NPC/enemy pathfinding, combat, terrain bonuses, loot or ASCII
presentation changes because of them:

- Each world has one stone-skull altar near hills and one caged dead tree far
  from the village (at least 40 tiles from every hut).
- At least three beast skeletons, six loose stones and two piles of scrap wood
  decorate the surface. Lone standing stones, fallen branches near woods and
  quarry rocks along hill/mountain transitions provide larger landmarks.
- Water lilies grow in small lakes; blue and spiky plants favor the boundary
  between green land and open water. At river headwaters, the mountain-water
  image takes the place of the ordinary mountain art, without altering the
  impassable mountain terrain. Crater lakes show a narrow outlet through the rim
  that widens into the adjacent river tile, including diagonal and frozen
  channels. Genuine downhill sources take priority without a separate quota;
  other crater lakes use the nearest channel end (fewest river neighbors, then
  cardinal proximity). Rendering derives an outlet from adjacent terrain when
  none is recorded, without modifying terrain, save state or RNG. Diagonal
  outlets avoid crossing unsuitable terrain or landmarks.

Scenery is chosen after whole-world rotation by seeded coordinate hashes,
avoids initial creatures and loose loot, and persists in the existing
decoration layer. Each location holds at most one decoration; none appears on
the ASCII or full-world minimap views. Natural ground props (including flowers,
stones, wood and remains) are placed on grass or appropriate sand/water only,
never on hills, forest or taiga terrain or over a grassland tree. Existing saved
worlds also suppress these overlays at render time, while mountain headwater
art remains a terrain-image replacement rather than a ground prop.

Grassland tree decoration:

- Lone trees are placed visually on broad, grass-dominated areas during surface
  generation.
- They remain separated by at least six tiles so they do not form a forest.
- Trees are visual-only: the underlying grass remains walkable and retains its
  normal terrain effects.
- Tree locations are persisted in save files.
- In tile-image mode, grassland trees use `img/tiles/grassland-tree.png` plus
  optional `specialTiles.grassTree.variants` from `content/rendering.json`.
  The image choice is deterministic from map coordinates, and the selected
  sprite can additionally be mirrored horizontally and scaled to 0.92, 0.96,
  or 1.0. These cosmetic variants consume no gameplay RNG and require no extra
  save fields; the same coordinate therefore renders the same way after loading.
  Special-tile image variants are explicitly preloaded alongside their base
  image so grassland-tree variants work offline and do not pop in late.
- A foraged ordinary-forest tile remains `forest` terrain and keeps all normal
  forest mechanics, but tile-image mode reuses `img/tiles/forest-tree.png` with
  a muted brown/olive filter. ASCII mode and both minimaps use the existing
  `specialTiles.foragedForest.color`. The distinction comes from the persisted
  `foragedTiles` set rather than from a new terrain ID.
- A dug sand tile remains `sand` terrain. In tile-image mode the normal sand
  image or sand-to-grass connector is drawn first, then
  `specialTiles.dugSand.image` (`img/tiles/sand-dug-overlay.png`) paints a small
  central hole. The overlay is clipped to the inner half of the tile, so all
  outer edges remain pixel-identical to the original sand/connector image.
  ASCII mode retains the darker `specialTiles.dugSand.bg` background. The
  existing `dugSandTiles` set persists the state across save/load. Restoring a
  game immediately restores every previously dug tile's appearance on the
  main view, side minimap and full-world map without requiring another dig.

Underground terrain includes cave floors, walls, entrances, stairs/passages,
marble, dwarven walls, rubble, and dwarven structures.

Water, river and shallow swamp-pool tiles visually submerge grounded creatures
and ground items at the waterline, including on underground levels where
applicable. Flying creatures retain their full-height rendering. Deep-water
chests bob; river and swamp-pool contents remain still.

In tile-image mode, `content/rendering.json` maps ordinary cave floors
(`cavefloor`, `cavefloor2`) to `img/tiles/cave-floor.png`; one generic z:-2
burrow uses `cavefloorBrown` and `img/tiles/cave-floor-brown-dark.png`. Cave
walls (`cavewall`) to `img/tiles/cave-wall.png`. Crypt floors and niches reuse
these textures; `marble` has a lighter stone-floor image, and `cryptrubble` uses
cave rubble, while `dwarvenrubble` alternates between cave rubble and
`img/tiles/dwarven-rubble.png` with an even-weight, coordinate-based visual
selection (no gameplay RNG). Crypt rubble in tile mode overlays the original
`crypt2floor` tile without a painted square, just as dwarven rubble overlays its
recorded floor underlay. In the Mines, rubble preserves the underlying brown
floor artwork and its coordinate-based mirroring, just like boulders. ASCII
backgrounds stay unchanged. Both rubble types block movement, enemy and player
sight, and projectiles. A carried Pickaxe clears one adjacent rubble tile after
**two or three strikes**, without moving into that tile. Each strike costs one turn and produces
the nearby/distant noise response of striking a dwarven crate. A rubble pile's
required strike count is derived from its world seed and (x, y, z) position,
without consuming gameplay RNG. Partial progress leaves the tile solid and
persists in current saves and replays; the final strike replaces the real
terrain tile and all matching cave masks. Crypt 2's legacy standalone map has
a separate strike identity even though it shares z:-2. Attempting without a
Pickaxe costs no turn. Dwarven rubble exposes its saved floor underlay;
crypt rubble exposes `crypt2floor`. The authoritative map and its matching cave masks update together
wherever those masks exist. Other locations on the same shared Z-level stay
untouched. Crypt 2's legacy standalone map remains the exception and must not
modify the ordinary grotto at the same depth. Removed underlay records are
discarded. Saves and replays preserve cleared passages as ordinary terrain and
store in-progress strike counts separately. Excavation takes no random roll.
On the lowest Ruins floor, concealed masonry can be excavated by the same
Pickaxe interaction and strike rules. It looks and behaves like ordinary
wall until excavated, never opens a required route, and uses the same saved
underlay and strike state as rubble. Generation treats both uncleared rubble
and false walls as solid when checking mandatory routes.
Generated boulders and rubble leave progression tiles and the eight tiles around
each mine shaft clear, and preserve the through-routes of Ruins trap triggers.

Crypt stairs, mausoleum stairs, trap coffins, and the sarcophagus use existing
transition or coffin images over the appropriate floor. The regular coffin
already uses `specialTiles.coffin`. Underground Dwarven columns use
`img/tiles/dwarven-column-indoor.png`; the two surface Fort entrance columns
keep `img/tiles/ancient-stone-column.png`. Dwarven rubble and all columns are
transparent props composited over **the underlying floor at their exact map
coordinate**. Both surface and indoor Dwarven columns **block walking**, while
preserving their existing projectile-blocking behavior and transparent visual
underlays. The surface entrance columns also clear mountains and tree cover
beneath them, exposing grass, sand or snow as appropriate for the surrounding
terrain. No tree may occupy a column tile. The underlay is recorded during
generation, rotates with the world and persists in saves; underground underlays
are keyed by depth to keep floors independent. Where no underlay is recorded,
tile-image mode draws only the transparent prop without inserting a fabricated
floor. Underground floor textures never inherit the surface grass/snow fallback.
ASCII mode retains its normal terrain glyph and background.

The Dwarven Fort has its own `dwarvenfortexit` terrain ID at its underground
gate on z:-3; `dwarvengate` is the surface entrance. `caveup` remains the
generic ascent tile inside caves and retains its cave-floor background. Ordinary
z:-1 cave exits admit a restrained patch of steady, warm surface light limited
to the exit and its immediately adjacent tile (one-tile radius). It uses the
same smooth, wall-aware illumination as crystals, brightens the exit and the
floor directly in front in tile and ASCII modes, and can reveal lit tiles within
the player's line of sight. Opaque rock blocks the glow. Exit locations are
already part of the cave map, so the effect adds no saved state or RNG. The
surface Fort gate, its underground exit and the Dwarven Ruins up/down staircases
have bright red minimap markers, distinct from their original gold ASCII/tile
presentation. The fort exit reuses the existing cave-up image with
`baseTileKey: marble` and the marble ASCII background; no `marblefloor` terrain
key or new image is needed. `content/tiles.json` defines its walkable `^` glyph,
gold color, marble background, description, and unique save character `U`.
Generation stamps the fort tile in both its local template and shared map. The
loader restamps this tile at the fort gate on z:-3, including a current-schema
map encoded with `caveup`; it leaves all other deep-cave `caveup` entrances
unchanged. `marble` is a terminal image base, so neighboring surface tiles
cannot replace it while composing overlays. Ancient Forest trees use the same
grass ground as ordinary forest; no separate dark-ground image tile is used.

Dwarven masonry walls on z:-3 and deeper use `img/tiles/dwarven-stone-wall.png`
when any of their eight neighbors is walkable terrain or a dwarven doorway.
Including closed doorways keeps wall materials stable when doors open. Buried
masonry uses the existing dark cave-wall texture; natural cave walls retain that
texture throughout. The simple overhead stone blocks distinguish room and
corridor boundaries from solid rock. Dark charcoal masonry has four visual
variants, selected by a stable coordinate hash: **30% plain, 50% cracked, 10%
moss-covered and 10% ivy-covered**. These are approximate frequencies across
many tiles, not quotas for each room. Cracks do not weaken walls; moss and ivy
are decorative, with no interaction. Unlit torches are no longer used. All four
masonry assets are 100×100 pixels, designed for readability at a 40×40 display
size. Moss follows mortar joints and chipped edges in muted olive bands; ivy
follows stone gaps with restrained dark-green leaves. Cracks retain the original
stone fracture patterns with slightly wider, darker main splits. Shading and
color stay close to the masonry so weathering blends into the wall. The renderer
preserves an outer 10% border (rounded up to whole pixels) from the plain stone
image on all four sides, keeping vegetation away from neighboring tiles.
Repeated entries in the rendering variant list supply these weights. Selection
uses terrain and coordinates only, never creature occupancy, visibility,
animation timing or RNG. Collision, sight, ASCII glyphs and save/replay data are
unchanged.

The cave floor/wall images are rendering replacements for existing terrain
IDs. Cave scenarios add no terrain IDs; the Dwarven Fort exit is a separate
transition ID with its own save code and surface-ascent behavior.

Normally impassable terrain includes mountains, snow mountains, volcanoes,
lava, boulders, and water for non-Merlings.

---

# 11. Terrain Effects

Current terrain speed effects:

| Terrain | SPD |
|---|---:|
| Grass | 0 |
| Hill | -1 |
| Forest | -1 |
| Ancient Forest | -1 |
| Swamp | -2 |
| Shallow swamp pool | -3 |
| Sand | -1 |
| Snow | -1 |
| Taiga | -1 |
| River | -2 |
| Water | -2 |

Merlings ignore the normal **−2 SPD** in river and water. A river with a snow
underlay still applies its separate **−1 SPD** cold penalty, and frozen river
tiles retain their **−1 SPD** penalty. Other races and monsters keep their
existing terrain modifiers and movement rules.

Hill trades movement speed for defense:

```text
+1 DEF, -1 SPD
```

There is currently no general terrain-based ATK or vision system.

Terrain modifiers apply to both players and enemies through their existing
effective-stat calculations. A monster does not take a negative SPD modifier
on its native terrain; normal minimum-stat limits still apply. Cold river
terrain may apply an additional SPD penalty (see Snow / Cold).

The HUD highlights effective player DEF/SPD in green with an upward arrow for
terrain gains and red with a downward arrow for terrain losses. The status strip
identifies the terrain and the effective changes while the modifier is active.
Enemy inspection tooltips show effective stats without directional arrows. The
**Terrain** line appears only when the current tile actually changes the
monster's effective SPD or DEF, so harmless floors such as `cavefloor2` or an
open dwarven door show no terrain line, and unrelated conditions such as Slow,
Sunder or fractional prefix stats are never mislabelled as terrain. The line is
also shown on mobile. Numeric monster-prefix differences remain readable
without arrow symbols. Effective monster stats, displayed bonuses and
status-related stat values are rounded to whole numbers for inspection only;
combat uses their unrounded values. The character sheet reflects the same
changes on mobile stat rows. Directional HUD colors and arrows reflect actual
effective changes after stat limits, not hypothetical raw bonuses. Terrain
modifiers are derived from the current tile, not separate timed statuses;
inspecting them never changes combat calculations, RNG, or replay state.

---

# 12. Snow / Cold

Natural freezing is a surface mechanic. Magical ice formed by Frostwalker is
also cold, including underground. Snow, taiga, frozen rivers, both natural
lake-ice stages and water exposed by broken lake ice are cold terrain. A snow
underlay also marks cold river water. Each elapsed turn on cold terrain advances
the existing Freezing counter; the configured defaults are **1 HP every 5 cold
turns**. Moving between cold tiles preserves that counter. Leaving cold terrain
clears it. There is no general cold-resistance equipment system.

## Frozen lakes

Deep surface water inside the ragged cold-region boundary starts as walkable
`ice`; rivers retain their separate, safe `frozenriver` rules. Climate uses the
same snow noise and trait-adjusted threshold as nearby land, before cardinal
rotation. Ice is applied after landmark/cave validation, so required walking
routes are checked with lakes still impassable. Fisherman access likewise
excludes fragile lake ice.

Ice or cracking ice surrounded by **water on all eight neighbouring tiles**,
including diagonals, becomes water. This cleanup runs after world generation
and after dynamic ice breaks. Neighbours are evaluated together before any
isolated tiles melt, so results do not depend on traversal order.

| Tile under the player | Checks per elapsed turn | Result |
| --- | --- | --- |
| Intact ice | First: 1% instant break | Deep freezing water, skipping the cracking stage |
| Intact ice surviving that check | 2% | Cracking ice |
| Intact ice entered beside cracking ice, surviving the instant check | 85% on that step | Cracking ice |
| New cracking ice reached from a cracking-ice tile | Extra 10% check on that same step | Deep freezing water if it succeeds |
| Cracking ice | 10% | Deep freezing water |
| Frozen river | None | Never breaks |

Only the player's occupied tile initiates checks, once per spent turn,
including movement, waiting, combat and item actions. The 1% instant-break
check comes first on intact ice, even when stepping beside cracking ice.
Otherwise the normal 2% roll or 85% adjacent-step cracking check applies.
Thus ordinary intact ice has a 1% instant-break outcome and a 1.98% cracking
outcome per turn (99% × 2%). Already-cracking ice uses only its 10% break roll.

Stepping onto intact ice beside cracking ice checks all eight neighbors,
including diagonals and the tile just vacated. If the instant-break check fails,
the entered tile has an 85% chance to become cracking ice. A failed spread roll
leaves it intact: there is no fallback 2% roll or extra break check. When the
step started on cracking ice and the 85% roll succeeds, the newly cracked
destination immediately gets an additional 10% break check. Its total chance to
become water on that step is **9.415%**: `1% + 99% × 85% × 10%` (previously
10.9%). A failed break recheck leaves it cracking. Moving from any other terrain
does not get that extra break check, even if a neighboring crack makes the 85%
spread rule apply. Waiting beside cracking ice keeps the ordinary 2% cracking
chance after the instant-break check. Randomly starting to crack still grants a
warning stage.

Whenever the player's tile breaks into water, its eight neighbors that were
already cracking also become freezing water. This is one ring only: those
neighbor collapses do not trigger a chain reaction. A 1% instant break also
turns adjacent intact lake ice into cracking ice. All neighbor states are
read before any tiles change, so newly cracked neighbors survive the turn.
Ordinary 10% breaks leave intact neighbors unchanged; frozen rivers, land and
existing water are never converted. The extra 10% check for a step from
cracking ice uses these ordinary-break rules, so it can also collapse the
tile just vacated. It does not crack intact neighbors. Other newly cracked
tiles, including neighbors cracked by an instant break, survive that turn.

Natural lake ice: monsters never initiate cracking or collapse. Underground
terrain, god mode and flight do not roll or spread cracks. Disabling god mode
restores normal rules on the next spent turn. Merlings are immune to the
collapse damage; learned swimmers still take the one-time 8% max-HP plunge hit,
but can swim without immediate drowning. Rendering and animation timing never
roll or advance these rules.

Each transition logs a warning, shows an animated popup and stops auto-travel.
Ordinary ice inspection shows only `lake ice`, without displaying the random
break/cracking probabilities; the rules remain unchanged.

Cracking ice retains its state when vacated, uses a bright white fracture
overlay in tile mode, and changes the ASCII glyph from `=` to `≠` and the
minimap color. The hero inspection portrait uses deterministic, coordinate-selected backdrop
variants without drawing gameplay RNG. Above-ground tower rooms use the tower
background; its underground labyrinth uses a distinct background only inside
the labyrinth footprint, leaving neighboring cave terrain unaffected. The
Dwarven Fort and its Ruins share fortress backgrounds across their underground
levels, while the separate Dwarven Mines use mining backgrounds. Both crypt
levels use crypt backgrounds; unrelated caves retain their existing cave
background. Multiple images for a region are selected by position and depth,
so changing floors can change the backdrop even when X/Y stays constant.
These illustrations are purely cosmetic and do not alter lighting, visibility,
world topology, saving, or replay.

The hero hover portrait on both lake-ice stages reuses the
frozen-river background variants, selected deterministically from the tile
coordinates. Broken ice uses normal water rendering and swimming/drowning
visuals. Falling through inflicts the single 8% max-HP plunge hit (except
Merlings) without granting swimming practice; normal drowning starts for
non-swimmers but cannot deal a second hit that turn. Freezing continues on the
same turn. Reaching intact ice or land ends swimming, but only warm terrain ends
freezing. Broken tiles never refreeze, and water washes away any tracks on the
tile.

Natural ice stages live in the saved surface grid; the existing snow underlay
preserves the cold-water property after breaking. Both rotate with the world and
restore through current saves and replay snapshots. No new player status or
parallel ice registry is needed. Every collapsed tile keeps its snow underlay,
loses any tracks and refreshes its map display. The player receives only one
forced water-entry check and one plunge hit regardless of how many neighboring
tiles collapse. Chances are configured in `environment.iceInstantBreakChance`,
`environment.iceCrackChance`, `environment.iceSpreadChance` and
`environment.crackingIceBreakChance`.

### Magical ice (Frostwalker)

A successful walking step onto water or a shallow river freezes the entered tile
before swimming is resolved, even without Swimming. All tiles created during one
continuous crossing share the first step's absolute world-turn deadline: crack
after 10 turns and melt after 15. Stepping onto additional water, backtracking,
waiting, or removing the trinket does not extend the deadline. Once a crossing
is exhausted it cannot be renewed while still in water; reaching solid ground
starts a new crossing. Rush and free steps can create several tiles without
advancing the clock between them; forced movement and teleportation do not
create ice.

Magical ice is real walkable terrain on the existing global Z-level (the legacy
Crypt map retains its separate identity). It uses the natural ice visuals but
does not participate in natural random cracking, chain collapse or isolated-tile
cleanup. Forced displacement onto cracked magical ice breaks that tile
immediately. Melting or collapse restores the exact underlying water or river
tile, preserving the original climate metadata. A fall into deep water uses the
ordinary one-time 8% max HP plunge and swimming rules, including the normal
Merling and God Mode exemptions; falling into a shallow river does not require
swimming. Frostwalker takes priority over Water Walking, and a deep-water plunge
exhausts the latter's reserve until reaching non-deep terrain. Permafrost
protects against freezing while on magical ice. Auto-travel checks the crossing
lifetime and rejects routes that would still be on a bridge when it melts.

Non-swimming ground monsters caught in deep water by magical ice collapse
suspend attacks and ordinary AI. They seek a free reachable shore using the same
floor's collision rules, advancing one step per enemy phase. If no route exists,
they lose 10% maximum HP per completed world turn (rounded to nearest integer,
minimum 1), regardless of the number of enemy phases. Swimming, flying and
ethereal monsters are exempt. Drowning is an environmental death, without direct
kill XP; ordinary drops remain on the ground. Off-floor terrain still melts on
schedule, while stranded monsters' swimming and damage resume when their floor
becomes active, like ordinary enemy combat and poison. They do not use
inactive-floor wandering to evade this state.

Bridge ownership, original tiles, deadlines and stranded enemy identities
persist across saves and replay and across permadeath when the world is
retained. They are reapplied to reconstructed shared dungeon maps without
creating new floors or altering transitions. Map and path caches are refreshed
when terrain changes. No magical ice roll or timer is driven by rendering.

---

# 13. World Landmarks

## Stone tower

Every newly generated world contains exactly **one 10×10 stone tower**, with
five playable levels: the ground floor (`z:0`) and four upper floors (`z:+1`
through `z:+4`). The tower is placed on a Temple-reachable patch of dry natural
terrain, away from the starting sanctuary. Its footprint and surrounding
walkable ring cannot overlap existing creatures, loot, NPCs or special terrain.
The closest distance from any village hut to the tower's outer footprint is **at
least 50 tiles** by Chebyshev distance, measured after the tower's full 10×10
bounding footprint is accounted for. The four outer corner tiles are cut away,
exposing the original terrain below, with masonry at the new diagonal edges and
inner corners. This rule applies equally on small worlds. The ring preserves
routes around the structure. Generation must reject a world rather than silently
omit its tower when no valid site exists. A new-world request first allocates an
empty mutable surface grid rather than reusing the active map or assuming a
previous surface exists; this also applies to the first character of a fresh
session. World generation can retry rejected layouts without appending discarded
terrain to the accepted world. Several withered grassland trees grow near the
tower's outer walls, beyond the clear walking ring. Existing dead-tree artwork
is selected deterministically from the tower's position, while the trees use
ordinary grassland-tree collision and save/replay rules. Their placement does
not block the immediate perimeter.

The ground entrance uses matching closed and open sprites; the open doorway has
transparency over the underlying floor. Both states are registered in the
terrain image catalog so startup loads them into the renderer, and cached for
offline use. The ground entrance and window artwork retain their upright
orientation regardless of world rotation, although their positions and the tower
layout still rotate as a unit. The ground entrance is an ordinary unlocked door,
like the two internal doors on each of the first four floors. Each of these
**nine doors** independently starts **open with 10% probability** (otherwise
closed). Initial states are seeded once and persist through travel, save and
replay. From **six or more tiles** away from the footprint (Chebyshev distance
to the closest tower tile), the surface view presents the **darkened,
terrain-only summit** (`z:+4`). At five tiles or less, the view switches to the
**ground-floor stone exterior**. The summit preview never includes summit
monsters, items or interaction targets and does not change active collision, map
depth or discovery state. The near exterior conceals the ground-floor rooms.
Opening the entrance allows the player's normal sight lines to reveal the
interior; closed doors and solid walls prevent seeing through them. From inside,
the ground floor uses **eight-tile dungeon FOV**: unexplored rooms are black and
explored rooms outside current sight are dimmed. From outside, currently
invisible interiors are fully concealed even if explored on a previous visit.
Windows do not grant sight through their masonry. Visibility updates immediately
when a door opens or closes. These presentation and FOV rules use no randomness
or additional persisted state.

Upper floors align with the surface footprint, including its clipped corners.
The northern rooms are shorter and the eastern room is narrower; the southern
stair passage and its walkable landing clearance are preserved. Lower floors
have partitioned chambers with two unlocked internal doors: one connects the
chambers directly, while the other connects the eastern chamber to the southern
hallway. The partition and southern chamber wall meet at a solid masonry corner,
so neither a straight nor a diagonal path can bypass closed doors. The summit is
an open battlement floor, with plain stone rather than raised corner
battlements. In the tower's local layout, stair landings alternate between the
south-west and north-west chambers, then rotate together with the rest of the
world. Each stair has a clear 3×3 patch of ordinary floor (all eight adjacent
tiles are walkable marble), and initial defenders and loot spawn at least three
tiles away from either landing. Inspecting stairs uses the existing transition
action and does not advance a combat turn. Ascending announces that the player
climbs; descending announces that the player descends. An occupied stair landing
does not block travel: its occupant is moved to a free adjacent tile traversable
for that creature, or the nearest available tile if the immediate neighbors are
occupied. The player retains the matching stair coordinate. Initial encounters
remain at least three tiles from the stairs. No creatures, loot or door states
reset when revisiting a floor. Downward tower stairs have their own
`stairs-down.png` artwork in tile mode; the movement, ASCII glyphs and
transitions remain the same.

| Elevation | Number | Weighted encounter pool | Chest tier |
|-----------|--------|-------------------------|------------|
| 0 | 1–3 | Giant Rats (2), Giant Bats (2), Goblin (1) | None |
| +1 | 2–4 | Goblins (2), Skeletons (2), Giant Bat (1), Orc (1) | 2 |
| +2 | 3–5 | Skeletons (2), Orcs (2), Goblin (1), Ogre (1) | 3 |
| +3 | 3–6 | Orcs (2), Ogres (2), Skeleton (1), Gargoyle (1) | 3 |
| +4 | 3 fixed | Two Gargoyles and one Lich | 5 |

The lower four floors independently roll their pack sizes and species with
replacement. Repeated names are possible. Higher floors draw from stronger
existing monsters, but any particular floor may be easier or harder than its
neighbors. Defenders retain ordinary species stats, abilities and humanoid
equipment rules; there are no tower-specific stat multipliers, new species or
new abilities. The summit always keeps its Lich with two Gargoyles. Both of
those Gargoyles are always **Champions** with their normal prefix bonuses; a
Gargoyle on another tower floor is not forced to be one. Each upper floor has
one ordinary, persistent chest. The summit is an optional high-risk
encounter, not a safe early-game loot route. Retreat is allowed, but collected
treasure and damage persist. There is also a **25% chance of one Dwarven Stove
per tower**, appearing on one of the intermediate floors (+1 to +3), never the
entrance or roof. It blocks movement, is kept clear of stair landings, and uses
normal cooking and resting rules.


## Labyrinth beneath the Stone Tower

The Tower has a hidden basement and two procedurally carved labyrinth layers on
**z:−1 and z:−2**. Both layers occupy the existing *global* underground grids:
there is no instanced map, virtual floor or separate movement coordinate system.
The ground-floor stair, basement stair and matching lower stair pair all keep
**identical X/Y** on ascent and descent. Their placement is planned with the
Tower and rejected if either underlying grid contains a cave, dungeon, shaft,
occupied landmark or vertical connection. A protected one-tile rock buffer
prevents accidental openings into neighboring caves. This also holds after
whole-world rotation and save/load. A geometrically clear footprint may still
fail the maze's dead-end and monster-placement constraints. Generation then
tries the remaining validated footprints at the same Tower site in a stable,
seeded order. Rejected plans carve nothing; both layers must pass before any
underground tiles are stamped. If every footprint fails, the world attempt is
rejected without weakening isolation or moving stair endpoints.

The basement is a dry, initially empty 5×5 walkable chamber inside a 7×7 stone
envelope, joined to the upper maze by a short corridor. The stair starts in the
eastern Tower chamber beyond an interior door. On each underground level, a
seeded Growing Tree maze occupies a **31–37-tile square** including walls, with
predominantly one-tile corridors and **zero or one extra independent corridor
loop**. The farthest dead end is chosen by the shortest path under actual
eight-direction movement, which also accounts for diagonal shortcuts. The bottom
level's far end holds its unique, high-value reward chest. The first maze level
also reserves a dry, otherwise unoccupied side dead end for one guaranteed
disguised Mimic chest, independent of all Dwarven Fort/Ruins limits. Optional
water appears only at nonessential dead ends, never along the required dry
route. On both maze levels, each empty dry dead end independently has a 25%
chance to contain searchable skeletal remains. Monster starting tiles, stairs,
the Mimic and the reward chest are excluded. These remains have a 10% chance
to hold ordinary skeletal loot. The basement, the maze envelopes, their corridor and isolation ring are
protected from mining, even when approached from an adjacent cave. Ethereal
creatures cannot pass through this reinforced masonry.

A lever on Tower floor **+3** switches the paired entrances:

| Lever state | Main Tower entrance (z:0) | Basement gate (z:−1) |
|---|---|---|
| Initially inactive | Ordinary openable door | Sealed |
| Activated | Sealed; cannot be opened or breached | Open |

Using the lever from an adjacent tile costs **one turn on success** and no turn
when blocked. Both entrances are validated first, then changed as one rule
action. Monsters occupying an entrance are displaced to a legal nearby walkable
square, with no cross-level relocation; if that cannot be done, neither gate
changes. When switched back, the normal Tower door is left open. A pulled lever
stays pulled only while the player is inside the tower complex: any arrival
outside it (including the surface outside the tower footprint after death,
Homecoming, Wayfaring or a rescue, or a different dungeon) resets it to
inactive. This automatic reset opens the front door and seals the basement
gate without spending a turn or using RNG; a creature on the closing gate is
moved to free walkable floor. The complex includes the tower footprint on z:0,
all four upper floors, the basement, corridor and both maze levels. Wayfaring
to a maze tile is refused while the gate is sealed, leaving that scroll
intact. Enemies, treasure and damage still persist. Save/load and replay
preserve each monster's labyrinth membership alongside its identity; ordinary
cave population checks exclude these separate residents and treasure. The lever,
gates and strengthened stone have visible/inspectable distinctions without
identifying connections or solutions in tooltips or messages. Lever use only
reports the distant sound of closing doors, regardless of the resulting state.
Bumping or tapping either sealed gate plays the ordinary locked-door sound
and reports **"The door won't budge."** without spending a turn or revealing
what sealed it. Tile descriptions and inspection text reveal no puzzle
solution. The message appears in the game log.

| Maze level | Initial monsters | Tier distribution per monster |
|---|---:|---|
| −1 | 8–15 | 50% tier 2, 50% tier 3 |
| −2 | 8–15 | 10% tier 2, 25% tier 3, 65% tier 4 |

Each creature is individually sampled by weighted rarity from existing normal
species in its rolled tier, excluding **world-unique beasts (`ultraRare`), mine-specific and event-only
species, and flying and ethereal monsters (including Ghost)**. Each sampled creature that is weaker than
the Minotaur has a separate **30% chance to become a Minotaur** before prefix
and equipment rolls. Weaker requires a tier no higher than the Minotaur's, HP no
higher than its base HP (84), and a strictly lower sum of base ATK + DEF + SPD +
GRACE (Minotaur: 30). Stronger or equal candidates, including higher-tier
creatures, keep their original species. This does not change the number or
positions of monsters. Ordinary prefixes and world traits apply; adaptive player
trolling does not create, modify or trigger reactions inside the protected
basement and mazes. Each starting creature has its own meaningful side dead end,
outside every shortest route to the goal. The number of such branches `B`
satisfies `M < B < 2M` for `M` starting monsters, leaving some branches empty.
No new bosses, respawns or randomly placed labyrinth chests are added. Creatures
retain their normal behavior once encountered.

The single bottom chest guarantees **one unidentified tier-4-source gear
artifact** (a weapon, shield, or armor), plus **60–150 base gold** adjusted by
the world gold multiplier and **1–2 ordinary consumables/materials**, including
Flint Stone in the bonus pool, and **one rare spell scroll**. The scroll
uses tier-5 weights restricted to powers with an artifact price modifier of
at least 475g. The chest also guarantees one **Scroll of the Spire**. Reading
it anywhere teleports the player to tower floor +3, arriving on the down-stair
landing reached from +2 or, if that is occupied, on the nearest free safe tile
in its 3×3 marble clearance. It never displaces a creature; if no tile is
free, the read fails and the scroll is not consumed. It also fails intact when
the player already stands on floor +3. A successful read consumes both the
scroll and one turn. This is a magical relocation, not a stair connection. The
wyrdling consumable bonus does not affect it. The scroll is not in ordinary
loot tables or initial merchant stock, and adaptive Scroll Restock never
counts or stocks it. The gear’s base equipment, magical effect, ability and
possible curse use normal artifact generation; Magic Find affects the artifact
under the usual rules. The chest rolls its reward when opened, including for
already-generated worlds whose labyrinth chest remains unopened. There is no
build-matching reward or additional generic chest roll.

Scroll of Chaos does not bypass the sealed Tower entrance or swap the
player through its masonry. The ordinary reachable-terrain rule applies,
and world generation does not guarantee a loose surface Chaos scroll. Normal
loot and merchant sources remain unchanged. Maze gates, stairs, residents,
loot, fog and RNG still persist through the ordinary save/replay system.

## Temple

The Temple:

- is the starting location
- heals the player
- acts as a protected area
- is the destination after death
- is a multi-tile structure

At level 1, Temple ground heals without requiring XP growth, even on repeated
visits or while moving across Temple tiles. From level 2 onward, healing
requires XP earned since the last Temple heal. Earned XP is tracked
cumulatively, so level-up and XP loss do not erase proof of progress. A
successful blessing restores current HP only up to `min(70, current maximum HP)`
and records the earned-XP total. If a level 2+ player needs healing but has
gained no XP since the last blessing, the log says:
`The temple remains silent. Its blessing awaits proof of your growth.` The bell
tower counts as Temple ground. A Scroll of Homecoming attempts the conditional
blessing. Normal death returns the character at full current maximum HP and
records the earned-XP total; the next Temple heal requires XP earned after that
death recovery once the player is above level 1.

Visiting Temple ground (including the bell tower) cures poison before the
turn's poison tick, even at full HP or without new XP. Homecoming also cures
poison. Curing alone does not consume eligibility for a later HP blessing.

Enemies flee from the Temple.

The bell tower tile (see "Missing Temple Bell") is carved out of the
Temple's own generated footprint - it is Temple ground under a different
glyph, not a separate landmark. It therefore shares every "standing on
Temple ground" behavior: it heals the player on entry and causes nearby
enemies to flee, exactly like the plain `temple` tile.

## Village

A procedurally positioned settlement containing several huts.

Five NPC spawn near the village.

### Starting weapon

One randomly selected ordinary hut in each newly generated village contains
one improvised weapon. Its name is randomly picked from
`content/starting_weapons.json`; its stats are always ATK 1, GRACE 1, and it is
one-handed. Inspecting that hut yields the weapon only while the player has no
weapon equipped. An armed player leaves it in place for a later visit. On
discovery, the hut owner's usual introduction is followed by the weapon find
message, and the weapon is automatically equipped. Further inspections do not
yield another weapon. The selected name and whether it has been claimed are
stored with the hut in `villageHuts` in saves and replay starting states.

### Hut gold

A second, distinct ordinary hut is guaranteed to contain 2–9 gold. Each other
ordinary hut apart from the weapon hut has an independent 20% chance of
containing another 2–9 gold. The mausoleum and weapon huts receive no gold.
The gold and its amount are rolled once during world generation, then saved in
the hut metadata. Inspecting a gold hut grants its gold once, regardless of
equipment, and logs `Inside, you found <amount> gold.` after the hut owner's
introduction. World generation retries surface layouts that cannot provide
separate ordinary huts for the weapon and guaranteed gold.

### Hut generation
<details>
  <summary>Details</summary>
The cemetery's anomalous/odd tombstone is generated with a **dwarven name**.
That name is the canonical identity link for the hidden mausoleum hut:

```text
odd cemetery tombstone name
        ↓
one village hut gets the exact same name
        ↓
that hut is marked mausoleum=true
```

The remaining huts receive unique random names drawn without replacement from
`HUMAN_NAMES` (duplicate entries in the source list count only once). The odd
tombstone name is reserved and cannot be assigned to an ordinary hut. The
odd-name hut is not selected by a later random roll and must not be replaced by
a guessed central/nearest hut. This relationship is established during world
creation and remains fixed for the lifetime of the world.

Because village placement must remain spatially constrained relative to the
Temple/Ancient Forest, the village **geometry** is generated before the
cemetery, but hut **names/mausoleum identity** are assigned only after the
cemetery has generated the anomalous dwarven name. This preserves the intended
logical generation order without changing the village's placement rules.

The exact mausoleum hut coordinate is also persisted as `mausoleumHutPos` in
saves. On load, the coordinate is preferred when valid; otherwise the game
recovers the relationship by matching a hut's name to the anomalous tombstone's
name. The loader does not invent a mausoleum by centrality or connectivity.

In tile-image mode, village huts continue to reuse the single
`img/tiles/thatched-hut.png` sprite. A coordinate-derived visual hash mirrors
some huts horizontally, producing two orientations without changing hut
identity, world generation, collision, or save data. This is cosmetic only and
does not consume the seeded gameplay RNG.

Random cave entrances are not allowed to spawn immediately beside the village.
After z:-1 caves are generated, every non-crypt cave entrance is checked against
every village hut using Chebyshev distance. If any entrance is within **4
tiles** of any hut, cave placement is considered invalid and the **entire world
is discarded and regenerated**. This is a world-validation rule, not a cosmetic
relocation of the offending entrance.

</details>

## Black Pillar
<details>
  <summary>Details</summary>

A black stone pillar placed in/near mountains.

It is intentionally unexplained and primarily serves as a mystery/lore element.

</details>

## Big Brass Bell
<details>
  <summary>Details</summary>

A large brass bell placed near mountains and guarded by two brutes (randomly
picked: either cyclops, or ogres).

Its mountain-edge position must be reachable on foot from the Temple, not just
border any walkable snow or grass in an isolated mountain pocket. World
rotation preserves the route.

It cannot initially be carried normally.

A later mystery interaction allows it to be moved.

</details>

## Ancient Forest
<details>
  <summary>Details</summary>

A special forest biome associated with:

- Old Hunter
- cemetery
- stronger forest encounters
- bell-related lore

Normal foraging is disabled there.

In tile-image mode, Ancient Forest trees use grass ground beneath their image,
without a separate dark-ground image or the tile's dark fallback color. When
the player is behind an Ancient Forest tree, its opaque terrain draw is skipped.
The character is drawn at its normal opacity, then the foreground tree is drawn
once at 70% opacity, letting the character show through it. Other trees retain
their normal opacity. Hovering the visible player or a grounded enemy beneath
a forest, taiga or Ancient Forest tree temporarily reduces that canopy to
**32% opacity**. A visible, aware ground enemy hunting the player also reduces
its canopy to **32% opacity** without requiring a hover, so aggroed enemies
remain readable behind trees on touch and during movement. The full canopy
returns when the pointer leaves and no hunting enemy is behind it; hidden or
unaware enemies stay hidden. Touch and ASCII modes have no hover transparency.

</details>

## Dark Swamp
<details>
  <summary>Details</summary>

Each world has exactly one connected swamp on the shared surface map.
Its seeded land area varies between **3.9 and 5.2 times the generated Ancient
Forest**. Fully enclosed lakes become connected shallow pools, including
shores with boulders showing swamp beneath them. Their area never makes the
swamp larger than the snow biome. The entire swamp and its single mushroom house 
stay reachable from the Temple by ordinary surface travel; 
world generation rejects an attempt that cannot preserve those routes 
and required entrances. The house has safe, traversable cardinal neighbours. 
Shallow swamp pools are walkable, not separate water levels or vertical connections.

In tile-image mode, swamp ground blends into surrounding land along uneven
edges and forms a dark, irregular shoreline against water. Transparent hills
and boulders bordering the swamp show swamp ground rather than grassy
underlays. Shallow pools have uneven banks; diagonally touching pools share
a visible channel without changing the intervening ground tiles. Their
**−3 SPD** penalty does not make them deep water or require swimming.
Swamp ground and pools have distinct dark tile art. Dead trees reuse
the **grassland dead-tree sprites**, never Ancient Forest tree art, and
also appear on shallow pools. Dead trees rooted in a shallow pool use the same
waterline clipping as swimming creatures and submerged ground items, but only
their bottom fifth is submerged: the upper 80% stays visible, including when
the canopy is redrawn over an actor. Dry-swamp dead trees remain fully visible.
Reeds and fungi add sparse visual variety; fungi cover about 10.5% of eligible
swamp and shallow-pool tiles. Hero and merchant portraits use five
coordinate-selected swamp backdrops on swamp ground, shallow pools and the
mushroom house. The selection is cosmetic and does not advance gameplay RNG.
Roughly a third of swamp tiles and a quarter of shallow pools display a dead
tree; the artwork is less crowded around the mushroom house. These decorations
are coordinate-deterministic and cosmetic: they do not change collision, sight
or pathfinding, and do not spend gameplay RNG. The house surroundings remain
clear for its resident and approaches.
One extra dry swamp tile beside the house is reserved for the Witch's
cauldron, in addition to her own spawn tile. The cauldron is a fixed, blocking
  terrain prop on dry `swamp` ground adjacent to her; it never occupies
  `swamppool`, water or another prop's tile. A candidate tile is skipped when
  placing the blocking cauldron would disconnect the Witch's spawn tile from
  the Temple. It blocks movement and pathfinding, but not sight or projectiles.
  In tile mode its sprite draws over swamp ground;
ASCII mode uses `⚱`. It adds no interaction, messages or gameplay RNG draws.
The cauldron and its dry underlay rotate, save and load with the surface map.
Snakes, Giant Spiders and Dreadlings can spawn in the swamp.

</details>

## Cemetery
<details>
  <summary>Details</summary>

A cemetery generated near the Ancient Forest.

It contains several tombstones, including one anomalous tombstone.

</details>

## Dwarven Fort / Dwarven Ruins
<details>
  <summary>Details</summary>

A large underground dwarven settlement/ruin containing:

- dwarven architecture
- marble flooring
- walls
- rubble
- statues
- ghosts
- an anvil
- a wheelbarrow
- a giant gold coin
- a guaranteed artifact chest
- four ordinary chests spaced across reachable, safe fort rooms
- a direct surface gate

Marble floor tiles in the Fort and deeper Ruins use a stable, coordinate-based
**25% cracked / 75% intact** artwork mix. This is cosmetic: cracks do not
change movement, combat, vision or loot. The Tower retains intact marble,
and concealed pressure plates use the same pattern as normal floor at their
coordinates so their artwork cannot betray a trap.

The fort is the dedicated generic-chain level at **z:-3** and now serves as
the entrance complex (**D0**) for the deeper Dwarven Ruins. Fort enemies and
ground objects use `level: -3`, `levelKind: 'chain'`, and the fort's
`caveIndex` so they remain associated with the correct map identity.
The surface `dwarvengate` enters z:-3 directly, and the fort's
`dwarvenfortexit` returns directly to the same surface gate. Fort generation
does not place intermediary entrances, stairs, cave templates, or cave
descriptors on z:-1 or z:-2; the normal caves on those depths keep only their
own passages.

Every generated world also places one dedicated dwarven descent on a distant,
reachable marble tile inside D0. It leads into a persistent Dwarven Ruins
stratum generated at the same time as the world: **3–5 procedurally generated
floors plus one imported Dwarf Fortress floor**, for **4–6 total floors**. The
extra floor is always the **penultimate** Ruins floor. Floors continue the
generic depth chain from **z:-4** downward; the largest result ends at z:-9.
Each floor has one dedicated up stair and one dedicated down stair; the
coordinates match across adjacent levels, so changing depth never moves the
player laterally. The final generated floor replaces its down stair with the
visible **Collapsed Mine Stairway** toward the Deep Mines. A cave-in blocks
descent; inspecting it describes the ruined passage without changing level.

### Imported DF floor

`content/levels/index.json` lists decoded exports from Dwarf
Fortress game; `content/levels/symbols.json` maps each Unicode glyph to a
Vagabond tile id. Each world uses its seeded RNG to choose one listed level,
one of eight rotations/reflections, and a connected entry-to-exit stair pair.
The entry absorbs the previous floor's exit X/Y. Only that pair becomes live
`dwarvenstairsup` / `dwarvenstairsdown`; every other exported stair glyph is
flattened to `marble`. A 28-step walkable route between the pair is required,
and among all qualifying pairs the loader scores reachable pairs by their
actual walking distance, preferring the largest distance (random tie-break
after shuffling). Real DF stair anchors are accepted even when walls touch
their sides; only the arbitrary-floor fallback pair still requires a clear
3×3 marble landing. Authored `+` doors count as passable for this route search
(they are ordinary openable doors). If authored doors split a small export so
no qualifying pair reaches 28 steps, the final fallback still chooses the
farthest clear landing pair with at least 8 steps and stores its real distance
in metadata `stairWalkingDistance`; the imported-floor validator requires
`min(configuredDistance, stairWalkingDistance)` instead of rejecting it.

An export whose whole rotated rectangle fits `MAP_W × MAP_H` is copied 1:1,
including walls, side rooms, disconnected components and outer margins; the
entry/exit choice does not trim it. Only an export larger than the world uses
the fallback window around the whole walkable component reachable from the
entry, with a random 2–6-tile margin, then a route-containing world-sized
window. Everything outside that oversized-export window becomes world rock.
Imported shapes are converted by the symbol
map (`█` → `dwarvenwall`, `·` → `marble`, `╬` → `dwarvenfortification`,
`+` → `dwarvendoorclosed`, and so on). `dwarvenfortification` blocks movement
but allows sight and projectiles. An exported `o` boulder is recorded with a
`tileUnderlays` backdrop from `importedBoulderUnderlay()`: the most common
walkable floor in its neighborhood (excluding stairs, doors and trap
mechanisms), falling back to `marble`. This lets the transparent rock sprite
paint over the real floor instead of its dark default tile background. Loading
an older imported save fills any missing boulder underlay the same way.

An export may contain authored door glyphs `+`, mapped to closed unlocked
`dwarvendoorclosed` tiles. They stay at the source positions and are recorded
separately in `importedDungeonSource.sourceDoors`; the generator still fills
every qualifying wall opening with **inferred** doors in parallel and records
those in `doors`. The two kinds coexist; inference never overwrites a `+`, and
old-save door repair removes only inferred doors that no longer qualify. For
idempotent repair, authored doors remain closed blockers while existing inferred
doors are normalised to marble for the inference pass. The ongoing inferred
rule is: an opening of one field
receives a single leaf and a two-field opening a paired set. The wall must
continue collinearly on both sides of the opening. Each leaf needs open
floor immediately on both sides, and both immediate flanking wall cells must
be exposed to open floor on both sides and have at least **three open
neighbours** in their eight-tile neighbourhood, and each must touch another
wall cell in one of its four cardinal directions. This rejects corridor side
walls, which are open only towards the corridor, and free-standing wall stubs
with a door in the middle. Inferred doors are closed
but unlocked (`dwarvendoorclosed`), never require keys and keep a 3×3 stair
landing clear. The number of doors is entirely geometry-driven; the layout
pass reserves three tiles beside each leaf and flanking wall cell so later
furniture or Geomancy boulders cannot close the approach. If a sketch
contains no qualifying wall opening, it becomes a doorless Ruins floor
rather than a rejected world. Loading an older imported-floor save re-runs
the rule, fills missing inferred marble leaves, and turns existing inferred
doors that no longer qualify back into solid wall; authored `+` doors are
preserved in any state and never reclassified as inferred. Within the crop,
disconnected walkable
components of four or more tiles are joined by carving the shortest tunnel
through walls from the stair component. The whole carved path and some
adjacent wall cells become blocking `dwarvenrubble`, with a `marble` floor
underlay so their background is the real floor and a pickaxe can clear every
tile. Doors, stairs and walls immediately beside doors are not cut. Loading an
older save performs the same connection repair without disturbing existing
door states, and migrates marble-centred tunnels from older versions to full
rubble; already-carved rubble counts as a potential connection, making the
repair idempotent. A `dwarvenfortification` survives only when its two opposite
neighbours on one axis (north/south or east/west) are each either a walkable
floor or another `dwarvenfortification`. Floor/floor, floor/fortification and
fortification/fortification pairs are valid; a wall on either side of the pair
is not. This keeps connected slit lines and fortified wall blocks while
rejecting one-sided slits pasted against ordinary wall (including after a
geomancy block). This runs after carving and before furnishing, and again for
older saves during loading. A carved connection may still turn a fortification
on its route into rubble, exactly like an ordinary wall.

`connectSeparatedAreas()` also records the originally disconnected components
of four or more tiles that were actually joined by a carved passage (runtime
`level.importedSeparatedAreas`, in the pre-rotation map frame). `dress...`
gives each such area an independent **50%** roll for one extra treasure chest
(`secludedTreasure: true`); a losing roll leaves no bonus, so treasure is not
guaranteed. During encounter population those safe tiles are removed from the
ordinary pool. A dedicated budget chooses only eligible templates whose
`family` is exactly `undead` or `construct`, and `spawnTemplate()` rejects any
other family if it is ever handed a tile in such an area. The marker itself is
runtime-only; spawned monsters and chests persist normally in saves.

After carving, `insertOpenAreaRooms()` inserts small chambers into connected
marble areas whose bounding box is at least 14×14 and whose area is at least
196 tiles. It builds between one and four rooms (roughly one per 196 tiles,
capped at four). A room interior is 3×3–6×6 with at least nine tiles, optionally
with a cut corner (L shape); `dwarvenwall` surrounds it with at least one
marble margin. Each room gets one unlocked closed door that passes the normal
`placeDoors()` rule. Rooms stay away from stairs, doors, rubble and each other.
Their descriptions live in `importedDungeonSource.insertedRooms`; `level.rooms`
stays empty so procedural room landmarks, vaults and gates remain disabled.

Because the export has no object layer either, the imported floor is dressed
with the same kinds of fittings found in procedural Ruins rooms. Reachable
marble chambers receive up to two beds, tables, bookshelves and smashable
crates; the shared crate initializer assigns their HP and loot. The floor
also gets one stove, one anvil, **2–4** ordinary chests and loose gems,
**3–5** dwarven remains and **3–5** searchable skeletons. The decoration pass
adds a workshop, ale barrels, wall reliefs and up to eight wall torches.
Furniture keeps local routes connected and avoids stair landings.

Closed marble chambers whose bounding box is below 14×14 are the only places
where beds and bookshelves may be placed — inserted rooms count as such
chambers, while giant open halls do not. Small rooms get exclusive roles: one
library collects both bookshelves in the same room (the second may use a tighter
shelf gap); beds use a separate bedroom, preferring a second bedroom when spare
rooms exist and otherwise sharing the first; a separate kitchen may combine the
stove and tables. No small room contains a bed together with a bookshelf or
stove. Tables and stoves fall back only to large chambers when no suitable
kitchen space is available. Crates, anvils, treasure and remains are not
restricted this way. The 3×3 doorway approach is always kept clear. The longer
three-tile door clearance is enforced outside small rooms; inside a small room
it is skipped so its furniture can actually be placed.

The room that receives the bookshelves is treated as a Library for the loose
spell-scroll pass: it rolls the same 90% / 50% / 25% sequence and Geomancy
weighting. Scrolls go only on its free, safe marble tiles; unlike procedural
Libraries, a separated DF room behind an unmined rubble route is also eligible.

The imported floor still has no procedural room descriptors, room graph,
vaults, throne hall, progression gate, lift endpoint, gas chamber or Crusher.
It still receives normal encounters, patrols, traps, life potions and
eligible webs. The source id, crop, orientation, endpoints, inferred doors
and dressing use level/cave, ground-item and decoration state and persist
through saves and replay.

The generated floor count and every procedural layout decision use the seeded
game RNG. Floor metadata includes its 1-based dungeon floor, total floor count
(including the imported floor), and normalized progress:

```text
progress = floorIndex / (floorCount - 1)
```

where `floorIndex` is zero-based inside the Ruins. This gives 0 on the first
floor and 1 on the final floor for 4-, 5-, and 6-floor strata alike. After room
rectangles are positioned, the generator builds a **room graph before carving
corridors**. The graph chooses the entrance, main route, exit, **4–6 optional
branch rooms**, and up to two seeded loop edges (`loopProbability: 0.18`). Only
then are corridor edges carved into terrain. The exit must be at least **4
room-graph edges** from the entrance and at least **28 walkable tiles** away
after carving; these are separate configuration knobs. Loops are rejected if
they would shorten the room-graph route below the configured minimum. Localized
collapses then damage the layout, and progression-gate selection runs against
the finished topology so a loop can never turn the mandatory gate into a
decorative bypass. Shared room-spacing and corridor-carving helpers are used by
the existing Fort and the deeper Ruins rather than maintaining separate copies
of those primitives. A failed floor layout is retried deterministically up to
**12 times** before the world-generation attempt is rejected.

The reusable dungeon-package layer owns the rules that later strata should
share: room graphs, stable feature/lock IDs, vault selection and entrance
constraints, encounter-family/depth filtering, tactical role ordering, depth
loot budgets and tier bias, trap configuration, shortcut registration, and base
stratum validation. Package configuration supplies the content-specific choices
(for example native enemy biomes, valid encounter floor tiles, key item kind,
lock namespace, vault definitions and room tactical-role preferences). Dwarven
Ruins therefore remains the first content package, while dwarven tile art and
story props stay content-specific instead of being baked into the reusable
rules.

Ordinary room entrances have a **90% chance** of receiving physical doors.
The generator establishes room passages before rolling ordinary locks. Only
structural two-leaf entrances to single-entry rooms, which isolate the room
interior when both leaves close, are eligible for random locks. A collapsed wall
or alternate corridor cannot leave a pointless lock. Structural doors start
closed unless breached; nonstructural or secondary entrances receive unlocked,
open doors
on their own 90% roll. Barracks, dormitories and rooms with beds always
receive doors unless the entrance is collapsed; late-added bedroom doors are
closed unless their doorway is occupied. Special rooms retain their authored
geometry. A closed door blocks movement, sight, and projectiles.
Bumping an unlocked closed door opens that one leaf and consumes one player turn
without moving the player; the next movement action can pass through it.
Clicking/tapping an **adjacent** intact open wooden or barred prison door closes
**that leaf** for **one turn** without moving the player. Diagonal adjacency
counts, but the player cannot close a leaf while standing on it, while a
monster occupies it, or while any item lies on it. For a two-leaf gate, a
blocker or item on either leaf prevents closing the gate. Invalid attempts cost
no turn. Closing changes the tile back to its ordinary **unlocked** closed
state; it never restores a spent lock/key, repairs a breached leaf, or closes
an open progression gate. Closed doors again use their existing collision,
sight and projectile rules; FOV refreshes immediately. Closing a door stops
auto-travel. Opening and closing replay as distinct deterministic actions.
Humanoid enemies treat unlocked closed doors as traversable routes but spend an
action opening the encountered leaf before moving through it. Non-humanoids do
not open them, while ethereal traversal retains its existing ability to pass
through otherwise blocked terrain. Auto-travel routes around closed doors. A
direct click or tap on an adjacent closed door still opens it without entering
its tile. The Ruins terrain map stores the door state for save/load and replay.

Every Ruins floor now also contains one **two-leaf mandatory progression gate**
on the route from its entrance to its deeper exit. The gate is selected only
when closing both leaves genuinely disconnects those two points, so it cannot be
bypassed through another corridor. Finished room perimeters have **only
registered entrances**: optional loop passages join the exterior of existing
entrances, and eligible ordinary rooms can have secondary one- or two-leaf
entrances. Post-collapse repairs
preserve every room wall and authored opening, rerouting through safe rock or
rejecting the floor attempt. Both generation and final stratum validation reject
unregistered walkable gaps and verify intact progression gates against
**eight-direction movement**, preventing diagonal bypasses beside doors. This
layout correction is deterministic and applies only to newly generated worlds.
Each gate has an independent **30% chance** to generate already breached/open. A
pre-breached gate needs no key. Otherwise, exactly one matching **Dwarven Key
source** is generated on the reachable side of the gate using one of four seeded
scenarios:

```text
champion carrier       -> the guaranteed floor Champion carries the key
searchable remains     -> the key is recovered while searching dwarven remains
trap-guarded side room -> the key lies in an optional room with a nearby trap
locked side room       -> a reachable local key opens the side room containing the progression key
```

If a narrow trap-guarded room leaves no legal trigger outside it after room
and tactical-spawn clearances, the guard trap may use a free floor tile inside
its target room within `trapGuardRadius`; that fallback is always a spike trap
and is used only for the progression guard.

The dependency validator proves that local keys can be collected in order and
that the progression key can be obtained without crossing its own gate. No
arbitrary nested key chains are generated. Key-carrying Champions must be
non-ethereal so they cannot phase into an impassable tile with the key; other
Champions (including Ghosts) remain eligible for normal generation. Killing a
key-carrying Champion drops the ordinary key item through the normal corpse/drop
path; searchable remains use the existing remains interaction. Bumping an intact
gate while carrying its matching key consumes the key, opens both leaves, and
costs **1 turn** without also moving the player. Key-opened gates use a distinct
persistent **intact open** terrain state; only gates generated pre-breached use
the ruined/breached state. Mandatory gates cannot be breached with a weapon.

### Closing the Dwarven progression gate

Clicking/tapping either leaf of an adjacent **intact open** two-leaf Dwarven
progression gate closes **both leaves in one turn** only if neither is occupied.
It uses `dwarvengateclosed` (an unlocked, opaque, impassable tile) rather than
`dwarvengatelocked`, so the original key is never required again. Bumping
either leaf opens both in one turn. Humanoid enemies can open it as well.
Breached gates are never closable. The new terrain tile is included in
`content/tiles.json` save codes and uses the existing closed-gate art.


Closed wooden doors (including ordinary locks and mandatory progression gates)
block movement, sight and projectiles. Barred prison doors instead block only
movement while allowing sight and projectiles through the bars, even when
locked. Their adjacent prison-bar partitions follow the same sight and
projectile rules. Keys are tied to a specific physical lock rather than acting
as universal Dwarven keys. Inspecting a Dwarven Key also states its originating
underground floor (e.g. `Found on floor -5.`), determined from its existing lock
identity; keys retain that label through save, load and replay. Traveling
automatically avoids locked doors and gates even when the matching key is
carried. A direct interaction is required to unlock or breach them. Humanoids
can open ordinary unlocked doors. They cannot unlock or breach locked doors.
Ethereal movement keeps its existing terrain- passing exception. Any door/gate
transition from sight-blocking to open or breached terrain invalidates the
cached underground FOV immediately, so sight through the new opening updates in
the same action rather than waiting for player movement. Opening a barred cell
door removes its movement barrier; sight and projectile lanes were already open.
Ordinary creatures do not occupy the enclosed side of a barred prison cell.
Only the barred room's assigned ranged guards may stand in that cell.

An ordinary structural doorway that receives an intact door has a base
**5% chance to be locked**, modified by room/vault archetype. The base combined
door-and-lock chance is 90% × 5% = 4.5% before breach and archetype modifiers.
The roll is made once per two-leaf doorway, never per leaf: when a doorway
locks, **both adjacent leaves share one lock and one matching key**. This prevents
a locked leaf from being bypassed by opening its sibling. Generated ordinary-door
keys are placed only on marble reachable from
the floor entrance while all generated locks are still closed, so a key cannot
spawn behind its own lock or form a circular dependency with another lock.
Unlocked doors count as traversable for this reachability check. Each
generated ordinary key, progression-key source (including a Champion carrier or
searchable remains), and internal prison-door key is assigned a **different
room**. Ground keys appear inside actual non-stair rooms, not in corridors or
entrance/exit halls; internal cell keys cannot appear in the prison room they
unlock. Ground keys also remain at least **four tiles apart** by Chebyshev
distance. Independently generated locked doors may never touch orthogonally
unless they use the **same key**; otherwise the floor is regenerated. This
avoids ambiguous three- or four-leaf door clusters and accidental key piles
without changing deliberate two-leaf gates.

A matching key opens both leaves in **1 turn** and is consumed. Without the key,
the first bump on a particular locked doorway identifies the lock without
spending a turn. A subsequent bump attempts a breach with an equipped weapon,
using the same **132 ms cosmetic attack lunge** as ordinary melee and crate
strikes. Inspection is remembered per physical lock (including double-door
leaves), survives save/replay, and resets with a new character. Bare fists and
ranged weapons cannot attempt a breach and do not consume a turn. Each actual
melee-weapon attempt costs **1 turn**, does not consume or damage the weapon,
and uses the player's **final ATK** (the same ATK shown in the HUD, including
the equipped weapon and other current ATK bonuses/penalties):

```text
P(breach) = min(1, breach ATK / 100)
breach ATK = max(0, final ATK) × (1.25 for blunt weapons, otherwise 1)
```

For example, a character at 18 final ATK has an 18% success chance per attempt
with a non-blunt weapon, or 22.5% with a blunt weapon. Each actual weapon-breach
attempt, successful or not, also has an independent **25%
chance** to Alarm one enemy: the nearest eligible non-Alarmed monster on the
current level, with no distance limit. Distance ties resolve deterministically.
Already Alarmed or otherwise ineligible monsters are skipped, so repeated noisy
attempts can progressively wake multiple enemies. A breached ordinary door leaf
remains permanently passable; breaching one leaf does not automatically destroy
the other.

Gate/door terrain state and ground keys use the existing persistent level/item
data, so saves and replay restore opened/breached locks, remaining keys, and
consumed keys exactly. No additional save-schema field is required for locks.

The Ruins stratum also contains one permanent **shortcut lift**. Its upper
platform is on D1, is guaranteed reachable from the D1 entrance with all locks
still closed, and begins unpowered. The deeper endpoint is selected with seeded
RNG from the configured normalized depth range **50–100%** of the total stratum.
An imported DF floor is skipped as a lower endpoint; eligible generated depths
are tried in seeded order. Both platforms occupy the same global X/Y
coordinates. The generator accepts only a shared, accessible platform location
with solid rock throughout the intervening levels; a shaft may cross only
untouched rock outside an imported crop. Each intermediate level
stores an enclosed, impassable lift shaft at that X/Y, with no access from the
surrounding floor. No room, corridor, stair or special encounter is carved
through to make room for the shaft. If no valid column exists, the layout is
rejected and regenerated. The upper platform remains reachable with locks
closed; the lower platform is reachable through normal progression. Both retain
a safe approach and adjacent landing space; timed hazard rooms cannot overlap
the lift approaches. A wall-mounted control lever is generated beside the deeper
platform. Its inactive and pulled sprites visually use marble as their underlay,
even though the underlying lever terrain remains blocking like a wall. Bumping
that lever costs **1 turn**, permanently powers both endpoints, changes the
lever itself to a persistent pulled/locked-down terrain state, and enables
two-way inspect-to-travel between the two fixed platforms. The D1 side cannot
activate the lift remotely. Lift travel itself follows the existing
level-transition convention and does not add a separate combat turn. Travel
changes Z only; a creature occupying the destination yields to the nearest safe
available tile deterministically, without consuming RNG or moving the player
sideways. If no safe displacement exists, the transition is not performed. The
shaft and both platforms rotate with and are saved in the ordinary global level
grids.

Lift endpoint/lever coordinates and powered state are persisted explicitly in
the generic dungeon-shortcut registry; runtime lever activation and
inspect-to-travel always resolve the lift from that registry rather than a
Ruins-only mirror variable. The platform and pulled-lever terrain states are
also stored in the ordinary Ruins map grids. Terrain save codes are one-to-one
with terrain IDs: lava and the pulled lever must never share an internal code,
and these save codes are separate from the visible ASCII glyphs. On load, an
already-powered shortcut reasserts the pulled terrain only at its registered
lever coordinate, so saves written during a code collision restore lava normally
without losing the powered lever. Lift metadata was introduced in save schema
**34**. Distinct open-gate/pulled-lever terrain states use save schema **36**.
Room descriptors, vault descriptors, selected encounter families and tactical
enemy role metadata use schema **37**. Schema **38** adds the persistent room
graph, progression-key scenario metadata and enemy-carried dungeon-key state.
Schema **39** replaces the Ruins-specific lift save field with a package-tagged
dungeon shortcut registry and persists each deep level's dungeon-package
identity, so later dungeon strata can reuse shortcuts without another dedicated
save field. The current save/replay format is listed in §66; older saves are
rejected.

### Dwarven Ruins traps (batch 5)

`src/dungeonTraps.js` places reusable spikes and wall-arrow mechanisms in
**corridors outside room footprints**, after stairs, locks, keys and the
shortcut lift are generated. Each floor targets 4–10 traps in total across
spikes and wall arrows, stopping early if no safe placement remains. High target
counts are not guaranteed: reachable stairways, progression keys and lifts take
priority. Placement uses seeded RNG once; entering or loading a floor never
regenerates mechanisms. Both spike and pressure-plate triggers reject dead ends
and skippable inside corners. A trigger needs at least two cardinal exits
(closed/locked doors count as exits). With exactly two perpendicular exits,
their shared diagonal must be blocked: this preserves narrow corridor bends but
excludes the corner of an open area. The check applies to the final
pressure-plate position, not just its emitter candidate. **Arrow emitters also
require solid stone or cave rock directly behind the emitting wall**, in the
opposite direction from the shot. A thin wall separating a corridor from
walkable room flooring is never eligible: otherwise the `!` mechanism can appear
to cap a pointless dead-end corridor while the hidden plate passes the separate
route check. The check applies before the emitter replaces the wall and to every
candidate direction; a rejected candidate consumes no placement slot. Triggers
stay at least four Chebyshev tiles from entrances, generated keys and lift
platforms. Every staircase, Dwarven key source (including key-bearing searchable
remains) and lift endpoint retains a route avoiding all triggers; keys reachable
before unlocking also retain their original accessibility. Optional loot and
non-key searchable/decorative remains are not mandatory safe-route targets and
may sit beyond a trap. Trap triggers are separated by more than three tiles.
Existing monsters cannot start within two tiles of either a trigger or emitter.
Summoning uses the same `DungeonTraps.safeSpawn` predicate, as does Ruins
encounter placement. Triggers and emitters also keep that clearance from
authored room tactical slots, so traps cannot displace their intended
encounters. Floor and wall-arrow triggers must also have meaningful walkable
continuation at least three steps on each apparent exit: a two-wide cul-de-sac
is not a valid through-route just because its end-cap has three walkable
neighbours. This check applies before placing either trap type; wall-arrow
emitters must also be backed by solid stone.

Spikes and arrow pressure plates trigger on entry by players and grounded,
corporeal enemies. **Flying and ethereal enemies do not activate either floor
mechanism**, including when moved by force. Forced movement of other creatures
still triggers them. Remaining on a trigger or restoring a save does not. A
pressure plate, placed a seeded random **1–5 floor squares** from its backed
wall emitter where corridor geometry permits, fires a cardinal arrow toward the
first non-ethereal creature in its lane, regardless of who stepped on it.
When aimed at the player, a wall arrow plays an impact or dodge sound at
arrival, including hits that deal zero HP damage.
Ethereal creatures do not intercept arrows. Closed doors, projectile-blocking
terrain and ground items stop the arrow; an item on a creature's tile intercepts
before that creature. The emitter remains a wall. Automatic player travel
excludes all trigger tiles; manual movement is allowed.

Balance lives in `dungeons.dwarvenRuins.traps` in `world_generation.json`: spike
ATK 8, arrow ATK 10, mechanism speed 5, arrow range 12. Both mechanisms **ignore
numerical DEF**, including temporary DEF bonuses and monster DEF. Separate armor
glancing and critical rolls still apply; arrows retain their ranged dodge
multiplier. Ordinary weapon attacks still use DEF. Traps grant no player XP,
kill count, bestiary entry, strongest-kill record or immediate quest-kill
credit. Normal loot and stolen items still drop, and enemy fatal-hit protection
still applies. A trap's damage message appears before its fatality message;
deaths and drops still resolve in the same game action. Resolution and RNG
finish before presentation; projectile animation never determines a hit.

Each deep level saves its `traps` array, including stable ID, trigger, type and
optional emitter, direction and range. Save and replay restoration use the
recorded positions rather than rerolling distances; v173/schema 94 also
revises deterministic generation and is not compatible with older saves.

ASCII glyphs are `^` for spikes and `!` for wall-arrow emitters. Wall-arrow
pressure plates are disguised as ordinary `marble` flooring in both tile and
ASCII modes (including inspection text); their hidden gameplay tile and entry
trigger remain intact, and auto-travel still avoids them. In image mode, spike
traps use `dwarven-floor-trap-0.png` when empty and `dwarven-floor-trap-1.png`
while the player or a living monster occupies the tile. Occupancy changes the
displayed image only; spikes still deal damage on entry, not each turn spent
standing on them. The arrow emitter still uses the trap atlas. Rendering
supports `sourceRect: [x, y, width, height]` for atlas regions without changing
the gameplay tile. Shared underground FOV now honors `TILE.blocksSight`, so
closed doors, levers and arrow walls block sight. The supplied service worker
now precaches the trap module and images for offline play.

### Dwarven Ruins encounters (batch 6)

Each floor has a coherent seeded population. The budget is:

```text
threat budget = round(walkable tiles / 17 × (1 + growth)^floorIndex)
growth = one seeded value in [0.40, 0.60] for the entire stratum
```

`floorIndex` begins at zero on D1. Each deeper equally sized floor therefore
gets **40–60% more budget than the previous floor** (compound growth), replacing
the former linear 20–25% steps. Each enemy still costs its normal tier in
threat points, so the precise monster-count increase depends on the species
mix; no species stats, loot, XP values or Champion count are multiplied by
growth. The minimum budget still supports the required family mix and Champion
escorts. More enemies increase the *total* obtainable combat XP and monster
drops, even though individual rewards and placed chest/loot budgets are
unchanged.

The organized room budget targets **70%** (formerly **82%**), though required
Champion and tactical encounters can exceed this slice. A separate corridor
budget targets **20%** of threat on D1, rising **1.5 percentage points per
deeper floor**. These corridor spawns use the floor's existing dominant families
and normal species wandering; they appear only on walkable passage tiles outside
any room rectangle and at least two tiles away from authored door leaves. The
remainder can appear as ordinary ambient roamers. Both corridor and room spawns
preserve entrance clearance, trap safety, terrain eligibility, spawn spacing and
obstacle rules. Corridor placements reuse the existing wandering and persistence
rules with the tactical role label `corridor`; they do not create new tile or
status types. In addition, every floor rolls **1–4 dedicated living humanoid
corridor patrols** (non-flying, non-ethereal, never undead) before room
staffing. Each patrol stores
two corridor endpoints and continuously walks between them while idle, reversing
at each endpoint. An aware or Alarmed guard abandons the route and hunts the
player while within the 20-tile alarm range or its larger effective aggro range;
once neither applies it rebuilds its path from its current tile toward the stored
goal. Patrol state persists through save/load, world rotation and replay.

While a living patrol guard on the current level is within **30 tiles**
(Chebyshev distance), the player hears footsteps: the log shows `You hear
someone's footsteps.` and one of five footstep clips plays. This cue is
suppressed while any patrol guard is visible in the main view. It is also
suppressed while the player is busy fighting: a hostile, non-commanded enemy
on the current level is aware, alarmed or recently damaged, or auto-fight is
active. After a cue plays, its cooldown suppresses the next 14 turns. The
cooldown turn is saved with the player and restored for replay.

A floor selects **2–4 dominant encounter families** (goblinoids, undead,
marauders, or cave predators when their members are depth-eligible). Group
membership lives on each template's `encounterGroup` field in
`content/enemy_templates.json`; `world_generation.json` stores only the
per-group `familyWeights`. The template's broad `family` (`living`, `undead`,
`construct`) remains the immunity/interaction category and is independent of
the encounter group (Gargoyle is a construct in the marauders group). Organized
rooms, Champions and their escorts select only common family members, whose
`rarity` is **greater than 0.1** (`dominantRarityCutoff`). Rarity still weights
those common members relative to one another. Species at or below that cutoff,
including `rarity: 0.02`, may instead appear among unthemed corridor and ambient
wanderers. Both roaming selections use the **full depth-eligible species pool**,
not just the selected dominant families or their leftovers, and use each
species' configured rarity as a direct relative weight. A selected wandering
leader can also bring ordinary same-species escorts. Thus a `0.02` species
has one fiftieth of the selection weight of an otherwise eligible `1.0` species
in these global draws. This is a relative weight, not a 2% spawn chance.
**Ultra-rare beasts never spawn in the Dwarven Fort or Dwarven Ruins**,
including corridor and ambient encounters, regardless of biome or depth. Other
rare species remain eligible under the normal habitat and tier rules. An
encounter group cannot override habitat, depth or ultra-rare exclusions. Themed
room populations remain predictable while wandering encounters can occasionally
be exceptional. Except for dedicated
corridor patrols, **all** Ruins enemies use their species' normal idle wandering
mode and home radius, including Champions, escorts, ranged backliners and other
tactical room/vault guards. Roles determine initial positions and shooter
selection, not stationary behavior; `far` still becomes `roam` underground and
normal active-range/terrain limits apply. Champion count is rolled independently
for **each floor** from **1–5**, but a floor may never exceed
`floor(previous floor's count × 1.5)`, capped at 5; a first floor that rolls 1
therefore keeps deeper floors at 1. Each Champion usually spawns with an escort
in a remote or tactical room. Other prefixes begin at **11%**, rise by **2.5
percentage points per floor**, and cap at **28%**; random prefix rolls exclude
Champion. A non-Champion prefixed enemy has a **35%** chance to bring **1–2**
ordinary same-species bodyguards, and each Champion has the same **35%** chance
for **1–2 extra** bodyguards beyond its guaranteed escort. Bodyguards carry no
prefix, stay near their leader in the same room when possible, and spend the
same threat budget. Surface Champion escorts and Ruins bodyguards use the same
shared same-species bodyguard-group helper; only legal spot lookup and the
chance/count configuration differ. The unique throne Lich never brings bodyguards.

Ordinary cave species may appear when their tier's depth permits it. Species
without the `cave` biome must opt in using a `z-N` biome tag, meaning depth N or
deeper. If present, this tag is always a minimum depth, even for cave species.
Current tier thresholds are tier 2–3 at D1 (z:-4), tier 4 from z:-6 and tier 5
from z:-7. Species depth unlocks live on the normal `biomes` array in
`content/enemy_templates.json`: Mummy, Gargoyle and Harpy carry `z-5`, while
Oculus, Cyclops, Serpent Queen and Gorgon carry `z-7` with their configured
rarity unchanged. Gargoyle's old `z-6` tag becomes `z-5`. Because these are
ordinary `z-N` biome tags, they follow the same global minimum-depth rule as
every other dungeon species at depth N or deeper. These tags only affect
dungeon eligibility; names, stats and ordinary surface biomes stay intact.
Entrances keep an eight-tile enemy clearance. Encounter spawns also avoid trap
triggers and emitters within the configured two-tile trap clearance, existing
objects and other monsters.

A fleeing creature that actually moves on a Ruins floor may warn nearby
eligible monsters within the normal five-tile Alarmed range. The closest
eligible target gets a seeded **50%** chance if the same species, or **10%**
otherwise. Hesitation or opening a door does not count as movement. Once
alarmed, the target is not rolled again. This can make luring a wounded enemy
past a guard room risky; preventing its escape or choosing another route are
useful responses.

Enemies, prefixes, positions, tactical role, encounter-family identity,
room/vault identity and wander state are persisted. Loading restores the exact
population; it never regenerates tactical encounters from room metadata.

### Guaranteed Throne Hall (v146, side-branch layout and last-stand defense)

The deepest generated **Dwarven Ruins** floor contains exactly one reserved
**Throne Hall** as a single-entrance optional side branch, never on the
mandatory route to the separate sealed Deep Mines chamber. It is a landmark
room, not one of the randomly selected major vault types, and occupies one of
the floor's ordinary room slots. Earlier Ruins floors and the entrance Fort
contain no throne hall. The artifact chest is still in a separate optional
vault. The throne hall **replaces** the formerly guaranteed separate defensive
vault: exactly one artifact vault remains compulsory, while a second fitted
vault is an ordinary 1–2-vault roll. The ordinary room and Champion budgets are
unchanged; the royal treasury and its extra guards are the only explicit
additional rewards and foes.

The floor reserves the hall's footprint **before** placing other rooms. Three
possible interior dimensions are **9×19, 9×21, 9×23** cells, with four
possible facings. All Dwarven Ruins floors now **target 11–15 rooms**
(previously 8–12), with **4–6 guaranteed optional room-graph branches**
(previously 2–4); physical room-placement constraints can reduce the final
room count without reducing the branch guarantee. Their
horizontal half-bounds range from **34–40** cells (previously 28–34), and
vertical half-bounds from **26–30** (previously 20–24). The final floor keeps
its additional 10-cell extension in both axes and permits at least two cells
of ordinary room separation, rather than three. The larger layout offers
more side exploration. Chest, artifact and loot budgets remain unchanged;
**enemy threat was subsequently raised** and spread into corridors to keep the
expanded floors dangerous, particularly deeper underground.

The hall has **exactly one specified two-leaf entrance**, at the short end
opposite the throne. It is a **leaf branch** attached to a nearby main-route
room, and the back wall is solid. There is no back passage or route to the mines
through the throne hall. Corridors, loops, collapses and reachability repair may
not tunnel through its perimeter. Closing both leaves must isolate only the
throne hall, while the ordinary mandatory route still reaches the sealed mine
continuation. Generation retries rather than accepting extra connections, an
unreachable throne hall or a compromised progression gate. The hall has a
three-cell clear central aisle and **three paired indoor stone columns**. Near
the far end, exactly one **blocking dwarven stone throne** occupies the center
of a **3×3 ceremonial dais**. Its eight exposed dais cells are walkable and have
no gameplay bonus. The throne cannot be entered or interacted with, but
deliberately **does not block sight or projectiles**; columns retain their
existing projectile blocking behavior. Ordinary ambient chests are kept out of
the hall. The throne has one dedicated royal treasure chest two cells behind it
against the back wall, reachable from both flanking lanes without passing
through the throne. The chest does not create another entrance or affect mine
progression.

Room metadata identifies the hall's special archetype and facing. A separate
stable landmark record stores recipe revision 3, associated room, sole front
entrance and the throne anchor. It is serialized alongside room/vault
descriptors and restored without rerolling any world-generation decisions.
Whole-world rotation transforms its rectangle, points and facing together. The
landmark direction runs from its single entrance toward the throne; the **throne
sprite faces the opposite direction, back toward the entrance**. Sprite
filenames indicate the direction the monarch faces (north, east, south, west);
east/west art matches the ruler's actual facing, not the hall's approach vector.
The camera, animation timing and random numbers do not affect which sprite
appears. The throne and dais are new encoded terrain types, using the unique
current-save codes `╙` and `╜`. Both graphics are transparent over the recorded
stone floor: dais engravings overlay marble; the throne uses the dais as its
underlay, saved and rotated alongside other per-level overlays. The hall has two
to three small patches of obstructing rubble along its side edges and up to two
decorative dwarven remains taken from the existing floor budget. Its central
aisle, columns, dais, doorway landings and tactical slots remain clear of
ambient dressing. Searchable corpses, regular chests and the artifact are placed
in other rooms.

The hall's own tactical slots are measured relative to its entrance: two frontline
flankers near column gaps, two supporting defenders farther back, a far-side
ranged slot when the chosen encounter family includes a shooter, and a position for
a guaranteed Champion. Guards use one of the floor's already-selected
encounter families and spend the **current depth threat budget**; when no shooter
is available, the backline is omitted rather than inventing a ranged species.
The Champion and its existing escort may defend the throne instead of a fitted
vault, unless the Champion must carry a progression key elsewhere. The floor
still has its world-rolled number of guaranteed Champions and retains the same
encounter-family count, wander/Alarmed rules and ordinary chest budget. In
addition, the royal treasury is protected by **2–3 extra Tier-4 enemies** plus
one Lich moved from the surface outside the ordinary guard budget. The Lich
takes the closest legal
position to the throne or chest, with other guards placed farther from both.
The Tier-4 enemies come from the depth-eligible common pool (`rarity > 0.1`).
They spawn toward the rear of the hall outside the ordinary floor threat budget
and grant ordinary XP and loot. Guards remain free to pursue the player.
The hall does not lock during combat.

The throne recipe is revision 3. The progression gate **cannot** occupy the throne
entrance: it belongs on the mandatory route to the sealed mine. The throne hall can
still have an ordinary closed or locked door under the normal doorway rules. Behind
the throne, prison bars and a locked barred door enclose the royal chest and two or
three random gems on separate tiles clear of the doorway. The Lich carries the key
for that door. The player can also breach it using the ordinary door-bashing rules.
The treasury is optional and its door does not gate the mine route. The royal chest
guarantees **one item plus 450–900 gold** before the world-gold multiplier. It has
a **60%** chance of prefixed Tier-4 or Tier-5 gear and a **40%** chance of a
tier-5-source artifact. It can therefore yield a second artifact on the floor,
alongside the separate guaranteed artifact chest. As with ordinary chests, seeded
gameplay RNG rolls the reward when opened. Saving and loading cannot respawn the
chest or reroll its contents. This remains a landmark rather than a new boss or
interactive throne. Landmark role positions, family assignments and enemy
affiliations are persisted with existing room and monster records; loading never
repopulates or rerolls the hall.

### Rooms, vaults, tactical encounters and loot (v61)

Every room containing a Ruins staircase is an **unthemed transit hall**: the
upstairs room is the Entrance Hall and the downstairs (or sealed-mine-stair)
room is a Stair Hall. Neither room is eligible for a gameplay archetype,
vault, prison cell, Crusher, gas chamber, authored room defenders, keys or
chests/remains. Their interiors remain plain walkable marble with the staircase;
ambient roaming monsters can still walk through. This applies to the whole
room, not merely a three-tile clearance around the stairs. Transit halls are
excluded from the 20–30% prison-quota denominator; the room graph prefers an
unreserved ordinary destination rather than using a prison-reserved footprint.
Stair halls have no separate persistent status: their roles live in existing
room metadata and their terrain in the saved floor map.

Every other eligible room receives one gameplay archetype: **Barracks, Armory,
Dining Hall, Library, Forge, Workshop, Dormitory, Burial Chamber, Temple,
Prison, or Storage**. Normalized floor progress changes their weights from early
habitation toward military/industrial rooms. On the final floor, Barracks,
Armory, Dormitory and Prison weights receive an additional **1.45x defensive
multiplier**. Archetypes change encounter budget/roles, lock likelihood, loot
placement/quality and physical furniture rather than being cosmetic labels.

The entrance Fort on z:-3 guarantees **one Kitchen with one Dwarven Stove**.
Every deeper Dwarven Ruins floor independently has a **35% chance** to contain
one Kitchen and stove, but never more than one per floor. Kitchens convert an
ordinary non-Prison, non-vault room after the mandatory Prison quota is secured;
an available Dining Hall is preferred. Each stove is placed against an actual
wall, away from doorways, with preparation tables and a free approach from
the room interior. Neither stair halls nor special chambers
are converted. There are **no stoves in the Dwarven Mines**. Kitchen furnishings
and stove placement cannot replace stairs, progression keys, required rewards,
trap mechanisms or tactical enemy positions. See Cooking and fireplace resting
for stove rules. Stoves block ordinary player and monster movement (ethereal
traversal retains its existing exception) and are operated from an adjacent
accessible tile rather than by standing on them.

The Fort and each Ruins floor also contain exactly one **Dwarven Workshop**.
It blocks movement and is used from an adjacent tile. Ruins Workshops prefer
a Workshop-archetype room and may otherwise use Forge, Armory or Storage.
If needed, an ordinary room is designated as a Workshop before furnishing.
Libraries, sleeping rooms, vaulted rooms, stairs, corridors and hazard rooms
are excluded. The unthemed Fort uses broad room-floor patches rather than
narrow corridors, outside its kitchen. Placement leaves a clear adjacent
approach and avoids doorways, trap mechanisms, landings and other objects.
Workshops occupy the actual Z-level; none are generated in the Mines.

Each floor then selects **1–2 major vaults** from ten procedural concepts:
fortified barracks, trapped armory, treasury, library archive, prison block,
flooded cistern, collapsed hall, sealed tomb, forge killzone and barricaded
dormitory. Vault definitions constrain normalized progress, minimum/maximum room
dimensions, allowed entrance count, internal zones, door/lock requirement,
allowed trap mechanisms, tactical roles and loot modifiers. Dimensions and
orientation still come from the containing procedural room, so a repeated
concept does not produce a copied fixed rectangle. These constraints affect the
actual generated room: locked/closed vault entrances are enforced, trap-biased
vaults restrict mechanism types, and internal patterns create shelves, water,
rubble, defensive furniture or bars. A prison-block vault creates a real barred
cell partition with its own locked cell door and separately reachable local key,
rather than decorative bars only. Barred partitions use dedicated prison-door
terrain and artwork, independent of regular entrances and mandatory gates.
Ordinary **Prison** archetype rooms use the same cell subdivision and always
place a reachable key for their locked side cell. The bar divider must span the
entire room interior, without gaps at its ends; generation rejects any alternate
route into the cell, including diagonal moves and routes that could open other
doors. World rotation also rotates the cell partition's orientation and bounds,
preserving the complete divider and its single doorway after generation and
save/restore. Closed bars and prison doors block movement but do **not** block
sight or projectiles.

Every Ruins floor now guarantees a **functional barred Prison in at least 20%
of ordinary room slots on D1**, rising linearly to **30% on the deepest floor**
(rounded up and never fewer than one). All non-entrance, non-throne ordinary
room slots count toward that denominator, including rooms that cannot fit a
cell; invalid cells never count. The generator reserves additional suitably
sized room footprints before connecting the room graph. After the layout,
structural doorways and vaults are chosen, the same pure partition planner
checks geometry both for the quota and the actual cell build. Unsatisfied
floors are retried within the existing 12-attempt cap, rather than silently
lowering the prison target. Throne and guaranteed artifact rooms remain
protected from Prison assignment.

Each prison cell contains a seeded reward prop: a **75% chance** of a searchable
prisoner's skeleton (with its independent **10%** loot chance), or a **25%
chance** of a chest, subject to the existing non-guaranteed floor chest
allowance (an excess chest becomes another prisoner skeleton). A prisoner's
skeleton substitutes for a searchable skeleton that would otherwise be scattered
elsewhere on that floor; prison chests likewise substitute for ordinary
floor-budget chests. The guaranteed royal and artifact rewards are unaffected.
This makes the higher Prison frequency a change in *where loot is found*, not a
chest farm. Every ordinary barred Prison instead guarantees **one actual ranged
guard per six walkable cell-floor tiles**, rounded up per cell. These are
equipment-free, ammunition-limited monsters that shoot through bars, not
decorative prisoners or a 65% chance of one guard. The same staffing ratio
applies to ordinary prison cells and gallery bays; galleries round their two
sides independently. Guards are either **all Goblins (75%) or all Kobolds (25%)
in a given barred room**, never mixed. Other enemies cannot spawn inside these
cells. All guards behind barred prison or gallery bars are **gearless**: they
never receive a weapon, armor or shield and therefore drop none, though they
keep ordinary humanoid HP scaling and depth-based prefix chances. This includes
explorer-gallery reinforcements. Gallery Giant
Spiders appear in the unbarred central aisle only. Guards are placed before
ambient encounters and use a special placement exception for enclosed cells:
they may be closer to stairs than roaming monsters, but cannot occupy the
protected 3×3 landing. Spike/arrow trap placement avoids occupying the cells'
potential guard positions. All guard state, ammunition and roles survive
rotation and save/replay without an extra generation roll.

The fixed cell-density rule has a substantial **combat and balance cost**:
more guaranteed archers means more arrows, danger and potential XP in prison-
heavy dungeons. Worldgen enlarges its encounter funding when necessary so the
prison quota, gallery guards, throne and champion encounters can all coexist;
it does not silently abandon promised cell occupants. This may increase total
monster counts rather than only substituting one enemy role for another.
Dungeon-wide balance and loot/XP exposure need separate measurement before
release; the player can still avoid optional cells or shoot through their bars.

From **D2 (z:-5) onward**, the dungeon guarantees a full **crossfire Prison
gallery on D2**. That signature room's special 17×11 footprint is reserved
**before** ordinary prisons claim rectangular space, while preserving the
mandatory Prison quota. Other eligible depths independently have a **70%
reservation-attempt chance** to build an additional gallery, capped at one
per floor. A failed optional attempt may be skipped, but failure to place or
validate the guaranteed D2 gallery rejects that floor candidate instead of
quietly producing a dungeon without the feature. A gallery counts as **one
Prison room** toward the quota, and remains a dead-end optional branch that
does not gate stairs, progression keys, throne or artifact.

A crossfire gallery occupies a reserved **17×11 exterior** room footprint
(**15×9 interior**), rotated so the main doorway faces down its length.
The middle aisle is three tiles wide. Continuous iron bars divide it from
**two long ranged-guard cells**, which connect to each other along the far
wall in a U-shape. No side doors interrupt the bars. Instead, **one central
iron-barred prison door** at the end of the aisle controls entry into the
entire connected cell. The guaranteed treasure chest sits inside the rear
cell, clear of the doorway; there is no ordinary stone wall or ordinary
wooden/stone reward door across the aisle. Eight-way movement cannot bypass
the closed gate into the cells.

The first row of the three-tile-wide exposed aisle is a **visible gallery alarm
threshold**. Every square in that row carries a small, 70%-scale,
50%-transparent `dwarven-dais.png` floor engraving (ASCII: `◇`) on the ordinary
stone floor. Stepping onto **any** of these three squares immediately applies
the existing **Alarmed** status to all living ranged guards *currently inside
that gallery*, including its connected rear aisle. It happens before the next
enemy turn, needs no LOS or RNG check, and works when the hero is invisible
(without revealing an invisible hero or bypassing normal targeting rules). The
ordinary AGGRO +2, expiry, movement, and ranged firing rules stay unchanged.
Guards outside the barred bays and unrelated prisoners are not affected; already
Alarmed guards are not re-alarmed and do not create repeated log messages. When
at least one new guard is alerted, the only log message is `The engraved floor
clicks.`; it never names the guards or says that they are alerted. The threshold
itself remains passable, blocks neither projectiles nor vision, and does not
consume an extra action beyond walking onto it. Its positions are saved within
gallery geometry and rotate with the dungeon; individual enemy Alarmed states
already persist via the regular save/replay mechanism.

Every side cell contains **at least one genuine ranged monster for each six
walkable cell squares (rounded up per side)**. With the current 15×2-tile bays
this means **five shooters per side, ten total** rather than the former one per
side. Shooters are distributed along the length, have real ammunition, use
existing LOS and ranged-combat AI through the bars, and count fully against the
normal floor encounter budget before roaming enemies. This is an intentionally
dangerous optional branch, not a progression requirement. Gallery shooters
receive ordinary humanoid HP scaling and the same depth-based prefix chances as
other Ruins encounters, but no equipment. Prefixes affect normal monster stats,
defenses and melee behavior, but cannot raise the fixed ATK of arrows or stones.
This makes some guards harder to eliminate without multiplying the gallery's
fixed ranged damage. Gallery cells also contain visible scraps of
fish, food and other refuse; this dressing does not obstruct movement, sight or
projectiles. Each gallery also has two independent **20%** optional rolls. One
places a Giant Spider in the unobstructed central aisle, never inside a barred
shooter cell. The other places one additional chest on a free, trap-safe aisle
tile; the guaranteed chest behind the prison door is never replaced. These
optional encounters and rewards are rolled during seeded generation and survive
saves. If the floor cannot fund the promised archers, generation must not
substitute fake archers or quietly accept a less-populated gallery. The far-end
chest remains a one-tier-higher reward, capped at the ordinary loot ceiling and
substituted for discretionary floor loot. Gallery geometry, door state, enemy
roles and reward persist through rotations and save/replay.

### Dwarven Ruins Crusher and corridor consistency (v168 / schema 89)

Every **newly generated** Dwarven Ruins dungeon must contain **at least one
working Crusher**, in addition to its exactly one guaranteed poison-gas
chamber and the mandatory D2 crossfire gallery. These room-based guarantees
apply only to procedurally generated floors; the imported DF floor has no
generated rooms and never hosts a gas chamber, Crusher or gallery. The
guaranteed Crusher is located on a different generated floor from the gas
chamber, at z:-5 or deeper; other eligible generated floors may still gain one
through the existing **30% roll**.
A Crusher encounter is not required to reach stairs, keys, the royal chest
or the main artifact.

To prevent the previous zero-Crusher dungeons, the room generator now
reserves a suitable **9×11 or 11×9 outside-wall footprint** on eligible
floors **before** connecting rooms or adding prisons, vaults, debris, loot
and furnishings. It is an optional one-port side room, kept out of the
mandatory prison count and off the main route. The room stays clear so its
three-row moving-wall mechanism and escape lanes are actually usable.
Generation rejects a world without the guaranteed Crusher rather than
silently accepting a dungeon with none. This does not increase damage:
Crusher jaws deal 80% max HP to the hero and ordinary monsters, but
only 20% to Champions/bosses. The once-per-monster anti-farming cap and
warning/cooldown remain in place.

After rubble collapses and access repairs, a deterministic corridor finishing
pass widens **straight one-cell passages outside rooms** wherever adjacent solid
rock can safely be converted to marble. No room border, protected door,
staircase or surrounding one-tile room buffer may be carved through. A one-cell
bottleneck is still possible immediately against an authored door jamb; it is
better to retain an isolated narrow part than create an accidental bypass around
a gate or prison lock. After the progression gate and special room roles are
chosen, but before ordinary locks, furniture and hazards, suitable ordinary
rooms may connect to an existing adjacent corridor via a second one- or
two-tile opening, on a **different wall** from the original entrance.
Stair halls, prisons, landmarks, lock-required vaults, key chambers and
mechanism rooms are excluded; retain a suitable single-entry gas chamber
candidate. Thematic vaults such as library archives and fortified barracks can
also gain a second entrance if their definition permits it. Vaults requiring
closed doors retain a closed, unlocked door at every entrance.
A through room cannot receive a random entrance lock, even if a secondary
entrance starts blocked by rubble.
The extra opening must preserve minimum walking separation and cannot connect
regions previously separated by a protected door, even diagonally. On the
lowest floor, one such secondary entrance may be blocked by rubble without
closing its original route. This polishing is applied only to newly generated worlds,
preserving save/replay coordinates without load-time rerolls.

**Gameplay decisions and feedback:** The player can choose to investigate,
avoid or deliberately use a visibly grooved side chamber. The advancing
walls remain readable on the floor itself and can threaten creatures.
The optional room is never necessary for progression, and crossing the
rest of the dungeon becomes less prone to one-cell movement bottlenecks.

### Dwarven Crusher — opposing stone jaws (v85)

From D2 (`z:-5`) downward, eligible optional Ruins rooms can host one
Crusher. The **30% floor selection chance** applies only to eligible floors
not containing the dungeon's guaranteed gas chamber. Crusher encounters
are placed away from mandatory progression, keys, stairs and protected vaults.
Only a limited number of non-critical furnishings may be displaced to create
a clear, legible crushing passage. The reserved chamber has its entrance
on a short end. Every danger tile must be at least three Chebyshev tiles
from either door leaf, leaving two safe rows between the door and the strip.
A Crusher chamber has exactly one entrance; it cannot occupy a through room.

**The Crusher is no longer a single-tile slab trap.** Two opposing original
room walls contain **moving stone jaws**. Its whole threat strip is **five
tiles long** and five to eight tiles wide, extending **all the way between
those opposing walls** (at least 25 threatened floor squares). Visible
pressure plates in the central lane and grooved entry tracks on the walls
mark the mechanism. The full swept strip is reserved against all generated
furniture, decorations and loot, even on unobstructed marble between the
tracks and pressure plates. Any creature stepping on a plate arms it. A log and
small active-status countdown warn the player; the former large
`CRUSHER!` popup was removed.

The triggering action is safe. On each **subsequent consumed player action**,
the masonry emerges one tile from **each opposing wall**, becomes temporarily
impassable and blocks projectiles and sight. For a five-tile passage, both walls
meet on the **third action after triggering**; wider passages take a
proportionate number of actions. Before the last step, a physical hero or
monster touched by the advancing masonry is **pushed inward by one tile in the
wall's direction of travel**, without losing HP. The player can still escape by
moving lengthwise out of the five-tile strip during their turns; a stone push
does not consume an extra action. Forced motion updates enemy occupancy, player
camera/FOV, and auto-travel consistently. Pushing never moves through stone or
stacks corporeal actors: a blocking actor is first pushed inward if possible.
Actors who cannot be pushed (e.g. a crowded center) remain trapped and are hurt
at the final squeeze, never earlier. At the last step, a terminal strike state
holds for one consumed player action so the center pressure plates visibly
become two opposed wall faces with a narrow seam (the real stone-wall artwork is
cropped horizontally or vertically based on jaw direction). This final held
frame does **not** hit again. The jaws then retract one tile from each side per
consumed player action, at the same speed as compression and in reverse order.
Retraction deals no damage or displacement. The three-turn cooldown starts only
when both jaws have fully retracted. Each step restores the original terrain;
opening the inventory, animations, enemy bonus actions, reloading, and time
spent on other z-levels never advance the mechanism.

Only the **terminal collision**, when the opposing jaws seal the central
squishing zone, causes damage. A caught player takes `ceil(0.80 × maximum HP)`,
ignoring numerical DEF, dodge and glancing, but retaining God Mode and fatal-hit
shields. Ordinary monsters take **80% max HP**, and Champions/bosses **20% max
HP**, once per final collision. The same monster may be injured on future
activations of that Crusher (no permanent one-hit immunity), including lethal
repeated activations. The 80% figure is **80% of maximum HP as a flat
subtraction** (not 80% of current HP and not a floor at 20% HP), so a previously
wounded monster can die from the hit. Temporary fatal-hit protection remains
effective. Ethereal monsters completely ignore Crusher displacement and damage.
They also ignore spike traps, wall arrows, and room gas. Monster environmental
deaths grant no XP. Combat logs say the Crusher **squeezes** its victim,
distinguishing compression damage from an ordinary weapon hit. Triggers and
damage are deterministic turn events; wall progress, original tile records and
geometry persist in deep-floor save state and rotate with the map. There is no
persistent per-monster hit list. Auto-travel considers the *entire* danger strip
known and refuses to traverse it automatically.

**Crusher push/squeeze redesign (v175 / save schema 96):** This supersedes
v174's early-step collision damage: intermediate advancing jaws only shove
physical actors inward one square, and only terminal contact inflicts damage. No
RNG draws are consumed by shoving. Occupied destinations are resolved
deterministically by pushing blockers inward first; if the remaining center has
no vacancy, actors are held in place until final compression. A single closing
event never damages the same monster twice, but a subsequent Crusher activation
can injure or kill the same monster. Ethereal monsters phase through both
movement and damage, unchanged. Unaware monsters avoid Crusher trigger plates
while roaming randomly, walking far routes, and returning home; far route
searches treat the triggers as blocked and reject stale cached routes. If no
safe idle step exists, the monster waits. Monsters actively chasing the player,
pushed by other abilities, or otherwise deliberately moved onto plates may still
activate them. Players can therefore bait or push opponents onto a trigger;
flying and ethereal monsters do not depress the Crusher plates. Ethereal
monsters remain immune to Crusher damage and displacement. A flying monster can
still be struck by jaws activated by another actor, since the walls close across
the passage rather than rising from the floor.

**Crusher reward (v171):** Every functional Crusher room holds exactly one
unopened chest beyond the far end of its five-tile crushing strip, farther
from the room entrance than the pressure plates. The chest lies on safe
floor, never beneath a moving jaw; reaching it means deciding whether to
cross the visible mechanism, retreat when the walls advance or lure enemies
into the danger zone. It uses the normal chest opening/one-time loot rules
and a depth-appropriate tier, capped by the Ruins loot-tier limit. A Crusher
chest consumes one ordinary floor chest allowance before discretionary
chests are placed, without changing the guaranteed artifact or royal chest.
The chest coordinate and association are saved with the hazard and item and
rotate with the room. Monsters damaged by the terminal pinch show visible
damage and an explanatory log if seen. Temporary magical immunity only
protects the current collision: a protected monster is not marked as already
injured, so a later real hit can still affect it. Ordinary monster damage
was raised from **50% to 80% maximum HP** in v171; the **20%**
Champion/boss fraction is unchanged. As of v175, these damage values apply
on terminal compression only, and are repeatable on later activations.

**Game version v164 / save schema 85:** new gallery geometry/enemy allocation,
solid advancing Crusher tile and jaw step/base-tile state change the
world-generation and replay contracts; old saves are not migrated.

### Sealed poison-gas treasure chambers (v83)

Every newly generated Dwarven Ruins dungeon contains **exactly one guaranteed
poison-gas chamber** from **z:-5 downward**, regardless of whether the dungeon
has 3, 4 or 5 Ruins floors. Generation chooses an eligible depth from a
seed-derived ordering and tries the other eligible floors when the first cannot
fit a legal chamber. A failed candidate does **not** silently omit the chamber:
the whole world candidate is rejected for bounded world regeneration. The
requirement is not one chamber *per floor*: the chamber takes the single major
hazard slot on its own floor, leaving other eligible floors with an independent
**30% Crusher chance**. Gas placement is no longer a 25% selection roll.

A chamber must occupy an optional non-Prison **single-doorway side room**
without mandatory progression, vaults, keys, stairs or royal/artifact loot. It
must fit two linked entrance leaves, a reachable chest and a separate walkable
approach to a visible valve. Prisons retain the required 20–30% quota. The chest
is funded by removing an optional Prison or ordinary reward chest when the floor
budget is already spent; guaranteed gallery, vault, throne and artifact loot is
not sacrificed. Inability to preserve these rules rejects the world rather than
producing a softlock or missing signature room.

Even before opening the chest, distinctive **vent grates and a pressure-release
valve** signal danger; the chest itself is the trigger. Bumping or tapping an
adjacent valve operates it with the same deterministic player-action system as
movement. The first turn of valve operation is saved and persists if the player
steps away or fights before finishing. **Two valve interaction turns** fully
open it. The valve works without a weapon or matching key. Normal dungeon locks,
breaching, entrance keys and ordinary door behavior are unchanged.

Opening the marked chest awards its loot exactly once, closes any intact
owned entrance leaves under an **emergency seal**, then begins a **15-action
gas window**. The opening action is free of gas damage. Thereafter, each
consumed player action while inside the room (including failed breach attempts
and waiting) deals `max(1, ceil(0.08 × current maximum HP))`, bypassing
numerical DEF, dodge and armor glancing. The exposure test is performed
**after** movement or an interaction, so stepping onto a broken/open doorway,
opening the valve, or leaving the room ends damage for that action. There is
no poison-status timer to cure. God Mode and one-use fatal-hit protection still
apply. Living monsters remaining inside also take environmental max-HP damage;
undead and construct monsters are immune to the gas. Deaths award no player XP
or kill credit. The room vents by itself after **15 active turns**, leaving no
permanent lock.

A sealed entrance can alternatively be broken with an equipped weapon. It
requires **two successful hits** across the pair of leaves with independent
success per attempted action `P = min(0.50, playerBreachAtk() / 100)`. Blunt
weapons increase the effective breach ATK by 25%.
Failures consume a turn and use ordinary door-breach Alarm rolls. The two
leaves share progress, so alternating them does not reset or duplicate work;
no key can unlock the emergency seal. Fists can never breach it, so the visible
valve is always the weapon-independent response. A pre-breached leaf stays
broken even if the chest triggers later. A creature occupying a leaf does not
prevent sealing: it may move **off** the occupied tile on its next action but
no new actor may move onto a sealed leaf. Items on door tiles remain present
for recovery; they do not jam the mechanism.

Gas chambers use two **100×100 object-only transparent PNGs** placed over the
normal marble background (`dwarven-gas-valve.png` and `dwarven-gas-vent.png`).
Gas inside the chamber has a readable green floor overlay in tiles and a
supplementary `≈` mark in ASCII. The green haze draws above all floor props,
including decorative dwarven remains and searchable corpses, but below living
actors; it does not obscure combatants. While exposed the player's status strip
displays the active timer. The chamber's authoritative `hazards[]` entry
contains immutable post-rotation world-space geometry, valve progress, door
successful-hit progress, remaining turns, and the `dormant → active → vented`
state. All values persist across save/load and replay; no render frame or
inventory redraw advances the gas clock, and other z-level turns do not advance
it. A fatal hit records **`poison gas`** separately from `dwarven crusher` or
`dungeon trap` in death payloads. **Save/replay schema 83, game v161**
introduces the gas tiles and chamber state; old save compatibility is
intentionally not provided.

The browser client sends these death causes separately. Apply
`supabase-graveyard-death-causes.sql` before deploying: older Graveyard
constraints omit `poison gas`, `dwarven crusher` and the artifact death causes,
so Supabase rejects those submissions with HTTP 400 even though the game shows
the correct local cause. Section 84 lists the complete accepted cause set.

### Dwarven Ruins integration rules and verification (v162)

Primary structural entrances are **two-leaf doorways**, while secondary
ordinary entrances can have one or two leaves. A crossfire gallery has one
additional **single-leaf reward-alcove door** at the far end; it is not
an ordinary room entrance. Tests identify these categories from generated
room metadata rather than assuming that all closed doors form pairs.
Bumping an ordinary closed door still opens it in one consumed action; opened
state persists through save/replay, and normal door closing remains available.
The two leaves of an *active gas-chamber emergency seal* are a different
mechanism and still share breach progress, as described above.

Both dangerous room types remain **optional and visibly telegraphed**:
Crusher pressure plates and tracks mark impact tiles, while gas vents and the
emergency valve identify suspicious treasure chambers before opening a chest.
Inspecting the emergency valve shows only its name; it gives no tooltip about
its operating time or how to use it. The Crusher provides one spent-action
reaction window with no temporary blocking terrain; gas can be escaped via the
two-turn valve or weapon strikes. Neither introduces unavoidable progression
locks. Environmental monster deaths grant no XP. Timers depend on consumed
actions on the active floor rather than animation time, and state restores
without additional random rolls.

The deterministic Ruins survey (`node tests/dwarven-ruins-hazard-survey.cjs`)
uses the actual generator and validates floor-count range, prison quotas,
registered door geometry, optional galleries and their shooters, hazard
placement, progression topology and selected save/restoration states. Its short
fixed-seed sample found **42/42 valid floors in 12 worlds** (7 three-floor, 4
four-floor, 1 five-floor), with **116 functional prison rooms against 113
required**, 12 galleries, 9 Crushers and 4 gas chambers. These are *sample
outcomes*, not the intended global spawn rates. For release statistics, run
`node tests/dwarven-ruins-hazard-survey.cjs --full` (500 seeds), then inspect
actual spawn frequencies, key/loot density and recovery cost for different
player builds. The short survey does **not** establish stable long-run
frequencies, unmodified loot economics or expected crossing damage.

Rule-level checks additionally cover real bump/open/close actions, prison cell
quotas, crossfire shooter geometry, trapped doors, hazard damage, valve/breach,
traps' DEF bypass, throne rotation and Death Bolt. Browser Cypress execution,
mobile/tile/ASCII visual inspection and Supabase death-cause constraints are
separate release gates; headless rule checks are not substitutes. The browser
supports the death labels `dwarven crusher`, `poison gas` and `dungeon trap`;
apply the Graveyard migration in section 84 so all three are accepted.

The four throne-facing sprites are supplied as **100×100 transparent PNGs**,
with the original artwork scaled proportionally. The Death Bolt projectile
uses the standalone `img/projectiles/death-bolt.png` sprite and preloads through
the normal image pipeline before its 650 ms purely visual flight.

Vault entrance limits are measured from the actual room graph, including loop
connections, so a one-entrance archive/tomb cannot silently gain a second route.
Vault internal zones are oriented from the room entrance and actively drive
furniture, water/rubble patterns and tactical slot preference instead of
existing only as labels.

Vault and ordinary-room tactical slots are geometric roles, not monster names:

```text
backline  -> far from the entrance with a clear projectile line
frontline -> near entrances and chokepoints
group     -> clustered interior positions
champion  -> guarded tactical position
any       -> remaining valid interior positions
```

A vault backline slot is strict: when a shooter-capable family is available the
floor ensures such a family participates, and the backline spawn is forced to be
an actual ranged variant with normal starting ammunition. Frontline/group slots
suppress the ranged role even when the underlying species can normally roll as a
shooter. Champion placement cannot consume a backline slot, and room props are
kept out of the clear firing lane from backline to entrance. This lets the same
fortified architecture produce different species compositions without
hard-coding a Goblin or Skeleton to a coordinate. The later lift placement also
leaves every authored tactical slot as ordinary floor, so its platform cannot
replace a defender's planned position.

Room furniture is mechanical terrain. Barracks/dormitories use beds, libraries
use sight-blocking shelves, dining halls use tables, storage/forge/workshops use
crates, and prisons use bars. Beds (including bed barricades) and all other
room-specific furniture are forbidden **anywhere inside a Ruins stair room**.
Dedicated downward stair halls have at most a **4×4 walkable interior**
(6×6 including walls); the 3×3 clear stair landing remains mandatory.
Entrance halls and the older Fort's existing descent retain their geometry.
Other rooms may contain their normal furniture, even when they happen to be
close to a staircase. Dwarven crates remain solid to movement and projectiles
until destroyed by equipped-weapon strikes. Intact crates have **1 HP** and break in a single
weapon strike regardless of ATK, without hit/miss/critical rolls. **10% of
placed crates start as broken, walkable debris**, without an intact container to
smash or loot. Bare fists cannot damage crates; weapon strikes cost **1 turn**
and reuse the player's cosmetic melee lunge. Every successful weapon strike
against a crate immediately Alarms all eligible
nonpassive monsters within **5 tiles of the crate** (Chebyshev distance, no
sight requirement). Each strike independently has a **25% chance** to Alarm the
nearest eligible, not-yet-Alarmed monster **beyond that radius**, without a
maximum distance. Ties resolve by
stable enemy ID. These sound effects also apply when the player is invisible:
Alarmed does not reveal the player or bypass normal visibility and pursuit
rules. Newly Alarmed monsters visible in the main view log
`<name> is alarmed by the noise.`; offscreen monsters are alerted silently. Both
the guaranteed radius and the distant chance are independently editable as
`alarmNearbyRadius` and `alarmDistantChance` in `content/world_generation.json`
under `dungeons.dwarvenRuins.crates`. Crate noise is resolved before enemies
take their turn, regardless of the player's attack animation. A destroyed crate
immediately becomes **walkable crate debris** (`dwarvencratepieces`) for game
rules and save/replay. Broken boards, iron bands and any pre-rolled loot appear
immediately, including during the player's **132 ms attack lunge**. Crates have
no sinking, shrinking or fading death effect. Debris remains over the marble
floor; ASCII uses `;`. Debris does not block movement, sight, projectiles or
auto-travel, cannot be smashed again, and remains beneath dropped loot and actors.
Its unique terrain code persists in the existing floor map, including replay
snapshots; no separate timer or destruction flag is needed. Destruction logs
`You smash dwarven crate into pieces.` Each generated crate rolls its contents
**once during accepted world generation** and persists its remaining HP and
pre-rolled contents per dungeon floor. Empty
crates yield no items. At world night, smashing an intact crate independently
has a **15%** chance to release a **Schpukus** onto the debris without changing
its loot. With `rarity: 0`, Schpukus is excluded from natural spawn pools and stays active underground after
dawn. The small crate loot table is editable in
`content/world_generation.json` → `dungeons.dwarvenRuins.crates`: the defaults
provide a **16.9% total drop chance**, with one result per crate:

| Result | Chance per crate |
|---|---:|
| Nothing | 83.1% |
| Life Potion | 6% |
| Scroll of Invisibility | 1% |
| Scroll of Identification | 3% |
| Potion of Stone Skin | 1.8% |
| Potion of Berserk | 1.8% |
| Scroll of Fear | 1.2% |
| Scroll of Chaos | 0.9% |
| Scroll of Fireball | 0.9% |
| Scroll of Death Shield | 0.3% |

The six tactical consumables together account for 6.9% of crates. Life Potion
and both ordinary scroll types account for 6% and 4%; the empty share is 83.1%.
Death Shield remains the rarest. Drops appear on the broken crate tile, are
picked up normally, and cannot be rerolled through save/load or replay. The
JSON loot entries use **relative weights**: `P(result) = weight / sum(all weights)`.
Supported kinds are `null` (nothing), `potion`, `speedpotion`,
`scrollOfInvisibility`, `idscroll`, and all six tactical consumable IDs; changing
weights changes the odds without code edits. Contents use exactly one seeded roll
per crate during generation. Existing generated crates retain their saved
contents; the expanded table is used for new worlds. Destroyed terrain and
remaining ground loot persist as part of the existing dungeon map/ground item
records. Vaults add their own patterns, including water in cisterns and rubble
in collapsed halls. Fortified barracks and barricaded dormitories drag bed
frames into chokepoints. Final-floor dormitories have a strong additional
barricade chance, except the final room containing the sealed Deep Mines work
stair: that room never contains beds, bed barricades, or bookshelves, regardless
of its other room/vault roles. Furniture never replaces stairs, keys, doors, or
the protected room center/door approach used by traversal validation.

Environmental damage now rises continuously with normalized floor progress:
rubble pressure scales **0.9x → 1.3x**, decorative-remains pressure **0.8x →
1.5x**, breached-door pressure **0.75x → 2.0x**, dormitory barricade chance **5%
→ 22%**, and optional defensive debris **3% → 16%** before the final-floor
override. **Ambient `dwarvenremains` and searchable skeletal remains are
separate populations and have different loot tables.** Each Ruins floor keeps
the original seeded **2–4 ambient `dwarvenremains`** roll, scaled by depth. In
addition, it rolls **3–5 searchable skeletal remains** as real `skeleton` ground
objects using the normal one-time search rules and an independent **10% loot
chance**. The two populations use separate placement rolls and cannot occupy the
same tile. These ambient remains are distributed outside prison-cell interiors;
cell-specific skeletons are generated independently so the scattered remains
population is not reduced by adding prison occupants.

On the final floor, both populations become denser to sell the failed-last-stand
scene. Ambient remains use at least a **2.5x** multiplier, yielding **5–10**
`dwarvenremains` before room-specific decorations; searchable skeletons
independently use at least a **2.5x** multiplier, yielding **8–13** ambient
searchable corpses before any progression-key corpse. The final floor also
raises rubble to at least **1.65x**, ordinary breached-door pressure to at least
**5x**, and multiplies barricade pressure by **2.2x**. It always guarantees two
major **scenarios**: the mandatory throne hall last stand and a separate
optional artifact vault. The former guaranteed
fortified-barracks/barricaded-dormitory/forge-killzone/collapsed-hall selection
has been removed; any additional fitted vault uses the normal weighted roll. The
result should visibly read as a failed holdout: more broken defenses, bodies,
rubble and improvised chokepoints, while the sealed lower transition still
points only toward continued excavation in the future Deep Mines.
The final floor attempts up to three additional small treasure chambers in
unused rock: two hidden behind ordinary-looking false walls, one behind
rubble. Each contains a normal depth-biased chest and one gem. They are
optional and never overlap an existing room, mechanism, stair or mandatory
route. Approximately half of chambers hidden behind walls, rounded randomly
for odd counts, are opened by a wall-mounted lever instead of a Pickaxe.
Rubble-blocked chambers always remain excavatable.
Each lever stands in an accessible ordinary room on the same floor, at
least three tiles from any doorway, and opens exactly one hidden wall.
Lever-only walls cannot be mined. If no safe lever position exists, the
wall remains breakable. Pulling a lever costs one turn, permanently opens
its linked wall and leaves the lever pulled. Nothing identifies the linked
wall to the player. Fewer chambers are placed if space is insufficient.
Coordinates, opened terrain and rewards persist in save/load and replay.

Ordinary Ruins loot uses a depth budget rather than one fixed chest:

```text
lootBudget = 2 × (1 + floorIndex × 0.10)
tierBias   = min(0.55, floorIndex × 0.12 + room/vault bonuses)
adjustedWeight(tier) = baseWeight(tier) × (1 + tierBias × (tier - 1))
```

The budget is rounded to whole ordinary chests; major vaults can add an extra
budget point. Room/vault multipliers bias where rewards are concentrated, so
armories and treasuries attract more of the floor's reward budget than dining
halls or dormitories. Existing chest generation, Magic Find and identification
rules still resolve the contents.

Exactly **one additional guaranteed artifact chest** exists in the Dwarven Ruins
stratum, on the final floor, separate from the existing Fort artifact. The
final-floor generator first reserves a reachable optional treasury/sealed-tomb/
trapped-armory vault **and a specific free tile inside it** before props, traps,
or enemies are placed. If none of those normal artifact vaults fits, the
farthest suitable optional branch is promoted into a dedicated **Guarded
Artifact Chamber** with its own locked entrance, trap options,
guard/frontline/backline roles and reliquary zone. The chest is reserved before
population, so later props, traps or enemies cannot consume its location. The
artifact chest is not required for descent. Prison-room reservations are only
preferences: when no unreserved room fits an ordinary or artifact vault, vault
selection falls back to reserved rooms instead of discarding the floor.

After traps, encounters and Ruins loot are populated, a final deterministic
validator is invoked by real new-world generation before the world is accepted.
Vaults that require a closed or locked entrance are only assigned where that
entrance is structurally meaningful; ordinary Prison rooms must successfully
build their barred side cell during floor generation rather than relying on a
later whole-world rejection. It verifies floor count, room-graph and physical
entrance/exit separation, room/vault connectivity, trap-safe mandatory
traversal, solvable key dependencies, the Champion guarantee, valid enemy
terrain/clearance, ground-object conflicts, nonempty sealed prison cells with no
eight-direction bypass routes, exactly one final-floor artifact, occupied
throne-hall frontline/support slots, the world-rolled Champion-per-floor budget,
the lift endpoints and the sealed Deep Mines continuation. Structural floor
failures are retried by the floor generator; a late population failure
discards the world attempt and regenerates it, up to **5 configured attempts**,
including late rejections for unreachable tower sites or missing opposite-edge
traveller routes.
Each attempt starts with the configured, unrotated dimensions. Enemy IDs restart
for every discarded attempt so the number of retries cannot alter stable IDs or
replay ordering in the accepted world.

Optional natural boulders in the Ruins must preserve cardinal, trap-free
walking connections without relying on closed or locked doors as alternative
routes. Doorway approaches and Throne Hall guard positions stay clear. When
safe candidates run out, fewer boulders are placed. Players can reach mandatory
stairs and keys without triggering a trap or mining a boulder.

Tile and ASCII modes distinguish locked, intact-open and breached progression
gates, while reusing the normal solid dwarven door sprites for room entrances
and progression gates. The bars beside a prison cell use
`dwarven-prison-bars.png`; closed and locked cell leaves use
`dwarven-prison-door-locked.png`, with `dwarven-gate-open.png` reserved for
their open state. Breached prison doors have their own broken barred-door
artwork, distinct from breached solid gates. The pulled lever has dedicated
`dwarven-lever-pulled.png` art. Room furniture/barricades are mechanical terrain
with dedicated ASCII glyphs, colors, inspect strings, and tile art displayed at
40×40 for beds, dragged-bed barricades, bookshelves, tables, crates, and prison
bars. The bed barricade and smashed-crate pieces use transparent 100×100 source
sprites; the barricade keeps a recognizable headboard, mattress and legs with
simple shapes. These images are precached for offline play alongside the
prison-door and pulled-lever sprites. The Dwarven Key uses
`img/tiles/dwarven-key.png` consistently on the ground and in inventory.

The surface `dwarvengate` must remain spatially distinct from ordinary cave
entrances. Gate selection skips any candidate within **15 Chebyshev tiles** of
a non-crypt random cave entrance, so an unlucky nearby cave makes the fort move
instead of discarding the world. If no legal candidate remains, the old
post-build check still rejects that world attempt. Because the fort's z:-3
`dwarvenfortexit` uses the same world-space coordinate as the surface gate, this
also keeps ordinary cave ascents and exits well away from the fort exit.

The fort contains **5–9 searchable skeletal remains**, spread over its marble
floor without overlapping existing props. These are separate from decorative
dwarven remains on rubble. Each skeleton has an independent **10%** chance of
containing the usual skeletal-remains loot, decided during world generation:
there is no guaranteed reward (5–9 skeletons yield 0.5–0.9 rewards on average).
The other 90% can be searched once but are empty. Searching never rerolls loot
eligibility. If a discovered weapon is automatically equipped, its discovery
message appears before the automatic-equip message; equipping still resolves
immediately in the same action. Skeletons, their loot flags, and searched state
persist in saves and replay; loot stays on the skeleton's own level and map
identity.

Fort ghost placement is guaranteed from actual valid floor candidates rather
than from a fixed number of blind coordinate attempts. During world generation,
the game collects marble tiles inside the fort, excludes tiles too close to the
entrance, and randomly chooses up to **8 distinct positions**. Therefore a
normally generated fort receives eight Ghosts as long as at least eight valid
candidate tiles exist.

The guaranteed artifact chest is created as a tier-5 chest with
`artifactGuaranteed: true` on the fort's z:-3 chain map. When looted, it is
removed from `groundItems`, and loading **must not recreate it**. The loader
may correct old location metadata only for an existing unopened chest already
marked `artifactGuaranteed`; it never converts an unrelated fort chest into an
artifact chest, nor treats the absence of a chest as corrupted data.

When these props (and other named ground objects such as skeletons,
campfires, dwarven remains, or a wheelbarrow) are picked up by the
"inspect surroundings" scan of nearby tiles, each is labeled by its own
name (e.g. "an anvil").

</details>

---

# 14. Underground Structure

The normal generated depth chain is:

```text
Surface
  ↓
z:-1 caves
  ↓
z:-2 deeper caves
  ↓
z:-3 Dwarven Fort / D0
  ↓
z:-4 ... z:-7/-9 Dwarven Ruins (4–6 floors, one imported DF level)
  ↓
z:-9 ... z:-13 Dwarven Mines (4–5 floors, starting one Z below the Ruins)
```

The **Crypt is a separate map/structure**, but its first level shares the z:-1
underground coordinate with the normal caves and its dedicated second level
uses **z:-2**. A z value identifies depth, not a unique map. The crypt's
dedicated `cryptstairsdown` / `cryptstairsup` transitions and the saved
`currentLevelKind` distinguish Crypt Level 2 from the generic z:-2 cave map.

## Whole-world cardinal rotation

Once a newly generated world has passed the dungeon population validator and all
actors and loot have been placed, one seeded roll chooses one of four
orientations with equal **25%** probability: unchanged (cold north), 90°
clockwise (cold east), 180° (cold south) or 270° (cold west). This is a true map
rotation, not a movement or temperature modifier: the surface, shared caves,
crypt, Dwarven Fort, every deeper Ruins floor, entrances, stairs, locks and
their keys, traps and projectile directions, and terrain underlays are
transformed together. This includes the secondary lock ID required by a
progression key inside a locked side room: it must continue to identify the same
rotated lock. The stone tower, including the surface footprint, entrance, four
elevated terrain/discovery grids, every stair and door, monsters and chests, is
generated **before** this cardinal rotation and transforms in the same pass.
Each of its four directions is equally likely, and its local landing coordinates
are translated into the final rotated layout. On rectangular worlds, a
quarter-turn swaps width and height. Each fresh generation restores the
configured, unrotated dimensions before allocating maps, including when
regenerating multiple worlds in the same session. Stored coordinates already
describe the rotated layout, so save/replay needs no new rotation flag, and
seeded gameplay remains deterministic. Cosmetic cave decorations are then hashed
against the final rotated coordinates without consuming RNG.

## z:-1: Shared cave layer (includes crypt and mausoleum)

Normal caves are generated on the shared underground map. The complete z:-1
world-space terrain grid is also saved, alongside each cave's local geometry.
When restoring a save or replay, that shared grid remains authoritative after
special-location overlays are reconstructed. This preserves terrain changed
independently of individual caves, including the exact positions of passages,
stairs and burial tiles, without generating a new layout or advancing gameplay
RNG. Cave-local maps describe geometry and ownership, not separate playable
levels.

The ruined chapel provides a separate entrance into the **Crypt area on this
same underground level**. The crypt is kept separate from randomly generated
cave regions by a generation-time exclusion zone around the crypt footprint,
with the final connectivity test retained as a defensive validation.

Crypt coffins use their own four crypt inscriptions. These are unrelated to the
mysterious tombstone inscriptions dropped by Liches. Each of the four lines is
assigned to one coffin only. Whole-world rotation moves the crypt's stored
coffin coordinates and inscription keys with its terrain. Saving/loading and
replay initialization preserve both the exact coffin positions and each
coffin's generated inscription; they do not create coffins at pre-rotation
coordinates or reassign the inscriptions. No extra rotation flag is required.

If the crypt contains more coffins than the four stored inscriptions:

- one additional coffin says `Stone coffin. It's empty.`
- all remaining coffins say `Stone coffin. The slab is heavy.`

On surface, the cemetery next to the ruined chapel (crypt entrance) contains
graves. Coffins use the `⚰` symbol and are the burial tiles generated by the
crypt. On the first crypt level, their image is layered over crypt floor, rather
than the surface grass fallback. The unfinished-grave description belongs to the
Gravedigger's grave and is not used for crypt coffins. Graves and coffins of
different locations should never be conflated.

The crypt also has dedicated transition text:

- entering: the player descends beneath the ruined chapel
- leaving: the player climbs out of the crypt into the ruined chapel

These transitions do not use the ordinary cave entrance/exit text about
mountain air.

## z:-2: Deeper caves and Crypt Level 2

Some z:-1 caves receive a downward connection.

The second-level source caves can now form **optional connected complexes**.
Each original cave keeps its own floor material: the brown burrow retains the
brown tile/ASCII background inside its source footprint, ordinary grotto and
silhouette regions retain their normal cave floor, and shared connectors use
ordinary cave floor. At generation time each accepted connector has a **30%**
chance to acquire a short water-lined section (up to 9 flank water tiles,
requiring at least 3 connector tiles). **15% of these water-passage rolls** also
flood the middle **1–3 tiles of the connector**, leaving at least one dry
connector tile at either end. Such a link has **no continuous dry causeway**:
non-Merlings must learn Swimming (level 5 is enough for the crossing). All other
water-lined links retain a dry causeway. The effective probability of attempting
a flooded shortcut is **4.5% per eligible accepted connector** (30% × 15%), not
15% of all cave links. Flooded connectors remain optional: all source caves keep
their own independently accessible stairs and dry interior; Swimming never gates
mandatory story progression or the only exit. Flank water replaces only unowned
rock, and flood water replaces only the central carved connector cells. No water
overwrites source cave maps, entrances, or special dungeons. Water-lined links
without suitable flanks stay dry unless their central segment is selected for
flooding. Nearby source components may be joined by short, carved dry corridors
(**2–12 rock tiles**). For two previously separate source caves, the baseline
chance now varies by rock gap: **85–70%** across 2–4 tiles, **60–40%** across
5–8 tiles, and **30–16%** across 9–12 tiles (previously an exponential falloff
from 85% to 5%). A world-seeded affinity of **85–115%** and a mild dry-area
modifier (1 + combined dry area / 15,000)^−0.5 adjust these chances; large
complexes retain the stronger **0.6 multiplier per already joined extra
component**. The resulting chances are typically about **60–80%**, **35–55%**,
and **10–25%** for small separate caves in the respective bands, and are not
guarantees. All original entrances, source cave identities and staircase pairs
remain in place. A complex may contain a grotto, burrow and silhouette cave,
while other caves remain independent. Connected layouts are still navigated as
one shared z:-2 map.

Links are generated **after source cave carving** and exist only on the shared
map. The original source masks, silhouette shapes and the brown burrow's local
floor region are not altered. For each complex the generator stores sorted
source membership and entrances, and partitions its traversable topology into
irregular **territories** using walking-distance seeds. Flooded connector cells
are included as potential Swimming routes in territory assignment, while
dry-only exploration diagnostics exclude them. Territories guide initial enemy
placement but do not constrain monster movement, change AI or add faction rules.
Loot is allocated from a shared world budget by playable area; merging gives no
additional reward.

Connector cells and territory/complex metadata are saved and restored directly;
the shared map is reconstructed by overlaying saved **connector cells, then
water cells (which may overlap the connector's own central cells)** after the
source maps. Rotation transforms both sets of connector cells and territory
anchors along with all stairs and source caves. The new flank-water field is
persistent link metadata: save schema **101 → 102** for flank water and **102 →
103** for the new flooded-connector semantics. Neither cave connections nor
silhouette choices are rerolled on save/load or replay. No compatibility code is
added for older saves.

The generator requires **at least three generic z:-2 source caves**: one
silhouette, one grotto with connected irregular chambers and winding passages,
and one branching burrow. The three required components are generated first;
none can be replaced. Footprints cannot overlap. Multiple descents may belong
to the same shallow cave, but each staircase is paired at identical coordinates
and retains its source cave identity. Failed placement trials use clean map
copies; if any required style is missing, the world is regenerated.

**Additional silhouettes are possible but never guaranteed.** After placing
the three required styles, the generator makes a **70%** world-seeded attempt
to place a second silhouette on an unused parent cave. Each remaining unused
parent has a **65%** chance to receive an optional descent; an accepted
optional descent selects silhouette with **45%** probability (until the
**three-silhouette maximum**), otherwise grotto/burrow according to the current
`optionalGrottoChance`, which remains affected by Cursed World traits. If a
large optional silhouette fails to fit, the generator may try a smaller grotto
or burrow instead. Placement limits and empty parent availability mean these
are attempt probabilities, not guaranteed counts. A connected complex may hold
several distinct silhouette sources, but joining them never merges their
original source masks. Each component adds its ordinary area-weighted threat
and loot capacity; simply choosing silhouette instead of burrow adds no reward.

Grotto footprints vary from 92×72 down to 42×36 tiles, with irregular rooms
linked into a connected chamber network. Burrows vary from 68×52 down to 28×24
tiles and retain their branching, narrow-tunnel identity. One burrow retains its
distinct brown floor. **Topology variation (Deep Caves 2.0, geometry batch)**
now samples connectivity and shape parameters separately for each grotto or
burrow: the cave may have few or many meaningful loops, small or large
chambers/pockets, narrow or wider passages, shorter or longer branches and up to
three water pockets in a grotto or two in a burrow. Water is optional and may
not cut off any dry-floor route. Burrows stay below 63% dry-footprint coverage,
with usual tunnels just one or three tiles wide; large room networks remain the
domain of grottos. All dry floor tiles remain connected to their own staircase.
Subsequent Deep Caves 2.0 batches allow optional connecting corridors and
territory-based populations, but do not change the silhouette extraction or
source layout algorithm. The later loot-budget work is still pending. Crypt maps
and the Dwarven Fort remain separate.

### Monster silhouette cave prototype

Only generic **z:-2** receives silhouette caves. A world-seeded selection from
`content/cave_silhouettes.json` determines each preloaded composite shape, with
optional horizontal mirroring. Transparent enemy images provide geometry only:
the selected monster has **no influence on inhabitants, rewards or tier
preferences**. Normal deep-cave population and entrance safety rules still
apply. Each silhouette component is populated by the same parametric ecosystem
rules as other z:-2 source caves. More silhouettes increase shape variety rather
than creating separate fixed scenarios.

The alpha silhouette becomes dry ordinary cave floor, surrounded by rock. The
prototype receives a uniformly world-seeded target of **700–2,800 dry floor
tiles**, independent of whether it combines two, three or four sources. Size
selection is stable across placement retries. Sampling compensates for the
prototype's fraction of solid pixels, so sparse shapes are enlarged instead of
receiving much less usable floor. The estimate allows 15% of sampled floor for
later rock/water separators. This is an approximate target, not an exact quota:
connectivity repairs, contour changes and separators affect the final count.

The maximum reserved footprint is **112×100 tiles** (previously 60×52). If the
chosen size cannot fit, placement tries 85%, 70% and 55% of the target area,
subject to the same footprint cap. Every accepted layout must retain at least
**500 dry floor tiles after all separators** (previously only 90 sampled tiles
before repairs). A smaller result is rejected and another placement is tried.
This makes exploration area comparable to the other z:-2 cave styles, while
allowing substantially smaller and larger examples. Larger caves retain the
existing population rules: area-based monster counts can increase within their
normal limits; fixed rewards and encounter guarantees are not multiplied.

Detached fragments and diagonal-only limbs receive short cardinal connections;
the staircase has a clear 3×3 landing. After dry connectivity repairs, a light
contour pass softens straight exterior edges of **8 tiles or longer**. Small,
seed-derived tapered bulges and insets move the outline by at most **2 tiles**,
within its reserved bounds. This breaks the cut-off appearance inherited from
flat image borders or sampled outlines without globally blurring the monster
shapes. The pass changes at most **6% of the initial dry-floor cells**.
Only rock connected to the exterior boundary counts as outside: enclosed rock
holes, the 3×3 landing and one-tile limbs are preserved. Insets that disconnect
dry floor and bulges that bridge another lobe are rejected. Proposals use a
stable coordinate/seed hash and do not consume gameplay RNG. Water/rock
obstructions are placed afterwards, so smoothing cannot bypass the 15-tile
limit or turn swimming into a requirement. Other cave generators are unchanged.
The resulting map is saved directly; save format remains **97**.

Horizontal and vertical uninterrupted **dry-floor** runs are capped at **15
tiles** inside silhouette caves. Water is chosen individually for each cave: a
**40% chance of exactly 0% water** (rock-only separators); otherwise the water
probability is sampled from **0–25%** (previously **30% for every cave**). Every
long-run separator then selects water or rock using that cave's probability. Its
choice is retained throughout placement retries. The original silhouette shape,
15-tile cap and mandatory dry reachability remain unchanged.

Rock uses seeded, asymmetric outlines instead of solid square blocks: chipped
corners, notched boulders, L-shaped pieces and compact cross-shaped clusters.
Larger pieces occupy **5–8 cells in a 3×3 footprint** (previously a solid
**9-cell square**); smaller pieces use **3-cell L shapes** (previously solid
**4-cell squares**). Outlines are clipped to existing floor. A rock placement
that forms or completes a small isolated solid rectangle is rejected, including
rectangles formed by adjoining clusters. The surrounding rock mass and
pre-existing holes are not reshaped by this rule. Narrow passages retain a
single-tile fallback where a larger shape would break connectivity. Water keeps
its existing irregular seven-cell or three-cell outlines; each obstruction uses
its cave's independently sampled **0–25% water** chance. Existing rock
boundaries and earlier obstructions are preserved. Placement keeps every dry
floor reachable from the clear 3×3 stair landing; if an obstruction cuts a
narrow passage, a short dry bend reconnects it. Swimming is never required to
explore the cave. A layout that cannot satisfy both the limit and connectivity
is retried rather than accepted with blocked or oversized passages. Diagonals
are not capped. Rock blocks movement, visibility and projectiles under the
existing cave-wall rules. Pools use ordinary deep `water`: they interrupt dry
runs but remain transparent to sight and projectiles. Swimmers and Merlings may
cross them under normal swimming/drowning rules; non-swimmers can always use the
dry route. Thus the 15-tile rule limits continuous dry floor, not swimmers'
travel distance or ranged sightlines. No freezing or special water status is
introduced. Other cave styles retain their previous generation rules. No special
terrain, monster affinity or new status is introduced. Tile mode and ASCII mode
use the existing cave terrain rules.

The browser extracts prototypes directly from transparent PNGs. The JSON at
`content/cave_silhouettes.json` contains only the ordered source IDs and image
paths (91 entries; previously 72), not precomputed shapes. Changing an existing
source PNG requires no build step; a newly added image needs an entry in this
list because static hosting cannot enumerate a directory. No Python or image
tooling is required to run or update the game.

Before world generation starts, a fixed integer hash of the world seed selects
two, three or four distinct sources, without consuming gameplay RNG:

| Source count | Chance per world |
| --- | --- |
| 2 | 30% (previously 60%) |
| 3 | 40% (previously 30%) |
| 4 | 30% (previously 10%) |

The browser prepares **three independently blended prototypes** per new
world. The first uses the original world-seed source selection; the second and
third use deterministic salted seeds and **disjoint source images** from the
same 91-image catalog. This allows 1–3 silhouette caves to have distinct shapes,
not just rotated copies of a single composite. Only the images selected for
these three potential caves (6–12 unique source PNGs) are fetched, rather than
the entire catalog. Preparation completes before any gameplay worldgen starts;
each successful silhouette cave uses the next preloaded prototype, and placement
retries reuse that exact prototype. Loading order, rendering and animation
timing never affect source choice. A missing or invalid required image is a
world-generation error, not an excuse to select a timing-dependent substitute.
Preloading more images may increase new-world startup time, but saved worlds and
replays never need to fetch the original source PNGs.

Extraction reads the PNG's original alpha bytes directly, without canvas or
browser resizing. Sources must be non-interlaced 8-bit RGBA PNGs (all 91 current
images meet this format). PNG filtering and decompression recover the original
pixels exactly. Pixels with alpha below 128 are discarded. The visible shape
is cropped to its bounding box, then reduced to a grid whose longest dimension
is 48 cells. Each cell uses fixed integer pixel boundaries and becomes floor
when at least one quarter of its source pixels are solid. Fully transparent or
fully opaque sources are rejected. This deliberately replaces the previous
Python/Pillow sampling rule.

Completed prototypes are reused in memory during the session. Versioned source
image requests use the existing service-worker runtime cache, allowing reuse
offline once that image has been fetched. Starting a new world offline still
requires all selected images to have been cached; loading an existing save or
replay does not require the source image. Deploy changed art with the normal
game-version bump so clients fetch the new source bytes.

Two-source caves keep the existing union blend: the second source is rotated,
may be mirrored, and is offset while retaining meaningful contributions from
both shapes. Two-source overlap rules remain unchanged.

For **three- and four-source caves**, every added silhouette, including the
second, attaches at the cluster's edges with only **5–15% of its floor cells
overlapping** the existing cluster. Thus **85–95% of each incoming shape** stays
outside the cluster at placement. Each addition is rotated and may be mirrored.
The search also preserves at least **25% exclusive floor from every earlier
source** after all additions, so a later shape cannot erase an earlier one.
Overlap is measured on the extracted masks before fitting and cave repairs.
These connections make distinct lobes and branches rather than a central stack.

Each combined outline is still fitted to the same per-cave footprint bounds. A
different source composition does not multiply that cave's inhabitants or extra
loot. Raster fitting can narrow limbs; the existing dry connectivity, clear
stairs, 15-tile dry-floor limit and per-cave **0–25% water** separator rules
still apply. This provides more route and pursuit choices while preserving the
existing balance envelope. Source choice still has no monster affinity.

Cave style, all source IDs, combined prototype ID and complete generated
geometry use the existing cave descriptor and map save fields. Loading and
replay initialization restore them directly without fetching source images or
regenerating layouts. These shape-selection changes introduce no persistent
per-actor status; the complete result remains stored in the existing cave
descriptors and map data.

The crypt's dedicated second level also uses z:-2, but it has its own map and
uses `cryptstairsdown` / `cryptstairsup`. Generic z:-2 entities are marked as
part of the generic chain, while Crypt Level 2 entities are marked as `crypt2`,
so enemies and items cannot appear or act on the wrong z:-2 map.

Generic z:-2 caves make a **40% per-world attempt** to place a reachable,
one-way hole at least eight walking tiles from their ascent. A hole is allowed
only where existing, connected **grotto floor on z:−2 lies directly over
existing, gate-accessible marble floor inside the Dwarven Fort on z:−3**.
Both layers use the same global X/Y position; no corridor, new chamber, Fort
wall breach or other geometry is carved to force an intersection. When the
cave and Fort do not overlap at a safe traversable location, the hole is
omitted even if the 40% roll succeeds. Thus actual occurrence can be lower
than 40%; Fort placement, locked rooms and cave geometry remain unchanged.
Existing monsters, ground items and NPCs cannot occupy the initially chosen
landing. Inspecting the hole opens a confirmation that warns the player they
cannot climb back up. The destination and exit are undisclosed. The jump changes **Z only**. A blocked or unsafe lower landing prevents the
jump rather than moving the player somewhere else. The player cannot climb
back up and must leave through the Fort gates. Generated topology and the
shaft's endpoints persist through saves and replay and stay aligned under
whole-world rotation.

## z:-3: Dwarven Fort

Natural boulders target **3–6 per floor** throughout the Fort and Ruins, mostly
in halls and side branches, rather than as solid clusters. Safe terrain and
mandatory accessibility take precedence over the target count. Placement keeps
progression routes, stairs, mandatory keys, mechanisms and the Pickaxe reachable
without first mining stone. Obstacles are carved into the existing shared
global-Z floor, not an isolated dungeon map; overlapping floor content must
never replace another location's tiles. Stair halls and crossfire galleries
reserve their entire interiors. Rocks use other safe cells on the same floor. If
none remain, the floor gets fewer rocks.

Reserved for the Dwarven Fort. It is the third level in the generic depth chain
and is not generated as a normal random cave. It is also D0, the entrance
complex for the Dwarven Ruins. Its `dwarvenfortexit` tile leads directly to the
surface `dwarvengate` at the same coordinates. A one-way hole from a generic
z:-2 grotto can land only on **pre-existing, gate-accessible Fort marble at
precisely the hole's X/Y**. It neither creates a connecting passage nor changes
the Fort's walls or doors. If no such safe intersection with the grotto exists,
there is no hole in that world. A generated `dwarvenstairsdown` elsewhere on
reachable fort marble begins the Ruins chain at z:-4. Generic `caveup` tiles
still ascend to the preceding cave depth, including any encountered elsewhere on
z:-3.

## z:-4 and deeper: Dwarven Ruins

The Dwarven Ruins add **3–5 generated persistent chain levels plus one imported
Dwarf Fortress level**, selected once during seeded world generation. They
therefore occupy z:-4 through z:-7, z:-8, or z:-9 depending on the rolled
generated count. The imported level is always the penultimate floor. Each floor
is stored as another `deepLevels` entry rather than in a parallel dungeon-state
system; its source, crop, orientation and stair endpoints persist with it.

Adjacent floors use dedicated dwarven stair tiles. `dwarvenstairsdown` uses
ASCII `>` and `dwarvenstairsup` uses `<`; tile-image mode uses dedicated dwarven
stone stair art rather than cave-stair artwork. Every Dwarven stair has a full
3×3 marble landing: the eight surrounding cells must be free of walls,
furniture, props, and initially placed occupants. The Fort descent and later
Ruins exits are selected only at valid clear landings; decoration and loot
placement protect them on both ends of each paired stair. The sealed Deep Mines
continuation uses `X` in ASCII and its own collapsed-shaft image. A Pickaxe is
needed to clear it; excavation costs one turn and permanently opens the passage
without immediately changing floors. Inspecting the cleared entrance descends to
the Mines. The world-map level selector derives arbitrary chain depths instead
of assuming that z:-3 is the deepest possible level, and labels discovered Ruins
floors by their 1-based floor number including the imported level.

The generated Ruins map and its single serialized local map intentionally share
the same runtime object. Persistent terrain mutations on these floors, including
ordinary doors changing from `dwarvendoorclosed` (`+` in ASCII) to
`dwarvendooropen` (`/`), keyed progression gates changing to a distinct intact
open state, and the lift lever changing to its pulled state, therefore use the
existing `deepLevels[].caveMaps` save representation without a second copy
drifting out of sync. Closed doors also use the same opacity rule for player FOV
and enemy sight and the same terrain blocker rule used by ranged projectiles.
Each floor has its own discovery grid.

## z:-9 and deeper: Dwarven Mines

Each Mine floor targets **5–9 natural boulders** and **1–2 Pickaxe-cleared
rubble piles**, placing fewer where safe geometry is insufficient. Some
optional passages may be blocked; mandatory stair and cage landings, plus
access to the first Pickaxe, remain safe. Natural boulders
may occur in pairs. All new obstacles retain their exact underlying floor
and occupy the original shared `x,y,z` world grid.

Dwarven Mines form a separate **4- or 5-floor** dungeon with equal probability.
They start at **z:-9** when the Ruins end at z:-7 or z:-8. When six Ruins floors
end at z:-9, the first Mine floor moves one level deeper to z:-10. In either
case the Mines begin immediately below the final Ruins floor; any unused depths
between the Ruins and z:-9 are not accessible play areas. Mines extend through
z:-12/-13 normally, or z:-13/-14 after a six-floor Ruins stratum, and contain
paired up/down stairs, allowing the player to return along the same route. Every
ordinary mine staircase and the Ruins entrance share identical X/Y on both
connected global Z-levels. The generator anchors each new floor to the preceding
exit, keeps it within world bounds and checks reachability; transitions never
relocate the player horizontally. Mine depths must remain reserved in the global
chain rather than overwrite another dungeon. The first floor offers a
comparatively quiet respite after the Dwarven Fort; the second is a deliberate
difficulty spike. Mine floors use **brown cave-floor tiles**, with dedicated
brownish **Shoddy Mine Stairs** art for stair travel. After a pickaxe clears the
collapsed mine entrance in the Ruins, the revealed entrance uses a cleared
dwarven mineshaft image, distinct from the shoddy staircases within the Mines.
The collapsed entrance is highlighted **red** on the maps like other exits.

The initial mine layout uses a narrow winding excavated spine, side branches,
short pockets, and at least one alternate route. Generation checks a single
connected walkable component and a minimum 30-step stair-to-stair route. Floor
count, geometry, retries, encounter density, pack sizes, group weights, and
spacing are configured in `content/world_generation.json`. A flooded side
chamber is guaranteed on mine floor 4 and may appear on floors 3 or 5 (**35%
each**). Each chamber branches from a dry passage, has a dry shoreline around a
pool of deep water, and never cuts through existing corridors, staircases or
cage landings. Swimming is optional for reaching all dungeon stairs. **Xibal
spawns inside the flooded pools**, not on dry mine floors; its Swimming ability
lets it leave the water to pursue the player. The haulage cage occupies the
**same x/y position on every mine floor**: reachable cage landings on the first
and final floors, and an **open shaft with a dangling rope** on intermediate
floors. The exposed shaft cannot be crossed or climbed, but all eight
surrounding tiles are walkable and connected to the passages. The shaft remains
clear of stair approaches and never replaces an ordinary staircase.

Exactly one Pickaxe is placed in reachable space on the penultimate Dwarven
Ruins floor. It normally stays at least six tiles from the stair landing;
when an imported penultimate floor has only a small reachable entry chamber
(the rest is joined through rubble), a safe reachable tile nearer the landing
is accepted as a fallback so the pickaxe can still be found and used. The
landing tiles themselves remain blocked and a pickaxe is a normal inventory
item, **40 gold** base value and **20 gold** sell value, and is not consumed
by clearing the mine entrance. The opened
entrance, every mine floor and transition, monster positions, discovery, and
inventory state persist through current saves and replay. Gameplay transitions
and excavation resolve on the turn; animations never determine their outcomes.
Excavation and any released water immediately refresh both maps without
revealing unexplored terrain.

The separate mine encounter generator uses **19 new species** grouped into
early, middle, and late threats. The floor-by-floor progression is:

| Mine floor | Depth (usual start) | Population | Random prefix chance |
|---|---|---|---|
| 1: respite | z:-9 | Giant Rats, Giant Bats, Scarabs; at most **one Giant Spider**, appearing with **25% chance** | **0%** |
| 2: early | z:-10 | Predominantly early mine species; 1–5 Giant Rats and 1–5 Giant Bats, subject to available space | **11%** |
| 3: middle | z:-11 | Predominantly middle species, sometimes early; 1–5 Giant Rats and 1–5 Giant Bats, subject to available space | **13.5%** |
| 4: late | z:-12 | Predominantly late species, sometimes early/middle; 1–5 Giant Rats and 1–5 Giant Bats, subject to available space | **16%** |
| 5: late (optional) | z:-13 | Predominantly late species, sometimes early/middle; 1–5 Giant Rats and 1–5 Giant Bats, subject to available space | **18.5%** |

When six Ruins floors end at z:-9, every row in this table moves one Z deeper:
mine floor 1 is z:-10 and the optional fifth floor is z:-14. The encounter
groups, pack sizes and prefix rates remain attached to the mine floor number.

**A stronger species never appears above its intended tier.** Deeper floors may
include a small proportion of weaker tiers, with a stronger bias toward their
own tier. Starting on mine floor 2, the encounter generator independently draws
**1–5 unprefixed Giant Rats and 1–5 unprefixed Giant Bats per floor** from the
seeded RNG (each integer equally likely). Guaranteed mine species are placed
first; these weaker packs consume only available slots in the ordinary floor
population limit. Spawn spacing and entrance safety are unchanged. If a rolled
pack cannot be fully accommodated, fewer creatures appear, potentially none if
there are no legal sites or free slots. This keeps the mine's characteristic
species from being displaced by the weaker fauna. Floor 1 borrows existing basic
enemies without changing their ordinary surface spawn pools. When
`guaranteeEachSpecies` is enabled, generation reserves at least one of every
early species on mine floor 2, every middle species on floor 3, and every late
species on floor 4. Those encounters count toward the normal floor population
budget; remaining slots use weighted groups and packs. Monster stats, rarity,
existing abilities, and `z-n` spawn biomes live in
`content/enemy_templates.json`. The abilities listed in **Enemy Special
Properties** are active. No species receives an unimplemented ability string.
Like the Dwarven Ruins, Mines interpret `z-n` as a **minimum eligible depth**:
`z-10` permits a species on z:-10 and every deeper mine floor, while `z-12`
permits it on z:-12 and z:-13 but not above. Each mine species needs only its
first eligible depth tag. The early/middle/late encounter-group weights still
control how often eligible species appear; depth tags do not bypass those
weights, the first-floor respite roster, or the guaranteed tier introductions.
Mine encounters use the ordinary non-Champion prefix and humanoid-equipment
systems. Among the mine roster, **Wyrdhag, Naledi, Troglodyte, and Cave Troll**
are humanoids; the others remain non-humanoid. Equipped humanoids gain normal
gear stat effects and drop their worn gear on death. All retain normal XP,
artifact-loot, and Bestiary rules. The ordinary surface and cave spawn pools are
unaffected.

**Haulage cage.** The upper cage is on mine floor 1, and the lower cage is
directly below it on the final generated mine floor. Both begin
locked. The player must reach the **lower cage** by ordinary stairs and Inspect
it to release the counterweight. This consumes **one gameplay turn** and does
not also move the player. The single unlocked state then enables travel in
**both directions** between those two floors. Inspecting the upper cage while
locked consumes no turn; riding a released cage uses the existing dungeon-stair
transition turn rules, with no resource cost or simulation of skipped floors. As
on other mine transitions, pending monster warnings are canceled when changing
floors. All mine transitions, including the cage and the Ruins entrance,
displace a creature occupying the landing to the nearest safe, unoccupied dry
tile on the destination level, in a fixed search order. The player keeps their
X/Y; only invalid geometry or a completely saturated landing can prevent travel.
Locked platforms use a muted cage graphic; the released upper and lower cages
have distinct directional tile and ASCII visuals. The endpoint coordinates, both
tile states and the **one shared unlock flag** persist through saves and replay.
Settings and messages are in `content/world_generation.json`.

The mine-specific monster abilities use the generic handlers documented in
**Enemy Special Properties**. Mine terrain and stair geometry constrain their
legal moves and target tiles.

**Mining pockets and minerals.** Each mine floor targets **5–12** generated,
irregular hidden cavities, never larger than an 8×8 bounding box. Their contents
are drawn from empty hollows, minerals, limited water, nonhumanoid nests, caches
and rare glowing geodes. A monster nest contains 1–3 members of **one**
nonhumanoid species, selected for that floor. **One or two non-water chambers
per floor start with their passage already open**; the other pockets remain
sealed until their mineable seams are broken. The first floor's nearby one-wall
training seam stays closed so the player can learn to mine. Primary approaches
are generated as fully mineable routes through otherwise solid rock: **15%**
shallow (1–3 walls), **25%** medium (4–9), and **60%** deep (10–20). Each
chamber's distance is also checked against the original corridor network, so a
long route does not lead to a chamber already beside another tunnel. Failed long
placements can fall back to shorter ones rather than breaking floor generation.
The routes mostly contain weak stone, with a **15%** chance of a hard wall at
each step after the first. Larger pockets can have multiple marked approaches;
nearby pockets may rarely connect through another mineable seam. Each floor also
exposes **18–35 additional mineable cracked walls** adjacent to its accessible
tunnels. These are mostly weak stone, may lead nowhere, and give the pickaxe
more exploratory uses without adding gem value. Most remaining ordinary mine
walls stay solid. Mineral deposits may be embedded in walls or exposed in
corridor alcoves, widened corridor floors and pockets; veins contain 1–4
connected deposits of a single mineral. Different mineral types are separated by
at least **10 tiles of Chebyshev distance**, including across adjacent pockets;
crystals in a geode share one mineral type. Floor-level crystals require a
four-direction locally connected bypass and are rejected when they would become
a cut tile in the stair-reachable floor component, so they never obstruct a
narrow passage or its only exit. Until extracted, they are obstacles for
ordinary monster movement and player auto-travel; monsters do not spawn on
them. Players still mine a formation by attempting to step into it. Extracting
an exposed crystal yields exactly one gem. Gem values, veins, pocket content
weights and floor budgets are data-driven. The respite floor teaches mining
through exploration rather than a mandatory tutorial.

The seven initial minerals are **Quartz, Amethyst, Topaz, Aquamarine, Emerald,
Sapphire, and Ruby**. Fully exposed crystal formations illuminate their
surroundings with nearly neutral light and a very subtle mineral-colored tint;
visibly embedded crystals also emit a smaller, dimmer glow. Concealed mineral
seams do not reveal themselves by glowing. Mineral-specific light radii
illuminate unobstructed tiles and creatures beyond the normal mine sight radius,
regardless of how far the formation is from the player, provided each lit tile
is in the player's line of sight and the light reaches it from its source. The
formation itself need not be visible to illuminate a tile around a corner.
Crystal-lit terrain can be visible outside ordinary FOV, but does not become
explored until it enters the player's normal sight range. Neither minimap may
reveal distant mineral locations. Solid walls and obstructed wall corners block
the light. An opaque wall only receives crystal light when the visible wall face
and the light source are on the same side, preventing colored light from showing
through the opposite face. Diagonal light can pass an open corner beside one
wall, but not squeeze between two walls meeting diagonally. Extraction removes
the light. Extracted crystals can also be dropped from their inventory stack,
**one per action**, onto an unoccupied, walkable dry tile. They reuse their
existing crystal artwork on the ground and emit light on any underground floor,
including outside the Mines. Dropped crystals of the same mineral stack on one
tile without multiplying light strength. Their light radius is one tile smaller
than the natural formation's, but never less than two tiles
(Quartz/Amethyst/Topaz: 2; Aquamarine/Emerald/Sapphire: 2; Ruby: 3). Dropping
consumes a turn; standing over a dropped crystal and pressing **F** recovers its
whole stack in one turn, extinguishing its light. The same crystal can be sold
or retained for portable illumination. Surface drops persist but do not glow.
Floor items and their light sources follow normal save/replay restoration, and
player-placed crystals are exempt from natural-vein spacing. Within the normal
**five-tile** mine sight circle, tiles three, four and five steps away receive
**25%, 50% and 75%** darkness, respectively; the two nearest steps remain clear.
The shading covers creatures as well as terrain but does not reduce visibility
or monster targeting. Previously explored mine tiles outside current sight are
**85%** dark, and crystals can illuminate tiles independently of the player's
sight radius without marking them explored. These visual levels are configurable
and do not affect turn resolution or replay. Crystal illumination **overrides
the distance-based darkness** wherever it reaches: the crystal tile is fully
relieved of the overlay, and the surrounding darkness returns smoothly toward
the edge of its light radius. Opaque walls still cast shadows. In mine tile
graphics, **terrain light has a continuous radial falloff, while opaque walls
block light into corridors and rooms behind them**. Only rock faces next to a
directly illuminated open tile receive light; brightness fades smoothly across
that wall tile into the rock. Further layers of solid rock and hidden passages
remain dark, without patchy shadows across the illuminated faces or any glow
spilling through a wall. The light's softened edge can reach roughly one tile
past the ordinary five-tile sight boundary along an open sightline or around an
open corner; two diagonal walls meeting at a corner block that passage. Several
close rays from within the player's tile form a small, continuous penumbra for
open terrain instead of a grid-shaped cutoff. Unexplored terrain outside this
visual reach is black, while previously visited terrain hidden from sight
remains **85%** dark. Open but unexplored terrain fades fully to black over
**1.5 tiles** beyond the main light radius, without a bright seam between
remembered ground and the fog. Soft lighting does not mark new cells explored:
creatures, items, geological clues, targeting, exploration and the minimap
continue using the ordinary wall-aware field of view. The crystal's primary
effect is to reveal the terrain by relieving darkness; a faint, close halo adds
atmosphere without covering the crystal's own sprite or creating a broad colored
haze. Radial light and its softly fading wall-aware shadows have no rectangular
cutoffs. Portable underground crystals share the restrained glow; sunlight
entering cave exits remains warmer and brighter. The underlying visibility and
targeting rules remain tile-based and deterministic; only the mine's tile-mode
presentation is softened. ASCII graphics retain cell-by-cell illumination. Light
tint, visual intensity, spread and gentle pulse are data-driven, and animation
does not alter visibility rules, turns or RNG. The tile renderer builds crystal
masks only for light footprints intersecting the rendered cells, preserving the
full visible halo. Mine-only lighting and fog buffers are released when leaving
tile-mode mines; ordinary underground tile glow retains its shared layer, which
is released on returning above ground or switching to ASCII. Re-entering the
mines recreates these visual resources on demand without changing exploration or
save state. Breaking into a water pocket can fill 2–5 nearby tiles only when the
pocket's interior is actually breached, reusing the existing Swimming, drowning
and shore-escape behavior. Flooding must preserve safe access to mandatory
routes.

Outside the Mines, the normal encounter pools are unchanged. The two approved
exceptions are: an independent **10% per-world chance** to add one Cave Troll
on the ordinary z:-2 cave map away from cave entrances, and the 19 new
transparent monster silhouettes becoming eligible sources for ordinary z:-2
silhouette cave generation. No mine monster is included in the Old Hunter's
normal quarry selection by this addition.

## Cave/crypt/mausoleum separation

Random z:-1 cave generation reserves a rectangular exclusion zone around the
ruined chapel/crypt footprint. The crypt footprint is approximately x +/-3 and
y +/-12 around the chapel; an additional 8-tile Chebyshev clearance is applied.
A candidate cave is rejected if its complete generated random-walk blob enters
that exclusion zone. This prevents caves from being generated immediately next
to or overlapping the crypt instead of relying on post-generation rerolls.

The existing `cryptConnectedToRandomCave()` flood-fill remains as a final safety
check because future cave/crypt geometry changes must not silently reconnect the
two regions.

The 9×9 mausoleum contains four fixed **tier-5 chests** in its four
interior corners, with a central sarcophagus and a staircase at the hut.
World rotation turns the room and chests together around that staircase.
The room's quarter-turn orientation (0–3) is persisted in saves and replay
snapshots: restoring the world reconstructs the rotated room from its cave-layer
context without generating fresh loot. Chests that have been opened stay
absent, and remaining chests never overlap the sarcophagus. Restoring a
current-format save created before the orientation field was recorded uses its
remaining marked chests and explored mausoleum tiles to reconstruct the layout.
Returning through the mausoleum staircase places the player back inside the
marked hut and immediately restores the surface view and side map, including
the correct camera position, before any subsequent movement.

The mausoleum has a separate defensive validation after the random z:-1 caves
have been merged. Its 9x9 template is anchored on the mausoleum hut, with the
actual stamped interior occupying approximately `x = hut.x-3..hut.x+3` and
`y = hut.y-6..hut.y`. Random cave floor/entrance tiles are forbidden from the
larger safety rectangle `x = hut.x-4..hut.x+4`, `y = hut.y-7..hut.y+1`,
providing a one-tile buffer around that footprint.

This mausoleum check is paired with two surface-spacing rules:

- a non-crypt cave entrance within **4 Chebyshev tiles of any village hut**
  invalidates cave generation;
- a non-crypt cave entrance within **15 Chebyshev tiles of the Dwarven Fort
  gate** invalidates cave generation.

Any of these violations causes the current world attempt to be rejected rather
than relocating only the offending entrance.

Crypt Level 2 uses its own tighter map and contains dedicated crypt
structures, including sarcophagi, burial niches, rubble, and the crypt trap.


---

# 15. Cave Generation

Up to six initial caves are attempted.

Natural round boulders target **1–3 per cave** in each normal shallow
(`z:-1`) and deep (`z:-2`) cave, favoring wall edges and wider chambers.
When a cave has fewer safe locations, the generator places fewer rocks rather
than rejecting otherwise valid world geometry. Placement preserves accessible
cave stairs, dry paths and neighboring global Z-level connections; it does not
add separate local gameplay maps. The legacy
Crypt remains excluded. Underground boulders use the surface boulder's
collision, projectile-blocking, mining and cover rules. In tile mode, four
round pixel-art variants are chosen deterministically by position, with
transparent edges showing the exact recorded floor below each stone, including
temporary stones and brown grotto/mine floors. ASCII retains the existing
boulder glyph. Artwork never consumes world RNG.

## Deep grotto and burrow route variety

For each generic **z:-2** grotto, the generator samples a chamber density
(divisor 235–410), chamber-count bonus (2–6, adjusted by world traits),
chamber radii (3–10 horizontally, 2–9 vertically), center separation,
ragged edges, passage widths (typically 1–4), midpoint detours and **0–9
optional loop attempts**. A loop is carved only if it provides a meaningful
shorter route between previously connected chambers (the existing path must
be at least 1.7 times the direct Manhattan distance). Some generated grotto
networks deliberately have no extra loop. Each grotto now has a **35% dry
roll**; otherwise its water-pocket chance is sampled from **0–40%** (previously
fixed at **60%**), attempting **1–3 pockets** only on success. The
`flooded_depths` trait adds its existing **25 percentage points** to the sampled
chance and continues to enlarge pools. Every accepted pool preserves dry
reachability from the stair.

Burrows vary their turning chance (**8–40%** before world-trait adjustments),
branch count (**4–15**, area-limited), path lengths, segment widths, narrow
pockets and **0–7 optional narrow shortcuts**. The shortcuts need a genuine
detour to shorten, using an existing dry-path / direct-distance ratio of at
least **1.8**. Burrows have a **55% dry roll**; otherwise the chance of
attempting **0–2 small water pockets** is sampled from **0–25%** (previously
fixed at **35%**), preserving the same dry reachability guarantee. Their dry
footprint must cover less than **63%** of the reserved rectangle, retaining
meaningful tunnel space instead of becoming another irregular grotto.

Both styles retain their **original maximum footprint choices** (modulo Cursed
World modifiers), existing paired stairs and deterministic worldgen. Cursed
World effects on room bonus, radius caps, link attempts, turn rates, minimum
branches/steps, water odds and pool radii are applied on top of the newly
sampled ranges. Generated maps persist as ordinary underground tiles; no new
runtime state, save flag, replay action or monster mechanic is introduced.
The silhouette-cave algorithm and its source imagery are unchanged.

**Deep Caves 2.0 v195 — organic walls.** Grotto and burrow layouts now also
use the silhouette cave's exterior-outline softener. They add only small,
deterministic outward bulges, never remove floor, cut stairs or merge cave
components. Grottos modify up to **1–3%** of dry area along eligible exterior
runs of **9–13 tiles**; burrows use **0–2%** on **10–14-tile** runs, preserving
their narrow, branching identity. Silhouette smoothing retains its original
6% budget and geometry rules. Changes are stored as ordinary generated tiles;
no new runtime or replay status is needed.


## Decorative cave props

Ordinary caves on z:-1 and z:-2 contain cobwebs, small stalagmite clusters and
small mushrooms. These are cosmetic overlays: they do not block movement, vision
or projectiles, alter terrain bonuses, slow actors, offer harvesting or loot, or
participate in quests. Crypts and mausoleums are excluded. The Dwarven Fort and
deeper Dwarven Ruins also receive webs (35% of eligible masonry corners),
without extra stalagmites or mushrooms. Each eligible marble-floor corner
anchors a web on **one of its two adjacent perpendicular masonry wall tiles**,
chosen by a seeded coordinate hash. Webs never lie on the room floor, cover an
existing ground item, or change wall collision or opacity. The ordinary cave
props instead occupy clear floor tiles at least three tiles from entrances or
stairs, with webs requiring cave walls on two perpendicular sides.

The Dwarven Fort and imported Ruins floors have up to eight iron wall torches
mounted on masonry with marble floor immediately south. Their flames animate
in tile mode. The flame is visible from the room whenever the floor directly
in front of its mount is in line of sight. Each reveals tiles within two tiles
of its center on the exposed side, even beyond ordinary underground sight.
This applies to wall torches on either a Fort or a Ruins level — restricting
the light-source list to `dwarvenFort` made imported-Ruins torches purely
decorative. As with cave fires and crystals, walls block the view and distant
light alone does not permanently uncover the exploration map. The flame
animation consumes no turns or gameplay RNG.

Dwarven Mines have wooden support frames over selected dry passage tiles.
Supports are placed **after whole-world rotation**, so their fixed upright art
appears only in north–south, single-tile-wide corridors. The support tile and
both immediate north/south neighbors must each have walkable exits **only north
and south**; this requires at least five straight, tight passage tiles. Frames
are spaced roughly eight eligible tiles apart and avoid initial creature, loot
and exposed-crystal positions. They also require a dry walking route from that
floor's entry staircase, without digging: sealed mineral pockets never receive
supports, even if their hidden geometry contains a perfectly straight passage.
They are visual only: the mine floor, movement, vision, mining and lighting
rules remain unchanged.

Additional cave decorations include beast remains, skulls, scattered bones,
stones and other debris on the floors of ordinary caves, but not crypts or
mausoleums. A cave with at least two Goblins, Skinks or Kobolds has an
independent **90% chance** to receive two to five scraps of refuse close to
those creatures (fishbones, torn cloth, banana peels, broken swords or gnawed
bones), including at least one fishbone. Such refuse is a clue, not proof of
present monsters: it is generated once from their initial placement and does not
move with them or disappear when they die.

Every Dwarven Fort and Ruins floor receives at least **two alcohol barrels on open
floor and two carved reliefs on the walls**. Abandoned Mines have neither barrels
nor dwarven wall reliefs; their decorations are instead wooden passage supports and
occasional wall mushrooms on cave walls beside walkable passages. Mushrooms do not
appear on mineral-bearing walls, leaving embedded crystals and mining clues
unobscured. **Alcohol barrels and Workshops occupy solid, non-walkable floor
positions** and must be inspected or operated from an accessible adjacent tile.
Their generated positions preserve local bypass routes, entrances and stair
connectivity on the shared Z level. Generated furniture, loose items, chests and
ornamental props (including wall decor) leave a one-tile buffer on all sides of
every doorway, including diagonals and recorded open room entrances in the Ruins.
Structural features such as bars and trap tiles are not furniture. The rule applies
to initial placement, not items dropped during play. Purely ornamental props do not
block walking or vision. Alcohol barrels and Workshops have ASCII glyphs; purely
decorative props remain tile-image-only. Discovered static scenery remains visible
through fog of war, including when browsing with the camera. Decorative props,
workshops, stoves, abandoned campfires, anvils and old remains are dimmed outside
current sight. Tile-only ornaments remain tile-only. Remembered fires and torches
do not emit light or animate. Chests are never remembered: real chests and
disguised Mimics retain live-only visibility. Loose loot, fresh corpses and
actors remain hidden. Undiscovered tiles and other floors are not revealed, and
sight and interaction range are unchanged. Props are drawn below creatures
and items.

Placement uses a stable hash of world seed, depth and coordinates, without
consuming gameplay RNG. At eligible corners, webs have an 18% placement chance;
eligible floor positions have separate 1.8% stalagmite and 2.5% mushroom bands.
On the surface, living Giant Spiders generate up to two decorative webs per
spider on nearby **grass** tiles, **2–3 tiles from the original spawn point**
(Chebyshev distance). Forest, hill and grassland-tree tiles are excluded. They
never occupy the spider's tile or an immediately adjacent tile, existing loot,
NPCs, or enemy spawn tiles, and overlapping webs are prevented. Their placement
uses the same seeded coordinate-hash method, not combat RNG. They remain in
place if the spider wanders or dies. As with cave webs, they confer no status,
hazard, loot, or obstruction, and render behind items and creatures.

On generic z:-2 each source cave now samples a stable seed-derived
**0–4× decoration-density multiplier**, with additional nine-tile local
variation and probabilistic correlations: webs are somewhat likelier near
existing Giant Spiders, and decorative mushrooms somewhat likelier beside
water. Neither association is guaranteed, so decorations are clues, not
species detectors. The original z:-1 and Dwarven decoration probabilities
remain unchanged. No decoration consumes gameplay RNG or overlaps a static
Tracking clue.

One position holds at most one decoration. The generated placement is saved and
restored directly, survives normal deaths and reused-world characters, and is
cleared and regenerated for a new world. Props draw below items and actors and
respect underground visibility. Only the older cave decorations have ASCII
glyphs: `%` (web), `^` (stalagmites), `♣` (small mushrooms) and `Π` (mine
supports).

## Guaranteed underground Vampire

New worlds contain at least one Vampire in either crypt level or an ordinary
cave that actually contains living Giant Bats after population. Bat caves may
qualify at any depth; the mausoleum and Dwarven Fort do not qualify. An existing
Vampire in an eligible area satisfies the guarantee; a surface Vampire does not.
Otherwise seeded RNG chooses uniformly among areas with safe sites and then
among their best corner sites. The Vampire uses its normal template stats,
abilities, humanoid equipment, and level-appropriate wandering rules.

Sites must be reachable within that area's stored and playable maps, on ordinary
floor, and free of monsters and ground items. They must be at least eight tiles
from every entrance, exit, or staircase by both walking distance and Chebyshev
distance. Among eligible tiles, keep those in the furthest quarter of walking
distance, then prefer the greatest number of neighboring cave-wall tiles.
"Dark corner" means this secluded geometry; it adds no lighting mechanic.
The generator reports an error rather than silently omitting the guarantee if
no safe site exists. This is a one-time new-world population pass; loading or
replaying a saved world restores its Vampire without spawning a replacement.

## Ordinary cave scenarios

Ordinary z:-1 caves retain their **eight seeded scenarios** and entrance clues.
The generic z:-2 population is no longer scenario-based; it uses the
**Deep Caves 2.0 parametric ecosystem** detailed below. Crypt, mausoleum and
Dwarven Fort encounters remain separate. Each ordinary deep cave with an
entrance has a 35% chance to place two or three searchable skeletal remains on
reachable, unoccupied dry floor at least four tiles from every deep entrance.
Merged caves still share occupied coordinates. These remains use ordinary
shallow-cave skeletal loot.

| Shallow scenario | Encounter and distinctive features |
|---|---|
| Abandoned camp | Bats, rats, campfire, chest and Life Potion |
| Bat roost | Bats gathered deeper inside and a chest |
| Rat warren | Giant Rats, chest and remains |
| Goblin cache | Goblins guarding a chest |
| Bone hollow | Skeletons near loot and remains |
| Chitin nest | Giant Bugs deeper inside |
| Beast den | A Wolf pack |
| Smugglers' refuge | Goblins, another creature, campfire and supplies |

### Deep Caves 2.0 — territory-based populations (v192 / schema 99)

On z:-2 the generator populates **connected complexes**, not a predefined
cave-type deck. Each source cave still retains its style, entrance coordinates,
source tile mask and `caveIndex`. Complexes and irregular territories use the
stored topology from the previous generation stage; they do **not** introduce
new movement or territorial AI. Monsters can travel across linked caves.

The ecosystem parameters live under `cavePopulation.ecosystem` in
`content/world_generation.json`. For each complex, the generator samples a
center-weighted population density between **6 and 43 monsters per 1000 source
dry-floor tiles**, scaled by the existing `deepMonsterMin` and `deepMonsterMax`
world-trait modifiers. Population is capped at **70 monsters per source
component**, not at 105 per merged complex. A separate threat budget limits
effective population strength; stronger encounters consume more of that budget.

Each territory receives a randomized population share weighted by its usable
area and local density, with a **16% initial chance of being empty**. Actual
occupancy depends on stair clearance, terrain, available positions and the
shared budget. Species selection uses template `rarity`, tier weights, a
randomized complex-wide preference, and additional local preference to
repeat species within a territory. Consequently one territory can contain
multiple species while another may have entirely different inhabitants.
The maximum across a complex is 18 species and at most 7 preferred species
per territory. These are limits, not quotas.

**Eligibility:** new ordinary z:-2 populations use the explicit approved
species lists in `cavePopulation.ecosystem.allowedSpecies` and
`conditionalSpecies`. The entire tier 5, `ultraRare` species, Nymph,
Centaur, Sasquatch, Yeti, White Tiger, Myrka and Skerva are excluded.
Tokka is allowed at its existing rarity. Slurper, Giant Crab, Murkspawn,
Lizard Man and Giant Toad require water within eight Manhattan tiles of their
spawn location and begin on ordinary dry cave floor; Slurper does not receive
Swimming. A natural Vampire still uses the existing special guaranteed
crypt-or-bat-cave placement, not the new ordinary selection pool. Generic
z:-2 scenarios never rewrite an enemy template's stats, abilities or AI.
Existing `far`-wander species use the ordinary underground `roam` conversion.

Every existing staircase retains **at least eight Chebyshev tiles** of monster
clearance for ordinary ecosystem spawns. Ordinary monsters prefer at least three
tiles between recent spawns, with spacing relaxed when space is limited. Source
cave floors are owned by their original descriptors, and carved connector tiles
are left clear. Champions remain **optional**; the current number of attempts,
escort and territory budget rules are specified in the v194 section below. A
separate **10%** roll may add one tier-4 enemy; neither encounter is guaranteed
and attempts may fail if no safe space or budget remains. Tier-4 choices exclude
`ultraRare` and tier-5 species. Ordinary prefix rolls use the existing deep-cave
prefix chance, preserving `champions_age`, `mundane_age`, `things_below` and
other world traits that modify it. Champions have their normal existing
properties.

### Deep Caves 2.0 — per-cave tiers, clusters, synergies and route measurements (v194 / schema 101)

The z:-2 generator now varies **tier probabilities independently for every
source cave** even when several caves belong to one connected complex. Tier 1
weights sample from **0.12–0.90**, tier 2 from **0.55–1.50**, and tier 3 from
**0.20–1.25**, then normalize to sum to 1. Existing species rarity,
water-based eligibility, bans on tier 5 and `ultraRare` creatures and world
traits remain in force. Tier 4 continues to use its separate **10% attempt per
complex**; the tier ratios do not allow mass tier-4 spawns. The sampled weights
are stored on each source cave descriptor.

The old **40% single-Champion attempt** becomes a count of **0–5 Champion
candidates per complex**, with probabilities **60%, 24%, 10%, 4%, 1.5%, 0.5%**
respectively. The overall chance to attempt at least one remains **40%**.
Champions and their existing **0–6** potential escorts consume the same complex
and territory population/threat budgets as all other monsters. Their actual
count may be less than sampled or zero where space or danger budgets prohibit
placement. Champion support costs more when its **Inspired** radius overlaps
allies. The optional tier-4 encounter remains separate; no end boss is assured.

Every territory receives a distinct threat share based on its target
population and a center-weighted **0.55–1.60** multiplier. Those shares are
normalized to the complex-wide budget; a joined cave does not obtain extra
budget. Costs include base tier, the monster's existing abilities, the Champion
prefix and proximity-based synergy with previously placed allies. The model
charges extra for cooperating Gang Power users of the same species, multiple
ranged attackers, Pull with shooters, stacked crowd control, summons with
support, Champion auras and other mobility/control combinations. It is an
**approximate placement-time risk model**, not a replacement for combat rules
or a guarantee that every possible tactical combination has the same strength.
There are no additional monster abilities or runtime debuffs.

Each territory independently samples **0–8 spawn-cluster centers**, subject to
its target population and valid dry floor. Cluster radii are **2–7 walking
steps** as a placement preference (checked by Manhattan distance) and each
spawn has **35–85%** chance to prefer a cluster instead of the dispersed
placement. The normal entrance clearance still applies. Territory metadata
stores target and actual budgets, cluster centers, cluster radius and actual
population. Cluster centers only influence worldgen, not later monster movement.

For **grotto** and **burrow** a seed-sampled alternative-route target is chosen
from **0–70%**, center-weighted. The generator tries to reach its goal by
creating a limited number of useful shortcuts between chambers or branch tips.
Cave width, shape, dry connectivity and the separate identity of burrow and
grotto remain protected. Silhouette geometry is unchanged; it does not try to
fulfill this target. Targets are not guarantees: unsuitable geometry may yield
fewer alternative routes. Actual attempted/accepted loops are stored in the
source cave topology metadata.

After population and rewards, a deterministic **read-only exploration audit**
measures each complex's dry area, number of staircase entries and encounter/
loot sites, distance from stairs to first event, the longest geodesic distance
to an event, lengths and out-and-back travel costs of empty dead-end branches,
and actual route alternatives. An alternate route is counted if one of up to
**12** sampled distant destinations remains accessible within **2.2×** its
original shortest route after blocking a **3×3** middle section **and** its path
differs from the original by at least **8 distinct tiles**. This rejects
superficial detours around an isolated tile in a room. All metrics use stored
terrain, inhabitants and rewards and **consume no RNG**. They are diagnostics
for balancing world generation, not random values themselves or gameplay rules.
The finished metadata persists through world rotation, save/load and replay.

Deep Caves 2.0 still excludes new `far` wandering underground and does not
change the z:-1 scenarios, crypt, dwarven dungeons or silhouette extraction.

### Deep Caves 2.0 — world-budget rewards and permanent spoor (v193 / schema 100)

Ordinary z:-2 chests and loose supplies are now allocated **once for the
whole explorable deep-cave network**, after monster population and before
optional underground clues. The previous 8–12 chests and 4 supplies per
source are replaced by reference allowances of **10 chests and 4 loose
supplies per source component**, adjusted by the total playable dry-floor
area. Chest allowance uses an area factor clamped to **0.75–1.35** relative
to **1,700 dry floor tiles per source**, and an independent world multiplier
**0.8–1.2**. Loose supplies use a **0.7–1.3** multiplier. This preserves
approximately the old world-wide economy without enforcing equal rewards
per cave. Connecting cave components neither creates extra allowances nor
removes a component's budget; rewards are divided across **complexes** with
area-weighted, random allocations. Allocation is subject to usable space and
never overlaps other ground items or living monsters.

Chests retain their existing normal tier-2/tier-3 loot tables (**50/50**
selection); no tier-4 chest is introduced. Reward positioning uses the
shortest dry walk from any staircase, randomized spatial concentration and
nearby monster pressure. Tier-3 chests within **14 dry steps** of a stair
and more than **7 tiles** from enemies reject **86%** of otherwise valid
early-safe placement attempts; occasional lucky finds remain possible.
Difficulty/reward correlation is sampled **65% neutral, 25% mildly positive,
10% weakly negative**. The resulting distribution is deliberately uneven,
but does not systematically penalize dangerous complexes with poor loot.

The total world budget and tier chances stay unchanged.
An unguarded candidate is rejected when **two other rewards are
already within 7 Chebyshev tiles**; a candidate within **7 tiles of any enemy**
allows at most **four rewards** in that radius, including the candidate.
Chests must be separated by at least **5 Chebyshev tiles**. Crowded positions
also score lower and the old concentration preference drops from **0.45 to
0.20**. If space is exhausted, the generator skips optional rewards rather
than depositing a large pile. A rich complex remains possible, but rewards
are distributed across exploration space. Existing saves keep their already
placed loot; generation does not rearrange it on entry or loading.

Each connected deep complex may also contain **static old tracks** placed
after its inhabitants are generated. Only **non-humanoid beasts without the
`fly` ability** can leave these clues; stationary Fungus is also excluded.
Humanoids (including undead such as Mummies) and flying beasts never leave
old cave tracks, regardless of temporary movement or sleep status. A complex
with no eligible inhabitants has no old tracks.

Each stair has a **20–35% seeded chance** to receive **1–4** clues on suitable
floor tiles **3–16 cardinal walking steps** away. Territories have an
independent **18%** chance for an additional clue; no complex exceeds **12**.
Tracks identify a species that genuinely existed in that same connected complex
at generation, usually from the entrance's vicinity; the bearing points toward
that original individual at generation time, not its current location. Clues
persist if the creature moves or dies, do not expire, and do **not** cause
underground `far` wandering or participate in the surface track-aging system.
They never reveal the existence of a Champion or exact coordinates. Untrained
characters cannot interpret them; trained Tracking reveals direction and reveals
species only after at least one normal kill of that species. Previously saved
clues from ineligible species are ignored when viewed or inspected, without
changing stored saves. Valid clues render as small, permanent paw/arrow marks in
discovered, currently visible generic z:-2 cave terrain, and are inspectable
without consuming a turn. The old tracks are persisted as `caveSpoor`, rotated
with the world (including their eight-direction bearing), restored on
save/replay, and retained when a new character reuses the same world.

Natural Fungus still uses its previous independent per-source rolls and the
world-wide minimum of three across z:-1 and z:-2. These changes never
regenerate cave loot, clues or Fungus on level entry.

There are **no content-revealing named scenario clues or introductory messages**
for z:-2. Shallow scenario clues continue to work. Each deep-cave descriptor
saves `populated: true` instead of a scenario ID. The existing world-level
state preserves complex ecosystem statistics, local territory population and
species summaries, enemies, equipment, ground items, cave membership and
all seeded RNG outcomes. Save/replay restore this stored state; loading never
reruns generation. The new schema 99 requires newly generated worlds and does
not migrate earlier saves.

Cave entrances are selected from mountain edges.

Primary cave locations must be sufficiently separated.

The first cave may receive a second entrance.

On z:-1, passages between a cave's two surface entrances follow a seeded,
winding digger trail rather than a direct diagonal/straight line. The digger
favours the destination but can turn and make local detours; connections remain
one tile wide and cardinally connected, so diagonal corner contacts are never
required. A six-tile margin around the endpoints bounds the wandering area.
Wandering has a finite budget, followed by guaranteed progress to the target.
The route avoids the crypt exclusion zone and the mausoleum's underground
safety margin. If no safe route exists, that cave placement is rejected.
Both entrance tiles are preserved. This changes only the links between paired
entrances, not chamber generation or the z:-2 silhouette caves. Trails are
created during world generation and stored as ordinary cave floor; loading a
save or replay restores the stored map. Save version remains 97.

Initial z:-1 caves choose independently between a compact cardinal random walk
(90–300 steps, radius 5–11) and three to six linked irregular chambers (radius
9–15). They all retain the ordinary cave floor. On generic z:-2, the burrow's
descriptor stores `brownFloor`, and `terrainVisual()` selects the
`cavefloorBrown` entry (`img/tiles/cave-floor-brown-dark.png`) for every floor
tile in that cave, including the floor beneath its staircase. The visual is
chosen by the z:-2 cave map coordinate, not by the active z:-1 cave index. Brown
cave floors use `minimap.brownCave`, a slightly darker brown than ordinary stone
floors on both underground maps. The `caveup` exit keeps its dedicated bright
minimap color even inside the brown cave. Inspecting either generic cave floor
reports stone or brown dirt according to the marked z:-2 cave at that
coordinate, regardless of depth. No new gameplay terrain key is needed; the map
still stores `cavefloor2`.

Brown deep-cave floor textures alternate horizontal and vertical mirroring by
world-coordinate parity so neighboring edges match without new art or RNG.

Before a generated cave is committed to the world, its complete local map is
checked against the crypt exclusion zone. Shallow cave candidate entrances
within 4 Chebyshev tiles of any village hut are skipped, and a carved cave map
intersecting the mausoleum footprint plus its one-tile underground safety
margin is skipped as well. The remaining caves are stamped onto the surface
and merged into the shared underground map. Entrance tiles are re-stamped
after merging so overlapping caves do not destroy entrances.

After the z:-1 caves are merged, final spatial validation remains as a safety
net. A random cave entrance within 4 Chebyshev tiles of any village hut is
invalid, as is random cave floor/entrance in the mausoleum footprint plus its
margin. The Fort gate picker already avoids every ordinary cave entrance
within **15 tiles**, so only an impossible gate layout still fails.

After cave generation, the generated surface is copied back into the canonical
`surfaceMap`. This preserves the stamped entrance tiles when the game returns
to the surface or renders from the canonical surface state.

---

# 16. World Connectivity

World generation checks whether the Temple can reach a map edge through walkable
terrain. This is to prevent situation where player is stuck in a village
surrounded by non-walkable tiles.

The Big Bell also has a strict Temple-reachability invariant: placement scans
the Temple's eight-direction walkable component and only accepts mountain tiles
next to that component. It prefers space for both guardians, widening the
search if necessary, while keeping the bell at least 20 tiles from the Temple.
After volcanoes and cave/fort entrances are stamped, reachability is checked
again. An absent or isolated bell rejects the world attempt rather than
creating a disconnected patch of grass inside the mountains.

The surface Dwarven Fort entrance has a separate reachability invariant. Natural
Fort candidates must border the same 8-direction walkable component as the
Temple; a fallback mountain outcrop may likewise only be created on that
component. After the Fort gate is stamped, cave/fort generation defensively
flood-fills from the Temple again and rejects the world if the gate is not
reachable. This prevents visually valid mountain pockets from containing an
inaccessible Fort entrance.

If these surface connectivity checks fail, the world attempt is regenerated.

The z:-1 crypt must remain a separate walkable region from all randomly
generated caves. The generation-time exclusion zone prevents normal cave blobs
from being placed against the crypt, and after the crypt and caves are merged,
generation flood-fills the shared underground map from the crypt entrance. If
that traversal reaches any non-crypt cave floor or entrance, the entire world is
discarded and regenerated.

The placement rules above keep random caves away from the village and
mausoleum, and the Fort gate picker keeps the surface gate at least 16
Chebyshev tiles from every non-crypt cave entrance. Final validation still
enforces the same limits as a safety net: an offending village/mausoleum cave
or fort-gate overlap rejects the world attempt, but ordinary layouts now skip
the conflicting cave or choose another gate instead of discarding the world.
When validation still fails, `generateCaves()` fails and `generateMap()` retries
the whole world, subject to the maximum-attempt limit below. At the beginning
of every full retry, transient generated `enemies`, `groundItems`, and
`occupied` state is cleared so content from a rejected cave/fort layout cannot
leak into the next world attempt.

Maximum attempts:

```text
50
```

---

# 17. Enemy Population

The initial surface world attempts to spawn about one random enemy per **260
eligible walkable tiles** (before any Cursed world density multiplier),
configured by `content/map_config.json` (`spawning.surfaceTilesPerEnemy`).
Eligible tiles exclude water, other impassable terrain, the outer two-tile
border, major landmarks, the Temple's safe area, and the bell guard's exclusion
area. This preserves roughly the former density of:

```text
120 enemies across ~31,250 eligible tiles in a 260 × 180 world
```

The normal surface spawn pool also excludes tiles within **15 tiles
Chebyshev distance** of the Witch's mushroom house; the first eligible
ring is at distance 16. This applies to ordinary groups, escorts, migration
groups and Lich top-ups drawn from that pool. Later movement into the area,
scripted encounters and summons are unaffected.

The target scales with actual eligible land on each generated world, not just
its dimensions. Guaranteed Liches and other special spawns are additional.

Surface night creatures such as Gravehounds, Ghouls, Vampires and Giant Bats
count toward the normal population even while dormant. The Vampire's
natural surface spawn weight is **0.02** before world modifiers. Its
underground weight and guaranteed underground encounter use the ordinary
underground rules. Prefixed individuals inherit nocturnal behavior from
their species.

Ordinary tier-1 surface spawns have a **10%** chance to form a group of two
or three of the same species; tier-2 spawns have a **7%** chance. Companions
spawn within two tiles on individually eligible unoccupied terrain, **in
addition to** the normal surface population budget. Grouping increases the
number of low-tier encounters without changing individual AI, XP, loot, or
spawn-safety rules.

Tier distribution:

| Tier | Weight |
|---|---:|
| 1 | 42% |
| 2 | 26% |
| 3 | 17% |
| 4 | 10% |
| 5 | 5% |

After the tier is chosen, the species inside that tier is selected by its
`rarity` weight. `rarity` is a **relative weight**, not an absolute spawn
percentage: a template with `rarity: 0.02` receives one fiftieth of the weight
of a same-tier `rarity: 1.0` template. Surface world traits may further adjust
non-humanoid weighting. The independent `"ultraRare": true` template flag, not
the numeric rarity, enforces **at most one spawned individual of that species
per world** across spawn sources, including the Old Hunter's rare hunt. Only
NULK, SKELD, DRUSK, GAUR, ASHFANG, MIREHOWL and NHALUUN have this flag. An
absent flag is `false`. They may occur in eligible natural habitats and rare
hunts, but never as Dwarven Fort or Ruins inhabitants or adaptive trolling
encounters. Once one of these species spawns, even if it later dies, it cannot
spawn again in the same world; a different eligible monster fills subsequent
ordinary weighted slots. Other species are unaffected. In particular, Myrka
(`0.02`) and Vampire (`0.01`) may spawn multiple times. At least one Vampire is
still guaranteed in a distant eligible underground crypt or bat cave; this does
not prevent other natural Vampire spawns. Templates listing only depth biomes
such as `z-9` are ineligible for surface population, including migration groups;
the missing-surface-biome fallback cannot spawn mine-exclusive monsters on the
overworld. A template with an explicit surface biome remains eligible under its
normal surface rules. No additional persistent state is required: the existing
saved enemy roster and world-wide killed-species history enforce uniqueness,
including across permadeath characters. Existing saved enemies are never
removed.

Higher-tier enemies are placed farther from the Temple during normal surface
enemy spawning.

For Tier 3+ enemy templates, the spawn pool is filtered to tiles whose
**Chebyshev distance** from the Temple's `spawnPoint` is at least 50 tiles:

```text
max(abs(x - spawnPoint.x), abs(y - spawnPoint.y)) >= 50
```

This is a hard eligibility filter for the normal surface spawn pool, not merely
a weighting preference. If a Tier 3+ template has no eligible biome tiles at
that distance, it can fail to spawn rather than being moved into the inner
50-tile area.

The Temple is anchored at `spawnPoint`, so the code's distance check is
effectively a distance-from-Temple check.

There are also special spawn rules.

---

# 18. Enemy Stats

Enemy templates define properties including:

```text
HP
ATK
DEF
SPD
GRACE
Tier
Rarity weight
Optional `ultraRare: true` (one spawned individual of that species per world)
Aggro
Biomes
Evade capability
Humanoid status
Family (`living`, `undead`, `construct`), independent of humanoid status
Flying status
Wander mode (`"homeReanchored"`, `"homeReturn"`, `"roam"`, `"far"`, or `false`) and optional `homeRadius`
```

Enemies with **AGGRO 0** are passive. They never acquire the player, never
chase, never retaliate after being hit (including invisible attacks), and
`enemyAttackPlayer()` defensively refuses to let them attack. This is
data-driven, so any current or future enemy with AGGRO 0 receives the same
passive behavior automatically. `Fungus` should use AGGRO 0 and `wander: false`
so it remains both harmless and stationary. Passive AGGRO 0 enemies cannot
become Alarmed.

Spawned enemies receive approximately 95%–105% random variance from template
stats. Every enemy template declares a family. Undead (including vampires,
ghouls, ghosts, banshees and gravehounds) and constructs (gargoyles) cannot be
poisoned; susceptibility checks use family rather than individual species.

---

# 19. Enemy Roster

The tier-4 Wyvern has base **132 HP, 18 ATK, 2 DEF and 7 SPD**. Its flying,
poison and carrion-related behavior remains unchanged; its lower armor makes
direct damage a more practical counter to its speed and high health.

Current templates contain **96 enemies**, including the special encounter-only
Venom Eater and Mushroom Prophet. The seven all-uppercase species NULK, SKELD,
DRUSK, GAUR, ASHFANG, MIREHOWL and NHALUUN use `rarity: 0.02` and
`ultraRare: true`. They follow the normal tier, biome, distance, prefix,
wandering and stat-variance rules in eligible habitats, subject to world-wide
uniqueness and the dungeon and adaptive encounter exclusions described above.
Other rare creatures, including Myrka and Vampire, do not have this limit.

### Tier 1

- Fungus
- Giant Rat
- Giant Bat
- Snake
- Scarab
- Monkey
- Boar
- Wolf
- Hogwyrm
- Giant Bug
- Wasp
- Jackal
- Hyena
- Vulture
- Witherpod
- Giant Toad

Giant Toad uses rarity weight **0.15** in its eligible riverside and forest
encounters. Its Jump and nearby-water spawning requirement are unchanged.

### Tier 2

- Wretchling
- Skink
- Kobold
- Ratling
- Goblin
- Skeleton
- Cobra
- Giant Crab
- Scorpion
- Dreadling
- Slurper
- Lizard Man
- Nymph
- Centaur
- Tokka
- Grivkin
- Murkspawn

### Tier 3

- Mushroom Prophet (Cursed World encounter only)
- Owlbear
- Serpent
- Lion
- Chupacabra
- Harpy
- Ghoul
- Ghost
- Orc
- Imp
- Gargoyle
- Sasquatch
- Yeti
- Mummy
- Gravehound
- Giant Spider
- White Tiger
- Minotaur
- Ogre
- Myrka
- Skerva
- Kveld
- Tulla
- Grivel
- Bog Spitter
- Thornmaw

### Tier 4

- Cyclops
- Banshee
- Oculus
- Wyvern
- Manticore
- Vampire
- NULK
- SKELD
- DRUSK
- GAUR
- ASHFANG
- MIREHOWL
- Venom Eater (Cursed World encounter only)
- Spineback
- NHALUUN

### Tier 5

- Gorgon
- Serpent Queen
- Lich

The new rare species are distributed by theme rather than by rarity alone:
river/mire creatures favor river and forest, cave creatures favor hill/cave,
and the strongest rare predators sit in Tier 4. `Bog Spitter` currently uses
ordinary melee combat; no acid/spit projectile rule exists yet, so its name
does not silently grant a ranged attack.

### Monster tile artwork

In tile-image mode, all 94 monster templates have transparent PNG sprites
from `img/enemies-tiles/`. `content/rendering.json` maps each species name to
its image and display scale under `enemies.tiles`. Sprites use scale 1 (one map
tile); enemy prefixes and other display names reuse the base species image.
An absent or failed image falls back to the same tier-colored glyph used by
ASCII mode. The wide Giant Spider image is scaled to fit without distortion.

Monster sprites are prioritized before character selection to avoid switching
from letters to images during play. If startup visuals stall, missing sprites
use the existing glyph fallback. The existing P toggle displays **letter glyphs
for every monster in ASCII mode**. Portraits in inspection and the Bestiary stay
separate. Movement, water clipping, flying draw order, invisibility,
awareness/enrage outlines, warning/status marks, and prefixed-enemy terrain tint
apply equally to monster sprites. In tile mode, a subtle, semi-transparent
**one-tile circular backing** beneath each visible enemy improves contrast
without obscuring its sprite or changing ASCII. For prefixed enemies, the
backing matches the color of their surrounding tile tint. Graphics have no
effect on enemy identity, mechanics, randomness, saves, or replay.

---

# 20. Enemy Special Properties

Every monster template and live monster has an `abilities` array. `fly` and
`evades` are ability IDs rather than separate boolean fields. For example,
Giant Bat has `["fly", "evades"]`; Wolf has `[]`. Shooter eligibility IDs
(`shooterStones`, `shooterBigStones`, `shooterArrows`) use the same array. An
enemy with none of these abilities has an empty array. Each spawned instance
owns a copy, so changing one monster cannot alter its template or other monsters.

Movement, evasion, track generation, projectile obstruction, and flying render
order check this array. This refactor does not change combat chances, terrain
rules, shooter assignment, or consume additional RNG calls.

Save format **25** stores each monster's abilities and restores them exactly,
including an explicitly empty array. Replay initial states use the same save
format; shooter role and remaining ammo continue to be separate instance state.
Saves from previous formats are rejected; no old boolean conversion is added.

## Telegraphed mine abilities

**Rupture** is a generic telegraphed attack, currently used by Duiwel. On an
eligible turn it has a **25%** chance to mark the player's tile and up to two
nearby legal floor tiles, at most **four tiles** from a normally detected
target. The marked floor is visible in tile and ASCII modes and interrupts
auto-travel. The monster waits for **one complete player action** before
erupting; moving off every marked tile prevents the hit. A player is never
deliberately left without an initially unoccupied one-step escape, although
other hazards, rooting or moving actors can subsequently block it. A caught
player takes an ordinary damage roll with **375% of the monster's effective
ATK** against the player's DEF, without a separate miss/critical/glancing roll.
It applies the same damage roll against the DEF of **every other grounded,
non-ethereal monster on a marked tile**, even if the player escaped. The
erupting Duiwel is immune to its own rupture, as are flying and ethereal
creatures. Monsters killed by rupture drop normal loot, but grant no player XP,
kill count or quest credit. Monster damage and deaths resolve deterministically
with the eruption, not its shake animation. Eruption gives the visible game
canvas a pronounced **650 ms** visual shake whether it hits or misses; the
animation does not affect turns, damage or replay outcomes. Resolution consumes
the monster's action and starts **five complete subsequent active-floor turns**
of cooldown. Warnings and cooldowns persist in saves/replay; pending attacks
disappear on the caster's death or the player's departure. Thresholds and
messages are configurable in `enemy_config.json`.

**Burrow** is a generic repositioning action, currently used by Marsutal. On an
eligible chase turn within **four tiles**, Blind hesitation is checked first;
there is then a **25% chance** to retreat underground. It vanishes immediately,
freeing its original tile and leaving a disturbance where it disappeared. No
destination marker is shown. The destination is selected at preparation time
from free tiles adjacent to the player's position, reachable from the monster's
origin within **four terrain-traversable steps** without crossing solid walls,
gates or closed doors. The monster remains hidden and untargetable for **two
complete player actions**, then emerges on the following enemy action. If its
chosen tile is still free, it may make **one ordinary melee attack** when
adjacent; it cannot gain an extra weapon-speed attack. If the player is standing
on the disturbed origin or the secret landing tile, the monster instead attempts
**one 90%-accuracy collision attack** from that tile. A successful hit uses
ordinary melee damage, armor, critical and status rules, then shoves the player
onto one randomly selected adjacent walkable tile (including hazardous tiles,
which trigger normally); no second attack or critical knockback occurs. If the
collision misses, the monster emerges at its origin or a free adjacent tile
without attacking again. If an ordinary landing is blocked, it uses the same
harmless fallback. If there is nowhere to push a player occupying its landing,
or no safe return space exists after a miss, it stays buried until an opening
appears. A successful emergence or canceled Burrow begins **six complete
active-floor turns** of cooldown. Origin, destination, remaining wait time, and
cooldown are deterministic save/replay state.

**Jump** is a generic fast repositioning action, used by Naledi and Giant Toad.
It prepares a straight leap of **two to four tiles** when it can bypass
creatures or low cover, or improve pursuit by at least two tiles. It may cross
creatures, dwarven beds, tables and crates, but not boulders, walls, doors,
shelves or gates. The landing tile is fixed during the player's response
action, but no floor warning overlay appears. The next enemy phase moves the
jumper to an available landing tile without damage or same-turn melee. A
blocked landing leaves it at the origin. Cooldown: **four complete active-floor
turns**. Blind hesitation is checked before pursuit Jumps. Neither Jump nor
Burrow can land on dungeon transitions, protecting staircase access.
The warning announces that a leap is imminent but never names or highlights
the target square.

**Wall Ambush** is a generic one-time concealment rule, currently used by
Trogloraptor. Concealed monsters spawn in ordinary legal spaces beside a solid
wall, never in protected stair approaches; without a valid site they start
visible. They cannot be seen, inspected or attacked while concealed. When
the player comes within **two tiles** and has line of sight to the location,
disturbed stones provide a visible warning and **one player action** to
respond. On the next enemy action the monster reveals itself and makes **one
immediate ordinary melee attack if adjacent**, without a weapon-speed follow-up.
Walking into a concealed monster instead reveals it and spends the attempted
movement action, with no free counterattack. Revealed monsters cannot hide
again. Concealment, warning and spent state persist through saves/replay.
All three actions use deterministic preparation and resolution independent
of their warning visuals.

## Monster group awareness

**Collective Mind** is a generic one-time group alert, currently used by
Naledi. When the first member on a generated floor normally detects the
player, every living ally of the configured species with this ability on that
floor becomes **Alarmed**. Alarmed monsters retain their existing sensory
chase rules, including following around corners within aggro range; they do
not teleport, share a forced path, or receive a permanent tracking target.
The shared Alarmed state does not fade with distance or when the player leaves
and returns to the floor. Before the scout reaches another group, killing that
scout cancels the collective alert; survivors then follow ordinary Alarmed
expiration rules. Successfully reaching the other group makes the broadcast
**permanent** for surviving members on that floor, even if the scout later
dies. Each floor can trigger Collective Mind only once.
The broadcast is conveyed by its world log and the monsters' Alarmed state,
without a separate floating "Linked!" popup.

The detecting member becomes the designated scout. It chooses a reachable
**different pack**, preferring packs with **at least two other surviving
members**, then the shortest legal travel path; an isolated surviving ally is an
acceptable fallback. Equal choices use stable identifiers. The scout spends its
actions moving toward an adjacent reachable space near those allies instead of
attacking the player. If no separate group is reachable, it **flees away from
the player and searches** instead. If trapped adjacent to the player with no
legal step farther away, it fights back using normal melee; otherwise it keeps
searching rather than pursuing the player. Normal movement or an eligible,
prepared **Jump** may be used; Jump follows its ordinary cooldown and never
grants a landing attack. A blocked route or loss of the chosen group ends that
route; the scout searches for another reachable pack, defending itself only if
cornered. Regrouping ends its flight. Floor alert, permanent-regrouped state,
pack identity, destination and retreat are saved and replayed independently of
animation. Parameters and messages are configured in `enemy_config.json`.

## Monster-applied status effects

The Dreadling, Gorgon, Mummy, and Banshee introduce timed combat statuses.
They are applied during deterministic enemy actions, **not** after an animation
finishes. Root requires a damaging melee hit. Gaze, wail and the Mummy's ranged
curse instead replace the monster's attack or movement action on a successful
roll. Mummy Curse also remains possible as a contact effect on damaging melee
hits. A proc that fails its roll does not begin a cooldown. Each enemy owns its
cooldown independently; status reapplications refresh the duration and never
stack with themselves.

| Monster / ability | Trigger | Effect | Duration | Cooldown after success |
|---|---|---|---|---|
| Root — Dreadling and other configured monsters | 25% of damaging melee hits by default | Walking is blocked, but attacks and item use remain available. An attempted move spends a turn. | 3 player turns | 5 complete turns |
| Gorgon — Petrifying Gaze | 25% per eligible enemy action; line of sight and ≤3 tiles | −3 SPD and −3 GRACE, respecting the normal stat floors | 3 player turns | 5 complete turns |
| Mummy — Curse | 25% of damaging melee hits, or 25% per eligible enemy action at 2–4 tiles | −2 ATK | 4 player turns | None |
| Banshee — Wail | 25% per eligible enemy action; line of sight and ≤4 tiles | Confusion: every movement attempt has a 40% chance to choose a different, currently walkable, unoccupied adjacent tile | 5 player turns | 7 complete turns |

Cursed Reflection can return these effects and hostile Poison, Slow and
Weaken to their source. Reflected poison uses the ordinary monster poison
budget even against venom-immune species. Root prevents voluntary movement
and evasion while allowing stationary attacks, spells and support; forced
movement remains possible. Reflected gaze uses the temporary stone statue
status (three turns, including its ordinary damage immunity). Mummy Curse
reduces combat ATK by two for four turns; Wail uses existing monster
confusion for five turns. Reflected Slow and Weaken last five turns, reducing
SPD or maximum HP by 10% (rounded penalty up, minimum one). Weaken clamps
current HP and healing to its effective maximum without changing permanent
HP, loot strength or XP; expiry does not heal. Reapplications refresh rather
than stack. Reflected Weaken and the stronger Soul Vessel Weaken have
independent deadlines. Only the strongest currently active reduction
applies, so the weaker effect can resume when the stronger expires.
Deadlines are saved and replayed; effects do not depend on animation timing.

The Banshee's Wail may trigger at four tiles even though its ordinary AGGRO is
three. Confusion has a 40% chance to redirect a melee attack to another visible,
hostile adjacent creature on the same level. Commanded creatures cannot be
picked as the alternate target. With no valid alternative, the swing proceeds.
A redirected strike stops auto-fight and uses the ordinary melee rules.

The Mummy's ranged curse can be cast from two to four tiles even though the
Mummy's ordinary AGGRO is two. It consumes the Mummy's action on success and is
blocked by Silence like the other magical monster abilities. An adjacent Mummy
does not replace its melee action with the ranged curse; its damaging melee
hits retain the ordinary 25% contact chance.

Confused movement cannot redirect into another creature or a closed or locked
door. Redirecting onto a hazard uses the tile's ordinary hazard rules and
cannot make impassable terrain walkable. With no legal alternative, the intended
move proceeds. A misstep cancels auto-travel. Root prevents movement while
confused, but it does not prevent swinging at an adjacent creature.

Confusion tracks the **individual Banshee's ID**. Killing that specific Banshee
immediately removes its confusion, but killing a different Banshee does not.
Root likewise ends immediately when its actual source monster dies, with the
normal release message and no additional struggle turn; killing another monster
does not free the player. Wails from a different caster refresh the timer and
replace the source. Drunkenness can use the same movement redirection,
but has its own timer and does not end when a Banshee dies. When both
apply, natural Confusion takes precedence: a single 40% roll is made.
Berserk frenzy retains its prior precedence over either movement effect.
Normal expiration also clears the source. Statuses survive save/load and
replay; all application, struggle, misstep, expiration, and
caster-death events have combat logs, with floating text on their most important
effects. Active effects are visible on the player status strip. Both the
player's counters and the monsters' absolute ready-turn deadlines are persisted
by save schema **57**.

Root's chance, duration, cooldown, and source-dependent messages are defined
in `content/enemy_config.json`. The active root's source and flavor persist in
current saves and replay so struggle feedback is consistent after restoration.
The reusable `blind` ability senses invisible players without granting a
critical-hit bonus against them, and can hesitate instead of taking an ordinary
pursuit step at a configurable rate outside melee range. It counts walkable
tiles among all eight neighbors of both the creature and the player:

| Blind monster's adjacent walkable tiles | Player's adjacent walkable tiles | Chance to hesitate |
|---|---|---|
| 1–2 | 1–2 | **0%** |
| 1–2 | 3+ | **20%** |
| 3+ | 1–2 | **40%** |
| 3+ | 3+ | **60%** |

An open monster position overrides the narrow-player exception; a blind creature
in open space may still become uncertain even when the player is in a tight
passage. Checks only happen with a legal pursuit step, outside melee range, and
do not consume RNG at 0%. The existing Pull mechanic now supports configurable
messages and visuals: a non-web grasp can move a player without showing spider
webs or applying their separate status. Blind enemies show only the **Blind**
ability label in inspection; their spotting and hesitation messages describe
sensing rather than seeing the player.

## Defensive mine abilities (generic)

Three additional ability IDs share handlers and tuning in
`content/enemy_config.json`; assigning an ability to a different monster needs
no species-specific code. Effects change effective combat stats without
permanently changing base values, and active states are visible in tile/ASCII
rendering and enemy inspection.

| Ability / initial user | Rule | Player response |
|---|---|---|
| `exposed` — Vrakeber | Each attempted melee attack, including a miss, reduces its base DEF **14 → 3** through the next complete player action. Spawn variation and ordinary prefix, equipment, terrain, and ally modifiers apply after selecting the appropriate base. Subsequent attacks refresh the opening. | Strike while its exposed marker is visible. |
| `shellRetreat` — Tholosum | The first surviving hit leaving it **below 40% max HP** activates a one-time shell state: **+12 DEF**, no attacks or moves for **four subsequent complete player actions**. The triggering action does not count, and lethal hits do not activate the shell. | Heal, retreat, wait, or attack the shell; its marker and duration are visible. |
| `regen` — Cave Troll | Heals **2 HP every 3 active-floor gameplay turns**, capped at max HP. The phase pauses off-floor without catch-up and never revives a dead monster. This also applies to the optional z:-2 cave encounter. | Deal sustained damage before recovery offsets weaker strikes. |

Exposure deadline, shell duration/spent flag, and regeneration phase initialize
per enemy and persist through current saves and replay. Monster regeneration
does not alter the player Troll race's separate healing mechanics.

## Enemy support abilities: Haste, Inspired and HealSelf

These monster abilities resolve during the normal deterministic combat turn.
They cannot add bonus attacks, and their feedback is logged with brief floating
text.

| Source | Activation | Result | Restriction |
|---|---|---|---|
| Gravehound, White Tiger — `haste` | 20% on eligible pursuit turns at least 3 tiles from the visible player | Move up to **2 tiles**, replacing normal chase and any same-turn attack | **5 complete turns** cooldown. Never exceeds two movement steps, cannot bypass closed doors, does not trigger while invisible/safe in sanctuary |
| Champion — Inspired | Continuous | +2 ATK, +1 DEF | See aura rules below |
| Nymph — `healSelf` | 25% on eligible combat turns below **50% maximum HP** | Instead of an attack or chase, restore **25% max HP** (rounded up, capped at max HP): ordinary 28-HP Nymph heals 7 HP | **Once per lifetime**; successful use starts a 5-turn cooldown, but the one-use limit remains in force even afterward. Cannot heal while passive, asleep, concealed from the player, or in sanctuary |
| Wyrdhag — `consumeHealingItem` | 10% on eligible combat turns below **50% maximum HP** | Consume one randomly chosen eligible item and spend the entire action: Healing Herb or Mushroom below 50% HP, Life Potion also eligible below 20% HP | **Once per lifetime**; cannot heal while passive, asleep, unable to see the player, or in sanctuary. Healing takes priority over wounded Flee on a successful roll |

Wyrdhag's herbs and mushrooms heal as if used by a **Wyrdling** (25% bonus,
rounded to whole HP). Herb base healing is 25% of maximum HP, clamped to
20–50 HP before the bonus; mushrooms restore 25% maximum HP before the bonus
and are **never poisonous** to Wyrdhag. A Life Potion fully restores its HP.
At under 20% HP, all three eligible items are equally likely; from 20% up to
50%, herb and mushroom are equally likely. Which items are available, their
thresholds, chance, and bonus are configured per species in
`enemy_templates.json` under `consumableHealing`. Its spent charge persists
through saves and replay, and the ability does not create supplies on demand
for the player. While the result takes effect immediately for combat and
replay, the inspected monster's HP bar fills over **600 ms** when healed.
This is a presentation-only effect in desktop and mobile inspection, with
the displayed HP number reflecting the true value immediately.

Haste uses the existing walkable pathfinder, and opening a door takes the normal
separate action; a sprint cannot open a door and then run through it. The two
steps are animated in sequence, but movement and any hazards resolve before
presentation. Naturally faster enemies can still earn **one extra pursuit
action**, with a chance of 5 percentage points per point of effective SPD
advantage (maximum 50%). Haste replaces that roll on its activation turn, so
neither effect can produce three actions. A Haste activation can finish adjacent
to the player, but never attacks on that turn. Its log announces only a sprint
visible at some point during the movement; floating text requires a visible
destination. Unseen Haste does not reveal the creature or alter its behavior.

Inspired modifies *effective* combat stats, after spawning/prefixes. Every
living non-Champion ally of the same humanoid/non-humanoid type within two
Chebyshev tiles gains +2 ATK and +1 DEF. Champions never buff one another.
Auras do not stack and their bonuses end immediately when the source retreats,
dies or moves out of range. Champions have a golden star; inspired followers
have a star at 50% of the Champion's size and an Inspired tooltip. The Champion
can announce its inspiration upon spotting the player. The Champion tooltip
omits its redundant aura summary; the Inspired status remains visible on affected
followers.
Defeating a visible Champion with followers gives a log and fading-aura popup.
Each living follower that loses its last inspiration has a **35%** chance to
flee for **4–6 turns**. Wolves called by a slain alpha instead roll **50%**
independently, even outside aura range on the same floor. Passive, undead,
construct and already frightened monsters do not roll. The existing Fear rules
govern retreat, cancellation by damage, visual marker and saved duration;
moving away from a Champion or
temporarily suppressing its aura does not trigger a morale roll. Nymph healing
shows its exact HP gained; its spent use and Haste cooldown appear in monster
inspection.

`hasteReadyTurn`, `healSelfReadyTurn`, `healSelfUsed`, and `consumableHealUsed`
belong to each enemy instance and are initialized for new spawns and
serialized/restored in **save schema 58**, including replay snapshots. Inspired
needs no per-recipient status flag: it is recalculated directly from living
Champion positions, so save/load and replays cannot preserve a stale aura.
Animations never advance or change combat state.

## Swimming monsters

Murkspawn has the `swim` ability. In addition to its ordinary walkable terrain,
this lets it enter and pathfind through deep `water` while chasing, wandering,
or returning home. Swimming never grants flight, ethereal movement, or access
to walls, boulders, lava, and other blocked tiles. Rivers retain their ordinary
terrain rules. No swimming progress or drowning status applies to monsters.
A visible Murkspawn entering deep water logs its plunge without a floating
text popup; continued swimming does not spam the log. Monster
inspection identifies Swimming. The ability is part of the saved enemy ability
list, including replay snapshots.

## Flying

Flying enemies can traverse terrain that includes:

- normal walkable terrain
- boulders
- water

## Evading

Enemies marked as evasive have a 30% chance to evade a visible player's attack.
Without `trueSight`, they cannot use this special dodge against an invisible
player (or the unseen player in god mode); ordinary hit/miss and glancing-hit
rolls still apply.

If possible, they move to a nearby open tile after evading.
If that dodge is followed by the existing slow-enemy loss-of-interest roll
in the same enemy response, the log says `The <enemy> hesitates after its
dodge, giving you a moment to act.` instead of the generic chase line. The
evasion marker is consumed in that response whether or not the roll succeeds;
it is not a persistent status or a new chance to hesitate.

Evasive species are those whose templates include `evades`: Giant Bat, Monkey,
Wasp, Vulture, Grivkin, Harpy, Skerva, Vampire, and NHALUUN.
Ghosts, including the scripted fort encounters and their prefixed variants,
do not receive `evades`; their defense is ethereal immunity to mundane weapons.

## Ethereal

Ghost has `ethereal` ability. All Ghost spawn paths, including scripted
dwarven-ruin Ghosts, receive it. Ghosts never enter surface wildlife or
ancient-forest ambush pools; their underground spawns remain available. Ethereal
creatures can traverse any in-bounds terrain, including walls, mountains, water,
and lava. Actor collision and map boundaries still apply. Chasing, wandering,
evasion, and invisible-attack retreat use the same terrain permission. Walls
retain their normal sight-blocking behavior. A Ghost that has already detected
the player continues phasing toward their last known direction while within
aggro range even if a wall or bookshelf interrupts sight; ghosts do not acquire
unseen targets through solid walls.

An equipped artifact weapon or a weapon with a modifier prefix (`weapon.mod`)
can damage an ethereal creature, as can mundane or unarmed attacks while
carrying artifact with Exorcism ability. Any weapon modifier qualifies, including
non-damage modifiers; ordinary weapon tier, name, and unprefixed ATK alone do
not. Without Exorcism, unarmed and mundane attacks consume their normal 
player action but deal no damage, use no combat RNG, and show an immunity 
marker with an explanatory message. They do not trigger an extra strike 
or an invisible-attack reaction. Magical attacks use normal combat rules, 
including evasion, misses, armor, critical hits, and timing.

An adjacent Ghost remains attackable even while standing inside a wall: player
movement checks for a creature target before checking destination walkability.
It may attack from that position, so no special floor-only attack restriction is
needed. Spotting messages (including wandering acquisition) are logged only when
the enemy's tile is visible in the player's current underground FOV. Surface
spotting messages retain their normal behavior.

## True sight

Oculus has `trueSight`. It treats an invisible player as visible for detection,
chasing, attacks, evasion, and combat timing, including god-mode invisibility.
It does not use unseen-attacker panic or the reduced-accuracy wild retaliation
when struck by an invisible player. Ordinary sight, aggro range, forest
concealment, and sacred-ground behavior continue to apply. True sight alone
does not reveal the player through walls or disable invisibility for other
enemies. No special true-sight log is added.

Both abilities use the existing copied and serialized enemy `abilities` arrays.
No new persistent flags or save-format change is required; the current format
remains 25. New worlds receive the updated template abilities, while saved
instances restore their recorded arrays exactly.

## Death shield

Gargoyle has `deathShield`: its first lethal hit leaves it at exactly **1 HP**
and permanently consumes the shield. No kill, XP or loot is awarded until it
actually dies. A subsequent hit can kill it immediately, including an extra
strike in the same turn. Healing does not recharge the shield.

The shared inspection tooltip shows **Death Shield · ready/spent**. Activation
logs `The <name>'s death shield shatters, leaving it barely alive!` and displays
a brief **Shield breaks!** effect. Survival resolves before animation and
extra strikes; the spent flag is initialized and saved for replay determinism.
Lich uses the same one-use Death Shield; it does not recharge.

## Shared monster spells

Any monster template can independently add `weaken`, `slow`, `disarm`, `dispel`,
`deathBolt`, `immunity`, `lowHpTeleport`, or `sacrifice` to its `abilities`
array. Lich currently has all eight. **Low-HP survival spells are resolved
before ordinary casting** using one seeded roll each eligible turn: Sacrifice
takes the first **30%** of the roll, and Teleport the next **20%**. If **both**
are eligible, their combined chance is **50%** per turn; if only one is
eligible, its probability stays **30%** or **20%**, without inheriting the
other's share. An unavailable spell's roll slice is unused, but ordinary magic
may still be cast on that turn.

If no survival spell fires, the caster gets the ordinary **20% spell-casting
roll**. Eligible ordinary spells have equal weight except **Death Bolt, which
has 5× selection weight**; the overall ordinary casting chance does not rise.
With all six ordinary abilities eligible, its chance per ordinary cast changes
from 1/6 to 5/10 (and its per-turn chance from roughly 3.3% to 10%, when no
survival ability is eligible). A successful cast consumes
the monster's one action, and cannot stack with another cast, attack, or move
on that turn. Pursuit never grants additional spell rolls. Passive, frightened,
sleeping, newly summoned, or off-level monsters cannot cast. Invisibility,
forest concealment, underground sight blockers, and sanctuary retain their
normal protections; True Sight can reveal an invisible player but cannot
bypass walls or sanctuary. Survival and ordinary abilities are determined by
the monster's abilities, not its species or name.

| Ability | Effect | Eligibility |
|---|---|---|
| `weaken` | Maximum HP −10% for 5 player turns | Weaken is not already active |
| `slow` | SPD −10% for 5 player turns | Slow is not already active |
| `disarm` | One uniformly random equipped weapon, shield or armor moves intact to the player's inventory | At least one of these slots is occupied |
| `dispel` | Removes one uniformly random active temporary buff | At least one dispellable buff is active |
| `deathBolt` | Fires a slow, skull-shaped magical projectile with fixed 20 ATK | Clear shot to the visible player beyond melee range and within effective aggro |
| `immunity` | Blocks all incoming attacks for 5 player actions | Not already used by this monster |
| `lowHpTeleport` | Teleports to a distant reachable tile outside player detection range | Below 25% HP; not used before; safe destination exists |
| `sacrifice` | Kills one nearby monster and heals the caster by its remaining HP (capped at max HP) | Below 50% HP; eligible creature within 4 tiles and line of sight |

Weaken and Slow round their reductions up, with a minimum reduction of 1 and
minimum final maximum HP/SPD of 1. Weaken immediately caps current HP to the new
maximum; expiry restores the maximum without free healing. Slow applies after
other SPD modifiers. Cast messages report the **actual numeric stat loss** after
rounding and minimum-stat limits, not a percentage. Both appear in the status
strip with remaining turns, do not stack, and clear on player death. Their
generic `weakenTurns` and `slowTurns` counters persist in saves and replay
initial states.

Disarm is announced as a **disarming spell**, not a physical disarm.
It preserves the exact item's identity, modifiers, and identification state;
it never drops or destroys it, and never touches the Black Key slot or passive
backpack trinkets. HP changes caused by removing equipment resolve immediately,
before any following monster acts. The cast consumes only the monster's action;
the player can spend a later normal equipment action to put the item back on.

Dispel can remove food Regeneration, Invisibility, Speed, Stone Skin, Berserk,
or an unspent player Death Shield. Potion stat bonuses and drawbacks both end
with the potion's effect. Racial traits, learned skills, equipment powers,
god-mode invisibility and negative statuses are not dispellable. A normal Lich
cannot target an invisible player, so Invisibility is removable only by a
caster that can actually see that player. No eligible buff means no Dispel
attempt or target-selection RNG.

Dodging a Death Bolt uses the regular dodge feedback without playing the weapon
miss sound. Death Bolt has **unlimited ammunition** and shares arrow/stone rules
for ranged SPD-based dodge (2× normal), armor glancing blows, and critical hits.
Its damage roll ignores numeric DEF. Ordinary ranged misses deal no damage;
glancing may deal zero; an actual non-glancing hit deals at least 1. Like ordinary
projectiles, Death Bolt cannot pass through projectile-blocking terrain or living
ground creatures, but can pass through flying creatures. A blocked line removes
Death Bolt from that turn's eligible spell pool without consuming a cast or an
RNG roll; the monster can still pursue or choose another spell. True Sight is
required to target an invisible player. Sanctuary protections remain in force.

The supplied pixel-art skull is rendered as a `deathBolt` projectile in tile
mode (with an ASCII skull fallback), travelling for **650 ms** compared with
**220 ms** for ordinary arrows/stones. Damage or a dodge resolves on the casting
turn, not when the visual arrives; hit/miss floating text is delayed to match
arrival. No extra game turn, projectile inventory, or persistent timer is
created. Its ATK and flight duration are configurable in
`content/enemy_config.json`.

Immunity is a one-use protective cast per monster, never refreshed by healing.
It blocks player melee and extra strikes, as well as dungeon spike and arrow
traps, before damage, glancing or critical rolls. Immunity is reactive: the
caster may choose it only on its own turn immediately after the turn in which
it lost HP from a hit. A monster that has not been hit cannot raise immunity,
and the opening closes again if its next turn passes without casting. Death
Shield remains unspent while immunity is active. The cast protects the next
five player actions and
expires before monsters act on the fifth subsequent turn; its timer and
ready/spent state appear in the inspected monster's tooltip. Active immunity
also shows a violet rune on the creature in both tile and ASCII mode. Cast,
blocked hit and expiry all display log messages and floating text. The player
can retreat, heal or reposition while this temporary shield remains active.

Low-HP Teleport is a **one-use** escape spell triggered strictly below 25%
maximum HP. Each eligible turn has a fixed **20%** teleport chance through the
survival roll, independent of the availability of Sacrifice. A successful cast
moves the caster at least 13 Chebyshev tiles away from the player (and at least
2 tiles beyond its **current effective aggro range**, including Alarmed
bonuses), choosing uniformly with seeded RNG from safe, unoccupied, traversable
floor within a 20-step connected-area search. It cannot escape into sealed
chambers, sanctuary, traps, walls, NPCs or occupied tiles. Without a suitable
destination it is ineligible and consumes no RNG. Teleport replaces the
monster's action, reanchors its return-home position and breaks pursuit. It does
not move the player, create a new turn or depend on visual timing. The
disappearance and arrival show floating text.

The **summit lich of the stone tower** replaces its own Low-HP Teleport with
**banishment**; other liches keep the normal self-teleport. The summit lich
never teleports itself. Strictly below 25% maximum HP, while the lever is
pulled and the basement gate open, its one-use 20% survival-roll result can
instead move the player to a random safe, dry, unoccupied maze floor tile:
**60%** on the upper maze (z:−1) and **40%** on the lower maze (z:−2). If the
rolled layer has no valid landing, the other layer is used. Stairs, gates,
water, traps, occupied tiles and any ground object are excluded. Normal spell
eligibility still applies. On success the lich stays in place, retains its HP
and spends its action; the player is moved immediately and no extra turn is
created. If the labyrinth is closed or no landing exists, the banishment is
ineligible and consumes no RNG. The landing is a magical relocation, not a
matched stair endpoint. Banishment usage persists through saves and replays.

Sacrifice is available strictly below 50% maximum HP when another living monster
has **at most two-thirds the caster's combat strength**, is within **4 tiles**
(Chebyshev distance) and is in unobstructed sight. Strength is the sum of
permanent ATK + DEF + SPD + GRACE, ignoring temporary buffs and HP;
another identical Lich cannot be sacrificed. The victim
is chosen uniformly using seeded RNG and removed with the ordinary death
animation; its **current HP** is transferred to the caster, capped at its
missing HP. Sacrifice is repeatable while eligible, with a fixed **30%**
per-turn chance through the survival roll, even if teleport is unavailable. Both
abilities use the same seeded survival roll each turn, and each successful cast
consumes the caster's action. It gives the player no XP, kills, quest progress
or ordinary loot. The victim's stored equipment still drops on the ground at
the victim's tile instead of disappearing with it. Summoned monsters can be
sacrificed. Monsters carrying progression keys or stolen items, active quest
targets and temporarily immune monsters cannot be sacrificed; their progression
or belongings must remain recoverable. Death Shield is not consumed in this
sacrifice removal. Both spells obey normal caster sight, invisibility, forest
cover, sanctuary and turn eligibility. Their resolution never depends on
animations.

Auto-looting does not automatically equip a two-handed weapon while a shield is
equipped; the dropped weapon enters the backpack instead. The player may
manually equip it, which unequips the shield using the ordinary equipment rule.

Every successful cast has a log message and floating text. Weaken/Slow expiry is
logged without floating text. Choices, item moves, buff removal and stat changes
resolve synchronously with seeded RNG; animation timing and tile/ASCII rendering
never decide their results.

## Gang power

Goblin, Kobold, Skink, Ratling, and Troglodyte have `gangPower`. Each gains +1
melee ATK per other living member of its own species within its current
effective aggro range, measured from that monster using maximum
horizontal/vertical tile distance. The range includes normal Alarmed, race, and
world modifiers. Other species, dead creatures, and creatures on other levels
or level kinds do not count. Prefixes do not change species. Allies need not be
aware or have gangPower itself, and proximity does not require line of sight.

The bonus is added to base ATK before defense and any Enrage or Charge
multipliers. Projectile ATK and XP remain unchanged. Ally movement, flight,
death, and changes to aggro range immediately change the bonus, including
between attacks in the same turn. Inspection on desktop and mobile shows
"gang power (+N ATK)" when N is positive and includes it in effective ATK. The
ATK bonus itself adds no log messages.

The bonus is derived from current creatures and their saved abilities,
positions, HP, and aggro state. Base ATK is never changed; loading or replaying
cannot stack bonuses. The bonus itself adds no persistent flag or RNG roll.

### Gang panic

A living non-Champion creature with `gangPower` can panic when its kin falls
nearby or when it survives a heavy melee blow. Panic uses the ordinary retreat
movement: one step per turn away from the player, the usual 10% hesitation and
the usual cornered counterattack, and inspection shows "Fleeing". It is not
Fear, so damage does not break it and it never shows the Frightened marker.
While it can act and see the player, it keeps retreating even after leaving
aggro range.

When any same-species creature dies, each eligible same-species gangPower user
within its own effective aggro range of the dead creature rolls **40%**
independently to flee for **2–4 turns**, chosen uniformly. A frightened ally
logs "The <name> is scared as its kin falls!" only when visible. The dead
creature's own abilities do not matter. Walls, line of sight, awareness and
the ally's aggro state do not matter.

When a direct player melee strike deals strictly more than **50%** of the
target's maximum HP and the target survives, it has a **20%** chance to flee
for **1–3 turns**. This roll is silent and happens once per landed strike.
Side hits (cleave, echoes), ranged damage, spells and damage over time do not
trigger it.

Champions are immune to both panic rolls, though a Champion's death can still
frighten its kin. A creature already fleeing from any cause does not roll panic
again, and panic durations never stack. Panic ticks down once at the end of
each world turn, so panic triggered during the player's action includes the
enemy phase of that same turn. When it expires, normal AI resumes, including
ordinary low-HP wounded fleeing if still eligible. Panic is stored as
`gangFleeTurns` in current saves and replay snapshots with no save-version
change.

## Wounded fleeing

Grivkin, Goblin, and Monkey may flee when wounded.

All Schpukuses have **Coward** and **Invisibility**. Each has a **50%** chance
to gain **Thief** when it spawns, and it keeps that result on save/load. Coward rolls **30%**
once per encounter when the monster detects the player, even at full HP.
Leaving its detection range allows a new roll. Coward also retains the usual
low-HP retreat behavior. While fleeing it can open unlocked doors and alarms
nearby monsters it passes on the current floor, provided it has line of sight.

They have `flee`. When alive and strictly below 10% of
maximum HP, they retreat instead of melee, shooting, or pursuit while the player
is detected within active aggro range. They attempt one step per turn onto a
free tile allowed by their usual movement rules that increases tile distance
from the player. A fixed direction order resolves equally distant choices.
Each valid escape attempt has a 10% seeded chance to hesitate and stay put;
this still consumes their action, without attacking. No speed bonus or extra
pursuit action applies. 
A cornered monster fights back if it cannot retreat farther.

Once outside aggro range,
normal wandering rules apply. Invisible players retain ordinary detection rules.

Wounded retreat stops while the player is invisible to that enemy. It resumes if
the player becomes visible again while the HP threshold still applies. Crossing
below the threshold on a surviving hit logs "Wounded <name> retreats!" once per
crossing. Subsequent hits below the threshold do not repeat the message; fatal
hits do not log retreat. Inspection shows Fleeing while the condition holds.
Healing to 10% or higher ends it. The condition is derived from saved HP,
maximum HP, and abilities, adding no persistent flag or save-version change.
This is separate from rare-beast sighting flight and does not alter its rules.

## Thief

Some monsters have "thief" ability. On each adjacent enemy turn
(including diagonal adjacency), a visible player with an eligible backpack item
has an **8%** chance to lose one randomly selected backpack entry. Equipped
items are excluded; quest items are eligible. A selected stack loses exactly one
unit. Entries have equal selection probability, regardless of stack size. A
monster with no legal neighboring step that increases its Chebyshev distance
from the player is cornered and cannot attempt theft. Empty packs, invisibility,
corners, and an already retreating monster consume no theft roll. Failed rolls
permit normal combat and can retry next eligible turn; each monster can succeed
only once.

Success replaces the attack, logs “<name> has snatched <item> from you and runs
away!”, and immediately grants one guaranteed escape step. Thereafter the thief
reuses wounded retreat movement: one step per enemy turn, with a **10%** chance
to hesitate. The special loot escape lasts **40 successful movement steps in
total** (including the guaranteed first step), regardless of HP and aggro range
while the player is visible. Hesitation, opened doors without movement, being
cornered, invisibility, and off-level turns do not advance the counter. Losing
sight of an invisible player suspends directed retreat without losing the loot
or resetting the one-time theft. A thief carrying loot can take a side route of up to
four steps around an obstacle if the route ends farther from the player. Each
step counts toward the escape limit. This works against any player weapon.

On the 40th escape step, the thief anchors its home at the stopping tile and
resumes normal wandering, aggro, and combat behavior from the following turn.
The stolen item remains on the thief. Its ordinary Thief ability cannot
steal again, but Profanum Kleptomania can start a new escape with additional
loot. Ordinary low-HP fleeing can still apply to monsters with `flee`. Sacred-ground
protection still prevents new thefts.

Only humanoid thieves with an empty equipment slot immediately equip eligible
stolen weapons, shields or armor and log "<name> has equipped <item>."
Non-humanoid thieves (such as Tulla and Barolg) can steal equipment but carry it
without equipping it or gaining any bonuses. Bows remain in the stolen loot bag
unless the humanoid thief is an assigned arrow shooter. Monsters have one
equipment slot; existing gear is never replaced by theft. Consumables and
artifacts are carried without equipping. Normal enemy equipment rules apply,
including weapon ATK/GRACE, armor or shield DEF, and their usual speed penalty.
Bonuses apply once, so a cornered humanoid thief can fight with stolen gear.
Death returns every stolen item through the bag only, without duplicating
equipped loot. Each recovered entry retains its original properties. Replacing equipped stolen gear later through the existing permadeath loot
rules leaves the stolen item recoverable in its bag.

A red bag marks the carrier on the map in tiles and ASCII mode and in desktop
and mobile inspection. Only dropped bags on the floor in tile mode use the
shaded red bag SVG. Carrier map markers and desktop/mobile inspection retain the
original flat red silhouette in both rendering modes; ASCII floor bags retain
their existing drawing. Victory skull and Alarmed markers shift to avoid
overlap. Killing it drops a bag at its exact map location; forage recovers the
original item, preserving quest IDs and all other properties. Other monster loot
is unchanged. Theft, random selection, hesitation, and movement resolve through
seeded game rules before animation, so saves and replay preserve the outcome.

## Enrage

Orc, Minotaur, Owlbear, Lion, and GAUR have `enrage`. While alive and strictly
below 30% of maximum HP, their melee ATK is multiplied by 1.25 before defense.
At exactly 30%, the bonus does not apply. Healing to the threshold or higher
ends enrage; entering the low-HP range again can trigger it again. The bonus
combines multiplicatively with Charge and normal critical damage; an enraged
Minotaur charging from the minimum three-tile distance uses
`base ATK * 1.25 * 1.5`. Ranged projectile ATK and XP rewards remain unchanged.

Crossing the threshold after an attack logs "Pain drives <name> into a rage!".
Healing out of enrage logs that its rage subsides. Fatal hits do not trigger an
enrage message, and subsequent hits below the threshold do not repeat it. Each
live threshold crossing also shows red rising **Enraged!** text for one second
after a short delay so it remains readable beside damage numbers. The effect
appears in tile and ASCII modes and is skipped during replay simulation. Enraged
creatures have a dashed amber inner outline in tile and ASCII modes, independent
of awareness. The solid red outline remains reserved for active pursuit; both
outlines appear if a creature is enraged and aware. Inspection shows Enraged
(ATK +25%) and current effective ATK on desktop and mobile.

Enrage is derived from current HP, maximum HP, and the saved abilities array;
base ATK is never mutated. Save/load and replay therefore restore it directly,
without an additional persistent flag, extra RNG, or save-format change.

The equipment-artifact **Enrage** power uses the same below-30% threshold and
1.25 attack multiplier, but applies to the player's melee attacks; it is
recalculated from current HP without a separate cooldown or duration.

## Critical knockback

Ogre and Cyclops have `knockback`. A damaging critical melee strike pushes a
surviving player one tile directly away from the attacker, following Charge's
knockback rules. Any free walkable destination is eligible, including deep water
without Swimming. Walls, blocked diagonal corners, trees, occupied destinations,
and map edges prevent the push; no alternate destination is chosen.
Ordinary hits, misses, glancing hits, and ranged criticals do not push. There is
no extra proc roll or damage bonus beyond the normal critical damage. Once a
push moves the player out of melee range, weapon-timing extra attacks cannot
follow. A blocked push leaves normal melee timing unchanged.

Forced water entry applies normal drowning immediately and grants no swimming
practice or walking progress. Visibility and camera position refresh
immediately. The ability uses existing enemy ability serialization and replay,
with no new persistent flag or save-version change.

## Wrestler

Sasquatch, Yeti, Owlbear and Marsutal have `wrestler`. When they could otherwise
melee an adjacent, visible player, they have a **25%** chance to exchange tiles
with the player instead of attacking; both cardinal and diagonal adjacency
count. A successful swap starts a **five-turn cooldown**: the next five enemy
turns cannot activate Wrestler. Failed rolls do not start cooldown. The ability
cannot activate against an invisible/holy-ground-protected player, during
passive or summoned-inactive turns, or when a valid two-way swap is impossible.
The displaced player must be allowed onto the monster's tile; in particular,
non-swimmers cannot be wrestled into deep water. The monster must be able to
traverse onto the player's tile. NPCs, obstructing trees, forbidden sanctuary,
and blocked diagonal corners also prevent a swap. Invalid attempts consume no
RNG, and normal melee remains available.

A successful swap takes exactly one enemy action, deals no direct damage,
clears automatic travel, and does not award steps, swimming practice, items or
transitions. Both actors enter their new tile for trap and water/endurance
rules. It produces a combat log and **Swapped!** floating text, with crossing
movement animation resolved after the deterministic position change. Its
inspection displays whether Wrestler is ready or cooling down. Its
`wrestleReadyTurn` is an absolute turn deadline, initialized on spawn and
included in saves and replay snapshots. The new save schema is **56**.

## Monster invisibility

Myrka, Skerva, Kveld, Tulla, Nymph and Ghost have `invisibility`. Ghost retains
its separate Ethereal properties. While actively pursuing or
attacking a visible player, they have a **25% chance** on an otherwise eligible
action to vanish instead of moving or attacking. They remain invisible through
**three subsequent enemy turns**, and the ability is unavailable for **eight
complete turns** after activation (including when invisibility is broken early).
No RNG is consumed while invisible, cooling down, idle/passive, or while the
player is protected by invisibility or the Temple sanctuary. Existing evasion
and theft abilities remain available.

Invisible monsters still occupy their physical tile, move, take damage, and obey
ordinary AI/terrain rules. Only on the **activation turn**, a monster within two
tiles can show a translucent shimmer. On subsequent invisible turns it is
entirely hidden, regardless of distance, and cannot be inspected via hover/tap.
Players may still bump its occupied tile to attempt an attack; invisible targets
have at least **80% miss chance**, regardless of relative SPD. A miss does not
reveal the monster, while a successful hit breaks its invisibility. Invisible
monsters do not generate the "has spotted you" log. The monster also reveals
itself before its own attack or a theft attempt, including unsuccessful ones.
Expiry produces a message; activation and revealing produce a floating text
notification. Auras and markers are hidden while fully invisible.

The absolute `invisibleUntilTurn` and `invisibilityReadyTurn` deadlines are
initialized per enemy and serialized to both saves and replay snapshots.
Visual opacity is derived from current state and distance, not wall-clock
time or animation, so replay RNG is unchanged by rendering. Save schema **59**
introduces these fields and the Spider web owner ID.

## Charge and Pull

Boar and Minotaur have `charge`; Giant Spider has `pull`. In the code and some
internal descriptions, **rush** is the shared umbrella term for these two
straight-line abilities; it is not a third ability. While the player is visible
and within current aggro range, an aligned target at distance **three or more**
can trigger Charge; Pull requires **two or more** tiles. The monster's aggro
range remains the maximum distance for either ability. Alignment is horizontal,
vertical, or an exact diagonal. For Charge, every tile on the line must be
walkable `grass`, `cavefloor`, `cavefloor2`, or `marble`, allowing Boars and
Minotaurs to charge in caves and Dwarven floors as well as on grass. Pull uses
the same terrain set and additionally allows `sand`, so Giant Spiders retain
their broader surface coverage. Trees, other creatures, NPCs, walls, water,
furniture, and other non-eligible terrain still break the line. Diagonal routes
cannot cut blocked corners. There is no additional distance cap beyond aggro
range. Invalid routes use no RNG.

Charge has a 60% chance per eligible turn. The monster crosses the gap and stops
adjacent, then makes one melee attack with half the usual dodge chance. Before
defense, ATK is multiplied by `1 + 0.25 * (distance - 1)`, where distance counts
orthogonal or diagonal tile steps. The shortest eligible Charge (distance three)
gives +50%; four gives +75%. Pull retains its shorter two-tile minimum.
Normal armor, glancing, and critical rules still apply. A surviving player hit
for positive damage is pushed one tile directly away, if traversable and free.
Water is eligible even without Swimming; blocked destinations prevent knockback.
Visually, Charge advances one tile at a time: each crossed tile takes 85 ms of
movement followed by a 35 ms pause. The melee lunge and damage feedback start
only after the final tile; successful knockback likewise appears after impact.
Movement and waiting input pause until the charge presentation is finished.
This timing is cosmetic and does not change the number of turns, RNG, combat,
or the resolved enemy position.

Pull has a 70% chance to connect. The web drags the player onto the eligible
floor tile adjacent to the spider, followed by one ordinary melee attack. The
attack can miss normally and gains no damage bonus. Escape Artist shortens
web-flavored Pull (see Wayfaring); the spider attacks only if the final legal
destination is adjacent. Immovable still prevents Pull entirely. Non-web grasp
retains its normal distance. Both abilities replace normal movement and allow no
extra weapon-timing attacks or speed pursuit actions that turn. There is no
cooldown or use limit; fleeing along a clear eligible line remains risky.

Forced player movement refreshes visibility and camera position, grants no
steps, swimming practice, or voluntary-movement quest progress, and does not
collect items or trigger transitions. Forced water entry consumes water
endurance and can immediately cause normal drowning damage. Combat and
relocation resolve synchronously; animations never determine rules or RNG.
Successful Pull visually throws the cave-web graphic toward the original player
tile for **260 ms** (formerly 420 ms), then drags the player to the resolved
destination over **360 ms**. Once the web lands, a large **1.35-tile** web
graphic covers the player above the character sprite and surrounding canopies.
It stays visible through combat and waits until the player actually changes tile
or kills the Giant Spider responsible for the web; attacking, waiting, and using
an item do not remove it. This overlay does not root or penalize the player. The
source monster ID persists in saves and replay snapshots, so loading preserves
the web and its death-based removal, while projectile/pull timing remains
presentation-only. The melee lunge and damage text follow the drag. Escape
Artist resistance feedback appears after the Web! impact popup has fully faded;
the combat log and pull resolution remain immediate. If Pull triggers after the
player's own step, the web-and-drag presentation takes priority over the
ordinary walking pan: the player remains visually at the web's target tile until
it arrives, then slides toward the spider. The final position and damage are
already resolved for the turn, regardless of animation timing. ASCII uses a
moving `%` web glyph. Replay simulation skips the presentation, and no animation
state is saved. Existing abilities and swimming state are saved and replayed
normally, with no new persistent flag.

## Summoning

Templates with `summon` in `abilities` specify `summonSpecies` and
`summonAmount`, and may specify `summonSpeciesOptions` to choose one species for
the entire cast, with optional `summonStrength` (defaults to 1) and `summonMsg`.
On each active aggro turn, the monster has one 10% seeded chance to summon
instead of its normal attack, shot, or chase. It can succeed only once in its
lifetime. Being out of melee range does not prevent a roll. Losing
sight/concealment, invisibility, passive behavior, and sacred-ground or
rare-beast fleeing use their normal non-combat paths without summon rolls. Extra
attacks or pursuit actions do not create additional summon rolls that turn.

| Summoner | Summoned species | Count roll | HP/ATK/DEF multiplier |
|---|---|---|---|
| Lich | Skeleton or Ghoul (equal chance per cast) | 1–3 | 1 |
| Serpent Queen | Serpent | 1–2 | 1 |
| Wolf | Wolf | 1–3 | 1/2 |

Spawns use free adjacent tiles, excluding the player, living monsters on the
same level, and surface NPCs. The summoned species' normal traversal rules
apply. Roll the count uniformly, then reduce it to available space. If no tile
fits, the summoner keeps its ability and performs its normal action instead.
Successful placement consumes the summon and the summoner's action.

All summoned stats come directly from the named species template, independent of
the summoner's prefix, gear, damage, or victory bonuses. Only HP, ATK, and DEF
scale with `summonStrength`, rounded to the nearest integer; HP and ATK have a
minimum of 1, DEF a minimum of 0. SPD and GRACE are unchanged. Summons have no
gear or prefixes. They copy template abilities except `summon`, preventing
recursive Wolf packs. Called wolves retain their summoner ID through save/load
and replay; only that pack leader’s death triggers their morale roll. Skeletons
retain their normal shooter assignment chance.
The Lich's chosen species is shared by the entire group; Ghouls use their normal
template stats.

Summons inherit level, level kind, and cave identity. They become Alarmed
immediately on creation, using the normal Alarmed lifetime and AGGRO bonus; this
also prevents invisible opening-critical bonuses against them. They cannot
attack in the creation turn, including through immediate retaliation or ranged
attacks; they may act on the next enemy turn. Placement and rules resolve before
visual effects. A floating Summoned! marker and a log show the actual spawned
count. The marker uses a **1000 ms** animation rather than the ordinary **650
ms** combat-text lifetime so the label remains readable; this is
presentation-only and does not delay the summon action or monster turns. Lich
and Serpent Queen use the default hand-wave message; Wolf uses its custom
hungry-howl message. Messages support `<name>`, `<amount>`, and `<species>`.

Summons use normal XP and species loot rules. With the existing stat-based XP
formula, an unprefixed summoned Wolf yields **14 XP**, versus **16 XP** for a
normal Wolf (up from **11 XP** at 0.3 strength). The summoner's `summonUsed`
flag and each summoned creature's `summonedTurn` initialize explicitly, persist
in current saves and replay initial states, and restore exactly. Re-entering
levels and loading never reset the once-only summon. Saves also preserve an
explicit GRACE value when present. Older save formats are rejected.

Artifact **Soul Eater** uses the same summoning construction and occupancy
rules but summons a hostile Ghost derived from a slain humanoid, not a loyal
escort. Its special eligibility, stats and reward are defined under artifact
powers; it never changes the existing monster summon cooldown or species rules.

## Lifesteal

Vampire has the `lifesteal` ability. Each damaging melee hit independently has
a 30% seeded chance to heal it for `floor(effectiveDamage / 3)`, capped by its
missing HP. Effective damage is HP actually removed: 30 damage heals 10 HP,
but a 30-damage hit against a player with only 6 HP heals 2 HP. Hits for 1–2
effective damage heal nothing. Extra attacks roll independently; misses,
zero-damage hits, and ranged attacks do not roll. Lethal hits resolve lifesteal
before the normal killer victory bonus. Healing logs its actual amount,
shows a green +HP number, and updates the Vampire's HP display. Existing enemy
HP and abilities serialization preserve it without an additional status.

Equipped **Lifesteal** artifacts use the same per-hit 30% chance and
one-third effective-damage healing formula as Vampire. Enemy Lifesteal and
player Lifesteal share their core calculation, while using their respective
HP limits and feedback.

## Poison

Artifact Poison calls this same venom application (20% of damaging melee hits),
including poison budgets, immunity and refresh behavior; it does not create
a second poison type. Crippling Shot and melee Slow also share a single
enemy-Slow status and duration rules (documented with artifact powers).

**Player-applied venom:** A Venom Gland can be used from the inventory to
coat the currently equipped melee weapon or prepare one arrow when a Short Bow
is equipped. Soaking costs one turn and consumes one gland. It is refused
without an equipped weapon, if the weapon is already coated, or if a bow has
no arrows; refused uses cost no turn or gland. A green droplet beside the
weapon name shows the prepared charge, which stays with that weapon through
unequipping and reequipping. A non-glancing melee hit spends the coating and
poisons a living target; misses and glancing blows preserve it. A valid bow
shot spends the prepared arrow and coating even if it misses, glances, or
strikes an immune target. Hitting in melee with a bow never spends the arrow.
Venom does not stack on one weapon, and attacks on poison-immune families
consume the coating without applying a status.

Poisoned enemies have a fixed damage budget based on their effective maximum
HP at application:

`total damage = max(20, floor(maxHP × 0.20))`

`damage per turn = min(4, max(2, ceil(maxHP × 0.015)))`

Witch venom uses the same coating, hit and immunity rules, but comes in a
portable single-dose vial. Its budget is `max(30, floor(maxHP × 0.30))`,
with a fresh seeded roll of **3–6 damage per turn** (capped by the remaining
budget). A weaker gland or artifact application cannot replace an active
Witch poison. Another Witch application refreshes its budget.

The last tick deals only the remaining budget. For example, a 43-HP Orc
takes up to 20 poison damage over 10 turns (2 per turn); a 125-HP enemy
takes 25 damage over 13 turns (twelve ticks of 2, then 1). This is **potential**
damage: a monster that dies sooner takes fewer poison ticks. An application
replaces the remaining budget and duration rather than stacking; poison ignores
DEF, is displayed on the enemy's inspection panel with its rate and remaining
budget, and shows green damage feedback. Witch venom displays its 3–6 range
and an upper bound on turns rather than predicting individual rolls. The first
tick occurs on the *following* consumed player action, not the application
action. Ticks happen on the active floor, even while the enemy is out of sight;
inactive floors do not advance monster effects. Poison can kill monsters,
awarding normal XP, kill credit and loot. The budget is fixed at application
independently of subsequent maximum-HP changes; ordinary venom also fixes
its tick damage.

Scorpion, Manticore, Wyvern, Alacran and Xibal have the `poison` ability. Each
melee hit dealing positive non-glancing damage has a 30% seeded chance to poison
a surviving player, including extra attacks. Misses, glancing hits, zero-damage
hits, and ranged attacks do not apply poison. No poison RNG is used for other
enemies.

**Poison on the player** retains its separate duration formula, calculated
at application from current effective maximum HP:

`max(1, round(min(40, floor(maxHP × 0.20)) × (0.90 + RNG × 0.20)))`

For 100 maximum HP this gives 18–22 turns; at 200+ HP it gives 36–44 turns. The
variation applies after the base cap. A new application replaces the remaining
duration with a fresh roll, without stacking damage. Later max-HP changes do not
recalculate existing poison.

Poison deals 1 HP at the start of each subsequent enemy turn, before freezing
and regeneration. It remains active while waiting, invisible, on temple ground,
or after changing levels. Entering Temple ground cures it. It can kill; death is
recorded as poison and clears the status without crediting a monster victory.
The application itself causes no immediate poison damage. Each poison tick shows
its damage as a green floating number above the player, matching the green
damage numbers used for poisoned enemies.

Drinking a **Venom Ward Potion** prepared by the Witch activates or refreshes
the ward for **100 spent world turns**, including the drinking turn. Carrying
the potion has no effect. The ward costs **2 effective DEF** while active
and prevents new player poisoning. It also prevents
damage from poisonous mushrooms and direct player exposure to the Dwarven
gas chamber. It does not cure poison already present or stop its ticks,
turn a poisonous mushroom into a healing one, or interrupt gas machinery
and its effects on monsters.

Healing Herb and Life Potion logs describe the consumed item and healing first,
then confirm that poison leaves the body. Poison application and refresh logs
omit duration; the active-status counter still shows remaining turns. Eating a
Healing Herb or drinking a Life Potion clears poison before consuming the item's
turn, including at full HP. Temple ground and Homecoming also cure poison; other
healing does not. Enemies may poison the player again during that turn's
response. Application, refresh, damage, cure, and natural expiry have message
logs. The active-status strip shows Poisoned with turns remaining and explains
its cure.

The player's remaining poison turns and each monster's remaining damage
budget, per-turn damage, derived turn counter and application turn persist in
current saves and replay initial states. Coated weapons persist as equipment
state, including Witch venom strength on coated gear and poisoned enemies.
The ward counter and its defence effect are restored with the character.
All rolls and ticks resolve in game rules, independently of animation timing.

## Humanoid

Humanoid enemies wear randomly assigned gear (weapon/armor/shield) which they
drop on death. All enemies have natural GRACE and can take part in grace checks
while unarmed; an equipped enemy weapon overrides natural GRACE. A non-Buckler
shield or an armor with `gracePenalty: 1` lowers an equipped enemy's natural
GRACE by 1 for combat timing (minimum 1). This makes armed and unarmed combat
more varied, allowing the more graceful combatant to strike twice. The player
must still wield a weapon to take part in grace checks.

## Ranged shooter variants

Selected species can roll a ranged combat role when the enemy instance is
created. The role is instance state, not a separate species and not an inherent
attack used by every member of that template. Eligible templates declare
`shooterStones`, `shooterBigStones` or `shooterArrows` in their `abilities`
array; the shared chance and projectile tuning live in
`content/enemy_config.json`.

| Eligible species | Projectile | Projectile ATK |
|---|---|---:|
| Monkey, Goblin | Small stone | 3 |
| Cyclops | Large stone (boulder) | 9 |
| Kobold, Lizard Man, Nymph, Centaur, Skeleton | Arrow | 5 |

Small and large stone throwers use the same combat rules, XP bonus and
generation threat weight. Large stones have three times the projectile ATK
of small stones and use a different sprite and log name. Cragbowl uses the
large stone sprite as well, but retains its own damage rules.

Each eligible spawn has a **50%** seeded-RNG chance to become a shooter and
starts with **10 shots**. Shooter role and exact remaining ammunition persist
with the enemy. A shooter must spend one enemy action switching between its
projectile weapon and melee weapon, announcing the ordinary weapon type without
revealing equipment modifiers. The current mode is saved and restored; merely
switching does not spend ammunition or attack. A fired projectile always
consumes one shot, including dodges and glancing hits. A blocked line consumes
no ammunition. At zero shots the bow indicator disappears and the enemy
immediately uses its ordinary species AI on later turns. On death, an enemy
assigned `shooterArrows` drops exactly its remaining arrows, logging the amount
when positive. It also has a **25%** seeded chance to drop a Short Bow; stone
throwers cannot drop bows or arrows through this rule. Adjacent kills grant this
loot directly, while distant kills leave it on the enemy's tile for collection
(see §43).

Ranged attacks ignore the monster's ordinary/equipment/prefix-modified ATK and
use only projectile ATK. GRACE does not participate. DEF mitigation, monster
critical chance/multiplier and armor glancing use the normal combat rules.
Ranged dodge is:

```text
min(100%, normal melee dodge chance × 2)
```

A genuine non-glancing ranged hit deals at least 1 damage after ordinary
mitigation; a glancing hit may remain at 0. Critical and glancing outcomes are
mutually exclusive. Shooter prefixes still modify their normal stats and melee
behavior, but do not change the fixed projectile ATK. While ammunition remains,
desktop/mobile inspection marks the equipped attack mode (`🏹` for ranged, `⚔`
for melee); the marker disappears at zero shots.

Multiple ordinary shooters attacking during one enemy turn present their
projectiles as a simultaneous volley. Melee strikes and spells interrupt a
volley and keep their ordinary presentation order. All ranged hits, dodges,
ammunition, fatal outcomes, logging and RNG still resolve sequentially and
deterministically before animation; a lethal shot prevents later attackers from
acting. A shared volley of dodged shots uses one visible recoil rather than
stacking displacements. The projectile-dodge recoil lasts **108 ms**, beginning
at most **84 ms** before impact, without changing the probability of a dodge.

## Noisy

Schpukus, Ratling, Harpy, Ogre and Banshee have the natural `noisy` ability.
The Noisy prefix grants it to other species. A species that already has the
ability omits the redundant Noisy prefix from its random prefix pool.

While a noisy monster is actively pursuing the player within its effective
AGGRO range, it rolls once per turn for a **30%** chance to call out. The roll
uses the ordinary visibility, concealment and sanctuary rules when the monster
acquires the player; once Alarmed or aware, it may keep calling while pursuing
around a corner within AGGRO. Calling out does not replace the monster's normal
action. Humanoids scream, undead wail and beasts howl. If the crier is visible
in the main view, the message names it and warns that it may alarm other
enemies (`This may alarm other enemies!`). If it is not visible, the log
reports a loud cry from its compass direction and omits that warning. A species
recorded in the Bestiary is named by species, for example
`You hear loud Goblin screams coming from east.`; an unknown species stays
unnamed, for example `You hear loud screams coming from east.`. Howls and
wails use the same forms. The crier shows a loudspeaker icon in the upper-right
corner of its tile for that turn.

A call alerts every non-passive monster within **30 Euclidean tiles** on the
same floor; walls do not attenuate it. Alerted monsters become Alarmed and
receive a persistent investigation that follows the player's current position.
They take a direct legal step when possible and otherwise use the bounded
pursuit pathfinder, with the same door handling and approach message as
mining-noise investigation. The call never reveals unseen listeners or grants
sight through walls.

Every Dwarven Ruins floor is guaranteed at least one noisy monster. If ordinary
spawning leaves a floor without one, generation adds an eligible natural noisy
species from that depth's encounter pool.

The ongoing alarm belongs to its crier. It ends immediately if that crier dies
or falls asleep, or when the player leaves the crier's effective AGGRO range or
otherwise becomes hidden from it. Listeners that had already spotted the
player on their own keep their independent pursuit and combat behavior.

## Cabalist

Cabalist is a humanoid-only prefix that grants the `cabalist` ability. Every
Dwarven Ruins floor guarantees at least one Cabalist-prefixed humanoid in its
generated population. A Cabalist can curse the floor only when it can see the
player, the player is outside melee reach, the player did not change tiles
during the previous turn, and its cooldown is ready. Casting consumes the
Cabalist's action and is deterministic; it does not roll for success.

The curse is centred on the player's current tile and covers a **5×5 square**.
Its red, semi-transparent runes shimmer on visible floor tiles. The square
remains cursed while its caster is alive and not fleeing, even after the
player leaves the floor. A caster with an active curse shows a candle icon in
the upper-right corner of its tile. The player standing in any tile of a cursed
square has effective ATK multiplied by **0.1** (−90%); permanent stat
snapshots and a Short Bow's separate RANGED ATK are unchanged.

Only one curse can be active on a floor. While another Cabalist owns a curse
there, this Cabalist cannot cast. A Cabalist cannot cast on an adjacent player
or while the player already stands inside the cursed square. After the
**10-turn cooldown**, the owning Cabalist may curse the ground under the
player again if the player is outside the old square and all other conditions
are met. The new square replaces the old one. Death or flight (wounded flee,
cowardice, theft escape, rare flight, fear or fleeing holy ground) ends the
curse.

## Deadly

The Deadly enemy prefix raises critical-hit chance to 15%. Critical hits double
damage.

## Carrion Instinct and sleeping Wyverns

Vulture, Hyena, Jackal and Chupacabra have `carrionInstinct`. While the living
player is strictly below 20% of current maximum HP, they gain +1 effective AGGRO
and multiply ATK by 1.25, after gang power and enrage. At exactly 20% the effect
is inactive. These derived effects never mutate saved base stats. Enemy tooltips
display Carrion Instinct **only while the threshold is met**; otherwise the
ability is hidden, including its inactive description.

Wyverns spawn asleep with 25% probability on walkable dry ground, never water,
river or lava. Sleeping Wyverns are grounded, stationary, marked `zzz`, and use
half their base AGGRO before race, world and Alarmed modifiers. Each game turn
within 20 tiles gives a 1% spontaneous wake chance. Successfully spotting the
player in their reduced range wakes them immediately; invisibility, line of
sight and forest concealment still apply. A landed hit or nearby combat alarm
also wakes them. Waking restores flight and makes them Alarmed; they never
return to sleep. Natural sleeping state persists through save and replay;
loading never rerolls it. Profanum Sleep does not replace this state. The
inspection tooltip adds `grounded` to a sleeping creature only when it is a
flying species whose flight is actually suppressed; sleeping ground creatures
show only `Sleeping`.

Each active surface humanoid with safe dry footing and no active fight gets
one **70% chance per night** to sleep. Undead, constructs and NPCs are excluded.
The world seed, creature ID and night determine the independent roll. This
sleep uses the same reduced AGGRO and `zzz` marker as a sleeping Wyvern.
Successful detection, damage or a combat alarm wakes the creature. There is
no spontaneous wake roll. A creature that wakes remains awake for the rest
of the night. Dawn ends nocturnal sleep. Magical Sleep and the Wyvern's
natural sleep retain their own expiry and wake rules. A sleeping humanoid
still occupies its tile and can be attacked.

---

## Mimic (chest ambush)

The **Mimic** is a tier-3, non-humanoid construct that does not enter ordinary
spawn pools or wear equipment. Before reveal, it is a regular-looking chest;
there is no visual, inspect, tooltip or minimap indication of its identity.
Its location may change while unseen (see **§45. Chests**). Revealing it
replaces the chest with a monster at exactly the same world coordinates and
shows the normal **Ambush!** effect. Mere proximity does not reveal it while
its target is invisible (including god-mode invisibility), but stepping onto
or trying to open its disguised chest still reveals it. A Fireball that hits
the chest or a Scroll of Fear whose radius reaches it also reveals the Mimic.
The revealed monster takes the triggering spell’s normal damage or Fear effect
in that same turn; ordinary immunity, tier and radius rules still apply.
Spell-triggered revelation does not grant a free adjacent ambush attack.
Physical revelation makes one immediate adjacent attack, which replaces (not
adds to) its next ordinary enemy action.

After revealing, the Mimic pursues and fights using normal hostile-monster AI
(AGGRO 4), including pathfinding around corners; it does not wander while idle.
Its immediate ambush attack replaces its next ordinary turn, even when the
Mimic is allowed to move. Behavior switches are `STATIONARY_AFTER_REVEAL`
and `ATTACK_ON_REVEAL`. It uses the normal tier-appropriate prefix rules; its
HP, ATK and DEF interpolate with Dwarven Ruins floor progress from 100% to
140% of its base stats (the Tower basement uses baseline stats), before any
prefix modifiers. It drops exactly its pre-rolled disguised chest contents
plus **15 base gold** scaled by the world's gold multiplier. The contents use
ordinary chest artifact chances and independent bonuses at generation MF 0;
later MF does not affect them. These contents are preserved when the disguise
moves or the game is saved/replayed.

---

# 21. Enemy Prefixes

Underground enemies acquire the player only along an unobstructed ray through
cave, mountain, and dwarven walls. Alerted enemies may pursue around a nearby
corner for up to two tiles; surface detection remains distance based.

Approximately **5% of normal enemy spawns** receive a prefix. Scenario-spawned
z:-1 cave enemies use the same **5%** chance. Scenario-spawned generic z:-2 cave
enemies use an increased **11%** prefix chance. Dedicated story/fort population
keeps its own spawn rules unless explicitly routed through the normal prefix
roll. Dwarven Mines use their own random non-Champion prefix chance: **0%**
on respite floor 1, then **11%**, **13.5%**, **16%** and **18.5%** on mine
floors 2–5 respectively, capped at **28%**. They do not
receive the Ruins' guaranteed Champions.

Current prefixes:

- Fierce
- Tough
- Swift
- Sturdy
- Deadly
- Brutal
- Savage
- Hardened
- Rabid
- Noisy
- Cabalist
- Champion

On the game canvas, a prefixed enemy keeps its original tier-colored letter. The
letter comes from the final word of `baseName` (or the display name for legacy
enemies without one), so multiword monster names retain the right initial after
a prefix (for example, Tough Giant Rat uses `r`). `content/rendering.json`
supplies a distinct translucent color for each prefix in a one-tile radius (3×3
square), with a two-tile radius (5×5 square) for gold Champions. The outer
Champion tiles are fainter. The tile-mode circular backing uses the same prefix
color; unprefixed monsters retain a neutral backing. The overlay is drawn below
all enemy glyphs, moves tile by tile with its owner, and does not reveal
undiscovered underground tiles or change stats, terrain, or save data.

Examples:

### Fierce

```text
ATK ×1.35
AGGRO +1
```

### Tough

```text
HP ×1.5
Max HP = HP
```

### Swift

```text
SPD ×1.5
SPD +1
```

### Sturdy

```text
DEF ×1.6
DEF +1
```

### Deadly

```text
ATK ×1.3
ATK +1
15% critical chance
```

### Brutal

```text
ATK ×1.8
ATK +1
```

### Savage

```text
ATK ×1.3
SPD ×1.3
SPD +1
AGGRO +1
```

### Hardened

```text
HP ×1.4
DEF ×1.3
DEF +1
```

### Rabid

```text
SPD ×1.8
SPD +2
DEF ×0.6
AGGRO +1
```

### Noisy

Grants the Noisy ability (see §20). Naturally noisy species already have that
ability and never roll this redundant prefix.

### Cabalist

Grants the Cabalist ability (see §20). Only humanoids can roll this prefix.
Each Cabalist begins ready to cast and tracks its own ten-turn cooldown.

### Champion

Champions inspire non-Champion allies of their own humanoid/non-humanoid type
within a two-tile radius, granting +2 ATK and +1 DEF while the Champion
remains alive, nearby, and out of retreat (see §20). A fleeing Champion loses
its visible aura and its followers lose the inspiration bonuses until it
recovers. The Champion retains its prefix stats.

```text
HP ×1.6
ATK ×1.4 +1
DEF ×1.3 +1
SPD ×1.2 +1
```

Prefix modifications use generic operations including:

```text
set
multiply
add
round
min
from
```

Only stats named by a prefix are rounded after applying it. Unrelated
fractional bonuses from humanoid equipment remain intact: for example, Swift
changes SPD without changing a Ratling's gear-derived ATK or DEF. The enemy
tooltip compares final stats against the pre-prefix snapshot, showing only
rounded differences of at least one stat point (positive or negative).

## Enemy XP

Killing an enemy grants XP based on its **final permanent combat stats** and
its inherent abilities. Monster tiers do not contribute to XP.

```text
stat XP = (max HP + 2 × ATK + 2 × DEF + 0.5 × SPD + 0.5 × GRACE) / 3
enemy XP = max(1, round(10 + stat XP + sum of distinct ability bonuses))
```

The coefficients, base reward, and flat bonuses for each monster ability are
configured in `content/monster_xp_weights.json`. ATK and DEF each have four
times the per-point XP weight of SPD or GRACE. Abilities count even when the
enemy never uses them; repeated copies of the same ability count once. Ranged
attacks have a deliberately small bonus. Blind contributes **15 flat XP** as
its own ability weight; trueSight retains its separate bonus when present.

Permanent spawn variation, prefixes, and equipment affect XP through the
resulting final stats; there is **no additional prefix multiplier**. Temporary
combat effects (such as Enrage, Charge, or Gang Power), current HP, and nearby
allies do not change the reward. The player's race and equipment XP bonuses
are applied afterward.

---

# 22. Enemy AI

Enemies have:

- aggro range
- awareness
- home position
- movement
- attack behavior
- wandering
- Temple fleeing
- pursuit/pathfinding

The default aggro range is:

```text
4
```

### Surface activity at night

Nocturnal species naturally placed during the day begin dormant. At night, a
dormant creature emerges when its tile is legal and free and lies **more than
50 Chebyshev tiles** from the player. Active nocturnal creatures withdraw
during daylight at that same distance. At **50 tiles or less** the creature
keeps its existing state, so an active monster can still fight after dawn.
A blocked creature waits for the tile to clear. Dormant creatures retain their
position, health, identity, equipment and population membership. They neither
occupy tiles nor participate in movement, traps, fights, targeting or NPC
sightings. Withdrawal gives no kill credit, XP or loot. Nighttime ambushes and
magical summons enter play immediately. Underground members of these species
remain present at any hour.

Surface flyers other than nocturnal species suspend idle travel at night,
including roaming and returning home. A flyer that has aggroed on the player
(aware or Alarmed) keeps its flight at night, including while chasing across
water or boulders. An idle grounded flyer may still defend itself with legal
ground movement. One stranded over unsuitable terrain tries one deterministic
adjacent landing step. Until it can land safely or dawn arrives, it stays in
place and retains airborne collision. It keeps its flight ability throughout.
Giant Bats fly normally at night.

Surface catch-up evaluates travel and sleep using the historical turn of each
step. On landing back on the surface, dormant and active nocturnal creatures
reconcile once using the current phase and the player's arrival coordinates.
Looking down from the tower does not change their dormancy.

**Fire ignition noise.** Lighting an abandoned campfire can be heard by
non-passive monsters within **16 Euclidean tiles** on the same floor, while a
more enclosed Dwarven Stove reaches only **4 tiles**. Hearing chance is
`min(0.95, max(0.10, 0.95 × (1 − distance/radius)²) × blind multiplier)`, with a
1.5 multiplier for Blind monsters and 1 otherwise. Listeners become Alarmed
and investigate the fireplace for 2–6 ordinary movement turns using the same
pathfinding as mining investigation. Walls do not attenuate sound but still
block movement. It creates no enemies and reveals no hidden listeners.
Refueling, cooking and resting do not repeat the ignition noise.

**Mining noise.** The atmospheric message about blows echoing through the shafts
is shown only underground, never when clearing surface boulders. The underlying
sound, hearing and investigation mechanics still apply on the surface. Each
confirmed Pickaxe strike can be heard by non-passive monsters within **25
Euclidean tiles** on the same floor. Walls do not attenuate the sound. For
distance `d`, base hearing chance is `max(0.03, 0.90 × (1 − d / 25)²)` up to the
25-tile limit; Blind monsters receive a 25% relative bonus, capped at 90%.
Hearing causes Alarmed status. Independently, 40% of successful listeners
investigate the **strike location** for a seeded random **2–6 ordinary movement
turns**, one tile per normal turn and only along legal paths. Repeated sounds
may replace that destination but do not accumulate unlimited investigation
steps. Sight and ordinary combat take precedence; sound alone does not grant
knowledge of the player's location or trigger Collective Mind. A monster trapped
behind a sealed pocket wall may respond to the sound but cannot cross the wall.
Noise-induced pursuit is visible when it actually enters view, without revealing
offscreen listeners in the log.

On the surface, standing in an enemy's aggro range triggers pursuit.
Underground, a new target still needs a clear line of sight through walls,
unless the monster is already Alarmed by noise or combat. Once a monster has
seen the player or become Alarmed, it keeps pathfinding around walls and corners
for as long as the player stays within its current effective AGGRO range, even
without line of sight. Alarmed monsters do not randomly abandon pursuit at the
outer range boundary, but can be outpaced through the SPD disengagement rule
below. Losing range ends active pursuit; the existing Alarmed status otherwise
expires under its 20-tile/level-change rules. Invisibility, Halfling forest
concealment, sanctuary, and the ordinary projectile line-of-sight rules still
apply. Merely hearing an alarm through a wall does not produce a false spotting
message.

### Reactions to player bow shots

An enemy targeted by a valid Short Bow shot reacts on its **ordinary turn**,
even if the arrow misses. A shooter with ammunition and an unobstructed line
of fire **shoots back first**, regardless of its strength or whether it can
reach the player in melee. Prison bars stop melee approach but not arrows.
Switching between a ranged attack and melee consumes a complete action
before attacking in the new mode. The switch message names only the base
weapon or projectile (bow and arrows, stones, or boulders) and the ordinary
melee weapon type; magical item identity remains concealed. If a creature
blocks its projectile, an armed shooter may sidestep to an immediately
reachable clear firing lane rather than freeze.
Normal shooting also works at the enemy's effective aggro boundary.

For bow threat, **undead, constructs and every non-humanoid are fearless**:
they do not compare their strength against the player's or retreat simply
because they are outmatched. An ordinary **humanoid** without a return shot
compares ATK, DEF, SPD and GRACE, including equipment and modifiers. Weaker
humanoids prefer retreat if safe escape exists. Stronger or equally strong
humanoids pursue if they have a traversable approach route; one unable to
reach the player also seeks escape. Fear spells, sanctuary, wounded flight,
and rare-creature abilities retain their separate rules.

Retreat is allowed only when the monster can reach safety **on its very next
step**. The chosen adjacent tile must block the player's projectile line of fire
(for example, terrain behind a wall or tree) or be **outside the equipped bow's
firing range**. It must be traversable immediately, without first opening a
door, and the monster does not step closer to the player to escape. Distant
cover and out-of-range tiles **do not count** when reaching them would require
even one exposed movement turn: the archer could keep firing while it fled. The
monster prefers immediate terrain cover over stepping outside bow range. Prison
bars never count as projectile cover. If no immediately safe retreat is
available, the humanoid normally fights or pursues when an approach route
exists. Two bounded desperation behaviors are exceptions, **not safe escapes**:

- An **unarmed or out-of-ammunition humanoid trapped without a melee route** can
  spend ordinary turns moving away, even if the intermediate squares are
  exposed. It follows a short reachable path toward bow range's edge, stopping
  at the farthest available position if its enclosure prevents full escape. It
  does not pace back toward the player or flee indefinitely across open ground.
- A **cornered thief** can risk a short sideways detour to get around a wall
  or the archer. It commits to that route instead of alternating a forward and
  backward step. If the detour fails or its limited moves are spent, it fights.
  Stolen-item escape steps still count normally.

Both detours require legal walkable tiles and are abandoned when blocked;
they use no extra actions or unseeded decisions. If the creature has no firing
lane, approach route or useful retreat, it remains trapped.

A monster may use one immediate step beyond bow range to escape a shot, but
cannot chain repeated out-of-range moves when the player follows: it then seeks
actual terrain cover or turns to pursue, including a pursuit step outside its
ordinary AGGRO range. This avoids unproductive open-field chases without a
random fleeing timeout.

A monster that reaches safety holds that position while the Short Bow stays
equipped; moving the player to regain a shot makes it seek another immediately
safe tile, or resume combat if none exists. Switching weapons or closing
to melee allows normal combat and pursuit to resume. The retreat hold and
any short desperation route are saved and restored for deterministic replay.
If a planned step becomes occupied or obstructed, the plan is discarded.
The desperation limit is reset when the player switches away from the bow.
Enemies not provoked by player arrows do not seek bow cover on their own.

Other turns inside effective AGGRO retain normal combat and pursuit. Passive
creatures do not react. Special priorities such as rare flight, Fear, sanctuary,
wounded fleeing and invisibility retain their own rules; an evasive dodge does
not grant a second reaction step. A distant-shot reaction replaces that enemy's
usual action rather than adding a free move, does not extend its AGGRO, and
does not establish a persistent chase outside it. Only the shot target reacts
this way, without additional RNG; the same steps occur in replay.

Movement occupancy is scoped to the currently active map (current z level),
including NPCs only on the surface. Creatures on different floors may share x/y
coordinates without blocking each other's paths; same-floor creatures still
block movement. The active occupancy set is rebuilt after world generation,
floor changes, save/replay restoration, and before each enemy response. This
clears any stale blocked coordinates after deaths, burrows or forced movement,
so an aware monster cannot remain stranded by a creature that is no longer
there. These reconciliations consume no RNG and need no persistent status.

Any enemy that attacks the player becomes aggroed (shown as a red border
around the enemy) in the same turn, even if the enemy's aggro range is very
low (e.g. 1) and it was already standing adjacent to the player before ever
entering the normal aggro-range check.

All explicit enemy-template aggro values were also increased by 1. Halfling
reduces effective enemy detection range by 1.

### Shooter combat decisions

Shooting is part of the normal awareness/chase lifecycle rather than a separate
AI mode. Special/forced behavior (passive monsters, invisibility handling,
Temple fleeing, etc.) remains higher priority. Once normal pursuit is valid, a
shooter with ammunition uses this order with the monster's **current effective
AGGRO**, including Alarmed and racial/world modifiers:

```text
adjacent -> normal melee
exactly on outermost AGGRO line -> normal chase, even with a clear shot
inside outer AGGRO line + shooter FOV + clear shot -> fire
inside range but blocked/no shooter FOV -> normal chase
zero ammunition -> completely normal monster behavior
```

A shooter without `trueSight` never fires at an invisible player and never
kites/backpedals. The outer-boundary chase restriction applies to ordinary
shooter turns; immediate return fire after a valid player bow shot remains a
separate, higher-priority reaction. Existing extra pursuit behavior may still
produce the same move-then-attack style sequence the normal AI already permits,
but a ranged attack itself does not grant another action.

Shooter visibility uses the deterministic sight-line geometry in `src/fov.js`;
normal AGGRO still supplies the distance boundary. A clear projectile line is an
additional, separate requirement. The same deterministic tile line is used for
collision and the visual projectile. Intermediate projectile blockers include
forest/ancient forest/ taiga, grassland trees, hills (unless the shooter stands
on a hill), walls, mountains, boulders, columns/statues, closed dwarven doors
and other solid structures. Open doors do not block shots. The attacker's own
tile and the player's target tile are not rejected merely for being forest/hill.
Living ground monsters and NPCs between attacker and target block the shot;
flying creatures do not. Blocked shots cause ordinary chase/pathfinding, with no
friendly fire and no ammunition loss.

### Forest concealment

On the surface, standing on unforaged ordinary or ancient forest gives the
player a chance to avoid an unaware, unalarmed enemy's first spotting attempt
within its normal AGGRO range.

The chance is
`min(100%, 33% + 5% × distance in tiles)`, using Chebyshev distance (so 43% at
distance 2 and 53% at distance 4). The roll uses seeded game RNG. A successful
check logs `The trees conceal you from the
<enemy>.` only if that enemy is
visible in the main view.

Halflings gain another 20 percentage points (63% at distance 2; 73% at distance
4) and may roll against Alarmed enemies that have not yet spotted them. For
other races, becoming Alarmed cancels a successful concealment immediately. 
An enemy already aware of the player cannot be concealed from, even for a Halfling.
At night on the surface, double the final probability of a new check, capped at
100%. Changing phase while standing on a tile preserves its cached result.

A successful check protects the player's current tile from that enemy's further
spotting checks, including after the enemy wanders or moves closer. Moving the
player to another forest tile permits a new check; waiting or an enemy's
movement does not. Moving out of the forest or foraging the tile ends this
concealment immediately. An enemy leaving and returning to range cannot force
another roll while the player stays on the same tile. At adjacent distance, the
enemy spots or attacks normally. Newly spawned forest ambushers begin aware, so
neither race can conceal from them. Forest concealment does not shorten AGGRO
range. Successful per-enemy concealment coordinates are saved and restored in
replay starting states so loading does not reroll a stationary player's cover.
The character tooltip reports actual per-enemy successful concealment and the
hide probability against the nearest visible hostile monster. Probability is for
a new check, not a reroll of cached cover. Tooltip rendering never consumes RNG.
An active **Forest Cover** badge appears in the status strip while standing on
unforaged forest. The same badge reads **Concealed** when at least one visible
hostile enemy currently has a successful concealment check against the player,
with details identifying those enemies. Standing in forest alone does not imply
successful concealment; when no visible hostile remains concealed, the badge
returns to **Forest Cover**. Neither display triggers a new spotting roll.

**Forestwalker** adds 10 percentage points to the ordinary forest spotting
chance and preserves successful per-enemy cover across one consecutive open
tile (no fresh forest roll on open terrain). A second open tile, firelight,
removal of the trinket or a map transition ends that extension. Halflings and
races immune to forest ambushes can prepare a guaranteed dodge on a successful
forest concealment check, with a shared 30-turn cooldown. It survives the first
open tile, is consumed by the next direct melee or projectile attack and uses
the ordinary dodge reward hooks (including Windwalker). The cooldown is not
reset by dropping the trinket or by expending the dodge.

**Unseen** activates before enemy responses after a stationary, noncombat turn
in or adjacent to cover (unforaged woodland, a tree, a wall or large rock).
It works above and below ground. While active, movement along cover or up to
two consecutive tiles away from cover preserves the same per-observer result,
including failed checks. Cover renews the open-tile allowance; a third open
tile, combat, firelight, removal or a map transition ends the episode. Halfling
and distance bonuses and the ordinary awareness/adjacency restrictions apply.
If both powers are active, the initial forest check includes Forestwalker's
bonus, but losing Forestwalker cover does not discard Unseen. True Sight and
Blind bypass artifact concealment. The observer cache and remaining cover and
dodge state are serialized; UI reads them without making spotting rolls.

**One with the Wild** stops ordinary living non-humanoid enemies (including
prefixed and champion beasts) from pursuing or attacking a player standing in
forest or ancient forest, even when the beast is outside the woods. The truce
clears awareness, alarms and pending attacks; beasts can still wander, flee
or retreat from sacred ground. Ultra-rare and adaptive encounters, and beasts
agitated by the Forest Spirit, are exempt. Attacking any living beast while
either party is in forest breaks the truce for 1,000 world turns, even on a miss
or an immune hit. Melee, ranged, Fireball and secondary artifact damage share
the same aggression hook. Re-equipping does not reset the character cooldown. The carried power also
prevents random forest ambushes by living non-humanoids, even while the
truce is broken; humanoid ambushes are unaffected.

### Alarmed

When the player lands a hit on a monster, the struck monster becomes Alarmed
silently, along with each *other* living, nonpassive monster on the same map
within 5 tiles of the struck monster. This uses Chebyshev distance (diagonal
squares count as one), measured from the monster that was hit, not from the
player. A miss or evade does not trigger the status. Sound needs no line of
sight; a glancing hit, including zero damage, still counts as a hit. Monsters
also become Alarmed silently the first time they spot the player, including when
they wander into detection range or first attack from an adjacent tile. Passive
AGGRO 0 enemies remain unaffected. The map shows **!** only while an Alarmed
creature is not actively tracking the player.

Alarmed temporarily adds 2 to the monster's effective AGGRO range without
changing its saved base AGGRO. Alarmed monsters may pursue around sight-blocking
corners while in range, but they still respect invisibility, concealment,
sanctuary, and terrain/pathfinding rules. A patrol guard also abandons its route
while aware or Alarmed and approaches the player anywhere within the 20-tile
alarm range (or its larger effective AGGRO range), instead of walking past the
fight. A bystander newly Alarmed by the sound
of a hit logs `<name> is alarmed by the sounds of the battle.` only when visible
in the main view at activation. The struck monster and a monster that first
spots the player do not log a separate Alarmed message. Monsters obscured by
underground field of view or outside the viewport still become Alarmed silently;
revealing them later does not produce a delayed message. More hits do not stack
the bonus or repeat the line during the same activation. The tooltip shows a red
`Alarmed (AGGRO +2)` label and the glyph has a white `!` in its top right
corner. If a monster also has a victory skull, the `!` shifts left so both
remain visible.

Alarmed ends when the player changes z level or map identity, or when the
monster is more than 20 tiles from the player (Chebyshev distance). It can
activate again after ending. The hit radius and clear distance are configured as
`combat.alarmTriggerRange` (5) and `combat.alarmClearRange` (20) in
`content/enemy_config.json`. Save version 16 introduced each enemy's temporary
Alarmed state and its originating level; older schema versions are rejected.
Both alarm ranges have explicit runtime bindings initialized by `loadContent()`
before gameplay starts; a missing binding prevents content loading in strict
mode.

An already-aware **non-Alarmed** enemy standing on the outermost tile of its
effective aggro range has a 30% chance per turn to give up the chase. That outer
ring is drawn with a more transparent red than the rest of the aggro overlay.
On desktop, overlapping ranges use one tint per tile, with attack range taking
priority over the inner chase area and outer edge.

Already-aware enemies, **including those Alarmed by ordinary pursuit**, can lose
interest in a chase only immediately after the player **actually changes X/Y by
walking**. Attacking, killing another enemy, using items, waiting, failed
movement and other non-movement turns never trigger either disengagement roll.
For the speed-based roll, the player must have higher effective SPD and be
**more than one tile away**. The chance is 5 percentage points per SPD
advantage, capped at 50%. A successful roll ends that pursuit action and clears
its ordinary awareness and Alarmed status; if the player stays nearby and
visible, the creature may spot them again on a later turn. Permanent Collective
Mind alerts are an exception: speed can delay their next chase step but cannot
erase the shared alert. A successful dodge immediately before that roll changes
only the log text, not the chance or normal turn behavior. Other losses of
interest retain `The <enemy> loses interest in the chase.` The separate 30%
outer-AGGRO check above remains unchanged and is evaluated first.

Shooting a bow does not count as player movement, whether the shot hits or
misses; no monster can roll for speed-based or outer-range disengagement in
response to that action. Both rolls instead use the movement context already
available to enemy turns, without additional persistent state or RNG draws
on non-movement turns.

Enemy pathfinding uses breadth-first search and can route around obstacles and
other enemies within a detour limit. Synchronous searches index stove, barrel and workshop blockers
once rather than rescanning every ground item and decoration for every tile. The index is
discarded after the search; terrain, doors and actor occupancy remain live. This
preserves route tie-breaking, monster counts, turn order and seeded RNG, and
adds no saved state. During a surface turn, equivalent movement profiles share
terrain passability results. Flying, swimming, ethereal movement, sleeping and
door-opening capabilities remain distinct; sanctuary restrictions, stove
positions and actor occupancy are still checked for the current search. These
derived results are discarded after the turn, including interrupted turns.

Both chase modifiers use effective SPD (including terrain, equipment, potions,
status effects and monster speed bonuses) and the same formula:

```text
speedChance = min(50%, max(0, fasterSPD - slowerSPD) × 5%)
```

| Effective SPD advantage | 0 or less | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10+ |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Chance | 0% | 5% | 10% | 15% | 20% | 25% | 30% | 35% | 40% | 45% | 50% |

For **extra pursuit**, `fasterSPD` is the enemy's SPD and `slowerSPD` is
the player's SPD. A successful roll permits at most one additional movement
step or an attack after closing to melee range; it does not grant a second
spell, haste, rush, or ranged attack roll. Adjacent enemies use their normal
single melee action. The faster-pursuer log appears only while that monster
is visible on the player's main screen; an unseen enemy still takes its earned
extra action silently. For **losing interest**, the advantage runs in the
opposite direction (player minus enemy), but adjacent enemies cannot
disengage due to speed. The roll occurs before rushes, leaps and extra pursuit
movement but after spells and defensive responses. Neither
modifier consumes RNG when its chance is zero; the remaining eligible rolls
use seeded RNG as usual.

Idle enemies can wander.

Enemy templates may define `wander` individually:

| `wander` | Idle behavior |
|---|---|
| `"homeReanchored"` | Randomly wanders using the existing global leash/radius. If a chase carries it beyond the leash, its post-chase position becomes the new home anchor, preserving the original wandering behavior. |
| `"homeReturn"` | Randomly wanders within its home radius, but keeps its original home anchor. If a chase carries it beyond that radius, idle behavior actively paths it back toward home until it is inside the leash again. |
| `"roam"` | Uses the normal random-wander chance but ignores the home leash, so it may gradually travel anywhere its terrain movement allows. |
| `"far"` | On the surface, picks a reachable random walkable tile on the opposite side of the map. Each idle turn has a **40% chance to stay**, **20% chance to move one open tile in a random direction other than the previous tile**, and **40% chance to take one step along the path to its destination**. An obstructed chosen move may still leave it in place. It is not limited by the player's 20-tile wander activation radius. When it reaches the village Temple's **20-tile Chebyshev avoidance radius**, it drops any cross-village destination and retargets toward an edge on its current side of the Temple; while inside that radius, random steps and cached path steps may not move closer to the Temple, so `far` travelers turn away instead of crossing the village. The destination remains fixed after random detours and until reached or invalidated; a detour rejoins the cached path when possible or rebuilds it on the next destination step. Normal aggro, attacks, pursuit, Temple fleeing, and invisible-attack reactions still take priority over travel. |
| `false` | Never performs idle wandering. |

Idle wandering avoids dwarven spike and hidden arrow-pressure triggers for
grounded, corporeal monsters; flying and ethereal creatures can cross those
triggers without activating them. All creatures avoid crusher activation plates.
This applies to random roaming, paths back home, and idle movement on adjacent
levels using that level's terrain. If no safe idle step exists, the monster
waits. **Active pursuit and forced movement can still carry creatures into
traps**, allowing players to lure enemies into hazards. Avoidance is a pathing
rule only; it does not affect trap damage or consume additional RNG.

A template value overrides the old global setting. Enemies without an explicit
`wander` property retain the old global behavior as a compatibility fallback:
`wandering.enabled: false` means no wandering; otherwise `wandering.leash:
true`
resolves to `"homeReanchored"` and `false` resolves to `"roam"`. Legacy
saves/templates containing `"home"` are treated as `"homeReanchored"`. When a
monster with `"far"` is spawned underground, its instance uses `"roam"` instead;
the surface template remains unchanged. Loading a current-schema underground
`"far"` instance also converts it to `"roam"` through the shared
`enemyWanderForLevel()` helper in the Enemy AI wandering section. A surface
traveler's previous tile is saved so its random branch cannot immediately
reverse after loading; destination coordinates and the remaining cached route
are saved too. The route is gameplay state: rebuilding it after a load can
choose a different path around other creatures, changing future movement and
track creation even when RNG consumption initially matches. Save/load and replay
restore the exact remaining route; normal blocked-step checks still rebuild it
when required.

Home-style enemies may also define `homeRadius` per template or per spawned
enemy. If omitted, the global `wandering.radius` is used, currently **1 tile**.
This override applies to both `"homeReanchored"` and `"homeReturn"`.

Enemy template wandering properties are resolved from the loaded
`content/enemy_templates.json` registry when an enemy instance is created, so
normal, cave, special, and ambush spawn paths inherit the species' current
`wander` / `homeRadius` values unless that individual spawn explicitly overrides
them.

Idle monsters on a level **one elevation above or below** the player's level
also wander when within the ordinary **20-tile horizontal/vertical activation
radius**. They use their own floor's terrain, occupancy, abilities and home
leashes, but cannot acquire, pursue or attack the player across floors.
Wandering outcomes use seeded gameplay RNG and persist through normal enemy
positions; the surface creatures already simulated beneath the tower are not
given a duplicate wandering opportunity. Occupancy is built once per visited
floor during this pass and updated after each actor moves. Shared tiles retain
their other occupants, and NPCs continue to block surface movement. These
indexes are temporary and do not change trap avoidance, actor order or RNG.

On returning to the surface, every living `"homeReanchored"` surface monster
resets its home coordinates and home terrain to its current tile, including
those still within their previous home radius or dormant during daylight.
This does not move monsters or consume RNG and applies to ordinary and batched
surface synchronization, including replay. `"homeReturn"`, `"roam"`, `"far"`
and underground monsters keep their existing anchors and behavior. The
refreshed anchors use the existing save fields.

Surface monsters with `"far"` wandering remain active while the player explores
underground or the tower. The game saves the global turn count on leaving the
surface and, on returning, advances those travelers through **at most the most
recent N elapsed gameplay turns**: N is **2,000 × world-size multiplier**.
The multipliers are XS 0.5 (1,000 turns), S 0.7 (1,400), M 0.9 (1,800), L 1
(2,000), XL 1.25 (2,500), XXL 1.5 (3,000). Earlier elapsed turns are skipped,
not simulated or reimbursed later; this prevents long returns from stalling the
browser. The simulation uses their normal **40% stay / 20% random step / 40%
destination step** decisions, terrain and occupancy restrictions, and seeded
RNG. Their positions and routes therefore continue to change even during long
expeditions; they do not also receive ordinary nearby off-floor wandering turns.
Tracks left on the surface during catch-up already have the appropriate elapsed
age, and expired tracks are discarded. Other monsters retain their existing
limited adjacent-level behavior; the catch-up does not simulate their combat or
aggro. The departure turn is saved and restored so saving inside a dungeon and
returning later has the same deterministic result. Catch-up reuses
terrain-compatible destination lists for beasts with matching movement abilities
and sanctuary restrictions. Each request filters current occupancy and the
traveler's position while preserving candidate order and RNG. Humanoids retain
live scans because they can open doors. These caches exist only for one catch-up
operation; only turns beyond the world-size cap are skipped. Long returns to the
surface show a synchronization title, a separate progress line and, once the
global turn count is at least **1000**, a "Did you know?" trivia line chosen
from `TRIVIA.md`, and let the browser paint between batches of travelers. The
same trivia line is logged to the message log as `Did you know? <line>`; below
1000 turns neither the overlay trivia nor its log entry appears. The trivia
choice is presentation-only and consumes no gameplay RNG. Movement and other
input remain blocked until the capped catch-up turns finish, including returns
by Homecoming or resurrection. The inspection action returns that completion
to its caller and closes its replay RNG scope only after synchronization
finishes. Batch timing only controls presentation: traveler order, RNG, tracks
and final positions match uninterrupted simulation. Replay resolves the same
work within the returning action. Pathfinding reuses temporary search storage
without adding saved state.

Invisibility prevents ordinary detection, pursuit, and attacks. A surviving
enemy hit by an invisible player reacts once instead of wandering on that turn
(section 47). A missed attack causes no reaction, and the enemy can
take its normal idle action; no awareness or chase persists.

Current global wandering settings:

```text
Enabled/default fallback: yes
Chance per turn for homeReanchored/homeReturn/roam: 30%
Far idle turn: 40% stay / 20% random open step except previous tile / 40% destination step
Far village/Temple avoidance radius: 20 tiles (Chebyshev; surface `far` travelers only)
Leash: yes
Default home radius: 1 tile (overridable per enemy/template with `homeRadius`)
Active range for home/roam: 20 tiles from the player (Chebyshev distance)
```

NPC wandering uses the existing global settings, but runs only while the
player is on the surface.

`"homeReanchored"`, `"homeReturn"`, and `"roam"` wandering are limited to
enemies/NPCs within the active range of the player, not to what the camera
viewport happens to be showing. `"far"` is the deliberate exception and remains
active anywhere on the current map. This remains replay-safe because eligibility
depends only on game state, never viewport dimensions. Far-wander target
selection and pathing use the seeded game RNG; the chosen target coordinates are
persisted in saves/replay snapshots so loading does not silently choose a
different destination. The village-avoidance radius is configured by
`content/enemy_config.json -> wandering.farVillageAvoidRadius`; it defaults to
20 if omitted.

Far-wandering surface monsters use a deterministic, goal-directed shortest-path
search during ordinary turns and surface catch-up. Each search checks live
occupancy, terrain, the player tile and village avoidance. If an unreachable
target exhausts the search, its predecessor tree also answers subsequent
unoccupied targets. Equivalent shortest paths use a stable tie break.
Home-return paths use breadth-first search. Search scratch data is temporary,
and route calculation uses no random rolls.

The fixed 20-tile radius replaced the old "is this enemy on screen" check,
which depended on the live canvas viewport (window size, sidebar
collapsed/expanded, desktop vs mobile). That made the number of `chance()` /
`rng()` calls per turn depend on the player's window and could desync Replay
System (section 83).

---

# 23. Temple Enemy Behavior

The surface Temple sanctuary protects the player and bars approaching monsters
within **10 tiles Chebyshev distance** of `spawnPoint`, **including tile 10**.
Monsters already inside retreat outward up to two steps per game turn,
regardless of visibility, sleeping, theft, ranged attacks or aggression; blocked
retreating monsters wait rather than fighting or teleporting. Monsters outside
cannot enter sanctuary tiles during pursuit, wandering, far-path travel or a
charge. A player inside sanctuary is treated as undetectable by all monsters,
even those with true sight: enemies abandon pursuit and use their ordinary idle
behavior instead. Roaming monsters continue wandering, `far` travelers continue
their journeys, and `homeReturn` monsters try to return to their original home
(using their normal wandering chance and radius). A home inside sanctuary or
adjacent to the protected player remains unreachable until protection ends.

An outside monster already adjacent to a protected player withdraws one step
when possible; idle movement cannot approach to an adjacent tile again, keeping
**at least two tiles of separation** without freezing unrelated wandering.
The existing visible **"retreats from the sacred ground"** message appears once
when a monster begins withdrawing, whether it was already inside or was
adjacent just outside the boundary; ordinary wandering is not logged as retreat.
Boxed-in enemies cannot attack across the boundary.

Neither melee/ranged attacks nor charge/pull abilities may hit a protected
player. Players also cannot melee-attack from sanctuary: to engage an enemy
outside, they must leave its boundary. Such a blocked player attack does not
consume a turn. All sanctuary decisions are part of deterministic turn rules,
not presentation timing.

Forest ambushes neither roll for players standing at distance 10 or less nor
spawn inside that distance from an adjacent unprotected forest tile. Underground
levels have no sanctuary. The separate 20-tile far-wandering village avoidance
rule is unchanged.

---

# 24. Combat

Moving into an adjacent enemy makes one melee attack. Auto-fight repeats that
same melee action against one adjacent, visible creature, including passive monsters. 
It never approaches, chases or switches targets, and each attack gives the world its
normal turn. It stops strictly below **20% max HP**, using the same threshold
as the blinking health bar. Another hostile creature interrupts when it newly
acquires the player's aggression while inside the player's current FOV, or
when it directly targets the player. Aggro acquired outside the FOV never
interrupts from off-screen, so the automation does not reveal a hidden
approach; an enemy that then enters the FOV during the fight interrupts
normally. A creature that simply comes into view or passes nearby without
targeting the player does not interrupt. Damage, poison, roots and misses do not
interrupt by themselves. The sequence also ends if the target is defeated or
unavailable, the player is displaced, or Frenzy takes over target selection.
Berserk allows auto-fight while attacks still follow the selected target.
Manual melee remains available at low HP.

An auto-fight swing uses ordinary combat rules, including follow-up strikes,
enemy abilities, and passive artifact effects. At the end of the player’s
attack, the enemy presentation waits at least **180 ms** before showing its
response. The HP bar follows the displayed hit. Auto-fight waits at least
**240 ms** after the exchange’s presentation before submitting its next swing.
Enemy actions and RNG resolve without waiting for either delay.

Attack range:

```text
1 tile
```

The enemy inspect tooltip displays the player's calculated
chance to hit that enemy, using the same miss-chance formula as combat
(`1 - missChance(playerSPD, enemySPD)`).

Combat includes:

- miss chance
- damage mitigation
- evasion
- armor glancing
- player and enemy critical hits
- possible extra attacks (weapon vs weapon grace checks)

Monster ranged attacks reuse the same mitigation, glancing and critical systems,
with the shooter-specific fixed projectile ATK and doubled dodge chance
documented in §20. They do not run melee GRACE timing or melee lunge/contact
behavior. Projectile animation is presentation-only: dodge, critical/glancing,
damage, HP and ammunition are resolved first from deterministic gameplay state,
then the visual effect is queued. Monster melee lunges, arrows and magical
projectiles (including Lich Death Bolt) play **in attack order**, without visual
overlap between attacks. Player and monster melee lunges last **132 ms** (40%
faster than the former 220 ms); this is only presentation timing. A dodged
ranged attack starts pushing the player's sprite backward shortly **before the
projectile arrives**, then returns it to its unchanged tile. Movement and
turn-taking input wait for the ordered attacks and dodge recoil to finish;
visual delays never affect RNG, combat, replay or saved positions. The
clear-shot check still uses the deterministic tile trace, but the queued
projectile is drawn along the direct straight line from shooter center to target
center rather than visibly stepping through each traced grid cell. Visual frame
timing is clamped to the projectile effect lifetime, so a late-queued effect
cannot interrupt input or combat resolution. The projectile uses a readable
glyph in both tile-image and ASCII rendering modes. Floating combat labels
remain visible for **850 ms** and are separated by their actual screen
positions, including when two nearby monsters stand on different rows. Their
visual placement consumes no gameplay RNG and does not delay combat resolution.

---

# 25. Miss Chance

Base miss formula:

```text
0.15 + (defender SPD - attacker SPD) × 0.02
```

The result is clamped to:

```text
0%–100%
```

Therefore:

- equal speed → 15% miss chance
- faster attacker → lower miss chance
- slower attacker → higher miss chance

Player One-Handed proficiency subtracts up to **5 percentage points** from
melee miss chance when a one-handed weapon is equipped. It does not bypass
the minimum miss chance against invisible enemies. Marksmanship separately
reduces the bow's doubled ranged miss multiplier and adds arrow damage (see §5
and §33).

---

# 26. Damage

Damage mitigation is simply the defender's DEF reducing the attacker's ATK.
It is not a separate hit/miss roll and it is not the same thing as evasion.

The damage calculation first produces a mitigated attack value:

```text
mitigatedAtk = ATK × 10 / (10 + max(0, DEF))
```

Equivalently, the fraction of ATK that survives DEF is:

```text
10 / (10 + DEF)
```

Examples:

|                 DEF | ATK retained before damage variance |
|--------------------:|------------------------------------:|
|                   0 |                                100% |
|            1 (robe) |                              90.91% |
|            2 (cape) |                              83.33% |
| 5 (cloak + buckler) |                              66.67% |
|    10 (brass armor) |                                 50% |
|  17 (ancient armor) |                              37.04% |

Final damage is then:

```text
lowerSpread = max(1, mitigatedAtk × 0.45)
upperSpread = max(2, mitigatedAtk × 0.35)
variance = triangular(-lowerSpread, peak = 0, +upperSpread)
finalDamage = max(1, round(mitigatedAtk + variance))
```

The player's Two-Handed proficiency reduces enemy effective DEF by up to
**25%** before this melee mitigation calculation. Above skill 50, a landed
two-handed melee hit also deals a rising percentage of its final damage to
every other enemy adjacent to the player; this splash uses each target's
remaining HP directly rather than repeating mitigation (§5). Bow shots and bare fists
do not gain either Two-Handed benefit.

The continuous triangular distribution peaks at zero adjustment: outcomes near
mitigated ATK are more likely than extremes. Every damage roll consumes exactly
one seeded RNG draw through the inverse CDF, independently of animations.

The minimum spread of -1/+2 prevents very weak attacks from becoming fixed
damage. Both proportional spreads apply above mitigated ATK 5.72, giving
continuous bounds of 0.55×–1.35×. Before rounding, the asymmetric mean is
`mitigatedAtk + (upperSpread - lowerSpread) / 3`, or 0.9667× for strong attacks.
The upper bound is exclusive for ordinary rolls; a forced maximum can reach it.

| Mitigated ATK | Lower/upper spread | Rounded ordinary damage range |
|---|---|---|
| 2 | -1 / +2 | 1–4 |
| 3.33 | -1.5 / +2 | 2–5 |
| 10 | -4.5 / +3.5 | 6–13 |
| 50 | -22.5 / +17.5 | 28–67 |

### Weapon damage types

Player attacks with equipped melee weapons and bow shots have hidden type-specific
effects. They are excluded from equipment descriptions and reference damage
previews. The beast category follows the living, non-humanoid classification.

- **Blunt:** 15% effective ATK bonus against undead and constructs; 25% effective
  ATK bonus when breaching doors.
- **Slashing:** 15% effective ATK bonus against beasts.
- **Piercing (including arrows):** Against actively flying enemies, 10 percentage
  points less ordinary miss chance and two-thirds of their usual evasion chance.

On a non-glancing piercing hit, a 20% roll ignores 25% of remaining effective
positive DEF, after other defense reductions. Each arrow in a focused pair rolls
separately. The existing invisibility miss floor and armor-glancing rules remain.

On a damaging, non-glancing hit against a surviving, non-immune enemy:

- Blunt weapons have a 5% chance to stun. Stun prevents the next enemy action,
  including its prepared ability, and blocks evasion and unseen-hit reactions
  until that action is skipped. It does not stack.
- Slashing weapons have a 5% chance to cause bleeding on living enemies. Bleeding
  uses the ordinary venom damage budget, tick size, delay, floor pause, immunity
  pause and player kill credit. Reapplication refreshes the budget. It is
  independent of poison, so both can affect the same creature at once.

Bare fists and melee strikes with a bow do not receive weapon type affinities.
Both statuses persist across saves and replay initialization. The actual status
is visible, but its hidden proc chance is not displayed.

The shared rule applies to player melee, enemy melee and fixed-ATK ranged shots.
Charge/Enrage affect ATK before this roll; critical and armor-glancing rules
then modify the rolled damage. The base minimum is 1; a later glancing hit may
still reduce it to zero under the existing armor rules.

### Example: Goblin

The Goblin template is:

```json
{
  "name": "Goblin",
  "hp": 20,
  "atk": 4,
  "def": 2
}
```

Suppose a Goblin with **ATK 4** attacks a defender with **DEF 2**.

```text
mitigatedAtk = 4 × 10 / (10 + 2)
             = 40 / 12
             = 3.333...
```

Before the final random variance and rounding, the attack therefore deals about
**3.33 damage**. The -1.5/+2 spread produces 2–5 rounded damage,
with a triangular peak near the mitigated value and a minimum final damage of 1.

The same DEF calculation applies when the player attacks a Goblin: a player
with ATK 4 hitting a Goblin with DEF 2 starts from the same `3.333...`
mitigated value.

This example isolates the damage formula. Actual spawned enemies can differ
from template stats because enemy stats receive spawn variance and humanoids
can also gain equipment bonuses.

When player wearing a brass armor is hit: An enemy with 4 ATK has a mitigated
ATK of 2 against brass armor. Damage then applies the triangular -1/+2 spread,
so 4 ATK can deal 1–4 damage, with 2 damage occurring about 54.17% of the time.
With 10 DEF, an enemy needs 6 ATK or more to guarantee at least 2 ordinary
damage before glancing effects.

---

# 27. Armor Glancing

If the defender has armor, a speed-based check can produce a glancing hit.

Glancing damage:

```text
floor(damage / 3)
```

This applies to attacks against armored enemies and attacks against an armored
player, including any equipped armor artifact.

---

# 28. Critical Hits

Every successful player or monster attack has a chance to become a critical hit.

Current chances:

```text
Player: 5% normally; 25% when invisible against a non-Alarmed enemy without trueSight or blind
Normal monster: 5%
Fierce monster: 10%
Deadly monster: 15%
```

`content/enemy_config.json` stores the three combat chances as
`baseCriticalHitChance`, `fierceCriticalHitChance`, and `criticalHitChance`
(the last remains the Deadly-specialist chance).

The invisibility bonus is **+20 percentage points**, assessed before the hit
alarms the target. Enemies with `trueSight` or `blind` are immune. After Alarmed
resets, an invisible attacker can gain the bonus again. Misses and glancing
blows retain their usual rules; successful criticals use the existing feedback.

Critical damage:

```text
damage × 2
```

The critical roll happens after the attack connects and after the normal damage
roll. Critical hits and armor glancing are mutually exclusive: if the armor
glance check succeeds, that hit cannot become critical. The crit RNG roll is
still consumed on the connected hit so the combat path keeps a stable seeded
RNG/replay call pattern. Critical rolls use the game's seeded `chance()`/`rng()`
path.

Fierce enemies therefore crit twice as often as ordinary monsters, while Deadly
enemies remain the strongest critical-hit specialists.

---

# 29. Weapon Timing / Grace

Weapons have a `GRACE` value.

Base combat delay:

```text
6 / GRACE
```

Higher weapon or natural GRACE means lower base combat delay. Reciprocal scaling
gives high GRACE diminishing returns without making any GRACE point useless.

Player bonus GRACE acts as an affinity for graceful weapons rather than being
added directly to weapon GRACE. The bonus is the sum of racial GRACE, level
GRACE and the One-Handed proficiency bonus when a one-handed melee weapon is
equipped:

```text
level GRACE = floor(level / 5)
one-handed GRACE = +1 at One-Handed 51–75, +2 at 76–99, +3 at 100 (else 0)
player bonus GRACE = racial GRACE + level GRACE + one-handed GRACE
gear GRACE penalty = 1 for a non-Buckler shield + armor.gracePenalty (if any)
temporary GRACE penalty = 3 while Stone Skin + 2 while Berserk
weapon affinity = min(1, weapon GRACE / 5)²
effective combat GRACE = max(1, weapon GRACE
  + player bonus GRACE × weapon affinity
  - gear GRACE penalty - temporary GRACE penalty)
player delay = 6 / effective combat GRACE
```

This makes racial, level and One-Handed GRACE provide a small relative speed
benefit with slow weapons and progressively greater benefits with graceful
weapons. A GRACE-5 or faster weapon receives the entire character bonus.
Affinity uses the weapon's inherent GRACE; armor, shields and statuses subtract
**once** from effective combat GRACE rather than also weakening affinity.

The character sheet shows **character GRACE** (racial + level + One-Handed bonus),
**weapon GRACE**, the **applied GRACE bonus** (character bonus multiplied by
weapon affinity), total **GRACE penalties**, and **effective GRACE** (rounded
to one decimal). Effective GRACE is the only player value used to calculate
attack delay and extra-attack checks. Without a weapon, effective GRACE is
shown as `—` and player GRACE cannot trigger extra attacks. A level-8 Elf
with no One-Handed bonus has +3 character GRACE: with a GRACE-4 Scimitar, 64%
affinity applies +1.9 bonus GRACE. With −2 gear penalties, effective GRACE is
`4 + 3 × 0.64 − 2 = 3.92` (displayed **3.9**) and delay is about **1.53**,
versus an unarmed Skeleton's GRACE 3 and delay 2.

Combat timing floors effective GRACE at 1, so heavy gear does not disable an
armed player's extra-attack checks. Bucklers and armors without `gracePenalty`
leave GRACE unchanged. Humanoid enemies with a non-Buckler shield or selected
armor also lose 1 from natural GRACE in combat timing (floored at 1); enemy
weapons still override natural GRACE and have no gear penalty because an enemy
carries one equipment item.

For an Elf with **+2 racial GRACE**, no level GRACE and no penalties:

| Weapon GRACE | Normal delay | Elf effective GRACE | Elf delay | Rate increase |
|---:|---:|---:|---:|---:|
| 1 | 6.00 | 1.08 | 5.56 | 8% |
| 2 | 3.00 | 2.32 | 2.59 | 16% |
| 3 | 2.00 | 3.72 | 1.61 | 24% |
| 4 | 1.50 | 5.28 | 1.14 | 32% |
| 5 | 1.20 | 7.00 | 0.86 | 40% |

The player must wield a weapon to take part in a grace check. Every enemy has
natural GRACE and can take part while unarmed; if the enemy wields a weapon, the
weapon's GRACE overrides its natural GRACE.

If both combatants have a valid combat delay and the attacker has lower delay,
an extra attack can occur.

Chance:

```text
(defender delay - attacker delay) × 10%
```

This can apply in either direction:

- player attacking enemy
- enemy attacking player

---

# 30. Reserved (no separate rule)

No gameplay rule is missing here; the numbering gap is reserved to preserve
existing section numbers and links.

---

# 31. Death

Normal death is **not permadeath**; the optional mode below deliberately changes
that behavior.

An optional **Permadeath** checkbox is available on the race-selection screen.
When selected, the character tooltip displays “Permadeath”. On death, the
current character leaves a persistent dead body at the death position instead
of returning to the Temple. The world, enemies, ground objects, and generated
maps remain intact; after the death fade a new character can be selected in
the same world with fresh level, equipment, inventory, HP, gold, and other
character stats.

The body inscription reads `Here lies <name>, killed by <enemy>`. Environmental
deaths (for example freezing or poisonous mushrooms) use `???` as the killer.
Bodies are rendered on the map with a skull glyph and remain on the level where
the death occurred (surface or underground). Walking onto a body does not loot
it; the forage/loot action retrieves its contents. Its tooltip reads only
`dead <race>` when inspected on the map, while standing on it displays the
memorial inscription and `Pay respects or retrieve what is left.` After looting,
the corpse skull is rendered gray. The body can be looted once for 10% of the
dead character’s carried gold and one randomly selected item from the
highest-tier equipped weapon, shield, or armor. The corpse's selected item is
excluded from the killer's loot. If the killer is a humanoid and an equipped
weapon remains, it takes that weapon when unarmed, or replaces its equipment
only when the weapon has a strictly higher weighted inventory score
(`equipmentSortValues().sum`). Equal scores keep the existing equipment
regardless of tier; replaced equipment is discarded, not dropped. Nonhumanoids
take nothing. Bodies are saved as world ground objects, so this state survives
save/load.

## Permadeath corpse loot

**Killer equipment selection and ties.** Monsters have one equipment slot, not
separate weapon, shield, and armor slots. The killer considers only the dead
player's equipped weapon (bows require an assigned arrow-shooter role): it does
not compare matching armor slots or randomly choose among the player's three
equipment types. Corpse selection happens first. If the weapon was reserved for
the corpse, the killer takes nothing; otherwise, the weapon is compared with
whatever the killer currently has, including armor or a shield. A winning weapon
replaces that item entirely.

A **tie** means equal weighted scores, even if names, tiers, or individual
bonuses differ. The killer keeps its existing item on a tie. This comparison
uses only `equipmentSortValues().sum`, not the inventory sort's subsequent
tier and primary-stat tiebreakers.

The score is **3 times the primary stat, plus weighted secondary bonuses**. For
monster equipment comparison, the primary stat is melee ATK for weapons and DEF
for armor/shields, including a modifier to that primary stat. Player bow scoring
is separate; monsters retain their existing gear and fixed projectile rules.
Weapons also count their built-in GRACE. A secondary modifier contributes its
amount, except HP contributes one third, XP contributes
`Math.round(xpBonus / 3)`, and GRACE modifiers count only for weapons.

These illustrative stat combinations assume the player's weapon was **not**
reserved for the corpse. Unlisted bonuses, including weapon GRACE, are zero.
They illustrate the selection score, not a claim that the winner is better in
every combat situation.

| Enemy's current item           |        Current score | Player's available weapon |     Weapon score | Winner and outcome                                  |
|--------------------------------|---------------------:|---------------------------|-----------------:|-----------------------------------------------------|
| Armor: DEF 4                   |         `3 * 4 = 12` | ATK 5                     |     `3 * 5 = 15` | Weapon; armor discarded                             |
| Armor: DEF 5                   |         `3 * 5 = 15` | ATK 4, GRACE 1            | `3 * 4 + 1 = 13` | Armor retained                                      |
| Shield: DEF 3                  |          `3 * 3 = 9` | ATK 3                     |      `3 * 3 = 9` | Tie; shield retained, even if weapon tier is higher |
| Shield: DEF 3, SPD modifier +2 |     `3 * 3 + 2 = 11` | ATK 3, GRACE 3            | `3 * 3 + 3 = 12` | Weapon; shield discarded                            |
| Armor: DEF 4, HP modifier +9   | `3 * 4 + 9 / 3 = 15` | ATK 5                     |     `3 * 5 = 15` | Tie; armor retained despite different stats         |
| Shield: DEF 2, DEF modifier +2 |   `3 * (2 + 2) = 12` | ATK 3, SPD modifier +2    | `3 * 3 + 2 = 11` | Shield retained                                     |

## Non-permadeath

When HP reaches zero in normal mode:

- death counter increases
- one random unequipped backpack item is dropped at the death position, if one
  is available. When the selected item is a stack of Arrows of size `N > 1`,
  the seeded gameplay RNG rolls `randInt(1, floor(N / 2))` dropped units and
  removes that many from the stack; the remainder stays. Every other stack
  still loses one unit. Remains appear only after the Temple teleport. The
  death message shows the count as `K × Arrows` when more than one arrow is
  dropped
- a distinct `playerremains` ground object holds that item and uses the
  skeletal-remains glyph without becoming a `skeleton` or permadeath `deadbody`
- the forage/loot action restores the item and removes `playerremains` from the
  world
- each outstanding `playerremains` is marked by a small, semi-transparent 💀 on
  the corresponding floor of the full world map and the nearby side minimap.
  Multiple deaths may leave multiple markers; each disappears as soon as its
  remains are recovered. The marker points to the **retrievable remains**, so
  drowning deaths mark the safe shore instead of the underwater death tile.
  When no backpack item can drop, no remains or marker are created. The marker
  never reveals new terrain, affects gameplay or consumes RNG; it is derived
  from the already-persisted ground objects in current saves and replay
- death animation occurs
- temporary effects (regeneration, invisibility, speed, freezing and curse
  penalties) end on death; an ordinary living Temple return preserves them
- player returns to Temple at full current maximum HP, including equipment
  bonuses, after the permanent maximum-HP loss has been applied
- death recovery records earned XP, so later Temple blessings require new XP
  from level 2 onward; level 1 remains exempt
- player returns to the surface
- position becomes the Temple spawn point
- the killer, if still alive, gains a persistent red skull and a victory level;
  each victory adds 3 maximum HP and +1 each to ATK and DEF, leaves SPD
  unchanged, then heals 10% of its new maximum HP (rounded, at least 1)
- the XP penalty is calculated as 10% of all XP earned across levels (rounded
  up), with a minimum of 20 XP and a maximum of 200 XP. It is subtracted from
  the current level's unspent XP, without reducing the level. At level 1, the
  actual loss is capped at available unspent XP, so death at 0 XP loses 0 and
  never creates debt. From level 2 onward, XP may become negative; future XP
  gains repay that debt before advancing toward the next level. The XP bar
  displays zero width while XP is negative. Lifetime earned XP remains the
  basis for later death penalties and the Temple's progress check
- the player's base maximum HP permanently drops by 1 at levels 1–4, or 2
  at level 5 and above, never below 1

For example, a level 2+ character with 1,000 lifetime XP earned and 5 XP toward
the next level loses 100 XP on death (10% of 1,000). Their current XP becomes
`5 - 100 = -95`; their level stays the same, and future gains first repay the
95 XP debt.

The player's:

- level
- equipment
- inventory
- gold

are not wiped by death.

The existing death log also states the exact XP and max-HP losses. A living
monster killer additionally produces `The <killer> has tasted victory. It grows
stronger.` Environmental deaths apply player penalties without empowering a
monster. These penalties apply only outside permadeath mode; permadeath keeps
its existing death and corpse behavior. Victory levels and the Temple's XP
progress counters persist in saves and replay starting states.

Normal-mode `playerremains` exist only in non-permadeath runs. Permadeath
continues to use its separate persistent `deadbody` object and existing corpse
loot rules; looting a permadeath body does not remove that body.

Current death behavior is therefore:

> failure + positional reset

rather than a new run.

---

# 32. Equipment

Normal equipment slots:

```text
Weapon
Shield
Armor
```

During normal gameplay, **1** selects the strongest available melee weapon and,
if it is one-handed, the strongest available shield. **2** selects the strongest
ranged weapon. Both shortcuts consider backpack gear and what is already
equipped; they leave a matching or equally strong equipped item alone. Melee
selection uses the inventory's existing equipment score (primary combat stat,
GRACE and secondary bonuses). Player inventory scoring uses ranged ATK as a
bow's primary stat instead of melee ATK. Ranged selection prioritizes effective
ranged ATK (including Mighty), then range, then that equipment score. Inventory
items with unidentified artifact properties are not auto-selected; an
already-equipped unidentified artifact is left in place when it belongs to the
requested weapon category. The shield is automatically put away when a
two-handed weapon is selected.

These are convenience shortcuts, **not free combat swaps** unless the equipped
armor grants Weaponmaster: equipping a weapon costs one ordinary turn, and
equipping or upgrading its shield costs another. The Weaponmaster exemption
covers only weapon changes, not shield changes. No action or turn is spent when
the requested loadout already matches. Each equipment change uses the normal
logged, saved and replayed equip action, so monsters continue acting between
successive changes unless a weapon change is free. The shortcuts are disabled
while other gameplay overlays are open, during replay, and when item use is
restricted.

Physical artifact weapons, shields and armor can be equipped while
**unidentified**. Their actual base stats, magic bonuses, penalties and curses
apply immediately, but the equipped slot, inspection text and equipment logs
continue to show `Unidentified <noun>` and `???` instead of revealing the
hidden enchantments, curse or dwarven owner. Combat messages also use the
unidentified name until identification. Equipping and unequipping costs
the usual item-action turn and **does not identify** the artifact. Players may
infer some properties from combat or character stats; explicit identification
remains necessary to reveal the item's true description. The identification
flag and equipped item effects persist across saves and replay.

Inventory and merchant gear icons are 24×24 transparent SVGs in `img/icons/`.
Weapons, shields, and armor prefer a file named exactly after their base item
(e.g. `Dagger.svg`, `Round Shield.svg`, `Plate Mail.svg`). Magic prefixes do not
affect the icon lookup because generated gear retains its unmodified `base`
name. A missing or unknown specific SVG falls back to the existing `weapon.svg`,
`shield.svg`, or `armor.svg`; other item kinds keep their own kind-based icons.
Failed gear-specific icon paths are remembered for the current session, so
repeated inventory/trade redraws use the generic fallback immediately instead of
repeatedly retrying a missing SVG and visibly blinking. In the inventory paper
doll, the icon immediately before each `WEAPON`, `SHIELD`, or `ARMOR` category
label uses the same lookup: equipped gear shows its specific base-item icon when
available, while an empty slot shows the corresponding generic `weapon.svg`,
`shield.svg`, or `armor.svg`. The item-value row itself is text-only; gear icons
are shown only before the category label, so the same icon is never displayed
twice. The paper-doll equipment lookup uses optional/null-safe access for every
slot so inventory rendering still works if the equipment object is absent or
incomplete. Its weapon/shield/armor definitions are stored in an explicit local
slot list before iteration; this avoids a leading-array expression after
`setSlotLabel()` being parsed as property access through automatic semicolon
insertion. The listed base gear icons are preloaded for offline use. This
changes only presentation, not gear stats or loot odds.

Inventory tabs include All, Weapons, Shields, Armors, Supplies, Artifacts, and
Other. On mobile, equipment categories use their corresponding icons, Supplies
uses an apple, and Artifacts uses 🔮. Other keeps its text label. Supplies lists
consumable food, herbs, mushrooms, potions, scrolls, and arrows, including raw
and cooked potatoes. The Life Potion stack always appears first in Supplies;
the remaining supplies keep their inventory order. In Weapons, Shields and
Armors, unidentified gear artifacts appear above all identified artifact gear
and ordinary non-magical gear. Those unidentified artifacts are ordered newest
first (highest inventory index first) and are never sorted by hidden power. The
remaining items in those tabs keep the strongest-first equipment sort.
Flint and brushwood appear in Other. Other excludes equipment, artifacts and
supplies. Artifacts includes all backpack artifacts, identified or not; gear
artifacts also remain in their equipment category. All keeps its existing
consumables-first ordering. Tabs only filter displayed inventory. In windows
at most 720px wide, inventory, map, treasure map, trade,
and character-creation dialogs are positioned against the browser viewport.
Their width is independent of the canvas, which may be narrow while the sidebars
are open. This applies even when the browser reports no pointer. Inventory
actions remain reachable without horizontal scrolling. Each row’s action group
is **aligned to the right edge** of the inventory. Drop is the **leftmost action
button** within that group. Buttons have even spacing; portable crystals use the
same ordering. On touch screens, **Merchant trading** fills the available height
below the HUD and covers the bottom message log for more inventory space. Both
item lists scroll independently, with no desktop 280px cap. The Close control
stays fixed at the bottom of the viewport (above the device's safe-area inset).
Closing trade reveals the unchanged message log. The Fisherman Hermit’s **Services** use a
shorter panel ending above the message log, which remains visible while using his services; its Close control stays
immediately above that log. Herbalist services appear directly in her NPC
conversation instead. These layouts do not alter the trade or service
rules. Merchant trading keeps the **For Sale** and **Your Items** columns
visible side by side at every screen size. Each column has independent category
filters on desktop and mobile, using the same categories as the backpack.
On mobile/touch layouts, all seven trade filters fit one row per column: All uses
♾️, Other uses 🧺, and buttons/icons are smaller. Desktop uses text labels for
All and Other. The mobile Supplies apple icon in the
backpack is smaller to match other icons. Supplies includes consumables; all
artifact types appear under Artifacts. Gear artifacts
also appear under their equipment slot. Other excludes artifacts and supplies.
The merchant's For Sale list groups all scrolls together, including newly
stocked scrolls and buybacks, without changing saved stock order or identity.
Changing one column's filter leaves the other unchanged; buying and selling
redraw the visible lists without changing the selected categories. The filters
reset to All when trading opens and do not spend a turn or affect RNG, saves or
replays. On desktop, the trade dialog is
anchored immediately below the HUD rather than vertically centered. It fills the
remaining desktop viewport height below the HUD, including on taller screens;
each column's inventory list scrolls independently within that space while the
title, category tabs and top-right × remain visible. Tab closes trade before inventory can open. Category changes do not
move or resize the trade panel. Its desktop positioning is fixed to the
viewport, so focusing a category cannot scroll the clipped game stage and shift
the dialog. Touch-screen Merchant trading occupies the available space below the
HUD and covers the log; service panels instead preserve the log below them. Only
one tab per trade column can be highlighted at once; merchant and player filters
never change each other's selection or the normal inventory tab selection. A
category without stock displays an empty-state message. The Fisherman’s
service view retains its two columns without category filters. Items
previously sold by the character appear as **↩️** buyback entries in the
merchant's For sale list, including items with ordinary stock of the same kind.
Player-sold stacks are kept separate from ordinary stock to identify only the
actual buyback inventory. Existing buyback stock consolidates by kind/name. The
label is stored with each merchant-stock item and survives saves and replay,
then is removed after repurchase; it does not change buy/sell prices. Buyback
stacks carry stable IDs derived from the sold inventory item, so subsequent
purchases resolve the correct stock in replay. The trade panel shows
item/service prices but not a separate player-gold total; current gold remains
visible in the HUD for merchants and service providers. Touch devices retain the
existing full-screen layout for the other dialogs.

## Non-gear item catalog

`content/items.json` defines all 23 non-gear inventory kinds. Weapons, shields,
armor, and procedural artifacts retain their existing configuration systems.
The dictionary keys are the canonical `kind` identifiers used by inventory,
merchant references, saves, and replay actions. Descriptive loot-outcome names
can map to these item kinds through their handlers.

Each definition contains a default `name`, inventory `category` (`supplies` or
`other`), `stackable`, base `sellValue`, and ordered `actions`. Optional
`description`, `effect`, `carryStats`, and `icon` fields describe inspection
text, behavior parameters, carrying modifiers, and an inventory-icon override.
The optional `droppable` flag defaults to true. The Brass Bell and Wheelbarrow
set it to false; the same restriction can be applied to an individual item. An
explicit `icon: null` suppresses the item image. Beast materials and meat use
matching SVG files in `img/icons/` (for example, `shedSkin.svg` and `meat.svg`).
Without an override the icon is `img/icons/<kind>.svg`. Explicit item-icon
overrides may use either `.svg` or `.png` and may point to local `img/icons/` or
`img/tiles/` assets. The Dwarven Key deliberately reuses its ground tile
(`img/tiles/dwarven-key.png`) in inventory so ground and inventory visuals stay
consistent. Wand entries set `wand: true`; their spell identity and uses live on
the item instance rather than in catalog effect values (see §47).

Actions name approved JavaScript handlers; JSON contains no executable rules.
Inventory buttons and replay item-use actions share that handler registry.
Handlers retain turn costs, swimming restrictions, quest consequences, and
replay recording. An empty actions list means no special inventory action beyond
Drop: raw potatoes are cooking ingredients in Supplies, valuables are Other, and
Identification scrolls are used through an artifact or wand identification
button. The Black Key remains in inventory when equipped and uses its special
Equip/Unequip action.

Item creation uses the catalog's defaults. Instances retain their counts,
replay IDs, and unique data such as generated tombstone inscriptions; actions
and effect definitions are not copied into saves. Stackable kinds merge by kind,
while tombstones and other non-stackable objects retain separate identities.
Catalog loading consumes no gameplay RNG; wand creation rolls their 5–10 uses
from the seeded RNG. Carried modifiers apply once per present kind; carrying the
bell gives SPD −5.

Every eligible backpack item has a **Drop** action, including gear, unidentified
artifacts, tools and progression keys. Each action places one item or one unit
of a stack on the player's current dry, walkable tile, consumes one turn and
does not consume RNG. An occupied tile refuses the drop, except that matching
stackable player-dropped items merge. The floor keeps complete item data,
including unidentified enchantments and quest identifiers, through saves and
replay. Dropped equipment and ordinary supplies use their inventory icons on the
floor; the **forage key (F)** collects the dropped item or stack in one turn. It
does not auto-pick up on movement. A dropped worn Black Key is automatically
unequipped. Crystals retain their existing mineral floor art, light emission and
collection rules. Ground-item labels and hover tooltips show an item's base type
only, not its unidentified artifact status or generated modifier prefix;
unidentified wands are labeled as unidentified. On touch layouts, tapping a
dropped item does not open the mobile inspection panel. Ground tile icons show the
equipment base or trinket form. In ASCII mode, gear keeps its ordinary equipment
symbol and trinkets use a neutral object symbol. Picking an item up reveals
ordinary gear prefixes, while artifact identity follows the existing
identification rules. Environmental ground objects are identified by their
specific Inspect descriptions.

Drop locations and probabilities stay in `loot_tables.json` and world-generation
configuration. Merchant quantities and purchase prices stay in
`merchant_stock.json`, which references item kinds without duplicating names.
World-dependent mushroom poison chance stays in world-generation configuration.
Chests, corpses, campfires, stoves, and other environmental objects are outside
this inventory catalog.


A two-handed weapon prevents shield use.

Equipping a two-handed weapon automatically removes the equipped shield and
returns it to inventory. Equipment stat changes in equip/unequip logs use green
for increases and red for decreases, including GRACE. Equipment swap messages
name the previously equipped item before the new item in one log line; equipping
a two-handed weapon also names the shield it removes. Every named item uses its
tier colour, including automatic equips, unequips, and monster gear pickups.
Identically named items retain their own colours.

If the player has no weapon, looted weapons are automatically equipped.

Shields and armors are not automatically equipped; most impose a speed penalty.

---

# 33. Weapons

Current base weapons include:

| Weapon | Tier | ATK | Grace | 2H |
|---|---:|---:|---:|---|
| Dagger | 1 | 2 | 5 | No |
| Short Sword | 1 | 3 | 4 | No |
| Club | 1 | 3 | 2 | No |
| Short Bow | 1 | 1 (melee) | 1 | Yes |
| Hunting Bow | 3 | 2 (melee) | 1 | Yes |
| Rapier | 2 | 4 | 5 | No |
| Staff | 2 | 6 | 2 | Yes |
| Long Sword | 2 | 6 | 4 | No |
| Scimitar | 2 | 6 | 4 | No |
| Mace | 2 | 6 | 2 | No |
| Scepter | 2 | 5 | 3 | No |
| Spear | 2 | 7 | 2 | Yes |
| One-handed Axe | 2 | 6 | 3 | No |
| Sabre | 3 | 5 | 5 | No |
| Morning Star | 3 | 7 | 2 | No |
| Lance | 3 | 9 | 2 | Yes |
| Flail | 3 | 8 | 2 | No |
| Prolonged Hammer | 3 | 10 | 1 | Yes |
| Chain Whip | 4 | 7 | 4 | No |
| War Sickle | 4 | 9 | 5 | Yes |
| Two-handed Sword | 4 | 11 | 2 | Yes |
| War Hammer | 4 | 12 | 1 | Yes |
| Two-handed Axe | 4 | 13 | 1 | Yes |
| Katana | 4 | 11 | 4 | Yes |
| Chain-sickle | 5 | 11 | 2 | Yes |
| Bone Cleaver | 5 | 11 | 1 | No |
| Giant Sword | 5 | 16 | 2 | Yes |
| Kanabo Club | 5 | 15 | 1 | Yes |
| Crescent Blades | 5 | 13 | 5 | Yes |
| Titan Warpick | 5 | 18 | 1 | Yes |

### Bows and player ranged attacks

The Short Bow is a tier-1 two-handed weapon with **1 melee ATK** and **8.5 base
ranged ATK** (5 before the 70% bow-damage increase). The tier-3 Hunting Bow has
**2 melee ATK** and **11.9 base ranged ATK** (7 before the increase). This
increase applies to all bows, including artifacts, restored saves and bows
with crystal inlays; Mighty's modifier is added after it. Both bows have a
maximum range of **6 Chebyshev tiles**, spend one action and one arrow per
shot, and use the same Marksmanship, accuracy, poison, artifact, and projectile
rules. Their melee GRACE of 1 does not change ranged shot timing.
Bow templates are stored in `content/ranged_weapons.json`, separate from the
ordinary melee weapon catalog. **A bow cannot be equipped without at least
one arrow in inventory**, whether through the inventory, ranged-loadout hotkey
(**2**), or automatic loot equipment. Refused attempts cost no turn, preserve
the current weapon and shield, and do not record a replay action. A newly looted
bow is carried instead of automatically equipped when arrows are absent.
Running out of arrows after equipping does not automatically unequip the bow;
firing still requires ammunition. Successful equipping, swapping, or unequipping
follows ordinary one-turn equipment rules; equipping removes a shield. Bumping
a neighboring monster remains an ordinary, weak melee attack.
Clicking/tapping a visible enemy with the bow equipped fires an arrow instead
of auto-pathing toward the monster. Keyboard players can press **R** to aim at
visible targets (repeated R cycles), **Enter** to fire, or **Escape** to cancel.
Mouse hover changes from the red sword to a red arrow while the bow is equipped.
The arrow fades to gray when the shot would be refused (such as no arrows,
insufficient range, blocked line of fire, a concealed target, or a forbidden
shooting state). The cursor reflects the same validity checks as firing and
does not spend a turn or reveal hidden enemies. It refreshes after each shot
and again when the attack presentation finishes, without requiring another
mouse movement; a still-valid target with ammunition restores the red arrow.

Each valid shot consumes **one arrow and one turn**, including misses, and
alerts its target even if it misses. Arrows stack as ordinary inventory items;
without ammunition, firing is refused with a message and costs no turn. Shots
require visible targets and the same deterministic FOV and unobstructed
projectile path as monster arrows: walls, trees, solid structures, ground
monsters and NPCs block intervening shots. Out-of-range or blocked attempts
consume neither arrows nor turns. Shooting cannot bypass Temple sanctuary, enemy
immunity, or rare-monster flight protection. Ranged attacks use double the
normal SPD-based miss chance, ordinary critical and armor-glancing rules,
reduced linearly to **1.5×** by maximum Marksmanship proficiency. Marksmanship
also adds 1% arrow damage per skill point, rounded up after the hit's other
damage multipliers (up to +100% at skill 100). Successful damaging bow hits
train Marksmanship but not Two-Handed. Shots have no melee GRACE timing or
extra attacks. Base melee ATK and ATK bonuses on other equipment do not
increase projectile damage. Mighty on the equipped bow adds its full modifier
to ranged ATK instead of melee ATK. For example, a Mighty +3 Short Bow has 11.5
ranged ATK and 1 melee weapon ATK; a Mighty +3 Hunting Bow has 14.9 ranged ATK
and 2 melee weapon ATK. This applies to every ranged bow, including restored
items. Enemy turns, XP, quests, and stealth reactions resolve with ordinary
combat rules; projectile flight is visual-only and cannot affect the
deterministic result. A lethal arrow starts the monster's death effect at visual
impact, after the projectile completes its flight. The enemy is held visually
in place until impact, even though the actual combat turn has already removed
it, awarded XP, and resolved loot. In tile mode, a dying monster's sprite breaks
into small pixel-art fragments that scatter, fall and fade over 420 ms. ASCII
mode retains its falling and fading glyph. All monster deaths use this effect,
with ranged effects and damage/miss cues synchronized to impact. Fragments are
visual only, stay on the death floor and consume no gameplay RNG; replay timing
cannot change combat outcomes.

Ordinary Short Bows come from the Merchant, arrow-shooting monsters, or rare
ordinary chests (§54, §20, §45), not the ordinary random weapon pool. Hunting
Bows can appear in tier-3+ ordinary weapon rewards and in **25% of successful
bow drops** from tier-3+ arrow-shooting monsters. Their base value is 600g,
versus 300g for Short Bows. **Bow artifacts** can be generated from the normal
artifact pool, inheriting each bow's fixed ranged power, two-handed restriction,
and six-tile range. Enchantments and curses behave as on other equipped
artifacts, but neither melee ATK bonuses nor artifact enchantments raise the
fixed projectile damage. Unidentified bow artifacts retain their hidden names
while equipped and firing. Like ordinary bows, they use the existing equipment,
ammunition, and save rules. Replays record shots by enemy ID and tile.
Monster-dropped and chest Short Bows can roll normal weapon prefixes, while the
Merchant's basic bow is unmodified. Mighty increases the bow's ranged ATK, while
other prefixes retain their ordinary effects; the aiming cursor refreshes
immediately after an attack; failed attempts do not mutate gameplay. Valid shots
may also provoke one response step beyond a monster's normal AGGRO; the rules
are in Enemy AI (§22). The bow's hover cursor uses the same glowing red
pixel-art style as the melee sword cursor.

Prolonged Hammer has a Lucerne-style silhouette: a thin long handle, compact
pronged hammer face, small rear peen and a long spike above the head.
It offers tier-3 heavy damage at low GRACE: 10 ATK, 1 GRACE, two-handed, and
110g base purchase value. It is a weaker counterpart to the tier-4 War Hammer
(12 ATK, 1 GRACE). Compared with the tier-3 Lance (9 ATK, 2 GRACE), it trades
faster attack timing for one more ATK. It occupies both hands and enters the
ordinary tier-3-and-higher weapon-generation pools, including humanoid gear and
loot. Its handle and peen are visual features: melee range and door-breaching
rules remain those of an ordinary two-handed weapon. The transparent 24×24 SVG
is `img/icons/Prolonged Hammer.svg`; magic variants retain the same base icon.

Crescent Blades represent a matched pair equipped as one two-handed weapon: they
occupy both hands and prevent shield use under the existing equipment rules.
They do not add a separate dual-wield attack; extra attacks use the normal GRACE
checks. Sabre is one-handed; Katana and Kanabo Club are two-handed. These four
weapons use the existing tier-based gear selection and modifier rules. Their
icons are named exactly after their base names in `img/icons/`, with the
existing generic weapon icon fallback. No special weapon abilities are added.

Bone Cleaver (one-handed) and Titan Warpick (two-handed) extend tier 5's heavy
weapon choices. War Sickle is a two-handed tier-4 finesse weapon; Chain Whip is
a one-handed tier-4 alternative. Chain-sickle represents a kusarigama wielded
with both hands and is deliberately a weaker novelty in the tier-5 pool (9 ATK,
3 GRACE). All five use ordinary ATK/GRACE combat and existing tier-based
selection. Their silhouettes and themes do not grant armour piercing, parry
bypass, additional hits, reach, or new damage types. Higher GRACE only affects
the existing combat timing and extra-attack rules. Each has a matching 24×24
transparent SVG named exactly after its base name in `img/icons/`.

---

# 34. Shields

Current shields:

| Shield | Tier | DEF |
|---|---:|---:|
| Buckler | 1 | 2 |
| Pelt Shield | 2 | 3 |
| Chitin Shield | 2 | 4 |
| Round Shield | 2 | 5 |
| Kite Shield | 3 | 6 |
| Spiked Shield | 3 | 7 |
| Bone Shield | 4 | 8 |
| Tower Shield | 4 | 10 |
| Royal Shield | 5 | 9 |

Shield SPD penalty:

```text
Buckler: -1
Other shields: -2
```

Every shield except the Buckler also applies **−1 GRACE** while equipped.
Inventory and trade item stat lines omit built-in shield and armor GRACE
penalties to keep gear rows compact. The shield penalty still stacks with an
armor GRACE penalty and reduces the player's extra-attack timing through
effective weapon GRACE; it does not change the shield's DEF or SPD penalty.

Shielding proficiency can convert an otherwise landed, non-glancing **melee**
hit into a shield block, with a chance rising from 0% to 20%. It reduces the
damage to one-third and suppresses critical damage, without eliminating any
equipment penalty or replacing the shield's passive DEF. Projectiles and
spells cannot trigger this special block. Landed melee attacks train Shielding
when a shield is equipped, subject to the per-enemy budget in §5. An artifact
shield with **Shield Mastery** adds 10 percentage points to the same block
roll; **Counterguard** adds another 15 percentage points only against enemies
carrying a weapon. These percentages add to trained Shielding before the
single block roll and can never exceed 100%.

---

# 35. Armor

Current armor:

| Armor | Tier | DEF | Total SPD penalty | GRACE penalty |
|---|---:|---:|---:|---:|
| Robe | 1 | 1 | 0 | 0 |
| Jacket | 1 | 1 | 0 | 0 |
| Cape | 1 | 2 | 1 | 0 |
| Cloak | 1 | 3 | 1 | 0 |
| Tunic | 1 | 4 | 1 | 0 |
| Doublet | 2 | 5 | 1 | 0 |
| Leather Armor | 2 | 6 | 1 | 0 |
| Studded Leather | 2 | 7 | 1 | 0 |
| Quilted Armor | 2 | 8 | 2 | 0 |
| Hauberk | 3 | 9 | 3 | 1 |
| Brass Armor | 2 | 10 | 4 | 1 |
| Splint Mail | 3 | 11 | 2 | 0 |
| Brigandine | 3 | 12 | 2 | 0 |
| Scale Armor | 4 | 13 | 2 | 0 |
| Half Plate | 4 | 13 | 3 | 1 |
| Bone Armor | 4 | 14 | 3 | 1 |
| Plate Armor | 4 | 15 | 4 | 1 |
| Chitin Armor | 5 | 16 | 2 | 0 |
| Royal Armor | 5 | 17 | 4 | 1 |
| Ancient Armor | 5 | 18 | 4 | 1 |

Armor subtracts only its stored `speedPenalty`; there is no additional flat SPD
penalty. Robe and Jacket have no stored penalty; the other ordinary armor bases
have the penalties above. Armor artifacts inherit the exact SPD and GRACE
penalties of their normal base, not a universal −1 SPD cost. The same seven
ordinary armor bases retain `gracePenalty: 1`; this is independent of their new
total SPD penalties. Built-in GRACE penalties are omitted from inventory and
trade stat lines.

---

# 36. Equipment Modifiers

Ordinary generated weapons, shields and armor can receive **one** prefix. Under
normal world rules its chance is `min(90%, 40% + 2% × generation MF)`. The six
prefixes are equally likely once a modifier is selected. The Merchant's
guaranteed enchanted weapon always has a prefix. Its purchase price is the
greater of the normal configured price and its selling price plus 1g, preventing
immediate buy/sell profit when an exceptional modifier promotes a cheap base to
tier 5. Base item tier does not limit the bonus.

| Prefix | Equipped effect | Ordinary range at MF 0, without monster quality | Exceptional range |
|---|---|---:|---:|
| Mighty | Player melee ATK; ranged ATK instead when on a bow | +1–10 | +11–20 |
| Sturdy | Player DEF | +1–10 | +11–20 |
| Swift | Player SPD; weapon GRACE is unchanged | +1–10 | +11–20 |
| Lucky | Player MF | +1–10 | +11–20 |
| Resilient | Maximum HP | +10–59 | +60–100 |
| Profound | Earned XP | +5–15% | +16–30% |

Every prefix may appear on weapons, shields or armor. Backpack gear is inactive;
equipped bonuses add across slots. Artifact effects use their separate catalog.
There is no randomly selected GRACE prefix in `content/item_modifiers.json`.

## Ordinary amounts and Magic Find

Within the ordinary branch, ATK, DEF, SPD and MF use these thresholds:

| Bonus | Chance at generation MF 0, without monster quality |
|---|---:|
| +1 | 43% |
| +2 | 30% |
| +3 | 15% |
| +4 | 7% |
| +5 | 2% |
| +6 | 0.90% |
| +7 | 0.73% |
| +8 | 0.58% |
| +9 | 0.45% |
| +10 | 0.34% |

Their inclusive 1–100 roll increases by `round(generation MF × 0.5)` plus the
monster quality boost below, capped at 100. Rolls of 98–100 enter the +6–10
range. The baseline weights within it are **90:73:58:45:34** for both chest
gear and monster gear. The range has **3%** total probability in the ordinary
branch at MF 0 and **8%** at MF 10 without monster quality. MF and source-tier
boosts increase the chance to enter the range. When exceptional flat-stat
rolls are available, the ordinary +10 weight compensates for the larger
exceptional branch. The exact chance of +10 per selected prefix stays at
the baseline rate, including **0.33966%** for chest gear at MF 0.

Resilient uses a seeded uniform `U` in `[0,1)`:

```text
quality = min(1 - epsilon, U + monster quality boost / 100)
HP bonus = min(100, 10 + floor(50 × quality^5) + floor(generation MF × 0.3))
```

Without monster quality, the MF-0 ordinary range is +10–59, with approximately
45.7% giving +10 HP. MF 10 gives +13–62; MF 20 gives +16–65. The final +100 HP
cap applies to both branches. An ordinary MF-adjusted result above +59 also
promotes the item to tier 5; promotion does not require the exceptional gate.

Ordinary Profound uses `5 + min(10, floor(min(1, U + boost / 100) × 11))`.
Without monster quality, every whole value from +5% to +15% is equally likely.
MF does not raise XP strength. Equipped XP percentages add before award
rounding: +10% on a weapon and +15% on armor produce +25%, so 100 base XP
becomes 125 without a racial XP bonus. Profound retains a separate ordinary
numeric pricing roll; its actual XP percentage determines promotion, not that
pricing amount.

## Exceptional bonuses and tier-5 promotion

Each selected prefix first tests an exceptional gate. Without a monster
source, or for a tier-1 monster, this is **1%** for ATK, DEF, SPD and MF and
**0.10%** for HP and XP. Each additional monster tier adds **0.02 percentage
points** to the relevant gate. For tier-1 or tier-2 base gear from a tier-4
or tier-5 monster, the resulting chance is tripled. MF can increase the
chance that an item gets a prefix. Exceptional gates are independent of MF.

Exceptional values are picked with decreasing weights:

```text
weight(value) = maximum + 1 - value
```

For ATK/DEF/SPD/MF, +11 has weight 10 and +20 weight 1 (total 55). For HP,
+60 has weight 41 and +100 weight 1 (total 861). For XP, +16% has weight 15 and
+30% weight 1 (total 120). The largest bonuses are therefore the rarest.
For chest gear, a selected flat-stat prefix has a **0.18182%** chance to
give exactly +11 and a **0.01818%** chance to give exactly +20. At MF 0 with
no monster boost, about one in 357 ordinary generated gear items enters
the exceptional branch, counting all six prefix types. Mighty +20 occurs
on about one in 82,500 such items. These are
probabilities, not guarantees or pity counters.

Any final bonus above its old ceiling (**+10 ATK/DEF/SPD/MF, +59 HP, +15% XP**)
sets the finished item's tier to **5**. Existing tier coloring makes its name
red in inventory, equipment, trade and item logs. Base ATK/DEF, GRACE, speed
penalties, hand requirements, base purchase value and base-icon lookup remain
unchanged. Tier-based selling uses the promoted tier. A base stat above a
ceiling alone does not promote an item; the comparison is against its prefix
bonus. An ordinary +6–10 ATK, DEF, SPD or MF prefix also uses the tier-5 red
text color in inventory, equipment, trading and item logs. It keeps the
base tier for its tier tag and all gameplay rules.

The rolled bonus and tier are ordinary item fields preserved through saves,
replay starting snapshots, equipment swaps, theft and drops. No additional
exceptional-item flag or reroll-on-load logic exists.

Natural surface Champions of tiers 1–3 appear with **2–3 ordinary
members of the same species**, drawn from nearby legal habitat tiles. Escorts
have no prefix or special Champion bonuses, use ordinary enemy mechanics,
and do not recursively spawn further escorts. A would-be Champion without
room for at least two escorts remains an ordinary monster. Pack members can
separate through normal AI movement after generation.

## Monster quality

The source monster's original tier improves ordinary quality slightly,
independently of player MF. It also sets the exceptional chance:

| Monster tier | Ordinary quality boost | ATK / DEF / SPD / MF gate | HP / XP gate |
|---|---:|---:|---:|
| 1 | +0 | 1.00% | 0.10% |
| 2 | +1 | 1.02% | 0.12% |
| 3 | +2 | 1.04% | 0.14% |
| 4 | +3 | 1.06%, or 3.18% on T1–T2 gear | 0.16%, or 0.48% on T1–T2 gear |
| 5 | +4 | 1.08%, or 3.24% on T1–T2 gear | 0.18%, or 0.54% on T1–T2 gear |

For flat stats, boost is added to the 1–100 roll; HP and XP use its normalized
value before their amount formulas. Worn humanoid equipment is rolled once using
monster tier and generation MF 0. Better gear also strengthens its wearer under
the normal partial equipment-effectiveness rule. The exact same item drops;
killing a monster does not reroll or improve it. Chest gear uses player MF,
without a monster-source boost. Guaranteed Merchant gear has no monster boost.

## Worked examples and roll chances

The following chances include the chance of getting a modifier, selecting that
prefix, and rolling the exact bonus. They assume the stated base item has
**already been selected**, generation MF 0 and no monster-source boost, except
the explicitly marked MF-10 row. They are not chances per kill and do not
include the chance of selecting that particular weapon/armor/shield from the
base pool.

| Selected base item | Prefix | Equipped result | Chance of this prefix and exact bonus | Approximately 1 in |
|---|---|---|---:|---:|
| Prolonged Hammer: ATK 10, GRACE 1, tier 3 | Mighty +4 | ATK 14, GRACE 1, tier 3 | 0.46200000% | 216 |
| Prolonged Hammer: ATK 10, GRACE 1, tier 3 | Mighty +20 | ATK 30, GRACE 1, **tier 5/red**, two-handed | 0.00121212% | 82,500 |
| Armor: DEF 4, tier 2 | Sturdy +12 | DEF 16, **tier 5/red** | 0.01090909% | 9,167 |
| Dagger: ATK 2, GRACE 5, tier 1 | Swift +11 | Player SPD +11; base ATK/GRACE unchanged; **tier 5/red** | 0.01212121% | 8,250 |
| Shield: tier 1 | Lucky +15 | Player MF +15, **tier 5/red** | 0.00727273% | 13,750 |
| Armor at generation MF 10 | Resilient +62 | Maximum HP +62, **tier 5/red** | 0.04073653% | 2,455 |
| Weapon: tier 2 | Profound +30% | 100 base XP becomes 130; **tier 5/red** | 0.00005556% | 1,800,000 |

The MF-10 Resilient +62 chance counts both possible routes: the top ordinary
MF-adjusted HP roll and an exceptional +62 roll. Mighty +4 includes the 99%
chance of taking the ordinary branch. Exact maximum rolls are extremely rare;
a +20 flat-stat bonus is not a reward to expect in a typical run.

## Actual exceptional gear drop chance per humanoid kill

At player MF 0 with normal world traits, the two equipment-generation attempts
give `1 − (1 − p)^2` chance of wearing gear, where `p = 45% + 3% × monster tier`.
Worn equipment drops as the same item. At MF 0 the gear has a 40% chance to
roll a prefix. The average exceptional gate for a selected base is
`(4 × flat-stat gate + 2 × HP/XP gate) / 6`. Multiply these probabilities
to obtain the chance per kill. For a T1 humanoid the result is **0.2043%**.
For T4 and T5 humanoids, average the gate over the weighted base-item pool
because T1–T2 bases have a higher gate. A particular base or prefix makes
the chance lower.

---

# 37. Artifacts

Artifacts are a major procedural item system.

Artifacts can be:

- unidentified
- identified
- cursed
- weapon-like (active only when equipped)
- shield-like (active only when equipped)
- armor-like (active only when equipped)
- trinket-like (passively active when unequipped)

Not every artifact needs to be equipped.

Passive trinkets work while simply carried. **Equippable artifacts in the
backpack are inert**, both for their bonuses and their curses: curse timers
advance only while equipped (or while carrying a passive trinket), and a
backpack curse does not trigger. An equipped item's timer resumes after it
is re-equipped.

---

# 38. Artifact Generation

Artifact generation uses separate content pools for:

- standalone non-gear nouns (gear artifact nouns come directly from the three
  normal gear catalogs)
- prefixes
- epithets
- dwarven names
- dwarven vocations
- effects
- curses
- description fragments

Current content includes approximately:

```text
99 standalone artifact nouns (only those with an enabled power are currently generated), plus eligible gear names drawn from the weapon, shield, and armor catalogs
17 artifact prefixes
20 epithets
792 Dwarf names
228 Dwarf vocations
14 artifact effects
8 curse definitions
```

Natural artifact sources may select unrestricted, gear-only or standalone
non-gear-only generation. The category filter is applied directly to the noun
pool; it does not change effect tiers or quality. Mixed sources retain their
original gear versus trinket selection odds: an ineligible trinket noun is
replaced by a uniformly selected eligible trinket noun. All generated artifacts
start unidentified, including Merchant stock, buried finds and the Tower
labyrinth reward. Identification reveals their powers and potential curses;
generation never identifies them automatically.

Naturally generated artifact gear bases are selected only if their ordinary gear
tier is no higher than the rolled artifact effect tier. A selected gear noun
retains its **full ordinary base properties**, including weapon ATK/GRACE and
two-handed status, shield DEF and shield SPD/GRACE penalties, or armor DEF and
its exact SPD/GRACE penalties. The rolled artifact effect then adds its own
independent bonuses (including SPD, which affects the player's movement) and
curse; it never replaces the base statistics. For example, a Brigandine artifact
starts with **12 DEF and −2 SPD** and adds any enchanted DEF on top. Shield,
armor and weapon artifacts retain normal physical gear behavior (including
weapon attacks on doors/crates). New trinkets retain the rolled effect tier and
base price, but receive one eligible power instead of random numeric bonuses or
maximum-HP effects. Existing trinkets retain all saved bonuses, tier and prices.
Trinkets remain passive in inventory. An identified gear artifact appears in its
corresponding inventory tab and compares with normal gear for upgrade
suggestions. Known cursed artifacts are excluded from equipment suggestions.
Gear artifacts use their base equipment icon. In inventory, trade and
tile mode, trinkets use the icon for their noun before and after identification.
Trinkets without dedicated artwork use the generic artifact icon. Artifact combat
messages use names without a leading `The`, including for already-named equipped
artifact weapons.

**Converted equipment.** Existing weapons, shields and armor can also be
augmented with an artifact power without rolling a new base or natural effect.
The original item instance retains its exact tier (1–5), base stats, range,
handedness, penalties, original modifier and exceptional values, purchase base,
and identity. Its ordinary modifier continues to apply once; a Mighty bow
adds its modifier to ranged ATK, not melee ATK. Conversion adds one eligible
power using the normal domain pool, artifact naming, lore and curse rules, but
no independent random stat bonuses or MF tier boost. The ability-only effect
metadata is not part of the natural effect pool. The item starts unidentified;
identification reveals the retained modifier through its numeric stat bonus,
alongside the item tier, power and curse. Ability-specific bonuses or penalties
still apply normally.

Witch enchantment uses the same physical conversion and power effects, but
starts identified and never rolls a removable periodic curse. A power's
intrinsic drawback remains possible. An ordinary unprefixed weapon, shield
or armor can be enchanted, not an existing artifact. A paid working uses
**1 Chitin, 1 Spider Silk, one scroll, and permanent maximum HP equal to
`ceil(5% × pre-working base maximum HP)`**, never reducing base maximum HP
below 1. Current HP is clamped to the new effective maximum. A scroll with
a spell domain selects that domain; a domainless spell scroll chooses
uniformly among all 12 artifact domains. From the selected domain, the
Witch chooses an enabled passive power without normal equipment-category
or item-domain restrictions. Some such powers are conditional and may have
no effect until their other requirements are met. Homecoming, Wayfaring and
Identification scrolls cannot be offered. The chosen domain is retained on
the item for its identified display and persistence.

These natural-effect percentages apply only after a source has already rolled an
artifact drop. They do not describe the chance of getting an artifact in the
first place. Once the drop happens, the effect tier is selected uniformly from
the effects available to that enemy tier. The current pool has 4 tier-3 effects,
6 tier-4 effects, and 4 tier-5 effects:

| Source enemy tier | Tier 3 effect | Tier 4 effect | Tier 5 effect |
|---|---:|---:|---:|
| 1-3 | 100% | 0% | 0% |
| 4 | 40% | 60% | 0% |
| 5 | 28.6% | 42.9% | 28.6% |

Examples, assuming no Magic Find:

- Tier-1 enemy: if it drops an artifact, it is tier 3 (100% of the time).
- Tier-2 enemy: if it drops an artifact, it is tier 3 (100% of the time).
- Tier-3 enemy: if it drops an artifact, it is tier 3 (100% of the time).
- Tier-4 enemy: if it drops an artifact, there is a 40% chance of tier 3 and a
  60% chance of tier 4.
- Tier-5 enemy: if it drops an artifact, there is a 28.6% chance of tier 3, a
  42.9% chance of tier 4, and a 28.6% chance of tier 5.

Tier-1 and tier-2 sources fall back to the lowest available effect tier,
which is currently tier 3. Magic Find can treat the source as one tier higher
before selecting the effect. The chance is `min(50%, MF x 3%)`; for example,
MF 10 gives a 30% chance to use the next source tier's distribution.

---

# 39. Artifact Naming

Non-cursed artifacts use a dwarven-owner naming pattern such as:

```text
The <noun> of <Dwarf Name>     (non-gear artifacts)
<noun> of <Dwarf Name>         (weapon, shield and armor artifacts)
```

Cursed artifacts use a cursed prefix directly before the artifact noun and do
not receive a dwarven-owner name:

```text
The <Cursed Prefix> <noun>    (non-gear artifacts)
<Cursed Prefix> <noun>        (gear artifacts)
```

For example, a cursed non-gear artifact might be named `The Forgotten Amulet`,
while gear artifacts omit the leading `The` so attack logs never say
`your The Flail of ...`. If no cursed prefix is available, the naming code falls
back to the normal epithet pattern (`<noun> of <Epithet>`) or simply `<noun>`.

Unidentified artifacts display:

```text
Unidentified <noun>
```

Their real stats/details remain hidden, unless identified.
This includes curse details and dwarven-owner names, even when the artifact
is currently equipped. The artifact's effect tier is also concealed: no tier
number or tier-based text color appears in inventory, equipment, merchant lists
or item logs until the artifact is identified. Identified artifacts display
their ordinary tier and color. Owner-related lore refers to the dwarf rather
than the artifact itself; unnamed artifacts use a generic former owner.

**Artifact descriptions.** Each normally generated artifact retains a fixed
piece of lore, selected at creation from the JSON description pools. Named
artifacts also retain their owner's biographical sentence (name, reputation,
vocation and lifespan). Lore is hidden until identification and does not
replace the mechanical ability or curse information.

| Lore source | Named artifact | Artifact without a named owner |
|---|---:|---:|
| Ability-specific | 45% | 56.25% |
| Domain-specific | 27% | 33.75% |
| Owner reputation | 18% | 0% |
| Original description fragments | 10% | 10% |

The domain must contain the rolled power and be applicable to that item,
using the same domain as its identified power label. Owner-specific lore
must match the generated reputation; a cursed reputation does not imply
a mechanical curse. If there is no named owner, only the non-owner
contextual pools are eligible. Original descriptions retain their existing
intro, effect flavor and applicable curse/loss fragments. The selected
description is saved with the item and never rerolled by identification
or inspection. Lore selection reuses the previous description RNG draws,
without changing the sequence of gameplay rolls.

---

# 40. Artifact Identification

Artifacts begin unidentified. Equipping unidentified artifact gear is allowed
and applies its real effects, but neither equips nor ordinary stat changes
identify it.

Before identification, their stats are hidden as:

```text
???
```

A Scroll of Identification reveals:

- true name
- stats
- description
- owner/lore information
- granted ability name and explanation (also shown on later inspection)

While God Mode is active, the player can identify artifacts without consuming
or possessing a Scroll of Identification. Identification otherwise follows the
ordinary item-use turn and replay rules. The bypass ends when God Mode is
disabled; identified items stay identified.

---

# 41. Artifact Effects

Artifact effects can modify:

```text
ATK
DEF
HP
SPD
MF
Max HP %
```

Some effects are lore-oriented or interact with curses/other systems.

### Domains and granted powers

Each generated **equipment artifact** also grants exactly **one power** in
addition to its ordinary item properties, artifact bonuses and possible curse.
The assignment is made when the item is generated and persists as its own
`abilityId`. It never rerolls upon identification, equipping, dropping, saving
or loading. Adaptive artifact rewards follow the same rule. Newly generated
passive trinkets also receive one power from their enabled domains, but no
random base stat bonuses. Their effects apply while carried, regardless of
identification; their names and details remain hidden until identified.

The domain catalog lives in `content/artifact_abilities.json`:

| Equipment | Eligible domains |
|---|---|
| Melee weapon | `martial`, `craftwork` |
| Bow | `archery`, `craftwork` |
| Armor | `bulwark`, `armors` |
| Shield | `bulwark`, `shields`, `craftwork` |
| Feather, Girdle, Tippet, Scarf, Anklet, Flint, Sextant, Shoehorn, Adze, Amphora, Jug, Rope, Bridle, Saddle | `wayfaring` |
| Tome, Orb, Grimoire, Rune, Hexagram, Circlet, Sealstone, Diadem, Bangle, Flint, Muddler, Bonefolder, Scriber, Cauldron, Stone, Chisel, Gong, Seal, Idol, Crozier, Grindstone, Mallet, Trowel | `geomancy` |
| Amulet, Ring, Skull, Mirror, Mask, Token, Chalice, Effigy, Relic, Talisman, Fetish, Icon, Locket, Reliquary, Bone, Hourglass, Tooth, Veil, Censer, Emblem, Urn, Orb, Rune, Hexagram, Idol | `omens` |
| Spoon, Crown, Horn, Crest, Trumpet, Flute, Harp, Bagpipe, Goblet, Pipe, Haircomb, Cup, Hairpin, Badge, Abacus, Theodolite, Colander, Bowl, Platter, Tongs, Teapot, Sifter, Nutcracker, Keg, Tea Strainer, Gouge, Awl, Creaser, Whip, Collar, Gag, Handcuffs, Shackle, Chain, Hood, Yoke, Knot, Nightgown, Hairbow, Whisk | `profanum` |
| Grindstone, Mallet, Chisel, Scriber, Trowel, Bonefolder, Adze, Gouge, Awl, Creaser, Tongs, Theodolite, Cauldron, Muddler, Sifter | `craftwork` |

Specific item bases can add more domains. The eligible pool is the **union of
all enabled, unique ability IDs** in the item's domains: every power in that
union has equal probability, regardless of its domain's size. A power listed in
several domains is included only once. Identified power names in the backpack,
equipment and trading lists, the message log, and Workshop headings use their
domain color, independently of item tier. Bulwark uses vivid orange,
Armors uses ivory, Craftwork uses lime, and Profanum uses bright pink.
For a shared power, the first matching domain in the item's eligible domain
list determines its color. Unidentified artifacts expose neither name nor color
of their power. Only fully implemented powers are
eligible to roll. Adding a future trinket or other equipment domain uses the
same assignment and selection system. `bulwark` powers are shared between armor
and shields; `armors` and `shields` contain their respective slot-exclusive
powers. In every domain, gear rolls only powers declared with `passive: true`.
Workshop powers use `workshop: true`. Other powers use the inventory button.
Use and Workshop powers require a trinket. A power can restrict its gear
categories further. For example, Forked Shot can roll on a bow or a Craftwork
trinket.
Membership in multiple domains never adds extra copies or increases selection
weight.

An artifact ability is active while its weapon, armor or shield is equipped, or
its passive trinket is carried. Identical abilities on several active artifacts
**do not stack**, except for Drifter's per-instance MF rolls; different
abilities can interact. An unidentified artifact conceals the power's name and
description, even when equipped, but its power still works. An identified
artifact shows the power's name alongside its other inventory statistics. Base
stats and additive modifiers are displayed together (e.g. `DEF 9+3`); innate
armor/shield SPD and GRACE penalties are omitted from the item stat line, but
still apply under the normal equipment rules. Fleetfoot cancels equipment SPD
penalties while equipped, but does not cancel GRACE penalties. Identifying or
inspecting it displays the power's description in the message log. Inspecting
does not reroll anything. Activated powers use the existing message log and
floating combat-text animation. An unidentified power uses a generic popup
without disclosing its hidden identity. Never Look Back reports both phase
modifiers only in the message log, with no floating text even when unidentified.
Animations never decide combat outcomes or consume game RNG.

### Wayfaring — terrain, survival and wandering

Only trinket nouns assigned to enabled domains can be generated naturally. The
rolled tier and base value follow the ordinary artifact effect pool, and do not
restrict Wayfaring powers. The same uniform, deduplicated domain selection and
identification-dependent prices apply to gear and trinkets.

| Power | Effect while carried | Price bonus |
|---|---|---:|
| Highlander | Hills remove the ordinary SPD penalty. Replace their +1 DEF with `min(5, 2 + floor(pre-terrain DEF / 10))`. If a player on a hill knocks an enemy from a hill onto lower terrain, extend knockback one tile, applying normal collision and entry hazards at each step. | 360g |
| Adrenaline | `+2 + round(0.1 × permanent SPD)` SPD strictly below 25% of current maximum HP. | 250g |
| Permafrost | Immune to environmental freezing. +3 DEF on cold terrain (snow, taiga, lake ice, frozen river and snow-underlaid water/river); −3 DEF on sand. Warmth does not remove the terrain bonus. | 270g |
| Exile | Gain ATK and DEF with distance from the Temple: `floor(10 × clamp((d - 50)/(max(51, 0.8 × farthest) - 50), 0, 1))`. Here `d` is Chebyshev distance from the Temple plus `50 × abs(Z)`, and `farthest` is the maximum surface distance from the Temple. Blocks Temple HP healing and Scroll of Homecoming, but not Temple poison cleansing or revival. | 500g |
| Drifter | Each instance permanently rolls +8–15 MF at creation; copies stack. Carrying any Drifter blocks Scroll of Homecoming without consuming the scroll, a turn or RNG. | 450g |
| Troglodyte | `n = clamp(-4 - Z, -8, 8)`; ATK and DEF change by `n`, maximum HP by `5 × n` percent (additive with other artifact HP percentages). Current HP is capped on reductions, never increased by changing depth or carrying/removing this power. | 400g |
| Pilgrim | Temple healing cap becomes `min(max HP, 100 + floor(0.1 × max HP))`, subject to the usual XP requirement and Exile restriction. Every 700 personally discovered tiles grant 10% max HP (rounded down, minimum 1) and `30 × level` base XP. | 450g |
| Trailblazer | Every five newly discovered tiles reduce all active cooldowns of Wayfaring artifacts by one turn; one additional shared reduction roll uses the sum of XP bonus percentages (capped at 100%). No running cooldown means no reduction or RNG roll. Existing gear cooldowns are unaffected. | 100g |
| Expedition | First actual visit to a previously unvisited global underground Z grants 25% max HP (rounded down, minimum 1) and 100 base XP. Even visits without this trinket mark the depth visited; skipped floors do not count. The legacy Crypt and shared map at the same Z share this reward. | 300g |
| Prospector | First entry to each mine floor while carrying the power grants +25 effective Mining, capped at 100, for 100 world turns. A new qualifying floor refreshes the bonus, not its magnitude. The bonus affects detection, mining strikes and strain; training always uses the permanent skill. Removing the artifact suspends the bonus without resetting its expiry. | 250g |
| Firekeeper | Rest without food restores 1 HP every two consecutive rest turns instead of four. Food-based rest retains its ordinary rate. | 150g |
| Endurance | Every 20 consecutive ordinary steps without HP loss restore 1% max HP (rounded down, minimum 1), plus an additional racial regeneration pulse and, if food recovery remains, one extra food pulse consuming its normal recovery time. Troll racial recovery adds 1 HP. Turns without an ordinary step, level transitions or HP loss break the streak; failed movement without a turn does not. | 400g |
| Nomad’s Curse | Racial and food regeneration (including accelerated camp recovery and the extra Endurance pulses) heal twice as much if the preceding completed world turn discovered new terrain, otherwise heal nothing. The food timer continues normally. Direct healing, weak food-free rest and Endurance's base heal are unaffected. | 350g |
| Longstrider | After each randomly selected interval of 5–10 successful ordinary steps, omit one enemy phase and roll the next interval. Failed moves, attacks, interactions, free steps and forced moves do not count; putting the power down pauses its progress. | 500g |
| Never Look Back | If the preceding completed world turn discovered new terrain, 50% chance to omit one enemy phase; otherwise 25% chance to add one. The current turn's discovery is only used on the next turn. | 450g |
| Windwalker | Actual melee misses, projectile dodges and prepared Evasion dodges have 40% chance to prepare one manually directed free step. This can coexist with Elusive. Uses normal entry rules; no additional enemy response or terrain-speed movement cost. | 400g |
| Skirmisher | A step or martial Evasion relocation that breaks adjacency to a living hostile enemy prepares +20 critical-chance percentage points on the next bow shot, even if it misses. Equipping the bow does not spend the charge. | 300g |
| Tidefang | Leaving actual swimming for dry land adjacent to a living hostile enemy prepares +20 critical-chance percentage points on the next melee strike. A miss spends the charge; stepping off ice or into a shallow river does not qualify. | 200g |
| Water Walking | Walk on deep water for eight completed world turns, regardless of the number of steps per turn. While protected, ordinary item use, archery and dry-land movement speed apply; no swimming practice or swimming-triggered powers. A non-deep-water tile restores the reserve. Exhaustion begins normal swimming immediately, with normal swimming endurance charged on the next swim action. | 350g |
| Frostwalker | Freezes water and rivers underfoot into temporary ice bridges, with a shared cracking and melting deadline. Forced displacement can break cracked tiles; see Magical ice under Snow / Cold. | 450g |
| Emberwalker | Allows entry onto lava. Every entered lava tile costs 5% maximum HP (rounded to nearest integer, minimum 1); a stationary turn on lava pays once. Multiple Rush steps pay separately. Ashen Wanderer overrides the damage. | 250g |
| Ashen Wanderer | Lava is harmless; each completed world turn spent actually swimming costs 2% maximum HP (rounded to nearest integer, minimum 1), including Merlings. Walking on water or ice is not swimming. Intrinsic curse, occupying the ordinary curse slot. | 400g |
| Castaway | Once per Temple visit, fatal damage during actual swimming sends the player to a reachable unoccupied safe shore on the same map and Z, before Death Shield is considered. Health becomes 1 + floor(max HP × min(10%, 1% × floor(Swimming / 10))); Merlings count as Swimming 100. If no valid shore exists, the rescue is not spent and normal fatal damage rules apply. Exile does not prevent recharging. | 450g |
| Escape Artist | Prevents Rooted, including clearing any existing root when the artifact is acquired. Web pull distance becomes `max(0, round(normal pull distance × random integer 25–75 / 100) - floor(max(0, player ATK - source ATK) / 5))`. Generic non-web grasp is unaffected; the spider attacks only if the resolved position is adjacent. | 300g |
| Rush | Up to four steps in one turn. Cooldown: 250 turns. | 450g |
| Backtrack | Return to the exact position at the end of the world turn three turns earlier, including stationary turns. Destination must be free and walkable on the same Z and map identity; does not restore HP, items, statuses or time. 500-turn cooldown. | 400g |
| Blink | Randomly choose a free tile reachable within 12 ordinary dry walking steps without opening doors or interacting with terrain. Unknown tiles are eligible. Same Z and map identity only; God Mode does not bypass these restrictions. 500-turn cooldown. | 500g |
| Phantom Trail | Create a stationary translucent double on the player’s current tile for eight world turns, including the activation turn. It is hidden and cannot be targeted while the player occupies that tile. When an enemy attempts a direct attack against the player, it has a 50% chance to target the double instead if it is a legal target within its attack range. Pursuing enemies can also spend their pursuit action attacking the double when they cannot directly attack the player. True Sight and blind creatures ignore it. The double survives attacks. Each fooled enemy grants one surprise opening: +10 critical chance percentage points for the next direct strike against it, also +25% melee damage with Shadow Strike. These half-strength bonuses do not stack with the corresponding full invisible-strike bonuses. 500-turn cooldown. | 450g |
| Forestwalker | +10 concealment percentage points, retain successful cover across one open tile, multiply forest ambush chance by 0.25; woodland-adapted races can prepare a guaranteed dodge (30-turn cooldown). | 350g |
| Unseen | Hide beside cover after a stationary noncombat turn; retain each observer's result along cover and across two open tiles. | 450g |
| One with the Wild | Ordinary beasts respect a forest truce; attacking beasts in the forest disables it for 1,000 turns. Cancels random beast forest ambushes even while the truce is broken. | 400g |
| Farsight | Reveal a wholly undiscovered square on the current map, side `min(6, 4 + floor(max(0, MF)/5))`. Underground it must overlap the connected cavern and cannot include floor belonging to another complex. See scouting below. 1,000-turn cooldown. | 400g |
| Spelunker | At natural cave entrances, sense the size of the connected cave on the destination level, whether it has a deeper passage and another exit. | 200g |

Rush commits its cooldown on the first successful step. Cancelling beforehand
is free. Each step resolves immediately, and traps, collapsing ice, forced
movement and Rooted can end the sprint early. Rush grants no damage bonus.
Animated feedback names the triggering artifact power. A Rush started from a
Scroll of Rush or a wand labels it **Rush**; every other scroll, wand or
artifact power likewise shows its ability name instead of a generic
**Magic!** popup.

Pilgrim and Expedition announce their reward before the XP gain and any
resulting level-up messages.

Farsight uses seeded RNG to choose uniformly among valid squares on the surface
or, underground, among valid squares where at least half the area is normally
walkable terrain (rounded up). If no underground square reaches that density, it
chooses uniformly among the valid squares with the greatest number of walkable
tiles, so narrow tunnels remain eligible. Doors, deep water and other
non-walkable obstacles count toward connectivity but not walkable density;
temporary actors and player movement powers do not influence the density score.
Underground survey connectivity ignores doors, water, lava, obstacles and
actors, but not solid separating walls or void; diagonal contact across two
solid corners does not connect caverns. The square can include rock but not
traversable terrain in a disconnected complex. Revealed terrain stays
discovered; it never adds exploration rewards. On the activation turn’s
completion, a read-only remote scene opens using the regular tile or ASCII world
renderer. Fog of war and player-centered darkness do not obscure cells inside
the vision square; the surrounding world is not shown. Underground living
creatures in the square are shown at their current positions until the next
completed world turn. Closing the view is free and returns to the player’s
ordinary camera; the player can also switch to the world map centered on the
revealed location. The vision never extends combat sight or targeting
permission, and never changes the player’s position. Vision bounds and expiry
are saved; replay resolves the same reveal without opening the UI. No valid
square means no turn or cooldown.

Spelunker surveys the actual matching natural cave entrance on the destination
global level, without changing position, consuming time, or marking terrain
discovered. It counts connected non-wall cells (including water and obstacles),
classified as Tiny (under 100), Small (100–249), Medium (250–499), Large
(500–999) and Vast (1,000 or more). It reports only the presence of a matching
deeper cave stair or fort shaft and other matching upward exits, never their
locations or hidden mechanisms. The entrance's inspection log and arrival
description both expose this information; unrelated complexes and the legacy
Crypt are excluded.

Active powers require identification and are activated from the carried item's
Use action. An invalid or unavailable destination costs neither time nor
cooldown. Ordinary item-use restrictions apply; Rooted blocks Rush but not Blink
or Backtrack. Active powers consume their own shared character cooldown,
continue recovering even when absent, and qualify for Trailblazer reductions.
Forestwalker’s dodge cooldown and the broken-truce cooldown also use this
registry and qualify for Trailblazer.

Rush uses the regular movement keys, mobile D-pad, and adjacent tile clicks or
taps. The active status displays the remaining steps. Press T, Enter or Escape,
or tap the character to finish early. Faraway path requests and unrelated
actions are blocked during the sprint, so they cannot interleave with its
unfinished turn. Every step resolves entry effects, including a separate natural
ice entry check; the final checked ice tile is not checked again during the
single world turn. World timers and scheduled enemy phases still resolve only
once (subject to the ordinary phase modifiers). Rush does not count as ordinary
movement for Endurance or Longstrider; it can prepare Skirmisher and Tidefang
through real movement. Teleports resolve landing effects and discovery, but do
not count as ordinary steps or prepare those movement-based attacks. The
position history, pending sprint, double location and expiry, and unique fooled
enemy IDs are retained across saves and replay. The double does not occupy a
collision tile, trigger traps, move, or change floors; targeted melee,
projectile and direct hostile spell attacks may be diverted, but area damage and
self-targeted enemy spells are not. The opening is spent on the next attack
attempt against that enemy, including a miss, and is removed on the enemy's
death or player death.

Exile, Drifter, Troglodyte, Nomad’s Curse and Never Look Back are intrinsic
curses: they use the cursed naming and resale rules and cannot additionally roll
a periodic curse. Their restrictions apply even unidentified. Other powers,
including Permafrost, can roll a normal curse. Positional and low-health bonuses
are excluded from permanent ATK/DEF/SPD statistics; Drifter's stored MF is
included in ordinary MF. Troglodyte displays its current signed ATK, DEF
and maximum HP modifiers in the player status panel when nonzero. An
unidentified source does not reveal its ability name.

Discovery rewards use genuine first-time map discovery, not camera movement,
quest map hints or magical map reveals. The surface uses a fixed circular radius
of eight tiles centered on the player, independent of viewport and tile size;
enclosed tower rooms obey dungeon line of sight. Underground discovery retains
existing sight geometry, including the mine radius and open tower summit.
Distant light alone does not mark terrain explored. Discovery is applied by
simulation actions, not FOV queries, rendering or UI. Starting sight establishes
the baseline without granting exploration rewards. No-turn movement and normal
floor transitions contribute to the next completed turn's discovery result; God
Mode's visual reveal and no-turn debug floor travel do not grant rewards. Actual
exploration while using God Mode still counts. Pilgrim and Trailblazer retain
partial discovery progress while the relevant power is absent. XP rewards apply
the normal character XP multiplier. Pilgrim reports the actual HP restored in
its exploration reward message when healing occurs. Cooldowns belong to the
character, use absolute expiry turns, and continue ticking when an artifact is
put down; Trailblazer can reduce a running Wayfaring cooldown even if that other
artifact is temporarily absent. All counters, visited depths, temporary Mining
expiry, regeneration history and cooldowns are saved and reproduced by replay.
Copies of a power do not stack except Drifter.

Enemy phase modifiers are additive: start with one phase, subtract each skip and
add each extra phase, then clamp to zero. Poison, regeneration, ice, potions,
cooldowns, fear duration and other world-turn clocks still tick once. Immediate
reactions tied directly to an action (such as mimic ambushes and surprise
retaliation) remain distinct from the scheduled enemy phase. The second phase
uses ordinary AI, not the original targeted bow retaliation, and cannot resolve
a telegraph prepared during the same world turn. NPCs act once. Enemy flight
movement budgets count enemy action opportunities. Windwalker and Elusive can
each hold one step; Windwalker is used first, allowing two successive free
movements. Another turn-consuming action forfeits unused steps. Neither can turn
movement into a free attack, open a door, interact with furniture, or enter a
hidden mimic tile; tile-entry hazards still apply. Skirmisher and Tidefang
sample the same-Z movement and swimming state; forced displacement is not a
qualifying step. These unique charges, Longstrider's count and threshold, and
free steps are stored on the character and replayed deterministically. Removing
the granting trinket clears prepared crit/free-step charges; death clears
prepared combat charges.

### Geomancy — earth and preparation

The Geomancy domain belongs to 23 dwarf-themed trinket bases. Flint belongs
both to Wayfaring and Geomancy; it draws uniformly from the union of their
enabled powers, without weighting either domain. The same trinket eligibility,
identification, pricing and character-owned cooldown rules apply as to
Wayfaring. God Mode's one-time merchant assortment includes one identified
example of each eligible Geomancy power. Powers without useful in-game
behavior are excluded from natural artifact rolls and the testing assortment.
Resonance becomes eligible alongside its first usable active Geomancy power.

| Power | Effect while carried | Price bonus |
|---|---|---:|
| Burst Bending | **Passive.** Changes a targeted Fireball blast to a cross: epicenter plus four cardinal arms, each up to **4 tiles** long (**17 tiles** on open ground). Each arm ends at its first opaque obstruction. Preview, damage, Mimic revelation and visuals use the same shape. | 150g |
| Aftershock | **Passive.** A damaging targeted area spell leaves cracks in its exact affected tiles. After **one intervening world turn**, each current occupant, including the player, takes **floor(0.5 × a fresh damage roll)**. The spell's original victims need not remain. Shockwaves never trigger further shocks or Grounding. | 200g |
| Lodestone | Signals when an actual unexcavated treasure lies within Chebyshev distance **3** on the same Z and map. Eligible sources are placed buried gear/artifacts and the buried treasure-map casket; hypothetical rewards from random sand digging do not count. No direction or exact tile is revealed. The signal changes only when proximity changes, not on every frame. | 200g |
| Resonance | After an active Geomancy power successfully starts its cooldown, reduce the remaining cooldown of **each other** Geomancy power by `20 + floor(effective DEF / 2)` world turns, down to zero. Its own new cooldown stays intact. The reduction occurs once per successful activation, regardless of duplicate trinkets. | 100g |
| Stonemaker | **Active (300-turn cooldown).** Raises one temporary boulder in a random eligible adjacent tile for **10 turns**; no target selection. If no safe tile exists, activation fails without a turn or cooldown. | 325g |
| Stone Circle | **Active.** Places temporary boulders for **12 turns** around the player, retaining exactly one explicitly chosen passable adjacent exit. Existing walls and boulders may form part of the ring. If any required placement is occupied or unsafe, the direction is not available. | 375g |
| Stonepress | **Active.** Choose a direction containing an adjacent boulder. Drive it up to **4 cells** along that direction. A direct collision inflicts **10–20 damage**; a victim trapped against an obstacle takes another **20–30 damage**. Each creature takes the direct impact damage at most once per activation. The boulder stays in the last legal cell. | 400g |
| Petrify | **Passive.** Every damaging direct hit with an equipped melee weapon has a **10%** chance to turn the surviving target, including a boss, into an invulnerable and inactive stone statue for **15 world turns**. Statue occupancy remains unchanged; no forced movement, damage, telegraphed attacks or DOT damage resolves on it. Sprite (or ASCII glyph) becomes gray. This status is independent of Petrifying Strike and Petrifying Gaze. | 600g |
| Grounding | **Active.** Arms the player's next direct damaging hit against an enemy. That individual permanently loses one randomly selected active ability from the eligible catalog, or the charge is consumed with no effect if none remains. Melee, arrows, direct spells, Stonepress and Cragbowl can discharge it; poison, damage-over-time, delayed runes and Aftershock cannot. A 500-turn cooldown begins when armed, and one prepared charge cannot be stacked. | 475g |
| Sounding Stone | **Active.** A noisy strike records the final positions of grounded creatures that actually move within **6 tiles** over the next enemy turn, including behind rock. One-turn ground-ripple markers expose no species, statistics or permanent map discovery; they vanish before the next turn. Flying, ethereal and swimming creatures do not produce echoes. | 300g |
| Earthmaw | **Active.** Swallows grounded, non-ethereal **T1–T4** enemies within **3 tiles** for **3 world turns**; each has **10%** chance to resist. Active flight and water protect a target, but sleeping flyers can be swallowed. On each success, if the exact **(X,Y,Z−1)** cell exists, is safe, and is unoccupied, a separate **20%** roll transfers the same creature to that global floor. Without a legal landing it stays buried at its original position. The spell may be used in the Tower. | 550g |
| Cragbowl | **Active.** Launch the **nearest visible boulder** at the **nearest visible enemy**, chosen separately by Chebyshev distance and then Y/X. A blocked route cancels without spending a turn or cooldown; another rock or target is not substituted. The primary victim takes **30–50 damage**, and each creature immediately behind it in the flight direction takes **floor(damage × 0.5)**. The rock shatters; surviving victims are pushed up to **2 cells** if the line has room. | 475g |
| Runic Fuse | **Active.** Consume Fear, Fireball or Chaos to inscribe a one-use proximity rune at the player's current world position. A creature entering the rune or any of its eight neighboring cells activates it. Fireball can harm the player; Chaos from a rune excludes the player. One armed rune per character, persisting off-floor and through saves. | 425g |
| Runebound Aegis | **Active.** Consume Fear to inscribe a currently equipped shield. Its next successful melee block releases Fear, even if the shield is later unequipped and re-equipped. One charge per shield, with no overwrite. | 425g |
| Spell Cairn | **Active.** Hold up to two ordered compatible scrolls. Each loading costs **1 turn** and is allowed during cooldown. Releasing them sequentially takes **1 turn** total; successful first release starts **500 turns** of cooldown. A blocked second spell remains stored, without undoing the first. | 550g |

Burst Bending affects Fireball without changing its single-epicenter
selection or range. A wall stops an individual arm, not the other three.
The actual affected cells are captured at the instant of casting; an
Aftershock uses that saved footprint even if the player removes the trinket,
leaves the floor or changes equipment before the secondary blow. Cracks are
shown only on already visible cells and never reveal undiscovered terrain.
Their appearance is a telegraph, not a second targeting action.

Aftershock is scheduled in absolute world turns. It survives save/load,
replay, changing floors, and ordinary death without permadeath. Targets are
looked up on its original global Z and level kind, not on the player's
current map. Each living occupant receives a new damage roll from the
original spell's profile. Magical immunity, temporary petrification and
Earthmaw burial protect their respective creatures. Secondary damage may
kill enemies and grant normal credit; off-level loot stays at the victim's
location instead of entering the player's inventory. Neither an Aftershock
nor a rune's delayed effect discharges Grounding. The quake emits one
meaningful log message, not one message per cracked tile; an unidentified
artifact never announces the hidden passive by name.

When identified Grounding strips a visible enemy of an ability, the combat log
uses its display name, such as **Petrifying Gaze** or **Curse**.

A power's shared cooldown is stored as an absolute character turn, even while
its trinket is absent; Geomancy activations use a base cooldown of **500 turns**.
Only a completed artifact activation may begin that cooldown. Cancelled or
blocked uses and unidentified artifacts have no effect on turns, cooldowns or
RNG. Resonance still responds to successful scroll casts, but not exploration,
passive triggers, loading an item or prepared spell effects firing later.
Wayfaring's Trailblazer still reduces only Wayfaring cooldowns. Lodestone's
current signal is derived from the world and re-established silently when a
save loads; it is not persistent state.

Active powers require identification. Stone Circle and Stonepress present
legal directions before committing; choosing or cancelling costs no turn,
cooldown or RNG. Cragbowl selects its rock and foe automatically, with no
fallback if the chosen line is blocked. Stonepress and Cragbowl cannot attack
from the Temple's sacred ground. A successful cast spends one player turn.
The inventory closes before the cast; a stone attack announces its launch
before any damage, kill, XP or loot messages. Stonepress slides the boulder
one tile at a time, pushing creatures along its path. Against a pinned victim
it lunges forward and settles back in its last legal cell. Cragbowl uses the ordinary
projectile flight and impact-delayed death visuals: the defeated creature
remains on screen until the stone arrives, but combat, RNG, world turns and
replay resolve immediately and independently of animation time. One activation
message and popup appear per cast, plus ordinary combat feedback when
needed. The same power shares its cooldown across copies; Resonance shortens
other Geomancy cooldowns only after a committed cast. An impulse that changes
no other cooldown stays silent. Movement does not create per-tile messages.

Temporary boulders block movement, sight and projectiles like natural stones.
Both natural and summoned boulders can be driven or thrown. Moving a summoned
boulder preserves its original expiry, while moving a natural boulder updates
its exact underlay at every location. A thrown boulder disappears, leaving the
correct original floor and no mining rewards. Enemies pushed by a thrown stone
stay on their current Z; blocked diagonal corners, walls and occupied landings
prevent displacement. On-entry traps and hazards resolve after all displaced
creatures have distinct reserved coordinates. Both stone attacks deal direct
artifact damage, not melee-weapon hits; they do not train weapon proficiency.
Their attacks can discharge a prepared Grounding hit.

Petrify expires by the global world-turn counter even while its victim is
offscreen or the player changes Z. A statue cannot pursue, receive damage,
be displaced or execute queued attacks; one transition message marks the end
when the creature is visible. Petrify does not overwrite other petrification
statuses, and its timed state is stored on the individual enemy.

Grounding is character-owned while armed and is cleared on death, even
without permadeath. The suppressed ability list belongs to each surviving
monster, not to its species or bestiary. It survives saving, loading, replay,
and movement between global Z-levels. Eligibility is a data-driven list of
active behaviors; innate traits and passive resistances are not removable.
Previously prepared actions using the lost ability are cancelled. The power
is discharged even by a target with no eligible ability, without an extra RNG
roll. With multiple direct spell targets, the closest actually damaged target
to the epicenter takes the charge, with stable Y/X ties, independently of the
spell's normal damage roll and iteration order. Stone collisions discharge it
on the first damaged victim; damage over time and secondary spell echoes do
not. Combat feedback occurs once on discharge, not on subsequent turns.

Earthmaw wakes and alerts eligible enemies, including those that resist.
Each failed resistance roll deals **5–10 damage** before burial. Immunity
and Death Shield apply. A lethal hit grants normal kill credit on the cast
floor. A buried survivor retains its alert state even if it falls a floor.

Earthmaw marks swallowed enemies with a world-turn expiry rather than
creating a separate dungeon or enemy copy. A buried creature is unavailable
to AI, attacks, spells, poison and forced movement, but its cracked tile reserves
the actual cell until emergence. It uses the same ground cracks as Duiwel’s
Rupture and shows no enemy name, statistics or per-turn notifications. At expiration it resurfaces at
the same X/Y, whether or not the player is on that floor. Mounds do not
move aside for stair arrivals. A successful depth transfer changes only Z,
floor identity and the corresponding cave reference. HP, ID, gear, lost powers
and quest identity survive, and the transfer grants no XP or loot. Swallow
feedback does not identify or count transferred creatures separately. The
legacy Crypt map is excluded from transfers. Each eligible target consumes
one resistance roll; the descent chance is rolled only for a legal lower
landing. All successes share one cast message and cooldown. An activation
with no eligible enemies costs no turn, RNG or cooldown.

Casting shakes the view and sends a ground ripple to the edge of the 7×7
area centered on the caster. Visible victims stay in place through the shake,
then sink into fissures at their original positions.
A brief label names the creature and distinguishes burial, a fall to the floor
below, or resistance.

Sounding Stone records enemy movement during the committed player action,
then displays only the observed locations until the next world turn. It does
not scan stationary actors or reveal hidden terrain. Its brief detection
window and traces survive save/load and replay without extra messages.

Runic Fuse inscribes one prepared spell at the player's current **X/Y/Z**
and level kind. It consumes the source scroll when inscribed and replaces any
previous rune only after successful validation. Existing adjacent creatures
cannot trigger it without entering a qualifying tile. Triggers from ordinary,
forced, and Chaos movement use settled occupancy; the rune is disarmed before
resolving its effect, so Chaos cannot trigger the same rune again. Fireball
captures its exact footprint and whether Burst Bending and Aftershock are
active at inscription time. Its stored pattern is unchanged if those trinkets
are lost later. An activated rune uses one readable log message and a brief
popup, not per-tile messages. Neither the delayed activation nor damage
starts another cooldown or discharges Grounding.

Runebound Aegis stores its spell on the **specific shield instance**, not the
trinket or the character. It consumes a Fear scroll during inscription and
begins cooldown at that time. A real melee block qualifies even when some
damage penetrates; glancing hits, dodges, and absorbed non-blocks do not.
The shield finishes handling the initial hit before the stored Fear fires.
Unequipping, trading, or stealing the shield retains its inscription; merely
carrying it does not give a monster a player-style shield-block ability.

Spell Cairn stores **two ordered scroll payloads** on each individual trinket.
Fear, Chaos, Invisibility, Death Shield, Homecoming and Wayfaring qualify;
Fireball (target selection) and Identification (item selection) do not.
Two identical non-travel scrolls are allowed, but at most one Homecoming or
Wayfaring can be loaded into the same Cairn. The character owns at most one
Wayfaring in total, either loose or inside any Cairn. Loading moves that
single scroll without duplicating its destination. A Cairn storing Wayfaring
is bound to the character and cannot be dropped, sold, stolen or left with
ordinary death remains until the Wayfaring has been released. Reloading a
second Cairn does not circumvent the shared Spell Cairn cooldown.

In the identified artifact's inventory row, the Cairn shows a compact slot
count and stored spell names. Choosing a compatible scroll from the single
`+ Scroll` selector immediately loads it and spends one turn; there is no
separate Load confirmation or expanded list of per-scroll buttons. **Release**
uses the stored spells and is disabled during the shared cooldown. **Inspect**
shows the full ordered contents, including on touch layouts. Unidentified
artifacts neither expose their slots nor offer these controls.

The first blocked release preserves both scrolls, turn and cooldown. After
the first spell succeeds, its scroll is removed, the shared Cairn cooldown
begins, and Resonance triggers once. The second spell checks the *updated*
world after the first completes, including asynchronous travel and landing
hazards. A blocked second scroll remains in the first available slot; the
first spell and single-turn cost are not rolled back. The entire sequence is
one replay decision, and loading scrolls never triggers Resonance. An
ordinary Homecoming updates a loose Wayfaring destination or creates one if
none exists. If Wayfaring is bound inside **any** Cairn, Homecoming preserves
its original destination. Its travel still respects exact map identity and
landing rules; no physical vertical connection may change X/Y.

Stones may be mined with a Pickaxe or expire at
their scheduled world turn. Mining, movement and expiry restore each stone's
recorded underlying tile, never a guessed default floor. Temporary stone IDs,
positions, progress and expiry turns belong to the world and persist through
save/load and replay, including stones left on other Z-levels. Rendering and
animation never determine expiration or consume game RNG. Each global chain
level and its matching cave masks share the same terrain mutation; legacy
Crypt 2 remains a separate map exception. Stone colors and popup presentation
do not affect gameplay determinism.

### Craftwork — dwarven artifact powers

A carried Craftwork trinket or an equipped Craftwork weapon, bow or shield
grants its passive power even before identification. Extra copies of the same
power do not stack. Anvil Echo and Reforge can roll on shields and Craftwork
trinkets. Forked Shot can roll on bows and Craftwork trinkets.

- **Anvil Echo** carries the final damage of a damaging GRACE follow-up to the
  other visible enemy nearest the initial target, with random tie-breaking.
  Overkill carries the full damage. The echo bypasses the second enemy's DEF,
  avoidance and damage immunity. A kill grants ordinary XP and loot and skips
  additional kill powers. Price bonus is 475g.
- **Forked Shot** spends two arrows in one action when available. A random
  visible enemy adjacent to the primary target gets the second arrow if it is
  within bow range and has a clear shot from the player. Both arrows launch
  together, and each target resolves a separate attack with its own bow
  effects. Against one target, the arrows share the accuracy, glancing and
  critical checks. On a hit, each arrow rolls its own damage and shows a
  separate damage number. Bow effects resolve once against that target.
  Venom Gland coats the primary arrow only. The last arrow in the backpack
  fires normally. Price bonus is 525g.
- **Masterwork** maximizes the ordinary damage roll of a primary strike with
  a melee weapon or a primary bow shot against an enemy at full HP. It bypasses
  accuracy rolls, dodges and blocks. DEF, immunity and the ordinary critical
  rules still apply. Bare fists, GRACE follow-ups and secondary shots use
  ordinary damage rolls, including a second arrow against the same target.
  Price bonus is 650g.
- **Reforge** reduces running Craftwork ability cooldowns by five turns after
  an ordinary block with the equipped shield, with a floor of zero. Shields Up
  interceptions do not trigger Reforge. Price bonus is 575g.

**Call to Arms** spends one turn and starts a shared 400-turn cooldown.
An identified trinket requires at least two spare non-artifact melee weapons
in the backpack. Weapons from the backpack rise onto free neighboring tiles,
then visible weapons on the current floor fill any remaining places, up to four
active weapons total. A weapon under an enemy needs a free neighboring tile.
The power raises the largest group that fits. If fewer than two can rise,
activation spends nothing. Price bonus is 400g.

From the player's next turn, each weapon takes one step or makes one attack.
Weapons are opaque as they glide between tiles and lunge in melee, with combat
feedback timed to the impact. Movement and damage resolve immediately in the turn.
It chooses a visible enemy with the shortest route to an attack tile, using
a seeded roll to break ties, or follows the hero if no enemy is reachable.
On the surface, targeting uses the fixed sight radius and line of sight.
Time Shift freezes the weapons. They block movement and let projectiles and
magic pass. They can fly over water, over the grotto's Fort shaft, and beyond
the edge of the tower roof. Walls and closed doors stop them. Bump an
adjacent weapon to return it to the backpack
in one turn. The active group has no duration limit and survives loss of the
trinket.

| Weapon tier | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Base hit chance | 60% | 70% | 80% | 90% | 100% |

An improvised starting weapon without a tier uses tier 1. After the tier
roll, enemies can still evade or be protected by immunity.
A damaging hit deals `10 + 1.5 × weapon ATK` before the weapon's own crystal
bonuses, ignoring DEF. Round the final value to the nearest integer.
A miss or a hit for zero leaves the weapon active. After a zero, it tries
another reachable enemy first. A damaging hit consumes the weapon unless
Maker’s Mark returns that instance to the backpack. Kills grant the usual
XP and loot and skip additional on-kill powers.

When the hero changes floors or dies in non-permadeath, the weapons drop at
their own positions. A weapon over deep water sinks. A weapon above the Fort
shaft in the grotto drops directly to its Fort landing at the same X/Y.
Outside the tower, a weapon falls through open air to the first tile below
at the same X/Y, as far as the surface. Deep water sinks the weapon, and
solid walls or other impassable landings leave no weapon to collect.

**Shields Up** requires an identified trinket and at least two non-artifact
shields in the backpack. It spends a turn and randomly raises as many of those
shields as will fit, up to four total. The equipped shield stays in hand. Copies
share a 400-turn cooldown. Raising more shields requires at least two free
positions and two spare shields. Price bonus is 450g.

Each direct physical enemy attack, including arrows and thrown stones, is
intercepted by one randomly chosen orbiting shield before dodge, block or
personal DEF. The shield absorbs the entire blow and any effect carried by
it. Compare the damage roll before personal defenses, including any critical
bonus, with the chosen shield's own DEF. That shield's inlaid crystal can reduce
the damage before the comparison, without intermediate rounding. Damage equal
to or greater than its DEF shatters the shield. A shield's Amethyst can react
to the melee attack it intercepted. Attacks redirected to a phantom and
nonphysical damage leave the orbit untouched.

The shields stay opaque even while the player is invisible. They keep orbiting
while the player stands still. The orbit follows the display's frame timing
and can advance without repainting the world. The shields follow the hero between
floors without a duration limit, even after the trinket is lost. A specific shield
can be recalled to the backpack from the inventory in one turn. On non-permadeath,
the shields drop at the player's death coordinates and can be picked up.

Craftwork services require an identified trinket with the appropriate
power and access to a Dwarven Workshop.

- **Salvage** dismantles a qualifying non-artifact weapon, shield or armor
  from the backpack. Metal armor, including Brass Armor, and gear with a
  substantial metal component qualify. Bows, spears, lances, Kanabo Club,
  and gear made chiefly from cloth, leather, bone or chitin are excluded.
  The selected item's tier determines the number of Iron Pieces. Each
  piece sells for 10g and has its own inventory icon. An inlaid crystal can be recovered with the metal.
  Price bonus is 100g.
- **Maker’s Mark** permanently gives a non-artifact melee weapon in the
  backpack +2 ATK and +1 GRACE and makes it magical. Each weapon can be
  marked once. It returns to the backpack after dealing damage through
  Call to Arms. An unowned weapon gains the suffix `of <player name>`.
  A weapon with an existing owner retains that name. The shared cooldown
  starts at 1000 turns when the mark is completed. The mark adds no separate
  trade premium to the weapon. The trinket power's price bonus is 300g.
- **Crystal Inlay** consumes one crystal and sets it permanently into a
  nonmagical weapon, bow, shield or armor from the backpack. The equipment
  becomes magical. A melee weapon can receive Maker’s Mark after an inlay.
  Each inlay adds the loose crystal’s sale value to the equipment’s trade
  value. Price bonus is 350g.

| Crystal | Melee weapon or bow | Equipped shield or armor |
|---|---|---|
| Quartz | +1 ATK for melee or +1 Ranged ATK for a bow | +1 DEF |
| Amethyst | 20% on a damaging hit to confuse for 3 turns | 10% when struck in melee to confuse the attacker for 3 turns |
| Topaz | 15% on a damaging hit to slow for 4 turns | 50% to resist Slow |
| Aquamarine | +25% damage when the player or target is in unfrozen water | 15% less physical projectile damage |
| Emerald | +25% damage against an already poisoned target | 25% to resist a new poisoning |
| Sapphire | Ignore 25% of the target’s DEF | 15% less damage from a direct magical attack |
| Ruby | +25% damage at or below 30% of the player’s maximum HP | 10% less direct damage at the same HP threshold |
| Amber | 15% on a damaging hit to root for 1 turn | 50% to resist rooting |

Armor and shield inlays contribute separately. Their reductions against a
given hit add together. Resistance chances are independent, so two Emeralds
resist 43.75% of new poison applications. Amber uses ordinary rooting, which
leaves attacks available. The Ruby threshold is evaluated before the hit.
A bow’s inlay acts on its arrows. With Forked Shot, each independently hit
target can receive the inlay’s effect. Two arrows concentrated on one target
resolve the crystal effect once. Quartz modifies the equipment’s own stat.

**Maker’s Madness** tracks one forging urge for the character. It awakens
after 600–1000 turns carrying any copies, including unidentified ones.
Each world turn counts once while carrying at least one copy. The count
pauses when the last copy leaves the backpack. After awakening, 400 world
turns are available to start at a Workshop, even while the trinket is out of
the backpack. An active urge displays the remaining world turns in the HUD;
unidentified sources use a neutral warning and badge. After the first forge
begins, the badge indicates the Workshop session rather than a countdown.
Reforge's cooldown reduction does not affect this cycle. Price bonus is 325g.

Choose a non-artifact weapon, bow, shield or armor from the backpack.
The first forge takes five turns and trades the equipment and its
modifications for a random prefixed melee weapon one tier higher, up to
tier 5. Untiered improvised weapons count as tier 1. The weapon waits on
the anvil. Taking it ends the session without spending a turn. A reforge
takes five turns, keeps the tier and changes the weapon base, the prefix
or both. Successive reforges cost 1, 2, 3 and so on Iron Pieces per
operation. The anvil holds a single weapon.

Beginning the first forge in time binds the session to that Workshop.
After an interrupted first forge, the source equipment is intact and the
player can retry while still within reach. Taking damage during a reforge
ends the session, returns the previous weapon to the backpack and leaves
the Iron Pieces intact. Leaving the Workshop also ends the session and
returns any ready weapon. Closing the panel leaves the session available
while the player remains within reach.


### Profanum — mundane tricks

Profanum belongs to 40 trinket bases. Each can roll any of the 15 powers
without an additional domain roll. Profanum trinkets grant no independent
base stat bonuses. Passive powers work while carried, including
before identification, and duplicate copies do not stack.

| Power | Effect while carried | Price bonus |
|---|---|---:|
| Arrow Catcher | After successfully dodging or evading an ordinary enemy arrow, roll a 25% chance to recover one arrow in the backpack. The shooter still spends its ammunition. Stones, spells, glancing hits, absorption and shots diverted to a phantom do not qualify. | 200g |
| Feast | Berries, Fresh Fish and cooked meals consumed within reach of a burning campfire or Dwarven stove grant 50% more total food recovery. Existing racial rules and regeneration speed still apply. | 150g |
| Drunken Courage | Drinking dwarven ale while carrying the trinket grants +2 effective ATK and reduces melee and ranged hit chance by 15 percentage points, instead of alcohol-induced movement redirection. The latest drink determines the mode for the whole remaining duration. | 100g |
| Leaky Quiver | **Active.** All visible arrow and small-stone shooters within Chebyshev distance 5 and direct line of sight lose their remaining ammunition. Arrows fall beneath each shooter; small stones are lost. Large boulders and magical projectiles are unaffected. Cooldown: 300 turns. | 300g |
| Tripwire | **Active.** Join two visible solid supports with a straight or 45° span across 1–4 empty walkable tiles. The first grounded, corporeal enemy to enter the span trips and loses its next two action opportunities. Cooldown: 100 turns. | 100g |
| False Alarm | **Active.** Place a sound in a visible 2×2 area within 10 Chebyshev tiles. All non-passive enemies within 15 Euclidean tiles of its nearest cell hear it. Cooldown: 100 turns. | 100g |
| Playing Dead | Feign death for up to 20 turns. Cooldown: 300 turns. | 300g |
| Impersonation | **Active.** Choose a previously slain humanoid species from the Bestiary and assume its ordinary appearance for 25 turns. Unalerted members of the same species ignore the player until they recognize the disguise within one tile. Cooldown: 300 turns. | 300g |
| Chameleon | **Active.** Assume the appearance of a random distinct base item type from the backpack for 25 turns. Unalerted beasts and humanoids overlook the player unless the item type occurs in their base species loot table or they recognize the disguise within one tile. Cooldown: 300 turns. | 350g |
| Grease | **Active.** Cover dry walkable tiles in the wall-clipped Fireball footprint for 50 world turns. A susceptible actor entering the area has a 33% chance to fall. Cooldown: 200 turns. | 250g |
| Sleep | **Active.** Put susceptible tier 1–3 enemies within Chebyshev distance 5 to sleep for 20 world turns (25 for Wyrdlings), even outside sight. This includes ranged enemies. The message log names visible creatures that fall asleep. Cooldown: 300 turns. | 300g |
| Kleptomania | **Active.** Lure a random visible tier 1–4 humanoid within Fireball range with one random eligible backpack item dropped beneath the player. Cooldown: 300 turns. | 200g |
| Unbuckle | **Active.** One random visible tier 1–4 humanoid within Chebyshev distance 5 drops its worn armor, losing the armor's stat modifiers. The armor lands on the enemy’s exact world tile. The usual disarm artifact-conversion rules apply. Cooldown: 400 turns. | 300g |
| Mischief | Each successful activation of an active Profanum power reduces every other running active Profanum cooldown by 20 turns, to a minimum of zero. | 75g |
| Juggler | With a melee weapon and a compatible spare, gain +1 GRACE. Each initiated melee attack cycles to the next compatible weapon, adding 10 percentage points of hit chance and 10% direct damage. | 300g |

Each active power has its own character-wide cooldown, shared by all
copies. Losing the item does not reset its deadline. Mischief applies once
per confirmed activation while carried, even if Kleptomania drops its
source as bait. It affects other active Profanum powers, including those
whose items are no longer carried, but not the triggering power or other
domains. It does not trigger on failed activations, passive effects, or
later trap triggers, and announces itself only if it shortens a deadline.

A single Tripwire can exist across all floors. It stays armed until triggered,
replaced, or a support is removed or moved. It also triggers on forced entry.
Flying and ethereal enemies pass over it, and players can cross safely.
Tripped enemies stay on their tile. Immediate reactions are blocked, and the
counter advances only when the enemy would receive an action opportunity.
The wire and remaining knockdown actions persist in the world save.

False Alarm assigns one investigation per listener. The existing noise AI
looks for a reachable cell in the square and spends up to 2–6 movement turns
following the sound. Walls block travel and allow sound to pass. Direct
pursuit and combat take precedence over investigation. The sound identifies a
location independently of the player's position. Hearing a false alarm does not
set the player-directed Alarmed status. Unaware listeners investigate even on
the surface, unless they can acquire the player within their normal aggro range.

The standard Grease footprint is 5×5 without the four corners. Burst Bending
changes it to the same cardinal cross as Fireball. Only one Grease area can
exist across the world, and another successful cast replaces the old area.
Placement deals no damage. Entry rolls once per tile entered, including
forced movement. Casting under a creature or standing still causes no roll.
Undead, ethereal, airborne and already prone creatures are immune.

Grease uses the same two-action knockdown as Tripwire. A prone player
cannot dodge, and movement or Wait spends a recovery turn in place.
Falling clears queued movement and auto-path, so the player chooses a new
step after standing. Grease and remaining recovery actions survive saves
and replay, including when the area is on a different Z level.

Sleep is separate from natural Wyvern sleep. Undead, constructs and ethereal
enemies are immune. Casting does not require a visible target or reveal
unseen creatures, including Mimics. The activation counts toward the duration
even without victims. Affected enemies are grounded and marked `zzz`; they
cannot take turns or perform immediate reactions. Effective HP damage or a
nearby combat alarm wakes them before expiry; ordinary detection, a miss or
a zero-damage hit on the sleeping enemy does not. Waking restores their flight
ability if applicable. Sleep deadlines persist across Z-levels and saves.

Kleptomania requires an empty legal drop tile. The target cannot already be
following bait or escaping with stolen loot. Eligible unequipped backpack
entries have equal selection probability; one unit is dropped, preserving
its properties. The lure stays on its original tile and overrides ordinary
pursuit. The humanoid follows legal paths, can attack the player if physically
blocking the bait, and waits through temporary congestion. Disconnected
terrain, player aggression, death or removal of the bait cancel the lure.
Once acquired, the item becomes stolen loot and triggers a new 40-step Thief
escape; any prior stolen items are retained. The lure and loot are persistent,
and pursuit is suspended while the player is elsewhere.

Playing Dead stops living enemies' pursuit, including attackers already chasing
the player. It leaves Alarmed intact. True Sight, undead and constructs ignore
the pose.
They resume normal wandering, while immune enemies can attack the prone
player. Waiting advances ordinary world turns, including hazards and food
regeneration, and is allowed beyond the normal consecutive-wait limit for
the duration. Another gameplay action, movement or actual HP loss ends the
pose immediately. The first turn is the activation turn.

Impersonation and Chameleon use one shared disguise; the newest replaces
the previous one. Appearance does not change race, stats, collision, sight
range or the player's position. Chameleon's random choice is uniform over
distinct base types, not stack counts; artifact powers and item modifiers
do not distinguish types, and its appearance is independent of later
inventory changes. Only species-specific configured loot is considered,
not worn equipment, rare artifacts or general loot drops.

Neither disguise fools aware, Alarmed or True Sight enemies. Recognition
requires direct sight on the same floor within one Chebyshev tile, including
diagonals. It is remembered by that enemy for the rest of the activation,
not shared with all monsters. Invisibility and forest concealment continue
to follow their own rules. A player attack, even on a miss, or an offensive
active power ends the disguise. Tripwire, Grease, False Alarm, and ordinary
movement, including floor transitions, preserve it. The timers, chosen form
and recognized enemies survive saving and replay; losing the trinket does
not by itself cancel an ongoing effect.

Juggler cycles through compatible backpack weapons in order, puts the old
weapon at the end of that cycle, and leaves unrelated slots in place. Shields
exclude two-handed weapons from the cycle. The switch occurs even on a miss
or an immune target. It spends no extra turn. Follow-up strikes keep the
current weapon and use their ordinary hit and damage rules.

Leaky Quiver requires an identified trinket and at least one eligible shooter
outside sanctuary. Empty, hidden or obstructed targets do not qualify.
A successful activation costs one turn and shares its cooldown across copies.
Loss of ammunition immediately returns a shooter to melee behavior. The
assigned shooter role remains, so its normal independent bow-drop roll still
applies at death; the spilled arrows cannot drop a second time.

### Cunning — tactical artifact powers

Cunning is an additional domain on Badge, Hairpin, Hood, Horn, Knot, Lantern,
Mask, Mirror, Rope, Seal, Token and Veil. Each can roll any Cunning power
alongside its other domains. The identified power appears in bright carmine.
The two aimed powers require identification and cost one turn to use.
Enabling God Mode supplies one identified test trinket per Cunning power,
including for a character whose earlier assortment lacked Cunning. Samples
follow the ordinary stock order. Bought samples are never replenished.

- **Whirling Razor** sends an unblocking razor along a visible line of 2–5 tiles
  on the current floor. It moves one tile per world turn, starting on activation,
  for up to two round trips. Each step can hit an enemy, and an enemy entering
  the blade's current tile can also take damage. The lane can cross water
  but closes when a new obstruction blocks the next step. A blade on another
  floor pauses and expires after 24 turns. In tile mode it spins independently
  of map redraws and freezes during stopped time. ASCII mode uses a glyph.
  Cooldown 135 turns, price bonus 425g.
- **Springplate** arms an empty, visible floor tile within 5 tiles. The first
  grounded, corporeal enemy to take a step onto it takes damage. A surviving
  enemy can be pushed one tile along its direction of travel, including onto
  another trap or into Whirling Razor. Occupancy, walls, diagonal clearance,
  forced-move hazards and rooting all apply. The plate expires after 30 turns.
  Cooldown 80 turns, price bonus 325g.
- **Backtrail** arms a barb on the tile the hero leaves with a voluntary
  turn-consuming step, if this takes the hero out of reach of a visible adjacent
  enemy. The first grounded, corporeal enemy to step on that tile during the
  next five turn responses takes damage and consumes the barb. Untriggered
  barbs expire after those responses. The damage popup and hit effect appear
  at the impact without changing when damage resolves.
  Five-turn cooldown, price bonus 450g.
  Tile mode shows Springplate as a bronze pressure plate and Backtrail as
  a cluster of spikes on the ground. ASCII uses ◆ and × respectively.
- **Crossfire** extends an ordinary dodged arrow or stone along its original
  line by up to 4 tiles past the hero. It can hit the first visible hostile
  creature directly behind the hero. Walls and other occupants stop the shot.
  Arrow Catcher takes priority if it catches the arrow. The shot inherits its
  original ATK and rolls against the new target's DEF. Price bonus 475g.
- **Break Tempo** interrupts a surviving enemy's prepared ability when a
  direct melee strike or arrow damages it. The enemy starts that ability's
  normal cooldown and can still take ordinary actions. With no prepared ability,
  the hit knocks the foe down for its next action using the same rules as
  Tripwire. An already incapacitated foe without a prepared ability does not
  spend the power. Burrow cannot be interrupted underground. Both outcomes
  share an 18-turn cooldown. Price bonus 525g.

Whirling Razor and Springplate use the ordinary damage roll with ATK of 13 and 18 respectively,
plus one per four hero levels. The barb uses 10 ATK plus one per five levels.
These indirect hits award ordinary XP and loot and do not trigger weapon or
kill powers. Allied, passive, ethereal, protected and buried targets are
treated according to the ordinary restrictions on physical combat. The blade
and traps never advance during stopped enemy actions. Devices retain their
floor and absolute expiry across save and replay, and are cleared at death. The blade's
absolute expiry applies even while the hero is on another floor.

### Omens — signs and prophetic visions

Omens belongs to 25 trinket bases, including Orb, Rune, Hexagram and Idol,
which also belong to Geomancy. Carried trinkets grant their passive powers
without identification; identical powers do not stack. Signs are visual
information, never additional sight, discovered terrain, or targeting range.
They use world coordinates and current level identity, including the legacy
Crypt exception, independently of camera position or screen size.

| Power | Rule |
|---|---|
| Premonition | A single `!` appears beside the player while an unseen enemy on the current level is actively pursuing them. It reveals neither direction nor count. Enemies retreating, distracted by a phantom, or no longer pursuing do not qualify. |
| Death Omen | A floating skull points toward the nearest living enemy within 10 tiles whose effective combat strength (ATK + DEF + SPD + GRACE, using the existing strength comparison) exceeds the player's. |
| Fortune Seeker | A floating chest points toward the nearest unopened chest within 10 tiles. An unrevealed mimic counts exactly like a real chest. |
| Prophetic Dreams | A safe, uninterrupted rest turn by a lit fire may reveal a completely unknown square of terrain and the creatures in it. The square uses Farsight's size: 4×4, plus one tile per side for each 5 MF, up to 6×6. Underground, the square must belong to the connected accessible region. In the Tower, it is on the surface, outside the Tower footprint. Dreams do not occur on the surface. Full-HP rest is allowed if a vision is possible. Only successful visions spend the once-per-sleeping-Z allowance. |

Directional signs use one of eight directions and are drawn five tiles away,
with stable coordinate tie-breaking and a visual offset when signs overlap.
They stay inside the viewport and may appear over walls or unknown terrain.
Appearance of a sign produces one message and popup; unchanged signs never
repeat the message. Hidden artifact names remain concealed in the message
log; the animated popup still names the triggering power.

A successful dream opens a remote vision of the actual target level and
stops queued rest. Creatures are visible in the vision until the next turn;
terrain discovery remains permanent. Hidden wall ambushers and underground
burrowed creatures remain concealed. The view does not reveal ground items,
change the player's Z or position, extend combat FOV, or consume render RNG.
Dream allowances and active vision state are stored in the save and replayed
from the rest action. Closing or viewing the vision does not consume a turn.

### Omens — combat fortune

| Power | Rule |
|---|---|
| Second Chance | After an ordinary melee or bow miss, or a fresh failed concealment roll, a 50% chance grants one retry with the original probability. It neither repeats the attack action nor spends another arrow; immunity, active evasion and cached concealment are unaffected. |
| Foresight | An ordinary final miss on a GRACE follow-up marks its target. That foe's next direct attack against the player misses automatically, before other dodge resources are spent. |
| Cruel Destiny | A final ordinary miss or active enemy evasion marks any surviving target. The next damaging hit that actually rolls a weapon's random power spends the mark and doubles the power's base proc probability (cap 100%). A weapon without an eligible proc (e.g. Soul Eater on a nonlethal hit), or a zero-damage hit, preserves the mark. Other gear, ordinary critical rolls, and incidental secondary random choices are unaffected. |
| Fortune's Veil | Each fresh successful concealment roll adds +10% surprise damage, at most once per player turn, to a maximum of +50%. Cached rolls never add charges. The next attack attempt against an unaware foe, a foe unable to see the player, or a foe distracted by a phantom spends all charges, even if it misses. The bonus multiplies direct damage before prepared flat bonuses. |

Foresight and Cruel Destiny marks are independent per enemy, never stack,
and persist across levels and loss of aggro until used, the enemy dies, or
no copy of their power remains carried. Foresight does not spend a mark on
an invalid shot or attack diverted to a phantom. Cruel Destiny boosts
melee weapon procs including Lifesteal and direct-kill Soul Eater, and the
bow's Crippling Shot; it does not boost poison duration or other secondary
random choices. Fortune's Veil progress clears when its last trinket is
lost. Its status and messages conceal the power before identification.
All counters and enemy IDs are saved; combat rerolls use gameplay RNG only.

### Omens — borrowed fortune and risk

| Power | Rule |
|---|---|
| Borrowed Luck | An identified trinket can be activated for one turn, with a 500-turn cooldown. The next 20 direct attack attempts gain +10 percentage points to the player's critical chance and enemy miss chance, then the next 20 attempts take −5 percentage points to both. The full phase applies to each attempt; the next attempt changes phase. Misses, immunity and active evasion count; redirected phantom attacks, interrupted attacks and environmental damage do not. GRACE strikes count separately; Second Chance retries do not. |
| Tempting Fate | Below 50% current effective maximum HP, gain +2 MF for player-credited enemy loot and +5 percentage points to direct attack critical chance. Below 25%, gain +4 MF and +10 percentage points instead. At exactly 25% or 50%, the higher HP tier applies. The MF bonus does not affect the global MF stat, chests, disarm conversion or other loot. |

Borrowed Luck cannot be activated again until both its debt and its cooldown
are finished, including after dropping or selling the trinket. The cooldown
is per power, independent of other domains. Its phases and remaining attempts
are saved, and no UI read or animation changes them. Tempting Fate is evaluated
from actual HP; its status and transition messages respect identification.

### Omens — prepared fortune

| Power | Rule |
|---|---|
| Twist of Fate | Activate the identified trinket for one turn (400-turn cooldown). The next enemy melee or ranged critical that reaches the player becomes an ordinary hit, before damage reductions. Glancing hits, shield blocks, God's Chosen, dodges and Sacred Aegis absorption do not spend the power. The player's next critical-eligible melee or bow hit is critical; misses, immunity, active evasion and glancing hits preserve the stolen critical. |
| Patient Fortune | Five final misses, active enemy evasions or failed random defensive rolls charge the power. Defensive failures include ordinary melee/projectile dodges, armor glancing rolls, shield blocks and prepared Bulwark Evasion; at most one failure per incoming blow. Deterministic defenses, immunity and a miss rescued by Second Chance do not count. Activate the identified trinket for one turn to skip the ordinary miss roll on the next melee or bow attack. Immunity and active evasion preserve the armed attack; no further progress accrues while armed. |

Both powers persist across levels and are cleared when the last trinket
with that power leaves the inventory. Twist of Fate's cooldown is independent
and is not reset by losing the trinket. Patient Fortune has no turn cooldown.
Prepared states and progress are saved and replayed; status reads do not
advance either power. Messages appear on readiness, arming and use, not
on every failed roll, and preserve unidentified artifact secrecy.

### Omens — tides and prophecy

| Power | Rule |
|---|---|
| Tides of Fate | Each 7 distinct tiles entered while actually swimming grants one offensive and one defensive charge, up to 2 pairs per continuous swim. Returning to the same tile, waiting, forced movement, teleportation, ice, shallow rivers and Water Walking do not earn progress. Leaving actual swimming or changing levels resets swim progress, not the stored charges. Store up to 2 of each independently. On dry land, the next damaging direct melee or bow hit gains +20% damage, and the next incoming damaging melee or projectile hit loses 25% damage, rounded to the nearest integer. The offensive multiplier precedes Reaper reserve damage and arrow guard mitigation. Each spends only its respective charge; misses, fully absorbed hits and periodic/environmental damage do not spend charges. |
| Destiny's Chosen | Earn 400 XP after XP modifiers to prepare one prophecy. Excess XP is lost while ready. Use the identified trinket without spending a turn to clear one uniformly selected active enemy debuff: poison, rooting, petrification, mummy curse, banshee confusion, weakness or effective slow. No valid status means no use or random roll. It works while rooted, confused or affected by a gaze. Equipment curses, potion effects, environmental hazards and fortune debt are excluded. |

Both powers retain their stored progress across levels, but lose it when the
last matching trinket leaves the inventory. Neither has a turn cooldown.
Poison records whether its current application came from an enemy; cure and
expiry clear that source. Prophecy uses ordinary status removal, including
root/confusion source cleanup; removing weakness does not grant HP. Readiness
and charge use have feedback without revealing unidentified powers. All progress,
charges and poison provenance are saved, and prophecy selection uses gameplay RNG.

### Omens — marked fortune

Marked by Fate (450g power bonus) is an identified, one-turn activation with
an independent 500-turn cooldown. It randomly marks one visible unmarked
living enemy on the current level within 10 tiles. No valid target means no
turn, cooldown or random roll. Marks are visible on the enemy, do not stack,
and persist through aggro loss, travel and further activations until death
or loss of the last matching trinket. Marked enemies use
`round(1.5 × permanent loot strength)` for artifact trinket drops and gear
conversion, including physical Disarm. Normal drop eligibility, probability
caps, the one conversion attempt per enemy, actual combat stats, XP and
strongest-kill records are unchanged. Marks and cooldowns persist in saves
and replay; losing the power does not reset its cooldown.

### Omens — Wheel of Fortune

Wheel of Fortune (350g power bonus) is an identified, one-turn activation
with its own 300-turn cooldown. First roll a fair 50/50 blessing or
misfortune, then choose uniformly from that side's feasible outcomes.
If either side is empty, the wheel stays ready without spending RNG or a
turn. Already active wheel effects and a ready Death Shield are not rolled
again; healing is unavailable at full HP.

| Blessing | Effect |
|---|---|
| Healing | Restore 50% of maximum HP, rounded up, capped at maximum HP. |
| Death Shield | Prepare the ordinary single-use fatal damage protection. |
| Luck | +10 percentage points to own critical chance and enemy miss chance for 20 direct attack attempts. |

| Misfortune | Effect |
|---|---|
| Weakness | −3 ATK and −3 DEF for 20 turns; not an enemy debuff and cannot be removed by Destiny’s Chosen. |
| Unlucky | −5 percentage points to own critical chance and enemy miss chance for 30 direct attack attempts. |
| Summoning | A hostile creature stronger than the player in the existing combat-strength comparison appears on a legal nearby tile in the current habitat. |

Wheel Luck and Unlucky have separate counters, add their modifiers to
Borrowed Luck, and never replace or reset its debt. Each qualifying strike
uses a snapshot of all modifiers, including the last attempt of each effect.
Wheel effects persist without the trinket; cooldowns are independent of
other powers. Summoning uses ordinary non-unique hostile species suited to
the local habitat and existing summon placement rules, excluding occupied
cells, ground items, transition tiles, traps and sanctuary. The new foe
cannot attack during the activation turn itself. All wheel state, including
the Weakness deadline, is saved and replayed; outcome eligibility is read-only.

### Omens — Harbinger

In Cursed World, Harbinger warns of an earned adaptive threat and grants
three full player turns to prepare before it can appear. The warning does not
identify the threat, location or trigger. See [Adaptive Player
Trolling](#adaptive-player-trolling) for reservation and placement rules.

### Omens — Curseweaver

Each active cursed artifact (ordinary or intrinsic) and distinct harmful
status grants +1 ATK, +1 DEF and +5% direct damage, capped at five sources
(+5 ATK, +5 DEF, +25% damage). Separate copies of cursed artifacts count
individually; temporary penalties from a given curse share its source and
never count in addition to that active item. Residual penalties from a
removed item count as one source until they expire. Poison (including from
potions), rooting, petrification, mummy curse, confusion, weakness, effective
Slow, Unlucky and Wheel Weakness count; two simultaneous Unlucky effects count
as one status. Environmental damage, drowning and freezing do not count.

The bonus affects current combat stats, not permanent stats or fixed bow
ATK. Direct melee and bow strikes multiply damage alongside existing
percentage bonuses before prepared flat damage. The status shows the three
bonuses for identified powers; changes in total stacks give feedback without
repeating messages on unchanged stacks. Curse provenance and the last
announced stack total persist across saves and replay.

### Omens — Blessing in Disguise

Each actual harmful consequence of an active periodic artifact curse grants
one random bonus, with equal probability: +2 ATK, +2 DEF or +10 percentage
points to critical chance. Losing no normal HP or gold grants nothing.
Temporary curse stat penalties qualify when applied. Ashen Wanderer qualifies
when swimming actually costs normal HP, Never Look Back when its extra enemy
phase is granted, and Nomad’s Curse when a real racial or food regeneration
pulse is blocked while HP is missing. Exile, Drifter and Troglodyte do not
award blessings from their intrinsic restrictions or positional penalties.

Each blessing lasts three player turns and expires independently; identical
bonuses stack without a separate cap. A Never Look Back grant takes effect
before the extra phase and its triggering turn counts toward the duration. Bonuses affect current combat stats and
melee/bow critical chances, not permanent stats or fixed bow ATK. Removing an
artifact prevents new grants if its power is no longer active, but existing
blessings retain their expiry. Death clears them. Identified powers show the
current combined bonuses; unidentified powers use neutral feedback. The
bonus type and expiry are saved and replayed deterministically.

### Omens — Cursed Reflection

After a hostile status proc succeeds, roll a 40% chance plus 5 percentage
points per active cursed artifact (ordinary or intrinsic), capped at 70%.
Separate cursed items count separately. Success prevents the new application
on the player and applies the reflected effect to the original caster or
attacker without a second resistance or reflection roll. Existing player
statuses are not cleansed. Equipment curses, potions, disarm and dispel are
excluded. Root immunity and Fleetfoot prevent their respective hostile
status from qualifying. The caster still spends its action and cooldown.
See [Monster-applied status effects](#monster-applied-status-effects) for
reflected effects and durations. Feedback names only identified powers;
unseen sources are not identified by the log or map.

### Omens — Chain of Fate

A successful random positive artifact power grants +10 percentage points
to the next eligible artifact proc in the same action, across domains.
The bonus is applied after Cruel Destiny doubles the weapon's base chance,
with a final cap of 100%. A successful proc passes the same bonus onward;
a failed proc (including a rolled effect that accomplishes nothing) breaks
the chain. Ineligible powers do not use or extend it. A later unboosted
success can restart it. Duplicate trinkets do not increase the bonus.

The chain includes weapon status and control procs, life steal, shield bash,
Bulwark Evasion, Second Chance's retry grant, Cursed Reflection, Petrify,
Divine Intervention's additional defense roll,
Earthmaw's chance to overcome resistance, Phantom Trail's diversion,
Windwalker, Trailblazer's extra reduction and Never Look Back's beneficial
phase skip. Ordinary hit, critical, concealment, damage, loot and monster
rolls, harmful curse procs, Wheel of Fortune outcomes and secondary effect
choices (e.g. Blindness's variant or Earthmaw's descent) do not participate.
Reflection's ordinary 70% cap applies before the separate chain bonus.

GRACE, follow-up strikes and enemy reactions (including extra phases) share
the action's chain. A new accepted action, a finished world turn, death or
loading clears it; removing the last matching trinket discards the bonus.
An automatic forage turn is a separate turn even if recorded with movement.
The action-local context is not a persistent status or save field. Feedback
is given for the first successful boosted proc per action, using neutral
text for unidentified powers, without additional RNG or animation-dependent
timing. A chain in the middle of an unresolved action cannot be exported;
completed turns need no extra persistent save state.

### Omens — Defiance

A direct melee or projectile hit from an enemy grants +10 DEF if the actual
loss of ordinary HP is at least 30% of maximum HP and the player survives
with strictly less than 25% of maximum HP, without a fatal-damage rescue.
Temporary HP absorption, mitigation and avoided attacks do not count as HP
loss. Poison ticks, traps, environmental damage and HP costs do not qualify.

The bonus applies immediately to subsequent hits, including GRACE, and lasts
through the next five world turns. A qualifying hit refreshes the duration,
never adds another bonus. Healing or losing the trinket does not cancel an
already granted bonus; new activations require an active trinket. Death ends
the bonus. It affects current DEF only, as a flat addition after other
percentage defense and terrain modifiers. The HUD shows the bonus and remaining
time for an identified power; activation feedback never reveals an unknown one.

### Omens — Grim Bargain

After Castaway, a prepared Death Shield and Divine Intervention, a fatal direct enemy hit can
leave the player at 1 HP and bind them to the attacker for ten full world
turns. The triggering action does not count. The attacker must actually die,
from any cause, including traps or poison; removal without death is not enough.
The last enemy phase of the tenth turn still counts. The player can heal,
change levels or lose the trinket without breaking the pact. Other rescues
remain available, but a second pact cannot begin while one is active.

The target is tracked by its persistent enemy ID. The player has a dark aura,
a countdown and a mark on the target whenever visible. No hidden target is
revealed by the mark. On fulfillment, or if the player dies while bound,
the pact ends and its 666-turn cooldown begins. Expiry itself kills the player
without any fatal-damage rescue. A new permadeath character has no pact or
cooldown. Poison ticks, environmental hazards and HP costs cannot initiate one.

### Omens — Divine Intervention

When a direct enemy melee or projectile hit would exhaust ordinary HP after
mitigation and temporary HP, Divine Intervention automatically chooses one
eligible rescue uniformly at random. Castaway with a legal shore and an
already prepared Death Shield take precedence. Each eligible failed random
ordinary dodge, armor deflection, shield block or prepared Bulwark Evasion
is one candidate; a second deflection cannot stack with an existing one.
Each usable scroll kind is one candidate regardless of stack size.

| Scroll | Eligibility and outcome |
|---|---|
| Death Shield | Not already prepared; the new shield is spent by the pending fatal hit. |
| Invisibility | Attacker can lose the player to invisibility; excludes True Sight and blind enemies. |
| Fear | Attacker can be frightened and is not forced into cornered melee; a distant ranged attacker can also lose its attack. |
| Chaos | Player or attacker has a legal relocation; after casting, recheck both actors' positions, targeting, range and projectile path. |

Scrolls obey the ordinary swimming restriction. A selected scroll consumes
one item, with normal scroll-use telemetry but no extra action or replay
input. A defense repeats its recorded probability, with Chain of Fate
eligible for its additional roll. A block or armor deflection reduces the
original noncritical damage to one third before the same mitigation; it may
still be fatal. No attack, damage or critical roll is restarted. An avoided
hit does not spend the temporary HP buffer, Rhythm Guard or Tides of Fate,
charge HP-loss powers, apply contact effects or grant enemy lifesteal.
Already attempted ordinary defenses are not refunded. Defiance does not
trigger from a hit survived through intervention.

Any attempted intervention starts the independent 700-turn cooldown even
if the rescue fails. If there are no eligible candidates, no RNG, item or
cooldown is spent. Grim Bargain can still rescue a remaining lethal blow.
Subsequent hits, including GRACE, resolve independently. Environmental and
periodic damage and special area attacks do not initiate intervention.
Cooldown is stored in the shared ability cooldown map and survives loss of
the trinket. Messages and popups report the real result and consumed scroll
without naming unidentified artifact powers.

### Spirits — ancestral gifts, burial rites, soul bonds and temporal magic

Spirits shares Skull, Bone, Tooth, Urn, Reliquary, Censer, Effigy, Idol,
Fetish, Icon, Relic, Locket, Veil and Hourglass with Omens. Idol also
belongs to Geomancy. Lantern belongs to Spirits and Cunning. The generator draws
uniformly from the union of enabled eligible powers, with no separate
domain roll. Unidentified carried trinkets grant passive effects; copies
of the same passive power do not stack. Active powers require identification.

**Exorcism (300g).** The player's Fear sources can affect undead, including
Scroll of Fear, Dreadful Strike, Fear Aura, Executioner's Aura and automatic
scroll effects. All ordinary range, tier, chance and duration rules remain.
Mundane melee, unarmed and bow attacks can damage ethereal creatures;
other immunities and the ethereal movement rules are unchanged.

**Ancestral Spirit (500g).** Doubles only the scalable bonus of the player's
own race, not total stats or the full consumable multiplier.

| Race | Enhanced racial gift |
|---|---|
| Human | +40% XP |
| Orc / Catling | `2 × (2 + floor(level / 5))` ATK / SPD respectively |
| Dwarf | `2 × (3 + floor(level / 5))` DEF |
| Leprechaun | +10 MF |
| Elf | +4 GRACE; ordinary weapon affinity and forest-ambush protection unchanged |
| Halfling | −2 enemy AGGRO, +40 percentage points forest concealment |
| Wyrdling | Consumable multiplier 1.50 instead of 1.25 |
| Troll | 2 HP per racial regeneration pulse, including Endurance's bonus pulse; ordinary intervals unchanged |
| Merling | Unlimited swimming; +3 DEF and a 1 HP regeneration pulse every third world turn while actually swimming |

Nomad's Curse modifies racial regeneration through its usual rules.
Merling's additional DEF is contextual and excluded from permanent stats;
walking on water, ice or shallow rivers does not count as swimming.

**Last Rites (500g).** Instead of searching an ordinary unlooted skeletal
or dwarven remain, an identified trinket can consume it in a one-turn
ritual. It produces no normal loot, even if the remains would have been
empty. Quest, key, map, event and player-death remains are protected.
Eligibility checks never generate hypothetical loot or use RNG, and failures
report only generic unavailability. Consumed remains use their normal
`looted` state.

The ritual randomly replaces the player's current blessing with one of:

| Blessing | Effect |
|---|---|
| Strength | `floor(0.20 × permanent ATK)` additional ATK |
| Protection | `floor(0.20 × permanent DEF)` additional DEF |
| Regeneration | 1 HP every sixth world turn, independent of racial, food and curse-modified regeneration |

The stat basis excludes the blessing itself and temporary or contextual
modifiers. Blessings are displayed in the HUD, persist through save/load,
and do not affect permanent highscores. Death or losing the last carried
Last Rites permanently clears the blessing. Losing only one of several
copies does not. Reacquiring a trinket does not restore an expired blessing.

Command, Exorcism, Ancestral Spirit and Last Rites use standard artifact pricing
and random curses. Soul Vessel, Soul Link, Time Shift and Soul Sacrifice
have intrinsic curses instead of a random periodic curse.

**Soul Vessel (600g).** Each vessel has an independent, persistent identity
and one of three states: empty, contained or escaped. A player-credited kill
of a living, non-summoned species with a configured soul power fills the
first empty carried vessel, even before identification. It preserves the
victim's ordinary XP and loot and takes precedence over Soul Eater; ordinary
Soul Link kills qualify, but Command kills (including their linked damage)
do not. The soul retains the original species and combat-stat snapshot,
not the victim's gear, prefix or abilities. Identified vessels show their
contents; unidentified feedback does not reveal the power or species.

| Soul power | Eligible species |
|---|---|
| Charge | Boar, Minotaur, NULK |
| Venom | Scorpion, Wyvern, Manticore, Alacran, Xibal |
| Root | Dreadling, Sifulian, Akravis |
| Petrifying Gaze | Gorgon |
| Healing | Nymph |
| Web Pull | Giant Spider, Amplyg |
| Invisibility | Myrka, Skerva, Kveld, Tulla |
| Jump | Giant Toad, Naledi |
| Knockback | Ogre, Cyclops, Cave Troll |
| Rupture | Duiwel |
| Weaken | Wyrdhag |

Every capture or recovery rolls an independent 100–300 world-turn escape
interval. Only turns while carried count, including Time Shift; sale, theft,
dropping or death remains pause the timer. When due, the soul materializes
as a hostile Ghost on a safe free neighboring floor tile on the current Z,
using Soul Eater's half-stat rounding and ordinary Ghost abilities. Temple
sanctuary or lack of a safe tile delays the attempt without rerolling the
interval. The vessel cannot capture another soul while its ghost exists.
Multiple vessels may have simultaneous escapees; Soul Eater's one-ghost
limit does not apply. Successful escape qualifies for Blessing in Disguise.
The intrinsic curse is counted by Curseweaver while carried.

The death of an escapee, from any source, returns its original soul to the
matching vessel wherever it exists (inventory, Merchant, ground, remains,
or stolen goods). The original snapshot is retained, preventing repeated
halving. Escapees give no kill XP, hit XP, combat training, ordinary loot,
Soul Fed, kill counters, or kill-triggered artifact bonuses. They are not
eligible Old Hunter or Temple-clearance targets; an existing Grim Bargain
against an escapee can still be fulfilled by its death. Identified
vessels may release their contained soul or sever their bond to an escaped
ghost at the cost of one ordinary turn. Severing leaves a rewardless ghost
in the world, but frees the vessel to capture another soul. The old ghost
cannot return to it. Removing a vessel from the world also prevents recovery.
Soul Vessel participates in ordinary artifact generation. The one-time
God Mode assortment includes an empty vessel and one identified filled
specimen for each power, with template stats and a fixed 300-turn initial
escape interval (no RNG). Each active power consumes one ordinary turn.
Cooldowns belong to the character and the power, not the vessel; they
continue after release, escape, recovery, item transfer and level changes.
Invalid or cancelled target selection spends neither a turn nor RNG.
Targeted powers require visible hostile enemies or legal visible tiles on
the current global Z (and the correct legacy Crypt map), outside the
player's sanctuary. Enemy targets inside sanctuary are ineligible.

| Soul power | Cooldown (world turns) | Effect |
|---|---:|---|
| Venom | 150 | Standard player venom budget, immunity and refresh rules |
| Root | 150 | Immobilize for 6 turns; stationary attacks remain possible |
| Petrifying Gaze | 300 | Existing invulnerable stone status for 10 turns |
| Healing | 400 | Heal ceil(25% max HP), remove one random eligible enemy debuff |
| Invisibility | 250 | Add 20 turns to ordinary invisibility before the action tick |
| Knockback | None | Passive; standard critical melee knockback, also unidentified |
| Charge | 150 | Rush along a clear line 3–6 tiles; single boosted melee strike and knockback |
| Web Pull | 150 | Pull an enemy along a clear line 2–6 tiles; single ordinary melee strike and 3 turns of Root |
| Jump | 100 | Leap 2–6 tiles along a straight path onto a legal free tile, without an attack |
| Rupture | 300 | Mark a visible floor within 4 tiles and up to two legal adjacent tiles; delayed eruption |
| Weaken | 200 | Reduce effective maximum HP by 25% for 20 turns, within 5 tiles |

Charge and Web Pull use horizontal, vertical or exact diagonal lines.
Charge uses one ordinary melee strike with half the usual miss/evasion
chance and ATK multiplier `1 + 0.25 × (distance − 1)` (1.50–2.25).
A damaging strike knocks the surviving target back once, including any
applicable Highlander extension. Web Pull moves the enemy towards the
player before its strike and Root. Neither action adds weapon-speed or
Executioner follow-up strikes. Ordinary weapon procs and defenses still
apply. Forced movement traverses legal tiles in order, updating occupancy
and triggering on-entry hazards; movement stops if a hazard displaces or
kills an actor. Root blocks Charge and Jump, not forced enemy movement.
Jump can cross creatures and the low obstacles permitted by monster Jump,
not walls, gates or closed doors; it triggers hazards at its landing tile.
Neither movement power grants Longstrider steps or changes Z. No movement
power can use a vertical connection as a shortcut.

Rupture displays the same cracks as monster Rupture in both render modes.
After the next spent action (before enemy phases), the marked floor tiles
erupt even during Time Shift. Each grounded, non-ethereal victim takes
`damageRoll(2.5 × current player ATK, victim DEF)`, including the player
if still on a marked tile. Ordinary damage immunity and fatal protection
apply. Enemy kills give player credit; linked damage transfers normally,
without weapon procs. Level changes and player death cancel pending
Rupture without refunding cooldown. The marked coordinates and due world
turn are persistent, independently of the source vessel and presentation.
Weaken clamps HP to the temporary effective maximum, calculated as
`max(1, permanent max HP − ceil(permanent max HP × strongest active reduction))`.
It neither modifies permanent stats nor heals on expiry; its deadline is
independent of the 10% reduction from Cursed Reflection.

Root and Petrify share their existing deadlines with reflected statuses;
applying them cannot shorten an existing effect. Healing uses the ordinary
HP cap and Destiny's Chosen debuff eligibility, even at full HP, without
consumable bonuses or temporary HP. Knockback does not stack with weapon
Knockback and is lost when the soul escapes or the vessel leaves inventory.
Item state, identity and ghost provenance are validated and preserved in
current saves and replay snapshots; animation does not control escape timing,
movement, damage or the delayed eruption.

**Command (350g, cooldown 300 world turns).** One ordinary turn randomly
binds a visible hostile creature of tier 1–3 for 20 turns. Ghosts, including
Soul Eater ghosts and Soul Vessel escapees, follow the same tier rule.
Invisible creatures and creatures in the sanctuary are not eligible. Without
an eligible creature the action consumes neither time, RNG nor cooldown.
A lone creature can be controlled. The commanded creature pursues a random
other visible hostile creature of any tier on the same global level, using
ordinary movement, collision, invisibility and ranged combat rules. If no
route exists it retries on later phases. If the target dies, leaves the level
or enters the sanctuary, the command persists: the controlled creature
acquires a new eligible target on its next enemy phase, or waits without
attacking the player until one becomes available. Loss of visibility alone
does not cancel an existing pursuit. Retargeting does not renew the duration.
After engagement the target can retaliate during its own phase or continue
normal AI. Visible exchanges report hits, misses and immunity in the log, and
a commanded creature's death gets its own message. Neither reveals unseen names.
Other creatures retain their normal targets. Ordinary combat stats, misses,
critical hits, immunities and fatal shields apply. Ordinary monster attacks can
harm a commanded creature despite Ethereal. Monster combat does not execute
player-specific weapon procs or special attacks.
A credited kill awards normal XP, loot and quest progress, but cannot summon
a Soul Eater ghost or capture a soul (including a kill propagated by Soul
Link). Soul Vessel escapees retain their rewardless recovery rules. Direct
player aggression (even a missed attack) or player-owned nonperiodic damage
breaks the command; existing poison, indirect Soul Link damage and monster
attacks do not. Death of the controlled creature, a player level change or
expiry also clears control; loss of the trinket does not. The HUD shows the
remaining duration and whether the creature is waiting or pursuing; only
visible actors receive colored outlines. A targetless command persists in
saves and replay without an engaged target.

**Soul Link (450g, cooldown 500 world turns).** One ordinary turn creates
one bidirectional bond between two randomly selected visible hostile enemies
(80%), or between the player and one such enemy (20%, intrinsic curse).
Both results require at least two eligible enemies on the current global
level; invisible enemies are excluded, even during their initial shimmer.
Invalid activation spends no turn, cooldown or RNG. The bond lasts through
the activation and thirty following world turns, regardless of later range,
visibility or loss of the source trinket. It ends on either endpoint's death,
level separation or the player's level change. The cooldown is shared across
copies and is not reset when a bond ends.

Each qualifying instance of ordinary HP loss transfers
`ceil(actual HP lost × 0.5)` to the other endpoint. The loss is capped at
remaining HP, excluding protection which prevented that loss, including HP
retained by a fatal-hit rescue. A five-HP enemy struck for eighty transfers
three damage, or two if its Death Shield leaves it at one HP. The transfer
bypasses DEF and Ethereal immunity, but respects Petrify, temporary damage
immunity, Death Shield and applicable HP protection. It is not a new
attack: no independent critical, dodge, weapon proc, Lifesteal, Cleave,
Soulburst or further Soul Link transfer is rolled. Primary melee, projectiles,
spells, poison, traps and environmental damage share this HP-loss rule.
Voluntary HP costs, periodic curse penalties and max-HP clamping do not
transfer. Separate hits from the same area attack transfer independently
while both endpoints survive. Death-causing loss transfers before the
bond is removed; linked deaths inherit the original source's player kill
credit, ordinary rewards and general on-kill powers, not direct-hit procs.
Fatal linked player damage resolves at the gameplay boundary and cannot be
undone by ordinary healing. No transfer crosses a global Z-level boundary
(including the separate legacy crypt map).

Curseweaver counts a carried source and its cursed bond once. A surviving
cursed bond from a lost source still counts until it ends. Only the first
actual HP damage to the player from each cursed bond qualifies for Blessing
in Disguise; creating a cursed bond or absorbing damage does not. Cursed
Reflection cannot reflect this self-inflicted curse. The HUD shows the
remaining time and whether the player is linked. A blue spectral line is
shown only when both endpoints and the intervening tiles are visible; blue
damage popups identify transfers without repeating a message for each hit.
Hidden linked deaths do not display the hidden creature's name or normal
remote loot announcements. Ordinary linked-kill drops remain on the
creature's tile, so indirect kills cannot change the player's equipment
in the middle of an attack.

**Time Shift (550g, cooldown 500 world turns).** Activation is free.
The next five turn-consuming player actions suppress enemy phases and
immediate active enemy reactions, including movement-based evasion and
invisible-attack retaliation. Passive defensive rolls and resistances
remain. Free actions do not spend a stopped action. World turns still
advance poison, regeneration, cooldowns, status timers, hazards and
artifact curses. Longstrider continues tracking ordinary steps and keeps
at most one pending skip; phase modifiers are not rolled or consumed
while time is stopped.

After the fifth stopped action the player owes ten extra enemy phases.
Each subsequent consumed turn can repay one phase if a living hostile,
alarmed enemy on the current level is within its effective AGGRO range
and the player is outside the sanctuary. The extra phase is appended to
ordinary modified phases; debt decreases only when the extra phase is
actually granted, and the threat must still qualify at that point.
The debt is not paid by an empty corridor or a free action. Both the
stopped actions and debt survive loss of the source and level changes;
death clears both but not the cooldown. Reactivation requires no debt,
no stopped actions and an expired cooldown. The HUD displays the active
counter. During stopped actions only, the world is monochrome while the
player remains in color. A single saturation blend on the already drawn
scene preserves luminance; the player is drawn afterward at the usual
layer, with cached monochrome foreground sprites and neutral crystal light
preserving normal canopy occlusion, swimming and lighting. Only foreground
sprites need grayscale copies of their existing tile-sized rasters, created
once per cached size. No per-frame pixel readback or full-screen filter is
used. Combat feedback drawn above the scene remains legible. The effect
is independent of world turns and RNG, absent during Temporal Debt and
remote vision views, and does not change discovery or FOV.

Curseweaver counts a carried source and its own debt only once; remaining
debt from a lost source counts independently until repaid. Each actually
granted debt phase qualifies for Blessing in Disguise. Cursed Reflection
cannot reflect the debt.

**Soul Sacrifice (600g, no cooldown).** Select a carried compatible
scroll from an identified trinket to cast it without consuming the scroll.
The price is `ceil(current max HP × fraction)` in ordinary HP; current HP
must strictly exceed the cost. The inventory shows costs and disables
unavailable choices. Fireball uses the ordinary targeting controls and
charges only after a legal target is confirmed.

| Scroll | HP cost |
|---|---:|
| Chaos | 50% |
| Fear | 55% |
| Invisibility | 60% |
| Fireball | 70% |
| Death Shield | 80% |

The spell uses its ordinary restrictions, effects, modifiers and one-turn
cost, including Wyrdling, Exorcism and applicable Geomancy abilities.
An already prepared Death Shield cannot be purchased again. Cancellation
and invalid actions spend neither HP nor a turn nor gameplay RNG. The
payment is not damage: temporary HP, mitigation, fatal-hit rescues and
reactive damage powers cannot absorb or exploit it. Endurance retains its
existing streak without adding a step, unless actual damage interrupts it.
Low-HP-dependent effects still update. A successful offering qualifies for
Blessing in Disguise and counts as a scroll cast for adaptive events.
Automatic or prepared scroll casts retain their ordinary payment rules;
the ability cannot cast Identification, Homecoming or Wayfaring.

### Enabled powers

| Power | Domain | Rule |
|---|---|---|
| Ambusher | archery, martial | **Melee weapons and bows only.** Against an enemy that is **unaware**, direct hits deal up to **+50% damage** depending on effective AGGRO. Awareness is sampled before that individual hit alerts the victim, including bow shots and GRACE follow-ups. If the victim is alarmed but still unaware, the bonus is halved; once aware, it vanishes. |
| Crippling Shot | archery | Each damaging arrow has a **30%** chance to apply the same **3-turn Slow**. |
| Deadeye | archery | After holding position since the preceding player action, bow shots gain **+15 percentage points to hit** (within normal hit limits) and **+50% damage**. Forced movement breaks the condition. |
| Long Shot | archery | Equipped bow range **+1** without extending line of sight or bypassing obstacles. |
| Alchemist's Vest — Guard | armors | For every **complete 5 HP of excess healing**, gain **+1 DEF** for **8 landed DEF-applicable hits**, using at most **50% of effective maximum HP** as input. A stronger grant replaces and refreshes; smaller or equal grants do neither. Only normal DEF-applicable attacks benefit. |
| Alchemist's Vest — Vitality | armors | Excess nominal healing from Life Potions, Healing Herbs, edible Mushrooms, and edible unidentified Mushrooms becomes **temporary HP** up to **floor(50% × effective maximum HP)**. This separate buffer absorbs damage after normal mitigation but before normal HP; it does not stack, expire with turns, or cover explicit HP costs. |
| Berserker's Oath | armors | On generation, roll **1–3** with equal probability: **−rolled DEF, +rolled ATK** while equipped. Gain **+1 critical-chance percentage point per 2 whole points** by which effective ATK exceeds effective DEF, capped at **+15 points**. The critical bonus applies to melee and bows; the ATK modifier does not change the bow's fixed ranged ATK. |
| Dancer | armors | After a voluntary successful move, gain **floor(20% of pre-conditional DEF)** for the following enemy response. Taking another voluntary step refreshes this defense; attacking, waiting, or using an item instead causes it to expire before that action's enemy response. Forced movement and teleportation do not activate it; voluntary stair/lift traversal does. |
| Duelist | armors | While equipped with a **one-handed melee weapon and no shield**, direct melee damage gains **0.75% for each One-Handed proficiency point** (**+75%** at skill 100). Bows and unarmed strikes excluded. Changing weapon or equipping a shield removes the bonus immediately. |
| Veteran — Experience | armors, martial | **Melee weapon:** +5% direct melee damage per 10 percentage points of effective XP bonus, scaling continuously. **Armor:** +1 DEF per **5 complete XP-bonus percentage points**. Uses all existing racial/equipment XP multipliers. Bows and shields excluded. |
| Veteran — Level | armors, martial | **Melee weapon:** +1% direct melee damage per character level. **Armor:** +2 DEF per **5 complete character levels**. Bows and shields excluded. |
| Weaponmaster | armors | With a one-handed or two-handed melee weapon equipped, add **floor(min(One-Handed, Two-Handed) / 20) GRACE**, up to **+5** at both skills 100. The normal weapon affinity, gear penalties and GRACE follow-up rules still apply; bows and unarmed combat are excluded from the GRACE bonus. Equipping, swapping or removing any weapon costs no turn while this armor power is active. |
| Blood Reservoir | bulwark | Stores **25% of every HP-loss event**, capped at **25% of maximum HP**. Its next damaging melee strike adds the **whole-number portion** of the reserve; a miss keeps it. |
| Boneplate | bulwark | Every enemy death within **2 tiles at the same Z level** grants **+1 DEF** for **5 player turns**; up to **5 independent charges**, which expire separately, even if an enemy dies from poison or a trap. |
| Brace | bulwark | After the player has remained stationary since the preceding player action, grants **+20% DEF**, minimum **+2**. Any actual relocation, including forced movement, teleportation or a Z change, cancels the standing condition. |
| Bravery (bulwark) | bulwark | Taking damage from a stronger enemy prepares **+25% damage** on the next successful melee hit. Misses do not consume it; the charge is unique, saved, and never duplicated by gear swaps. |
| Death Veil | bulwark | Killing an enemy with a direct melee strike while already invisible adds **5 turns** to the remaining invisibility. It does not grant invisibility when none was active. |
| Elusive | bulwark | When an enemy's melee attack misses, the next player action may be a **free one-tile move** chosen with normal movement controls. The move does not advance world time, but runs normal tile-entry effects. Attacking or choosing another turn-consuming action forfeits the opportunity; Elusive cannot stack with itself, but can coexist with Windwalker. |
| Evasion (bulwark) | bulwark | Each attack action prepares a **30% chance** to dodge the next landed melee or projectile hit. A dodge test consumes the preparation regardless of its result. Not used against poison ticks or environmental damage. |
| Executioner's Aura | bulwark | Killing an uninjured monster with a single direct melee hit has **50%** chance to scare other monsters within **3 tiles** for **3 turns**, subject to fear immunities. |
| Fear Aura | bulwark | Fleeing from fear may frighten adjacent monsters for **3 turns** with **20%** probability per monster per player turn. Fear caused exclusively by this aura does not spread further. Standard fear immunities remain. |
| Fear Eater | bulwark | Gain **+1 ATK** per visible frightened enemy within **10 tiles** on the same Z level, up to **+5 ATK**. |
| Fleetfoot | bulwark | Ignores shield/armor **SPD penalties** and gives immunity to **Slow** while equipped; unrelated speed penalties still apply. |
| God's Chosen | bulwark | Critical melee attacks, arrows and direct spell projectiles against the player become ordinary hits, not misses. |
| Hold the Line | bulwark | Grants **+1 DEF** for each adjacent living enemy on the **same Z level**, maximum **+3**. |
| Immovable | bulwark | Prevents forced player displacement by **knockback, pulls and wrestler swaps**, but does not prevent the damage of the attack. |
| Last Stand | bulwark | Crossing from **above 25% HP to 25% or lower**, while surviving, grants **50% incoming damage reduction** for the triggering reaction and the next **3 player turns** (not for the triggering damage), with a **50-turn cooldown**. Damage costs bypass it. |
| Pain Eater | bulwark | Each separate HP-loss event adds **+1 damage** to the next melee attack action. This charge is spent on an attack, **including misses**, and applies to at most the first landed blow of a GRACE series. Damage taken during Blood Pact charges the next attack instead. |
| Plague Mail | bulwark | **+1 DEF** per poisoned, living enemy within **2 tiles at the same Z level**, without an extra cap. A damaging eligible attack from a poison-capable foe has **100% poison application chance** instead of the usual 30%; normal immunity rules still apply. |
| Rhythm Guard | bulwark | A prepared guard halves the next landed blow. |
| Sacred Aegis | bulwark | Absorbs the next damaging melee, projectile or direct spell hit, then recharges over **10 player turns**. Does not absorb poison ticks, terrain, traps or HP costs. Equipping another artifact cannot reset recharge. |
| Taunt | bulwark | Increases enemy detection radius by **3 tiles** and suppresses strength-based bow avoidance and ranged spacing, but never fear or invisibility. |
| Tideguard | bulwark | While standing on unfrozen **water or river** terrain, armor grants **+20% DEF** (rounded down from the ordinary pre-conditional DEF basis) and shields grant **+15 percentage points** to normal melee block chance. Both slot effects may operate together, but duplicate copies of either effect do not stack. Frozen rivers and lake ice do not qualify. |
| Vigorplate | bulwark | At **75% maximum HP or more**, grants **+30% DEF**, minimum **+3**. Re-evaluated for each incoming attack. |
| Binding | martial | A landed melee hit prevents the struck enemy's Flee, Thief and Evasion behavior, without deleting its underlying abilities. **Any actual relocation** of the player releases all bound enemies; blocked movement attempts do not. |
| Blindness | martial | Each damaging hit has a **10%** chance to lower enemy **ATK by 1** or lower **AGGRO by 1 once** (50/50 until AGGRO falls). Afterwards only ATK is reduced; maximum **−5 ATK**, minimum **1 ATK** and **1 AGGRO**. |
| Blood Pact | martial | Each landed melee strike, including GRACE strikes, uses **max(player maximum HP, target maximum HP)** as its reference. It costs **ceil(1% of the reference HP)** in direct HP loss and separately adds **ceil(1% of the same reference HP)** damage after defenses. The two rates are independently configurable. The cost ignores damage reduction, can kill the player, and still allows the blow to resolve and cause mutual death. |
| Bravery (martial) | martial | Melee damage is **25% higher** against an enemy with greater current strength, **or** while at least **3 same-level enemies** are adjacent. Both conditions still grant only one bonus. |
| Cleave | martial | A landed direct melee strike also strikes enemies adjacent to **both** the player and primary target for **60% of that strike's damage**, reduced by each secondary enemy's own DEF. Secondary strikes cannot trigger other weapon on-hit powers or further Cleave. |
| Confusion | martial | Each damaging melee hit has a **20%** chance to cause **3 player turns** of confusion. Each enemy action has a **50%** normal / **25%** random legal move / **25%** attack a random adjacent monster split. With no target, the final case wastes the action. |
| Disarm | martial | Each damaging melee hit has a **10%** chance to knock an enemy's actual equipped **weapon or shield** to a legal nearby tile (or beneath the enemy). A modeled archer bow may also be disarmed. If a shield and modeled bow both exist, one is chosen uniformly. Each item is dropped at most once, loses its stat bonuses or ability to shoot as applicable, and cannot drop again on death. Eligible stored equipment may convert into an unidentified artifact using the pre-Disarm strength and the same once-per-enemy attempt as death (§44). Modeled bows do not convert. |
| Dreadful Strike | martial | A damaging melee hit has a **20%** chance to cause **Fear for 5 player turns**. A repeat application refreshes its duration; undead are immune unless the player carries Exorcism, as with Scroll of Fear. |
| Enrage | martial | Below **30% HP**, melee ATK is multiplied by **1.25** before the normal mitigation roll, matching monsters' Enrage rule. |
| Evasion (martial) | martial | After a damaging melee strike leaves its target alive, **30%** chance to make **one random legal adjacent step** when the current attack action finishes, regardless of the number of strikes. Respect rooted and terrain hazards; entering a tile applies normal entry rules. |
| Executioner | martial | A direct melee strike that brings a living foe from **above 20% to 20% or less maximum HP** grants one immediate additional attack. Triggers **once per enemy** across weapon swaps, and its extra strike is not a GRACE/Flurry strike. |
| Flurry | martial | A bonus melee strike granted by **GRACE** deals **50% more damage**. |
| Fortune's Fang | martial | **Melee weapons only.** Each **3 complete MF** adds **+1 percentage point** of melee critical chance, capped at **+8 points** (24 MF). Uses current effective MF and the normal critical roll. |
| Growing Malice | martial | **Melee weapons only.** Every consecutive landed direct strike on the same enemy improves critical chance for the **next** strike by **+2 percentage points**, up to **+10**. A miss, enemy evasion/immunity, target change, target death, leaving its global Z-level or weapon swap resets the series. A landed zero-damage glance counts; GRACE follow-ups count individually. |
| Knockback | martial | A damaging **critical melee strike** pushes a surviving target **one tile away** if the destination and diagonal corners are legal and unoccupied. On-entry traps and terrain hazards apply; no movement across floors. |
| Lifesteal | martial | Each damaging melee hit has a **30%** chance to restore **floor(actual HP removed / 3)**, capped by missing HP. |
| Petrifying Strike | martial | Each damaging melee hit has a **15%** chance to make its victim skip its next action opportunity, without stacking. |
| Poison | martial | Each damaging melee hit has a **20%** chance to apply the **existing venom** status, including its budget, ticks and immunities. |
| Reaper | martial | **Two-handed melee weapons only**, excluding bows. On a direct killing strike, store **floor(overkill × Two-Handed skill × 0.005)** damage, capped at **floor(current ATK × 0.5)**. The next landed direct strike on a **different** enemy releases it after ordinary mitigation and multipliers. Misses, evasion and immunity preserve it; a landed zero-damage glance releases it. The former reserve is excluded when computing a new reserve; new reserves replace, never add. |
| Retribution | martial | Stores **HP actually lost except damage caused by dungeon traps** while equipped; the next damaging melee strike gains **floor(50% × qualifying HP lost)** as added damage. A miss keeps the charge; the next hit spends it. Trap damage still harms the hero normally, but never increases the stored charge. |
| Riposte | martial | A **successful shield block** or an enemy **glancing melee hit** prepares +50% on the next damaging melee strike. A miss keeps the charge; removing the Riposte weapon clears it. |
| Shadow Strike | martial | A melee hit begun while invisible deals **50% more damage**. Invisibility is checked independently at the start of each strike, including additional strikes. |
| Silence | martial | 30% on damaging melee hits. Blocks magic for 10 turns. |
| Slow | martial | Each damaging melee hit has a **30%** chance to apply **Slow for 3 player turns**. |
| Soul Eater | martial | Every player-credited kill of a **non-undead humanoid** has a **50%** chance to create a hostile `ghost of <victim>` on a free safe neighboring floor tile on the same global Z level. Only **one** Soul Eater ghost can be alive anywhere in the world at once. The ghost has **half the slain creature’s maximum HP, ATK, DEF, SPD and GRACE** (rounded to nearest integer, minimum 1 for HP/ATK/SPD), but retains Ghost species behavior, including ethereal and invisibility. It does not inherit the victim’s gear, abilities, prefix or loot. It grants normal stat-based **XP**, but drops **nothing**. Killing that ghost with player credit awards **Soul Fed: +1 ATK for 300 player turns**, with **independent uncapped stack expiries**. |
| Soulburst | martial | Killing a foe with a direct melee strike bursts over a **7×7** area centered on the victim. Other enemies in sight on the same Z level take damage equal to the greater of **50% of the killing strike's damage** or **10% of the victim's maximum HP**, before their own DEF reduction. Bursts cannot trigger further bursts or weapon powers; the player is unharmed. |
| Sunder | martial | Each damaging melee hit permanently reduces the enemy's effective DEF by **1**, up to **10**; minimum DEF is **0**. |
| Counterguard | shields | **+15 percentage points** to block against enemies carrying a weapon. |
| Shield Bash | shields | After a successful block against an adjacent foe, a **50%** chance to counterattack for damage based on **30% of current player DEF**, reduced by the foe's ordinary DEF. A surviving foe is pushed **one legal free tile** away, triggering normal on-entry hazards; no weapon on-hit effects. |
| Shield Mastery | shields | **+10 percentage points** to normal shield block chance, without removing existing Shielding skill rules. |
| Vengeful Precision | shields | A successful ordinary melee shield block readies **+8 percentage points** critical chance for the next individual melee weapon strike. The strike consumes it even if it misses, and a second block cannot stack another charge. Shield Bash does not spend it. Removing the shield clears it. |

**Rhythm Guard.** A second **damaging direct hit in the same player attack action**
(such as a GRACE follow-up) prepares a single guard. The next landed incoming
blow deals **50% less damage**. The popup appears when the guard is prepared, and
absorption is reported in the log. Extra targets of later AoE effects do not count.

**Silence.** Each damaging melee hit has a **30%** chance to suppress
supernatural abilities for **10 player turns**, including ordinary spells,
Gaze, Wail, magical self-healing and summoning. Suppression is checked
before activation RNG or cooldowns. Ordinary attacks and movement still work.

Dancer uses the same pre-conditional defense basis as Brace, Vigorplate and
Tideguard, so percentages never compound. Only actual, voluntary legal
relocations trigger it; opening doors, blocked steps, free actions without
movement, knockback, teleportation and randomly forced artifact steps do not.
Its expiry uses consumed player turns: a move protects against its immediate
enemy reaction, and a following action must be another voluntary move to keep
that protection. Movement between global levels changes Z only and obeys the
ordinary stairs/lifts rules, without separate maps.

### Alchemist's Vest: healing and temporary protection

Both variants belong to the **armors** domain. Armor rolls from the shared
`bulwark` and armor-exclusive `armors` powers together, selecting one ability
from their deduplicated union. Both use one shared calculation for nominal
healing **after** the existing consumable/racial modifiers and **before**
clipping to missing normal HP:

```text
normal healing = min(missing normal HP, nominal healing)
excess healing = max(0, nominal healing - normal healing)
```

Eligible sources are **Life Potions**, **Healing Herbs**, **Edible Mushrooms**,
and edible results from unidentified **Mushrooms**. Poisonous mushrooms and
healing from regeneration, food, resting, revival, lifesteal, and other powers
do not grant either protection. Life Potions ordinarily heal exactly the missing
HP; **with either Alchemist variant**, their nominal healing is the effective
maximum HP (**125% for Wyrdlings**, rounded with the ordinary consumable rule)
and any unused amount converts to the armor's protection. Temporary HP never
changes the missing-normal-HP calculation, and healing occurs only once.

**Vitality** stores `min(excess healing, floor(maximum HP × 0.5))` temporary HP.
The stored value is replaced only when the candidate is greater than the
remaining buffer. After DEF, blocks, wards and other existing mitigation, the
buffer takes ordinary incoming damage before normal HP. Poison, environment,
traps, self-inflicted spell damage, and enemy attacks all use that buffer.
Explicit HP expenditures, including Blood Pact and mining strain, bypass it.
Only actual loss of normal HP triggers HP-loss-based artifact abilities. This
buffer never lasts for a timed number of turns.

**Guard** converts `floor(min(excess healing, maximum HP × 0.5) / 5)` into DEF.
It protects against eight landed hits that use DEF, including blocked or
glancing hits, even if later mitigation reduces damage to zero. Misses, evasion,
interrupted attacks and damage ignoring DEF do not spend charges. DEF-applicable
eruptions also spend a charge. A greater grant replaces strength and restores
eight charges; smaller or equal grants leave both unchanged. Time does not
expire the bonus. It is a flat derived DEF bonus and does not multiply any
percentage-based DEF effects.

Both resources clear on armor removal/replacement or death, and can never be
restored by re-equipping the same piece. When maximum HP decreases, stored
protection is clamped to the lower cap (never refilled on later increases).
The resources, active DEF and remaining hit charges are visible in the status panel only
when their granting armor is identified. Unidentified artifacts still activate,
with concealed names. Activation and consumption generate message-log feedback
and animated popups but never consume RNG or control gameplay timing.

Brace and Vigorplate round fractional DEF bonuses **down**, using the same
pre-conditional DEF basis; neither feeds the other's percentage. Hold the Line
adds its flat bonus afterward. All bonuses are calculated dynamically and
relinquished immediately when their conditions or the equipped ability change.
The stationary condition depends on consumed world turns and actual position
changes, never animation progress. Tideguard uses the current global level's
terrain (not cosmetic underlays); a movement onto or off qualifying water
changes the bonus immediately. Veteran armor bonuses are additive flat DEF
applied to the same derived-stat calculation; Berserker's Oath uses ordinary
ATK and DEF so its stat trade affects the critical gap without circularity.

For Ambusher, the current effective AGGRO includes racial, sleeping, alarm and
other existing adjustments. The opening bonus before awareness is:

```text
baseBonus = clamp(0.60 − 0.05 × effectiveAggro, 0, 0.50)
actualBonus = 0 if aware, baseBonus / 2 if alarmed but unaware, else baseBonus
```

For effective AGGRO 4 / 8 / 12, the unaware bonus is **40% / 20% / 0%**.
Fractional AGGRO retains continuous scaling. Each direct strike checks again:
a newly aware enemy does not remain vulnerable throughout the same attack
sequence, and an arrow's existing pre-damage alerting cannot erase its
opening snapshot. Damage bonuses apply after ordinary critical/glancing damage
but before flat prepared damage, and distinct percentage bonuses multiply
before the final rounding. Armor powers use the same ordinary stat and skill
functions rather than storing duplicate derived values. Only the generation
roll for Berserker's Oath becomes item state; it is serialized with the item
and never rerolled on equip, identification or restoration.

Growing Malice tracks a stable enemy ID and successful strike count. On each
eligible attack the current critical bonus is sampled *before* that strike;
only then does a successful direct hit advance it. A genuine miss or immunity
clears the count, including on a GRACE follow-up. Vengeful Precision's
prepared charge is removed at the start of the next actual melee weapon
strike, so it cannot reward an entire attack sequence, and ordinary melee
blocking still reduces rather than cancels damage. Reaper spends a stored
reserve only when a qualifying weapon blow lands, adding a flat amount after
all percentage bonuses and Blood Pact. Its next reserve is based on
**damage excluding any prior Reaper release minus the target's pre-hit HP**;
only confirmed direct kills can generate reserves. A prevented fatal hit,
poison tick, indirect Cleave/Soulburst or Shield Bash never generates one.
Reserve and source-target ID survive save/replay and clear on weapon removal
or player death. The same rules cover unidentified artifacts without
revealing the hidden ability in status displays or activation popups.

For damaging melee powers, the regular critical/glancing calculations occur
before the added damage multipliers.

Enrage and martial Bravery modify the melee attack input before DEF mitigation;
Shadow Strike and Flurry apply after hit/critical/glancing resolution. When more
than one distinct percentage effect applies to one strike, existing damage
multipliers combine **multiplicatively** (for example two +25% effects produce
1.25 × 1.25 damage). Bulwark Bravery is expended only after a damaging hit
and never by a miss. Poison, Slow and other status procs use the same seeded
combat rolls as ordinary attacks; they do not run on zero-damage hits.

Artifact charges and cooldowns are shared by the character rather than by
individual artifacts: two copies of an ability never add extra stacks, and
swapping equipment cannot refresh a used ward. Charges are saved and restored
with replay. Incoming-hit resolution follows this order: normal hit/critical,
armor glance/shield block, prepared Evasion, Sacred Aegis, Last Stand,
Rhythm Guard, HP loss, HP-loss reactions, and finally ordinary contact effects.
Last Stand also reduces poison, self-inflicted spell and terrain damage but
never the Blood Pact cost. HP-loss charges only count **actual HP removed**;
armor wards which prevent damage don't generate charges. For compounded
damage reductions, round down after each reduction. Temporary charges and
shields are shown in the status panel only when their artifact is identified.
A Sacred Aegis activation names the attacker whose hit was absorbed.

Slow uses the same **10% SPD reduction** rule as the player's Slow. This affects
enemy hit/miss and chase calculations; it starts with the immediate enemy
reaction, lasts three player turns and does not affect inactive Z-levels.
Sunder and Blindness modify effective stats without rewriting the original
monster stats, and appear in monster inspection. Blindness' AGGRO reduction
never cancels an already initiated pursuit. Its permanent penalties remain
with that monster until death. Knockback uses standard enemy on-entry trap
and hazard processing; a pushed enemy that is no longer adjacent cannot
receive a follow-up melee hit from that attack series.

Direct melee strikes resolve independently of animation timing. A qualifying
Executioner threshold crossing yields one extra strike, without inheriting the
GRACE-only Flurry modifier. Cleave and Soulburst deal secondary damage with the
existing enemy DEF and death-resolution paths but are not themselves weapon
hits; their victims cannot set off additional Cleave or Soulburst effects. A
single attack action can grant at most one post-attack martial Evasion step.
Both Evasion steps and Elusive free movement use ordinary tile entry rules,
including traps and movement-state changes; Elusive and Windwalker do not spend
a turn. Binding is tied to enemies, and every genuine player position change
clears all bindings, including forced relocation and level transitions. Effects
never propagate from one Z level to another. Petrification skips one actual
opportunity for that enemy to act; silence blocks magical spellcasting,
summoning, self-healing, gazes and wails before their rolls or cooldowns, while
confusion reuses the ordinary movement, attack and death rules.
The fear origins and per-target propagation attempts are stored on enemies; fear
never crosses Z levels or recurses. Disarm checks actual equipment first, then a
modeled archer bow when present; enemies currently equip one physical item, not
separate physical weapon and shield slots. A removed physical item is the exact
original equipment object, not newly rolled loot; only the virtual archer bow is
materialized as a new item. When the item is dropped, its stat modifications are
reversed using the same gear logic as ordinary unequipping. Disarm and the
separate loss of a modeled bow both survive save, load and replay.

Soul Eater reuses the ordinary summoning constructor, spawn validation, occupied
cells, enemy turn lockout and Ghost species template; no special level or
teleportation is introduced. A summon roll occurs only if the victim is on the
player's current Z level and no previous Soul Eater ghost remains alive, even
on another Z level. If the roll succeeds but there is no safe free neighboring
floor tile, nothing is created. Ghosts remain hostile and can be fought after
the weapon is swapped; killing an existing ghost awards Soul Fed even if its
summoning artifact is no longer equipped. Soul Fed is a timed boon already
earned, not a permanent item property, so unequipping does not erase it. Death
clears its stacks. Soul Fed does not contribute to permanent character ATK;
while active it increases ordinary effective ATK and expires independently per
stack. Each recorded expiry and each ghost's provenance flag are serialized
and restored through normal save/replay, without animation-driven decisions.


Dancer's movement-expiry turn, Growing Malice's target ID and hit series,
Vengeful Precision's pending charge, and Reaper's stored integer damage and
originating enemy ID are saved as authoritative state. They are initialized for
each new character, restored without additional RNG, and cleared when their
granting equipment is removed or replaced and on death. Stat queries and
presentation do not spend or refresh resources.

The power identity, position-change turn and relevant combat statuses survive
save/load and deterministic replay. Current XP, level, MF, combat skills, gear,
terrain and awareness determine the new derived bonuses without new timer
states or extra rolls during rendering. The once-rolled Berserker modifier is
part of the saved artifact. Successful ability triggers are communicated
through the normal message log and animated combat popups. The message log
keeps hidden ability identities concealed until identification, while animated
popups always name the triggering ability. The popups never determine
gameplay outcomes. Enemy Fear uses the same status and rules
whether caused by an artifact or a scroll, including its countdown and
interruptions from damage. Range and adjacency do not cross Z levels.
Executioner's once-per-enemy marker, enemy Binding, the player's pending
martial Evasion step and an available Elusive step are all part of the current
save and replay state. Their resolution uses the deterministic game RNG only;
neither post-attack movement nor free movement depends on animation progress.

---

# 42. Artifact Curse System

Ordinary artifacts have a base **10% chance** to roll a periodic curse (reduced
by MF). An intrinsic curse instead occupies the entire curse slot and always
applies its own power-specific drawback. Periodically cursed artifacts have:

- curse interval
- one or more curse events

Current curse events include:

- HP loss
- gold loss
- ATK debuff
- DEF debuff
- SPD debuff

HP loss:

```text
1–3 HP
```

Gold loss:

```text
1–5 gold
```

Stat debuffs:

```text
-1 to -2 stat
lasting 3–6 turns
```

The artifact maintains a curse timer.

An equipped item with a removable periodic curse is bound to its slot:
the player cannot take it off, replace it, or remove a cursed shield by
equipping a two-handed weapon. Disarm chooses only other eligible slots;
the Debt Collector cannot demand bound equipment and falls back to its
normal gold demand if a pending item becomes bound. Intrinsic power
drawbacks alone do not bind equipment. The Witch can remove the item's
periodic curse for **1 Seashell and 1 Blighted Root**; its active temporary
stat penalties from that source end immediately. HP or gold already lost
is not restored. The same working also cleanses a cursed trinket carried
in the backpack. Trinkets remain passive and can still be dropped while
cursed; intrinsic power drawbacks are not removable curses.

When its interval is reached, a curse effect triggers. Only an equipped
weapon, shield or armor artifact—or an unequipped passive trinket—advances a
curse timer. Putting equippable cursed gear into the backpack suspends its
curse without resetting elapsed active turns. Each temporary stat penalty
retains the identity of its originating artifact for Curseweaver, including
after equipment changes or trading.

---

# 43. Loot

Enemy kills can provide:

1. Equipment/other loot
2. Artifacts (low chance)

<details>
<summary>Also</summary>
Mysterious tombstones (only liches)
</details>

Liches have an **80%** chance to give one Mysterious Tombstone directly to
the player's inventory on a credited kill, until the world's finite pool of
inscriptions is exhausted. Each inscription appears once per world in a
shuffled order. That pool is initialized from the loaded inscription catalog
when a world is generated (also when generation is retried), not when the page
first initializes the empty content placeholders.

Gold drops from enemy kills are currently **disabled** (the calculation is
still present in a code comment for easy reinstatement):

```text
random(1–5) × enemy tier, modified by Magic Find
```

Chests and Magic Find still grant gold normally; only the per-kill enemy gold
was removed. The rare-drop sparkle is visual feedback for already-resolved
loot, not a separate loot roll or an identification effect.

Monster templates may define a flat `lootTable`. Each entry specifies an item
`kind`, its **absolute drop chance** (0–1), and an optional fixed `count`
(default **1**). Entries without `group` roll independently: a creature can
drop guaranteed meat and an additional material, and Giant Spiders can drop
both Spider Silk (70%) and a Venom Gland (55%). Entries sharing the same `group`
are mutually exclusive: one group roll selects at most one item, with each
entry's `chance` representing its **actual probability per kill**. Group
probabilities must total at most 1; the remainder is the chance of no drop
from that group. All units of a stack are awarded by one roll. These drops
are separate from artifact and equipment rewards.

**Nymph** has a **20%** chance to drop one Healing Herb, independently of its
healing magic or ordinary humanoid gear. **Wyrdhag** has a **19.8%** total
chance to drop a Life Potion, Healing Herb or Mushroom, each with an absolute
**6.6%** chance and the same exclusive `healing` group. This loot chance does
not increase with Magic Find. Using its own healing item in combat does not
alter the separate death-drop roll. Identification scrolls have independent
per-kill chances and can drop alongside existing healing or equipment loot.
They are species-specific: magical or intelligent species are more likely 
to carry them. Tulla and Kveld retain their scroll drops despite not being humanoids.

| Species | Identification chance per kill |
| --- | ---: |
| Goblin, Orc | 1% each |
| Kobold | 2% |
| Wretchling | 3% |
| Imp, Centaur | 5% each |
| Skerva, Mummy | 10% each |
| Nymph, Tulla, Kveld | 15% each |
| Gorgon | 20% |
| Wyrdhag, Vampire, Serpent Queen | 25% each |
| Lich | 30% |

Three spell scrolls have independent monster-drop rolls alongside that loot.
Liches drop **Time Shift** at **5%**, Minotaurs drop **Call to Arms** at **3%**,
and humanoid species with the **Thief** ability drop **Kleptomania** at **0.5%**.
The Thief roll is based on the species, including after a monster has used
its theft ability. These chances are per loot-eligible death and do not scale
with Magic Find.

Monsters whose abilities include any shared monster-spell ability (`weaken`,
`slow`, `disarm`, `dispel`, `deathBolt`, `immunity`, `lowHpTeleport`, or
`sacrifice`) have an independent **15%** chance to drop one random wand when
they die through ordinary loot processing. This roll is separate from species
loot, Magic Find, and artifact drops, and follows the normal adjacent-award or
ground-drop rules. The thief drop rule, summoning, and non-spell abilities do
not qualify a monster for this roll.

The following **32 non-humanoid species** always drop raw meat on death
(except deaths that suppress ordinary loot), with fixed quantities:

| Meat per kill | Species |
| --- | --- |
| **1** | Giant Rat, Giant Bat, Wolf, Jackal, Hyena, Vulture, Giant Toad, Murkspawn, Chupacabra, Harpy, Bog Spitter, Thornmaw, Glaber, Tmusapod, Adelocosa, Barolg, Alacran, Amplyg, Spineback, Marsutal, Trogloraptor, Sifulian, Akravis |
| **2** | Boar, Hogwyrm, Giant Crab, Serpent, Lion, White Tiger, Manticore |
| **3** | Owlbear, Wyvern |

Other non-humanoid species provide **one tradeable material per successful
roll**, except Tholosum, which drops a stack of **two Chitin**. Each chance is
independent of other loot and Magic Find; a failed roll provides no material.
These are alternative drops, not extra meat:

| Material | Species and drop chance | Sell value per item |
| --- | --- | ---: |
| Shed Skin | Snake **50%** | 4g |
| Wasp Wax | Wasp **50%** (×1) | 10g |
| Chitin | Scarab **40%**, Giant Bug **50%**, Bellroach **65%** (×1); Tholosum **75%** (×2) | 5g |
| Blighted Root | Witherpod **50%**, Dreadling **45%** | 6g |
| Venom Gland | Cobra **55%**, Scorpion **60%**, Xibal **60%** | 10g |
| Spider Silk | Giant Spider **70%** | 12g |
| Amethyst | Vrakeber **40%** | 16g |
| Rare Trophy | NULK, SKELD, DRUSK, GAUR, ASHFANG, MIREHOWL and NHALUUN **100%** each | 60g |

Wyvern, Manticore and Alacran additionally have an independent **55%** chance to
drop one Venom Gland alongside their guaranteed meat. Either drop can be
collected separately when the creature is killed from a distance.

Materials are stackable and may be sold or dropped. Venom Glands can also be
consumed to prepare a poisoned weapon or arrow (see the Poison rules in §20);
Shed Skin and Wasp Wax are crafting ingredients for Waterskins. Other trade
materials have no crafting or consumption effects. Materials have dedicated
inventory artwork; the existing Amethyst item retains its current
mineral appearance and interactions. Fungus continues to drop **1–3 Mushrooms**
with certainty through its separate mushroom rule. Material drop configuration
lives in `content/enemy_templates.json`, while item properties live in
`content/items.json`.

All other species, including unlisted non-humanoids, have **no meat drop**. Meat
is a stackable supply worth **2 gold per cut** when sold. It cannot be eaten
raw, but can be roasted at a lit fireplace. Its inventory icon is
`img/icons/meat.svg`; it is represented by the standard supplies glyph in ASCII
mode. The quantities, chance and chosen species are configured in
`content/enemy_templates.json`; meat's item data is in `content/items.json`.

When the player's credited damage kills a monster from more than one Chebyshev
tile away, its ordinary loot (including remaining arrows, artifacts and carried
equipment) stays at the death tile instead of being awarded directly to the
backpack. This distance rule is cause-independent: it covers arrows, spells,
poison and bleeding ticks, Backtrail and any other delayed or indirect
player-credited damage. Adjacent kills retain normal auto-looting and automatic
weapon equipment. Multiple drops can occupy the same tile; matching stackable
items combine, and **F** picks up one ground entry per action until the pile is
cleared. These drops use the existing persistent ground-item system and do not
change drop chances, quest credit or combat timing.

Each generated Dwarven Fort/Ruins floor from **z:-3 through the deepest Ruins
floor** contains **1–2 loose Life Potions**, selected from reachable, safe,
unoccupied marble outside the Ruins stair halls and Fort stair landings. Both
arriving and departing stair rooms remain empty transit spaces, including during supply placement. The
count is configured under `dwarvenRuins.loot.lifePotionsPerFortFloor`; the
separate Dwarven Mines are not included. If a populated floor has too few
safe supply positions, the world is rejected through the existing population
validation and retry process, rather than accepting unsafe or missing supplies.
These supplies are ordinary ground items, not refillable containers.

Each ordinary **Library** room in the Ruins rolls independently for loose spell
scrolls on safe, reachable, unoccupied floor tiles. The first scroll appears
with **90%** chance. If it is placed, there is a **50%** chance for a second
scroll, and if that is placed a further **25%** chance for a third. Each
scroll independently uses the same kind roll: **5%** Identification, otherwise
one of 37 spell scroll kinds (Fear, Chaos, Fireball, Death Shield and the 33
artifact-derived spells). Each of the seven Geomancy scroll kinds has **1.5x**
the selection weight of every other kind (`geomancyWeight`). Per scroll, one
Geomancy kind has about **3.70%** chance and all Geomancy together **25.9%**;
every other kind has about **2.47%**. With enough free tiles, a Library places
0, 1, 2 or 3 scrolls with 10%, 45%, 33.75% and 11.25% probability, averaging
1.4625 scrolls. Libraries are the most concentrated random source of new spells.
Their pool is independent of the ordinary chest budget. The DF-imported
bookshelf room uses the same rules, and its scrolls may also appear in a
separated area behind an unmined rubble route.

## Enemy artifact drops

Only ordinary loot-eligible humanoids can roll an independent non-gear artifact
at death; prefix and equipment are not required. Lootless summoned ghosts,
Mimics (which retain their stored chest loot), and sacrificial deaths do not use
this path. Non-player deaths keep their ordinary loot eligibility, but cannot
trigger equipment conversion. A humanoid may drop both a trinket and converted
gear during the same death.

The permanent, rounded strength `S` is captured before death processing
(including equipment removal), using the same HP-inclusive score as the
strongest-kill record. `W` is the active enemy artifact drop-rate multiplier
divided by its configured neutral value: normally 1, or 1.875 in Relic World
(0.75 / 0.40).

```text
trinket chance = min(4.8% × W, S × 0.00025 × (1 + MF × 0.05) × W)
```

The normal cap is 4.8%; Relic World has a 9% cap. Natural trinket generation
retains its source-tier and MF quality rules, but uses only eligible powered
trinkets and their intrinsic or ordinary curse rules. This roll never creates a
new weapon, shield or armor. Converted equipment uses the separate rule in §44.
Other artifact sources (including guaranteed adaptive rewards and special
chests) are independent and retain their own generation rules.

## Loot audio

Picking up a loose item, opening a chest, and receiving loot from a visible
enemy play a cue for the reward. Gold, arrows, bows,
potions, keys, gems, forage plants and paper items have dedicated cues.
Meat and items without a dedicated cue share the same fallback. Gold,
paper items and the fallback each have several variants, selected randomly
without repeating the last variant of that cue when more than one is available.

When an event yields several items, an artifact takes priority over exceptional
gear and ordinary +6–10 ATK, DEF, SPD or MF prefixes, followed by rare loot
under the existing below-10% rules. Ordinary equipment and dedicated item cues
take priority over gold and the fallback in a mixed reward. When an enemy
drops ordinary equipment, it plays the gear-drop cue. When gear is collected
from the ground, it uses the usual pickup sound for equipment or bows regardless
of rarity. Rarity and artifact cues play for enemy drops and chest rewards.
The cue reveals no artifact powers or identification outcome. Offscreen enemy deaths,
including hidden Mimic rewards, stay silent. Loot from visible enemy deaths,
including Mimics, sounds one third of a second after the death cue. For
projectiles, this offset starts at impact. Loot is awarded immediately.

The first search of a corpse or set of remains plays one cue. When the search
yields loot, it plays the reward cue. When the remains are empty, it plays
the corpse search cue. Repeat searches are silent.
Crate breaking has two alternating variants. Dropping a bow, breaking a crate,
filling a waterskin with water and each
committed pickaxe use have action sounds. The pickaxe cue covers mining,
rubble strikes and clearing the collapsed mines entrance. Successful thief
robberies use their own cue, including both inventory theft and stolen gold.
Door actions have distinct sounds for closing, opening without a key,
unlocking with a key, and attempting to open a locked door without its key.
Breachable doors play the locked cue on first contact. A locked progression
gate plays it each time the player bumps or taps it without the matching key.
A blow that leaves the door standing uses one of two impact variants. The
blow that breaks it open has a distinct sound. The same cues apply to strikes
against a sealed chamber door.
Unlocked openings alternate between two variants without immediate repeats.
Visible humanoid openings use the same cue as an unlocked player opening.
Action and theft sounds can play alongside the loot cue. Melee and projectile
combat distinguish landed hits, glances, shield blocks and misses, including
dodges. Missed physical projectiles (arrows and thrown stones of either size)
use a separate flight cue, including wall arrows that hit no target. Arrows
that glance off armor use the same flight cue, even if they deal reduced
damage. Other damaging arrows use a distinct impact cue, including wall
trap arrows. A spike trap that damages the player or a visible enemy uses the
piercing stab impact cue; critical spike hits use the shared critical impact
cue. Enemy deaths visible on the current level use three variants without
immediate repeats. Player deaths use a separate stinger for both ordinary
death and permadeath.
Successive combat cues overlap so both a hit and its counterattack can play
to completion. Combat and death cues can play alongside loot. Impact timing
follows attack presentation where applicable and never delays the game rules.

Ordinary player melee hits use three impact variants for fists or blunt
weapons, four for slashing weapons, and one stab sound for piercing weapons.
The weapon's base type determines which sound plays, including for enchanted
gear and artifacts. Slashing critical hits choose between the shared 
critical impact and a sword slice reserved for that outcome.
Glancing blows and successful disarms have distinct cues. 
Animated weapons from Call to Arms use the same weapon-type impact cue as
ordinary melee hits, timed to their lunge impact; their misses and evades use
the miss cue. Unseen patrol guards use their own five-variant footstep cue
(see the corridor patrol rules in World Generation).
Shield blocks select from six variants without immediate
repeats and play at lower gain than ordinary combat effects. Drinking
potions, water or ale shares one cue. Eating any food or herb shares another.
These cues play when the item is consumed, so opening the inventory or
cancelling is silent.
Equipping or removing armor uses a gear rustle. Weapons and shields share a
draw sound. A swap within one slot plays one cue after the change succeeds.

Fireball uses one of two impact sounds per blast, including runic Fireball.
Committed Geomancy powers use an earth cue. Other spell effects and activated
artifact powers share a magic cue when their cast commits. A visible Wolf
successfully summoning its pack uses a howl instead of the magic cue.
Completing any Workshop recipe or gear operation plays a completion chime;
starting, interrupting or cancelling work does not. Lighting a campfire or
dwarven stove plays an ignition cue; refuelling does not. A committed spider
web pull plays a distinct cue at the start of the throw, not for other pull
flavors or failed attempts. The Crusher plays a sliding stone cue on each
actual inward or outward movement if the player is inside its footprint or
can see the moving mechanism.

Accepting a new NPC quest plays a pen-on-paper cue. Claiming the Hunter,
Fisherman or Dwarven Trade Ledger quest reward for the first time plays a
completion cue; ordinary conversation, objective progress and repeat turn-ins
do not. Level gains from a single XP award play one gong, even if several
levels are gained. Successful purchases and sales reuse the ordinary gold
variants independently of loot priority. Opening shops, rejected transactions
and other services stay silent.

Audio is presentation only. It consumes no gameplay RNG, changes no
save data, and stays silent during replay and in background tabs.

---

# 44. Enemy Equipment Drops

Humanoid enemies can carry equipment. The worn item affects the enemy's stats
and is dropped as that same item when the humanoid dies. Biological monsters
retain ordinary material drops.

## Humanoid equipment effectiveness

Each humanoid receives one seeded, persistent effectiveness factor uniformly
distributed from **0.50 to 0.70**, replacing full **1.00** effectiveness. The
same factor applies to positive equipment ATK, DEF, SPD, HP and GRACE, including
modifiers, stolen gear and replacement gear. Negative modifiers and existing
gear penalties retain their full effect. HP gains round to whole HP; other
combat stats retain fractions internally and display rounded values. Weapon
GRACE still replaces natural GRACE, with an effective minimum of 1.

The factor belongs to the monster, is not revealed in its tooltip, and does
not reroll when gear changes. Replacing equipment removes its previous applied
bonuses before applying the new item. Nonhumanoid thieves retain full gear
effectiveness. Items themselves remain unchanged and drop with full stats;
the random effectiveness makes enemy stats a less precise clue to modifiers.
The multiplier and applied bonuses persist in current saves and replay states.

## Equipment is generated on spawn

Humanoid equipment is determined once at spawn, before the player encounters it.
All ordinary humanoid populations (surface, caves, Fort, Ruins, Tower, Labyrinth
and Mines) use the same equipment generator. Scripted encounters and summons
with dedicated equipment rules retain those rules. There is no separate
underground roll or second attempt on floor entry, loading or replay
restoration.

Preparation is recorded for each ordinary humanoid before rolling. Even if both
rolls fail, another preparation call cannot reroll equipment or reapply humanoid
HP scaling. The completed state survives saving and replay. Enemies that arrive
with scripted equipment also count as prepared.

The game performs up to two independent rolls:

```text
firstRoll    = min(90%, (45% + tier × 3%) × depthMultiplier × prefixMultiplier)
fallbackRoll = min(90%, (45% + MF × 2% + tier × 3%) × depthMultiplier × prefixMultiplier)
P(equipment) = 1 - (1 - firstRoll) × (1 - fallbackRoll)
```

The fallback runs only if the first roll fails. The existing world-trait
adjustment to the first roll's base probability and category weights is
retained. The prefix multiplier is 1 by default; individual ordinary prefixes
can be configured to increase both rolls through
`enemyEquipmentPrefixMultipliers`. No additional prefix bonus is enabled by
default. The actual selected prefix is known before the ordinary equipment
rolls, even when its stat effects are applied afterward.

The depth multiplier is `min(1.10, 1 + max(0, -z) × 0.02)`, applied to each
roll before its existing 90% cap. It uses the monster's spawn Z, not the
player's current floor.

| Z | Depth multiplier | Tier 1, MF 0 | Tier 3, MF 0 | Tier 5, MF 0 |
|---:|---:|---:|---:|---:|
| 0 or above | ×1.00 | 72.96% | 78.84% | 84.00% |
| -1 | ×1.02 | 73.95% | 79.82% | 84.95% |
| -2 | ×1.04 | 74.92% | 80.78% | 85.86% |
| -3 | ×1.06 | 75.87% | 81.72% | 86.75% |
| -4 | ×1.08 | 76.81% | 82.63% | 87.61% |
| -5 or deeper | ×1.10 | 77.72% | 83.52% | 88.44% |

These are combined probabilities at neutral world settings with no prefix
multiplier. Unprefixed tier-1/2 enemies can carry gear without being eligible
for artifact conversion; prefixed humanoids and unprefixed tier-3+ humanoids
use the existing strength-based artifact conversion rule below.

### What Magic Find does here

**Magic Find affects the chance that the humanoid gets equipment, but it does
not improve the quality of the worn item.**

The first equipment roll does not use MF. If that roll fails, MF increases the
fallback's base chance by `2%` per MF before the spawn multipliers and 90% cap.
The first roll creates equipment at the enemy's own tier. On the fallback
roll, the chance to generate one tier lower is:

```text
max(5%, 35% - (enemy tier - 1) × 5% - MF × 1%)
```

At MF 0 this is 30% for tier 2, 25% for tier 3, 20% for tier 4, and 15% for
tier 5, making stronger humanoids increasingly likely to wear and ultimately
drop equipment matching their own tier.

Crucially, both equipment-generation paths create the item without passing MF
into the item generator. Therefore MF does **not**:

- increase the tier of the worn weapon/armor/shield
- increase its modifier chance
- increase its modifier amount
- reroll the item when the humanoid dies

### Monster-tier equipment quality

The generation tier is an upper limit on base equipment, not a guarantee of
matching equipment. Within that eligible base-item pool, each item has weight
**2** when matching the source monster's tier, **1.5** when one tier below, and
**1** when further below. Items remain individually weighted, so tier
probabilities also depend on the number of eligible catalog entries. The
fallback roll may lower the upper limit by one, but the original monster tier
still determines quality and weights. Chest and Merchant base selections retain
uniform weighting.

Monster tier additionally improves prefix strength and the exceptional gate as
specified in section 36. Player MF still does not improve worn-item modifier
quality. An exceptional roll may promote a weak base item above the source tier;
that is an intentional tier-5 quality classification, not a new base item.

Only enemies actually assigned the **arrow-shooter role** may wear a Hunting
Bow. Having a species capable of ranged attacks is insufficient: a non-shooting
Kobold, a stone thrower or a non-shooting humanoid uses the melee-only weapon
pool. The shooter role is decided before rolling equipment. Monsters that cannot
shoot arrows cannot equip bows stolen from the player or taken from a corpse. If
such gear is found equipped in a restored game, its combat bonuses are removed
with the invalid equipment. A bow-capable archer remains eligible even after
running out of ammunition.

The worn item is already stored on the enemy as `e.equipment`. Combat
glancing-hit messages and enemy tooltips (both hover inspection and pinned
combat tooltips) show only the equipment's base name, so they do not reveal a
modifier prefix before the item drops. Distant ground-drop messages likewise
show only the base item name. A collected ordinary gear item reveals its full
modifier prefix, while an unidentified artifact keeps its hidden identity. Every
enemy item-drop message omits the indefinite article before the item name (for
example, a nearby collected "Mighty Crescent Blades" or a distant "Short Bow").
Stackable rewards still display quantities when appropriate. This wording
applies to regular gear, ammunition, special enemy drops, and biological
materials without changing reward probabilities or inventory items.

The item type is selected independently:

- weapon: 50%
- armor: 25%
- shield: 25%

## Death drop

Ground loot from enemies on impassable terrain lands on the nearest walkable
tile on the same level. Among equally near tiles, prefer the one closest to
the player, then use a fixed coordinate order without consuming RNG. This
also applies to recovered stolen property and carried dungeon keys. Ordinary
drops on walkable terrain and direct inventory rewards remain unchanged. Loot
from enemies killed in water or rivers stays on the death tile.

When a humanoid with stored equipment dies, the game drops that exact weapon,
armor or shield, rather than generating replacement gear. A player-credited
kill of a humanoid with an ordinary prefix or tier 3 or higher, or a
successful player-caused physical Disarm of such a humanoid, may augment
eligible stored equipment as an unidentified artifact. Special encounter names
do not substitute for an ordinary prefix on tier 1–2 humanoids. No new gear
is generated solely to provide a conversion candidate. An already
existing artifact, stolen player property, a protected Hunter quest item, and
abstract shooter weapons or ammunition cannot convert.

## Equipment artifact conversion

With rounded permanent monster strength `S`, current Magic Find and world
multiplier `W` (see §43):

```text
conversion chance = min(0.325, 0.0035 × S × sqrt(S / 35) × (1 + MF × 0.05) × W)
```

| Strength | MF 0 | MF 10 | MF 20 |
|---:|---:|---:|---:|
| 20 | 5.29% | 7.94% | 10.58% |
| 30 | 9.72% | 14.58% | 19.44% |
| 40 | 14.97% | 22.45% | 29.93% |
| 50 | 20.92% | 31.37% | 32.50% |
| 60 | 27.50% | 32.50% | 32.50% |
| 80+ | 32.50% | 32.50% | 32.50% |

These are normal-world probabilities conditional on eligibility, not per kill.
The hard 32.5% cap applies in all worlds. Prefix identity does not independently
modify the probability; unprefixed tier-3+ humanoids use the same formula.
Higher strength does not upgrade the original item's tier or modifier. See §38
for preserved properties and ability-only generation.

A humanoid currently has one physical equipment slot. A valid conversion roll
consumes the enemy's sole attempt whether it succeeds or fails. Ineligible
gear and unsuccessful Disarm do not spend an attempt. The persistent spent flag
survives re-equipping, acquiring replacement gear, floor changes, save/load and
replay. Disarm uses the pre-removal strength and only the actual disarmed item;
later death uses the then-current permanent score for its independent trinket
roll and the strongest-kill record. An already spent attempt never resets.

Death resolves the trinket roll before conversion, using one shared snapshot of
strength and MF. Conversion and Disarm are synchronous seeded decisions; item
placement, automatic collection and hidden identification follow the existing loot
rules. Disarm does not reveal rarity or artifact status through drop feedback.
Death drops still use their usual rarity sounds and visuals. Each equipment
instance is delivered at most once, including stolen gear recovered after Disarm.

The level-11 target of 3–5 additional gear artifacts is a balance estimate, not
a guaranteed outcome. The calibration script
(`tests/enemy-artifact-balance.cjs`) samples 75 humanoid kills (30/25/15/5 at
tiers 1/2/3/4; MF 0/5/10 over consecutive groups of 25). Other kills and
guaranteed rewards are excluded. Its fast `--fixture` mode evaluates the saved
population unchanged. An absent item does not reveal whether preparation was
skipped or its rolls failed, so this mode never regenerates equipment or adjusts
monster stats. It compares current conversion eligibility with a prefixed-only
counterfactual on the same population; neither result measures the
equipment-generation fix. Relic World figures in this mode apply only the
artifact probability multiplier, not a new world's population or traits. Fresh
generation is required to measure current spawn rules. Neither mode simulates XP
progression to level 11 or acquisition from all sources. Actual exploration
routes and generated populations vary; conversions are gross rewards, not net
gain over random artifact loot.

---

# 45. Chests

The surface and underground areas contain chests. Generated chests, potions and
scrolls cannot occupy the same tile on the same level/map. Every newly opened
chest also has an independent **0.5%** chance to contain a Flint Stone,
including guaranteed equipment/artifact chests. This extra roll leaves the
ordinary chest reward probabilities unchanged. Generated ordinary chests are
also marked for one bonus wand at generation, with a tier-based chance of
**3% / 4% / 5% / 6% / 7%** for tiers 1–5. The mark is saved on the chest and
opening it grants the unidentified wand alongside the normal reward without
changing the reward table's category probabilities. Special reward chests
marked `artifactGuaranteed`, royal treasury, labyrinth treasure, vault, gallery,
trap-chamber, crusher and progression chests are excluded. A Mimic made from a
marked chest keeps the wand in its fixed contents, like the existing Flint
Stone and Potato bonuses; the extra Fort chests created during Mimic setup are
not marked. Surface loose supplies sample legal, unoccupied ground-item
positions without replacement, preserving configured counts while enough valid
positions exist. Cave loot already reserves each selected position. Runtime
drops are unaffected. Loose scrolls of
Identification, Invisibility, Fear, Chaos, Fireball and Homecoming are collected
when the player steps onto them, just like other loose consumables; their
inventory stacks and save/replay behavior follow the ordinary item rules. The
surface starts with up to four remote tier-3 chests guarded by tier-3+ monsters,
ordinary chests at roughly one per **720 eligible walkable tiles**, and up to
twelve additional edge chests. The ordinary chest density
(`spawning.surfaceTilesPerChest` in `content/map_config.json`) preserves the
former 45 chests per ~32,370 eligible tiles of a 260 × 180 world. Up to five of
the edge chests are placed along the northern edge first; remaining ones can
appear on any edge. Each edge chest is on walkable ground within a tier-3+
monster's aggro range, with tier matching that monster.

Submerged treasure adds **15–30 ordinary surface chests** per generated world,
controlled by `surfaceLoot.submergedChests` in `content/world_generation.json`.
They spawn only in deep `water`, both in edge-connected seas and enclosed lakes,
**4–8 swimming steps from the nearest walkable dry shore**, measured across
water using eight-direction movement. Water directly beside shore is distance 1;
shore-near tiles at distances 1–3 cannot contain these chests. Small lakes and
water bodies lacking eligible positions are excluded; if a world does not have
enough eligible water, actual placement falls below the requested count rather
than violating the minimum distance. The `lakeShare` knob gives enclosed lakes a
35% share when sufficient qualifying positions exist, otherwise the remainder
can be placed in the sea (or vice versa). No ground item or occupied creature
may share a submerged chest tile. Ordinary surface chest tier uses the same
spawn-distance formula and tier config; contents, Magic Find, and gold bonuses
use the existing chest system. Chests are collected by entering their water
square and do not alter swimming or drowning mechanics. On the main view they
render half-submerged, using the same water clipping treatment as swimming
creatures. In tile mode, each visible chest gently bobs in place (about one pixel
sideways and two pixels vertically at 40-pixel tile size, on a 2.7-second
cycle). The phase depends on the chest's position. The player gently bobs in
deep `water` (lakes and seas) at a constant rate, including while drowning.
Its vertical bob moves **downward from the usual sprite position, never above
it**, so the fixed water clip cannot cut off the top of the head. River tiles
retain their half-submerged clipping but **do not bob**. Clipping and the
waterline stay anchored to the tile. Chests are never shown outside current
sight. Other remembered ground objects use the same water clip on water. Land
actors, ASCII sprites, and game positions stay still;
movement is only visual: loot coordinates, swimming turns, RNG, pickup, save,
and replay rules are unchanged. They are created at world generation and
persist with the normal ground item save/replay state.

Generic z:-2 ordinary caves now use the **world-wide, area-derived reward
budget** in §15 instead of one fixed chest quota per source cave. Tier-2 and
tier-3 chests preserve the same loot selection described below. Shallow caves,
surface loot and special dungeon package chests are unaffected.

Chest loot can include:

- gold
- Arrows (10–50)
- Short Bow (rare)
- Potato (independent 0.5% chance per ordinary chest)
- Chitin (1–5, rare)
- weapons
- armor
- shields
- Life Potions
- Scrolls of Invisibility
- Potions of Speed
- Wands
- Scrolls of Identification

Chest tier affects loot.

Some special chests guarantee artifacts (i.e. one chest in dwarven fort ruins).

## Hidden Mimic chests in the Dwarven complex

The Dwarven Fort entrance level (z:−3) has **four additional ordinary chests**
placed on safe reachable marble, away from the entrance, occupants, and other
chests. If the Fort cannot fit all four chests under these rules, world
generation rejects the layout and tries another. After Fort and Ruins chests
have been placed, one seeded roll chooses the total number of Mimics across
**all Fort and Ruins levels combined**:

| Mimics | Probability |
|---:|---:|
| 0 | 10% |
| 1 | 63% |
| 2 | 13.5% |
| 3 | 13.5% |

Thus, 90% of worlds receive a guaranteed first Mimic. Independently, 30% of
those add one or two more with equal chance. The result is capped at **three
in the complete Dwarven complex**, at most half of its total chests; at least
one genuine chest always remains. Both Fort and Ruins can receive Mimics, but
their individual floors need not contain one. Guaranteed artifacts, scripted
and progression-sensitive rewards, royal treasury, vault, trap-mechanism, and
labyrinth goal chests are excluded from replacement. The first Tower labyrinth
layer (z:−1) has **one additional, guaranteed Mimic** in a dry, nonessential
dead end and is **not** included in the Dwarven cap.

An unrevealed Mimic is indistinguishable from a real chest until a visible
player moves within **Chebyshev distance 1** (including diagonals), or the
player attempts to enter/open the disguised chest (even while invisible). Each
consumed player turn checks Mimics **only on the active level**. Being in FOV
resets the unseen counter and cancels an unrolled episode. After **three
consecutive unseen turns**, each out-of-view episode receives precisely one
**65% chance** to move by one of its eight neighboring squares. Failing the
roll, or finding no safe destination, means it does not move again until a new
episode; re-entering a level starts a fresh unseen episode. A destination must
be safe, unseen, nonhazardous and unoccupied, and must not be stairs, doors,
traps or loot. The hidden chest is a traversable ground item, not a wall:
movement into a one-tile passage does not change walkable terrain or sever
connectivity. A failed shift requires a blocked, unsafe, occupied or visible
destination; only successful shifts change the position. No animation, detection
message, tooltip, or new map-memory marker exposes the movement. The terrain
remains explored, and no chest sprite is ever remembered: neither the old nor
the new disguised position shows a chest outside current sight.

Each Mimic chest stores its ID, original chest loot, position, unseen counter,
per-episode roll flag and episode index in the ordinary chest save/replay
state. The 65% shift roll and destination use a stable seed of world, floor,
chest ID, and episode, **not animation timing or a fresh random draw on
reload**. Its normal-chest reward table is resolved when placed (at generation
MF 0), including separate **0.5% Flint Stone** and **0.5% Potato** bonus
rolls. Both extras use the normal item catalog and are saved with the fixed
contents, so restoring a save/replay never rerolls them. The hidden state is
never exposed by UI. An ordinary chest still rolls loot when opened, so any
Magic Find gained later can affect that ordinary chest, not the Mimic's
already fixed contents.

## Chest loot selection

A Dwarven Ruins Library places up to three loose spell scrolls as described in
the Library rules above: **90%** for the first, then **50%** for a second and
**25%** for a third when prior scrolls were placed and tiles are free. Each
scroll's first 5 percentage points yield Identification; otherwise its spell
kind is drawn from the Library pool, where each Geomancy kind has **1.5x** the
weight of every other scroll kind. The DF-imported bookshelf room uses the same
rules.

Ordinary physical chests first roll for an artifact using their source tier:

| Chest tier | Base artifact chance (MF 0) |
|---:|---:|
| 1 | 0.15% |
| 2 | 0.35% |
| 3 | 1.30% |
| 4 | 2.40% |
| 5 | 4.50% |

```text
artifact chance = min(1, base chance × (1 + MF × 0.05))
```

A success replaces the main reward with one unidentified natural artifact,
50% gear and 50% standalone trinket. Generation uses the chest's source tier
(not its ordinary gear cap) and opening-time MF. Existing independent Flint
Stone and Potato rolls still occur. The enemy artifact world multiplier does
not apply. Guaranteed, labyrinth final and royal treasury rewards retain
their dedicated rules; skeletal remains that reuse the ordinary loot table
keep the original non-artifact loot pool. All rolls resolve synchronously. Mimics resolve
this same reward at generation MF 0 (see §20).

On artifact failure, one roll determines the ordinary loot outcome. Chests
split scroll results evenly between existing and artifact-derived scrolls.
The existing pool keeps Chaos at **1%** and shares the rest proportionally
using the other existing scroll weights.

| Result | Ordinary chest | Ordinary Ruins chest |
|---|---:|---:|
| Gold | 26.5% | 25.5% |
| Arrows | 7.5% | 8% |
| Short Bow | 0.5% | 0.5% |
| Chitin | 0.5% | 0.5% |
| Gear | 22.6% | 22.6% |
| Life Potion | 13.7% | 13.7% |
| Speed Potion | 4.5% | 4.5% |
| Stone Skin Potion | 3% | 3% |
| Berserk Potion | 3% | 3% |
| Existing scrolls (including Chaos and Identification) | 9.1% | 9.35% |
| Artifact-derived scrolls | 9.1% | 9.35% |

The artifact-derived pool uses weight `1 − a + a × 350 / priceBonus`, with
`a = 0.45 − 0.075 × (tier − 1)`. Blink multiplies its weight by **1.2**.
Each spell's share is its weight divided by the total of eligible weights.
Higher tiers give expensive powers a larger share of their scroll pool.
Magic Find only affects the preceding artifact roll, so multiply each
listed chance by the probability of failing that roll to get its chance
per opened chest.

An ordinary chest's gold result is **15–30 gold per tier**, plus **2 gold
per Magic Find point** before the world's chest-gold multiplier and rounding.
Scripted reward chests have their own rules.

The **100-point roll chooses the result category**. If the result is gear, a
second roll chooses weapon/armor/shield according to that chest entry's
configured chances. Arrows and Chitin use seeded uniform stack counts and merge
with existing inventory stacks. Short Bows may have ordinary weapon prefixes and
use the normal auto-equip rule. The nine percentage points assigned to these
three outcomes come entirely from gold; every other ordinary chest outcome
retains its conditional chance. Guaranteed artifact and royal treasury chests
retain their separate rewards.

Gear generated from a chest uses the chest tier (capped by the entry's
`gearMaxTier`) and passes the player's Magic Find into the item generator.

World generation buries five equipment finds beneath random surface sand tiles.
**Two of the five are guaranteed unidentified gear artifacts** (weapon, shield
or armor, tier-3–5 artifact source); the other three are ordinary gear. The
counts and tier range are configured in `surfaceLoot`. These hidden
`buriedgear` objects have their positions, complete rolled items and identities
fixed during world generation. They are not rendered and cannot be collected
by walking over them. Digging the exact tile with a shovel uncovers the
predetermined item before the ordinary 1–100 digging roll.

Two additional random artifacts are buried on separate surface sand tiles as
hidden `buriedartifact` objects. Each rolls a random artifact tier from 3–5
during world generation. They follow the same shovel-only discovery rules and
are also independent of the normal digging/foraging RNG.

Backward compatibility: saves created during the temporary visible-item
implementation may contain ground objects with `kind: "gear"`. The game treats
those legacy objects as buried gear everywhere: they are excluded from map
tooltips, nearby-item inspection, and Old Hunter quest targeting, and can only
be recovered by digging their exact tile with a shovel.

A chest marked `artifactGuaranteed` skips the normal 100-point loot roll and
directly creates an artifact using the chest tier and the player's Magic Find.

---

# 46. Ground Consumables

Loose consumables include:

- Life Potions
- Scrolls of Invisibility
- Potions of Speed
- Wands

They are picked up by walking over them.

Each generated surface world places up to **3 loose, unidentified wands** on
legal, unoccupied ground positions after the ordinary loose supplies. Their
positions and kinds use a side-effect-free hash of `WORLD_SEED` and tile
coordinates, so they do not change the ordinary supply budget or advance the
world-generation RNG. The resulting ground items are saved and picked up
like other loose supplies.

---

# 47. Consumables

## Life Potion

Fully restores HP.

HP restored by a Life Potion, Healing Herb, edible Mushroom, berry regeneration,
Troll regeneration, or a living player's Temple blessing uses the existing
floating damage-number animation with a green `+<actual HP>` label. The amount
is capped by missing HP; no number appears at full HP. Death revival and
character setup are separate from healing and do not show this animation.
Herb and edible-Mushroom recovery messages also report the actual capped HP.

## Scroll of Invisibility

Grants approximately:

```text
20 turns invisibility
```

Wyrdling increases the duration by 25%: 20 turns become 25 turns. Reading
the scroll consumes the first turn, leaving 19 or 24 subsequent turns,
respectively.

While invisible, enemies without `trueSight` or `blind` never acquire or chase
the player and continue to wander normally. The following hit reactions apply to
those enemies; Oculus and blind monsters use ordinary combat. A hit on a
surviving enemy, even a zero-damage glancing hit, provokes exactly one immediate
reaction instead of that enemy's wander action for the turn. A miss causes no
reaction; evasive enemies cannot use their special dodge against an invisible
attacker. An enemy killed by the attack cannot react. A single roll gives 10%
confusion (no action), then a flee chance of
`clamp(30% - 2% × enemy tier - 1% × enemy AGGRO + 0.5% × damage received, 5%, 90%)`.
On a flee result, the enemy moves one tile to an open walkable neighbor,
preferring maximum distance from the player; if no tile is available, it stays
put and reports being cornered. The remaining probability is a wild lash-out: if
still adjacent, the enemy makes one ordinary attack with one tenth of its normal
hit chance (including normal damage, armor, and critical-hit rules). No reaction
grants lasting awareness or subsequent pursuit. God mode invisibility uses the
same hit reaction; with its invisibility toggled off, ordinary visible combat
applies. Invisibility is therefore not guaranteed protection when attacking.

The merchant stocks three Scrolls of Invisibility at 200g each, configured
under `scrolls.invisibilityScroll` in `content/merchant_stock.json`. The
exhausted stock remains saved with count zero rather than replenishing on
load; selling a scroll back to the merchant makes it available again.

## Scroll of Homecoming

Returns the player to the Temple. Temple healing follows the same level 1
exception, XP rule from level 2 onward, and 70-HP cap. Its canonical item kind
and replay action are `homecomingscroll`, and its icon is
`img/icons/homecomingscroll.svg`. Its merchant price is 70g, with twelve in stock
at world creation. This stock is finite and never automatically replenished
after purchases, save/load, or replay restoration. Selling a scroll back adds
exactly one scroll to the available stock. The stock config key is
`scrolls.homecomingScroll`.

Homecoming cannot be read inside the surface Temple sanctuary that monsters
avoid. This also applies when casting it from a Spell Cairn. Carrying Exile
or Drifter prevents reading Homecoming, even if unidentified. A blocked
attempt consumes no scroll, turn or RNG (including berserk frenzy) and
does not create or replace the bound Scroll of Wayfaring. The log names
a known blocking power, or uses a generic message if none is identified.
The restriction does not block reading an existing Scroll of Wayfaring.

## Scroll of Wayfaring

Reading Homecoming consumes one unit of its stack and creates a bound Scroll of
Wayfaring storing the exact departure coordinates (X, Y, Z and level identity,
including the exceptional Crypt map). Only one return scroll can be held: a
subsequent Homecoming replaces its remembered destination if it remains
loose. When Wayfaring is loaded into Spell Cairn, Homecoming preserves that
stored destination instead of creating a second return scroll. Reading Wayfaring
consumes it and returns the player to that exact tile from any location; it
cannot be purchased, sold, dropped or independently generated, and it does not
qualify for merchant scroll resupply. Both readings follow the normal inventory
and swimming restrictions and each costs one turn. Wayfaring does not grant
Temple healing or a new Homecoming scroll.

A blocked or invalid destination (or already standing on the remembered tile)
leaves the scroll intact without spending a turn. An actor occupying a valid
landing is deterministically displaced to a safe free tile when possible; the
player never arrives at substitute coordinates. Normal floor-entry effects,
surface absence tracking, and landing hazards still apply. The spell is a
magical relocation, not a vertical passage: it does not change world geometry
or relax the matching X/Y rule for physical connections. The bound destination
is part of the inventory instance persisted in saves and replay snapshots.

## Potion of Speed

The Potion of Speed ground tile uses `img/tiles/speed-potion.png`: a transparent
yellow-liquid variant of the Life Potion bottle. Both potions use scale 0.9;
the speed potion’s previous oversized scale was 1.5. ASCII colors are unchanged.

Grants:

```text
round_with_consumable_bonus(3 + round(current SPD / 3))
```

for:

```text
15 turns
```

The player's current SPD is sampled immediately before the potion activates,
so the potion never feeds its own bonus back into the formula. Wyrdling
increases the complete calculated effect and duration by 25%. For example, a
player at 6 SPD receives `3 + round(6/3) = +5 SPD`; a Wyrdling receives +6 SPD
after the 25% bonus is rounded, for 19 turns.

## Tactical consumables

All six items are stackable Supplies in `content/items.json`. Reading or
drinking uses one ordinary turn, with the same swimming restrictions as existing
supplies. Each has a unique transparent image shared between inventory and
ground rendering, a colored ASCII glyph (`?` for scrolls, `!` for potions), and
an inspection action that describes its rules without consuming it.

| Item | Effect | Duration | Base value / sell value |
|---|---|---|---|
| Scroll of Fear | Tier 1–3 monsters within 5 tiles flee; undead require Exorcism | 10 turns | 80g / 40g |
| Scroll of Death Shield | One fatal damage event leaves the player at 1 HP | Until spent | 200g / 100g |
| Scroll of Chaos | Relocates the player and monsters within 8 tiles | Immediate | 120g / 60g |
| Scroll of Fireball | 21-tile, wall-clipped blast; 10–50 damage per creature, including the player | Immediate | 250g / 125g |
| Potion of Stone Skin | `+6 + floor(DEF / 6)` DEF; −3 GRACE | 15 turns | 60g / 30g |
| Potion of Berserk | `+4 + floor(ATK / 6)` ATK; −3 DEF; −2 GRACE | 15 turns | 60g / 30g |

Fear excludes undead regardless of tier unless Exorcism is carried; constructs
and other non-humanoid species remain eligible. A disguised Mimic within Fear radius reveals before
target selection, so its tier-3 construct is frightened by the same cast (unless
protected by an existing immunity). Radii use Chebyshev distance
(eight-direction tile distance) on the current map and level. Wyrdling extends
Fear to 13 turns and the two potions to 19 turns. Chaos can teleport creatures
from one side of iron prison bars or a closed barred prison door to the other,
but cannot land on an impassable bar or pass through opaque walls and ordinary
shut doors. Safe landing, terrain, and occupancy rules remain unchanged. It also
multiplies each combat potion's entire positive stat bonus by 1.25, rounded to
the nearest integer after adding the flat and scaling portions:

```text
Stone Skin DEF bonus = round((6 + floor(DEF / 6)) × 1.25)
Berserk ATK bonus = round((4 + floor(ATK / 6)) × 1.25)
```

At 18 DEF, Stone Skin gives +11 instead of +9 DEF; at 18 ATK, Berserk gives +9
instead of +7 ATK. Their GRACE/DEF penalties are unchanged. Fear's radius and
tier restriction, Chaos's radii and Death Shield's single charge are unchanged.
As with Speed and Invisibility, the activation action consumes the first
duration turn. Fear resolves one retreat action on that turn; its remaining
timer then reads 9 (or 12 for Wyrdling). Potion counters read 14 (or 18).

**Berserk frenzy:** while Berserk is active and at least one living enemy
is adjacent, each attempted movement, wait, or ordinary consumable use has a
**25%** chance to be replaced by an immediate melee attack against a uniformly
random adjacent enemy. The attack consumes the attempted action's single turn;
an interrupted consumable is not spent. The ordinary melee attack rules and
counterattack phase still apply. With no adjacent enemy, the intended action
proceeds without a frenzy roll. Berserk cannot initiate an attack while the
player is protected by sanctuary. Berserk overrides Confusion when both might
interfere with movement. This drawback does not alter the potion's stat bonuses
or duration. RNG rolls and target choice happen at action resolution, before
animations, and are attributed to the attempted action in replay recordings.

**Fear:** every eligible monster in range is affected, including unseen or
sleeping monsters. It retreats even from an invisible player and cannot shoot,
summon, charge or pull while afraid. A monster with no retreat destination may
use ordinary adjacent melee if it can see the player; it otherwise stays put.
Any positive damage, including trap damage, ends that monster's fear
immediately, even before its action later in the same turn; misses and zero
damage do not. Fear takes priority over the immediate reaction to a non-damaging
invisible hit. Repeated casts refresh to at least the new full duration, never
add durations. Fear timers expire on elapsed world turns even if the player
changes maps. A violet face marker and a Frightened tooltip counter distinguish
it from wounded fleeing. Ordinary Ruins warnings from moving fleeing monsters
still apply.

**Death Shield:** Castaway, when available with a safe reachable shore during
actual swimming, resolves before Death Shield. If neither protects a fatal
direct enemy hit, Divine Intervention may attempt a rescue, followed by
Grim Bargain if the hit is still fatal. Death Shield protects against
melee, ranged attacks, poison, freezing, drowning, poisonous mushrooms and
dungeon traps. The charge is consumed immediately at damage resolution; another
hit or hazard in the same turn can kill the player. Melee and ranged combat logs
show the triggering hit **before** the shield-shatter message, even when a
faster weapon earns a follow-up strike. Shield resolution still occurs
synchronously before status effects, knockback and that next hit. It neither
heals further nor cures poison. There is no expiry and healing does not recharge
it. Reading another while ready consumes neither item nor turn. Its ready status
stays visible, with a distinct shield-breaking message and floating effect.

Scroll effects separate validation and gameplay resolution from the
inventory action. Reading a scroll owns its item consumption, player turn,
replay entry and scroll-use telemetry; Fear, Chaos, Death Shield,
Invisibility and Fireball reuse effect resolvers. Fireball still handles
manual targeting in its existing interface, with one common resolver for
its damage, Mimic interactions, shields and delayed death presentation.
Pure validation does not roll RNG or consume items. A blocked scroll keeps
its turn and inventory. Homecoming and Wayfaring share their travel-effect 
resolvers with Spell Cairn while retaining one turn and one 
replay action per direct reading.

**Chaos:** the affected set is captured before anyone moves. Each actor receives
a random distinct safe destination within 8 tiles of its own starting position,
in its currently reachable terrain component on the same map/level. Connectivity
uses that actor's movement abilities and eight-direction movement; closed and
locked doors block connectivity. Landing tiles must be walkable dry ground,
excluding water, rivers, lava, ice, trap triggers and occupied tiles. NPCs never
move; monsters cannot land within the surface Temple's sanctuary. Original actor
tiles remain reserved so an actor without a valid destination can safely stay
put. The player is resolved first, then monsters in their existing stable order.
Only actors with valid destinations consume a seeded destination roll. Movement
resolves together before presentation; exploration, swimming state, occupancy
and player pickup are updated immediately. Teleportation does not automatically
enter stairs or another map. It cannot bypass the Tower's sealed outer
masonry, and the Tower does not force a monster swap. Ordinary random loot
may still contain Scrolls of Chaos. Monsters receive their ordinary action after the
scroll is used.

**Combat potions:** bonuses are sampled when drunk from the corresponding
current stat excluding both combat potions. The stat used for scaling is floored
at zero; gear, racial bonuses, terrain and other existing modifiers still apply.
A repeated dose replaces the sampled bonus and refreshes duration without
stacking or feeding its own bonus back into the formula. Both potion types may
coexist. GRACE penalties stack with gear penalties in the character sheet's
penalty total and combat timing; the existing minimum effective weapon GRACE of
1 still applies, so slow weapons pay less of a timing cost. Expiry or actual
death removes the modifiers. Highscores uses permanent stats, excluding both
potions and their GRACE penalties.

Ordinary chests use the percentages above; guaranteed-artifact chests keep their
artifact rule. Surface loose supplies first use the ordinary replacement
tables in `content/loot_tables.json`. The nine scroll slots have a **15%**
Invisibility branch and an **85%** branch weighted **5:2:1:1** for
Identification, Fear, Chaos and Fireball. The Speed Potion slots have a
**40%** chance to become a tactical consumable.

Each surface result that is a spell scroll then has an equal chance to
retain the original spell or draw from the artifact-derived spells using
**tier-1 weights**. This applies to spell scrolls from either set of loose
supply slots. Identification keeps its original odds, averaging **4.25
copies per world** across the nine scroll slots. The pool split adds no
extra slots. Generic deep-cave provision slots contain Life Potions or
Identification scrolls.

Player potion timers, exact sampled bonuses and ready shield charge, plus each
monster's remaining fear timer, initialize on new actors, persist in current
saves and replay snapshots, and restore without rerolling effects. Save version
55 rejects older saves/replays; no conversion is provided. All item RNG and
state changes run synchronously before animations.

## Scroll of Fireball

Reading opens targeting without consuming a scroll, turn, or RNG. Choose a
visible, unobstructed tile within **6 tiles Chebyshev distance**. On desktop,
hover to preview and click once to cast; Escape cancels. No Cast/Cancel panel is
shown. Arrow keys/WASD move the aim and Enter casts. On touch devices, tap to
preview, then press Cast or tap the same tile again. Cancel/Escape costs
nothing. The amber range overlay and stronger blast overlay work in tile and
ASCII modes; the player's tile turns red when inside the blast. Targeting closes
on save restoration and is never persisted.

Without Burst Bending, the footprint is **5×5 with the four corners
removed (21 tiles before clipping)**. Relative offsets run from −2 to +2 on each axis, 
centered on the selected tile. The projectile lands at that exact center. 
Walls, opaque terrain and shut opaque doors block both the shot and straight blast rays;
two touching opaque corners also block diagonal fire. Bars pass fire.
The blast does not bend around walls. Other creatures do not intercept the shot.
Only visible cells are previewed; creatures in unseen blast cells still take damage. 
A disguised Mimic inside the clipped blast is revealed and damaged by that same cast,
without a free opening ambush attack.

With Burst Bending carried, the blast instead takes a **17-tile cross**
on open ground: the epicenter and four separate four-tile arms. The same
footprint controls the preview, damage, hidden Mimic revelation and visuals.
Four diagonal mountain sprites rise around the epicenter before impact,
remain during the four spreading cardinal streams of flame, then fade away.
The same standalone mountain tile (or mountain glyph in ASCII mode) is used
on all levels, regardless of neighboring terrain. Opaque cells are skipped.
These mountains are purely visual, with no collision, persistence or gameplay
RNG. Each flame stream tapers at its last affected tile.
Walls stop individual arms; runes retain the shape set when inscribed.
Aftershock may later re-strike the same recorded cells as a separate
world-turn effect, not a second immediate fireball. Its screen shake and
damage popups are queued behind the original blast presentation, without
delaying damage resolution or advancing world turns.

Each living monster in the footprint and the player independently roll an
integer from **10 through 50**, uniformly (mean **30**), without armor/DEF
reduction, shield blocks, accuracy checks, critical hits, or weapon-skill
training. Magical immunity and one-use Death Shields retain their effects;
ethereal bodies are not immune to magical fire. Positive damage wakes and alerts
monsters, breaks fear, and reveals invisible victims. Ordinary kill XP, quest
credit and loot apply; distant drops stay at the victim's tile. Noncombat NPCs
and terrain are unaffected. Casting from Temple sanctuary is prohibited, as with
bow attacks. Swimming restrictions and Berserk's 25% adjacent-enemy interruption
apply at commitment; an interrupted cast attacks instead without spending the
scroll.

One scroll is consumed on a valid cast. Damage resolves in the casting turn,
then surviving monsters take their normal turn. All damage rolls are captured
before effects and kill rewards; self-inflicted lethal damage cannot be undone
by leveling up from a simultaneous kill. A fiery projectile travels for 280 ms,
then a 780 ms effect flashes at the center and expands into a turbulent, hollow
ring of fire with fading embers. Flame tongues can extend slightly beyond the
exact damage footprint on open ground, so the circular ring is not visibly cut
off at tile boundaries. The visual effect still stops at opaque terrain, blocked
rays and unseen cells; the target preview marks the actual affected tiles,
including its excluded corners. Victims remain visible until impact, then play
their death effects. A lethal self-hit starts the player's fall only at impact,
and the death-screen fade waits until the fireball burst finishes.
Damage and death still resolve in the casting turn; these delays are purely
visual and input remains blocked through presentation. Animation frames never
consume gameplay RNG or resolve damage. Replay records the scroll's identity and
target coordinates, reusing the same action and seeded damage rolls. Changing
the blast footprint changes replay outcomes; saves and replay initial states
require the current save schema. No older-save conversion is provided.
Aftershock is a separate persistent world event; its exact footprint, origin
level, spell damage profile and expiry are saved
and replayed independently of animation. Inventory, ground drops and stock
use ordinary item serialization.

The merchant stocks **five at 250g each**, selling value **125g**. Empty stock
persists through save/load; selling back replenishes it normally. Fireball and Chaos each drop at **0.9% per dwarven crate** and have equal
relative weights in surface supplies and Ruins libraries. Ordinary chest
scroll chances follow §45.

## Artifact-derived spell scrolls

The 33 artifact-derived scrolls use the same targeting, effects and gameplay
restrictions as their artifact powers, but have no cooldown. Reading a valid
scroll consumes one copy without starting or being blocked by the corresponding
artifact cooldown. Duplicate artifacts still share their own cooldown. Failed
or cancelled targeting uses no copy and advances no turn. Rush spends the
scroll on its first successful step. Active effects and debts still restrict
recasting where applicable, including Borrowed Luck, Twist of Fate and Time
Shift. Twist of Fate retains its pending effect after consumption; the player
status shows whether it is armed or has a stored critical. Destiny’s Chosen
clears an eligible debuff without an XP charge or a world turn and leaves any
prepared artifact prophecy intact. The inventory’s **?** button writes the
spell description to the message log, adjusted for the scroll’s rules.

## Wands

Five kinds exist: Gnarled, Amethyst, Sapphire, Emerald, and Ruby. Wands reuse
the existing spell handlers for their utility powers, including their targeting,
cancellation, turn cost, status restrictions and output messages. Five new
wand-only damage spells use the dedicated `WandSpells` handler described below.
Wands have no artifact cooldown; each successful activation spends one of the
wand's uses instead.

Each newly created wand rolls **5–10 uses** and starts unidentified. Successful
activation spends one use and identifies the wand, revealing its spell; a
failed or cancelled activation spends no use and keeps it unidentified. Rush
spends its first use only on the first successful step. When the last use is
spent, the wand is removed from the inventory. Each item stores its own
`uses`, `maxUses` and `identified` state.

A wand's price depends on its **current remaining charges**: **300g** at 5
charges, **-50g** per charge below 5 and **+50g** per charge above 5
(`priceBaseUses` 5, `priceBaseValue` 300 and `pricePerUse` 50 under `wands` in
`content/loot_tables.json`). A 1-charge wand is therefore worth 100g and a
10-charge wand 550g. Resale value is 40% of that base price, rounded to the
nearest gold (120g at 5 charges), so spending a charge lowers both the purchase
and resale value.

Each game assigns the five kinds distinct spells drawn without replacement
from a pool of existing enabled powers plus five new wand-only damage spells.
At least one featured new damage spell is included among the five kinds: if
the shuffle selects none, its last slot is swapped with the first featured
spell in the remainder. The mapping is a deterministic shuffle derived from
saved `WORLD_SEED` and `player.characterId` through a side-effect-free hash.
Loading the same game or replay therefore reproduces the same mapping without
consuming gameplay RNG; a new character, including one reusing a permadeath
world, gets a new assignment. The pool and tuning live under `wands` in
`content/loot_tables.json`; names, icons, values and actions live in
`content/items.json`.

An unidentified wand can be used directly from the inventory. Its **Use**
button calls the matching artifact-domain handler for an existing power, or
`WandSpells` for a new damage spell; replay records the `useItem` action with
the wand kind as `spellKind`. Before identification the inventory shows
**Unidentified `<kind>`** and does not reveal the spell.
After identification it shows **`<kind>` of `<spell>`**, its spell description,
and its remaining uses. **Identify** consumes one Scroll of Identification and
one turn when the player owns one (or is in God Mode); otherwise it only logs
a hint and changes nothing. Identification preserves all uses. An unidentified
wand's tooltip describes the object and says it can be used, without naming
its spell. Direction and targeting controls also use generic labels until the
spell is committed.

### Wand damage spells

The five new spells are defined under `wands.newSpells` and implemented by
`src/wandSpells.js`. They are not artifact abilities, never enter the scroll
catalog, and have no cooldown. A successful cast spends one use, rolls damage
through the normal seeded RNG, ignores numeric DEF, respects enemy immunity and
Death Shield, and uses the ordinary spell hit, alarm, status and death callbacks.
Canceled or invalid targeting spends nothing. All five damage spells are
included in `featuredSpells`; the assignment rule above guarantees at least one
of them in every game.

- **Single-target burst:** one visible enemy within 6 tiles on a clear line;
  12–21 damage to that enemy.
- **Chain:** one visible enemy within 5 tiles; up to two jumps to the nearest
  visible enemy within 3 tiles of the previous target, with sight. Deals 8–14
  to the first target and 60% (rounded) per jump; a water-standing target
  takes 50% more.
- **Piercing line:** straight eight-direction line of 1–5 visible, clear
  tiles containing at least one visible enemy. Deals 8–14 to every enemy in
  the segment and slows each survivor by 10% for 3 turns.
- **Life drain:** one visible enemy within 5 tiles on a clear line. Deals
  8–14 damage and restores half the HP actually lost, capped by missing HP.
- **Self-centered burst:** every visible enemy within 2 tiles with clear
  sight; never the player. Deals 8–14 to each enemy.

Line sight checks use the shared fireball wall/corner rules and require known,
visible tiles. The chain always starts at the aimed enemy and prefers the
nearest eligible jump, breaking distance ties by row and then column. Slow uses
the existing saved `enemy.artifactSlowUntilTurn` deadline, so it persists and
ticks without a new timer. Life drain uses `healPlayer`, so normal healing
hooks and caps apply; it never heals more than the target actually lost.

Wand spells reuse the shared target mode via `fireballAim.wandSpell`. Canvas
overlays and short projectile/burst animations are owned by `WandSpells`; they
are presentation-only, skipped in replay simulation or disabled-animation mode,
and pruned by current map key. The `wandSpell` useItem action records the target
as `option:{x,y}` (omitted for the self-centered burst), so replay repeats the
same targeting and rolls.

## Scroll of Identification

Identifies one artifact or wand. The Merchant starts with twelve at 100g each.
Like other ordinary scroll stock, it is finite and a sold-out entry does not
refill through save/load or stock initialization.

## Healing Herb

Foraged item. Its ordinary healing amount is calculated from maximum HP, then
bounded before racial consumable bonuses:

```text
base heal = clamp(round(25% of max HP), 20, 50)
final heal = round(base heal × consumable multiplier)
```

Wyrdling therefore increases the already-bounded base heal by 25%. For example,
a 40-max-HP character heals 20 HP normally or 25 HP as a Wyrdling; a 400-max-HP
character heals 50 HP normally or 63 HP as a Wyrdling. Actual recovery is still
capped by missing HP.

## Handful of Berries

Foraged item. Shares its regeneration effect with Fresh Fish: each serving adds
100 turns, or 125 for a Wyrdling, to the existing regeneration duration.
Eating spends one turn, leaving 99 or 124 turns after the first serving.
Trolls consume berries and fresh fish without gaining additional regeneration.
Cooked food, including Cooked Fish, does benefit Trolls.

Wyrdling increases each serving's duration by 25% before it is added to the
existing counter. Both foods use the same five-turn regeneration tick.
Effect durations are configured per item in `content/items.json`.
Resting beside a lit fireplace accelerates this same food effect
without creating a second healing stream; see Cooking and fireplace resting.

## Workshop crafting and Waterskins

Use **F** (Forage on touch) while beside a reachable Dwarven Workshop.
The contextual panel lists recipes, required ingredients, available amounts
and work progress.

| Recipe | Ingredients | Work turns |
| --- | --- | ---: |
| Waterskin | 1 Shed Skin + 1 Wasp Wax | 5 |

Each step advances one ordinary world turn. Ingredients are consumed and
the result granted only after the final uninterrupted step. Damage, danger,
displacement, missing ingredients, other actions or cancellation stop the
work without consuming materials. Crafting grants no XP; the backpack
continues to have no slot limit. Recipe definitions live in
`content/crafting.json`. Progress and station identity survive a saved game;
each executed work turn and explicit cancellation are replayable decisions.

Salvage, Maker’s Mark and Crystal Inlay each take five work turns at the
same Workshop. Choose an eligible item from the backpack. Crystal Inlay
also requires a crystal from the backpack. Completed
work applies to the selected item instance. An interrupted operation leaves
the item intact and costs no ability cooldown. Saved progress retains the
selected item, chosen crystal and Workshop position. Maker’s Madness uses
the same five-turn process and preserves the session and the anvil’s
weapon across saves and replays.

A Waterskin is reusable and nonstackable, holding up to **5 portions**.
The Merchant starts with one empty Waterskin for **500g**; it sells for
**50g** regardless of contents. Purchased stock is not regenerated when
reopening the shop. Wasp Wax is worth 10g; Shed Skin retains its normal value.

The single **Fill** inventory action uses a reachable liquid source on the
player's tile or an adjacent tile. A liquid river supplies water; a reachable,
nonempty Dwarven Ale Barrel supplies ale. An empty skin on a dry tile prefers
an adjacent barrel over a river; standing in a river prefers water. A partly
filled skin can only take more of its existing liquid. One turn fills up to
capacity or exhausts the chosen barrel's remaining portions. **F / Forage**
also fills the first eligible Waterskin in backpack order when near a valid
source, if no ground pickup or Workshop interaction takes priority. It records
one ordinary item-use action, not an additional forage action. Lakes, lava and frozen rivers
are not sources. The usual swimming restrictions apply; standing in a
shallow river does not prevent the action. Emptying takes one turn and
discards all remaining portions. Incompatible liquids cannot be mixed.
Invalid actions spend no turn or RNG. Instances retain their own contents
and identity through trade, dropping, recovery, save/load and replay.

Drinking one portion of water takes one turn and grants the same food
regeneration as Berries: **100 turns** of recovery (20 HP before modifiers).
Wyrdlings receive 125 turns; Trolls consume the portion without regeneration.
The 300-turn fullness threshold is checked before drinking. A portion at
299 remaining turns is allowed, but drinking at 300 is blocked. Feast
does not increase water's recovery. The shared regeneration timer is
accelerated by resting at a lit fireplace as with other food.

### Dwarven ale and drunkenness

Every newly generated alcohol barrel in the Dwarven Fort and Ruins starts with
**10 portions** of ale. Use the same Fill action in the inventory, or **F**,
while beside a reachable barrel. The barrel itself is impassable. Its tooltip
shows its name. One turn fills as much of the available capacity as its remaining
stock allows. With several legal barrels, the closest nonempty barrel is chosen,
with ties resolved by row then column. Its supply
does not regenerate when changing floors or loading a save. A filled
Waterskin is displayed as Dwarven Ale with its distinct icon. The barrel sprite
is drawn on its side (rotated 90 degrees); this is purely cosmetic.

Drinking one portion gives **25 world turns** of Drunk, including the
drinking turn. Additional portions extend the same timer rather than
stacking effects. Ale provides neither food recovery nor fullness and
is consumed regardless of racial food-recovery modifiers.

| Mode at last drink | Effect |
| --- | --- |
| Ordinary Drunk | 40% chance of redirecting a walking attempt to another legal adjacent tile. |
| Drunken Courage | +2 effective ATK, −15 percentage points melee and ranged hit chance; no alcohol-induced movement redirection. |

The bonus does not modify permanent ATK, GRACE, SPD, or the bow's intrinsic
RANGED ATK. The hit penalty combines with ordinary hit modifiers before
clamping; evasion, glancing, critical hits and Omens still resolve as
usual. Drinking another portion selects the mode of the entire remaining
duration; gaining or losing the trinket alone does not change it. Natural
Confusion remains independent. Temple blessings and the Strange Green
Potion's temporary-debuff removal can clear Drunk; enemy-debuff-only
powers do not treat it as a monster curse. Death and expiry clear both
timer and mode. The Drunk status badge shows the current consequences.

## Cooking and fireplace resting

Abandoned campfires and permanent **Dwarven Stoves** are reusable cooking and
resting locations. Stand on or beside a campfire, or adjacent to a stove, and
press **F** (the hand/forage control on touch) to open the cooking/rest panel.
Use **Inspect** to search campfire ashes, including from an adjacent tile. Walls
and sealed diagonal corners prevent interaction through them. Abandoned
campfires retain their single 30% Potato search; stoves have no ash-search loot.
Portable fire placement is not available. Outside scripted cave camps, ordinary
shallow caves have a 25% campfire chance and ordinary z:-2 grotto caves have a
20% chance, subject to valid placement. Deep-cave campfires are independent of
monster and treasure budgets and are placed on reachable dry cave floors, at
least four tiles from every cave entrance.

Lighting requires a reusable **Flint Stone** and consumes **one Brushwood** and
one world turn. Campfires then support **12 subsequent turns**; Dwarven Stoves
support **18 subsequent turns**. Refueling consumes another bundle and one turn,
restoring the corresponding full duration without banking additional fuel.
Stoves have a quieter ignition sound (see Monster AI). Expiration follows global
game turns, including time spent on another floor. The cold fireplace remains
reusable. Campfires do not block movement or deal contact damage. Stoves block
movement; the player cooks from an adjacent accessible tile.

Meat can be roasted, potatoes baked, and fresh fish cooked at a lit fireplace.

Each portion takes one real turn and transforms one ingredient:

| Ingredient | Result | Total recovery before race bonus |
| --- | --- | --- |
| Meat | Roasted Meat | `8 + floor(0.04 × max HP)` |
| Potato | Baked Potato | `12 + floor(0.04 × max HP)` |
| Fresh Fish | Cooked Fish | `24 + floor(0.04 × max HP)` |

Roasted Meat inspection logs its recovery and the faster rate while resting.

Total recovery is calculated **when eaten**, using current effective maximum HP.
Feast increases the total by 50% if a burning fireplace is reachable when the
food is eaten. Apply the multiplier after the existing racial calculation,
rounding to the nearest recovery unit (HP for prepared food, duration turns
for berries and Fresh Fish). The added recovery remains in the shared timer
after leaving the fire or losing the trinket. Trolls still get no regeneration
from berries or Fresh Fish, but can benefit from Feast on cooked meals.
Immediate-healing mushrooms, Healing Herbs, potions and beverages are excluded.
Wyrdlings receive `round(total × 1.25)` recovery; that bonus applies once. At 50
maximum HP the three foods provide 10, 14 and 26 HP; at 200 maximum HP these
become 16, 20 and 32 HP. Eating takes one turn and adds five regeneration turns
per HP to the existing shared food effect. Ordinary recovery remains **1 HP per
five global turns**. Multiple foods extend the effect rather than stacking its
rate. Eating is blocked once **300 or more food-regeneration turns** remain; the
player sees “You are full.” One serving started below the cap can cross it, but
no further servings can stack until the counter drops below 300. This also
limits berries, Fresh Fish and water (subject to their existing Troll
regeneration exemption). The timer continues at full HP, and ordinary ticks at full HP are
lost. Cooked-food recovery works for Trolls; their natural regeneration remains
independent. Roasted Meat sells for the same 2g as raw Meat; baked potatoes and
cooked fish cannot be sold. Cooking grants no XP or proficiency.

**Rest** queues up to eight real turns. While food recovery remains, each rest
turn restores up to `max(2, ceil(0.03 × max HP))` HP, bounded by missing HP and
remaining food recovery. This consumes the corresponding food benefit, including
partial progress toward its next ordinary tick, rather than multiplying the
food's total healing. At 50/100/150/200/300 maximum HP the rate is 2/3/5/6/9 HP
per turn. Without food, four consecutive rest turns restore **1 HP** (two with
Firekeeper). Non-rest actions or danger reset that weak-rest progress; closing
the panel alone does not grant or erase progress. The panel shows progress
toward the next weak-rest HP and warns when the remaining fire duration is too
short to complete it; partial rest gives no HP and is lost if the fire dies
before the required number of turns. Progress messages never describe an
unhealed rest turn as recovered HP. Rest ends at full HP or when its active food
recovery runs out; another rest can use weak food-free recovery. There is no
recovery cooldown or once-per-floor limit: food, fuel, accessible fireplaces and
safety limit use.

Cooking can queue up to three portions. Cooking/rest queues stop when a
detectable hostile within eight tiles has clear sight to the player, damage
occurs, poison/drowning or an active chamber hazard makes camping unsafe, the
player is displaced, the fire expires, or the player cancels. Hidden enemies do
not veto starting a camp action. Perception uses world geometry, independent of
camera animation, zoom and viewport size. Every executed action runs ordinary
enemies, NPCs, statuses and environmental rules. A portion cooked during the
last burning turn completes; an unstarted portion never spends ingredients. No
queue automatically eats or refuels. Normal swimming item restrictions apply. An
approaching detectable threat disables cooking and resting in the panel; an
explicit notice explains that those options are unavailable until the danger
passes. Eating prepared food and adding fuel remain available.

Firelight reaches three tiles using the existing wall-aware cave illumination
rules. Adjacent warmth suppresses environmental freezing. A lit area removes
forest concealment, and ignition can lure nearby monsters (see Monster AI).
Lit/cold graphics, fuel duration, recipe recovery, available supplies, current
HP and food recovery are shown in the contextual panel. The existing status
interface displays warmth and the food effect. Recipes and meals use
food-specific meat, potato and fish symbols; cooked-food inventory names show
the name and stack count, with recovery details behind the `?` control.
Fine-pointer desktop panels group Hearth, Cook, Eat and Rest controls in compact
two-column rows with warm brown/copper actions, dock at the right edge, and
leave the game view undimmed and unblurred. Narrow and touch layouts retain
centered, full-width, touch-sized actions with the modal backdrop. Appearance
does not affect gameplay or replay.

Fire expiry and campfire searched state persist on the existing ground object.
The shared food timer and partial food-free rest progress persist on the player.
Each completed cooking/rest/lighting/refueling action is recorded separately; UI
queues and animation delays are not gameplay state. Loading cancels the UI
queue, restores its completed effects, and never silently resumes automation.

## Mushroom

Foraged item. There is a 50% chance of healing or damaging HP. Both outcomes
use 25% of the player's maximum HP: healing is affected by consumable bonuses,
while poison damage is not. Damage is rounded and cannot be lower than 1 HP.

Killing a `Fungus` always grants **1–3 normal Mushrooms** (`randInt(1, 3)`), so
one Mushroom is guaranteed on every kill. The drop uses the existing
`mushroom` inventory kind and therefore stacks with foraged Mushrooms. It is
separate from the normal enemy artifact/equipment loot path.

Wyrdling increases the healing effect by 25%, but does not increase poison
damage. Example: a healing result restores 25% HP normally or 31.25% HP for a
Wyrdling.

---

# 48. Foraging

`F` performs foraging, searching, and occasional looting/pickup actions where
appropriate. For example, it can forage forest tiles, search skeletons, loot
dead bodies, pick up certain special objects, or dig sand when the player has
a shovel.

Ordinary forest tiles can be foraged.

**Auto-Forage:** Shift+F on a keyboard, or holding the mobile forage button
for 500 ms, toggles automatic forest searches. Short taps and plain F retain
the manual forage/loot action. The HUD shows only a leaf icon while active,
with an explanatory hover tooltip. The touch button is also highlighted.
Each successful ordinary or free walking step (including auto-pathing) onto
an unsearched surface forest tile can trigger one normal forage action after
the movement resolves. Teleports, forced movement, Rush, waiting, blocked
steps, other terrain and already searched tiles do not trigger it. A visible
non-passive hostile on the same level suppresses the search within its effective
aggro range plus one tile (Chebyshev distance). For aware or alarmed enemies,
the safety radius is at least eight tiles. Beasts under an active truce do not
count. The check is independent of camera position, zoom and animation timing.
Auto-Forage never
invokes the manual loot, digging or camp interaction branches. It consumes the
usual extra forage turn and ends forest concealment normally.

The mode stays enabled outside forests, but resets on death, new world, and
save/replay loading. It is an input preference, not persistent character state.
Recorded movement actions carry the requested Auto-Forage intent so playback
resolves the same movement and any additional forage turn in one RNG scope,
without depending on the live toggle or adding a new save field.

Each forest tile can only be foraged once. Each eligible search has an
independent **75% daytime / 52.5% nighttime chance to grant one Brushwood**, up to five carried. The
ordinary herb, mushroom and berry roll still occurs even when the brushwood roll
fails or succeeds; brushwood does not replace a foraging reward. Repeated
searches never generate new brushwood. Merchant fuel remains available in sparse
forests and cold worlds. Finding brushwood, berries, a herb, or a mushroom
displays a short rising, fading **found!** label above the searched tile in both
tile and ASCII modes. Searches finding neither food nor brushwood, and repeat
searches, show no label. This feedback is cosmetic: the item and turn resolve
immediately, without animation timing or extra RNG; simulation-only replay skips
the effect.

| Base Forage result | Daylight and dusk | Night |
|---|---:|---:|
| Handful of Berries | 9% | 6.3% |
| Healing Herb | 8% | 5.6% |
| Mushroom | 8% | 5.6% |
| No food | 75% | 82.5% |

Night scales the three food yields after world modifiers and leaves the
remainder to the no-food result. Manual and automatic Forage use the same
rolls. Digging and searching remains have independent tables.


Taiga and Ancient Forest cannot be foraged.

Cursed world traits can change the
three result probabilities; the remaining chance yields nothing. The table above
is the normal-world distribution; see [§85. Cursed World](#85-cursed-world).

## Digging

Digging is a separate action from ordinary forest foraging.

When the player is standing on a `sand` tile and has a shovel, pressing `F`
records a `dig` action and performs the shovel-digging logic. The same action
can also be triggered directly from the shovel in the inventory.

A sand tile can only be dug once; subsequent attempts report that it has
already been dug.

The treasure-map location is checked before the normal digging loot roll. At
the marked location, digging produces the `Old Rotten Casket` instead of a
normal digging result.

After the treasure-map check, digging checks for a hidden world-generated
`buriedgear` or `buriedartifact` object on that exact tile. If found, its
predetermined item is recovered and the ordinary digging roll is skipped.

For normal sand, digging uses a separate 1–100 roll. Current results are listed
under "Normal digging loot" section. The rising **found!** label accompanies
recovered items and named incidental discoveries, but not empty digs,
repeat attempts or Scarab encounters.

See section 79 for the full digging rules and treasure-map interaction.

## Inspection precedence

When the player is standing directly on a special tile or special ground
object, the inspect action handles that object and **does not also inspect the
surroundings**.

This is implemented as an early return in the inspection logic. Examples include
crypt coffins/sarcophagi, tombstones, special graves, village/landmark tiles,
dwarven columns (`dwarvenstatue`), and special ground objects such as skeletons,
campfires, dwarven props, explorer remains, and dead bodies.

An abandoned campfire can be searched once using Inspect while on or beside the
fire; F/hand opens cooking instead. A seeded 30% roll grants one Potato; a
failed search finds nothing. The `searched` flag is stored on its ground object
and saved, preventing repeated rolls. Potatoes stack in the inventory and use
`img/icons/potato.svg`, matching the 24x24 item icon format. They cannot be
eaten raw, equipped, or sold; a lit fire can bake them. Searched campfires have
a gray ASCII glyph and a slightly dimmed, desaturated tile image.

Player-facing compass descriptions use hyphens for all diagonal bearings
(`north-east`, `north-west`, `south-east`, `south-west`) across inspection,
tracking, NPC dialogue, creature calls and treasure-map clues. Cardinal
directions are unchanged.

Ordinary surroundings inspection only runs when no higher-priority special
inspection has handled the current tile/object. It reports nearby ground
objects, doors, furniture and other interactive terrain, as well as visible
enemies and scenery such as ale barrels, workshops and wall torches. It lists
the scenery alongside the other objects in the direction summary, even when
they occupy the same tile. Multiple
items on one tile are all reported, including ordinary loot beneath the player;
buried objects remain hidden until found through digging.
Invisible or concealed creatures are not revealed by inspecting their tile.
The nearby-village intuition checks the surface position **only while the
player is on z:0**; underground inspections never claim to sense a surface
village merely because the two positions share map coordinates.

---

# 49. Skeletons

Successful manual searches of skeletal, dwarven, explorer, player or other
corpse remains display the cosmetic **found!** label. Empty and repeated
searches do not.

Skeleton ground objects (dead bodies) occur mostly in caves and can be searched.
Once searched, their `looted` state gives their tile image the same dimmed,
desaturated treatment as campfires; the ASCII glyph remains gray.

Searching one technically generates a temporary tier-1 chest at its location and
immediately opens it. The word "chest" is not mentioned in the logs.

---

# 50. NPCs

Current named NPCs:

- Old Hunter
- Gravedigger
- Drunk
- Merchant
- Herbalist
- Witch
- Fisherman Hermit
- Ancient Lich

NPCs generally provide dialogue/exploration interactions.

Clicking/tapping an adjacent NPC or attempting to move into their tile opens a
shared compact conversation menu with their portrait, spoken line, and relevant
choices. Opening and dismissing normally spend no turns or RNG. For most NPCs
this is presentation-only. Opening the Herbalist conversation also opens her
services, freezes her wandering, grants her first-visit gift if applicable and
starts an eligible Cursed World mushroom-cleaning visit.
Opening the Witch conversation records a gameplay action: her first and
repeat greetings are sampled once per visit from separate equally likely
dialogue pools. The line after the ale offering is sampled once from a
third equally likely pool. Redrawing the menu never rerolls the line.
Selecting an action invokes the existing deterministic gameplay handler and records its replay action. Dialogue is shown in the menu
and the log. The menu is not saved or replayed; no NPC can wander while it is
open because turns do not advance. Goodbye, Escape, and clicking outside close
it. Desktop and mobile use the same actions. On small or touch-primary screens,
the conversation appears as a high-contrast, scrollable bottom sheet above the
message log, below the HUD. Spoken dialogue and choices use larger, brighter
text and touch-sized buttons; longer conversations remain scrollable rather
than being covered by the log.

The Merchant offers Talk, Rumors and Trade; the Herbalist offers Talk, Gossip
and all four services directly; the Drunk offers Talk and Gossip. The Old
Hunter offers Talk, Gossip, Share news, Ask anything and a separate hunt action.
The Fisherman Hermit offers Talk, a swimming-lesson reminder while training is
pending, and fish purchases after turn-in. His initial Empty Nets offer appears
only after Talk has been selected in the current conversation. The Gravedigger
offers Talk, Gossip and a separate tombstone return when the item is held; the
Ancient Lich offers an additional Black Key topic when equipped. Quest labels
reflect whether work can be taken, reviewed or turned in; a ready reward gets a
visible `!` in the menu. Accepting work or claiming rewards requires selecting
the quest choice, not merely speaking to that NPC. There is no free
preview-and- reroll of a procedurally generated hunt before acceptance.

Informational topics remain zero-turn interactions. Topics that use world
state, such as the Herbalist's rare clue toward the Fisherman, compute from the
current generated locations. Topics are recorded as `npcTopic` replay actions;
their selected RNG and any first-gift effects are replayed without menu timing.
The existing quest generation, rewards, shop inventories, prices, and service
rules are independent of the conversation layout. Movement and other gameplay
controls remain blocked while the conversation is open, and loading a game,
replay startup or starting a new character closes it.

At new-world generation, every named village NPC except the Drunk spawns within
**5 NPC-walkable steps of the Temple**. The Witch and Fisherman Hermit are
remote-location exceptions: the Witch starts beside the mushroom house in
the swamp, on the same surface map. She wanders within one tile of her starting
position under ordinary NPC movement rules, as the Hermit does near his hut.
Her eligible wander tiles must also remain within one tile of her fixed
cauldron, so she never leaves its side; the cauldron tile itself is blocked.
Distance uses an 8-direction breadth-first search, so walls and other blocked
terrain count properly rather than using straight-line distance. NPC path
distance treats forest, river, water and shallow swamp pools as unavailable,
matching their wandering restrictions. The Drunk keeps the wider random
Temple-area placement. No NPC spawns or wanders on a tile covered by tree
artwork: forest, taiga, ancient forest, grassland trees and swamp dead trees
all block static NPC placement and wandering. Neighboring tree artwork does
not exclude other tiles. Wandering travellers also avoid shallow swamp pools,
and their starting and destination tiles cannot have any tree canopy. These
restrictions apply when a
mined surface boulder reveals forbidden terrain. With no eligible adjacent
terrain, an NPC waits rather than walking into the forest.
Village NPCs wander only while the player is on the surface: turns spent in
caves, mines, ruins, or the tower neither advance their wandering nor consume
NPC movement RNG. This also ensures underground floor tiles cannot be mistaken
for valid surface terrain when deciding an NPC's next step.

Named NPC tile artwork is configured by exact NPC name in `content/rendering.json`
under `npc.characters`, with `image` and `scale` per character. Drunk,
Herbalist, Witch, Ancient Lich, Merchant, Old Hunter and Fisherman use transparent
`img/tiles/npc-*.png` sprites at scale 1.0. These sources are larger than 40x40
and use chunky pixel shapes; the shared nearest-neighbor sprite cache renders
them at the current tile size, including zoom. Both initial visual loading and
background preloading include these paths. `drawNpcVisual()` uses the existing
image renderer and falls back to the configured white initial if a mapping/image
is absent or tile images are disabled with P. Gravedigger retains that fallback
until his standalone sprite is supplied; the supplied composite preview is not
used as a tile. Swimming clipping, movement interpolation and the Old Hunter's
quest marker remain in the existing NPC draw pass. NPC dialogue portraits are
separate. These visuals consume no RNG and change no NPC behavior,
quest state, balance, save format or replay state.

The Merchant's Trade choice opens his trading interface; Herbalist services
are performed directly in her conversation. The first time the player opens
the Herbalist's conversation, she immediately gives exactly one **Healing Herb**
and displays her gift greeting. No dialogue or service selection is required.
The one-time gift flag is saved, restored, and replayed so repeated visits never
duplicate it. Selecting a topic or service replaces the greeting with the
corresponding response.

The Witch initially refuses her services. The offering appears only while
carrying Dwarven Ale in a Waterskin. Giving her the **entire nonempty
Waterskin** permanently unlocks services for that character. The player
keeps neither the skin nor its remaining ale and does not become drunk.
The first successful working after that offering is free, waiving all
ingredients, scrolls and permanent HP. On that free enchantment the player can
still pick an owned scroll to set the power's domain; the scroll is only read,
not consumed, and an **Any domain** choice remains available. The gift is not
tied to a particular dialogue line; failed or invalid attempts do not consume
it. Later workings
include curse lifting and enchantment as described under artifact rules,
and two preparations: **1 Venom Gland + 1 ale portion** for a portable
venom vial, or **1 Shed Skin + 1 ale portion** for a Venom Ward Potion.
Both preparations are portable, stackable consumables. The Venom Ward Potion
sells for 25g; a fresh dose refreshes, rather than stacks, its ward. This
specialist does not sell the Herbalist's healing potions.

The Ancient Lich addresses the player by their selected race in its dialogue.
This is flavor only and does not branch quests or rewards.

## Wandering Travellers

The standalone portrait workshop (`tools/npc-portrait-preview.html`) previews seeded
80 × 80 pixel-art human male portraits. Facial geometry, age, hair, facial hair,
clothing and minor details vary while the base skin palette is fixed. The generator
uses its own seeded random stream, independent of world and combat randomness.
The same generator supplies cached transparent portraits in the dialogue and inspection UI, over the same coordinate-selected terrain backdrop used by the hero. In the dialogue, the square portrait is aligned to the bottom of its taller frame so the torso meets the lower edge without stretching or cropping the face.

Each newly generated world initially contains **1–2 human male travellers** on the surface
(Z = 0). Their names are drawn from the human name pool, excluding the player,
village hut names, named NPCs and other travellers (case-insensitive). They use
`npc-merchant2.png` in tile mode and the normal NPC initial in ASCII mode. Only the ochre fabric palette is recolored to match the seeded portrait coat, preserving shading and other sprite colors. Recolored sprites are cached by source and coat color; no gameplay randomness or additional saved state is used.
They are neutral, invulnerable NPCs, not monsters: neither side can attack them,
and offer Greet, Share news and Trade. Each identity has a fixed homeland from
`content/npc_homelands.json` and 3–6 hidden personality traits from grouped
`content/npc_personalities.json`. At most one trait per group is selected;
null entries are skipped and duplicate or explicitly opposing traits excluded.
Identity uses a separate stream seeded by the portrait seed. Share news uses
WebLLM to share short personal thoughts, observations and anecdotes shaped by
hidden personality. The distant homeland is background, not a mandatory subject.
The merchant travels alone through foreign wilderness with one small village,
wildlife and monsters; local towns and markets must not be invented. Identity
and context use the system role, with a short user request. Responses aim for
20–40 words; only complete sentences within 60 words are displayed, and a
response without a fitting complete sentence is unsuccessful. Topic selection
uses weights of 20 for personal memories, 15 each for opinions, wandering life,
local observations and homeland culture, and 10 each for trade and humor or rumors.
The last successful category is excluded from the next draw, with remaining
weights renormalized. Local observations are available in all worlds; active
Cursed World flavor text is supplied only for that category, without mechanical
effects. On 40% of all requests, independently of topic, visible equipment and a wealth flag
(500 gold or more) prompt a brief equipment or trade remark when applicable, not transactions.
Speech should use natural medieval language without modern slang, directly addressing the present listener in the second person rather than narrating their encounter or inventing their actions. Opening greetings, explicit farewells and completed news (including safety requests and fallback speech) appear in the message log under the merchant’s name; loading status and unfinished responses are not logged. Unidentified items
use public names. No player event log, exact gold or hidden properties are supplied.
The first successful Share news per traveller in a session reacts to the chance encounter according to personality; subsequent stories continue without repeating the initial surprise. The prompt includes the encounter terrain and qualitative distance from the village, so nearby encounters need not imply isolation. The last successful topic and four stories are session-only, independent of gameplay RNG.
When a visible-in-principle hostile surface creature is within six Chebyshev tiles of the merchant, Share news prioritizes a request to defeat the nearest such creature for safety. Hidden, buried, invisible and passive creatures are excluded. Only the safety-request prompt receives the actual nearest creature species, without numeric distance; ordinary news contains no safety-request instructions. Merchant speech avoids numbers and technical distance units and must not invent current sightings. This is dialogue only, not a quest or reward. News consumes no turns or gameplay RNG, is not replayed, and does not initiate trade.

After safety requests, Share news prioritizes an artifact currently in stock that has not been advertised during the session. Otherwise an unadvertised scroll may be offered with a 25% chance; ordinary goods are not advertised. Only the selected public item name is supplied, never hidden properties or prices. Advertising history is session-only, separate from ordinary stories, and sold items are not offered again unless present in stock. Ordinary news does not advertise goods.

Each traveller has finite personal stock generated once per identity using a private
seeded stream and ordinary item factories (no Adaptive Player Trolling). Wealth
sets the initial budget in base item values, including modifier value and stack
quantity, but excluding unidentified surcharges and trading markups.

| Wealth | Ordinary | Regional unlock | Budget (gold) |
|---|---:|---:|---:|
| Poor | 15% | 5% | 100–250 |
| Modest | 30% | 20% | 250–500 |
| Average | 35% | 35% | 500–900 |
| Wealthy | 15% | 30% | 900–1500 |
| Rich | 5% | 10% | 1500–2500 |

Each new traveller independently has a 70% chance to stock one Scroll of
Identification (90% for scroll specialists), regardless of specialty or wealth.
Its 100-gold catalog value is reserved before any other goods. It counts toward
the two-scroll cap and cannot be drawn again through other stock categories.
An unidentified artifact from a tier-3 source has a single 10% roll and is
always stocked on success, even if its base value exceeds the remaining budget.
Its value is deducted before ordinary goods are generated; 70% of generalist
candidates are trinkets. Ordinary equipment base tiers are drawn at 20/60/15/4/1% for
tiers 1–5. Melee weapons, shields and armor additionally have a 5% premium modifier
roll, replacing the ordinary modifier with a source-tier-3 roll; flat modifiers have
a minimum randomly drawn from +2 to +5. Affordability can reduce the realized
frequency of premium gear.
Candidates include up to two weapons (including bows and gear artifacts), two
shields, two armors, two scrolls, small stacks of consumables and materials,
and at most one waterskin or flint. Bow and flint eligibility are 10% each; a pickaxe has a single 2% eligibility roll and is stocked only if 800 gold remains after the preceding special goods.
ordinary categories are repeatedly drawn using relative weights: melee weapons 65, shields
35, armor 50, arrows/scrolls/potions/meat 40 each, herbs 45,
mushrooms/brushwood 30, seashells/other materials 20, and venom gland,
wasp wax and waterskin 15 each. Quest-only and zero-value items, Adaptive Player
Trolling potions and Wayfaring scrolls are excluded. Draws continue until the
budget is exhausted or category limits or affordability prevent further stock;
a category is retired after 24 consecutive unaffordable draws. Arrows are stocked in one or two finite bundles of ten, at 20 gold per bundle; only whole bundles fit the budget. Life Potions cost 100 gold before markups, pickaxes 800, and gems four times their ordinary resale value. These traveller catalog values also count against the stock budget. A rich merchant can retain unused
budget if all category limits are reached. Each new merchant has an independent
50% chance of specializing in scrolls, potions, equipment, food or utilities,
with equal odds among the five specialties. The initial stock follows the
specialty except for the reserved Identification scroll. Wealth and category
caps can leave a specialist with few goods. An otherwise empty stock gets one
affordable item from its specialty (Homecoming for scroll specialists), or an
herb for a generalist.
Wealth, initial budget and remaining stock persist with the NPC in saves and
replay snapshots, without restocking. Removing the NPC removes its stock.
Trade uses the ordinary merchant interface and item valuations, with personal
stock and buybacks (including scrolls). Purchases and sales do not trigger
Adaptive Player Trolling merchant events. Initial generation limits do not
restrict buybacks. Identical stackable goods at the same unit price share a trade row; purchases consume one unit from the first matching stock entry (one whole bundle for bundled arrows). Display rows are sorted by category, then equipment tier and public name, independently of stock order. Buybacks keep their provenance marker, appear below ordinary stock and are excluded from sales pitches. Grouping does not change saved stock order or replay purchase indices. Trading is available on the surface within one tile.
Purchase price is the ordinary item buy value multiplied by
`(1 + 0.01 × Chebyshev distance from the Temple)` and the personality factors
below, rounded to the nearest gold. Distance does not affect resale prices.

| Trait | Purchase factor | Resale factor |
|---|---:|---:|
| Generous | 0.80 | 1.10 |
| Greedy | 1.25 | 0.80 |
| Honest | 0.90 | 1.05 |

Applicable factors multiply. Resale is capped at the lowest possible rounded
traveller purchase price (72% of ordinary buy value, at least one gold),
preventing profit from immediate resale of unchanged goods. Prices are
calculated when trading, not stored or recalculated each world turn.

The surface is divided into a fixed 3 × 3 grid after world rotation. Each region
tracks its initial living surface monster population, excluding far-wandering
monsters. Only player-credited deaths of those original monsters count toward
clearance, in their original region regardless of subsequent movement. Later spawns
do not change the baseline. At 70% or more, the region is cleared. A white message
announces the clearance and the player gains one reputation point once per region.
The region can add one traveller permanently, up to **five slots worldwide**,
including debug travellers and pending successors. Worlds already above the limit
lose excess slots through normal departures. Every 32 surface turns, eligible
regions are checked in grid order; at most one successful spawn occurs per check.
A new traveller starts on safe connected ordinary terrain in that region, more
than 50 tiles from other travellers, living surface monsters and the player, with
a reachable edge destination. Merchants unlocked by clearing a region use the
regional wealth distribution above; initial merchants and ordinary replacements
use the ordinary distribution. If no valid placement exists, eligibility persists
for later retries. The original population membership, counts and regional unlocks persist
in saves and replay snapshots. Runtime spawns (regional and replacement) require
more than 50 Chebyshev tiles from every living surface monster, other traveller
and the player. Initial world generation retains its separate placement rules.

Initial and replacement travellers begin in the outer 15% of a map side, with a
destination in the opposite side's outer 15%, on ordinary terrain rather than
entrances or buildings. Both must belong to the Temple's connected
foot-traversable surface terrain; deep water, ice, solid props and tower
interiors are excluded. Spawn and destination tiles must be free of actors and
ground items. Temple and village floors may be crossed while connecting those
tiles, but they are never valid endpoints. World generation rejects layouts
without a valid pair. Travellers use the far-wandering idle/roam/advance
cadence anywhere on the surface. Forest, taiga and ancient forest add four
movement-cost units to a route. Travellers avoid solid props, grassland trees
and vertical entrances. A roaming step rejoins the route at the next waypoint
so it still makes progress.

Hostile surface monsters create forbidden zones based on their aggro range
plus environmental, alarm and carrion bonuses (Chebyshev distance). Spawn and
destination selection excludes these zones, and each movement step checks
current danger and occupancy. A traveller retries a blocked or unsafe route
every eight turns, staggered by identity. If the destination is unreachable,
the traveller can take a route to a reachable tile closer to the destination.
Every fourth retry slot, a reachable alternative in the destination's nearest edge band can become the new
destination. A traveller with no viable route waits for conditions to change.
Inside a danger zone, escape takes priority regardless of cadence. The
traveller chooses an open adjacent tile that reduces combined exposure,
preferring open terrain on ties, and waits if none is available.

Travellers pause while the player is underground or in the tower. Returning
advances their routes and conversation freezes using the same capped catch-up
as far-wandering beasts. Each missed turn moves the beasts first, then the
travellers use those updated positions. Catch-up keeps each traveller's
identity and stock and reserves the player's return tile and its neighbors.
Only ordinary surface turns can replace an arrived traveller with a new name
and portrait seed. Both positions must be more than 50 tiles (Chebyshev
distance) from the player.
This fixed visibility limit also applies to their rendering, independent of zoom.
While waiting for replacement (player nearby or no valid spawn), an arrived
traveller continues local wandering within eight tiles of the destination,
using the normal idle cadence, preferring non-forest tiles and avoiding danger.
Escape can take them beyond that radius; subsequent local wandering cannot
increase that distance. Arrival is permanent for that identity: the destination
is a local roaming anchor, not a new pathfinding goal. Replacement is retried
every eight turns when the traveller is outside the player's visibility limit,
on the same identity-based schedule as route retries.

The optional `content/npcs.json -> debugWanderers` flag (default false) reports all travellers in the message log every twenty turns, with compass direction, Chebyshev distance and surface coordinates. Reports only appear while the player is on the surface. Diagnostics are excluded from replay playback and NPC news history and do not consume gameplay RNG. In God Mode, pressing N cycles through surface travellers and teleports to an available adjacent tile; each successful teleport reports the selected traveller’s name and hidden personality traits as a diagnostic, independently of the periodic debug flag.

Each accepted God Mode activation on the surface adds one ordinary traveller when a slot is available. Debug spawns bypass the population-clearance and minimum-distance requirements for players, monsters and other travellers. Connected, unoccupied edge endpoints outside actual monster aggro zones are still required; if no valid pair exists, no traveller is added. Activations off the surface do not spawn travellers. Disabling God Mode leaves existing travellers intact. Debug generation uses a separate deterministic stream and consumes neither turns nor gameplay RNG; the resulting NPCs persist in saves and are reproduced by the recorded activation.

Names, portrait seeds, homeland identifiers, personality traits, positions, destination, arrival flag, remaining route and conversation
freeze are saved and restored exactly; portrait pixels are regenerated without
consuming gameplay RNG. Rotation transforms route coordinates along with other
surface actors. NPC occupancy, auto-pathing and combat evasion only block
coordinates on Z = 0. On a permadeath restart in the same world, any traveller whose
name matches the new character is renamed before the new replay starts.

### Merchant escorts and reputation

WebLLM sees **5–10 reputation** as liked and **11+** as famous and liked.

A travelling merchant can ask for an escort if the player has no active
escort, the merchant is in a nonempty region with fewer than 70% of its original
population killed by the player, and the shortest foot route to the current
destination is at least 70 steps. That distance ignores temporary actors and
danger zones. At the offer, the merchant gives the compass direction of the
destination. The reward is revealed on completion.

An escorted merchant keeps the original destination. When a safe step is
available within four Chebyshev tiles of the player, the merchant advances
along the route with 80% probability and otherwise waits. The merchant can
reroute around danger or obstructions. An attack aimed at the player stops
the merchant even if it misses or is blocked. Travel can resume at the end of
a full turn without such an attack.

If the player moves more than four tiles away or leaves the surface, the
merchant waits up to 30 world turns. Being back within range on the surface
before the last turn ends preserves the escort. Leaving the surface does
not advance the escorted route during catch-up. If the escort expires while
the player is away, ordinary merchant movement can catch up from the next
turn. Abandoning the escort or dying ends it without payment.

Arrival grants one reward if the player survives the turn. The merchant
automatically thanks the player when the dialogue can open, remaining stationary
on the map until the player selects Goodbye. Only then does the merchant retire. The merchant's slot is reserved for a successor
with a new name, portrait seed and stock. The first attempt is made on Goodbye and uses the ordinary replacement rules for a safe, distant
start and a reachable edge destination. The start must also be more than
50 tiles from the retired merchant's final position. If there is no suitable
start, retries run on the surface at least eight world turns apart. Pending
replacements persist with the world in saves and replay snapshots. The message log
records acceptance, pauses, resumptions, completion and failures. The
reward appears as its own system message in the log. Random idle turns
do not generate log entries.

| Merchant wealth | Escort reward |
|---|---|
| Poor or modest | One reputation point |
| Average | Equal chance of 100 gold or one reputation point |
| Wealthy | 150 gold |
| Rich | 200 gold |

An average merchant's outcome is fixed by their identity. Gold uses the same
personality factors as merchant payments for items. The applicable factors
multiply the base reward, then the total rounds to the nearest gold.
Reputation belongs to the character and survives resurrection. Every 2,000 gold
spent on purchases from the village merchant or wandering merchants grants one
point. Spending accumulates across purchases and merchants, using actual prices
paid; sales do not subtract from the total. The remainder persists in saves and
replays. Completing Empty Nets, either Old Hunter quest, or returning the Dwarven
Trade Ledger grants one point per quest in addition to its ordinary reward.
Escort rewards retain their separate wealth-dependent rule. Each point
reduces purchase prices at wandering merchants by two percentage points, up
to a 20% discount. The discount multiplies the usual price before rounding.
Wandering merchants' resale ceiling accounts for the lowest purchase price
with the current discount. The discount cannot reduce a purchase below the
ordinary village resale value when the full price was at or above that value.
The active escort, its timer, and earned reputation persist in saves and
replay snapshots. The pending farewell persists in saves and replay snapshots; Goodbye is a
recorded gameplay action. Presentation timing does not control movement or payment.

## Fisherman Hermit / Empty Nets

The invulnerable Hermit is a separate surface NPC, not a village NPC. He
wanders within one tile of his starting position under normal NPC rules.
His template lives in `content/npcs.json`, using shoreline placement rather than
the village placement pass. `src/npcFisherman.js` owns his placement and quest;
portrait preloading and save restoration use the shared NPC templates.
His original dark-haired, bearded, teal-clad pixel PNG is configured by NPC name
in `content/rendering.json`; the supplied reference is his separate portrait.
He uses the ordinary sprite cache, preloading, tooltip and `!` marker draw pass.

After surface population/structures are complete, deterministic placement finds
a Temple-foot-reachable grass/sand/hill bank beside an unfrozen connected water
region of at least 25 tiles, with an adjacent small `fishermanhut`. No
structures are overwritten. Seed-selected preferred village distances of 40, 80
and 140 tiles diversify proximity; suitable terrain and safety take precedence.
Naturally safe footprints are tried first. If necessary, only explicitly marked
ordinary surface spawns may be relocated; special encounters remain untouched.
Relocations are planned atomically using reachable, unoccupied species terrain,
outside the Hermit's safe area and the Temple/village exclusion zones. No
world-generation or dialogue decision depends on animation or unseeded
randomness. Night-dormant surface enemies count as threats and may be
relocated: they wake at night and would otherwise endanger the Hermit's
permanent home.

`fishermanQuest` is an extensible `{type, state, targetId, ...}` record. The
current `fish_predator` variant is **Empty Nets**. No predator exists before the
first quest choice. Ordinary Talk does not activate Empty Nets. In the
conversation, the initial `Help with the empty nets` option appears only after
Talk has been selected during that visit; closing the menu hides it again.
Activation chooses a free, foot-reachable land bank at least 25 tiles away,
preferring the same connected water region. The generated village center used
by the target exclusion rule is persisted exactly in saves/replay snapshots so
restoring the same action cannot change the legal target set. Activation then
creates one non-wandering **Fat Slurper** (Slurper, `fat` prefix, double template
HP). Fishbone clues appear near a suitable water-bank target before the quest is
accepted; activation favors those prepared banks when valid, allowing the player
to recognize the Slurper's feeding ground ahead of time. Only that stored enemy
ID's death, through the shared kill hook, makes the quest ready. The `!` is
shown before activation, when ready, and on completed quests with an unclaimed
reward and no pending lesson. The quest menu option accepts the job, reviews
progress or turns it in, while Talk only supplies short, gruff dialogue without
advancing quest state. An active quest's **Ask about the nets** option asks
about the missing fish without naming the predator; the lesson uses shore-based,
natural instructions. Once the player has learned numeric Swimming, ordinary
Talk also acknowledges their improved technique without consuming a turn.

Turn-in completes the quest but only offers non-Merlings a persistent pending
lesson (`player.fishermanLessonPending`). The reward is claimed and Swimming 5
learned only on a successful step from a walkable bank into deep water, with
both tiles within three tiles (Chebyshev distance) of the Hermit on the surface;
the move itself must still be exactly one tile. Waiting, teleporting, distant
water and god-mode travel cannot complete it. The lesson completes before entry
practice and drowning checks; pending lessons survive saves and deterministic
replay. The dialogue marker clears while a lesson is pending and returns if
god-mode disable restores reward entitlement. Merlings instead receive natural-
swimmer dialogue and 100 XP, without numeric Swimming or practice. State changes
before granting the reward prevent repeated rewards/restarts. After completion,
the Hermit gives exactly one Fresh Fish per character at first turn-in,
including Merlings. The persisted `fishermanFishGiftGiven` flag is not cleared
by debug lesson resets, only by creating a new character. The Buy fish
conversation option opens the shared services interface, including while the
lesson is pending, with only **Buy fish (5g)**. Purchases stack fish and record
a `fisherman` / `buyFish` replay action. The Hermit retains normal one-tile
home-radius wandering. His discovered hut (not his current position) is a
deep-blue (`#003366`) square exactly one map tile in both map views, using the
shared fog-aware terrain cache. Fish uses the **same regeneration helper as
berries** (+100 regeneration turns), including Troll immunity and normal item
turn consumption.

---

# 51. Old Hunter
<details>
  <summary>Details</summary>

The Old Hunter is associated with the Ancient Forest.

His warning contains a direction derived from the actual generated Ancient
Forest location.

He warns the player about entering the Ancient Forest in a particular direction
after midnight.

Gossip normally describes nearby living surface creatures relative to the hunter,
not the player. Groups share species, compass sector, terrain and distance band
(under 30, 30–60, over 60 tiles); distance is rounded Euclidean distance to
the closest member. The eight closest groups within 100 tiles are eligible.
Gossip presents the hunter as an experienced wilderness expert. Confirmed
sightings are expressed as natural sentences in the system message, followed by
a separate traveler question. Distance bands and qualitative abundance are
resolved before generation; creature names and full compass directions are
preserved.
Generated compass abbreviations are expanded before display. The prompt limits
world facts to the supplied observations; a conservative landmark filter rejects
common unsupported geographical references and uses the original Ancient Forest warning instead.
This filter does not guarantee factual accuracy.
Hidden or buried creatures are excluded. Each live Gossip selection has a 10%
cosmetic chance of the original Ancient Forest warning, independent of game RNG.

Experimental local WebLLM dialogue is optional and requires consent before the
first model download. Consent is remembered in browser storage, independently of character saves; an already cached model is enabled without another confirmation. A declined request is not repeated in the same session. Mobile devices (mobile user agent or coarse primary pointer) use scripted dialogue without starting the local AI worker or downloading the model. WebGPU-capable desktop devices can use the Hermes 3 Llama 3.2 3B model. It runs in a worker and never changes gameplay or game RNG.
Only the completed dialogue is logged; the original Ancient Forest warning is
used when AI is unavailable, declined, fails or has no observations, and during replay. Generated prose and
cosmetic lore selection are not replayed. Leaving the conversation or choosing
another topic discards its pending response without stopping model preparation.
The worker retains the loaded model for subsequent conversations. No AI service
receives the world data.

Local AI is a shared presentation service, independent of NPCs. Dialogue profiles
in `content/npc_dialogue.json` define personality, knowledge scope, prompt and
generation settings. World observations are collected separately from the model;
NPC dialogue applies the profile and validates the response. The Old Hunter is
currently the only configured user of this shared service. All generated NPC
dialogue shares immersion instructions: inhabitants regard their world as the
only reality, never refer to the game or their assigned role, and respond to
unfamiliar concepts with natural in-character reactions rather than assistant-like
refusals or topic redirection. Game titles are omitted from authored dialogue prompts,
including negative instructions. Inhabitants do not identify or explain concepts foreign to their world. Typed questions matching unfamiliar external concepts include illustrative in-character reactions, adapted to the speaker rather than repeated verbatim. Gossip and typed questions share the immersion rules, but generated dialogue is not guaranteed to stay in character.

**Ask anything** is the final Hunter dialogue option and accepts a typed question (up to 240 characters) in a two-line, wrapping text area. Enter submits the question; Shift+Enter inserts a line break. NPC templates
list permitted LORE.md headings in `knowledge`. Each permitted heading includes all its descendant sections, until the next heading of equal or higher rank. Descendants remain individually searchable within the prompt budget. The Old Hunter knows the village and its inhabitants,
races, forests, wilderness survival and the individual creatures in the lore
bestiary. Technical documentation is not used as dialogue knowledge. When the extracted text exceeds the local model budget,
question-relevant excerpts are prioritized using keyword matches with extra weight for headings and reduced weight for generic category words. Weak matches are excluded when stronger matches exist. The Hunter also has access to a qualitative comparison of creature strength, so broad questions need not rely on a partial list of species. Comparative answers must acknowledge uncertainty when the supplied knowledge does not establish a ranking. The dialogue prompt prohibits
revealing secrets and technical details, but this is not a guaranteed filter.
Typed questions select relevant knowledge sources using question keywords; unrelated sources are omitted, and open-ended questions can receive no factual context. Keyword routing is approximate and can miss paraphrases. Nearby creature questions receive fresh sightings using the same scope
and exclusions as Gossip, and, for profiles with surface geography enabled,
a compact summary of the largest terrain concentrations in compass sectors
relative to the speaker. Forests include taiga and ancient forest; cold lands
include snowy terrain and frozen water. Geography is derived from the surface
map and cached for the map and speaker position. Cave location questions include
the nearest ordinary surface cave entrance, ranked by straight-line distance
from the speaker, with compass direction, approximate straight-line distance in
paces (one pace per tile), and a qualitative distance scaled to the longer
map dimension: very close (up to 5%), nearby (up to 25%), farther away
(up to 50%), distant (up to 75%), and very distant (above 75%). This does
not establish route accessibility or safety. It does not disclose hidden
locations or individual distant creatures. Dynamic context reduces the lore
excerpt budget rather than expanding the model context. These observations are
presentation-only and are not saved or replayed. Questions about the Hunter’s own task receive the status and public objective of his own hunt, investigation or retrieval task, including rare hunts and reward readiness. No other NPC's quest state or hidden objective data is supplied. Traveler assessment reports combat experience separately from combat strength. Experience is based on level (novice through level 4, experienced through level 14, veteran thereafter); strength uses permanent effective combat stats and maximum health relative to an Owlbear. Current HP and wounds are ignored in both assessments. Regional risk compares permanent stats and maximum health against living hostile surface creatures, combining distance-weighted typical danger, peak danger and density-weighted pressure on a logarithmic scale. Risk is assessed independently in three non-overlapping distance bands centered on the speaker: local (within 30 tiles on a standard 260-tile-wide world), regional (beyond 30 through 90 tiles), and distant (beyond 90 tiles). Both boundaries scale proportionally with world size and are rounded to whole tiles. Unqualified danger questions without a named direction use the local band. Named compass directions (including adjectival and compound spellings) use all three bands unless the question specifies nearby, farther or distant travel. Nearby questions use local danger; farther travel and long expeditions use regional and distant danger; explicitly distant questions use distant danger. Whole-world questions can request all three. Relative highest and lowest known danger are reported separately within each requested band from absolute labels; near ties are grouped and sectors without sightings are not treated as safe. Passive, hidden and adaptive-event creatures are excluded. These qualitative estimates are advisory, not combat predictions or guarantees of safety; directional expedition and creature questions receive a compact summary of the requested sector and distance band, including dominant terrain, commonly sighted and strongest hostile species, without individual positions. Expedition comparisons include the strongest sighted species in the highest- and lowest-risk known sectors to explain recommendations. Regional summaries include explicit combat advice derived from the risk category; very dangerous regions are unsuitable for combat with their strongest creatures. Empty sectors remain uncertain rather than safe. Quest and risk context are read-only and use the existing prompt budget.
The document is loaded on demand and cached in memory; the release cache also
contains it for offline use. The model answers in character, without inventing
world facts or revealing mechanics. Typed answers must communicate relevant concrete facts rather than vague warnings, including supplied creature names, directions, distance bands, terrain and risk assessments. Travel recommendations must preserve the supplied risk ranking and explain it using available facts. Typed answers should use two to four short sentences and at most sixty words, prioritizing concrete facts and practical advice over filler, repetition or unsupported recommendations. Questions and answers are presentation-only,
consume no turns or gameplay RNG, and are not saved or replayed. Each question
is independent; changing topic or closing the menu discards pending answers.
Submitted questions appear in the message log before the answer, even if AI
is unavailable. The browser console reports selected knowledge, dispatched
prompts and raw model responses for local dialogue diagnostics.

Unavailable AI or knowledge produces a neutral failure message, not Gossip. Share
news keeps the latest 200 complete logged messages and a separate successful-read
cursor for each NPC in optional presentation data in current saves; history and
cursors reset for a new character or world and are restored after replay. When the
player attacks a living beast and then breaks away while it is still alive, the
retreat becomes a reportable event. Merely spotting a beast does not count. New
reportable events take precedence; if none exist, earlier events may be revisited.
Routine combat, failed food searches, technical notices, blocked actions and NPC
speech are excluded. Reports use first-person player speech in the user role,
separate from the experienced Hunter's persona. The selection considers the two
strongest named opponents by loot strength (actual enemy stats or species templates),
fatal encounters, serious injuries, discoveries, quests and unusual magic. Up to
six distinct reports are presented chronologically. Replies target 40 words and are
capped at 60 at sentence boundaries, with a 150-token budget. Successful replies
advance the cursor and are logged; failed generation does not advance it. The reports
and reaction can inform subsequent Ask anything questions until another topic is
selected or the menu closes. The Hunter knows the player's name after accepting
a hunt. Dialogue is presentation-only and consumes no gameplay RNG or turns.

## Procedurally generated quests

The Old Hunter can generate a new quest when the player selects **Take a hunt**
(or **Take a rare hunt** after learning Tracking). Ordinary Talk and his
ancient-forest lore topic do not accept a quest. The menu changes to discuss an
active hunt or claim its reward, without altering the existing quest logic.
Quest objectives are selected from the current world state rather than from a
fixed quest list.

There is a 30% chance to receive an investigation quest when a cave entrance
exists. It targets the cave entrance closest to the village (squared map
distance; map scan order breaks ties). The target is stored by its map
coordinates and landmark type, so the quest points to an actual location rather
than an arbitrary wilderness tile.

The quest dialogue names the landmark and gives its direction relative to the
Old Hunter, and ends with "I'll mark the location on your map." The player
completes the investigation simply by getting near the target tile within 2
squares; no additional interaction or hidden object search is required. The
quest then becomes ready to turn in at the Old Hunter.

As soon as the quest is generated, the Old Hunter also marks the location for
real: a 5x5 area (the target tile plus 2 tiles in every direction - the same
radius used for quest completion) is immediately revealed on the discovery grid,
whether or not the player has actually been there.

Hunter dialogue uses the target's actual direction and avoids unverified
landmark names such as roads, forts, mountain passes, or a nearby cemetery.
Group quests use a living designated target; ground-item quests use the
identified item's position. Nearby or unknown locations are phrased without
adding "of here" to them.

Other generated quest types include:

- **Kill a specific monster:** kill a particular nearest eligible monster,
  preferring tier 3 over tier 4.
- **Recover an item:** retrieve an item carried by a particular tier-3-or-4
  monster.

The first quest’s monster objectives use reachable surface enemies.
Eight-direction walking distance from the village determines proximity; water
and impassable terrain cannot shorten a route. If any eligible tier-3 enemies
are reachable, tier 4 is excluded. Otherwise reachable tier-4 enemies are the
fallback. Only the closest targets in that preferred tier remain eligible;
equally close targets retain seeded quest variety. Every individual
`kill_specific` quest names a prefixed enemy. If the nearest chosen living
target lacks a prefix, accepting that quest gives it one random non-Champion
enemy prefix (with the usual stat changes) before saving its name. Group kills
and item recoveries do not require prefixed targets. Quest target ID, position,
and spawn pool are unchanged; this prevents ordinary monsters from being
described as special named individuals. Group kills use equally close members of
the same species. Ground-item delivery candidates retain their existing rules.

Tier-5 monsters, all far-wanderers (including world-generation promotions), and
every base template with rarity <= 0.02 are excluded from new kill, group-kill,
and carried-item recovery targets. Existing active quests are preserved. When
both killing and item quests are available, killing quests retain their 50%
chance; investigation quests retain their separate 30% chance. The later rare
hunt keeps its edge-biome selection and difficulty, and its opening names the
quarry as “<monster name>, they call it.” Monster names retain their exact
configured spelling and capitalization.

Individual hunts credit only the designated enemy ID; group hunts require all
designated targets. Loading never infers a kill or retargets a quest. Quest
progress is persisted in the save data. Completed objectives become ready for
turn-in, and turning in a quest grants the configured reward and marks the
quest completed. Hunter delivery candidates must be actual named, nonstackable
recoverable items in surface thief bags; artifacts must already be identified.
Unopened loot containers cannot supply a delivery target. The exact item is
tagged for the quest, and dialogue uses its name instead of the former "the
lost item" fallback.

Turning in any quest first logs the Hunter's completion comment about its
actual subject: the investigated landmark, the named individual killed, the
number and species of a group kill, the recovered or returned item, or the rare
quarry. On the first quest's turn-in through the conversation, that comment is
shown alone in the dialogue with only a Continue choice and no Goodbye button.
Choosing Continue then displays the Tracking lesson and restores the normal
conversation choices. The message log still records the completion comment and
lesson in order. Other follow-up dialogue also appears after the completion
comment.

Completing the first quest also teaches **Tracking**, once per character, using
the Hunter's craft-teaching dialogue. The character sheet then shows
`Tracking: Learned`; before learning, the skill is hidden. The first quest's
existing XP reward is unchanged.

After Tracking is learned and the first quest is completed, the Hunter has one
final **rare hunt** to offer. The quarry is selected at quest creation from
enemy templates that satisfy all three rules:

- `wander: "far"`
- `humanoid: false`
- `ultraRare: true`

Species already represented by a living monster anywhere in the world, including
underground, are excluded. Species previously killed in this world are also
excluded, including kills by earlier permadeath characters and trap deaths.
Prefixes count as their base species. This world history persists through
save/load, replay and character changes, and resets only with a new world.
Existing active hunts retain their exact target; this restriction applies when
offering a new hunt.

The selection remains data-driven: adding or changing an enemy template
automatically changes the eligible pool. A candidate must also have at least one
valid surface spawn tile in one of its configured biomes. The spawn tile must be
walkable, reachable from the village/Hunter over ordinary surface terrain,
unoccupied, and preferably very far from the village. The desired minimum
Chebyshev distance is:

`max(20, floor(min(world width, world height) × 0.35))`

Among qualifying distant tiles, the hunt uses the closest available world-edge
band and allows tiles up to 3 squares farther inward. A species with no valid
tile beyond the minimum village distance is skipped. If the eligible pool is
empty or no candidate can be placed that far away, the Hunter postpones the hunt
without spawning a duplicate or moving the quarry closer.

The Hunter emphasizes that the creature is exceptionally rare and gives the
direction of the **initial sign** he found. That bearing is frozen when the
quest starts; it does not update as the far-wandering quarry moves. The quest
never reveals the quarry on the map and only the exact spawned enemy ID can
complete it, so killing another monster of the same species does not count. This
is intentionally a practical Tracking test rather than a live-direction hunt.

Returning after killing that exact quarry grants **400 base XP** through the
normal XP pipeline and one non-stackable **Echo-Blight Horn**. The rare hunt is
then permanently completed for that character.

Normal death preserves the lesson and quest. A new permadeath character starts
with no Tracking knowledge, no species kill counts and no Old Hunter quest,
so the Hunter can offer a fresh quest in the surviving world.

## Rare monster sightings and flight

`src/rareFlee.js` applies to unalarmed surface enemies whose **base template**
sets `ultraRare: true`, independent of numerical spawn rarity, quest membership,
prefix, humanoid type and wander mode. Current species: NULK, SKELD, DRUSK,
GAUR, ASHFANG, MIREHOWL and NHALUUN. Unflagged low-weight species such as Myrka
and Vampire use normal AI; setting a low rarity alone never enables flight.
Underground encounters use normal AI; an off-level flight pauses until
returning.

Two sightings precede ordinary combat. An unaware, armed beast senses a player
within 5 tiles on its **first encounter**, even through normal or God Mode
invisibility. Forest concealment and Temple sanctuary still apply. This sensing
is exclusive to the first encounter, not permanent true sight or normal combat
targeting. The first sighting cannot be hit or cornered, including by an
invisible melee or ranged attack; its protected flight continues even if the
player remains invisible. The second sighting follows the ordinary visibility
rules and can be caught by reaching adjacency or blocking every outward step.
Caught beasts become aware and Alarmed; a third approach uses ordinary combat.

Attacks can initiate the protected first flight before damage or evasion. During
later encounters, invisibility still prevents starting a new sighting, pauses an
existing flight and removes its temporary speed bonus; revealing the player
resumes it. An unseen attack during a later flight cancels that flight and
resolves normally. Active flight takes priority over temple flight and idle AI.

The first steps occur immediately, including when a wander step enters sighting
range. Flight itself deals no damage, sets no alarm or spotted message, and
leaves no tracks. Each flee step deterministically chooses a legal neighboring
tile that strictly increases Chebyshev distance from the player and prefers the
direction most directly away from the player. This prevents arbitrary
sideways/diagonal bolts when a straight escape is open; terrain and world edges
force the next-best legal direction. If no outward step exists, the normal
catch/slip rules apply. Far paths are cleared when flight starts; normal far
targeting and tracks resume afterward.

Configuration in `content/enemy_config.json`:

```json
"rareFlee": {
  "sightings": 2,
  "sightRange": 5,
  "rearmDistance": 14,
  "fleeTurns": [8, 10],
  "paceMin": 0.35,
  "paceMax": 1.5,
  "slipMinDistance": 12,
  "startledMinSpd": 5
}
```

During the protected first sighting, the beast takes one outward step per turn;
the final escape remains guaranteed even if the player corners it. During the
second, catchable sighting, each turn adds
`clamp(enemySpd / playerSpd, paceMin, paceMax)` to a fractional accumulator and
takes its whole-number steps. **Startled** temporarily raises effective enemy
SPD to at least 5 during either flight, including terrain modifiers; base
template stats are unchanged. The bonus ends immediately on catch or escape and
is shown with `Fleeing` and the Startled SPD bonus in the enemy tooltip. The
internal sighting counter is not shown; its two-encounter rules are unchanged.
Normal terrain bonuses still apply.

Potion of Speed works through ordinary effective player SPD, costs its usual
turn, and should be drunk before approaching. Rare sightings begin only at gaps
of 5 or less, keeping the beast close enough to be visually readable when the
flight message appears. The second sighting remains a speed chase: boosted or
naturally fast characters can catch it in open terrain, while terrain and
obstacles change the outcome. Neither natural speed nor a potion defeats the
first escape.

At the end of either uncaught flee timer, or when boxed in during the first
flight, the beast slips away. A BFS starts at the beast's own tile over walkable
surface terrain. Seeded selection uses vacant walkable tiles in the template's
native biomes, at least `max(slipMinDistance, rearmDistance)` from the player,
without shrinking the current gap. Home-return/reanchored beasts prefer the
closest valid tile to their home and re-anchor there. Occupancy is updated and
move animations are cleared so the beast never slides across the map.

If an enclosed component offers no valid tile, selection falls back to valid
tiles outside that component. A boxed escape logs: "The enclosed <name>
stampedes through you! You dodge aside, but it escapes!" Every rare beast uses
the same short, charge-paced animation across the player's tile, with a visible
sideways dodge and a fade beyond the player in both ASCII and tile mode. The
destination is resolved immediately, independent of animation timing; it causes
no damage, changes no actual player position, and changes no terrain. If the
entire map has no valid destination, the protected flight remains active and
retries next turn. Relocation establishes the 14-tile separation and re-arms the
next sighting immediately; simply lingering nearby never burns the next
sighting.

| Enemy state | Default | Meaning |
|---|---|---|
| `rareSightings` | 0 | Number of sightings started, including current flight |
| `rareFleeTurns` | 0 | Turns remaining in current flight |
| `rareFleeAcc` | 0 | Fractional movement carried to the next turn |
| `rareArmed` | true | Another sighting may start after separation |

Save version 22 and replay initial snapshots preserve non-default fields only;
loading supplies finite numeric defaults and treats missing `rareArmed` as true.
Eligibility gates trigger, continuation, immunity and the temporary speed bonus.
Old recordings can diverge when they encounter a rare under these new AI rules.
Slips and new far routes use seeded RNG; animation timing never drives gameplay.

## Tracking beast trails

Only surface, non-flying, non-humanoid `far` wanderers leave tracks. Each
successful idle travel step (including a random detour) with a valid stored
destination has one seeded **3%** roll. Waiting, blocked movement, attacks,
pursuit, teleports and other wander modes produce no tracks and consume no track
RNG. Unfrozen rivers and other open water do not retain tracks or consume track
RNG; frozen river tiles do. Tracks occupy the vacated tile; a new impression
replaces any existing track on that tile.

The bearing is the nearest of eight compass directions from the track tile to
the beast's stored **final destination**, captured when the track is made. It
does not follow the latest step, even on an obstacle detour, and does not change
if the beast later retargets or dies. North points up; north-east rotates 45°
clockwise; south rotates 180°. The approved transparent paw SVG and its PNG
export live in `img/overlays/`. Tile mode rotates the PNG; ASCII mode uses a
directional arrow. Tracks appear above ground textures but **beneath forest,
taiga and Ancient Forest tree canopies** in tile mode, as well as beneath ground
objects and actors. The foreground canopy is drawn over tracked tiles even when
nobody stands there. ASCII keeps its directional arrows visible. Only discovered
surface tiles in the viewport show tracks. Tracks do not affect movement,
collision or loot.

Hover shows only `foot tracks?`, regardless of knowledge. Existing actor, NPC
and ground-object tooltips take priority. Inspecting the tile uses the usual
inspect key; special terrain and ground-object interactions retain priority.
Without Tracking it logs exactly: “You notice something that looks like foot
tracks, but cannot make sense of them.” With Tracking, it reports bearing and
freshness. God Mode permits interpretation only while enabled and never teaches the
skill permanently. Without Tracking, the map marker is non-directional for both
surface tracks and permanent cave spoor.

Surface-track ages:

| Age in turns | Example for a recognized species |
|---|---|
| 0–59 | Fresh wolf tracks lead north-east. |
| 60–179 | The wolf tracks lead north-east. |
| 180–239 | Fading wolf tracks lead north-east. |
| 240 | Track removed |

Species recognition requires at least one player kill of that **base species**;
prefixes share one counter. Every enemy killed through the normal kill handler
increments that species' count once. Unrecognized tracks omit the species and
append “You've never seen paw prints like these before.” Knowledge is checked
at inspection time, so killing a species also makes its surviving older tracks
recognizable. These counters are player knowledge, not a new visible bestiary.

`content/enemy_config.json → tracking` configures the chance, lifetime and
freshness thresholds. Age advances once per game turn across all levels,
independently of rendering, animation or inspection. Save/load and replay
preserve track coordinates, bearing, species and age, learned Tracking, and
per-species kill counts. Tracks remain environmental evidence across a
permadeath character change; only the new character's knowledge resets. Tracks
are clues to an earlier destination, not a guarantee that a living beast still
occupies or is heading toward that location.

**Generic z:-2 static spoor** is separate from these dynamic surface trails.
It is permanent, has no freshness stages, uses the same eight directions and
Tracking knowledge rules, and hints at a species actually generated within the
connected cave complex. It never implies the creature still occupies the
indicated direction; see the Deep Caves 2.0 population rules in §15.

The first Old Hunter quest excludes enemies whose current wandering mode is
`far`, including trait-promoted wanderers. The later rare hunt deliberately
retains its far-wandering quarry.

The Old Hunter has a white `!` in the top-right corner of his glyph before the
first conversation (when he has a quest to offer), after the first quest is
completed and Tracking has been learned (when the rare hunt can be received),
and whenever either quest can be turned in. Kill and investigation quests need
the `ready` state; item quests require the requested item in inventory, even if
killing its carrier has already set the quest to `ready`. An active item quest
can also be turned in as soon as the item is carried. The marker is absent
during unfinished quests and after the rare hunt is completed. His tooltip says
`Click to talk`. The marker reuses the visual treatment of the Alarmed enemy
indicator; it does not change NPC behavior or quest rewards.

When the requested delivery item is equipped, the Hunter acknowledges its
recovery: `I see that you have retrieved my <item>. You aren't trying to claim
it as your own now, are you? Will you give it back?` The quest remains open and
the equipment stays equipped. Unequipping the item permits the existing normal
backpack hand-in.

## Echo-Blight Horn

The Echo-Blight Horn is the reward for the post-Tracking rare hunt. Its
inventory action is **Use**. A successful use consumes one game turn and emits a
brief cosmetic `♪` sound-wave effect around the player; this animation has no
gameplay RNG and is disabled for replay simulation.

When used, living **non-humanoid** enemies on the player's current level within
**40 tiles Chebyshev distance** can answer, regardless of line of sight,
darkness, forest, walls, or other intervening terrain. To keep the signal
readable, the horn reports at most **3 distinct directions**. For each of the
eight compass directions, only the nearest qualifying monster is considered; the
horn then reports the three closest of those directional candidates.
Equal-distance ties are resolved deterministically. Each reported direction
produces one deliberately imprecise log message:

`You hear something answering from <direction>.`

`<direction>` is one of the same eight compass bearings used by Tracking.
Multiple beasts in the same direction therefore produce only one answer. The
horn does not reveal species, exact distance, or map position. If no valid enemy
answers, the log says `Nothing answers.`

The horn is reusable, but only after the character has **earned more XP** since
its last successful use. This uses `player.totalXpEarned`, the same
proof-of-growth concept used by Temple healing, rather than current spendable
XP. A blocked reuse consumes no turn. The horn stores the earned-XP total of its
last successful use on that individual item; the value is serialized with
inventory state and therefore restored by saves and replay starting snapshots.

</details>

---

# 52. Gravedigger
<details>
  <summary>Details</summary>

The Gravedigger is associated with the cemetery mystery.

His separate Gossip topic always offers a rumor about the Stone Tower, without
revealing its exact location on the map. It uses the existing eight-point
compass to describe the bearing from the Gravedigger's current position to the
Tower entrance. The word `far` appears only when the eight-direction (Chebyshev)
tile distance to the nearest Tower footprint square is **greater than 80**. The
clue is derived from the generated world and uses no random roll or persistent
flag.

The anomalous tombstone can trigger a special quest interaction.

The player can give the odd tombstone to the Gravedigger and gets a shovel in
return.

After interaction, the delivered tombstone is inserted beneath the grave next to
the gravedigger.

New worlds place a separate unfinished grave beside the Gravedigger, preserving
its terrain underlay on both the active and stored surface maps. If adjacent
placement is blocked, a deterministic search finds the nearest eligible land
tile around his home, avoiding NPCs, water, the temple, bell tower, huts, and
existing graves. Cemetery graves are never adopted as his unfinished grave.

The grave reference is reset for each new world and included in current saves
and the replay initial state. Loading preserves the referenced grave, regardless
of the Gravedigger's current wandering position, without placing another one.

When the player digs up the Old Rotten Casket at the treasure map's marked
location, the cemetery mystery reaches its closing state:

- the Gravedigger NPC disappears
- the grave tile remains in the world
- inspecting that grave includes `The gravedigger rests here.`

This state is persisted through the `treasureMapUnearthed` save field. Loading
an older or otherwise incomplete save that contains this flag also removes any
remaining Gravedigger instance instead of respawning him.

</details>

---

# 53. Drunk
<details>
  <summary>Details</summary>

The Drunk provides dialogue concerning the missing bell. After the bell event,
his only normal dialogue is:

```text
I'm done! No more drink! I heard a bell that's not there.
```

His direction hint is dynamically calculated from the generated Big Bell
location.

After the treasure-map casket is unearthed, each post-bell Drunk interaction
has a 50% chance to use the following line instead:

```text
Gravedigger? What gravedigger? I don't remember us having one.
```

This chance is enabled for the remainder of the world and is restored from the
persisted treasure-map completion state.

</details>

---

# 54. Merchant

The Merchant:

- remains stationary
- opens a trading interface
- sells items
- buys items
- persists stock through saves
- must not occupy the same surface coordinate as any `groundItems` entry,
  including hidden `buriedgear` and `buriedartifact` objects

## One-time Dwarven Fort hint

While the surface fort entrance is undiscovered, each eligible Merchant
**Rumors** choice has a **50%** chance to add this line:

> They say the old dwarven fort still holds a fortune. I've sold supplies to
> plenty who went looking. Few came back.

Existing dialogue stays in the normal conversation. A failed roll gives no hint
and permits another attempt. The successful interaction discovers the **5×5
surface area** centered on the fort entrance, using the same radius-2 reveal
mechanism as the Old Hunter's cave investigation. It exposes the entrance and
nearby terrain on the map, not the underground fort or a route across the world.
A separate log confirms that the Merchant marked the ruins on the map.

The world-level `merchantFortHintGiven` flag becomes true on success,
suppressing further hint RNG rolls and map reveals, but **not** the rumor
itself: selecting Rumors again repeats the same line. The same rumor can be told
if the entrance was discovered independently, without rolling or revealing it
again. Already-discovered entrances, missing entrances, other NPCs and
off-surface interactions do not roll. Ordinary Talk and Trade do not roll for
the hint. Rumors remains a zero-turn choice and can be retried after a failed
roll; limiting repeated requests would require a separate balance rule. Opening
the menu alone never rolls.

The flag starts false for each genuinely new world and remains unchanged through
normal death and new characters reusing a permadeath world. Current saves store
it beside Merchant stock; restoration and replay starting snapshots preserve it.
Replay `npcTopic` Rumors actions mirror the hint roll and discovery even when
the visual menu is suppressed. Merely opening the menu is not a replay action.
Chance, reveal radius and the hint line are configured on the Merchant template
in `content/npcs.json` under `fortHint`.

The Merchant always offers reusable **Flint Stone for 100g** and **Brushwood for
10g per bundle**. Both have unlimited merchant stock; Flint Stone can be sold
for **50g** per stone, while Brushwood cannot be sold back. Brushwood purchases
and ordinary pickup cannot exceed five carried; excess dropped bundles stay on
the ground. Flint can also be found while completing boulders (2.5%), ordinary
sand digging (0.5%) and opening chests (0.5%).

Starting plain weapon stock is one weapon per tier from 1 to 4: **Short Bow
(300g)**, one random tier-2 weapon (**200g**), one random tier-3 weapon
(**367g**) and **Two-handed Sword (600g)**. Each random slot is drawn
uniformly from the exact catalog tier once per new world, without an enchantment
roll. Tier-2 and tier-3 prices scale from the 600g tier-4 sword using the
standard tier resale values, rounded to whole gold. No tier-5 weapon is
guaranteed. The initial assortment also includes a random enchanted low-tier weapon, a tier-1 shield
and a tier-1 armor. All ordinary equipment is finite stock. Purchases remove
individual pieces; normal save loads, replay initialization and restoration of
live state after playback preserve the saved assortment without generating or
rewriting gear or consuming merchant RNG. A new world initializes stock;
Merchant Expansion and player sales may add items during play.
Initial scroll quantities and prices are listed below. Scrolls are finite: an
exhausted stack remains in saved stock with count zero and is hidden from trade.
Restoration does not replenish it. Selling a scroll back adds exactly one; an
empty stack cannot be purchased.

Each newly generated world also adds **one random unidentified wand** to the
Merchant's finite stock. Every wand kind is equally likely, and its price is
charge-scaled: **300g** at 5 charges, **-50g** per missing charge and **+50g**
per extra charge (see Wands). The guaranteed slot is configured as
`wands.count` in `content/merchant_stock.json` and is drawn once during
new-world initialization. Save loads, replay initialization, and a new
character reusing a permadeath world preserve the existing stock and do not
add another wand.

During new-world NPC placement, Merchant candidate tiles are rejected if a
surface ground item already occupies that coordinate. As a compatibility guard,
loading a save removes any surface ground item found directly under the
Merchant; this repairs older worlds that already contain such an impossible
overlap. All non-Drunk named NPCs use the Temple walk-distance placement rule
described in section 50.

Stackable items are grouped by kind. Pickups and purchases add to an
existing stack regardless of item name; opening the inventory merges duplicate
stacks already present in older saves, keeping their total count.

## Item values and merchant prices

Initial finite scroll stock is configured in `content/merchant_stock.json`:

| Scroll | Quantity | Price |
|---|---:|---:|
| Identification | 12 | 100g |
| Homecoming | 12 | 70g |
| Fireball | 5 | 250g |
| Invisibility | 3 | 200g |
| Fear | 4 | 80g |
| Chaos | 3 | 120g |

Ordinary stock retains a zero-count entry after depletion. Buying back a sold
scroll does not replace that entry. Scripted restock adds to ordinary stock,
not player-sold stacks. Wayfaring cannot be traded.

The game's base **sell value** is calculated by `itemSellValue()`.

The Merchant starts each new world with **two unidentified gear artifacts
and one unidentified trinket** from a tier-3 source. The two gear categories
are selected uniformly without replacement from one-handed melee weapons,
two-handed melee weapons, bows, shields and armor. Their bases, effects,
abilities and curses follow normal artifact generation rules. All three are
finite stock: purchases remove them, and neither save restoration nor a new
character reusing a permadeath world replenishes them. Player-sold artifacts
remain ordinary buyback stock.
The Merchant also stocks a Short Bow for **300g** and unlimited separate
bundles of **10 arrows for 20g**. Bows resell for **30g**, arrows for **1g**
each. Purchasing a bow includes no free arrows; normal buy/sell and save/replay
rules apply to both items.

### Tiered items

If an item has a `tier`, its base sell value comes from:

```text
SELL_VALUE_BY_TIER[item.tier]
```

The numeric tier values are loaded from `content/loot_tables.json`.

If the item has a modifier, the modifier adds:

```text
(modAmt or 1) × 5 gold
```

So for a tiered modified item:

```text
sell value = tier sell value + modifier amount × 5
```

The modifier's name/stat does not change this formula; only `modAmt` matters.
Converted equipment uses this same tier/modifier sell base, including bows with
an ordinary explicit sell value; it does not bypass artifact discounts or the
identified ability premium. Artifact sell prices apply an additional discount
**after** the tier/modifier calculation: **unidentified artifacts sell for
half**, and **identified cursed artifacts for one quarter**, rounded down to
whole gold. Identified artifacts without a curse retain the normal tier-based
sell value. An unidentified cursed artifact receives only the unidentified
discount until it is identified. After those discounts, an **identified
equipment artifact** receives an additional **floor(25% × its ability's
`priceBonus`)** gold on sale. Unidentified artifacts receive no ability
premium. The curse reduction applies to the ordinary sell base before the
premium; it does not reduce the premium again. The resulting artifact sell
value is then **doubled**, for every artifact including trinkets and converted
gear. Inlay value is added after this doubling and is not doubled. Each power
has an individual nonnegative `priceBonus` in
`content/artifact_abilities.json`.

### Non-tiered items

Non-gear inventory items use their `sellValue` from `content/items.json`.
Values are independent of merchant stock and saved `merchantPrice` fields.

| Item | Sell value |
|---|---:|
| Life Potion | 8g |
| Potion of Speed | 12g |
| Scroll of Invisibility | 15g |
| Scroll of Identification | 20g |
| Scroll of Homecoming | 50g |
| Healing Herb | 4g |
| Mushroom | 3g |
| Edible Mushroom | 5g |
| Handful of Berries | 2g |
| Amber | 20g |
| Seashell | 10g |

Fresh Fish, Potato, tools, and quest/readable objects have a sell value of 0g
and cannot be sold. Homecoming costs 70g to buy; its nine-scroll initial stock
and purchase price remain configured in `merchant_stock.json`.

### Base purchase values

Every non-gear definition in `content/items.json` and every weapon, shield and
armor template has a nonnegative `baseValue`, representing the normal per-unit
purchase value. Naturally generated artifacts store the magical effect's
`baseValue` from `artifact_effects.json`. For gear artifacts, the purchase
valuation adds the physical base item's catalog value to the magical effect
value; trinkets have no physical gear addition. Converted gear already keeps
its original purchase base and receives no second physical-base charge.
The common household starting-weapon value and modifier purchase increment are
configured in `loot_tables.json`.

Initial values preserve the prior pricing: ordinary base purchase values are
generally twice the existing sell value, with exceptions such as Identification
(100g), Invisibility (200g) and the Two-handed Sword (600g); gear modifiers
add 10g per modifier point to
purchase value while continuing to add 5g per point to sell value. Starting
household weapons cost 4g and sell for 2g; household weapons generated as
ordinary tier-1 loot under the relevant world trait retain their 30g base value.
Base values and sell values can now be edited independently. Generated
gear/artifact instances retain their chosen base value through inventory,
trading, theft, saves and replay.

Artifact-derived scrolls have no initial stock. A successful Adaptive Trolling
assortment expansion has a **20%** chance to choose one as its utility item,
using the expansion's equipment tier for the spell weights. The merchant
pays half the listed purchase price when buying a spell scroll from the
player. Sold scrolls do not add to the merchant's purchasable stock.
Profanum and Wayfaring start at `70 + 0.20 × (priceBonus − 100)` gold.
Other domains use `120 + 0.48 × (priceBonus − 300)` gold. Prices are rounded
to the nearest 10 gold.

### Buying from the Merchant

The normal default merchant buy price is:

```text
itemBaseValue(item)
```

However, an item with an explicit `merchantPrice` uses that price instead
as its **base**. For natural gear artifacts, an explicit merchant base price
replaces the magical effect component only; the physical gear value is still
added. The same `itemBuyValue()` calculation is authoritative for the merchant's
displayed price and the gold actually charged.

An artifact with a generated power has identification-dependent
pricing, with mutually exclusive adjustments to its base buy price:

- **Unidentified:** +200g, regardless of the hidden ability or its rolled data.
- **Identified:** +the ability's individual `priceBonus`, with no gambling
  surcharge.

The adjusted artifact price is then capped at **1000g** and **doubled**. The
doubling applies to every artifact, including passive trinkets without an
ability and converted gear, so the effective cap is 2000g. For example, with a
180g magical effect, a Dagger (30g physical base) costs 410g before doubling
and 820g after it; a Katana (180g physical base) costs 560g before and 1120g
after. A converted Dagger with no modifier costs 230g before and 460g after.
Sell prices do not include the gambling surcharge. Passive trinkets lacking an
ability skip the surcharge but still double their base price. Identified
artifacts with intrinsic curses use the ordinary cursed base resale reduction
before adding their ability premium. Neither displaying prices nor identifying
a purchased artifact consumes an ability-generation RNG roll or mutates
`merchantPrice`; buyback stock and ordinary gear keep their established
base-price rules. Changing identification can therefore make an artifact's buy
valuation rise or fall, without changing its generated power or properties.

Merchant-generated stock can therefore use configured price multipliers or
fixed prices from `content/merchant_stock.json`. The exact multipliers and
fixed prices are configuration data, not hard-coded in `itemSellValue()`.

Fixed merchant weapons use `base` as a reference into
`content/gear_weapons.json`; combat stats are not duplicated in merchant
configuration. The guaranteed Two-handed Sword therefore inherits the
canonical tier-4 definition (11 ATK, 2 GRACE, two-handed), and its 600g base
value matches its initial shop price. If a configured weapon name cannot be resolved,
the item is skipped and a warning is written to the console. 
`ensureMerchantStock()` is called only during new
world generation, before the starting replay snapshot; saved stock is restored
as recorded, including the attributes and prices of buyback items.

The important distinction is:

```text
sell price = itemSellValue(item)

buy price = explicit merchantPrice
            OR
            itemBaseValue(item)
```

Selling a stackable item normally sells one unit at its per-item sell value.
Holding Ctrl while clicking Sell sells the entire selected stack at the same
per-unit price, in one transaction. This also works with Command on macOS.

---

# 55. Herbalist

The Herbalist offers her services directly in the adjacent NPC conversation.
The two brewing choices share one row. Each service shows its price or
requirements in smaller text beneath the name, and the service icons share
the same display area and spacing. The batch **Brew Life Potions** option alone
shows three tightly overlapping potion emojis instead of one, keeping them
combined as a single compact icon. Service results appear in the conversation
and the message log. Services keep the conversation open:

- Mushrooms cost 2g each to purify. The attempt has a 50% chance of poison
  and removal (per each mushroom); successful results become Edible Mushrooms.
  The Herbalist processes up to `floor(gold / 2)` mushrooms per visit in
  inventory order, leaving any unaffordable mushrooms in their stacks and
  reporting that not all could be checked. With fewer than 2g, no purification
  or RNG roll occurs.
- **Buy Life Potion (100g)** supplies one Life Potion per purchase, with
  unlimited stock. Buying requires adjacency to the surface Herbalist and enough
  gold. It adds to the normal potion stack, uses no turn or RNG, and records a
  Herbalist purchase action for replay. Existing gold/inventory save fields hold
  the result; no separate stock or cooldown is needed. The normal resale value
  remains 8g, so buying and reselling cannot produce gold.
- Brew Life Potion consumes three Healing Herbs and 10g for one Life Potion.
- Brew Life Potions (use all herbs) makes the maximum affordable batch:
  `potions = min(floor(herbs / 3), floor(gold / 10))`. Six herbs and at least
  20g yield two potions; seven herbs leave one herb. With six herbs and 10g,
  only one potion is brewed and three herbs remain. Herbs are consumed in
  inventory order across stacks. Both options retain the same per-potion cost,
  consume no turn, and use no RNG. An unsuccessful attempt consumes nothing.
  Batch brewing is recorded as one replay action and follows the same rule
  during playback. Buy Life Potion uses the existing potion SVG inventory icon
  (with the life-potion tile as an image fallback). Other service icons retain
  their current presentation.

The Herbalist also hints that forests can be foraged for remedies while warning
about forest ambushes. Her **Gossip** topic has a **10%** chance to mention her
brother, the Fisherman Hermit, and the actual eight-way direction from her
position to his. Otherwise she shares her ordinary forest advice. The clue does
not mark his location on the map or start his quest. Gossip consumes no turn,
but makes one deterministic RNG roll when the Hermit exists. Forest ambush
candidate selection excludes enemy templates with `aggro: 0`; passive creatures
do not initiate ambushes. Each eligible step onto forest or ancient-forest
terrain rolls the base `surfaceEnemies.forestAmbushChance` of **2.5% in daylight
and dusk**, or twice that amount at night (**5%** before modifiers), unless a forest ambush
successfully spawned in the preceding **40 turns**. The cooldown begins only
after the monster is placed, not after a failed chance or invalid spawn, and
expires at `ambush turn + forestAmbushCooldownTurns` from
`content/world_generation.json`. It applies to random forest ambushes, including
ancient forests, not scripted encounters, mimics or hidden wall monsters. While
cooling down, no ambush roll or RNG is consumed. The remaining restriction is
saved per character and restored during replays; a new character starts fresh.
Forestwalker multiplies the adjusted chance by 0.25 (2.5% becomes 0.625%; 5% becomes 1.25%);
racial immunity still takes precedence. One with the Wild cancels a rolled ambush by a living non-humanoid beast
without substituting a different monster. A spawn still requires an open
adjacent tile of the same forest type and an eligible enemy template; the roll
alone does not guarantee an encounter. Ancient-forest ambushes use tier 3+
templates, ordinary forest ambushes tier 1–2. Daylight and dusk exclude
nocturnal species. At night, eligible nocturnal species and living
non-humanoid beasts receive double their ordinary weight. Elves, invisible players, and god
mode do not trigger forest ambushes. A spawned ambusher begins aware and Alarmed
immediately, gaining the usual **+2 effective AGGRO** and its marker; the
separate bystander sound message does not appear. A successful forest ambush
also displays the red Ambush! banner; this does not reveal otherwise-hidden
enemies. Its Alarmed level identity is stored through the normal enemy save
fields.

Planned Herbalist ideas in source comments are not treated as current mechanics.

---

# 56. Mysteries
<details>
  <summary>Details</summary>

The game deliberately withholds explanations for some world elements.

Important mystery systems currently include:

- missing Temple bell
- Big Brass Bell
- Ancient Forest
- Black Pillar
- anomalous tombstone
- Lich tombstones
- Dwarven Fort
- Ancient Bell Lich

</details>

---

# 57. Missing Temple Bell
<details>
  <summary>Details</summary>

The Temple bell is missing. Once restored, it peals when the player rings it.

A huge brass bell exists elsewhere.

The player can:

1. find the bell
2. find the wheelbarrow
3. move the bell
4. return it to the Temple
5. ring it

Ringing the bell causes a major world/lore event.

</details>

---

# 58. Ancient Bell Lich
<details>
  <summary>Details</summary>

After the bell is returned to the Temple and rung, an Ancient Lich can appear
near the Cemetery, somewhere near the Ancient Forest.

Its dialogue connects:

- the bell
- the old world
- the Black Pillar
- a missing key

This is an implemented mystery progression chain.

</details>

---

# 59. Black Pillar
<details>
  <summary>Details</summary>

The Black Pillar is currently primarily a lore mystery.

Its connection to the Ancient Lich suggests that its appearance changed the
world.

No broad mechanical effect should be assumed unless implementation confirms one.

</details>

---

# 60. Mysterious Tombstones
<details>
  <summary>Details</summary>

There are:

```text
7
```

mysterious tombstone inscriptions.

They are dropped by Liches.

Each Lich kill has an 80% chance to produce one while any remain.

The seven inscriptions form a fragmented story, including:

`Men call it holy, yet the beasts sense what men do not.`

Their order is randomized per world.

The story concerns:

- a king
- a mountain
- a crown
- divine selection
- resurrection
- whether the king was truly noble

</details>

---

# 61. Cemetery Mystery
<details>
  <summary>Details</summary>

The generated cemetery contains ordinary dwarven tombstones and exactly one
anomalous tombstone.

Each tombstone's name/dates/inscription is persisted across save/load
alongside the grave tiles themselves, so reloading a save does not blank out
cemetery inscriptions back to generic "unfinished grave" text.

The odd tombstone has a future death date. Reading it in inventory preserves its
inscription/name and dates, prefaced with
`Odd tombstone found in the ruined cemetery.`

It can be picked up as:

```text
Odd Tombstone
```

It can then be given to the Gravedigger. Inspecting it in inventory displays its
stored inscription, including the dead person's name and birth/death years, with
a name/date fallback for older items without an inscription.

</details>

---

# 62. Dwarven Fort Mystery / Props
<details>
  <summary>Details</summary>

The dwarven ruin contains environmental story objects such as:

- anvil
- wheelbarrow
- giant gold coin
- remains
- broken tools
- collapsed workspaces
- inscriptions
- ghosts

Some are currently lore/inspection objects.

Dwarven remains on fort and ruins floors can be searched once with the forage
action, consuming one turn. Each search yields 5–25 gold (14%), 4–12 arrows
(8%), one low-tier crystal (5%), ordinary weapon/armor/shield equipment (4%),
or nothing (69%). Searches visibly dull the remains and persist in saved
worlds and replays. Fort `ruinprop` objects depicting remains share these rules
and display the same search prompt, rather than appearing as unsearchable
corpses. Descriptions of the surrounding broken tools and furniture remain
purely atmospheric; they do not imply a guaranteed item. Dwarven remains never
contain a pickaxe or quest key. Searching remains underfoot takes precedence
over interacting with a nearby campfire.

The wheelbarrow is mechanically significant because it enables moving the Big
Bell. Picking it up removes the ground object and refreshes the canvas and HUD
immediately, without waiting for another movement or animation frame.

</details>

---

# 63. Bell Movement
<details>
  <summary>Details</summary>

The Big Bell cannot initially be picked up normally.

With the special:

```text
Unknown-Alloy Wheelbarrow
```

the player can move it.

The bell becomes:

```text
Enormous Brass Bell
```

While carrying it:

```text
SPD -5
```

The bell can then be returned to the Temple.

This is a complete environmental-object → discovery → item → transport →
world-event chain.

</details>

---

# 64. World State

Persistent state includes significant world information such as:

- world seed
- RNG state
- surface map
- cave maps
- deeper levels
- discovery/fog
- merchant stock
- foraged tiles
- tombstone state
- NPC state
- enemy state
- ground items
- special-world state

---

# 65. RNG

The game uses its own seeded RNG.

Initial seed:

```text
Date.now() & 0xffffffff
```

The mutable RNG state is saved.

The Dwarven Fort's floor-position shuffle uses seeded Fisher-Yates through
`randInt`. Ordinary cave scenario selection, placement, and initial contents
also use the seeded RNG. These world-generation draws take place before replay
recording starts; their generated caves, enemies, and items are part of the
recorded initial state.

Loading a save therefore continues the random sequence rather than resetting it.

Wand assignment, generated chest wand marks and loose-wand placement use
separate deterministic hashes of saved state and do not consume `rng()`.
Wand damage spells roll each target's damage through `randInt` in sorted
target order, before any hit callbacks, so those draws are recorded normally.

**RNG state is gameplay state.**

---

# 66. Save System

The world clock's origin, each creature's nocturnal presence and each
humanoid's sleep decision for its most recent night are part of the world
snapshot used for saves and replay initialization. Restore them before active
occupancy and visibility. Phase, sight and flight restrictions are derived
from game turns and saved actor state.

Tower placement and all four elevated maps and their discovery grids are saved
explicitly. Positive elevation and the `tower` floor identity restore the active
map on load. Doors are part of the terrain; enemies, statuses and loot use the
existing floor-tagged entity serialization. Replay initial snapshots contain
the same data, and stairs replay through the normal inspect action. Background
terrain is not duplicated. New-world initialization clears the tower registry;
restoration does not generate or repopulate the tower.

Earthmaw's burial deadline belongs to the individual saved enemy, not the
active map or transient visual layer. A loaded save and a replay rebuild the
occupied index from the actual floor and use world turns to resolve emergence.
Neither transfer nor expiry relocates the player or creates a new level.

The current save version is defined in `src/version.js`. The save format changes
when stored gameplay data becomes incompatible. Incompatible replay action/turn
rules can instead invalidate the recording independently when the character
snapshot remains valid. The service worker uses an independent cache revision to
refresh offline files. The Save Game button stays hidden until a character
begins or a saved game is loaded. Each manual save serializes one snapshot,
requests a JSON download and independently replaces the latest device-local
recovery save in IndexedDB. The file request is initiated directly within the
user interaction; its temporary Blob URL remains valid for a short grace period
for mobile download managers. The browser cannot confirm that a requested
download was actually written to disk. The game reports the download request
separately from a confirmed local database commit. Explicit download failure is
reported visibly even when the local backup succeeds; a failed local backup
warns the player to verify the downloaded file. If both fail, the game reports a
save failure; a failed write does not replace an earlier committed recovery
snapshot.

The top HUD provides **Load** for importing a JSON save on both desktop and
mobile. Character selection offers **Load local save** when the latest manual
snapshot uses the current save format. Recovery uses the ordinary save loader,
including its version validation, and does not create a new world or consume
RNG. The single backup is shared by manual saves on the same browser
profile/site; starting a character does not overwrite it until the next manual
save. It is not an autosave, cloud sync, or a substitute for exported JSON
files: browser storage can be cleared, blocked, or evicted. Replay playback
cannot write a recovery save, and neither the backup metadata nor download
status enters the save payload or replay tape. Generation-only changes keep the
format: saves store the complete generated world and current RNG state, and
replays load their complete initial snapshot rather than rerunning generation.
Optional cave metadata stored in existing cave descriptors does not require a
new format. Incompatible required fields and terrain encodings require a
save-version bump; incompatible replay rules require a replay or save
version bump.

Wands add no top-level save field. Each wand's `uses`, `maxUses` and
`identified` state travel inside the existing inventory, ground-item, stock
and remains item objects; `wandKind` travels on generated ordinary chests.
The per-game spell mapping is recomputed from saved `WORLD_SEED` and
`player.characterId` with a side-effect-free hash, so restoration and replay
initialize the identical assignment without rerolling or consuming RNG. The
new damage spells add no saved fields; their slow effect uses the existing
`artifactSlowUntilTurn` enemy deadline and their targeting is encoded in the
replay action rather than live UI state.

The loader retains its exact-version check; this does not introduce migration
or acceptance of differently numbered saves.

Version 82 introduces optional Crusher mechanisms in Dwarven Ruins,
including their pressure-plate and scored-track terrain codes, warning and
cooldown state, and the persistent already-impacted monster IDs. The hazard
ticks only on the game's authoritative action count. Existing traps keep their
numerical-DEF bypass, and saves/replays from earlier schemas are rejected.

Version 81 introduces optional two-sided crossfire prison galleries in deep
Dwarven Ruins. Geometry, shooters, and guarded treasure are generated in the
seeded world and restored in normal room/monster/ground-item state; there
are no new runtime statuses. The changed world-generation results require
the current save/replay schema; no old-save compatibility layer is added.

Version 80 enforces the depth-scaled functional Prison quota when generating
new Dwarven Ruins and makes existing spike/arrow trap hits bypass numeric DEF.
Prison cell rewards and ranged occupants now draw from the same floor-level
loot and enemy budgets as ordinary features. The changes alter seeded
world-generation and combat outcomes, so old replay/save formats are not
supported. No new runtime hazard flags or timers are introduced in this batch.

Version 79 replaces the binary 25% chase/escape thresholds with a capped 5%
chance per effective SPD point of advantage. This changes seeded enemy-turn RNG
and replay outcomes; no new gameplay state is saved, and older save/replay
schema versions are not supported.

Version 78 adds the persistent smashed-crate terrain code and changes seeded
trap placement to exclude dead ends and skippable corners. Current saves and
replay snapshots restore debris directly; older versions are rejected without
migration.

Version 77 adds a guaranteed royal cache and 2–3 Tier-4 defenders to the
optional final-floor throne hall. Its unopened chest persists with the floor's
other ground objects; opening uses seeded RNG and cannot be repeated after a
save/load. The additional guard rolls alter world-generation and replay RNG.
Only gear artifact names omit the leading `The`; non-gear names retain it.
Current-version save fixtures are refreshed without old-save compatibility.

Replay version 73 adds the seeded Thief roll when a Schpukus spawns.

Version 72 increases the Death Bolt selection weight within ordinary spell
choices, altering replay RNG outcomes. Trap fatality messages now follow the
impact log; Weaken/Slow cast logs use exact stat losses, and their expiry
floating text is removed. Ordinary ice inspection no longer discloses break
probabilities. No new saved fields or conversion from older saves are added.

Version 71 protects Dwarven Ruins room walls, entrances and progression gates
against accidental corridor cuts and diagonal bypasses during world generation.

Version 70 makes the guaranteed throne hall an optional single-entrance side
branch instead of an intermediate room on the route to the collapsed mine.
Dwarven Ruins floors also have more rooms and optional branches. The seeded
world-generation graph and persisted landmark recipe have changed; current
saves and replay snapshots use the new version without old-save conversion.

Version 69 moves the guaranteed final-floor defensive encounter into the
reserved throne hall. This changes vault selection, tactical monster positions,
selected monster families and seeded generation ordering, so the current
save/replay version is advanced; older saved worlds are not migrated.

Version 68 adds two new Dwarven Ruins terrain encodings, the permanent stone
throne (solid to movement but transparent to sight and missiles) and its
walkable ceremonial dais. The throne anchor is now physically occupied by
terrain; an 8-cell dais surrounds it. Current saves persist exact per-level
underlays and landmark facing; orientation is resolved from saved metadata,
without rerunning the room recipe or consuming seeded RNG. No conversion from
earlier layouts/saves is supported.

Version 67 adds a deterministic final-floor Dwarven Throne Hall layout and
persists its landmark geometry, facing and access ports in every generated
Ruins floor's current-save metadata. The extra generated room changes the
initial RNG and world-generation contract; no older-save conversion is added.
The smoke-test import fixture remains a synthetic old-layout world marked with
the current schema only for save-import regression testing, not a sample
newly generated Ruins stratum.

Version 66 changes the seeded spell-selection rules to give eligible low-HP
Sacrifice and Teleport fixed 30% and 20% chances on one survival roll before
ordinary magic. If only one spell is available, its share does not increase.
The changed RNG sequence requires a new save/replay version; older saves are
not supported.

Version 65 updates starting player SPD, monster template base SPD,
spell-selection weights, and Death Bolt damage; replay rules change, so the save
version is bumped with no compatibility code for older saves.

Saves are JSON files. Version 63 adds the generic monster `lowHpTeleportUsed`
flag to saved enemies and replay initial states. Sacrifice needs no persistent
flag because it immediately removes the victim and heals the caster through
existing state. Low-HP Teleport and Sacrifice use a separate seeded survival
roll. No survival RNG is consumed if neither has a valid target. Their spell
eligibility, one-use Teleport flag, and healing effects persist correctly in
current saves and replays. No migration of older saves is provided.

Version 62 adds generic monster `immunityUsed` and `immunityUntilTurn` fields to
saved enemies and replay initial states. An absolute turn deadline, not
animation timing, determines when immunity ends. No migration of older saves is
provided.

Version 61 uses the generic `weakenTurns` and `slowTurns`
player counters and shared ability-based spell selection. Equipped and backpack
items, temporary buffs, and monster abilities retain their existing exact save
and replay representation. Older save/replay initial states are rejected rather
than migrated.

Version 58 adds the per-monster `hasteReadyTurn`, `healSelfReadyTurn` and
`healSelfUsed` fields to current saves and replay snapshots. The Champion's
Inspired buff is derived from living, nearby allies and adds no saved flag.
Version 57 adds the monster-applied player status counters and the Root,
Petrifying Gaze and Wail ready-turn deadlines; Berserk frenzy resolves from
the saved Berserk duration and the replay's seeded RNG.

Version 56 adds the absolute `wrestleReadyTurn` deadline to saved monsters,
including replay initial states. Wrestler activation is deterministic and its
five-turn cooldown remains intact after loading. Murkspawn's Swimming is stored
in the existing monster abilities array. Older versions are rejected rather
than converted.

NPC restoration preserves the saved list exactly, including a valid empty list.
Loading does not generate replacement NPCs or consume NPC-placement RNG; a
missing or invalid NPC list is rejected. This keeps save/load and replay
consistent even when the current world state deliberately has no NPCs.

Version 52 adds each enemy's `theftEscapeSteps` counter, initialized to zero,
advanced only by successful special thief-escape moves, and saved/restored for
current saves and replay snapshots. The 40-step limit ends forced loot escape
without destroying the stolen item or altering ordinary wounded flight. The
save/replay version is bumped; no older-save compatibility is added.

Version 51 adds the explicit persistent `player.highscoresDisqualified` flag.
Current saves and replay starting snapshots must contain a boolean value; no
older-save compatibility path is added. Live loads reconcile the flag against
the browser's exclusion ledger, while replay initialization/restoration reads
only the saved flag. Online cutoffs and request state are not gameplay save
data.

Version 50 changes adjacent-step cracking from guaranteed to an 85% roll.
Failed spread checks leave intact ice unchanged and skip the extra break roll.
The changed conditional RNG sequence requires current-version saves and replay
starting snapshots; no new persistent fields are added.

Version 49 adds the same-step 10% break recheck only when moving from cracking
ice onto intact ice. The origin terrain is transient action context,
reconstructed from movement during replay rather than saved as a player flag.
The additional conditional RNG call changes the replay contract; older saves and
replay starting snapshots are rejected.

Version 48 adds the 1% instant-break check and one-ring neighboring collapse.
Their map changes use the existing surface grid and cold underlays; no new
persistent fields are required. The new RNG order changes the replay contract,
so older saves and replay starting snapshots are rejected.

Version 47 adds deterministic cracking when the player steps onto ice beside
cracking ice. The guaranteed transition replaces a random roll, changing the
replay RNG contract without adding persistent fields. Older saves and replay
starting snapshots are rejected.

Version 46 adds ice/cracking-ice surface tile codes and the seeded per-turn
ice RNG contract. The existing surface grid, terrain underlays and swimming/
freezing fields preserve all ice and cold-water state; older saves and replay
starting snapshots are rejected.

Version 45 restores the one-tile flee response to invisible attacks. Its
additional seeded destination roll changes the replay RNG contract; older saves
and replay snapshots are rejected.

Version 44 adds world-level killed-species history for rare-hunt eligibility.
It is independent of the current character's Bestiary/Tracking knowledge and
is captured in replay snapshots. Older saves are rejected without migration.

Version 43 adds the world-level Merchant fort-hint flag. It persists with the
surface discovery grid through save/load and replay and does not reset when a
new character reuses the same world. Older saves are rejected without migration.

Version 42 changes deterministic damage outcomes to triangular proportional
variance with a minimum spread. Older recordings use different combat results
and are rejected without migration; persisted item fields remain unchanged.

Version 41 establishes the expanded gear-bonus RNG contract: older snapshots
and recordings are rejected because their loot rolls consume a different random
sequence. Item fields remain unchanged; there is no migration.

Version 40 distinguishes barred prison doors from solid doors in saved terrain.
Version 39 stores the dungeon-package shortcut registry and each deep level's
package identity; versions 34–38 introduced the Ruins lift, traps, distinct
terrain states, room/vault descriptors, room graph and progression-key state
(see section 13). Saves from other schema versions are rejected.

Version 33 extends the generic `deepLevels` chain with all generated Dwarven
Ruins floors and their exact transition terrain/discovery state. Saves can
restore an active chain depth below z:-3 directly; replay starting snapshots use
the same restoration path. The Ruins floor map and its serialized local map are
kept as one runtime object after loading so later persistent dungeon mutations
cannot desynchronize the two representations. No compatibility path is added
for older save/replay schemas.

Version 32 stores humanoid gear effectiveness, applied equipment bonuses, and
the spent death-shield flag. Current saves and replay snapshots restore these
values directly without rerolling or reapplying stat bonuses. Older schemas are
rejected.

Version 30 adds the generated decorative cave overlay list. Current saves and
replay snapshots restore it without rerolling placement or consuming RNG.

Version 29 adds the character’s strongest-kill snapshot and generated
gear/artifact base purchase values. Player initialization and new-character
reset clear the achievement; current saves and replay starting snapshots
restore it directly. No older-save migration or historical-kill reconstruction
is added. Price metadata never adds RNG calls.

Version 28 adds `stolenItemEquipped`, initialized false and preserved in saves
and replay snapshots. Enemy stats are saved after gear bonuses are applied;
restoration does not apply them again. The flag distinguishes stolen gear from
ordinary equipment so death cannot duplicate the stolen item.

Version 27 stores each enemy’s `theftUsed` flag and exact `stolenItem` object,
including stack count, quest identity, affixes and artifact properties. Both are
initialized on spawn and restored directly for saves and replay snapshots. A
stolen item dropped on death uses the existing serialized ground-item list.
No compatibility for older saves is added.

Version 26 stores the low-HP warning latch and generated fort skeleton loot
eligibility. Armor items store their complete SPD penalty. Current saves and
replay starting snapshots restore these values directly; no older-save
compatibility is added.

Version 22 adds sparse rare-sighting count, remaining flee turns, fractional
pace and re-arm state to enemy saves and replay initial snapshots. Default
values are omitted; loading restores them without rerolling or restarting a
sighting. No migration for older save versions is added. Older replay recordings
can diverge on rare encounters.

Version 21 adds the post-Tracking rare-hunt state and the Echo-Blight Horn's
per-item XP-gated reuse state. The rare hunt continues to use the existing
serialized Old Hunter quest object and exact enemy IDs; the horn's
`lastUseTotalXp` travels with its inventory instance. Replay initial snapshots
preserve the same state. No older-save migration is added.

Version 20 adds per-enemy ranged shooter role and exact remaining ammunition.
The save stores the rolled shooter ability plus `shotsRemaining`; projectile
type is derived from the current configured ability. Replay starting snapshots
therefore keep the same shooter assignment and partial ammunition (for example,
7/10 remains 7/10) without rerolling on load, z-level changes or replay. No
older-save migration is added.

Version 19 adds Tracking knowledge, per-species kill counts, surface track
records and their ages, plus each far traveler’s remaining route. Turn count,
consecutive waits and the Old Hunter quest serial are saved too; replay restores
their actual starting values rather than assuming zero. No migration for older
saves is added for these new fields.

Version 18 persists Fisherman hut/quest state, exact enemy IDs and the next-ID
counter, and all Swimming skill/practice/session fields. Loading does not spawn
another target, infer completion from its name or re-grant a lesson. Fisherman
talk, fish consumption and god-mode disabling use the shared replay action
handlers; movement/waits run the same deterministic swimming mechanics during
playback. No Fisherman retro-generation is performed for older worlds.

Saved state includes substantial world and player information, including:

- seed
- RNG state
- maps
- caves
- deep levels
- discovery
- player
- enemies
- ground items
- NPCs
- tombstones
- merchant inventory
- foraged tiles

`foragedTiles` must be restored before `rebuildMinimapBases()` runs during load.
The cached minimap terrain bases paint foraged forest with
`specialTiles.foragedForest.color`; rebuilding first would permanently cache the
normal forest color for that load until another full rebuild. This ordering is a
save/load rendering invariant and should be preserved when changing loader
initialization order.

Foraging a forest tile during live play must also repaint that coordinate in
every cached minimap base immediately after adding it to `foragedTiles`. The
tile is normally already discovered, so calling `markDiscovered()` is
insufficient: `markDiscovered()` intentionally returns early for an already-seen
tile and would leave the cached minimap showing ordinary forest until a later
full rebuild.

Enemy save records now persist `levelKind` in addition to numeric `level` and
`caveIndex`. This is required because a z value alone does not uniquely identify
a map: for example, generic deeper caves and Crypt Level 2 can both use z:-2.
Version 13 was introduced to preserve this enemy map identity explicitly.

---

# 67. Save Compatibility

Current gameplay state requires the save version defined in `src/version.js`.
Other versions are rejected before world state is changed; begin a new world
when upgrading. No migration is provided for older saves or replay snapshots.

Every persistent feature must cover initialization, current-save serialization
and restoration, replay starting state, and character-reset behavior. Existing
map identity remains authoritative: `levelKind` distinguishes the Crypt from
chain maps sharing a numeric depth, and current z:-3 fort enemies stay on z:-3.
The Witch's encounter, ale unlock, unused free working and ward duration
belong to the character; the prepared venom and selected enchantment domain
belong to their items. All persist in the current snapshot.

---

# 68. Fog / Discovery

## Elevated floors and scenery below

Each positive elevation owns its terrain, discovery grid and floor-scoped
actors/items. Outside the tower is impassable empty space, including for
ethereal creatures and god-mode walking. Stairs are the normal way to leave;
there is no falling or cross-elevation jumping. Combat, projectiles and
inspection use only the active map. Windows and parapets block movement,
sight and projectiles.

The enclosed ground floor and upper floors `z:+1` to `z:+3` use the ordinary
eight-tile line-of-sight rules and explored terrain shading. The open summit
(`z:+4`) has **unrestricted visibility across its entire 10×10 stone
footprint**, with no dungeon sight-radius cutoff or dimmed battlements. This
does not reveal unexplored surrounding surface tiles or enable interactions
below. The surface outside the tower keeps its existing visibility rules.
Outside their footprint, previously discovered surface terrain is drawn without
per-tile color filters to avoid slow redraws. Unexplored surroundings stay
hidden. The backdrop also shows living surface monsters roaming on previously
explored outside tiles. They use species sprites in tile mode when available and
the original tier-colored glyphs in ASCII mode or when art is missing. They
cannot see, track or attack the upstairs player; neither their Alarmed state nor
their aggro range, status marks or inspection details are exposed. Nearby
surface monsters receive passive, deterministic wandering opportunities on
player turns while the player is upstairs; they respect terrain, other
occupants, and the tower walls. They do not perform cross-floor combat or
special abilities. Their real positions persist normally on the surface,
including in saves and replays, and no real-time animation changes a gameplay
decision. Surface loot, NPCs and effects remain hidden. Climbing does not reveal
additional surface tiles. The source is the existing surface map, not a
regenerated world.

The renderer draws only previously explored background cells in the viewport,
beneath the current floor. Surface terrain is composed by **one rendering path**
on the ground and above it: when the active elevated map marks a cell as outside
space, that same terrain renderer reads the original `surfaceMap` at its
unchanged X/Y. Thus cemetery graves, trees, rocks, transparent underlays,
deterministic tile variants, biome boundaries, shoreline masks and diagonal
rivers have the same appearance at `z:0` and when viewed from `z:+1` through
`z:+4`. The elevated map remains responsible for collision, visibility and
interaction; the projected surface never becomes walkable or interactive. A
separate exterior-only overlay dims this scenery and its wandering creatures on
enclosed upper floors, without dimming the tower interior. This shared drawing
never modifies map state or uses gameplay RNG. Old sand metadata under forest
trees must not create square patches around the tower. Rendering the exterior
cannot modify tower terrain, discovery, character positions or the replay RNG.
Ground creatures seen below are covered by tree canopies, including while
moving; flying creatures remain visible above them. Rocky terrain overrides any
stale forest underlay; rocks and trees are never composited on the same
background tile. Per-tile desaturation filters are deliberately omitted to keep
movement responsive. Terrain transition rendering is cosmetic and deterministic.
Rocky ground extends several grass tiles from mountains and volcanoes,
thinning with distance. Smaller patches occur near caves, hills and boulders.
Open plains have sparse loose stones. Earth and gravel blend into the grass
beneath individual trees. These details are cosmetic and sit below tracks
and items. Grass and hills keep their original palettes through dusk. All grass
and hill variants, including snowy hills, darken at sunset (turn 500) and
restore their daylight palettes at dawn (turn 0). Mixed shores that include
grass follow the same cycle.

Grass extends over snow and sand, and snow extends over sand; swamp also
extends over sand. Each boundary has a continuous rim followed by intact
texture patches across the first neighboring tile, fading into the second.
Grass stays continuous beneath forest edges. Broad patches alternate with
smoother stretches along each boundary. Their shape follows world coordinates
across corners, three-way joins and zoom levels. Isolated dry material patches
must cover at least 10% of a tile, counting connected visible area across tile
boundaries after shore and river clipping. Adjacent undersized patches merge
into a sufficiently large neighboring region. If an entire land island is
smaller than the minimum, it uses a single dry material without changing the
coastline. Swamp retains a wider soft transition with grass and snow: its
boundary centers share half their weight with those adjacent dry materials.
Sand is the exception; it never soft-blends with swamp. Swamp covers sand
using the same rim and intact texture patches as grass, while swamp centers
carry no sand weight. Grass keeps rim priority where grass and swamp both
border sand. Water adds no land weight. Mixed banks use the same material
field. Water and surface ice keep their full base texture. A continuous
contour interpolates neighboring land and water cells. Small world-coordinate
variations break up straight banks, while each water tile keeps its center and
mixed shores use the shared ground textures. A blend never exposes an ASCII
background color through a missing ground layer. Where lake ice meets open
water, the ice texture follows an uneven contour into adjacent water tiles
while their centers remain open. A single water or ice tile enclosed by land on
all four sides retains a broad, rounded center, including along snowy banks. These
contours affect only the tile artwork.

A river's actual map tiles never change just to improve its appearance. Surface
lava pools use the same irregular bank contour along grass, sand, snow and the
ground beneath mountains and volcano cones. Connected lava tiles share an
uninterrupted animated interior.

Directly adjacent river/water tiles have no shoreline between them. 
Flowing and frozen river banks vary along cardinal and diagonal runs. Diagonal
segments use curved centerlines and variable widths. Each pair of connected
tiles shares its bank contour with the two intervening land corners and
with river or lake junctions. The original terrain still controls collision,
movement cost and swimming. Frozen rivers keep their existing animated
artwork and use snow ground, rather than inferring a possibly grassy base.
No directional image copies or new animation frames are needed.

Opaque ground has no inferred underlay. Its edge/corner overlays are applied
once, avoiding recursively stacked, conflicting biome transitions. Visible
shoreline biomes follow the ground actually drawn under trees and rocks; stale
forest underlays cannot introduce sand patches. Convex and concave
grass/snow/sand corners follow the shared ground blend instead of stacking
incompatible edge strips. Underground water uses the same irregular bank contour
against cavern floors, with local stone or brown floor artwork instead of surface
materials. Static banks are cached separately from animated water. Water centers
and connected interiors remain open; walls and constructed floors do not supply
cavern bank textures. ASCII rendering is unchanged.
These visual rules do not change world generation, FOV, saves, replay state or
gameplay RNG.

Hills, boulders and mountains each use their own regular and snow-covered sprite
families. Hills retain single/left/middle/right variants; boulders retain
left/middle/right variants, using the middle image for isolated clusters.
Connectivity selects the shape independently from snow coverage, including mixed
rows at biome edges. Transparent sprites show grass, swamp or snow beneath them, and
that same visible ground selection determines their artwork. Hills and boulders
prefer snow underlays and otherwise use swamp ground when bordering it; away
from the swamp, recorded ground or nearby snow determines their artwork.
Mountains likewise use the existing ground selection so a mountain rendered
over snow appears snow-covered even if its stored terrain is `mountain`.
These artwork choices do not change terrain IDs, collision, FOV or ASCII
glyphs, nor any saved world data. The surface and tower views use the same
selection at the same X/Y coordinates. On enclosed upper floors (`z:+1` through
`z:+3`), a 50% black overlay covers only the outside surface, including its
monsters. The summit (`z:+4`) leaves this view undarkened. Tower walls,
interiors, actors and items are never darkened by this overlay. Rendering uses
a small number of simple rectangles rather than expensive per-tile canvas
filters. Tile and ASCII modes follow the same isolation rules. Minimap/floor
selection shows the playable tower map, with stairs marked red and separate
discovery per floor. Stair changes retain coordinates and map viewport settings.


The game stores discovered tiles separately from the actual maps.

There are separate discovery structures for:

- surface
- z:-1
- deeper levels

## Underground field of view

`src/fov.js` computes a circular **eight-tile** sight radius around the player
in ordinary underground areas and **five tiles** in the Dwarven Mines; the mine
radius is configured by `dwarvenMines.visibilityRadius` in
`content/world_generation.json`. The game has no facing direction, so sight
extends in all directions. Sight lines stop at cave walls, dwarven walls,
mountain stone, crypt niches, boulders, the Black Pillar, and closed/locked
solid Dwarven doors. Prison bars and closed/locked barred prison doors allow
sight and projectiles through, but block creature movement until a prison door
is opened. Open and breached doors do **not** block sight. Opening, unlocking,
or breaching a door immediately invalidates the cached underground FOV so tiles
behind it become visible in the same action, even though the player has not
moved. Closing an intact open door likewise invalidates the cached FOV, hiding
tiles behind solid doors without altering the barred-door view. The blocking
wall face itself remains visible. Water does not block sight. Diagonal sight
follows tile centers: an adjacent open diagonal tile remains visible even if the
two cardinal neighbors are walls. Surface visibility is unchanged. The same
module also exposes its deterministic tile-center line trace for shooter
sight/projectile checks; using that geometry for combat does not alter the
player's surface discovery/FOV rules. Projectile collision then applies its own
blocker rules on top because visibility and a physically clear shot are
intentionally different concepts.

Only terrain in the current field of view becomes discovered. Never-seen tiles
are black on the main canvas and fogged on both minimaps; previously seen tiles
remain on the main canvas under a 50%-opaque black overlay, visibly lighter than
unexplored tiles, and remain on the minimaps. The overlay color is defined in
`src/fov.js` and applied by the terrain renderer in `index.html`. Enemies,
ground items, damage effects, inspection tooltips, and enemy range overlays
appear only inside the current field of view, even on explored tiles.
Underground click-to-move paths can use only discovered tiles. Enemy movement
and combat mechanics are unchanged; this feature controls the player's
information.

The existing per-level discovery grids are saved and loaded as before. A
cached field of view is recalculated when the player moves or the active map
changes, rather than on every animation frame. This module uses no random
numbers, so replay RNG consumption stays unchanged. The approach follows the
wall-aware field-of-view concept in rot.js, implemented locally without a
runtime dependency.

The full-map overlay has up/down controls for browsing the surface and each
underground map whose discovery grid contains at least one revealed tile. The
zoom controls sit on the left of a single toolbar, with the compact level label
and up/down controls on the right. Generic z:-2 caves and the separate Crypt
Level 2 have distinct entries, despite sharing a depth. Historical views paint
only their saved discovered tiles; undiscovered terrain stays fogged. The
full-map player marker pulses only on the currently occupied map. The full-map
canvas maintains its intrinsic aspect ratio even when viewport height constrains
the overlay, so the marker stays round. Browsing does not change the active game
map, field of view, side minimap, save state, or replay RNG. Reopening the map
starts on the current level at the character's position. While switching between
explored levels in the open map, the zoom and map-center coordinates stay
unchanged, allowing direct comparison of the same location across floors. An
unexplored area on the selected floor remains fogged even if the same
coordinates were explored on another floor. Only explicit zoom/pan controls
change the shared map viewport while browsing. Discovered Dwarven Ruins lift
platforms and Dwarven Mines haulage-cage endpoints have bright-green,
dark-outlined **4×4-pixel squares at base zoom**, matching stairs markers, on
both the nearby minimap and the full map (including previously explored floors).
The squares identify shortcuts whether locked or unlocked, but never reveal an
undiscovered location. The intermediate mine rope shaft receives no marker.
Markers derive from saved shortcut endpoints and discovery grids, without
additional game state or replay RNG. On the surface, a discovered sand tile that
has been dug shows its darker excavated appearance on both minimaps and the full
map, matching the main canvas. This uses the already persisted `dugSandTiles`
state; digging updates the active map immediately without revealing any
undiscovered tiles. The active minimap cache also checks the map and
discovery-grid identities, because generic and Crypt z:-2 maps can have the same
depth and cave index.

The desktop side minimap follows the player by default. Dragging pans the
active floor within map bounds. The **recenter/follow** button or changing floors
resumes following. Clicking a destination uses the full map's auto-path rules
for known terrain. The backpack button opens inventory.

The hidden desktop side minimap is not repainted on mobile. Its dirty flag and
player coordinates remain pending until it is visible again; opening the world
map still renders independently. Idle surface terrain animation uses clipped
damage regions around animated tiles, redrawing overlapping terrain and all
upper layers in their normal order without a persistent scene cache. Water
cycles its eight frames at **220 ms per frame** (previously 110 ms), giving a
slower surface ripple; other animated terrain keeps its configured cadence.
Underground views and unsettled cameras retain full rendering. Movement,
effects, visibility changes and zoom continue through the full renderer with a
shared frame timestamp.

At the end of a movement animation, buffered movement/automatic-path processing
is scheduled as a timer task after the animation frame, rather than running the
next world simulation inside that frame. The camera input lock remains held
until that task executes, and stopping the camera cancels the task. Scripted
tests must wait for this lock to clear: awaiting `tryMove()` alone does not
await animation or a buffered turn.

Therefore:

> Existing map data does not imply that the player has discovered that location.

---

# 69. UI Controls

Left-click an adjacent monster with a melee weapon or bare fists to auto-fight.
For a distant creature, the click starts an approach that ends beside it. On
touch screens, inspect the enemy and tap the sword in its inspection panel.
The button approaches distant targets and starts auto-fight on adjacent targets.
The sword changes to a stop icon during auto-fight. An unavailable action is
dimmed, with the reason in its accessible label.
The game outlines the selected enemy in tile and ASCII views. Click it again,
press Escape or tap the stop icon in the mobile inspection panel to end the sequence. A movement input ends
auto-fight and performs that move or bump attack after any committed exchange.
Clicking or tapping the floor during the exchange can queue normal movement after the current
presentation. A bow click still shoots. Closing or changing sessions does not
carry over an active auto-fight.

Clicking or tapping the speaker icon opens the audio controls below it.
The panel contains the soundtrack volume slider and the master mute button.
Click outside the panel, press Escape, or use the speaker icon again to close
it. Sound starts enabled and music volume starts at 12%. The browser remembers
both settings across sessions independently of saves and replays. Muting
stops active effects, clears queued effects, pauses music and costs no turn.

Background music begins after the first user interaction and plays complete
tracks at low volume, starting the next track immediately when one ends.
At Z ≥ 0, including the tower, the overworld soundtrack switches playlists
at sunset and after the 20-turn dawn transition, according to the world clock.
Night music continues throughout dawn. At Z < 0, including the crypt, the
underworld playlist plays at any time of day. Exploration Theme
is shared by the overworld night and underworld playlists. A playlist change
stops the outgoing track immediately. Each playlist remembers its place in
the shuffle, and an interrupted track starts from the beginning on return.
Each playlist shuffles on page load and after each round, attempting every
track once per round and avoiding immediate repeats between rounds.
Music pauses when muted, in a hidden tab or during replay and resumes when
permitted. One track from each playlist and the loot cues are precached.
The service worker fetches and caches the remaining tracks on demand and
supports partial media requests. Each playlist lists the asset filenames
explicitly.
Unavailable tracks are skipped within the current playlist. After a
playlist-length streak of failures, that playlist waits two minutes before
retrying. Music is presentation only and never affects the turn counter, game
RNG or save data.
A discreet link in the bottom-left corner of the character creation panel
opens the audio credits in `CREDITS.md`. The journey and local recovery
buttons are aligned to the right of the footer, wrapping on narrow screens.

Wide, fine-pointer desktop layouts use a UI font scale of **1.1**; narrow
or touch layouts retain **1.0**.

The XP bar fills with white on both desktop and touch layouts and shows progress
toward the next level without a numeric XP label. Enemy inspection displays
rounded ATK, DEF and SPD, and the terrain DEF change compares rounded defense
with and without terrain (excluding unrelated status changes from the terrain
bonus). The character statistics show steps alongside elapsed turns and list how
many of the four world edges have been discovered, with their compass
directions. Reached directions appear as uppercase initials (`N`, `S`, `E`,
`W`). Touch layouts retain their previous compact XP bar and steps row and omit
the world-edge row. These are display-only changes; the underlying XP, turn and
edge-reward rules are unchanged.

### Active player statuses

Compact badges sit inside the bottom-left of the actual tile canvas in both tile
and ASCII modes, rather than merely using the outer desktop stage bounds. Their
layout follows the canvas's live displayed rectangle during viewport resizing,
even before the camera-size calculation settles, so they never drift into the
surrounding overlay area. Only active effects appear; the strip disappears when
empty. Backgrounds are 70% opaque (90% when hovered, focused, or inspected);
text and icons remain fully opaque. Badges wrap upward on narrow screens without
resizing the canvas. Hover, keyboard focus, or tap reveals details above the
row. Tap again, tap outside, or press Escape to dismiss. Inspecting a badge does
not spend a turn.

| Effect | Counter |
|---|---|
| Freezing | `hit in Nt`: cold turns until the next damage tick, calculated as the configured damage interval minus the current cold counter. This is not an expiry timer. |
| Temporary ATK / DEF / SPD penalty | Remaining turns; penalties with the same stat and expiry share a badge showing their combined amount. Different expiries stay separate. No artifact identity is revealed. |
| Berry regeneration | Remaining duration, including duration added by further berries. |
| Invisibility | Remaining duration; god-mode invisibility shows `∞` while enabled. |
| Speed potion | Remaining duration. |
| Root | Remaining turns: walking blocked, melee/item use allowed. |
| Petrifying Gaze | Remaining turns: −3 SPD / −3 GRACE. |
| Mummy Curse | Remaining turns: −2 ATK. |
| Cabalist curse | Displayed as `Cursed` with the `cabalist-curse` id; no countdown. Shown only while standing in the crimson ritual square: effective ATK −90%. Its tooltip distinguishes it from Mummy Curse. |
| Confusion | 40% redirect on move or melee. Ends if the source Banshee dies. |
| Drunk | Remaining turns and the current mode: unsteady walking, or +2 ATK and −15 percentage points hit chance. |
| Drowning | Condition only, no countdown. Active while consecutive deep-water time exceeds the learned safe limit; each movement/wait costs 5% max HP, minimum 1. |

Instant healing and permanent racial traits do not create timed badges. The UI
reads the existing resolved gameplay counters, so activation actions and all
other turn costs retain their current behavior. Save loading and replay redraw
these same counters; no additional persistent state or RNG calls are introduced.

Current desktop controls include:

| Key | Action                                                         |
|---|----------------------------------------------------------------|
| WASD | Move                                                           |
| Q/E/Z/C | Diagonal movement                                              |
| Arrow keys | Pan the game camera; move the aim when targeting a spell |
| Click the player | Report current X/Y/Z, public equipment names and active effects. Report hunger without food regeneration and weakness below 25% HP. |
| Space | Inspect / interact                                             |
| F | Forage / search / special pickup / dig (in sand with a shovel) |
| T | Wait                                                           |
| Tab | Toggle inventory, or close the trade panel when trading |
| 1 | Equip best melee weapon and best shield if one-handed |
| 2 | Equip best ranged weapon |
| M | Map                                                            |
| K | Save                                                           |
| L | Load                                                           |
| Escape | Close overlays or recenter the game camera |
| Control | Show enemy ranges                                              |
| Caps Lock | Lock enemy ranges                                              |
| + / - (including numpad) | Increase / decrease game tile size               |
| Mouse wheel over game canvas | Increase / decrease game tile size           |
| G | Toggle god mode on or off                                       |

Camera browsing is limited to previously discovered terrain on the current
floor. Live actors and effects stay within the ordinary player-centred view;
the camera cannot extend perception, consume turns, discover tiles or affect
replays. Movement, a gameplay action or opening a major overlay restores the
normal camera. Clicking a reachable, unoccupied tile while browsing returns
the camera to the player and starts auto-travel along a known route, using
the same rules as world-map travel. Invalid destinations leave the view
unchanged; browsing clicks never initiate direct attacks or interactions.
Arrow keys retain their targeting function when aiming a spell.

Tile size starts at **48** canvas pixels on desktop and **56** on coarse-pointer
mobile devices (two additional zoom steps). It changes in four-pixel steps from
20 to 96. Wide layouts whose primary pointer is not coarse use the desktop
overlay layout; this includes keyboard/headless contexts that report no primary
pointer, while coarse-pointer/touch layouts remain on the mobile rules. Desktop
`#root` has no outer padding and the stage fills the entire browser viewport,
including the area behind the top HUD. The HUD is a fixed overlay centered at
the top and does not reserve camera height. Wide desktop layouts keep the HUD on
one row; narrow-window/mobile rules may wrap it. HUD presentation never resizes
the map. The full-viewport desktop stage deliberately avoids creating a separate
stacking context so modal overlays inside it can still cover gameplay-side
overlays such as the minimap, keyboard hints and message log. Map tiles remain
square, unscaled canvas pixels: if the available width or height is not an exact
multiple of the tile size, the camera renders one extra edge column/row and the
stage symmetrically clips the sub-tile excess. This avoids grey side/bottom
gutters without distorting terrain; at most part of one tile is clipped at each
pair of opposite edges. Canvas HUD elements that hug an edge, including the
underground `Z` depth badge, are positioned against the **visible** canvas
bounds rather than the oversized render buffer so this deliberate clipping
cannot trim them after resize or zoom. A cramped window caps the effective tile
size so at least seven columns fit; desktop otherwise has no 50-tile camera cap,
so wide and tall monitors expose additional map instead of leaving unused space.
On the surface, the camera leaves a full tile of visible space beyond each world
edge, including at corners and zoom levels that clip the canvas. A bronze-trimmed
stone frame marks the last playable tile in both tile and ASCII modes. At the
world edge, the frame meets the viewport edge when the map fills that axis.

The right-side minimap and keyboard hints are fixed overlays and never reserve
canvas width. Expanding or collapsing either panel therefore does not resize the
camera or make the map jump. Coarse-pointer layouts retain the 16-column
baseline scaling and 7–50-column bounds, while the existing vertical drag still
controls visible rows. Pointer hit testing uses the canvas's actual
displayed-to-buffer ratio. Zoom is presentation-only: it does not change world
coordinates, gameplay RNG, save data, or the separate world-map zoom. Narrow
fine-pointer windows scale their canvas to the stage width too, preventing
horizontal cropping without switching to touch controls. Both panels remember
their expanded/collapsed preferences in browser-local storage across page loads
and character playthroughs, independently of the game save and replay. If
storage is unavailable, both default to expanded. Rasterized terrain and item
image caches are rebuilt when tile size changes.

Wheel zoom listens only on the game canvas: scrolling over the message log,
inventory, trade panels, or other scrollable content keeps its usual behavior.
The separate full-map wheel zoom still applies when the map is open. Ctrl/Meta
wheel remains available for browser zoom. Small trackpad deltas accumulate
before each tile-size step. Desktop inspection tooltips remain overlays above
the canvas and side panels; near the right or top edge they flip/clamp back into
the visible canvas instead of being clipped by the browser edge.

On desktop the message log floats as a narrow panel along the lower-left side of
the canvas rather than consuming camera height. It keeps its original 40 px
bottom inset relative to the stage instead of shifting in response to
active-status badges. Very tall status strips may therefore overlap the log. Its
panel background is lightly transparent so terrain remains perceptible beneath
it, with brighter informational text and gentler fading of older messages. The
log remains scrollable and continues to intercept pointer/wheel input normally.
The desktop inventory backdrop sits below the message log, so messages stay
at normal brightness and can be scrolled while the inventory is open.
A top-right resize grip lets the player change both width and height without
resizing the game camera; the grip is inset from the native vertical scrollbar
so the scrollbar cannot cover its visible or clickable area. The default is
420×220 px; resizing is bounded to at least 300×120 px when space permits, at
most 80% of the stage width and 60% of its height, and always kept inside the
stage. The bottom anchor is preserved while resizing, so the panel grows
upward/rightward without moving its resting position. The resize is
presentation-only and is not saved or replayed. The newest entry stays fully
bright, the second- and third-newest use slightly lower brightness, and older
history is further dimmed and mildly desaturated. Loot messages use white as
their base text color; when the looted object has an item tier, the item name
uses the same tier color as inventory/equipment UI. Mobile keeps its existing
separate log layout and safe-area behavior. Touch/narrow safe-area measurements
are applied after layout settles and only when their measured dimensions change,
so HUD/log resizing cannot feed back into the same resize-observer cycle.

---

Desktop layouts with a mouse or other fine pointer use a brown scrollbar thumb
and dark brown track, including devices that also support touch. Narrow touch
layouts keep native scrollbar styling. The treasure map renders its terrain in
sepia while retaining the red treasure X, with no effect on world or discovery
state.

# 70. Mobile

Touch controls reuse the same gameplay functions as keyboard controls. Enemy
inspection separates SPD and hit chance with a centered dot on mobile; desktop
retains its existing line break. The inspection prompt and touch controls are
hidden while a modal overlay is open. The Bestiary keeps its own full-screen
scrolling list and close control on touch layouts. The backpack opens the
inventory, the magnifier runs the normal inspect action (including village
huts), and the hand button uses the normal forage/loot action on a short tap
or toggles Auto-Forage (§48) on a long press. A long press does not also perform
a manual search. The hand icon is dimmed when no ordinary forage, search,
dig, pickup or nearby station action is available. An unsearched corpse
or forest tile is eligible regardless of its hidden reward. The dimming
never reveals puzzle solutions and does not disable taps or long presses.
Touch controls suppress duplicate clicks after a touch.

Mobile supports:

- 8-direction movement
- inspect
- forage
- inventory
- map
- map dragging
- map zooming
- pinch zoom
- two-finger pinch on the game canvas to change tile size (20–96 canvas pixels)

The game-canvas pinch uses the starting finger distance and snaps to the same
four-pixel tile steps as `+`/`-`. Pinching out enlarges tiles; pinching in
shrinks them. Lifting either finger suppresses a tap or one-finger row resize
until the gesture ends. The full-map pinch continues to zoom the map only.

The intent is to keep mobile gameplay rules equivalent to desktop rules. Walking
uses an uncapped `requestAnimationFrame` loop for a 140 ms camera pan. The
renderer redraws the viewport each frame, including terrain, items, and
creatures. Occupied tree-canopy overlays now consider only entities near the
visible viewport; offscreen entities cannot contribute to the current frame.
Ground creatures remain behind the canopy; flying enemies and their status
markers are drawn after it and remain visible above trees. This reduces
per-frame world scans without changing visibility or turn timing. Each render
uses temporary lists of entities on the active level and nearby scenery/items,
preserving their existing draw order. Moving actors remain eligible even when
their destination lies offscreen; warning overlays use all active telegraphs,
including those cast from outside the viewport. Mining artwork uses a
frame-local coordinate lookup for excavations and reuses the active-level
ground and scenery lists for light sources. Main and remote views rebuild
their own lookups, so movement, pickups, excavations, floor transitions and
loads cannot leave stale graphics. These are presentation-only structures,
never used to resolve gameplay or replay actions.

On touch devices, canvas sprites have priority during loading. UI-only
portraits and backgrounds are fetched for offline caching without retaining
decoded copies in the game's image cache. Optional background loading uses
fewer concurrent workers. Scaled, cropped, outlined and monochrome sprite
canvases share a mobile cache budget (8 MiB of nominal RGBA pixels, at most
384 entries); eviction between frames releases their backing stores. The
separate terrain-blend caches remain bounded, and zoom changes explicitly
release the obsolete raster caches. Terrain blending keeps the same visual
result without per-pixel temporary arrays.

If the game canvas loses its rendering context, the game discards transient
movement/attack presentation and queued automatic travel, releases generated
graphics buffers and suspends game input until the browser restores the
canvas. Saving and loading remain available through the HUD. An already
started game action can finish once; no turns are repeated or skipped by
recovery. Restoration redraws the current state with fresh raster caches;
these graphics-only flags and caches are not serialized or included in
replays. The crash report includes estimated decoded-image and raster-cache
sizes (not actual GPU memory). Frame pacing and resource usage on a specific
phone still require device measurements.

There is currently no mobile button for waiting (skipping the turn).

---

# 71. Debug Mode

`G` requests activation of a developer/debug mode. In live play, enabling it
first opens a confirmation explaining that the current character will be
**permanently disqualified from Highscores**, even after disabling God Mode,
refreshing, or loading a save from before its activation. Cancelling does not
change the world, character, leaderboard eligibility, replay actions, turns, or
RNG. Acceptance disqualifies the character before applying the debug buffs.
Recorded God Mode actions are replayed without a confirmation or browser-ledger
writes. Disabling an active God Mode needs no confirmation and cannot undo the
exclusion. Once enabled, God Mode makes the player invisible. Pressing `G` again
turns god mode and its invisibility off, restoring normal movement restrictions
and drowning. Disabling God Mode lowers the player's base ATK from 50 to **5**;
other granted stats and gold remain. Activating God Mode sets the character's
gold to **5000g**, along with its normal debug stat grants. Activation clears
all player cooldowns,
including Soul Vessel powers, Last Stand, and Sacred Aegis. Other readiness
conditions, such as Time Shift's Temporal Debt, still apply. Granted stats/gold
remain. God Mode shows a visual reveal overlay for all generated floors, including maps not yet visited,
and allows debug map navigation on that overlay. Like underground terrain,
outdoor terrain outside the current field of view stays shaded whether or not
it has been discovered. God Mode preserves the current field of view and
leaves the underlying discovery grids intact. Real movement still discovers
terrain with the ordinary rules, so exploration-dependent powers remain
testable. Disabling God Mode hides the overlay and restores ordinary fog without
forgetting any genuinely explored terrain. Toggling the overlay consumes no turn
or RNG and its state is saved and replayed. God Mode temporarily permits
reading tracks without teaching the Old Hunter's **Tracking** skill. Turning
it off preserves only genuinely learned Tracking. If the character does not
already carry a Pickaxe, enabling God Mode grants one; toggling God Mode
off does not remove it, and enabling it again never duplicates it. These
effects persist in saves/replay. The first accepted activation per character
adds identified test artifacts to Merchant stock: one
representative for each eligible power in each category (melee weapon, bow,
shield, armor, trinket), using the ordinary domain and weapon-type restrictions.
The first eligible base in catalog order is used. These are ability-only
specimens, without random bonuses or ordinary curses; intrinsic curses remain
active, and instance-specific rolls use a fixed midpoint for testing. Debug
trinkets use the lowest natural effect tier and its base price. They use
ordinary identified artifact pricing. The assortment does not advance gameplay
RNG, and toggling God Mode or loading a save does not replenish purchased items.
Test stock and dropped test artifacts are removed when permadeath replaces the
character in the same world; test gear is not inherited through the previous
character's remains. The granted flag, item identities and remaining stock
persist through save and replay. Activating God Mode in live play automatically
collapses keyboard hints and remembers that panel preference for future
playthroughs. Turning God Mode off does not reopen hints; the player can expand
them manually at any time. Replay playback never changes the browser's stored
panel preferences. It also permits artifact identification without a Scroll of
Identification, while preserving the ordinary identification turn and saved item
state. Holding the key does not trigger repeated toggles. The key press is a
replay action; older recordings that toggled only god-mode invisibility still
replay with their original behavior. The visibility flag is saved; older god
mode saves load with invisibility on.

While God Mode is active, hidden **Page Down / Page Up** controls instantly
move to the next generated lower / higher z level without a turn or RNG roll,
skipping non-playable depths. For example, Page Down on the surface goes from
z:0 to z:-1. The player retains the exact same x/y coordinates, even inside
solid rock, and can walk out through it using God Mode movement. Returning to
the surface retains the world's current terrain, including changes made while
generating landmarks and by subsequent gameplay. Debug travel
uses the generic depth chain, not the separate crypt map; pending warnings
on the departed level are canceled. The action is recorded for replay, but
does not appear in the in-game control hints.

It:

- reveals generated maps
- sets HP to 500
- sets base ATK to 50
- sets base DEF to 50
- sets base SPD to 50
- sets MF to 25
- sets gold to 500

This is a development feature, not normal gameplay.

Enabling it permanently excludes this character from future Highscores
submissions, even after disabling it or loading an earlier save on the same
browser. Existing legitimate milestones remain. The exclusion is saved and
replayed; playback never modifies the browser's live exclusion ledger.

---

# 72. Important Architectural Rules

## Rule A - Stats are derived

Do not casually bake race/equipment/artifact bonuses into base stats.

The current architecture distinguishes base stats from derived bonuses.

## Rule B - Race perks are system hooks

Race behavior is consumed by dedicated systems such as:

```text
raceBonus()
raceHas()
consumablePower()
xpMultiplier()
raceGrace()
effectiveAggroRange()
tickRaceRegen()
```

Future races should ideally use the same architecture.

## Rule C - RNG is gameplay state

Random gameplay should use the existing RNG architecture and preserve its
save/load behavior.

## Rule D - World state persists

When a feature changes the world, determine whether the change must survive
save/load.

## Rule E - Death behavior is explicit

Normal death remains a Temple recovery. Optional Permadeath deliberately changes
the model: the world persists while the character is replaced and leaves a
recoverable body.

## Rule F - Mysteries are stateful

Mysteries often progress through actual interactions and world state rather than
being disconnected lore.

---

# 73. Features Explicitly NOT Current

Do not infer a general system from a specific implemented mechanic:

- unrestricted tunneling (Mining excavates only generated weak mine walls,
  mineral deposits and overworld boulders; ordinary cave and Fort walls remain
  solid)
- skill tree (combat and Mining proficiency improve through use; Tracking and
  Swimming are learned individually, with no tree)
- generic cross-NPC quest framework (the Old Hunter and Fisherman Hermit have
  NPC-specific quests)
- generic wound system (wounded enemies can flee, but there is no general
  persistent-wound system; slashing-weapon bleeding in section 26 is a specific
  weapon-type effect)
- broken limbs
- generic burning
- monster-vs-monster combat
- general rest/sleep system
- New Game+
- meta progression
- multiplayer
- general status-effect framework (specific effects have separate counters and
  UI badges; see section 69)
- general hunger/thirst survival system (berries, fish, mushrooms and herbs are
  consumables)

Poison, enemy abilities, player critical hits, blunt-weapon stun,
slashing-weapon bleeding, and the strongest-kill achievement are current; see
sections 20, 26, 28, 4 and 84. Design notes/TODOs are **not implementation**.

---

# 74. Planned / Unimplemented Feature Pool

Ideas not implemented as general systems or named locations include:

### Survival

- eating or cooking meat (raw meat drops are available; see section 43)
- cold protection
- a general hunger/thirst system
- a general rest/sleep system

### Combat

- general persistent wounds beyond weapon-type bleeding
- broken limbs
- burning
- dispel

### World

- monster-vs-monster encounters
- sounds

### Progression

- skill tree
- general cross-NPC quest framework

### Equipment

- blacksmith
- player-applied enchantment

### Exploration

- pyramids
- shipwrecks
- observatories
- witch huts
- player-placed custom map markers

### UX

- improved path visualization
- unidentified consumables

Already implemented, not planned: freezing (§12, §69); poison, summoning and
knockback (§20); weapon-type stun and bleeding (§26); traps and Dwarven Ruins
(§13); expanded wandering (§22); quests (§50–51); special cave scenarios (§15);
volcanoes (§9–10); achievements (§4, §84); Bestiary (§4); monster victory
progression (§31); berries and foraging (§47–48); and mobile controls (§70).
These are NPC- or feature-specific where the corresponding general system
remains absent.

---

# 75. Current Feature Inventory

## Implemented

**Character and progression**

- [x] Character naming
- [x] 10 races and race perks
- [x] Leveling, XP, HP, ATK, DEF, SPD, GRACE and Magic Find
- [x] Learned Tracking and Swimming; strongest-kill achievement
- [x] Normal death recovery, permadeath and persistent corpse loot

**Movement, world and exploration**

- [x] 8-direction movement, auto-pathing and swimming/drowning
- [x] Procedural surface; selectable XS–XXL world size (260×260 L default)
- [x] Terrain effects, rivers, volcanoes and lava, snow/freezing, taiga and
  Ancient Forest
- [x] Temple, village, cemetery, Black Pillar and Big Bell
- [x] Surface caves, deeper caves, crypt, mausoleum and ordinary cave scenarios
- [x] Dwarven Fort (D0) and Dwarven Ruins (D1–D5): stairs, doors,
  locks and keys, progression gates, shortcut lift, traps, encounters,
  rooms and vaults
- [x] Foraging, sand digging, buried treasure and Scarab encounters
- [x] Fog/discovery and beast-trail Tracking

**Enemies and combat**

- [x] Enemy roster, stats, prefixes, equipment, AI, aggro, pathfinding
  and home/roam/far wandering
- [x] Combat, misses, mitigation, armor glancing, player and enemy critical
  hits, weapon timing and extra attacks
- [x] Flying, evasion, ethereal, true sight, death shield and gang power
- [x] Wounded fleeing, Thief, Enrage, critical knockback, charge and pull
- [x] Summoning, lifesteal, poison and ranged shooter variants
- [x] Alarmed, rare monster flight, Carrion Instinct and sleeping Wyverns
- [x] Troll regeneration and enemy victory levels after normal-mode kills

**Items, NPCs and mysteries**

- [x] Loot, chests, equipment modifiers, artifacts, identification and curses
- [x] Consumables, wands, regeneration, speed and invisibility
- [x] Old Hunter quests, rare hunt, beast trails and Echo-Blight Horn
- [x] Fisherman Hermit/Empty Nets quest and Swimming lesson
- [x] Gravedigger, Drunk, Merchant/trading, Herbalist/services and Ancient Lich
- [x] Tombstones, Bell mystery, Black Pillar and Dwarven Fort mysteries

**Persistence, records and interface**

- [x] Save/load, persistent RNG, replay and Cursed world traits
- [x] Online Graveyard (optional), Bestiary and strongest-kill record
- [x] Desktop controls, active-status badges, mobile controls and character
  sheet
- [x] Developer mode

## Known gaps / unverified

At the Dwarven Ruins traps batch 5 (save schema 35), movement, blocking,
kill credit, save/replay, seeded generation and safe routes across 3–5 floors
were checked in Node with mocked DOM/canvas. No smoke-spec tests were added;
browser/Cypress visual checks were not executed in that batch. This is a
historical test-status note, not a claim about the current release.

---

# 76. Feature-Conflict Checklist

Before implementing a new feature, answer:

### Does it consume a turn?

If yes, define exactly when the turn is consumed and what systems tick
afterward.

### Does it modify a stat?

Define whether it modifies:

- base stat
- derived stat
- temporary modifier
- equipment
- artifact
- curse
- race
- terrain

### Does it persist?

If yes, evaluate:

- save serialization
- loading
- save version
- compatibility
- derived state

### Does it use RNG?

Use the existing seeded RNG.

### Does it work underground?

Explicitly define behavior on:

```text
surface
z:-1
z:-2
z:-3
```

### Does it interact with death?

Define whether its state:

- survives death
- resets
- drops
- disappears
- remains in the world

### Does it interact with invisibility?

Current invisibility suppresses normal enemy pursuit/attacks, but an
invisible player's attack can provoke one immediate reaction (section 47).

### Does it interact with the Temple?

The Temple currently:

- heals
- protects the player
- causes nearby enemies to flee
- is the death destination

### Does it interact with races?

At minimum consider:

- Merling
- Elf
- Halfling
- Troll
- Wyrdling

### Does it interact with artifacts?

Remember that artifacts can be:

- unidentified
- identified
- cursed
- passive
- equipment

Do not assume all artifacts occupy an equipment slot.

---

# 77. Canonical Gameplay Loop

The current game can be summarized as:

```text
Create character
    ↓
Choose race
    ↓
Awaken at Temple
    ↓
Explore generated world
    ↓
Fight / avoid enemies
    ↓
Find equipment and consumables
    ↓
Gain XP and level
    ↓
Explore caves
    ↓
Descend deeper
    ↓
Discover special locations
    ↓
Investigate mysteries
    ↓
Acquire increasingly useful gear/artifacts
    ↓
Return to Temple when desired
    ↓
Die → return to Temple
```

The current identity is therefore closer to:

> **exploration + risk management + equipment + mysteries**

than:

> **fight → loot → boss → reset run**

---

# 78. Design Principles Evident in the Current Implementation

## Speed matters

SPD affects:

- miss chance
- hit chance
- escape chance

## Position matters

Terrain, aggro, pathfinding, and Temple behavior all make positioning important.

## Preparation matters

The player can solve dangerous situations through:

- equipment
- speed
- invisibility
- teleportation
- exploration
- choosing where to fight

## The world contains secrets

Information is delivered through:

- NPC dialogue
- landmarks
- environmental objects
- artifact lore
- tombstones
- world positioning
- chained interactions

## Death is punishment, not reset

The same character continues after death.

---

# 79. Digging

Digging is performed with `tryDig()`. The forage key (`F`) automatically calls
the digging action when the player has a shovel and is standing on sand.

## Rules

- Digging requires a shovel.
- Pressing `F` while holding a shovel and standing on a `sand` tile
  automatically digs.
- Pressing `F` on any non-sand tile does not dig; it uses the normal
  forage/search/special-pickup behavior instead.
- The player can dig only while standing on a `sand` tile.
- Attempting to dig on any other tile logs:
  ```text
  You can only dig in sand.
  ```
- The tile is recorded in `dugSandTiles` and immediately redrawn so its hole
  becomes visible in tile-image mode (or its darker background in ASCII mode),
  including both minimaps and the full map once that tile is discovered.
- Digging the same treasure-map location does not create another casket if the
  casket is already present in the player's inventory or on the current level.
- The treasure-map location takes priority over the normal digging loot table.
- A world-generated `buriedgear` or `buriedartifact` object takes priority over
  the normal digging loot table but not over the treasure-map location. It
  remains completely hidden until that sand tile is dug.
- Ordinary digging also has an independent **0.5% chance** to reveal a Potato
  before the normal 1–100 loot roll, without changing treasure or buried-gear
  priority.

## Treasure-map reward

<details>
  <summary>Treasure-map reward</summary>

When the player digs at the treasure map's marked X:

- An `Old Rotten Casket` is added directly to the player's inventory.
- The casket is not placed on the ground.
- The treasure-map completion state is set, removing the Gravedigger NPC and
  updating his grave's description; the grave itself remains present.
- The following message is logged:
  ```text
  Your shovel strikes something hard. Beneath the sand lies an old rotten casket.
  ```

</details>

## Normal digging loot

<details>
  <summary>Normal digging loot</summary>

If the dig is not at the treasure-map location, a roll from 1 to 100 determines
the result:

| Roll | Result |
|---|---|
| 1–5 | Find a stone |
| 6–8 | Find 1 gold coin |
| 9 | Find Amber |
| 10 | Find a Seashell |
| 11 | Find a rusted fork |
| 12 | Find a pair of old, worn boots, which are discarded |
| 13 | Find a bone |
| 14 | Find a broken shovel handle |
| 15–16 | A Scarab emerges beside the player, if a valid adjacent tile is available |
| 17 | Find a silver spoon; flavor message only |
| 18 | 50% chance to find one Flint Stone; otherwise nothing |
| 19–100 | Find nothing |

</details>

Amber (worth 20g) and Seashell (worth 10g) are stackable inventory items.
The silver spoon has a **1%** chance on an ordinary dig and logs “You dig up a
silver spoon. Someone threw away a good spoon.” It is never an inventory item.
Flint has a **0.5%** chance in the ordinary loot table; empty digs have an
82.5% chance (before accounting for the independent Potato roll). A single
200-outcome roll preserves all other loot probabilities and does not add RNG
calls or change guaranteed buried finds or turn costs.

## Scarab spawning

The ordinary Scarab result is part of the standard digging loot
roll (**2% chance**) and uses the following normal spawning rules.

On the Scarab result:

- The game searches the eight adjacent tiles.
- The destination must be walkable.
- The destination must not contain a living enemy on the current level.
- The destination cannot be the player's current tile.
- The Scarab is created from the `Scarab` entry in `ENEMY_TEMPLATES`.
- No fallback enemy template is used.
- The Scarab's HP, attack, defense, speed, and other properties come from that
  template.
- If no valid adjacent tile exists, no Scarab is spawned and the game logs:
  ```text
  You hear something moving beneath the sand, but nothing emerges.
  ```

Successful Scarab spawn message:

```text
Something bursts from the sand beside you - a scarab!
```

## Visual and turn effects

- Digging immediately calls `render()` so the dug-sand appearance is visible.
- The final digging action calls `render()` and `updateHud()`.
- Treasure-casket discovery also refreshes the rendered game state immediately.
- Digging consumes the normal action/turn flow of the calling interaction.

---

# 80. Status Vocabulary for Future Development

Keep feature status simple:

```text
IMPLEMENTED
PARTIAL
PLANNED
EXPERIMENTAL
BUG/SUSPICIOUS
REMOVED
```

Use these labels when future features are discussed or documented.

---

# 81. Future Feature Review Format

When adding a feature, review it against the current specification using:

```text
FEATURE: <name>

STATUS:
IMPLEMENTED / PLANNED / EXPERIMENTAL

COMPATIBILITY:
Compatible / Conflicts / Requires architecture change

AFFECTED SYSTEMS:
- ...

NEW RULES:
- ...

CURRENT RULES THAT MUST NOT CHANGE:
- ...

TURN IMPACT:
- ...

RNG IMPACT:
- ...

SAVE IMPACT:
- ...

DEATH IMPACT:
- ...

UNDERGROUND IMPACT:
- ...

RACE INTERACTIONS:
- ...

ARTIFACT/EQUIPMENT INTERACTIONS:
- ...

EDGE CASES:
- ...

IMPLEMENTATION NOTES:
- ...

DOCUMENTATION CHANGES:
- ...
```

This is the preferred way to keep future features consistent with Vagabond's
current architecture and gameplay rules.

---

# 82. Canonical Rule

When there is a conflict between:

- a TODO
- a comment
- a design idea
- a name
- an old note
- a generic roguelike expectation

and the actual implemented behavior:

> **The implemented behavior wins.**

If the implementation is ambiguous, mark the rule as **BUG/SUSPICIOUS** or
**UNKNOWN** rather than inventing an answer.

The purpose of this document is to describe **Vagabond as it exists**, not an
imagined or idealized version of the game.

---

# 83. Replay System

**Status: IMPLEMENTED**

An opt-in **Save replay** checkbox sits next to Permadeath on the race-select
screen. It is per-character: choosing it starts recording; a new character
always starts unrecorded unless the box is checked again.

## Storage

The replay payload is stored inside the normal save as:

```text
save.replay = {
  version: REPLAY_VERSION,
  initialState,
  actions: [],
  rng: [],
  idleRng: []
}
```

The recording version is independent of the game save schema and covers recorded
turn rules as well as tape structure. A recording from incompatible rules
remains in the exported JSON but cannot be played or extended; the character
snapshot can still be loaded if its save schema matches. The game notifies the
player when loading such a recording. The replay field is written for characters
with a recording, including after watching it; characters without one do not
gain an empty replay structure. RNG stack-trace diagnostics are disabled by
default (`RNG_DEBUG` in `src/replay.js`). Loading a recorded current-schema save
drops its optional `_rngCallers` diagnostics, so saving it again retains its
actions and RNG values without the debug payload. Watching a replay temporarily
rewinds the game; on completion (or desync) the live state from before playback
is restored, including its RNG state and recording. Loading a compatible
recorded save resumes appending actions to that replay. NPC save records include
`talkFreezeTurns`. This counter is deterministic gameplay state, not
presentation state: while it is positive, `npcTurn()` skips that NPC without
consuming its wandering RNG. Persisting it is required when a recorded run is
saved/loaded or when the pre-replay live snapshot is restored; otherwise
continuing the recording after a replay can append actions from a different NPC
RNG state than a full replay reconstructs.

Witch greetings, the ale offering and successful workings are recorded as
separate deterministic actions. They consume gameplay RNG only when drawing
a greeting, an enchantment domain or power, or the post-ale line; repainting
the dialogue does not draw again. Target and scroll item identities are
recorded so duplicate equipment or scrolls remain distinguishable.

The save also stores `herbalistGiftGiven`. Opening the Herbalist conversation
records the zero-turn service interaction, including the first gift, NPC
wandering freeze, and any eligible Cursed World visit. Replay reproduces these
effects without opening the visual interface.

`initialState` is captured when the run truly begins, immediately after
character creation, after the world/spawn/enemies already exist. The snapshot is
deep-cloned before recording continues. This is important because
`buildSaveObject()` contains live gameplay object references; storing those
references directly would allow later inventory/equipment/merchant/enemy changes
to mutate the supposed starting state and make playback begin from the wrong
state. Playback restores this snapshot through the normal load path rather than
using a separate replay-specific world format. The mausoleum fix added
`mausoleumHutPos` to normal saves as an additive field alongside `villageHuts`
and `cemeteryTombstones`. That change did not itself require a save-version bump
because the loader can fall back to the existing odd-name relationship when this
field is absent from current-schema data. Subsequent save versions added
per-enemy wandering state, temporary Alarmed status and the current persistent
skill/evidence fields (see section 66).

## Recorded actions

Replay records gameplay actions at their shared gameplay-function entry points,
not raw keyboard events. Current action types are:

- `move` - one requested grid movement, including movement into an enemy
  (attack), an NPC (interaction), or an otherwise non-walkable destination;
  movement with Auto-Forage enabled also carries the automatic search intent
  (see §48). Each auto-fight swing records an ordinary `move`; the active
  sequence, stop controls and presentation pacing do not enter the save or tape;
- `shoot` - a successful Short Bow firing action, recorded against one enemy ID
  and its tile at the time of firing;
- `inspect` - inspect / surroundings action;
- `forage` - normal forage/search/loot action;
- `dig` - shovel digging, including the sand+shovel `F` shortcut;
- `skipTurn` - wait action;
- `talk` - direct Old Hunter and Fisherman Hermit interaction;
- `buy` / `sell` - Merchant transactions;
- `herbalist` - mushroom purification, potion brewing, or potion purchases;
- `equip` / `unequip` - equipment changes;
- `blackKey` - Black Key equip/unequip state change;
- `openCasket` - opening the Old Rotten Casket;
- `useItem` - consumable and wand use, plus artifact or wand identification.

Inventory-dependent actions carry a stable `replayId` for the relevant item.
Array indices are retained as fallbacks for compatibility, but playback first
resolves the recorded item identity so inventory reordering from previous
actions does not silently target a different item. Replay IDs are assigned to
gameplay items and persist through saves/replays.

Wand activations reuse the spell handler's `useItem` action and add
`spellKind` with the wand kind. Wand-only damage spells use action `wandSpell`;
aimed casts add `option:{x,y}`, while the self-centered burst omits it. Playback
resolves the wand by `replayId` even while it is unidentified, so using an
unknown wand and a later scroll identification replay through the same
item-state transitions as live play.

Actions are recorded from the actual gameplay functions shared by keyboard,
mouse/canvas, and touch input. UI-only input, held modifiers, CapsLock,
save/load shortcuts, and character-name typing are not replay actions. An action
entry does not necessarily mean that a turn was consumed: for example, a blocked
movement or the wait-limit refusal can still reproduce as the same requested
action.

## RNG

The single central `rng()` is the recording/substitution point. `randInt`,
`pick`, and `chance` already route through it. While recording, every returned
RNG value is appended to `replay.rng`. While playing back, `rng()` consumes the
corresponding recorded value instead of advancing `rngState`.

The replay also stores per-action RNG boundaries (`_rngStart`/`_rngEnd`) and,
for recorded actions, optional `_rngCallers` diagnostic information. Playback
compares the number of RNG values consumed by each action with the recorded
boundary. This catches the first action whose RNG consumption has changed,
rather than allowing the sequence to drift silently until a later visible result
differs.

If playback requests an RNG value beyond the recorded array, playback stops and
reports a desynchronization. `window.lastReplayDiagnostic` contains the latest
diagnostic, including the action index, expected/actual RNG counts, relevant
actions, and actual RNG values/caller information when available. A completed
replay also reports whether it consumed exactly the recorded RNG length.

**Determinism rule:** any gameplay condition that controls whether an RNG call
happens must depend only on replayed gameplay state, not rendering/browser
state. In particular, enemy/NPC wandering and Temple fleeing use the same fixed
20-tile active-range helper (`enemyIsOnScreen`) based on Chebyshev distance from
the player, rather than the live camera viewport. NPC wandering performs this
range check **before** `chance(ENEMY_WANDER_CHANCE)`, so an NPC outside the
active range consumes no wander RNG. This keeps enemy and NPC wandering on the
same spatial rule and prevents window size, device, sidebar state, or other
viewport differences from changing RNG consumption during playback.

Old Hunter quest generation also uses the seeded RNG path (`chance()`), so its
procedural quest selection is included in the recorded RNG sequence.

Service-worker registration is disabled under Cypress so browser tests execute
current server files and network-response fixtures. Graveyard and startup
response-fixture tests also bypass browser/service-worker caches through CDP,
including workers left by earlier runs.

Cypress world-generation diagnostics record the seed, configured dimensions
and active trait names before each call to `generateNewWorld()`, including
calls that fail before a map is produced. The global support file shows each
seed in the Cypress Command Log and prints `[worldgen]` JSON lines to the
terminal/GitHub Actions job log after each test, including failed tests. Each
line identifies the spec, test and result, including layout rejection reasons
and the final exception message and stack when generation fails. Multiple
calls retain separate entries, so tests that change the seed report the seed
actually used. The notifications are test-only, consume no RNG and add no
save/replay fields.
These diagnostics do not pin seeds or retry failed generation.

The forced post-population retry scenario uses a fixed compact silhouette and
world size, isolating missing safe supply positions from portrait rasterization.
Cave ecosystem/reward assertions exclude the Tower labyrinth; mine encounter-budget
assertions distinguish ordinary corridors from separately populated hidden
nests.

Shared browser/Node rule helpers are evaluated from their original source in
the game context, not from transpiled function strings that can reference
helpers outside that context. Tests of non-debug announcements explicitly
disable the temporary trolling debug override.

E2E tests that start a world through Begin must wait for the loading overlay
to close before reading or modifying generated map state. Mechanics fixtures
use controlled terrain; procedural-generation tests check generated terrain
separately. Ruins encounter tests generate one fixed-seed world with the current
floor metadata and Mines, then restore an independent snapshot before each
case. They do not use the older general mechanics fixture as a source of
Ruins progression metadata. Rubble persistence assertions inspect the encoded
`caveMaps` used by the save format. NPC map-discovery tests settle ordinary
player-position discovery before checking whether dialogue reveals landmarks.
Performance and surface-population specs restore a fixed mechanics save after
startup assets finish loading. They exercise current pathing, rendering and
spawn rules without regenerating unrelated dungeons; pixel and animation
assertions still use the real browser renderer. Random generation failures
must not become setup failures that skip these mechanics checks.

The replay save/load E2E test starts a character through Begin and waits for
world generation to finish before arranging its deterministic Temple fixture.
It then restarts recording so the fixture is captured in `initialState`, walks
and talks to the Old Hunter, saves and loads, replays, continues the run, and
repeats the save/load and playback checks. Fixture changes made after the
recording snapshot would not be represented by the replay actions.

## Playback

The icon-only **▶** replay button (HUD, next to Save/Load) appears whenever
replay data exists for the current save. Its hover tooltip and accessible label
are **Play Replay**. Clicking it:

1. snapshots the live state and turn counters for restoration;
2. closes transient overlays and clears pathing/pending movement;
3. loads the replay's deep-cloned `initialState` through the normal load path;
4. disables recording while watching so playback cannot append new actions;
5. resets `turnCount`, `consecutiveWaitTurns`, and `oldHunterQuestSerial` to
   their run-start values;
6. executes the recorded actions in order through the normal gameplay functions;
7. restores the live state, RNG state, and recording when playback finishes or
   desynchronizes. Loading another save during playback replaces that state.

Malformed RNG boundaries before the first action abort playback with a visible
desync message and restore the live recording, as do later replay mismatches.

The current inter-action playback delay is **99 ms**. The delay is between whole
actions, not individual RNG calls: an action's movement/combat/loot and its
enemy/NPC turn happen together before the next action is scheduled.

During playback the button shows **⏸** with tooltip **Pause Replay**; when
paused it returns to **▶** with tooltip **Resume Replay**. Normal keyboard,
canvas-click, and touch gameplay input is inert while playback runs. 
Log messages appear in full immediately, including a message that 
was already typing when playback started. Loading a save still
works and cancels playback first.

A replay is therefore a deterministic re-execution of the recorded player action
stream against the recorded starting state and recorded RNG outcomes; it is not
a video recording or a sequence of pre-rendered frames.

The optional online Graveyard is never called from replay execution. The central
recording entry point checks `replayPlaying`, `replaySimulationMode`,
`replayAnimationsDisabled`, `replayActionRunning`, and
`replayCurrentActionIndex` before generating a UUID or touching storage/network.
Opening the Graveyard while replaying makes no database query. Graveyard UI
activity is not a recorded action and never draws from the gameplay RNG.

## Not implemented (by design, v1)

Export/import, sharing, thumbnails, scrubbing, fast-forward, variable speed,
frame stepping, video/screenshots, a dedicated Stop button, and restoring the
pre-replay state from the UI remain unimplemented. The pre-replay snapshot is
kept in memory for the current playback session but is not exposed as a restore
operation.

---

# 84. Online Graveyard / Records (optional)

The desktop and mobile HUDs have a 💀 button (desktop tooltip: Graveyard) opening
an in-game overlay with the 50 most recent deaths (`created_at DESC LIMIT 50`).
All, Permadeath, and Non-permadeath each use a separately limited query. A
record can be expanded for equipment/stats. Both online record views share
formatting of stats, equipment, artifacts, achievements, world details
(including the original world seed) and the recorded game version.
Identified gear and carried artifacts show their inventory stat line, including
abilities, for example `Meat Cleaver (ATK 1, GRACE 1)`; earlier records without
item stats still show their stored names. Graveyard adds the dropped item. Red
highlights permadeath; amber highlights normal deaths. The HUD button remains
reachable during character selection. Character selection keeps its panel below
the desktop HUD, while narrow-window dialogs reserve the measured HUD area above
their content. Opening/closing never consumes a game turn or changes replay/save
state. The overlay fills the viewport with one scrolling records list; its title
and X close control remain visible.

Architecture: GitHub Pages -> lazily loaded, pinned Supabase browser JS SDK
(`src/supabase.js`) -> Supabase Data API -> PostgreSQL `death_records`. There is
no backend, account, service key, build step, reward, or gameplay dependency.
Edit `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` at the top of
`src/supabase.js`. Both Graveyard and Highscores use its shared client, SDK
initialization, browser identity and offline/replay guards. Use the Project URL
and browser publishable key (or legacy anon key), **never** a
secret/service_role key. The schema, policies, indexes, validation and
pre-request rate limit are in `supabase-graveyard.sql`: paste it into the
Supabase SQL Editor of a new project. Keep the Data API enabled. No other
dashboard configuration is required for a new default project. If the project
already has a `pgrst.db_pre_request` hook, compose the checks rather than
overwrite it. The database uses a nullable JSONB `strongest_enemy_killed` column
with bounded name, species, tier, strength and stat snapshot validation. New
snapshots include `stats.maxHp` alongside the four existing integer component
stats and preserve the rounded HP-inclusive score from gameplay. Older online
rows retain their original scores and need no invented HP value. The existing
Graveyard constraint permits extra JSON fields without requiring the strength to
equal a four-stat sum. The frontend includes the snapshot in death and highscore
submissions.

For an existing database, also run
`supabase-graveyard-add-world-death-fields.sql` **before deploying this
client**. It adds nullable `dropped_item` (JSONB), `world_traits` (JSONB)
and `world_size` (text) columns; older rows continue to be readable. The
migration is supplied alongside the changed source files. New projects need
these columns in their baseline schema or must apply the same migration.

Apart from `supabase-graveyard-death-causes.sql` below, the checked-out
repository contains only the Highscores SQL files. It does not include the
Graveyard baseline or the older drowning and dungeon-traps migrations referred
to above. The dungeon-traps migration allowed `enemy`, `environment`,
`poisonous_mushroom`, `freezing`, `drowning`, `poison` and `dungeon trap`; the
deployed Graveyard already contains accepted poison deaths.

Apply `supabase-graveyard-death-causes.sql` to an existing Graveyard database
before deploying a client that submits hazard or artifact deaths. CHECK
constraints cannot be extended in place, so the migration recreates
`death_cause_check` as the deployed constraint's original expression ORed
with every cause the client can send: `enemy`, `environment`,
`poisonous_mushroom`, `freezing`, `drowning`, `poison`, `dungeon trap`, the
legacy alias `dungeon_trap`, `dwarven crusher`, `poison gas`, `blood_pact`,
`aftershock`, `fireball`, `grim bargain`, `soul link`, `rupture`, `lava` and
`ashen curse`. Every value the database already accepts therefore remains
accepted, including any value not listed here. The added causes cover wall
arrows and spikes, Dwarven Ruins hazards, poison and artifact powers. The
migration does not alter `death_position_check`, records, grants, RLS policies
or rate-limit triggers; deep-floor positions still require
`supabase-graveyard-dungeon-traps.sql` where its z-range is not applied.

Without that migration, older constraints reject `dwarven crusher`,
`poison gas` and the artifact causes with HTTP 400 even though the game shows
the correct local cause. Rejected submissions log the returned PostgREST code,
message, detail, hint and HTTP status in the browser console; no offline queue
or retry is added. The client sends the real cause and z level, and the
Graveyard displays a label for every cause listed above.

The client maps accepted `dungeon trap` records to the display label
**Dungeon trap**. The hotfix refreshes the service-worker asset cache so
clients load the corrected `src/graveyard.js` without a game version bump.

The browser's `vagabond_online_player_id` localStorage entry is a random UUID
created with `crypto.randomUUID()` (secure random-bytes UUID fallback). It is
reused on this browser, not a verified identity. If storage or secure randomness
is unavailable, submission is skipped. A fresh `death_event_id` is generated
once on every real `die()` call; `deathTransition` prevents repeat callbacks,
and the database UNIQUE constraint rejects duplicates. Each new character
gets a random ID saved with the character. A browser-local
high-water death count for that ID is reconciled when a save is loaded and
advanced on each live death. Thus loading an earlier save on the same browser
does not reuse a death number; older saves without a character ID use their
world seed, name, race, and mode as a legacy identity. This does not synchronize
counts across browsers or recover records from a cleared browser store.
Replay playback neither reads nor updates this count. Death number is
incremented before snapshot. Player stats, equipment and location are captured
before XP/max-HP penalties, backpack drops, teleport, corpse transfer, or
character reset. The `dropped_item` field is attached **after** the actual
non-permadeath item-loss roll; it contains one lost item (with its publicly
known identity, item details and stat line), or null when nothing was dropped
or on permadeath. Unidentified artifacts are displayed and uploaded with a
generic type and unknown stats, without their secret name or effects.
This changes neither the loss probability nor gameplay RNG.
The mode is read from `player.permadeath` directly; non-permadeath deaths each
produce a separate event and the same character continues; a permadeath
produces exactly one final event. Requests are fire-and-forget. New death
submissions include the saved `character_id`, matching Highscores milestones
for that character rather than the browser-wide `player_id`. Apply
`supabase-highscores-permadeath-deaths.sql` before deploying the client: it
adds this nullable Graveyard column, its narrow insert grant and a partial
index covering permadeath deaths only. Historical rows with no character ID
remain unmatchable. Graveyard's read view and other policies are unchanged.

Exact uploaded columns (apart from server-generated `id` and `created_at`):
`death_event_id`, `killed_at`, `last_position` (x/y/z, level kind, tile/biome),
`player_id`, `character_id`, `character_name`, `race` (game race ID),
`permadeath`, `level`, `cumulated_xp` (`totalXpEarned`), `death_number`,
`killer_name`, `killer_prefix`, `cause_of_death` (`enemy`, `poisonous_mushroom`,
`freezing`, `drowning` (shown as Drown), `poison` (shown as Poisoned to death),
`dungeon trap` (shown as Dungeon trap), `dungeon_trap` (legacy alias),
`dwarven crusher` (shown as Dwarven crusher), `poison gas` (shown as Poison
gas), `blood_pact` (shown as Blood pact), `aftershock` (shown as Aftershock),
`fireball` (shown as Fireball), `grim bargain` (shown as Unfulfilled bargain),
`soul link` (shown as Soul link), `rupture` (shown as Rupture), `lava` (shown
as Lava), `ashen curse` (shown as Ashen curse), or legacy/unknown `environment`),
`max_hp`, `atk`, `def`, `spd`, `grace`, `gold`, `weapon`, `armor`, `shield`
(base equipment names), `equipment` (JSONB equipped-item snapshots with
base/name, actual ATK/DEF/SPD/GRACE, speed penalty, tier, modifiers, XP bonus,
replay ID if present, artifact effect ID when present, and the
inventory-formatted `stat_line`), `artifacts` (compact JSONB artifact inventory
snapshots with their `stat_line`), `steps_taken`, `creatures_slain`,
`strongest_enemy_killed` (name, species, integer tier, rounded integer strength
and independently rounded integer ATK/DEF/SPD/GRACE/MaxHP), `turn_count` (turns
in the current page session, reset on load), `world_seed` (original seed
restored from saves), `world_size` (the selected XS–XXL preset), `world_traits`
(JSONB array of actual selected trait names and resolved additive effects, or an
empty array for normal worlds), `dropped_item` (nullable compact JSONB snapshot
of what the player lost), and `game_version` (the current release version from
`src/version.js`). `WORLD_SEED` is reassignable so loading a save restores its
original seed instead of reporting the new page load's seed. The service worker
imports that same version file as part of its cache key, alongside the
independent cache revision described in §1. Registration bypasses the HTTP cache
for service-worker imports so changes to that version file can trigger a worker
update even without editing `sw.js`. Playtime is not recorded: there is no
reliable persisted playtime counter. Neither full saves nor replay/RNG histories
are uploaded. The existing service worker precaches `src/supabase.js`,
`src/graveyard.js`, `src/onlineRecordDetails.js`, `src/version.js`, and CSS under
the current versioned cache.
The cross-origin SDK is **not** precached or required for boot, and
`navigator.onLine === false` skips SDK loading and every SELECT/INSERT. Offline
deaths are not queued or retried. SDK failures and network request timeouts
display only a generic UI state or a console warning; gameplay never waits for
them.

Freezing and poisonous mushrooms pass their actual fatal cause to `die()`; an
enemy death remains `enemy`. Older or otherwise unspecified environmental
records remain `environment` and are displayed as unknown rather than guessed
from location or inventory. Cursed artifacts currently clamp direct HP loss
to at least 1 HP: they cannot be the direct fatal cause, so there is no
`cursed_item` record and this feature does not change that gameplay rule.

RLS permits only anonymous SELECT and INSERT; there are no UPDATE/DELETE
grants or policies. SQL CHECK constraints validate game fields. A Supabase
Data API pre-request hook counts at most 20 POST `/death_records` requests per
gateway-reported source IP in each fixed UTC hour, with an atomic counter;
a trigger rejects multi-row inserts. Only an HMAC of the IP, keyed by a secret
in the unexposed `private` schema, and its hour bucket are retained; raw IPs
are never stored in application tables. Old buckets are removed on later
write requests. This hook relies on Supabase's `x-forwarded-for` forwarding:
verify your gateway overwrites/normalizes it; a client-controlled forwarded
header may weaken the per-IP quota. An IP limit also affects players sharing
a NAT. The publishable key and page Origin/Referer cannot prove a request
came from the genuine game. RLS and validation are abuse mitigation, **not
cheat protection**: clients can modify JS/stats, impersonate names or browser
IDs, forge plausible rows and modes, or send direct Data API requests.
An authoritative server would be required to verify a run. Never treat the
two death-mode populations as interchangeable in later balance analysis.
Remote text is rendered with DOM `textContent`, never interpolated into HTML.

## Online Highscores (optional)

The desktop/mobile HUD has a 🏆 button with the tooltip **Highscores**, available
during character selection as well as play. It opens a Graveyard-style dialog
with Non-permadeath and Permadeath mode buttons. Rows show rank, character/race,
level and rounded permanent strength; expanded rows show the character's stats,
equipment, artifacts, achievements, world details, version and date, without a
redundant level-up achievement label. Permadeath rows show 💀 when a matching
permadeath death is recorded; an unmarked row is not proof that the character is
still alive (including older deaths, offline deaths or failed uploads).
Non-permadeath rows never show death markers. Remote text is rendered as text,
never HTML, and long names/stat lines wrap within the scrollable list. Narrow
HUD action rows wrap to keep the trophy reachable with Replay visible.

The title, mode controls and close button remain outside the scrolling list on
desktop and mobile. Escape, X or clicking the backdrop closes it; keyboard
focus stays within the dialog and returns to the previous control on close.
Highscores and Graveyard are mutually exclusive. Opening during live play clears
queued movement and hides touch controls; it consumes no turn or RNG and blocks
live gameplay keys. Recorded replay actions continue normally if the dialog is
opened during playback, but its unavailable state makes no online query.

An unidentified artifact remains unidentified in public highscore snapshots. The
expanded equipment/artifact rows show only its generic `Unidentified <noun>`
name and `???`, never the dwarven owner's name, hidden curse or item bonuses.
Secret item fields are removed before submission; the ordinary character-level
permanent stats and ranking remain visible and use the item's real equipped
effects.

Each mode has its own top ten: permadeath and non-permadeath. Cursed and normal
worlds share their mode board. Ranking uses level first, then exact permanent
`ATK + DEF + SPD + GRACE`; exact ties prefer the earlier server receipt, then
record ID. Only display values may be rounded. Maximum HP, MF, XP and gold do
not contribute. Historical achievements remain after death.

`playerPermanentStats()` reuses the ordinary player formulas without terrain,
potions, temporary curse debuffs, frozen-water penalties or carried-item speed
effects. Permanent race/level bonuses, equipped modifiers, active artifact
ATK/DEF, shield/armor penalties, SPD's minimum of 1, and GRACE's minimum of 0
remain. Unarmed GRACE and artifact-weapon handling match the current character
stat formula. The calculation changes no state or RNG. Artifact SPD bonuses
contribute to permanent SPD and highscore ranking strength through the normal
player speed formula.

`supabase-highscores.sql` creates `highscore_records` and the read-only
`highscores_top_ten(p_permadeath)` RPC. The query selects each character's
highest-level milestone before sorting and limiting to ten. Character IDs, not
names, identify records. The separate `highscores_permadeath_top_ten()` RPC uses
the same ranking, explicitly projecting the normal RPC's public snapshot
columns before adding an `is_dead` boolean through at most ten indexed
`death_records` lookups. Only the permadeath board invokes it; normal-mode reads
use the original RPC and never query Graveyard. The death marker updates when
the board is refreshed, without polling or an additional client request. One
immutable snapshot is permitted per character and level, so a repeat cannot
replace its equipment or strength. Numeric stats retain fractions and the
database generates their summed strength.

Startup fetches both boards once without delaying boot, character creation,
loading, or world generation. Fewer than ten entries permit any new milestone;
full boards compare the character's level and exact strength with tenth place.
A failed or unfinished read leaves the cutoff unknown and permits submission.
The cached cutoff is only an optimization: other players can displace a result
before it is posted. There is no polling or automatic post-insert refresh.
Opening the dialog or switching mode fetches the currently selected board.
Late responses cannot replace another mode's list or reopen a closed dialog.
Loading, empty, offline and failed-query states are shown in the dialog.

Highscore milestones also snapshot all four combat skills (One-Handed,
Two-Handed, Shielding and Marksmanship), Swimming and Mining, plus the count
of Life Potions currently in the inventory (including stacked quantities).
These appear in the expanded public highscore details, without affecting rank.
Historical rows display a dash when these fields were not recorded. New
uploads require the `supabase-highscores-skill-details.sql` database migration
before updating the client; it preserves old milestones and the existing
permadeath death-marker lookup and does not expose raw table reads. Apply
`supabase-highscores-permadeath-repair.sql` if the death-aware RPC has an
outdated return schema. It derives the normal RPC's actual public output
columns from a temporary view, regardless of its return declaration, and
rebuilds only the death-aware wrapper. Missing skill details do not prevent
repair; they require their own migration. Verification runs in the same
transaction, preserving ranking, permissions and death lookup.

Only a live level-up triggers a submission. One XP award granting several
levels captures one deep-cloned final-level snapshot after all gains resolve.
Gear changes, XP without leveling, death, save/load, and reconnect do not send
milestones. The snapshot includes Graveyard-style equipment, artifacts, world
details, and achievements, without killer/cause/location/drop fields. Changing
characters during a pending request cannot change its captured identity/data.

`src/highscores.js` contains ranking, eligibility, submission and UI code in one
file. Both online features use the configured client and timeout from
`src/supabase.js`, which creates the client using `SUPABASE_URL` and
`SUPABASE_PUBLISHABLE_KEY`. Both share character and item snapshot construction,
public item redaction and detail rendering. Graveyard records live combat stats;
Highscores uses permanent ranking stats and includes its milestone-only fields.
Highscores reads through `client.rpc('highscores_top_ten', {p_permadeath})` and
sends milestones through `client.from('highscore_records').insert(record)`.
Offline actions skip network work; failed submissions are neither queued nor
automatically retried. Playback guards run before snapshot/storage work and
again before a pending insert. No gameplay RNG, turns or rules depend on network
timing. The shared transport and Highscores scripts are precached for offline
play. Extracting the client changes no database schema or save format.

God-mode activation is gated by an explicit live-play confirmation warning
that Highscores eligibility is permanently lost, including across rollback to
earlier saves. Declining does not record a replay action or set the exclusion
flag. Replay playback skips the prompt but applies previously accepted actions.
God-mode activation sets `highscoresDisqualified` before its stat grants. It
survives disabling god mode, death and saves. A browser-local ledger also blocks
earlier live saves of the same character, with an in-memory fallback when
storage fails. Replay applies the saved flag and recorded god-mode actions but
never reads/writes that ledger; live-snapshot restoration remains exact. New
characters start eligible. Clearing browser data, another browser or edited
saves can bypass local history: this is not authoritative cheat protection.

Install `supabase-highscores.sql` first, then
`supabase-highscores-enable-writes.sql`. The follow-up adds only Highscores
objects and permissions. A dedicated BEFORE INSERT statement trigger calls
`private.limit_highscore_writes()` once per insert statement. No Graveyard
function, table, secret, trigger, grants, or authenticator hook setting is
changed. Highscores generates and preserves its own `private.highscore_secret`
and has a separate quota of **60 committed write requests per IP per UTC hour**,
shared across both modes. Only the HMAC of the forwarded address is stored. The
same gateway/header trust and shared-NAT limitations as Graveyard apply.
Counters are transactional: failed or rejected inserts roll back their
increments. The trigger also applies to administrative inserts, which need
request headers.

An earlier draft extended the Graveyard hook. If already applied, run the
optional `supabase-highscores-restore-graveyard.sql` repair before the corrected
write migration. It restores the exact original function supplied for this
project without deleting records/counters. Both scripts detect the earlier
draft to prevent accidental repairs or double counting. Fresh installations
skip the repair entirely.

Browser roles can insert only the snapshot payload columns. IDs and timestamps
remain server-generated; strength is calculated by the database. Direct table
reads, updates and deletes remain denied; reads use the bounded RPC. Duplicate
milestones and multi-row submissions remain rejected. The follow-up is safe to
reapply without clearing counters, checks the foundation and pgcrypto, and
reloads the API schema. No game/save-format change is required. See
`HIGHSCORES_SETUP.md` for installation and database verification. For the
optional permadeath skull marker, apply
`supabase-highscores-permadeath-deaths.sql` after the Highscores migrations and
before deploying the changed browser client. It adds no permission to edit or
delete records and does not alter either write rate limiter. The marker is
informational: without authenticated identities, public clients can forge
Graveyard submissions using visible character IDs. The existing Highscores
migrations were tested locally; the death-marker migration has not been applied
to the live Supabase project.

---

# 85. Cursed World

## Selection

The **Cursed world** checkbox in character creation is off by default. The
Cursed world label has a brown desktop tooltip warning that the mode may be
unbalanced. On mobile-sized or touch screens, the World size selector appears
separately and the three checkboxes form separate full-width rows. The warning
appears below them only while Cursed world is checked. On desktop, World size
stays on the left and the three checkboxes are grouped on the right with
spacing between the labels. The tooltip is anchored to the Cursed world label;
each checkbox sits beside its text with a small fixed gap. With the checkbox
off, generation uses the base configuration and logs no trait line. The mobile
checkbox layout and the warning's checked/unchecked visibility are covered by
`tests/e2e/021-startup-ui.cy.js` and
`tests/e2e/022-cursed-world-options.cy.js`. After a valid name/race is
confirmed, a cursed world draws the requested number of traits before world
generation. All generation retries use the same resolved effects. Each nonempty
`flavor_text` is logged on a new line after the introductory story text, in
selected order. A trait without `flavor_text` is silent but fully active. The
flavor describes evidence in the world rather than revealing the changed
parameter.

`content/world_traits.json` is an object:

```json
{
  "traits_per_world": {"count": "random", "min": 3, "max": 6},
  "traits": [
    {
      "name": "example_trait",
      "flavor_text": "The paths seem different each morning.",
      "_note": "Attempts 8 shallow caves instead of the default 6.",
      "direction": "one_way",
      "exclusiveGroup": "example_group",
      "effects": [
        {"param": "caves.shallow.attemptedCaves", "type": "additive", "value": 2}
      ]
    }
  ]
}
```

This example is illustrative and is not an active trait. Every active trait has
a human-readable `_note` explaining its mechanical changes relative to the base
values in `world_generation.json`. `_note` is metadata for developers and is not
an effect or a player-facing flavor line. `count` may be an integer **3–6**, or
`"random"` to draw an integer inclusively from `min` to `max` (default **3–6**).
The chosen count is fixed for this world. Candidates are drawn without
replacement using the seeded gameplay RNG. The optional positive `weight`
defaults to `1`; `the_bell_is_guarded` uses `0.25` so it is less likely to be
drawn.

`exclusiveGroup` prevents two entries in the same group from being active
(e.g. two competing snow climates). `excludes` can name further incompatible
trait IDs. If a conflicting pair appears in the initial draw, a trait marked
`direction: "one_way"` wins against `"two_way"`, independent of draw order.
The other candidate is dropped; the selection fills the empty slot with the
next nonconflicting candidate, if available. The current 41-entry pool has
ample room to reach the configured 3–6 active traits. Group conflicts do not
make every modifier to a shared parameter exclusive: compatible traits can
stack, and their numerical effects are applied in selected order.

## Effect format and bounds

`name` is the stable ID; `effects` is an array of operations. The standard
`param` is a dot-separated path to a numeric leaf in
`content/world_generation.json`, including numeric array indices such as
`dwarvenFort.roomCountRange.1`. Only `type: "additive"` is supported for these
paths. `value` is a fixed number or a `[minimum, maximum]` range. Each ranged
effect rolls independently using the seeded game RNG, after selection.
Positive-only ranges always raise that parameter; negative-only ranges always
lower it; a range spanning zero can do either. A trait's several ranges are
**not** linked into a single warm/cold direction: they can partly cancel.
Unknown numeric paths, unsupported types, and nonfinite resolved effects fail
world generation visibly rather than silently doing nothing.

World size is *not* an effect. Cursed traits only change numeric parameters
in `content/world_generation.json`; the independent size preset is applied
when preparing the world's map dimensions. This keeps size deterministic and
prevents trait selection from silently changing the map area. Save/replay
snapshots already preserve the actual dimensions of the generated map.

Only `surface.snow.bandFraction` has a dedicated clamp (0.08–0.55). Other
probabilities and nonnegative sizes are controlled by the configured values
and their conflict groups. Do not add large offsets without checking
endpoints **and** combinations. `surface.snow.bandFraction` extends the
candidate snow band; decreasing `surface.snow.coldnessThreshold` lets more
eligible land tiles become snow; `surface.snow.edgeNoiseAmplitude` changes the
raggedness. `cold_world` uses all three. `wild_weather` now independently
rolls −0.10–+0.10 band fraction, −0.08–+0.08 threshold, and −0.15–+0.15 edge
noise amplitude. It can look nearly normal or produce contradictory cues.

## Trait families

The table groups implemented traits by their main effect. Exact numbers and
all parameter paths live in `content/world_traits.json`; the following entries
are the current behavior, not future proposals.

| Family | Traits | Behavior and notable constraints |
| --- | --- | --- |
| Climate and dryness | `cold_world`, `wild_weather`, `drought` | Snow expands near the Temple, snow parameters vary both ways, or water and forage become scarce. The two snow climates conflict; specific cold wins. |
| Cave extent | `hollow_world`, `shallow_earth`, `great_caverns`, `world_beneath_the_world` | Deep layouts enlarge; shallow passages contract with more caves and additional entrances; all caves open up; or more branches, threats and chests appear. These share a cave scale exclusion group. The guaranteed grotto/burrow pair still uses different algorithms. |
| Deep cave character | `wormways`, `halls_below`, `flooded_depths`, `fungal_bloom`, `deep_bounty` | Optional branches favor burrows or grottos, more grotto water forms, Fungus is more common, or supplies and threats increase together. Wormways and Halls Below conflict; guaranteed distinct z:-2 caves remain. |
| Forest and wildlife | `ancient_wilderness`, `eyes_in_the_trees`, `wild_frontier`, `migration_season`, `restless_wilds`, `great_migration`, `watchful_world`, `beast_kingdom` | Ancient forest/ambush/rough terrain vary; mobile enemies promote to roam/far; grouped migrants start near edges; enemy aggro reach grows by one. Beast Kingdom increases the share of non-humanoid surface spawns without raising their total count. Forest and migration themes each have a conflict group. |
| Surface water | `drowned_lands` | More inland lakes and river sources; more submerged chests, biased toward inland lakes when suitable water tiles exist. Drought excludes this trait. Swimming rules and ice mechanics are unchanged. |
| Enemy quality | `champions_age`, `mundane_age`, `wild_blood`, `uncertain_blood`, `things_below` | Random prefixes rise or fall; Mundane Age raises ordinary surface density; variance broadens; Things Below shifts density underground. The optional deep Champion encounter is independent of random prefix odds. Elite ages conflict. |
| Equipment and money | `treasure_age`, `age_of_rust`, `relic_world`, `cursed_riches`, `poor_kingdom` | Better modifier rolls carry more elite enemies, common tier-one junk weapons offset weaker modifiers, artifacts rise alongside danger, richer gear brings more curses, or chest gold shrinks. Merchant prices do not change. These five share a wealth conflict group. |
| Supplies and digging | `herbal_bloom`, `blighted_harvest`, `buried_age`, `treasure_at_the_edges`, `far_fortune`, `strange_fortune` | Herbs/mushrooms and Fungus rise while loose life potions fall; forage yields less and mushrooms poison more often; loot moves underground, toward edges, or farther from the village; supply composition changes. Herbal/Blighted/Fungal themes conflict as harvest traits. Drought excludes all three to avoid contradictory or near-empty forage. |
| Dwarven fort | `underkings_legacy`, `haunted_hold`, `grand_delving` | A larger intact fort, a ghost-heavy fort, or a wider mountain excavation. They conflict as fort variants. |
| Story hazard | `the_bell_is_guarded` | Additional and stronger bell guardians; this specific quest hazard is less likely to roll. |

The legacy names *The Unfallen Hold* and *Underking's Legacy* are represented
by `underkings_legacy`. *No Safe Woods* is folded into `eyes_in_the_trees`;
*Rich and Cruel* into `cursed_riches`. This avoids duplicate effects and
reduces extreme combinations. The unrelated `surfaceEnemies.prefixChance`
and cave prefix chances remain separate; `champions_age` and `wild_blood`
affect the random rolls, not the optional deep cave Champion encounter.

The generation code reads neutral values from `world_generation.json` on every
world. `caves.shallow.extraEntranceChance` controls optional second entrances
(the first cave still gets its guaranteed second entrance). Surface enemy
density, far/roam promotion, and migrant group count/size use
`surfaceEnemies.*`; migrant edge width, local radius, spacing, and maximum tier
are also configured there. Only mobile home/roam templates are promoted;
immobile enemies stay still. Migrants select legal surface edge sites and use
the existing opposite-edge `far` path logic. Beast Kingdom changes only the
**relative** template-selection weight of non-humanoids from 1× to 2.5×, with no
new enemies or extra population. Humanoids are still possible, but dropped
equipment is less plentiful. It conflicts with Drought, whose weighting favors
humanoids. This is a species-composition choice, not a change to underground or
mandatory spawns. Drowned Lands lowers the lake noise threshold from 0.72 to
0.66, raises lake carving from 0.40 to 0.44, and raises maximum river sources
from 14 to 17. Its submerged-chest budget rises from 15–30 to 20–38, with target
lake share 35% → 55%. This share is conditional on having eligible submerged
tiles 4–8 swimming steps from shore; chests are never placed on land or closer
to shore just to reach the budget. Stronger lake carving can reduce accessible
land, so normal landmark reachability checks still apply. Water inside the cold
region freezes under the general lake-ice rules (§12), including with Drowned
Lands; this trait adds no separate ice or drowning modifiers. Forest ambush odds
are additive: `eyes_in_the_trees` raises 4% to 13%, `wild_frontier` raises 4% to
8%, and `drought` raises 4% to 11%. The first two conflict as forest traits, but
either can stack with Drought, giving 20% or 15%, respectively. These are roll
chances before checking for an available adjacent spawn tile.
`surfaceLoot.looseHerbs/looseMushrooms` control additional loose supplies.
`cavePopulation.ecosystem.stairClearance` and `spacing` control ordinary z:-2
ecosystem spawn safety and crowding. Champion escorts and tier-4 threats are
optional and draw from the same population threat budget.

Foraging uses a single `rng() × 100` roll and cumulative percentage thresholds
in `loot_tables.json`: 9 for berries, 17 for herbs, and 25 for mushrooms.
These represent 9%, 8%, and 8% respectively; the remaining 75% yields nothing.
`environment.forageResultMultipliers` scales the separate berries, herb, and
mushroom probability widths; the remainder yields nothing. At the default
multipliers of 1, this consumes the same single roll and preserves the
daytime 9%/8%/8% yields. The night multiplier of 0.7 applies after these world modifiers. Herbal Bloom raises herb/mushroom widths; Blighted
Harvest and Drought lower them. `environment.mushroomPoisonChance` controls
whether an unidentified mushroom is poisonous (base 50%). Saved older
forage-extra/spoil effects are translated to the new probabilities on load;
their old stored effect paths remain readable.

`environment.enemyAggroBonus` acts through `effectiveAggroRange()`; cave walls
still block sight. `environment.humanoidHpMultiplier` applies while preparing
ordinary humanoid equipment, before any prefix or item bonus. Story spawns
without that preparation are unaffected.
`surfaceEnemies.nonHumanoidRarityMultiplier` multiplies template `rarity`
weights only when selecting ordinary surface enemies, using each template's
`humanoid` flag. It changes species composition while keeping the same surface
population count, cave scenarios, and guaranteed Liches.
`lootRules.enemyEquipmentChanceBase/PerTier/Cap` and
`enemyEquipmentWeaponShare/ArmorShare` configure what ordinary humanoids carry;
the remaining share is shields. The first-roll trait bonus does not change the
fallback base probability; depth and configured prefix multipliers scale both
rolls (see §44). `lootRules.worldGoldMultiplier` scales chest gold but leaves
merchant prices untouched. The Age of Rust `commonStartingWeapons` switch still
adds the hut's improvised weapons as tier-one ordinary drops and marks the hut
copy tier one. World size presets live in `map_config.json` and are independent
of all cursed traits. Neutral generation values reproduce the normal world's
probabilities and counts.

Drought lowers lake carving and river sources, reduces the water elevation
threshold, widens the sand band, cuts forest forage and cave Fungus, and raises
forest ambush chance. It leaves the frozen-river guarantee active. Its
non-humanoid rarity multiplier is 0.4 and prepared humanoid HP multiplier is
0.85; the equipment roll rises from `0.45 + 0.03 × tier` to `0.61 + 0.03 × tier`
before spawn multipliers, with weapon share rising from 50% to 70%. It excludes
Herbal Bloom, Blighted Harvest, Fungal Bloom, Flooded Depths, Beast Kingdom and
Drowned Lands. Ordinary population is unchanged, so humanoids replace some
beasts rather than making the world empty.

## Adaptive Player Trolling

Cursed World additionally enables adaptive responses to player behavior. The
reaction system is inactive in ordinary worlds, uses gameplay-turn and action
results rather than animation timing, and persists its counters and completed
reactions through the standard save and replay snapshots. Without Cursed World,
adaptive tracking, encounter creation, special AI, Venom Eater healing and
Warden arrow protection are disabled. Disabling the system does not delete
previously created enemies, items or their ordinary stats.

Existing step, Bestiary, foraging, exploration and combat-skill statistics
remain the source of truth. Derived Bestiary totals are refreshed after credited
kills and rebuilt after loading or resetting a character; they are not extra
saved counters. Spawn searches share temporary entrance and occupancy lookups
within a checkpoint, while preserving candidate order, habitat-specific
traversal, placement rules and seeded random draws.

### All 38 triggers and reactions

<details>
<summary>!spoiler — show all 38 Adaptive Player Trolling triggers and reactions</summary>

| # | Reaction | Player trigger | World response |
|---:|---|---|---|
| 1 | **Merchant Expansion** (`merchant_expansion`) | Sell goods for **1,500g** total, buy goods for **1,500g** total, **or** kill all required surface monsters within 100 tiles of the Temple (excluding `farWandering`). | Merchant adds one weapon, one armor/shield and one utility item. Permanent stock addition; another character can unlock another expansion after permadeath. |
| 2 | **Nemesis** (`nemesis`) | Die to the **same non-ultra-rare enemy species twice**. | A Champion of that species appears on the last Dwarven Ruins floor if a safe undiscovered tile is available. |
| 3 | **Fan Club** (`fan_club`) | Equip prefixed weapon, shield and armor with the **same modifier**. | Three matching-prefixed Kobold, Goblin and Skink copy the style, use real enchanted equipment and can drop it. |
| 4 | **Fireball Self-Harm** (`self_fireball`) | Damage yourself with **two separately cast Fireballs**. | A Scroll of Fireball appears in an accessible narrow underground corridor. |
| 5 | **Venom Eater** (`venom_eater`) | Poison **10 distinct enemies**, or spend **5 venom coatings** on undead targets. | Venom Eater appears in deep ruins or mines from floor 2 onward; poisoned weapon hits heal it instead of poisoning. |
| 6 | Champion Oculus | 4 scroll-invisible fights, 4 foes. | True Sight hunter. |
| 7 | **Ancient Scarab** (`ancient_scarab`) | Dig **35 distinct sand tiles**, then dig another new sand tile. | A doubled-stat Ancient Scarab emerges from sand. |
| 8 | **Trogloraptor Ambush** (`trogloraptor_ambush`) | Completely extract **12 mineral deposits**, then extract another. | A hidden Trogloraptor ambushes from an intact wall on a suitable mine floor. |
| 9 | **Mushroom Prophet** (`mushroom_prophet`) | Collect **30 ordinary Mushrooms**. | A Mushroom Prophet appears near underground fungi and pauses to deliver a warning. |
| 10 | **The Previous Owner** (`previous_owner`) | Carry **a non-purchased artifact named after a dwarf**, whether equipped or in inventory. | The actual named dwarf appears as a Ghost and pursues while the player possesses the artifact. |
| 11 | **Debt Collector** (`debt_collector`) | Recover loot from **10 distinct dwarven remains or skeletal remains in the Dwarven Fort/Ruins**. | A double-Champion dwarven Ghost pursues the player and demands recovered loot or at least 100g; refuse to fight. |
| 12 | **Uninvited Guest** (`uninvited_guest`) | Light abandoned campfires **8 times**, then light one again. | A visitor appears, friendly (offers cooked food) or hostile (draws a blade), at 50% each. |
| 13 | **Ignored Mushroom Cleaning** (`ignored_mushroom_cleaning`) | Leave the Herbalist conversation with untreated Mushrooms, **without purifying**, on **3 distinct visits**. | Six mushrooms (five ordinary, one edible) appear together underground. |
| 14 | **Hungry Monster** (`hungry_monster`) | Carry **25 raw Meat or 25 Roasted Meat**. | An aggressive Hungry Ogre/Cyclops/Cave Troll tracks the player; dropped raw meat can divert it. |
| 15 | **Gold Imp** (`gold_imp`) | Carry **2,000g or more**. | A Gold Imp tracks the player and may steal 10% of current gold (maximum 300g), recoverable on defeat. |
| 16 | **Unread Scrolls** (`unread_scrolls`) | Never read a scroll and hold at least one continuously for **500 gameplay turns**. | A mocking note, “I wish I could read,” appears in Dwarven Ruins. |
| 17 | **Early Descent** (`early_descent`) | First enter depth −2 by **level 3**, or enter the Dwarven Fort by **level 5**. | Nearby remains hold 5–25g and either a Scroll of Homecoming (30%, beside the corpse) or a random improvised weapon (70%, inside it); one ordinary tier-one gear item lies beside the corpse (armor or shield only if the corpse holds a weapon). |
| 18 | **Unused Healing** (`unused_healing`) | Die **twice**, each time still holding **at least 2 Life Potions**. | Searchable underground remains offer two Life Potions. |
| 19 | **Humanoid Hunter** (`humanoid_hunter`) | Kill **30+ humanoids**, making up **at least 70%** of all credited kills. | Ordinary living beasts initiate combat only 75% as often while the condition holds. |
| 20 | **Beast Hunter** (`beast_hunter`) | Kill **40+ beasts**, making up **at least 60%** of credited kills. | A marked native tier-four beast begins a persistent surface hunt. |
| 21 | **Strange Green Potion** (`strange_green_potion`) | Drink **20 ordinary potions**. | An unidentified green potion appears; it cures one temporary debuff, prioritizing Poison, or causes Confusion or Poison if none is present. |
| 22 | **Trap Lure** (`trap_lure`) | Activate **5 distinct Dwarven Ruins traps**. | A Life Potion appears beyond a spike-trap shortcut that also has a safe detour. |
| 23 | **Drowning Lure** (`drowning_lure`) | Finish **2 separate damaging deep-water crossings**. | A Scroll of Homecoming appears across water, also reachable via a longer dry route. |
| 24 | **Low HP Carrion** (`low_hp_carrion`) | Remain below **25% HP for 30 turns** and stay wounded until a qualifying check. | A powerful Carrion beast gets long-range pursuit and bonus damage at very low HP. |
| 25 | **Reckless Fighter** (`reckless_fighter`) | End **5 separate fights** below **10% HP**, with a Life Potion still carried. | A glowing **Graceful** high-GRACE rival or **Unpredictable** wide-damage rival appears, both with boosted HP/ATK/DEF. |
| 26 | **Opposite Weapon** (`opposite_weapon`) | Reach **60** One-Handed or Two-Handed skill while the other remains **10 or lower**. | A tier-five artifact of the neglected weapon style appears in deep ruins. |
| 27 | **Neglected Shield** (`neglected_shield`) | Finish **15 fights** without equipping an available shield; Shielding remains **10 or lower**. | An attribute-attuned tier-five Royal Shield artifact appears in deep ruins. |
| 28 | **Last Survivor** (`last_survivor`) | Kill **20 enemies of one species**, representing **at least 20%** of all kills. | A named Champion survivor returns with two members of that species. |
| 29 | **Strong Enemy Hunter** (`strong_enemy_hunter`) | Initiate attacks on **5 stronger unalarmed enemies** (each 25% above your combat strength). | Four individually weaker **Opportunist** humanoids form a gang and ambush you. |
| 30 | **Hidden Leader** (`hidden_leader`) | Kill **3 genuine Champions** while each still has **2 living inspired followers**. | A Guarded Champion returns with two guards and a protective formation. |
| 31 | **Unused Scroll Ambush** (`unused_scroll_ambush`) | In one ordinary cave visit, spend **100 turns**, kill a Goblin/Kobold/Skink, keep **2 same-kind escape/invisibility scrolls**, and **never read any scroll**. | On ascent, 20% (or 40% with extra entrances) chance of a three-enemy ambush. |
| 32 | **Undead Warden** (`undead_shield_hunter`) | Reach **30 Marksmanship**. | An Undead Warden appears, blocking 75% of the first three landed arrow hits. |
| 33 | **Depth Guardian** (`depth_guardian`) | Break **30 ordinary mineable walls** in the Dwarven Mines. | After a warning, a stone Guardian of the Deep appears on a connected passage. |
| 34 | **Unfinished Business** (`unfinished_business`) | Wound **3 ordinary enemies below 25% HP** and leave them alive by disengaging. | One of the same survivors returns healed as a named Champion, retaining its enemy identity and gear. |
| 35 | **Forest Spirit** (`forest_spirit`) | Forage **200 different forest tiles**. | A spectral Forest Spirit stalks the surface and agitates living forest beasts (+2 detection range). Its hunt can resume after 100 surface turns; killing it calms the beasts. |
| 36 | **Explorer Galleries** (`explorer_galleries`) | Explore **50% of reachable surface** and physically reach **both opposite world edges** on one axis. | On first visits to ruins galleries, 85% chance of a Champion shooter plus two extra archers. |
| 37 | **Fort Quest** (`fort_quest`) | Reach **level 10** before ever visiting the Dwarven Fort; accept the Merchant’s commission. | Find the Dwarven Trade Ledger at **z:−5** and return it for **350g**. |
| 38 | **Scroll Restock** (`scroll_restock`) | Successfully use **12 non-Identification scrolls** in one character’s life. | Merchant gains one extra copy of each scroll type used, including types not previously sold. |

</details>

The table covers the **38 active events** in
`content/adaptive_player_trolling.json`. The independent **Unsold Equipment**
thief-rate modifier is documented below, not counted as an event. **Relieved
Thief** remains unimplemented and is not part of this table. Detailed
qualification, placement, balance and counterplay rules follow beneath the
spoiler.

Scroll Restock never counts the Scroll of the Spire (unaffected by the wyrdling
bonus) and never adds it to merchant stock.

One-time reactions reset with the character, including when a new character
starts on the same world following permadeath. The core bookkeeping reserves at
most **two optional special threats per underground floor** for the entire
character run, without recycling slots after enemies die. A multi-enemy ambush
consumes one slot, not one per member. On the surface, two threats are allowed
per map-size-scaled region. Nemesis is an independent encounter that can
appear **in addition to both slots** on the last ruin floor, without a
probability roll when a legal undiscovered spawn site exists.

**Harbinger:** An earned hostile encounter is reserved rather than placed
immediately. Each reservation has its own three-turn deadline, excluding the
triggering action. At the end of the third subsequent player turn, the game
attempts placement; the new threat cannot attack during that turn. A pending
special threat occupies its normal lifetime-budget slot until it appears.
When placement succeeds in another eligible region or Z level, that region
pays the slot instead. The original slot is released. Threats cannot bypass
habitat, undiscovered-tile, terrain, occupancy or entrance restrictions, or
exceed the destination budget. If placement is not legal, the threat waits
and is retried on subsequent turns, including after a level change. Events
bound to a particular room, region, campfire or existing actor retain those
constraints; an event whose required actor has died cannot resurrect it.
Non-hostile outcomes are not delayed. Removing the trinket does not cancel
reservations. The selected event, any already chosen variant, deadline and
budget reservation persist in saves and replay; placement-dependent choices
are made only when the encounter can materialize. No warning is repeated
when retrying or loading. Existing checkpoint and one-time limits still apply.

**Scheduled encounter checks:** The first optional check happens on the
**500th actual walking step** or upon first reaching **Dwarven Ruins floor 2**,
whichever comes first. The second happens on the **1,000th step** or first
reaching **ruin floor 3**, whichever comes first. Subsequent optional checks
occur at **1,500, 2,000, 2,500... walking steps**. Reaching a later ruin floor
can also satisfy an earlier outstanding ruin checkpoint; if multiple
checkpoints become due in the same transition, they are recorded together
but create **one** encounter-selection attempt, not several RNG rerolls.
Steps are counted from character creation using the existing `player.steps`
counter: unsuccessful movement, waiting, mining, animations and stairs do not
add steps. Re-entering a floor does not add checks. A checkpoint is spent
even when its location has no eligible monsters or no safe spawn site.

Optional responses are drawn at the **current player location** (surface,
caves, mines, or fort) and never teleported from another habitat. On a
scheduled check in the Dwarven Ruins, placeable candidates compete with equal
weights. The first encounter uses a **10%, 20%, 35%, 60%, 85%** chance on
ruin floors 1–5; other ruin-floor counts interpolate that curve. If that
encounter actually spawns, a **second independent chance at the same depth
probability** is rolled for a different eligible reaction when a slot remains.
Non-fort checks use their existing native-habitat eligibility, placement and
local limits. Successful special encounters must be separated from existing
adaptive enemies by at least six Chebyshev tiles and meet terrain and
stair-safety rules. Failed/used check numbers and affected floor results are
saved, so walking, loading and stair-hopping cannot duplicate a check.
Action-specific events (mineral extraction, digging, campfires) and independent
or non-threat effects (Nemesis, merchant expansion, first-visit rewards,
ordinary-thief region checks) still use their own triggers and are not delayed
until one of these optional checks. This keeps the causal link between the
player's action and the world response.

### Merchant supply and commissions

In a **Cursed World**, the Merchant expands normal stock with **one weapon,
one shield or armor, and one utility item** when **any one** of three
requirements is met:

- Total sales revenue to the Merchant reaches **1,500g**;
- Total purchases from the Merchant reach **1,500g**;
- **Every eligible surface monster initially within a 100-tile Euclidean
  radius** of the Temple is killed (excluding far-wandering monsters).

The buy and sell totals accumulate separately throughout a character's life,
including across saves/replays. They are not netted or added together: selling
900g and buying 600g is not enough. Herbalist transactions do not count. For the
Temple challenge, the eligible population is captured on the first surface turn;
later monsters arriving inside the circle are included at the next enemy death.
A tracked monster must actually die, even if it wanders or is lured outside the
circle; traps and other genuine deaths count. Far-wandering surface enemies and
all underground enemies are excluded. Merely having an empty radius without
killing any eligible enemy cannot award stock.

**Each character can earn this equipment expansion once**, regardless of how
many qualifying conditions are satisfied. On permadeath the next character
may earn another expansion in the same world, and previously supplied stock
stays with the Merchant. The equipment's maximum generation tier depends on
the player's level when the reward occurs: tiers 2/3/4/5 at levels 1–4,
5–7, 8–11, and 12+, respectively. Actual tier-4 gear costs at least 500g,
and actual tier-5 gear at least 1,000g; lower tiers keep normal prices.
The extra utility item uses its normal price. These values and the utility
pool are configured in `content/adaptive_player_trolling.json`.

**Scroll resupply is separate** from equipment expansion. After **12
successful non-Identification scroll uses** during one character's life,
the Merchant receives **one additional copy of each scroll type used**,
including kinds missing from his original assortment. Identification scrolls,
failed actions, and canceled targeting do not advance the counter. Remaining
stock gets one additional unit; missing kinds appear as purchasable entries at
their normal base prices. The grant occurs once per character, survives
saves/replays, and can occur again for another character after permadeath.
Both equipment additions and newly supplied scrolls display a **NEW** marker
in the trade window. Their stock remains finite; purchased copies are not
restored just by reopening the shop or loading the game.

**Fort Quest — Merchant's Dwarven Trade Ledger commission:**

At **level 10 or higher**, a character who has **never entered the Dwarven
Fort** can accept the Merchant's one-time **Fort Quest**. Entering the fort by
its surface gate, a lower-cave hole, or another chain-level transition
disqualifies an unaccepted quest for that character. Returning after reaching
level 10 does not undo the disqualification; an already accepted commission
survives entry, leaving, saving and replay. The Merchant has a dedicated quest
dialogue choice alongside Talk, Rumors and Trade; talking about an active
commission repeats the objective without resetting its state or re-rolling
anything. The quest is available only with Adaptive Player Trolling in Cursed
World.

Accepting reveals the fort gate and the surrounding **radius-2 / 5×5** area on
the overworld map, without revealing corridors or underground treasures. The
Merchant mentions only the old dwarven ruins, never the ledger's exact floor or
Z coordinate, both when offering the commission and on follow-up. The objective
is a **Dwarven Trade Ledger**, a unique physical quest item placed on **z:-5,
the second Dwarven Ruins floor** (not in the z:-3 entrance fort or on the first
ruins floor at z:-4). Every 4–6-floor Ruins stratum includes this generated
floor. It is placed on an unoccupied, trap-safe tile reachable from the
arrival tile by a walkable path of **8–200 cardinal steps**. Placement avoids
blocked or locked paths, stair transitions and other ground objects. If no
legal undiscovered site is available at first arrival, later visits to z:-5
can retry. A fully explored
quest floor cannot receive a new ledger; the commission remains active. It
does not consume an optional enemy-threat slot or an RNG roll. A placed
ledger is never duplicated by floor revisits: it remains a normal, saved
ground pickup, then a non-droppable, non-sellable inventory item after
collection.

With the ledger in inventory, a white exclamation mark appears above the
Merchant in both display modes, and he offers **Return the Dwarven Trade
Ledger**, consuming exactly one ledger and paying **350 gold** once. Merely
visiting the fort or speaking to the Merchant without the ledger never grants
a reward. The quest's accepted/fort-visited flags and `completed` entry are
saved in `adaptivePlayerTrolling`, restored by replay and reset per character.
The gold payment and item removal happen in the same recorded NPC-topic action.

### Monster encounters, environmental lures and rewards

New monsters from Nemesis, Fan Club, Venom Eater, Champion Oculus, Mushroom
Prophet, Previous Owner, Debt Collector, Hungry Monster, Gold Imp, Beast
Hunter, Low HP Carrion, Reckless Fighter, Last Survivor, Strong Enemy Hunter,
Hidden Leader, Undead Warden and the first Forest Spirit manifestation require
undiscovered tiles on the active level. Each member of a group must qualify.
Discovery uses the existing saved per-level fog grid, not merely current FOV;
a remembered tile is ineligible even after the player leaves its vicinity.
The legacy Crypt map uses its own discovery grid. Other terrain, sight, habitat,
reachability and safety restrictions still apply. Without a legal site the
reaction remains uncompleted, with no fallback to explored terrain. Optional
checks retain their existing schedule and are not refunded. Ancient Scarab,
Trogloraptor Ambush, Uninvited Guest, Unused Scroll Ambush, Depth Guardian,
Unfinished Business and the returning Forest Spirit keep their existing
placement rules, since they respond to a local action or a returning threat.

The same discovery restriction applies to Fireball Self-Harm, Ignored Mushroom
Cleaning, Unread Scrolls, Early Descent, Unused Healing, Strange Green Potion,
Trap Lure, Opposite Weapon, Neglected Shield and the Fort Quest ledger. Every
corpse, loose item and mushroom in a multi-object reward must occupy an
undiscovered tile. Existing reachability, distance and safety rules still
apply. If placement fails, no partial reward or completion is recorded; the
original trigger schedule and retry rules are retained. Drowning Lure and the
Uninvited Guest's meal retain their existing placement rules. Already placed
rewards are not moved when their tiles become discovered.

**Nemesis:** If at least two deaths were inflicted on the same non-ultra-rare
monster species, a Champion of that species can appear on entry to the final
Dwarven Ruins floor (including a later return). If several species qualify, the
most frequent killer wins; the latest death breaks ties. It spawns without a
probability roll on connected, safe, undiscovered terrain outside current sight.
If no site exists, it remains pending; it never reappears after completion.
The Champion uses the ordinary Champion bonuses and normal monster combat rules.
Merely inspecting the UI or re-entering a floor does not consume randomness.

**Venom Eater:** Only in Cursed World, successfully poisoning **10 different
monsters**, or spending **5 venom coatings attempting to poison undead**, makes
one Venom Eater eligible in either of the last two Dwarven Ruins floors or in
Dwarven Mines from **floor 2 (z:-10) onward**. The first mine floor retains its
respite role. A poison refresh against the same creature does not count as
another unique monster. A missed attack or unused coating does not count, and
attempting to poison a construct does not count toward the undead threshold.
The encounter competes with other eligible optional events at scheduled checks.
Ruins use their depth-weighted probability; Mines use the standard non-Ruins
selection without that probability gate. Both use the same lifetime floor
budget and once-per-character completion flag. The creature spawns out of
sight on connected, undiscovered, trap-free terrain with clearance from stairs
and mine cage landings. Unsuccessful placement leaves it eligible for a later
scheduled check. The Venom Eater is a **tier-4, 150 HP, 18 ATK, 6 DEF, 5 SPD**
monster (3 GRACE), using Venom Absorption. Its walking tile is the Bog
Spitter's, with its own Venom Eater portrait. The species is otherwise excluded
from natural spawning. The player can respond with uncoated attacks or
avoidance: every qualifying venom hit can restore another 20% of its maximum HP.

**Venom Absorption (Venom Eater)** is a special defensive response, distinct
from the undead/construct family immunity rule. The creature is permanently
immune to player-applied venom even though its family is `living`. **Every**
qualifying attempt heals `min(missing HP, round(max HP × 0.20))`, or up to
30 HP at its base 150 maximum HP. Each attempt must actually hit and consume
a venom coating; misses and glances that preserve the coating do not trigger
absorption. Further venom hits can heal it again, including after changing
floors or restoring a save. At full HP the venom is still consumed but heals
nothing. The effect resolves synchronously before combat animations and uses
no additional RNG or persistent per-monster cooldown.

**Early Descent:** The first arrival at a generic/crypt second underground
level (z:-2) at **character level 3 or below**, or the first entry into the
Dwarven Fort (z:-3) at **character level 5 or below**, marks one premature
expedition. A fallen adventurer's searchable remains appear on a connected,
trap-safe tile **4–12 walking steps** from that floor's arrival.
These **noticeably fresher skeletal remains** have one of four seeded
descriptive variants, revealed only through the Inspect action. The desktop
and mobile tooltips show only their name; no announcement is made on spawn
outside debug mode. One ordinary, **unenchanted tier-one** gear item lies on
an adjacent ground tile. Its type depends on the other reward rolled when
the remains can be placed:

- **30%:** an unread **Scroll of Homecoming** lies on a different adjacent
  ground tile; searching the corpse recovers **5–25 gold**. The adjacent gear
  can be a weapon, armor or shield (equally likely).
- **70%:** the corpse contains a randomly named **improvised weapon** drawn from
  `content/starting_weapons.json`, with the same ATK 1, GRACE 1 and one-handed
  rules as the village starter weapon. Searching the corpse recovers both the
  weapon and **5–25 gold**; no Homecoming scroll is generated. The adjacent gear
  is armor or a shield (equally likely), never a second weapon.

The regular tier-one gear must still be picked up from the ground. The remains
use ordinary search/loot behavior, and no chest is created. Their descriptive
variant persists in the saved ground item and is not rerolled by inspecting it.
This one-time response does not consume a special-threat slot. Placement still
requires the corpse and two clear adjacent tiles so neither reward outcome
changes which floors can host the event. If the tiles cannot be placed, the
response remains pending on the specific qualifying floor; it does not move to a
different cave, crypt or fort level. Re-entering cannot create duplicate loot.
Selection, placement and corpse contents use the seeded RNG and persist through
saves and replay. The encounter is exclusive to Cursed World. The uncertain
escape scroll makes descending early a meaningful risk.

**Opposite Weapon and Neglected Shield:** These mutually exclusive, one-time
Cursed World rewards encourage experimenting with combat options the character
has ignored. They are independent of optional monster-threat limits and
scheduled checks. Once their qualifying behavior has been observed, an
unidentified tier-five artifact is placed on a reachable, trap-safe ground tile
at least 10 Chebyshev tiles away and outside sight, at least three tiles from
stairs, when the player enters either of the last two Dwarven Ruins floors.
The player must pick up, identify and equip the item normally. If placement is
impossible, no reward is consumed and another qualifying arrival can be tried.
Neither event grants both rewards, even when both conditions qualify at once;
if both are eligible, choose one with equal seeded probability. The other is
then permanently unavailable for this character. No additional threat slot is
consumed. The selected reward is saved and replayed like other ground items.

- **Opposite Weapon** qualifies when either One-Handed or Two-Handed weapon
  proficiency reaches **60/100** while the other stays at **10/100 or below**.
  It grants a non-ranged tier-five artifact weapon of the *less-practiced*
  style: Bone Cleaver for one-handed, or Giant Sword, Crescent Blades or Titan
  Warpick for two-handed. This is not a forced equipment swap; using the
  unfamiliar weapon is the player's choice.
- **Neglected Shield** qualifies after **15 separate fights** conducted without
  an equipped shield, despite carrying a usable shield and wielding no
  two-handed weapon, with Shielding proficiency at **10/100 or below**. A fight
  begins with either side's attack attempt and ends after **five complete
  attack-free turns**; switching to an incompatible weapon, equipping a shield,
  or losing access to the carried shield during a fight invalidates that fight.
  Death also cancels an unfinished fight. The reward is a **Royal Shield**
  (tier five, base **9 DEF**) with an artifact effect and an extra bonus based
  on the character's strongest attribute investment beyond starting stats
  plus racial adjustments. Level-gained SPD/GRACE, equipment and temporary
  effects do not determine the variant. Equal investments break ties in the
  order ATK, DEF, SPD, MF, GRACE:

  | Focus | Additional Royal Shield bonus |
  |---|---:|
  | ATK | +2 ATK |
  | DEF | +2 DEF |
  | SPD | +2 SPD |
  | MF | +3 MF |
  | GRACE | +2 GRACE |

Both rewards use the existing *Blessed Relic* tier-five artifact effect and
normal procedural dwarf owner lore, preserving ordinary identification,
artifact modifiers and item icon lookup. The Royal Shield's existing
`img/icons/Royal Shield.svg` is reused; no special tile or portrait is
required. Its GRACE bonus, if rolled, affects normal player combat-GRACE
calculations only while equipped and displays on the item stat line.
Shieldless-fight count, unfinished-fight information, qualification flags,
reward completion and final placed loot are serialized and replay-safe.

Adaptive Royal Shield artifacts can also carry **+2 GRACE** as a unique
attribute attunement. As with other artifact statistics, the bonus applies
only when the shield is equipped, stacks with existing level and race GRACE,
and is subject to the normal shield GRACE penalty. It never changes the
base weapon GRACE value or trains combat proficiency.

**Unread Scrolls:** In Cursed World, a player who **has never read any
scroll** must carry **at least one scroll of any type**, identified or not, for
**at least 500 consecutive gameplay turns**. This is only a minimum holding
period: nothing appears at the 500-turn mark. The player must still be carrying
at least one scroll on arriving at an eligible Dwarven Ruins floor, whether
the uninterrupted streak lasts 500, 1,000 or more turns. Switching between
scrolls is allowed as long as at least one remains carried at all times.
Dropping, selling, or otherwise losing the last scroll resets the possession
streak. **Reading any scroll at any point permanently disqualifies the player
from this reaction** (even if more scrolls are collected afterwards). A
failed or cancelled spell targeting action does not count as reading. On a
qualifying fort or ruins floor, the note appears as an off-screen ground item
clear of stairs. The floor tile and its route from the player must be walkable,
so barrels and workshops also block placement beyond them if no route goes
around. If there is no suitable tile, a later floor entry can try again. The
player must pick up the note and choose Read to see *“I wish I could read.”*
This one-time reaction uses no optional monster-threat slot. The streak and
completion are saved and replayed. Counting turns does not use gameplay RNG.

**The Previous Owner — a named dwarf's artifact:** In Cursed World, merely
**possessing a non-cursed artifact named after a dwarf that was not originally
bought from the Merchant** qualifies this reaction immediately, without an
identification, equipment, hit or turn requirement. Weapons, armor, shields and
inventory-only trinkets qualify. Purchases from original merchant stock retain
their acquisition provenance through inventory, equipment, drops, trade, save
and replay. Selling and buying back a found artifact does not change its
provenance or prevent an existing haunting. The artifact's existing
dwarven-owner name (`possessor`) determines the Ghost's name; no independent
random owner is generated. A cursed artifact with only a cursed-prefix name does
not qualify. A **Champion Ghost** can appear in either of the **last two Dwarven
Ruins floors**, outside sight and at least 10 tiles away, subject to the
scheduled encounter roll and threat limit. Spawn candidates are reachable, clear
of hazards and no more than **12 tiles (Chebyshev)** from the downward stairs.
If that floor has no downward stair, the same search uses its upward stairs; if
neither has a valid candidate, placement is deferred. At most one such encounter
appears per character.

While the player carries the artifact, an unrecognized Ghost advances one step
toward them on its turn whenever they are more than **7 tiles** away or it
lacks a clear sight line, even though it cannot attack yet. It recognizes the
player once it is within **7 tiles**, has an unobstructed sight line and the
player has no successful concealment, **and the player can currently see the
Ghost within the player's own FOV and main view**. Recognition and its message
are suppressed while the Ghost is outside player visibility, even if it can
see the player. The Ghost does not advance while the player is hidden from it;
if it sees the player within 7 tiles but the player cannot see it, it waits
without acting. Once recognized, its Aggro range becomes **7 tiles** and it
pursues using ordinary Ghost combat AI.
Merely **unequipping** the artifact does not stop pursuit, because it remains
owned; **dropping or selling** the exact linked artifact does stop an
unprovoked Ghost. Picking it up again renews the stalk or pursuit. Wounding or
poisoning the Ghost makes it permanently hostile, even without the artifact.
The ghost's name, linked artifact, recognition and provocation survive save
and replay. Killing the Ghost ends this haunting; no second owner is spawned.
The encounter uses existing Ghost visuals with the Champion aura, prefix
bonuses and ordinary Ghost abilities. Its personal name and artifact link
remain unchanged by the Champion prefix.

**Undead Warden — response to Marksmanship:** In Cursed World,
reaching **30/100 Marksmanship** makes a single Undead Warden eligible
at scheduled checks on one of the **last two Dwarven Ruins floors**. It
competes in the ordinary depth-weighted special encounter lottery, requires a
reachable, trap-safe location at least 10 tiles from the player and outside
sight, and occupies one of the two usual optional threat slots. Failed
placement leaves it eligible for another check, while a successful spawn
finishes the reaction for this character. The creature is **tier 4, 84 HP,
39 ATK, 5 DEF, 4 SPD, 3 GRACE**, undead and melee-only; its walking tile
uses the Skeleton species art with a distinct shield marker, while inspection
uses its dedicated Undead Warden portrait. It yields normal
combat XP and uses ordinary enemy pursuits; its distinctive shield guard is
described immediately below. The player may spend arrows to
break the shield, fight in melee, cast a Fireball, or withdraw.

**Undead Warden — shield guard:**

**Undead Warden** is a special undead melee warrior whose shield counters
bow-heavy play, without any facing or directional hit rules. Its guard absorbs
**75% of the damage** from each of the first **three landed arrows** (a
positive hit still deals at least one HP). The **third** landed arrow still
receives the reduction but breaks the shield permanently, after which all
arrows deal their ordinary damage. Misses and immunity checks do not wear it
down. The guard does not prevent ordinary melee strikes, Fireball, or other
sources of damage; those also do not use up the three-arrow durability.

The enemy displays a shield symbol in both ASCII and tile modes while its
shield is intact. Its inspection panel shows the number of landed arrows
remaining until breakage, and the combat log and a **BREAK!** marker announce
when it shatters. The rule resolves at the time the attack lands, independent
of animations. Shield durability and the broken state persist through saves,
replays and level transitions; there is no recovery or repair.

**Depth Guardian — over-mining the Dwarven Mines:** In Cursed World, breaking
**30 distinct ordinary mineable walls** (not surface boulders, mineral-bearing
seams or strikes that leave a wall intact) awakens a warning on that mine floor.
The first warning lasts **five completed gameplay turns**. If the player remains
on the same floor, the **Guardian of the Deep** can appear on an existing,
reachable corridor at least **10 tiles** away and outside the player's vision,
clear of stairs, lifts, traps, items and other special threats. There is no
tunneling or teleporting through solid rock. If there is no valid corridor or
free threat slot, the creature waits rather than spawning in an inaccessible
location. Leaving the floor before its arrival cancels that warning; mining
another ordinary wall can provoke a new warning, but there is only **one
successful Guardian encounter per character**. Normal warning and arrival
messages describe distant, unsettling stone noises without naming the creature
or revealing the encounter trigger or timing. Explicit encounter diagnostics are
debug-only. The Guardian uses its own stone-creature portrait in inspection and
the Bestiary, separate from its walking tile. It is a slow **construct** with
**120 HP, 16 ATK, 8 DEF, 2 SPD, 1 GRACE** and tier 4, using the existing
stone-golem artwork and an existing mining-noise investigation toward the
player's last mining position for up to **25 movement attempts**. It then uses
ordinary combat AI on contact. It is immune to poison through its construct
family, but no artificial combat immunity is added. Its appearance occupies
**one** local special-threat slot, grants normal monster XP and never consumes
random numbers during warning turns. Total walls mined, current pending warning,
the spawned enemy and one-time completion persist in saves/replays.

**Unfinished Business — returning wounded survivor:** When the player personally
wounds **three distinct ordinary, hostile enemies below 25% of maximum HP**,
then escapes while each is still alive, one of those enemies may return on a
later scheduled encounter check. Escaping requires moving at least **eight
Chebyshev tiles** from the wounded enemy, leaving its floor, or ending combat
after the five-turn quiet period with the required separation. A continuing
fight credits at most one survivor. Event enemies, ultra-rare beasts, existing
prefixed monsters, special quest targets, stolen-item carriers, guarded
progression-key carriers and other reserved encounter roles do not qualify.
Repeatedly attacking or fleeing the same enemy never credits it twice.

The returning foe is **the original persistent monster**, not a clone: it keeps
its ID, species, equipment and existing abilities, gains the ordinary
**Champion** prefix and its bonuses (including HP scaled from its original
**maximum HP**, not the near-death HP at which it escaped), heals to its new
maximum HP, and receives a random proper name (for example, *Grukhar, the
Unfinished Goblin*). It reappears on a safe, connected, off-screen tile **12–28
path steps** away in a habitat appropriate to its species; it cannot attack on
the appearance turn. If the original enemy has died or no legal
destination/optional threat slot exists, placement waits without duplicating it.
Only one successful return occurs per character. The credited enemy IDs,
identity, upgraded stats, slot use and completion persist through saves and
deterministic replay.

**Hidden Leader — organized Champion escort:** In Cursed World, killing a
real **Champion** while at least **two different living non-Champion followers**
remain within its **Inspired radius (two tiles)** counts as taking down a
group's leader before its protection. Three *distinct* qualifying groups
activate the response; followers credited to one group cannot count again for
another, and special adaptive Champions never qualify. The condition counts
only player-credited kills, not traps or another monster's attacks. Tower-spawned
Champions never qualify for Hidden Leader.

A scheduled special-threat check may then deploy **one Guarded Champion** with
**two ordinary guards** of a single native gang-capable humanoid species
(Goblin, Kobold, Skink or Ratling), in surface, cave or matching ruins habitat.
The group occupies **one** persistent threat slot and spawns connected,
off-screen, far from entrances and other special threats. A shortest route from
the player defines its formation: one guard blocks the route directly in front
of the Champion, and the other usually stands alongside it (or farther forward
when terrain is narrow). The Champion applies its normal **Inspired (+2 ATK, +1
DEF)** aura to guards within two tiles. It holds its rear position while a guard
survives, unless attacked or the player reaches melee; guards pursue with
ordinary AI. Pulling guards away removes their aura bonus, and killing them
frees the leader to advance. Ranged combat, alternate approaches and terrain can
circumvent the formation: guards are **not** a magical projectile shield. Leader
and guard identities, formation and state persist in saves/replays without added
runtime randomness. The player recognizes the Champion by its name and existing
aura.

**Unused Scroll Ambush — cave-exit retaliation:** In Cursed World, spending **at
least 100 actual gameplay turns during one continuous visit to an ordinary
cave**, personally killing a **Goblin, Kobold or Skink during that visit**, and
still carrying **at least two Scrolls of Invisibility or at least two Scrolls of
Homecoming** when emerging to the surface can cause an ambush. One scroll of
each type is insufficient; counts from separate stacks of the same kind add up.
Reading **any** scroll during the character's life permanently disqualifies this
encounter. Merely possessing or identifying scrolls does not count as reading
them. The visited cave can span shallow and deeper floors, but moving between
its stair levels neither resets nor duplicates the turn counter. Crypts, Dwarven
Fort visits and stairs within underground levels do not trigger the cave-exit
roll. The kill count and turns are for the *current cave visit*, not lifetime
Bestiary totals; trap-only kills do not qualify.

At the first qualifying ascent from the cave to the surface, the world makes
**one 20% roll**, increased to **40% when that cave has more than two surface
entrances**. The game chooses the Goblin, Kobold or Skink species the player
killed more often during the visit (ties resolved alphabetically), but skips a
species that cannot form a valid group on reachable terrain near that particular
exit. If successful, **three ordinary, immediately alert enemies** of the
selected species appear as a group, 3–9 cardinal path steps from the cave
entrance and no farther than three tiles from their leader. They use their
normal species abilities and existing sprites, without additional Champion
strength or loot. All spawn sites must be safe, unoccupied, native for the
species, away from sanctuary and transition tiles, and inside the exit's surface
threat region. The entire ambush occupies **one persistent special-threat
slot**. If no safe placement or slot is available, no roll is made; leaving the
cave still ends this visit. A failed roll also ends the visit, so climbing back
into the same cave does **not** permit another immediate attempt. The player
must spend another 100 turns and kill another qualifying enemy on a new visit.
Once it successfully spawns, the encounter cannot repeat during that character's
life. The player sees the same red Ambush! banner used for forest ambushes at
the moment the encounter is announced. Cave-visit identity, last counted turn,
turn count and species kills persist in save/replay snapshots; the chance roll
uses seeded gameplay RNG, independent of transition animation. All thresholds,
odds and group dimensions are stored in `content/adaptive_player_trolling.json`.

**Unused Healing:** In Cursed World, two character deaths while still carrying
**at least two Life Potions each time** qualify a single reward. Using potions
earlier in a fight does not disqualify the player, and both enemy and
environmental deaths count. On the **next scheduled adaptive check that occurs
underground** (caves, mines, crypt or fort), searchable remains containing **two
Life Potions in one stack** can appear on safe, reachable ground at least 10
tiles away, outside sight and at least three tiles from stairs. The player
searches the remains normally to recover both potions; there is no chest. If no
safe space exists, the reward waits for another underground check. The encounter
uses no special-threat slot and never appears on the surface. Its qualification
count, one-time completion and remains all persist in saves and replay.
Permadeath runs cannot meet the two-death threshold for one character.
Death-by-species tracking for Nemesis remains independent.

**Strong Enemy Hunter — opportunist pack:** In Cursed World, deliberately
starting combat against **five distinct, previously unalarmed enemies** whose
combined current ATK, DEF, SPD and GRACE exceed the player's corresponding
combat strength by **at least 25%** qualifies an opportunist retaliation.
The comparison uses the same stat-sum strength metric as ranged enemy AI,
including live equipment and terrain bonuses; enemy-initiated battles, repeated
attacks on the same target, special-event enemies and attacks that do not start
an encounter cannot advance it. A legal melee swing or fired arrow is enough;
the player does not have to win. Progress is attached to persistent enemy IDs
and saved in the adaptive state, including replay snapshots.

At a subsequent **scheduled adaptive check**, **four individually weaker
humanoids of one native species** can gather off-screen on connected, trap-free
terrain. The possible species are Goblin, Kobold, Skink and Ratling; only
species that belong to the current habitat and whose base combat strength is at
most **85% of the player's current strength** are eligible. They keep their
normal combat stats, possible ranged roles and **gangPower** ability, without
extra equipment rolls or artificial damage buffs. The pack is identifiable by
the *Opportunist* name prefix and consists of exactly four members within two
tiles of their anchor. It appears 12–28 cardinal path steps away, well clear of
entrances, sanctuary, active hazards and occupied tiles, and counts as **one**
of the area's persistent special threats. If the habitat, threat budget or
connected terrain cannot support the pack, the encounter is deferred without a
random roll. Spawning uses only the seeded game RNG and can occur once per
character. The player can separate the gang to suppress gangPower, use terrain
to disrupt its shooters, fight or escape.

**Last Survivor — Bestiary retaliation:** In Cursed World, killing at least **20
enemies of one base species** when that species represents **at least 20% of all
player-credited kills** can qualify a once-per-character retaliation. The game
reads the existing Bestiary `killsBySpecies` totals, including prefixed variants
under their base species; trap-only deaths are excluded. Only ordinary hostile,
non-ultra-rare species with a native habitat at the current surface, cave or
dungeon location can form a band. At a later **scheduled 500-step check**, a
reachable group may gather off-screen: **one individually named Last Survivor**
with Champion stats, Champion aura and **50% additional HP after ordinary
modifiers**, accompanied by **two ordinary members of the same species**. The
leader is never below **tier 3** and has stat floors of **80 max HP, 13 ATK, 5
DEF, 6 SPD and 3 GRACE** after bonuses; the companions remain ordinary species
members. These floors prevent a low-tier species from creating a trivial
Champion while preserving species-specific abilities. The group appears 12–28
path steps from the player, outside the viewport or underground FOV, away from
occupied tiles, traps and transitions, and within two tiles of one another. The
most-killed currently placeable qualifying species is chosen, with alphabetical
ties. A species that cannot form a legal band in its natural habitat waits for
another check; no other species is manufactured to fill the gap. Once spawned,
all three use ordinary monster combat and awareness rules: this is a gathered
revenge band rather than telepathic tracking. The leader receives one randomly
selected name from at least 50 unique entries in `content/monster_names.json`
when the band actually spawns (for example, *Grukhar, Last Survivor*). The
selected name is preserved with the enemy in save/replay, while its original
Bestiary species remains available as `baseName` for sprites, kill statistics
and abilities. Name selection uses the seeded gameplay RNG, not cosmetic
randomness or per-frame drawing. The named leader is the final survivor of an
earlier slaughtered band, *not* literally the last member of the species. The
group counts as **one special threat** under the area's lifetime budget; its
participants, Champion aura and completion survive normal save and replay
without a second kill-history ledger. Its threshold, band size, strength and
spawn distances are configured in `content/adaptive_player_trolling.json`.

**Humanoid Hunter — hesitant beasts:** When at least **30** player-credited
kills are humanoids and humanoids account for **70% or more** of all the
player's kills, ordinary living, non-humanoid monsters have a **75% chance to
start an otherwise valid fight** instead of the normal 100%. This check happens
only when an unaware, unalarmed beast first has sight of the player inside its
usual aggression range. A failed attempt costs the beast its action and shows a
visible *Hesitates* cue if the monster is on screen; the next action may check
again. Attacking the beast or alarming it through another mechanic restores
normal retaliation and pursuit. Already-engaged enemies, nonliving creatures,
special adaptive encounters, and ultra-rare creatures are excluded. The
condition automatically stops applying if further kills reduce the humanoid
proportion below 70%. The calculation uses the existing persistent
`killsBySpecies` record and needs no additional kill counter.

**Strange Green Potion:** Drinking at least **20 real potions** (Life, Speed,
Stone Skin, or Berserk) qualifies a one-time unidentified green elixir. The
next eligible scheduled adaptive check places the potion on reachable, empty
ground at least ten tiles from the player, outside underground sight and
away from stairs. It is not placed in a chest, consumes no monster-threat slot
and does not spawn immediately on the twentieth drink. The player must pick
it up manually. The potion has no identification action and its description
does not reveal its effect. Drinking consumes one normal turn. If poisoned,
the player is cured of poison. Otherwise one active temporary debuff is
selected uniformly: rooting, petrification, mummy curse, confusion, weakness,
slowness, drunkenness or an individual temporary artifact stat penalty.
Terrain hazards
and intrinsic artifact curses are not removed. With no eligible debuff,
the potion has a **50% chance of five-turn Confusion** and a **50% chance
of Poison** with its ordinary HP-based duration. Existing status expiry,
curing and save/replay rules apply. If placement is impossible,
the event is postponed to a later scheduled check. The consumed-potion counter
and completed reward are serialized with adaptive state; the final effect is
resolved from seeded RNG when the potion is drunk, never during animation.

**Trap Lure:** In Cursed World, stepping onto **five different real Dwarven
Ruins trap triggers** (including dodged or harmless activations) qualifies a
one-time ground reward. Repeatedly crossing the same mechanism does not increase
the count. A subsequent **scheduled adaptive check in the Dwarven Ruins** can
place **one Life Potion** beyond existing, visible spike traps. The shortest
available route crosses a real spike trigger, but a fully passable, trap-free
walking route must also exist, at most **38 steps** long and **3–15 steps**
longer than the shortcut. The item is at least nine tiles from the player,
outside underground visibility, away from traps, stairs, occupied terrain and
wall-arrow firing lanes. No additional traps or doors are generated; if no
qualifying bypass exists, placement waits for a later scheduled check. The
potion is a normal persistent ground pickup and does not consume a
special-threat slot.

**Drowning Lure:** In Cursed World, **two separate completed crossings** through
deep water that actually inflicted drowning damage qualify a one-time shore
reward. Each crossing must move through at least **two deep-water tiles** and
finish on land at least **three tiles** from its entry shore, with deep water
between both shores; waiting in water, falling through ice alone, or returning
immediately to the same shore does not count. During a later **scheduled
adaptive check** while standing near a qualifying stretch of deep water, a
**Scroll of Homecoming** may be placed on the far shore. The water separates the
player from the item, but an existing **water-free walking route of at most 50
steps** must reach it, at least four steps longer than the direct water
crossing. No swimming or drowning is required to retrieve the scroll: the player
can take the detour, swim, or ignore it. If no valid shoreline and safe detour
exist, the reward is deferred. Both the crossing-in-progress state and
completed-crossing counter persist through saves and replays. Neither lure
consumes a special-threat slot; both are disabled outside Cursed World. The item
kind, thresholds and safe-route limits can be adjusted in
`content/adaptive_player_trolling.json`.

**Unsold Equipment — extra ordinary thieves:** In Cursed World, each newly
visited eligible underground floor (including its cave identity) or surface
region receives **one dynamic thief encounter check**. The normal chance is
**10%**, increasing to **30%** while carrying at least **15 unequipped weapons
or armor pieces** in the backpack. Equipped items do not count; stacked spare
equipment is counted by quantity. The probability is chosen at the instant the
area is first entered, not retroactively when the pack changes. Checks are
persistent, including failed rolls and regions with no legal spawn, so returning
to the same floor or stepping across a boundary cannot farm extra attempts. The
modifier uses only ordinary thief-capable species eligible for the current
habitat/depth and a player-connected location outside sight, at least **10 tiles
away**, not on entrances, traps, items, NPCs, occupied terrain, or in the Temple
sanctuary. The actual spawn tile must also be on **previously unexplored fog of
war** for that exact floor or region; if every legal candidate has already been
discovered, the area's one check simply yields no thief. A successful roll adds
one ordinary monster that uses its native movement, gear, theft and escape
rules and leaves normal loot on death. This is an **ordinary population
addition** and neither consumes the two-special-threat budget nor completes a
once-per-character special encounter. The monster and the checked-area ledger
survive saves and replays. Ordinary worlds do not roll or record these checks.

**Hungry Monster:** Carrying **at least 25 raw Meat or 25 Roasted Meat**
qualifies one special Hungry Ogre or Hungry Cyclops on matching surface terrain,
a Hungry Ogre on sufficiently deep dungeon floors (its normal z:-5 minimum), or
a Hungry Cave Troll on eligible Dwarven Mines floors at its normal z:-12
minimum. The actual creature spawns on a **scheduled encounter check in a
matching habitat**, not when meat is first picked up. Eligible enemies and
positions are selected from the player's connected terrain, outside the current
view, 10–28 tiles away and clear of entrance approaches, traps, props and other
special threats. If no suitable position exists, the event waits; it never
forces a spawn into the player's path. In the Dwarven Ruins it participates in
the ordinary depth-weighted event lottery. Elsewhere it uses the next eligible
scheduled check, respecting the surface-region or underground-floor two-threat
limit. It is one encounter per character, ignoring the ordinary monster
population limit. Spawning is not announced in ordinary message logs before the
player discovers the threat; checkpoint announcements are available only with
adaptive debug logging.

The name uses **Hungry** without granting ordinary monster-prefix powers. Its
starting HP and DEF are multiplied by **0.8**, and ATK by **1.2**, rounded to
nearest integer with at least one point of change for positive stats. Other
natural abilities and attack rules remain those of the species. After spawning
it actively tracks the player and responds to dropped meat using the
scent-driven pursuit rules below. It does not attack in the movement action that
spawns it, and leaving the floor does not create another hunter. The player can
fight, escape, hide or sacrifice meat.

**Hungry Monster — scent-driven pursuit and meat distraction:**

A one-time **Hungry** variant of Ogre, Cyclops or Cave Troll hunts its prey
beyond its ordinary aggression radius. This is a property of the special
encounter, not a new prefix available to ordinary monsters. It keeps the
species' natural melee and ranged attacks; Fear, invisibility, sleep and the
Temple's sanctuary retain their normal priority. The hungry creature can
pathfind around walls and doors on its current floor, but does not teleport
or follow the player between floors. Outside normal aggression range, its
scent-driven hunt uses the **same seeded movement-cadence decision** as
`farWandering`: **40% idle, 20% attempted non-directed roaming, and 40%
direct pathfinding toward the player** per monster action. This shares the
same `enemyFarWanderAction()` roll and the same distant-hunter movement
routine as Forest Spirit and Beast Hunter, but not the far wanderer's random
cross-map destination. Inside the ordinary aggression radius, normal combat
AI takes over without this slowdown. A single configuration at
`content/enemy_config.json → wandering.farCadence` controls all four rhythms.

The player may drop **Meat** or **Roasted Meat** from their inventory to
divert it. A player-dropped pile within **six Chebyshev tiles** becomes the
preferred goal if the creature can walk to it; naturally spawned meat, other
cooked meals, and unreachable piles do not qualify. Reaching the pile uses
ordinary movement. On its next action, the monster consumes **one** piece and
spends **two enemy actions** devouring it, including the consuming action; it
then resumes pursuing the player. It ignores the same pile thereafter so a
large stack cannot pin it down indefinitely. An attempted melee, bow or
Fireball attack interrupts either eating action, including a miss, and makes
it ignore the targeted pile. A fresh pile elsewhere can distract it again.

The currently targeted pile, consumed/ignored pile, remaining eating actions,
and brief attack-driven interruption are stored on the actual monster;
save/restore and replay keep its chosen goal, meal duration and inventory
changes deterministic. Animation timing does not affect movement or
consumption.

**Beast Hunter:** After the player has killed **at least 40 living, non-humanoid
beasts**, making up **at least 60% of all credited kills**, one ordinary native
surface beast becomes eligible for an announced retaliation hunt. It is selected
from **Spineback or Manticore** (tier 4, natural rarity 0.1–0.3, never
ultra-rare), only where that species can naturally spawn. All retain **normal
HP, ATK, DEF, SPD and abilities**. A *Hunting [species]* name and the usual
prefix glow identify the individual; no ordinary prefix stat bonus is applied.
At the next scheduled check on the surface, the hunter appears off-screen on
connected, trap-free ground **12–28 tiles away**, in the current surface region
and away from protected entrances. It starts aware and tries to follow the
player beyond its ordinary aggression range with the **shared far-wandering
cadence**: on every distant hunting action 40% idle, 20% attempted non-directed
roaming, and 40% pursuit pathfinding, configured in `content/enemy_config.json`.
Only within ordinary aggro range does normal, faster combat AI take over. The
player sees a **HUNTED!** cue at activation. It **can lose the trail**: out of
ordinary aggression range, the standard speed-advantage disengagement roll
applies (5 percentage points per SPD, maximum 50% each pursuing action);
invisibility, forest concealment and sanctuary also stop its distant tracking
through existing monster AI. Once unaware, it returns to normal wildlife
behavior and can only reacquire the player under normal combat rules. The hunter
is a genuine, persistent enemy; leaving the level doesn't create another. One
per character, occupying one surface-region special-threat slot. Eligibility
uses the player's existing saved `killsBySpecies` counter, so no separate
persistent counter is needed. The selected enemy, its alert state and the
completed encounter survive save/load and replay. Other beasts and
non-Cursed-World runs are unchanged.

**Forest Spirit — overforaging:** In Cursed World, searching **200 distinct
forest tiles** (including searches that find nothing) makes the Forest Spirit
eligible for one scheduled encounter on the surface. Previously searched tiles
do not count again; eligibility uses the already-persisted surface
`foragedTiles` set rather than a second activity counter. The first
manifestation must occupy a **forest** tile, 10–32 walking steps from the
player, beyond the current camera, on connected, safe terrain, clear of
entrances and other special threats. No suitable forest site or free
surface-region slot defers the event without consuming it. It takes **one
surface-region threat slot** and never spawns a second spirit for the same
character.

While the Forest Spirit is alive, ordinary aggressive living beasts standing
on **forest or ancient-forest surface tiles** become **Agitated**: they detect
the player from **2 additional tiles** away and ignore the Humanoid Hunter
25% hesitation roll when initiating a fight. Humanoids, passive creatures,
special encounters and beasts outside those biomes keep their original rules.
The Agitated label appears in monster inspection. The status is derived from
the living spirit and the beast's current tile, not persisted or applied
individually; leaving forest ends it and killing the spirit calms the forest.
Concealment and sanctuary still work normally. This makes hunting the spirit
or avoiding its forests two different counterplays.

The Forest Spirit is a **tier-four undead** with **90 HP, 13 ATK, 3 DEF, 5 SPD
and 4 GRACE**, without the Ethereal ability. It follows ordinary monster
movement and collision rules, can be struck by mundane weapons and receives
terrain-hazard effects according to the usual rules. It is not a natural spawn.
Its green halo and distinct name identify it, including outside the forest. Its
walking tile uses Dreadling artwork, while inspection and the Bestiary use the
dedicated Forest Spirit portrait. Its species identity is unchanged. At a
distance it stalks with the shared **40% idle, 20% roaming, 40% pathfinding**
cadence configured for far wandering in `content/enemy_config.json`; ordinary
combat AI applies within its aggression range. The standard speed-based
loss-of-trail roll and existing concealment, invisibility and sanctuary rules
still offer escapes.

When the spirit loses the trail (for example, to invisibility or a speed-based
escape), it **stays physically on the map while within 6 Chebyshev tiles of the
player**, even when adjacent. While unaware it cannot track or attack an
invisible player and may wander normally; if invisibility expires nearby, normal
aggression rules can let it reacquire the player. Only when the player and
unaware spirit are at least **6 tiles apart** does the **same living enemy**
retreat into dormancy and disappear from active surface encounters. Descending
underground still withdraws the spirit immediately, regardless of distance. The
threshold is configurable at `forest_spirit.minWithdrawDistance` in
`content/adaptive_player_trolling.json`. The spirit cannot attack during
dormancy. After **100 gameplay turns actually spent on the surface**, it may
reappear at an off-screen reachable location, including outside a forest. If no
safe spot exists, it retries every 10 additional surface turns. The spirit
retains its remaining HP, unique enemy ID, abilities and status; no new threat
slot or kill/drop opportunity is created. Another descent restarts the surface
countdown. Killing it ends the hunt permanently. Dormancy, the surface-turn
countdown and its last counted turn survive saves and deterministic replays;
rendering or waiting in menus cannot advance the countdown.

**Low HP Carrion:** Staying below **25% of maximum HP for 30 consecutive game
turns** makes one special hunter eligible, provided the player is still wounded
when the scheduled check occurs and combat has ended. Healing to 25% or more
resets the streak and prevents a pending spawn. The game selects a naturally
occurring **living, non-humanoid beast of tier 4 or higher** with at least 100
HP and 12 ATK, excluding ultra-rare, event-only, rupture and thief species. The
creature must be native to the current surface biome or underground depth and
have a reachable, off-screen spawn point 12–28 tiles away. Eligible species are
selected by their relative rarity weights. It receives `carrionInstinct` **only
on that individual** (never on the species template), takes the name *Carrion
[species]* and appears with an ordinary prefixed-monster halo. Its existing
abilities, base combat stats and movement speed are otherwise retained. Once
spawned it tracks the player even from beyond ordinary AGGRO through real
passable paths, respecting invisibility, sanctuary and combat rules. The normal
`carrionInstinct` +25% ATK applies only when the player is below 20% HP. The
monster is not teleported into combat and cannot attack during its summoning
turn. The appearance uses a local special-threat slot and is once per character;
an unsuitable habitat or unsafe location defers it.

**Reckless Fighter:** Each time a fight ends with the player **strictly below
10% maximum HP** while carrying at least one Life Potion, add one to the
reckless-fight count. A fight consists of player or enemy combat attack attempts
(melee, arrows or spells) and ends after **five full turns with no attacks from
either side**. A prolonged fight counts only once; dying before the quiet period
does not count. After **five such fights**, a scheduled encounter check may
spawn one strong, native living beast on reachable, off-screen terrain 12–28
tiles away. The beast must be non-humanoid, at least tier 3, with 60 HP and 10
ATK or more. The same exclusions and relative rarity weights as the Low HP
Carrion selection apply.

Both outcomes have **1.8× base HP** (at least **1.25× player maximum HP**),
**1.15× ATK**, **1.3× DEF**, unchanged SPD and a visible prefixed-monster
glow. Each has a **50%** chance, chosen once when the encounter is spawned:

- **Graceful [species]:** GRACE is at least **player GRACE + 2** when spawned,
  making the monster harder to evade with normal timing. Its GRACE is fixed
  thereafter; damage variance remains ordinary.
- **Unpredictable [species]:** Keeps the species' ordinary GRACE, but each
  landed normal melee strike varies between **25% and 175% of mitigated ATK**
  (rather than the usual roughly −45%/+35% triangular spread). The triangular
  roll remains centered on mitigated ATK; it uses one seeded random draw, so
  damage is swingier without raising expected damage. Armor, critical hits,
  blocks and glancing hits still apply in their usual order.

The outcome is preserved by the monster's name and prefix in save/replay.
The hero can heal, fight, escape or use terrain and invisibility as usual.
This is one special threat per character and cannot appear during an active
Low HP Carrion pursuit on the same level.

**Gold Imp:** In Cursed World, carrying **at least 2,000 gold** makes a single
Gold Imp encounter eligible at the next scheduled check in a suitable habitat.
The Imp uses its normal living Imp stats, combat, terrain restrictions and thief
ability, and appears out of sight on safely reachable ground **10–28 tiles
away**, at least 3 tiles clear of entrances. On the surface it spawns only on
natural hill or forest terrain in the player's current region; underground it
respects the Imp's usual depth restriction. It begins an active pursuit even
outside ordinary aggro range, but still respects invisibility, sanctuary, path
blockers and normal defensive behavior. It occupies one optional lifetime threat
slot; in the Dwarven Ruins it competes in the existing equal-weight,
depth-weighted event lottery. The Gold Imp steals once using the normal adjacent
thief opportunity: 8% per eligible adjacent turn, only if it has a legal escape
step. Successful theft removes **10% of the player's current gold, capped at 300
gold**, with the amount rounded down and preserved on the enemy. The original
amount is recoverable from a regular thief bag after it dies; the bag lies on
the floor and requires a normal forage action. The one-time encounter, stolen
coins and threat reservation survive saves and replay; ordinary Imp theft is
unchanged. The Gold Imp has no advance spawn announcement outside debug mode. If
no safe spawn site exists the event waits for another eligible scheduled check.

**Ignored mushroom cleaning:** In Cursed World, three **separate visits to
the Herbalist conversation** while carrying untreated Mushrooms, without purifying
any during those visits, attract a fungal windfall. A visit counts only after
the player leaves the Herbalist's interaction range (or changes levels);
closing and reopening the conversation without leaving is still the same visit.
Purifying at least one mushroom disqualifies that visit. On the next
previously unvisited cave or Dwarven Ruins floor after the third ignored visit,
a group of **six mushrooms (five ordinary, one edible)** appears on safe,
reachable ground in one cluster, outside sight and at least ten tiles from
the entry. The items are real ground pickups, not chest rewards; there is no
monster-threat cost. If a suitable cluster cannot be placed, the event
waits for a later unvisited eligible floor. Previous floor visits, completed
visits and in-progress Herbalist interactions persist through saves and replay.

**Mushroom Prophet:** In Cursed World, collecting **30 ordinary Mushrooms** from
foraging, monster loot or ground pickups makes a unique Prophet eligible on a
**later suitable underground floor**. Dropping and picking up the same mushrooms
never advances the threshold again. The candidate floor must contain natural
fungal growth (cave mushrooms, mine wall mushrooms, or an existing Fungus), and
the Prophet appears on reachable, safe ground within **3 tiles** of the fungus,
at least **10 tiles** from the player, outside sight and away from stairs. It
uses the normal Fungus walking sprite, but has its own portrait and combat
identity: **tier 3, 100 HP, 14 ATK, 4 DEF, 4 SPD**, with ordinary melee attacks.
Once seen, it speaks a warning and gives the player one full action to escape
before pursuing and attacking (described below). Its appearance consumes one of
the two lifetime threat slots on that underground floor; no patch or free slot
means defer rather than force a spawn. In the Dwarven Ruins it enters the same
depth-weighted equal-candidate lottery; in other fungal caves and mines it
activates on the next qualifying scheduled check. All collection counts and the
Prophet's exact warning-turn marker are saved with the corresponding enemy and
restored for deterministic replay; a loaded Prophet cannot repeat its warning.
Ordinary worlds never accumulate this progress.

**Mushroom Prophet — warning action:**

**Mushroom Prophet's warning** is an encounter-specific non-damaging
first action, not an additional attack or a status affecting other monsters.
When the player and Prophet first see one another (not while the player is
invisible), it recites its prophecy and spends that enemy turn without moving
or attacking. The player therefore has a complete next action to flee,
attack first, or reposition; from the next enemy turn onward it follows normal
melee pursuit and combat. The warning cannot repeat through retreat, changing
floors, or reloading, and does not count as a damaging turn. Its turn marker
is stored with the monster and restored with the ordinary enemy state.

**Ancient Scarab:** In Cursed World, digging **35 different sand tiles**
primes an encounter on the **next successful new sand dig** (the 36th). This
is independent of the usual 2% ordinary Scarab dig result and does not replace
normal buried loot. A single named **Ancient Scarab** rises from reachable,
unoccupied sand **4–8 path steps** from the player, outside the Temple
sanctuary. The ordinary Champion modifier is applied first; **HP, ATK, DEF
and SPD are then doubled**, while GRACE and the other base properties remain
unchanged. With the base Scarab stats, the special opponent has **38 HP,
8 ATK, 12 DEF, 12 SPD**. It keeps the Champion modifier's **Inspired** aura
and internal prefix for combat rules, but its visible name and log message
call it an **Ancient Scarab**, never a Champion Scarab. It is
alerted immediately but does not take a free attack during the digging action
that summons it. If no safe reachable sand exists within range, or the surface
special-threat limit is full, the event is postponed to the next distinct dig.
Repeated digging of an already disturbed tile never advances the count. The
count, unique enemy identity, occupied surface threat slot and completion
persist through saves/replays. Ordinary worlds are unaffected.

**Surface threat regions:** The overworld is divided into a configurable
number of approximately equal rectangular regions, with the region count
increasing with world dimensions. At a target span of **96 tiles**, maps of
size XS (184×184), L (260×260), and XXL (320×320) contain **2×2**, **3×3**,
and **4×4** regions respectively. Each region may host at most **two adaptive
special threats for the lifetime of the character**, while separate regions
retain their own capacity. The qualifying player's action chooses the region;
the nearby spawned threat must remain within it. A creature killed in that
region does not free its reservation. Regions use the restored map dimensions
and persistent event counts, so switching floors, revisiting, reloading or
replaying never resets capacity. This changes no ordinary population limit,
site generation, or non-Cursed behavior.

**Trogloraptor mine ambush:** In Cursed World, fully extracting **12 different
mineral deposits** primes a special Trogloraptor at the **13th extraction**.
Striking a deposit without finishing it, cracking an ordinary mine wall, and
repeatedly interacting with a removed vein never advance the counter. A
single ordinary **Trogloraptor (108 HP, 20 ATK, 5 DEF, 7 SPD)** is added on
player-connected dry mine floor beside an intact solid wall, **3–10 path
steps** away and within **10 tiles of the extracted mineral**, clear of
stairs, traps, items and existing special threats. Its ordinary **wallAmbush**
concealment, anticipation warning, reveal timing and counterplay remain
unchanged. The monster does not receive an attack during the extraction that
creates it. On a mine floor above its normal minimum habitat (z:-10) or with
no legal concealed position, the encounter waits until another distinct
mineral extraction. It consumes one of the mine floor's two special-threat
slots, ignores ordinary population limits, and is unique per character.
Its progress, completed state, threat reservation and hidden monster state
persist with saves and replay.

**Uninvited Guest:** After the player **lights an abandoned campfire eight
separate times** in Cursed World, the **next completed lighting** can attract
a mysterious visitor. Relighting the same fire after it goes out counts as a
new lighting; adding fuel, cooking, resting and using a dwarven stove do not.
The visitor appears on safe, traversable, player-connected ground **2–5 path
steps** away and no more than **4 tiles from the campfire**, within sight of
the player; it must respect the same lifetime special-threat budget as its
surface region or underground floor. If no safe spot remains, subsequent
lighting actions retry without duplicating the encounter. The event rolls
**50% friendly / 50% hostile**, once on successful placement, and stores the
result in the monster state. Both versions use the **Uninvited Guest** 100×100
walking tile and portrait. The melee profile is **tier 3, 80 HP, 14 ATK,
4 DEF, 6 SPD** (2 GRACE) with no special combat ability.

The friendly visitor displays a food offer rather than hostility and remains
passive until approached. Pressing **F** beside the visitor leaves one random
cooked meal (Roasted Meat, Baked Potato or Cooked Fish) on the ground at its
feet and dismisses the visitor; the player must pick up the meal manually.
Attacking the friendly traveler forfeits the meal and provokes normal melee
retaliation. The hostile visitor arrives with a visibly drawn blade and a
warning: **it cannot attack on the lighting action**, giving the player one
complete action to retreat before the usual melee AI resumes. Both intentions
are visible through tile feedback, message and enemy tooltip. Encounter
eligibility, the selected outcome, timing, remaining guest and ground reward
survive ordinary saves and replay. Ordinary worlds never track the trigger.

**Debt Collector:** Recovering loot from **10 distinct searchable grave
objects** across the Dwarven Fort and Dwarven Ruins — `dwarvenremains`, Fort
`ruinprop`, or `skeleton` — makes a unique dwarven Ghost eligible on either of
the last two Dwarven Ruins floors. Only skeletons on the Fort/Ruins maps count;
skeletons in caves, the Crypt, mines, and other regions do not. Only searches
that actually recover loot or a progression key count. Empty searches do not
count. Searching an already-looted object never increments the counter. All
grave types share the existing `dwarvenRemainsSearched` save/replay counter;
skeleton loot is unchanged and is not marked as dwarven loot for the Ghost's
payment demand. The encounter uses the same depth-weighted, equal-candidate
lottery and occupies one of the two optional threat slots. It appears on
reachable, trap-safe ground, at least 10 tiles away and outside sight. It reuses
the Ghost walking sprite, its own dwarven-ghost portrait and name, and applies
the Champion prefix twice (93 HP, 21 ATK, 4 DEF, 9 SPD before other modifiers).
It follows the debtor on the current floor via normal monster pathfinding,
when it can detect the player. It demands payment only when visible and adjacent.
Injuring or poisoning it first makes it hostile. While payment is pending, the
collector cannot attack or inspire allies. The player
may surrender the selected loot or gold, or refuse and fight/flee. It cannot
teleport between floors; leaving its floor before contact postpones the demand.

The Ghost selects **one random recovered object** among currently carried
remains items (including equipped gear, gems and ammunition stacks) **and
affordable purses of gold recovered from those remains** (affordability is
checked against the minimum demand, not the original purse amount). Each
original find is one equally weighted candidate, regardless of arrow-stack size
or coin quantity. The ghost does not target an ordinary item merely because its
name matches: items carry an origin identifier, and recovered gold is recorded
by its original find amount. When a purse is selected, the ghost demands the
greater of the original purse amount and **100g**, payable using any current
gold; there is no artificial distinction between physical coins after pickup. An
eligible item stack is surrendered in full. If no recovered items or affordable
remains purses qualify, the demand is **100 gold** instead. The selection
resolves once when the demand begins, never on UI refresh, and stays locked
until the player responds. Paying removes the actual item or gold and peacefully
dismisses the Ghost, without loot or XP. Refusal makes it hostile using normal
Ghost combat, removes its negotiation protection, and enables its single
Champion aura. A single dialog choice is recorded for replay and consumes no
extra turn; the next player action resumes ordinary monster turns. The pending
demand, selected loot or gold-purse identity, loot provenance, recovered-gold
records, searched-remains total and hostility state all survive save/restore
and replay.
When payment is unaffordable, refusal remains available; the dialog cannot be
dismissed without choosing. Ordinary worlds have no such tracking or encounter.

Each distinct successful search counts toward this encounter. Recovered gear,
crystals and arrow stacks retain their dwarven-remains origin while carried,
equipped or dropped, without mixing into ordinary stacks. Gold finds are
recorded as separate purses of their original 5–25 gold amounts and can also
be demanded by the Collector when the player holds enough money. Gold remains
ordinary fungible currency, not a separate inventory item.

**Champion Oculus:** In Cursed World, hitting **four different enemies**
while under the effect of a Scroll of Invisibility, in **four separate
engagements**, qualifies one Champion Oculus on either of the last two
Dwarven Ruins floors. An engagement begins with an attack after at least five
full gameplay turns without any player melee, bow or Fireball attack or a
monster's direct melee, ranged or projectile attack. Misses and blocked
attacks still interrupt the quiet period, but do not count as successful hits.
Multiple hits within one engagement, including multiple targets, extra weapon
attacks and Fireball area damage, count at most once. Reusing an already
counted enemy in a later engagement does not advance the trigger. Invisible
attacks resulting from God Mode do not count. Qualification and engagement
timing persist across saving, replay and floor changes. The encounter shares
the depth-weighted ruins roll, equal candidate weights and two-special-threat
limit with other optional reactions. It appears on path-connected, trap-safe
terrain outside sight, well clear of stairs; failed placements defer the
encounter. The Oculus uses the existing **Champion** stat multipliers and
retains its original **True Sight**, allowing it to see and fight the invisible
player through normal visibility rules. It spawns once per character.

**Fan Club:** Reaching a scheduled check on a Dwarven Ruins floor while wearing
three ordinary randomly prefixed pieces of equipment (weapon, shield, and armor)
with the **same modifier prefix** makes one Fan Club encounter eligible. Its
members are always exactly one Kobold, one Goblin, and one Skink. Each has a
real piece of randomly generated enchanted equipment with the copied modifier
prefix: Kobold carries a weapon, Goblin a shield, and Skink wears armor. Base
gear quality is bounded by the highest tier of the player's three qualifying
items (minimum tier 2, maximum tier 5), with ordinary tier-selection and
modifier rolls. Their displayed monster names echo that prefix (for example,
*Mighty Kobold*), but **no monster-prefix effects are applied**. Their combat
stats change only via the existing enemy equipment scaling and applicable item
bonuses; effects such as MF or XP bonuses are not converted into artificial
combat power. They keep their normal species abilities, including shooter roles.
This is a one-time ambush per character, placed as a group outside the player's
underground field of view, away from stairs and traps, on connected passable
terrain. Its defeated members leave their enchanted gear as ground items to pick
up manually instead of silently adding it to the inventory. Each participant's
special-encounter identity persists through save and replay restoration, so
special ground-loot behavior survives loading. The player can evade the
encounter, engage, or exploit terrain and enemy AI.

**Explorer Galleries — reinforced shooter galleries:** Exploring at least **50%
of the reachable surface** and **actually reaching both the western and eastern
edges, or both the northern and southern edges**, makes gallery reinforcements
possible. Opposing sides use the game's existing persistent world-edge
milestones and their normal boundary settings, so merely revealing a distant
edge on the map does not count. The explored percentage uses the existing
surface fog-of-war and terrain flood fill; God Mode reveals do not activate this
condition. Adjacent edges reached at one corner do not qualify. On the **first
entry to each Ruins floor after qualification**, each intact crossfire gallery
independently has an **85% chance** to reinforce. The upgrade promotes **one
existing ranged guard** to Champion and adds exactly **two real archers** (one
in each barred bay), making a usual gallery of **10 guards become 12**, not 13.
Champion bonuses and the *Inspired* aura use the ordinary prefix rules; the two
extra archers keep normal ammunition, humanoid equipment and ranged AI. The
promoted captain and both added archers must all remain on **previously
unexplored tiles** on that floor. If the gallery has already been discovered and
no eligible unseen guard/bay positions remain, its reinforcement outcome is
locked as spent and will not trigger on a revisit. Added archers still require
clear projectile lines into the aisle and cannot overlap terrain hazards, other
units or items. Cleared galleries remain cleared. A gallery's outcome is
persistent, never rerolled on a return visit, including failed 15% rolls.
Temporarily blocked placement on an otherwise unseen gallery defers the roll.
Reinforcement does **not** consume either of the floor's two optional
special-threat slots, alter dungeon generation, or force the player through
this optional branch.
Reinforcement is not announced in ordinary logs when it occurs out of sight;
debug logging retains its check. Combat alternatives remain fighting through
bars, reaching the side cell, or ignoring the gallery.

**Fireball self-harm lure:** In Cursed World, two separately cast Fireballs
that actually damage the player qualify for a single Scroll of Fireball placed
on a later qualifying underground floor. The scroll lies on a reachable,
trap-free **one-tile-wide corridor** with opposite openings, at least ten
Chebyshev tiles from the entrance position and outside the current underground
field of view. An existing enemy, prop, item or stair cannot be displaced by
it. If no legal passage exists, the reward waits for a later floor change.
The player must approach and pick up the scroll manually. The two self-hits
are counted only when a cast is committed and its damage is resolved; aiming,
canceling, or the number of flame animation frames cannot increment the count.
The reaction consumes no special-threat slot and can occur in an ordinary cave
or dungeon rather than being restricted to the Dwarven Ruins. Its threshold,
placement distance and item kind are kept in the adaptive JSON configuration.

Special equipment rewards are created as ordinary `droppeditem` objects on
reachable, unoccupied ground, rather than being hidden in chests. The player
must pick them up through the ordinary ground-item interaction; items persist
in `groundItems` until collected. When a valid location is unavailable, the
reaction is postponed instead of placing an inaccessible item.

Behavior-dependent reactions, their limits and chosen item or monster pools
are configured in `content/adaptive_player_trolling.json`; the complete set
of playable event IDs is listed once in the spoiler table above. New events
must connect a measurable player behavior to the gameplay hook that resolves
the world response before they enter an optional encounter pool.

**Tester trigger diagnostics:** Saves and replay snapshots contain
`adaptivePlayerTrolling.triggerFlags`, with one boolean for each of **39 tracked
diagnostic IDs**: the active reactions plus an independent Unsold Equipment
modifier and a reserved Relieved Thief placeholder. Scroll Restock uses its
saved completion/counter state rather than its own diagnostic trigger flag. A
`true` flag means the condition was **observed at least once** during this run
(or its event has happened), not that it is *currently* eligible for an
encounter: changing inventory, location, HP or equipment can temporarily
invalidate eligibility. Future, unimplemented reactions remain `false`. Actual
one-time consumption is still represented by `completed`, while counters,
selected events and per-floor threat budgets remain in the same
`adaptivePlayerTrolling` save object. Cursed World alone updates these
diagnostic flags; they are historical observations, so an already true condition
is not repeatedly evaluated. Explorer Galleries separately use the saved
exploration milestone to retain qualification. Logging never consumes RNG.

`content/adaptive_player_trolling.json -> debugTrolling` controls diagnostic
`[TROLLING]` messages (boolean; `false` in the shipped configuration). This is a
**game configuration setting**, not character progress: it is not stored in
saves or replay snapshots. Editing the JSON and reloading the game changes
logging for new and existing characters, regardless of their saved state. For
temporary in-session testing, use
`AdaptivePlayerTrolling.setDebugTrolling(false)` (or `true`) in the browser
console. The override resets on configuration reload, character reset, or
save/replay restoration; the JSON setting then applies. When enabled, the normal
message log reports **the first time each trigger condition is observed**,
scheduled checkpoint numbers, and successful special spawns with location/slot
details. Tester messages use **bold white** text in the game log (including
older entries, which do not fade). Logging does not consume RNG or change
movement, drops, or encounter probabilities. It is inactive in ordinary worlds
because Adaptive Player Trolling itself is inactive.

## Persistence and balance

`buildSaveObject()` stores the full **resolved** `worldTraits` array, including
numeric rolled offsets, names, and optional flavor. `loadGameFromObject()`
reapplies these offsets to a fresh base config without drawing RNG again.
Current-schema data with a single `worldTrait` object is accepted as a
one-element array, and data with neither trait field uses the base config. A
replay initial snapshot is taken after world generation and includes the same
array. Saved map dimensions and terrain are restored from the save; the map is
not regenerated on load. No additional world-size persistence flag is necessary:
`mapWidth`, `mapHeight` and the serialized map contain the selected size. Replay
initial states carry those same dimensions; a permadeath restart reuses the
existing dimensions rather than changing them. Updating base JSON later can
change how a saved offset is interpreted, though the saved map itself remains
intact.

These traits are deliberately high variance. At five traits, stacked increases
to deep monsters and loot may overwhelm a new character or skew progression.
`cold_world` puts freezing near the Temple and reduces safe forage; flooded
caves may impede routes; extra `far` wanderers can add pathfinding work. Age
of Rust makes weak tier-one weapons common without lowering merchant prices.
The cave and fort generation checks still run, but unusual combinations and
small maps should be exercised across many seeds before treating balance or
generation success as stable. Drought can remove safe forage while arming a
larger share of humanoids; its exclusions prevent the strongest resource
contradictions, but other dangerous combinations remain possible.
