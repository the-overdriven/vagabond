# Vagabond TODO

✅ = done

## Easy / quick / ready

Clear enough to work on; some tasks still require investigation or substantial implementation.


🟢 Instant

the old map shouldn't show the fisherman, and foraged/dug tiles, it also shouldn't display the snow biome differently than the rest of the surface

when monsters aggro player in forest the tree should become semi-transparent as when hovering over them

✅ Add an app installation prompt on mobile.

👑 Champions should use the same symbol as their followers, but with a slightly different appearance.

👕 Clean up merchant outfits.

🎒 Standardize the order of buttons in the inventory (?).

📒 Add a graphic for the Dwarven Ledger.

🔢 Display the game version in the bottom-right corner on the home page.

🎨 Change the background when hovering over items in inventory rows.

📜 Scroll of Homecoming and Scroll of Wayfaring: add descriptions explaining what they do when clicking the "?" button.

🛡️ Nerf the Alchemist Vest (HP).

🛡️ Spiked Shield of Selsten | DEF 7, Plague Mail [T3]: Plague Mail should be exclusive to armor.

⚔️ Change the baseValue of weapons.

🍖 Slightly reduce meat drops?

💰 Nerf gold found in chests from 15–30 to 9–30.

👹 Slightly nerf the Ogre: reduce its DEF and lower its HP from 108 to 100.

🪨 Flintstone should be sellable.

🗡️ Lance icon is too short?

⌨️ "Press F" - reword to make compatible with mobile.

🧱 Remove the "Reinforced Labyrinth Stone" tooltip.

💬 Replace: and flees in terror -> and jumps away in terror

🚪 Remove "dwarven" from: You open the dwarven door.

📊 In enemy tooltips, do not display up/down arrows next to enemy stats. The modifiers listed under terrain are sufficient. Didn't we already implement this?

📱 Add an "Other" emoji for mobile, both in the trading interface (and to inventory, if missing)

🌿 Why does the Labyrinth chest contain healing herbs? + add teleport in the Labyrinth that returns the player to the front of the Tower, outside it.


🟡 Medium

📜 Scrolls lying on the ground should not be identifiable from a distance?

🏹 Cannot attack monsters with a bow when they are standing in doorways.

🎣 After completing the Fisherman's quest, the Herbalist's dialogue should be updated.

📦 The chest at the top of the Tower respawns! It should not. Check if this is still an issue.

💨 Evasion should make the character evade to a tile farther away from the opponent. Check if this is still an issue.

💀 The Debt Collector should spawn immediately after its trigger condition is met. Otherwise, the player may forget what triggered the event.

[TROLLING] Condition met: debt_collector. Waiting for a valid opportunity.

🛢️ Barrels should not be rendered next to doors.

👻 Why are there ALWAYS Banshees in the Royal Throne Room?

🛡️ Hold the Line: Gain +1 DEF per adjacent enemy, up to +3. This should be improved. Perhaps +2 DEF per adjacent enemy?

At night, floating crates visible through the fog of war appear to rest on top of the water rather than float partially submerged in it.

💎 Merchants sell only one unidentified artifact. Weren't they supposed to sell one trinket artifact and one equipment artifact?

⚔️ Merchants could sell more non-magical weapons of different tiers.

🩸 Check whether the following combat message ordering issue still exists:

Your Sabre of Sherik outpaces the Banshee's War Sickle, striking again!
Your Lifesteal restores 2 HP!
You strike the Banshee with your Sabre of Sherik for 7. 
It is unclear whether the first or second hit triggered Lifesteal.

🧛 Lifesteal should not work against undead enemies or constructs.

☠️ Add an ability that increases damage against undead enemies.

🔮 Add a new, weak AoE spell.

🌿 Add a special herb that allows Life Potions to be converted into a potion granting a permanent HP boost?

🗡️ Buff the one-handed weapon skill?

⚔️ Weaponmaster: switching weapons should not consume a turn. Didn't we already implement this?

👑 This event takes too long to trigger, or we lose track of its progress:

[TROLLING] Champion leader defeated with 5 surviving followers (1/3).

🏹 Monsters spawned during ambushes can be ranged attackers, but they do not start with their bows readied:

The Goblin puts away its ranged weapon and readies bare hands for melee.

🛡️ Add an artifact that blocks the first enemy strike. Don't we already have one?

🪤 Traps are still spawning in dead ends.

📊 Add the Damage Taken statistic to the highscores.

🎯 Add an artifact that increases the critical hit chance.

🧟 Add a chance for only undead monsters to spawn in the Tower and its surroundings?

🚪 Check the Uninvited Guest event.

🐺 A wolf should only be able to summon another wolf if there are no other wolves adjacent to it.

🏆 Rare trophies should display their source in brackets, e.g. (ASHFANG). This means rare trophies cannot stack.

❄️ Snow-covered hills should be treated as a cold biome. Has this been fixed?

🍄 The Fungus Prophet should react more strongly to attacking fungi than to collecting them. Does it currently react to both?

👁️ Monster invisibility should last slightly longer (+30%), but its duration should also be randomized within a range.

⛏️ Clearing rubble with a Pickaxe should leave debris behind, resembling more broken-down rubble. New graphical tiles are needed for this.

You clear the rubble with your Pickaxe.

💀 Finding nothing inside dwarven skeletons should not count toward the Debt Collector trigger. Does it currently count?

🏹 The number of arrows dropped upon death should vary:

You dropped Arrows where you fell.

🌳 The Forest Spirit should activate later and at a randomized point.

🌱 Rooted: attempting to move should not consume a turn. Check if this is still an issue.

🗿 Add a new monster: Stone Golem.

🏃 Monsters should have a chance to flee if they lose their inspiration after their champion is killed.

⚔️ Rewards should be placed in rooms containing strong opponents.

[TROLLING] Reward placed: opposite_weapon on ruins floor 4; shared reward claimed.

📈 Display skill progression updates in the message log. Perhaps only above a certain skill level or at specific level milestones?

🟢 Add a new monster: Slime.

🦊 Add a new rare beast: Fox Thief.

👹 Spawn a monster that the player has not killed yet. Did we already add this to Adaptive Player Trolling?

🧪 Add an artifact or Potion of Repel that prevents the player from being ambushed.

🏹 Shooting in mines should be three times harder (many more misses), and shooting in caves should be twice as hard.

🌱 Does Rooted prevent using items? It should only prevent movement.

🧙 The Witch does not say anything when she takes away the player's life.

👁️ The activation message for the Guardian of the Deep is not subtle enough, and the event happens too quickly.

The Guardian of the Deep has awakened and is coming for you!

🎭 Perhaps defer the second Adaptive Player Trolling event if another event has already occurred at the same time?

[TROLLING] Checkpoint 3: eligible at this location: hungry_monster, beast_hunter.

[TROLLING] Event spawned: hungry_monster; location surface:0:1,1; used 1/2 slots.

The scent of meat has drawn a hungry hunter.

[TROLLING] Checkpoint 3: eligible at this location: beast_hunter.

[TROLLING] Event spawned: beast_hunter; location surface:0:1,1; used 2/2 slots.

The beasts have noticed your slaughter. A Hunting Manticore is tracking you!

🔴 High

⛏️ Improve the mines.

⚔️ Should different weapon types have distinct traits? For example, blunt weapons could be particularly effective against undead enemies.

🌀 Add a teleport at the end of the Labyrinth that returns the player to the front of the Tower, outside it?

🧱 On the lowest level of the Dwarven Fort, some rooms or passages could be blocked by rubble, since the player loots a Pickaxe on the preceding floor.

👻 Previous Owner: purchased artifacts should be excluded. Remember that it should affect mimics, and that all AoE effects should affect mimics in general.

🏰 Take inspiration from Durlag's Tower?

⚔️ Add dual wielding?

🌍 Surface synchronization: monsters using homeReanchor should also have their home positions re-anchored.

🍄 Eating mushrooms should sometimes cause a bad trip instead of poisoning. Define its effects and duration.

🏃 Add the Coward ability:

👹 Similar to Flee, but monsters can flee even at full HP.

👻 Schpukus could have this ability.

🚪 Monsters with this ability should be able to open doors and flee through them.

👻 Add a new nocturnal monster: Schpukus.

📦 Breaking crates can cause a Schpukus to spawn, but only on the surface at night.

🎨 Creature concept / image generation prompt:

A small, grotesque nocturnal household demon called Szpuk, inspired by obscure Slavic folklore, designed for a medieval Gothic dark fantasy RPG. A bizarre creature no taller than a human knee, with a compact, pear-shaped body covered in coarse, matted black hair, accumulated dust and patches of wrinkled, leathery skin. It has no visible neck. Its disproportionately wide head merges directly into its hunched torso. Two tiny, milky-white eyes peer from beneath heavy folds of skin. Instead of a conventional mouth, it has a crooked vertical slit running down its face. Its short, asymmetric arms end in long, thin, spider-like fingers. Its enormous, disproportionately heavy, knobby wooden-looking feet contrast with its tiny body, producing loud, unnatural thumping sounds as it moves. Fragments of ancient cobwebs, rusty nails, splintered wood and torn fabric are tangled naturally within its fur. Its silhouette resembles a living bundle of forgotten attic debris, animated by a malevolent supernatural presence. Uncanny, primitive, grotesque and mysterious rather than physically intimidating. A forgotten folkloric nightmare, not a conventional fantasy monster. Dark medieval Gothic atmosphere, authentic Eastern European folklore, muted charcoal and earthy brown palette, painterly realism, intricate organic textures, full-body creature concept art, three-quarter view, dark neutral background, distinctive readable silhouette. No skeleton, no ghoul, no zombie, no humanoid anatomy, no goblin, no horns, no glowing magical effects, no oversized teeth, no cartoon aesthetic, no cute features, no weapons, no text.



## Needs refinement

Resolve the design questions in each item before implementation.

- 📲 Add an automatic installation invitation when Vagabond is opened in a mobile browser. On supported Android browsers, offer a button that opens the native PWA installation prompt; on iOS, show Add to Home Screen instructions. Suppress the invitation for installed players and offer it again after seven days if dismissed.

- ↕️ Increase the vertical spacing between “Cursed world” and “Save replay” in the character setup UI (see attached screenshot).

- 🧭 On desktop, position hovered enemy tooltips on the side that leaves the player’s view unobstructed.

- 🧩 Reuse Tibia 7.4+ sprites where appropriate; identify the assets and define how they fit Vagabond’s visual style.

- 🍃 Give grotto caves the mossy cave floor used by Dwarven Fort.

- 🪄 Add a Gnarled Wand; define its stats, source, and any special effect.

- 🧞 Add a Jinn NPC who can either attack the player or grant a wish; define how the player chooses and balance both outcomes.

- 🍄 Add mushroom farms as a location within the grotto; define their layout, inhabitants, and rewards.

- 🔊 Let monsters make audible sounds offscreen, inspired by Tibia; define which monsters, hearing range, and accessibility settings.

- 🗺️ Decide whether reaching the tower summit should reveal or unlock more of the world map, and define the exploration benefit.

- 🧙 Restrict Lich spawns to snowy surface areas early on, then to underground or special locations such as the Tower; define when this transition happens and whether any exceptions remain.

✅ 💎 Add decorative crystals to the Dwarven Fort throne room and put the throne-room treasure behind bars; define access to the treasure.

- ⚔️ Place Adaptive Player Trolling rewards such as `opposite_weapon` in a room guarded by one or more strong opponents. Example observed: reward placed on ruins floor 4, then shared reward claimed. Define guard strength, number, and placement rules.

- 🏃 Give monsters a chance to flee when they lose inspiration because their champion is killed; decide the chance and fleeing duration. When an alpha wolf is killed, surviving wolves in its pack should sometimes flee.

- 🪨 Add a Stone Golem monster; define its stats, abilities, and habitat.

- 💥 Increase rupture damage (value to decide) and show “You avoided damage.” when the player avoids the eruption.

- 🧪 Unidentified consumables ?

- 👑 lever in private chambers opens royal treasure

- 📜 quest log

- 🍄 Add a Fungi Guide book, available to buy or find, with a “?” button on mushrooms for purification. Open design: purification cost and effect. Proposal, not approved: purifying consumes one mushroom and produces a safe but weaker healing mushroom; the book is reusable, and eating untreated mushrooms retains the gamble.

- 🐚 Make Tholosum’s ability more interesting, potentially through corpse eating; decide whether this replaces or complements shellRetreat and how it differs from existing carrion abilities.

- 🪨 Let mine monsters emerge from walls: a finite population placed during generation, with a visible disturbance before emergence and no immediate attack. Larger monsters may destroy walls when emerging; species, triggers and destruction rules need refinement.

- 🦂 Clarify how Amplyg pulls the player and make its message describe the actual action rather than an unexplained “grasp”.

- 💰 Add a rich goblin merchant to the dwarven fort; define stock, funds and placement.

- 💤 Consider sleeping creatures in the mines that can be awakened by mining noise; define species, wake-up triggers, and encounter balance.

- 👣 Make monsters blocked by walls or obstacles pace, search, or reposition impatiently instead of forming unnatural lines at a single blocked tile, including monsters in sealed mining pockets. Isn't that a thing already?

- 🛡️ Add an immunity scroll: choose between invulnerability against the first 5 hits and timed invulnerability for the first 5 turns.

- ☠️ Add protection against poison; define its source and whether it reduces or prevents poisoning.

- 💥 Give a monster a much stronger attack every second attack; consider Vrakeber.

- 🦔 Consider a passive Spineback-like creature that raises its spines instead of attacking and deals heavy retaliatory damage when struck in that state. That enforces timing in combat.

- 🎛️ Add more levers and hidden rooms to the dwarven fort.

- 🪽 Make ranged attacks against flying monsters more punishing; clarify whether “harder shots” means greater damage or greater difficulty hitting them.

✅ Introduce more specific monster families than the broad “living” category.

- 📱 Unify the mobile and desktop rest & cooking interface styles; consider using the dialogue UI as the visual reference.

✅ 🧪 Add gameplay uses for Shed Skin (waterskin?), Chitin (chitin shield? chitin armor?), Blighted Root (gnarled staff?), Spider Silk (cape? hood?), Rare Trophy, and crystals.

- 🟢 Add a Slime monster. Define its habitat and behavior.

- 🧴 Add an Antidote consumable. Define how it interacts with existing poison.

- 🏃 Add rare cowardly monsters that flee and can open doors while escaping.

- 🚪 Consider generating more rooms that serve as routes between other rooms.

- 🦊 Add the Fox Thief (humanoidal) as a rare beast.

- ⏳ Consider adding time pressure for the player. Define what triggers it and how the player can respond.

- 🍄 Give eaten mushrooms a chance to cause a bad trip. Define its effects and duration.

- 🛡️ Add an artifact or potion that prevents ambushes. Define which ambushes it covers.

- 🏹 Make shooting three times harder in the mines and twice as hard in caves. Define how those multipliers affect miss chance.

- 🍄 Decide whether wall mushrooms are mined or picked.

- get inspirations from real life rare animals


## DONE

- ✅ 🩸 Show a red, rising “Ambush!” banner when a forest or cave-exit ambush actually occurs, matching the “Found!” animation.

- ✅ 🖱️ Preload and decode the sword, arrow, and disabled-arrow cursors before gameplay so no crosshair flashes on first hover.

- ✅ 💰 Increase ordinary chest gold rolls from 5–15 to 15–30 gold per chest tier (tier 1: 15–30; tier 2: 30–60; tier 3: 45–90; tier 4: 60–120; tier 5: 75–150). Keep the existing chest loot odds and special scripted rewards unchanged.

- ✅ 🧱 Make rubble unwalkable (and blocking sight) but destroyable with a pickaxe (like a crate)

- ✅ 🏷️ Remove the “reinforced labyrinth stone” tooltip.

- ✅ 🌲 Increase the Forest Spirit activation requirement from 70 tiles to 200 tiles.

- ✅ 🟢 Remove “familiar” from “A familiar green glow rises on the horizon” when the player sees it for the first time.

- ✅ 🏃 Investigate why the Forest Spirit sometimes flees from the player like an ultra-rare beast and fix the unintended behavior.

- ✅ 📱 Replace keyboard-only wording such as “press F” with wording that makes sense also for mobile players.

- ✅ 🦴 Check whether searching dwarven skeletons and finding nothing counts toward the Debt Collector trigger; empty searches should not count.

- ✅ 📒 Remove the spoiler in the merchant quest dialogue that reveals the ledger is on z:-5. Return me in the chat how you fixed the dialogue.

- ✅ 🔥 Allow selling Flint Stone.

- ✅ 📜 Make undead immune to Scroll of Fear. Constructs and non-humanoid creatures should remain affected normally.

- 🗡️ Make the Lance icon longer/larger; it currently looks too short and small.

- ✅ 🪤 Do not render traps at dead ends.

- ✅ Give Ghost the invisibility ability.

- ✅ Change dwarven Crusher damage messages to use “squeezes” instead of “hits”.

- ✅ Rework mine difficulty progression by adding a new first floor: a respite after the fort, with easy creatures such as rats, bats and scarabs, and at most one Giant Spider. Shift every existing mine floor and its tier one level deeper: old floor 1 → floor 2 (early tier), old floor 2 → floor 3 (middle tier), old floors 3–4 → floors 4–5 (late tier). Mines therefore have 4–5 floors, with floor 2 a sharp difficulty increase. Deeper floors remain mostly populated by their own tier, with occasional weaker creatures; stronger species cannot appear above their intended tier.

- ✅ Remove the animated swimming text popup.

- ✅ Rework blind pursuit hesitation using adjacent walkable tiles: 0% when both the monster and player have fewer than 3; 20% when the monster has fewer than 3 and the player has 3+; 40% when the monster has 3+ and the player has fewer than 3; 60% when both have 3+. The monster having 3+ overrides the narrow-player exception.

- ✅ Fix underground surroundings descriptions incorrectly sensing surface villages nearby.

- ✅ Give mines a brown floor (reuse existing brown cave floor img tiles)

- ✅ Show the collapsed mine entrance in red on the map, like other entrances and exits.

- ✅ Investigate and prevent unintended clusters of 3–4 keys spawning in one place.

- ✅ Allow equipping unidentified gear without identifying it: apply its actual effects normally, while curses and bonuses remain hidden in the item description. Equipping alone must not reveal curses or identify the item; observable gameplay effects may still provide clues.

- ✅ Remove the animated “Linked!” and "Swimming" text popup.

- ✅ Rename mine stairs to “Shoddy Mine Stairs” and generate new brownish tile img.

- ✅ Keep both stats and the dwarf name hidden in highscores for an unidentified abacus.

- ✅ Represent dug-out sand tiles on the map.

- ✅ Ensure adjacent doors forming a double-door pair in the dwarven fort never require two different keys; both doors must accept the same key.

- ✅ The dwarven Crusher hits the Minotaur for 56 HP! -> "squeezes" instead of "hit" when its dealt by a Crusher, or find a better more fitting word

- ✅ 🏰 Add a chance for a stove to spawn in the tower.

- ✅ ⛏️ After generating mine chambers, open passages to a few of them so they are already accessible.

- ✅ 🔍 Fix Inspect failing to mention a nearby stove and other objects; investigate the regression where it reports only walls and floors.

- ✅ 🔥 Investigate why extending a campfire disables every option except eating. If an approaching monster causes this, clearly explain the restriction in the interface.

- ✅ 🗺️ Fix the zoomed-in map appearing flattened; check whether the map or the circular player marker scales incorrectly.

- ✅ 🍲 Add fitting food emojis or icons to the resting interface.

- ✅ 💬 Keep animated combat popups visible a little longer and prevent them from overlapping.

- ✅ 🌿 Make brushwood a chance-based foraging reward rather than granting it on every attempt; investigate whether already-foraged tiles can repeatedly yield it.

- ✅ 🎲 Simplify `lootTable` and `additionalLootTable` into a single loot table.

- ✅ 🚪 Add an uncollapsed passage tile.

- ✅ 🥔 Add a small chance to find a potato in a chest or dig one up.

- ✅ 🔍 At fireplaces, use Inspect to search for a potato and the hand action to cook.

- ✅ 🧱 Make stove tiles block movement so the player cannot stand on them.

- ✅ 🕷️ Make Giant Spiders drop a Venom Gland.

- ✅ 🦎 Occasionally place kobolds behind bars instead of goblins.

- ✅ 🍽️ When eating would extend food regeneration beyond 300 turns, show “You are full” and prevent further regeneration stacking.

- ✅ 🏹 Update the arrow cursor immediately after clicking so its enabled or greyed-out appearance reflects whether shooting is possible.

- ✅ 🔥 Make abandoned campfires more common and allow some to spawn on z:-2.

- ✅ 🏷️ Keep food names separate from their effect descriptions: “Roasted Meat ×19” should not include “13 HP over time; faster while resting” in the name.

- ✅ 🐟 Place fishbones near the Fat Slurper's spawn location before it appears.

- ✅ 🚪 Add a separate graphic for a breached prison door.

- ✅ 💾 Investigate why the Save Game button appears before starting a game.

- ✅ 🏹 Check whether prefixed bows can appear as loot.

- ✅ 🗑️ Add more trash, including eaten fish remains, behind bars in goblin galleries.

- ✅ 📦 Add destroyed crates to dwarven rooms.

- 🎨 Review the new object graphics in `D:\Dropbox\PROJECTS\VAGABOND\new objects graphics\` for integration.

- ✅ 🦂 Scorpion, Manticore, Wyvern, Alacran and Xibal have the poison ability. Each melee hit dealing positive damage has a 30% seeded chance to poison a surviving player, including damaging glancing hits ->make glancing hits non-poisonous

- ✅ 🏷️ You dropped Scimitar of Thingar where you fell. - it should not reveal the name if it was unidentified !!! same for dropped items reported in the Graveyard (Dropped item: Scimitar of Thingar (???))

- ✅ 🐍 The Snake dropped Unidentified Quilted Armor. - remove artifacts from non-humanoids

- 🖼️ add background to tower (and dwarven fort ruins)

- ✅ 🏹 You strike the locked dwarven door with your Short Bow, but it holds. -> bow should be excluded

- 🌊 scroll of water walking

- ✅ 🧭 You notice an impassable mountain to the north and west, something to the northeast

- ✅ 🐸 "The Giant Toad crouches to leap toward the marked ground!" -> rewrite

- ✅ 👻 duchy nie powinny sie spawnowac na powierzchni

- ✅ 📱 on mobile: replace weapons shield armors supplies with existing corresponding emojis/svgs, supplies should use an apple emoji

- ✅ 🏹 it should a consume a turn when a shooter monster switches from melee to arrows/stones and vice versa (should log what they do in msg log, what they equip - but do not reveal any prefixes!)

- ✅ 📱 on mobile tapping after autopath should repath

- ✅ 🖱️ on desktop moving should remove autopath, only moving mouse to new tile redraws autopath

- ✅ 🐗 no-bg boar is missing! - is it?

- ⛏️ deeper mine level: more and more convoluted

- 🧲 autopick up option

- ✅ 🗂️ Add tabs to the trade UI on desktop.

- ✅ 👣 When autopath targets a monster, hide the footprints overlay on the monster’s tile so it does not cover the monster graphic.

- ✅ 💬 Reword “Ask about predator” so the dialogue option gives less away.

- ✅ 🔖 Mark items the player sold to the merchant with an emoji or symbol in the trade UI.

- ✅ ⚓ During surface sync, re-anchor monsters that use `homeReanchor`.

- ✅ 🏆 Report skill levels and the Life Potion count in Supabase highscores. (Client and migration prepared; apply `supabase-highscores-skill-details.sql` before deployment.)

- ⛏️ Allow mining on z:-2.

- ✅ 🗨️ Remove stat modifier arrows from enemy tooltips and keep the modifiers listed under Terrain.

- ✅ 🦇 Keep bats and rats spawning on deeper mine floors at lower numbers.

- ✅ 🌱 Make Rooted prevent movement only, allowing item use.

- ✅ 🚪 Change “You open the dwarven door.” to “You open the door.”fffff

- ✅ 📖 On z:-5, spawn a monster the player has yet to kill, based on the bestiary. Exclude mine monsters and ultra-rare monsters. Decide what happens if no species qualifies.

- ✅ 👑 On the surface, surround tier 1–3 champions with 2–3 monsters of their kin.

- ✅ 🪤 Increase the number of spike and wall-arrow traps in the Dwarven Fort from 2–4 to 4–10 per floor, counting both types together. The player must be able to bypass all trap triggers and still reach the stairs, keys, and other progression-critical locations. Place fewer traps if adding more would block those routes.

- ✅ 🟩 Make the green square map marker the same size as the stairs markers.

- ✅ 🐻 Increase the minimum distance required for Bear and Minotaur charges by 1 tile. (Boar is the in-game charging creature.)

- ✅ 🎣 Have the Fishing Hermit comment on the character's swimming when spoken to after learning to swim.

- ✅ 💬 Rewrite “I will watch your footing.” in the Fishing Hermit's dialogue so it sounds natural.

- ✅ 🌊 Use “shore” in the Fishing Hermit's line “Start on a solid bank close to me.”

- ✅ 🗺️ Add a reset-view button to the side minimap that recenters it on the player and resumes following after manual panning.

- ✅⚙️ Investigate whether Crusher deaths fail to register in Supabase highscores and check the returned error. (Client submission path checked and error diagnostics added; verify the actual Supabase rejection / cause and position constraints before closing.)

- ✅ 🎞️ Lower the “Found!” animation slightly and keep it visible longer before it fades.
- ✅ 🗣️ Change “and flees in terror” to “and jumps away in terror.”
- ✅ 👣 Investigate whether wandering monsters on lower levels actually move and fix them if they do not.
- ✅ 🌳 Prevent flowers and other decorative props from rendering on trees and hills.
- ✅ ✨ Show an animated effect when a monster drops an artifact or a drop below 10% (including rare high-strength prefixes on low-tier gear).
- ✅ 🪓 Remove misleading “You open a new route.” messages when mining on the surface; report cleared boulders instead.
- ✅ 🏃 Clarify the “Thin their numbers” reaction: what triggers it, and what is its chance to occur?
- ✅ 🍺 Add alcohol to the Dwarven Fort, including barrels; decide whether barrels are decorative, searchable, or usable.
- ✅ 🔥 Add wall torches to the Dwarven Fort.
- ✅ ⛏️ Add more mine tunnels that require digging to reach; define their generation and how players can discover them.
- ✅ 🧱 Improve transitions between water and other tile types so their edges connect cleanly.
- ✅ 📈 Report skill increases in the message log; consider logging them only above a certain skill level (threshold to decide).
- ✅ ✨ Artifact rework — replace some passive bonuses with tactical abilities and meaningful trade-offs.\
- ✅ 🛢️ find purpose for barrels
- ✅ 🤼 Give Marsutal the wrestler ability; clarify the intended behaviour and interaction with burrow.
- ✅ 🐉 Reduce Wyvern DEF from 6 to 2.
- ✅ 🔥 Increase campfire monster-attraction range from 8 to 16 tiles.
- ✅ 🙈 Grant monsters with the Blind trait an additional 15 XP.
- ✅ 🧊 Turn ice or cracked ice into water when all 8 neighbouring tiles, including diagonals, are water.
- ✅ 🦴 Make dwarven remains searchable once for gold, arrows, crystals, or a weapon, armor, or shield; exclude pickaxes.
- ✅ 🏹 Add the tier-3 Hunting Bow (7 ranged ATK) and move it and the Short Bow into `ranged_weapons.json`.
- ✅ 🐀 Give tier-1 surface monsters a 10% chance and tier-2 monsters a 7% chance to spawn in groups of 2–3, with companions added on top of the normal population budget.
- ✅ 🕳️ Add a 40% chance for a one-way hole on z:-2 leading to the Dwarven Fort entrance on z:-3, with a confirmation warning before jumping and return via the main gates.
- ✅ ↔️ Add a power attack that allows the target to sidestep; define the warning and response window.
- ✅ 🕳️ Add a tower cellar (small labyrinth, inspirations from tibia?)
- ✅ ✨ Rework artifacts: replace some passive bonuses with tactical abilities and meaningful trade-offs.
- ✅ 🗡️ Add a chance to disarm, dropping the equipped item onto the ground. Define who can disarm and how the chance works.
- ✅ 🏷️ Add an item named after the main hero. Decide how the item earns its name.
- ✅ 🥔 Review whether a chest can award a bonus Potato alongside its main loot, and make the message clear if both rewards are intended.
