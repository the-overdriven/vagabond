# Vagabond TODO

highest prio: deeper dungeons for endgame

✅ Rabid should give a smaller SPD boost (bonus capped at +10)
✅ are skeletons under fog of war not darkened like other props? what other props are not darkened? (all remembered ground props/decorations now match terrain fog)
✅ freezing not severe enough: -1hp every 4 turns, not 5
✅ unburrow should not work under crystals! in general, it should not be possible to unburrow beneath a non-walkable tile (also solid props)
✅ The mobile interface (for cooking, crafting) can be the same as on desktop (with a unified style), or it can be similar to the dialogue UI, crafting leaves a gray background in the border for some reason...
✅ reduce all meat drops? don't guarantee it. make it 80%
✅ lifesteal should not work against undead and constructs - check if still a thing
✅ there should be no chests in dwarven mines!
✅ Traps should deal more damage, roughly 2 more on average, but with a wider damage range. (spike 10 ATK, arrow 12 ATK, 65% variance)
✅ chance to find a spell scroll should be slightly increased (check chests in dwarven ruins) (10.35% per pool, 20.7% total)
✅ lich's death bolt can ignore obstacles (except walls) - does it work like this already? (now does)
✅ digging in sand should consume 5 turns
✅ charging enemy should be subject to backtrail spikes
✅ animated weapons should show their names in the tooltip on hover instead of the currently displayed generic "Animated Weapon" (do not reveal full name if it's an unidentified artifact)
✅ yeti should not never spawn in dwarven fort ! it has "biomes": ["snow"], so why did it spawn? (natural spawns exclude it; Earthmaw remains unrestricted by design)
✅ the green re-color of the water emoji used for poisoned weapons on mobile (Android) doesnt seem to work (inline SVG droplet)
✅ picking up ruby wands should make the regular gear pick up sound (all loose wand pickups)
✅ improve gas chamber: +1 chest tier cap 5; gas confuses non-undead/non-construct actors for 5 turns
✅ swamps and swamppool should show status in left bottom corner, sometimes it doesnt? check (also when SPD floor absorbs the penalty)
✅ 📦 The chest at the top of the Tower respawns! It should not. Check if this is still an issue. (verified persistent: no current respawn path; regression passes)
✅ forest ambush cooldown now blocks all 60 following actions (the triggering move's turn increment no longer eats one turn)
✅ commanded creatures and their enemies animate their attacks in both directions (melee lunges and ranged projectiles)
✅ only empty dwarven ale barrels rotate onto their side; full and partially used barrels stay upright
✅ Wayfaring can return to a recorded maze tile even while the basement gate is sealed

! fix hole in sand img

clean up domain relationships. one ability can be in multiple domains! draw graph and check

wallAmbush should ambush from wall, not from floor! and and more monsters that erupt from wall

magic protection scroll
exorcism should deal more dmg against undeadc

random
add HP bars to symbols that can be toggable

improve skills: two-handed weapons should also add AoE dmg (to monsters that are standing adjacent to player) after skill lvl 50, proportional to skill level, starting with 10% of dmg dealt, 50% at skill lvl 100
improve skills: one-handed weapons should also increase grace after skill lvl 50 by 1, by 2 after lvl 75, by 3 on lvl 100
improve skills: Marksmanship should also increase dmg, +1% per every skill lvl, rounded up
also, increase base arrow dmg range by 50%

✅ when delivering old hunter quest, he should comment on what was delivered!

You broke away from the Oculus without slaying it. -> this triggers only if I fought a monster, but not when I didn't deal any hit, it should also trigger when I ran away without a fight

artifact: all hits always connect (for you AND for enemies, good for def builds)
Men call it holy, yet the beasts sense what men do not.
mysteriando: digging grave can do sth
add weapon prefix to increase crit? deadly? grim?
wandering monsters that dont have snow biome should avoid snow
✅ coward monsters, one dies or receives a strong hit, others flee for 3-4 turns
artifact power on hit and on being hit
add monster prefixes sleepy, vigilant, clumsy/graceful - grace modifiers, scrawny - atk, - def
item gaudy prefix: aggro +1
add deers. passive but run away
✅ dying should close inventory - check if still a thing
more use for tracking in dwarven ruins?
the brown cave floor is not exactly seamless - change it?
more procedurally generated NPC ?
immersive monster sounds (from offscreen), i.e. wolves howl in distance before they show up on screen
✅ remove tooltip from Emergency Valve
bulgy fungus: nearby creatures receive dmg
Diseased status: healing received −50% for 10 turns.
healer monsters, heal others of same type
poison field, fire fields, etc.
add silk slug (drive), add golem
✅ spike trap doesn't make any sound, should do the piercing sound
metabolism slower/quicker: faster regen, but you get cold and poisoned faster
dwarven mines 2.0
quest log
do we have the scroll of water walking? we should have the power already.
✅ on mobile, remove the small window that shows the dropped item.
there might be some beasts left that don't drop anything. add feather to some enemies loot. harpy?
un-nerf arrows, increase dmg x3, but decrease hit chance? shooting in mines and dwarven ruins should be harder.
scroll of immunity (first 5 hits invincible) or scroll of timed immunity (first 5 turns invincible)
add uncollapsed passage tile (small rubble / debris)
Hit 95%/100% (hit to chance them / their chance to hit us)
time pressure on player: the more time u spend on a level, the higher chance monsters will learn your whereabouts. The longer the player stays on a level, the more likely its inhabitants are to discover where the player is. The dungeon gradually becomes aware of the intruder.
swap hole to dwaren fort img
✅ You dropped Arrows where you fell. - the number should vary
revisit merchant's quest (text)
lance icon too short, wand icons too long
swap travelling/village merchant appearance
item prefix affinity
fix potion img sizes (yellow, red, green)
Spells that deal directional damage
✅ improve tower (tp at the end, ability to return once the doors are locked, lich teleports player to maze-only if lever was pulled and labyrinth is open, Gargoyles at the top of the tower should always be champions)
backtrail is too op?
✅ village merchant sell only one unidentified artifact, wasnt he supposed to sell one trinket artifact and one gear artifact? check if still a thing
black monolith shouldn't spawn in the middle of mountains (should be accessible from temple)
Windwalker: The ice beneath your feet never breaks.
take a rare hunt -> ask for quest
Artifact: Immunity to poison and poisonous mushrooms (they neither heal nor harm you, edible mushrooms still heal)
✅ Fisherman "Help with empty nets" dialogue option should appear only after tapping on "Talk"
✅ when dead tree spawns on swamppool, it should be submerged
sleeping monsters can sleep also underground and in the tower (but smaller %)
when synchronizing surface, wounded enemies might heal (but not 100%)
✅ weaponmaster should also prevent consuming turn when (re)equipping weapons
slightly too many humanoids have gear
supabase: slain by: ... at .... (z level)
monster AI: they try to surround you
enemies with natural biome taiga (like i.e. harpy) should not receive penalty from taiga
Riposte usage unclear
named ghost should wander around artifacts, or pick them up
take up to 50% extra melee or bow damage -> just damage (reword, needed?)
add torches, vampires flee from light, you can light up torches in the fort, reduce darkness from 8 tiles to 4 tiles and add torches
jump animation
"the curse is lifted" text - wasnt added already?
✅ herbalist emoji show multiple for batch life potions
animate our char when idle? stretch vertically?
dwarven fort: some rooms are a bit too big and empty, decrease size cap?
✅ "gallery guards are alerted" - remove
make oculus drop far sight spell scroll
add spell scroll: true sight (removes invisibility) and also add it to oculus
✅ The Life Potion should always appear at the top of the Supplies list.
A well in the Dwarven Fort where the player can refill their waterskin. One per whole fort.
A potion that temporarily grants protection against projectiles.
Borrowed Time should activate at a less predictable moment.
add time stop spell (as time shift but without debuff)
add red carpet to dwarven fort royal throne room
dwarven crusher crushing sound
collected gem silhouettes leftover are still a thing (when it's next to a light of another light source)
add one procedurally generated beast (random appearance and random abilities)
✅ closing door should not be possible when there is an item laying there on that tile
dwarven fort: each room should have slightly different floor tiles
allow making torches and arrows at the workshop
- Brushwood + Iron Piece: iron-tipped arrows.
- Brushwood + Feather + Iron Piece: higher-quality arrows.
ability: Cripple, low dmg but decreases SPD (so that u can run away)
check uninvited guest
travelling merchants sleep at night?
✅ "the other travellers" -> "the others"
dropped items should rotate? and land on other tiles?
cursed items (50% of them) could be named after dwarves but only those that have negative trait: cursed, shady, itp.
when having less than 20 artifacts, new rolled artifact should not have already rolled power (roll again, if it has).
✅ log Did you know? into msg log. and show it only above 1000 turns to synchronize.
✅ ✨ XP to Next Level -> XP
✅ flying monsters at night can fly when they aggro player
cursed gear after UNcursing (at the witch) should replace the prefix "Cursed" to Uncursed
The more items you carry, the higher the chance of the ice breaking?
-2 caves that connect can sometimes be connected with water tiles instead of cave floor tiles (20% of the time)
champion should work within family only
✅ summoned stone should last longer
add broken pillars
A spell/curse that makes the monsters on a given level know where the player is!
Wands can be recharged with matching stones.
Bloodpact should be changed
it should be easier to hit/shoot unaware enemies
witch: any domain can be selected without scroll

You bash the Imp with your shield for 5 damage!
You have slain the Imp!
You gain 50 XP.
The Imp dropped Unidentified Tunic.
the tunic landed in my backpack, it should have landed on the ground


meat description doesnt make any sense
grounding spell doesnt show which enemy was affected!
rabid SPD bonus on prefixed rabid monster is too wild
This is separate from... - delete!

my dmg stat (in char sheet) doesnt reflect this
Duelist: With a one-handed melee weapon and no shield, deal +0.75% melee damage per point of One-Handed proficiency (up to +75%).

You have slain the Hungry Ogre!
You gain 62 XP.
Backtrail punishes your pursuer!
- order of these msgs is wrong, "Backtrail punishes your pursuer" should be printed before the ogre even receives the damage

✅ trivia msg should appear only above 1000 turns and be logged into msg log


potential refactoring (28 Sep 2026)
Rendering → src/render.js 1,753 lines
Combat and enemy turns → src/combat.js / src/enemyAI.js ~1,306 lines
Merchant and services → src/trade.js 660 lines (make trade and services dynamic, not tied to NPC)
Minimap and full-map UI → src/mapView.js 381 lines
Old Hunter quests → src/hunterQuests.js (+make generic, so that other NPC can use it)

!1 [text] 📝 "dwarven remains. Dwarven remains lie amid the abandoned settlement."
!1 [text] 📝 old dwarven remains -> too generic sometimes
!2 [graphics] 🎨 there are no tiles for fortifications (ruined defensive positions) and broken-down door on floor
!3 [monsters] 👹 add silk slug
!3 [ui] 🖥️ bestiary sort by name,strength,amount + show amount on mobile

need to refine:
!3 [combat] ⚔️ add bulgy fungus monster: similar to fungus but nearby creatures receive dmg when it dies
!2 [ui] 🖥️ enemy tooltips on desktop should appear automatically (add HP bars to symbols/glyphs, can be toggable, only on desktop)
!2 [rendering] 🎨 hole in sand should be smaller (manual)
!2 [immersion] 👂 feat: monsters that are close make sounds, to warn player (log), you hear... + you hear footsteps
!1 [worldbuilding] ⛏️ "we must dig deeper" written in dwarven ruins (before grotto)

------------

low prio:
!2 [worldgen] 🌍 feat: add friendly animals near the village (random)
*!1 [gear] ⚔️ feat: add prefix "Light" or similar to weapons (grace +1)
*!1 [gear] ⚔️ feat: add battle hammer (one-handed)
*!2 [animals] 🐾 feat: add domesticated animals that protect against wild creatures, e.g. a cat attacking rats, bugs, and bats; a dog attacking wolves and goblins; a rare goat eating poisonous mushrooms; a sheep that can be sheared for wool to improve armor protection against cold
*!2 [animals] 🐾 feat: tamed cat/dog/goat/sheep
*!2 [character] 🧍 feat: inspect player (p) should tell sth about player, experience HP, worn gear, how heavy backpack is, how char feels. OR clicking on player. hovering over player should show the tooltip with worn gear (paper doll) and avatar? and name.
*!2 [map] 🗺️ feat: custom map markers
*!2 [mystery] ❓ mysteriando: digging grave can do sth
*!2 [survival] 🔥 feat: add a way to protect against freezing, i.e. Barbarian Fur
*!3 [architecture] 🏗️ refactor: Separate game state from game logic

------------

more difficult:
!3 [immersion] 👂 wolves howl in distance before they show up on screen
!3 [items] 🎒 Gaudy item: aggro +1
!2 [ai] 👂 make monsters blocked by sealed mine walls pace or shift position impatiently instead of forming straight queues
!2 [lighting] 💎 let sighted monsters detect a player more easily when standing in exposed crystal light
!3 [mysteriando] ❓ the shoddy staircase in crypt should be unlocked by stepping on a pressure plate?
!3 [npc] 🧙 herbalist has a small chance to reveal fisherman dialogue: We're a tight-knit community, though my brother prefers his nets to our company. Lives far from the village in <direction>. If you find him, give him my regards. (or cousin instead of brother), + !1 [npc] 🧙 witch is a crazy niece of hunter
!3 [npc] 🧙 feat: new NPC: blacksmith to improve weapons, or witch to enchant them (for a fee), witch gives a reward choice, The witch has a crystal ball that can give the player cryptic clues about the location of a monster carrying good loot - specifically, hints about which direction to travel? witch can enchant items, but also remove curses and identify artifacts
!3 [permadeath] ☠️ dying on permadeath should wait for player input before showing race selection for new char
!3 [status effects] 🌀 Diseased: healing received −50% for 10 turns.
!3 [terrain] 🏞️ feat: More terrain effects beyond forest concealment
!3 [ui] 🖥️ small health bars above enemies?
!3 [ui] 🖥️ tooltips on desktop should appear on the left side above canvas and also when fighting
!3 [worldgen] 🌍 volcanos shouldnt spawn in the cold north
!4 [enemy affixes] ✨ new monster affixes: scrawny - atk, - def, clumsy/graceful - grace modifiers, sleepy, vigilant
!4 [enemy AI] 🤖 wandering monsters that dont have snow biome dont go to snow tiles
!4 [enemy AI] 🤖 optimize: set up far wandering enemy destination on world gen before player makes a move?
!4 [monster abilities] 👹 healer monsters, heal others of same type
!3 [monster abilities] 👹 banshee can heal

!4 [enemy abilities] 👹 monster ability: cry for help (on low hp?)
!3 [monsters] 👹 add deers. passive but run away
!4 [permadeath] ☠️ starting a second game on permadeath world should respawn enemies underground?
!4 [rendering] 🎨 - animation refresh rate on mobile is too slow. when walking I see fungus some item or unmoving creature glyph blinking
!4 [simulation] 🌐 feat: the world should feel like it lives its own life, i.e. world changes, wandering monsters, fighting monsters, wandering NPC and monsters
!4 [status effects] 🌀 haste (increase speed)
!4 [status effects] 🌀 blindness (reduced fov)
✅ !4 [status effects] 🌀 feat: add stun (enemy doesn't do anything for x turns - can use it to escape)
!4 [supabase] 🗄️ how come turn count is lower than steps taken on supabase?
!4 [tracking] 🐾 tracking is not useful enough? i.e. add where the stronger mobs are, where the weaker ones are, and where there's no one around
!4 [worldgen] 🌍 set up far wandering enemy destination on world gen before player makes a move? to optimize
!4 [worldgen] 🌍 feat: special locations? akin to H3, i.e. special tree, cave with passage to vast grotto (!), shipwreck, dwarven ruined fort, pyramid, witch hut, observatory, abandoned campfire, dead body
!5 [combat] ⚔️ some weapons (only two-handed weapons?) should deal AoE dmg, think of name
!5 [fishing] 🎣 catch fish in river, stones or biting fish in river
!5 [fov] 🔦 - fov: add light sources (like torches to increase pov, or light scrolls)
!5 [stealth] feat: add steal/stealth mechanic?
!5 [terrain] 🏞️ poison fields
!5 [worldgen] 🌍 guarantee some islands with treasure chests?
!6 [balance] ⚖️ - balance: Give Merling a reason to seek water: submerged chests, rare fish / meat, underwater caves, sunken artifacts, Merling can cross deep water, i.e. dive with F to get sunken chest
!6 [economy] 🪙 prosperity: clearing monsters in the vicinity of the village adds some items to merchant
!6 [npc] 🧙 procedurally generated NPC ?
!7 [enemy AI] 🤖 monster fight each other (only when player near? they leave bodies?)
!7 [skills] 📚 skill: butchering
!8 [architecture] 🏗️ refactor index.html (extract more files: render.js, combat.js, enemyAI.js, trade.js, mapView.js, hunterQuests.js)

!3 feat: grottos eventually found via dwarven fort
!3 feat: Monsters can fight monsters when they walk into each other aggro range (only when player is within radius), if one is killed they drop loot on the ground
!4 feat: randomly appearing ghost (far away) to freak player out (in mysteriando)
!3 feat: add physical wounds / states:
  - ✅ bleeding: lose 1 HP per turn until healed
  - cursed: random stat is halved until cured
  - burned: lose 1 HP per turn until healed, ATK halved until healed
  - frozen: cannot move or attack for a few turns, SPD halved until healed
  - paralyzed/webbed

-----------------ARTIFACTS-------------------
- !2 [artifacts] feat: change ATK/DEF knowledge artifacts + their descriptions
- !3 feat: revise curses, curses ideas:
  - The HP loss curse stops while you're at full HP.
  - Hungry ... - you randomly lose 1 herb/mushroom/meat/berries
  - missing an attack hurts you (critical miss)
  - paralyzed fear - being close to enemy slows you down
- !3 feat: artifact ideas. add more artifacts bonuses and curses:
  - artifact modifier idea: boost equipped gear
  - curse idea: enemy increase aggro
  - Charismatic ... - decrease merchant prices
  - wind walker - no SPD penalty on terrain
- !2 feat: artifact synergies:
  - Dancer's Ring - If your attack delay (grace) is ≤2, +2 SPD.
  - Rapier of the Gale - If your SPD exceeds the enemy's SPD, +2 ATK.
  - every speed penalty gives additional DEF
  - The Glass Cannon: +4 ATK while wearing no (heavy) armor and shield and when low on HP
  - being hurt attracts certain/all enemies
  - artifact idea: all hits always connect (good for def builds)
- !3 feat: make descriptions more coherent with bonuses - already done, can be extended:
    Guardian artifact
      Mechanics tend toward:
      DEF
      HP
      shielding
      protecting
      retaliation
      Description language:
      oath
      watch
      guard
      sentinel
      gate
    Haunting artifact
      Mechanics:
      SPD
      awareness
      enemy manipulation
      HP sacrifice
      Language:
      whisper
      dead
      shadow
      memory
    Greed artifact
      Mechanics:
      gold
      MF
      loot
      merchant interactions
      Language:
      coin
      hunger
      wealth
      hoard
    Knowledge artifact
      Mechanics:
      identification
      map
      enemy information
      sacrificing HP for power
      Language:
      forgotten
      scholar
      eye
      truth
    The treasure hunter
      MF artifacts + Greed curse + gold-based artifact.
      The player becomes increasingly wealthy but increasingly vulnerable to the curse.
    The hermit
      Light armor + forest artifact + stealth/invisibility effects.
      Excellent at avoiding fights, weaker when cornered.
    The cursed scholar
      Knowledge artifact + identification/map effects + HP sacrifice.
      The player intentionally accepts danger in exchange for information.



✅ = done

## Easy / quick / ready

Clear enough to work on; some tasks still require investigation or substantial implementation.


🟢 Instant

✅ Add an app installation prompt on mobile.

the old map shouldn't show the fisherman, and foraged/dug tiles, it also shouldn't display the snow biome differently than the rest of the surface

when monsters aggro player in forest the tree should become semi-transparent as when hovering over them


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

🗡️ Lance icon is too short?

⌨️ "Press F" - reword to make compatible with mobile.

🌿 Why does the Labyrinth chest contain healing herbs? + add teleport in the Labyrinth that returns the player to the front of the Tower, outside it.


🟡 Medium

📜 Scrolls lying on the ground should not be identifiable from a distance?
!4 feat: unidentified scrolls/potions

🏹 Cannot attack monsters with a bow when they are standing in doorways.

🎣 After completing the Fisherman's quest, the Herbalist's dialogue should be updated.


💨 Evasion should make the character evade to a tile farther away from the opponent. Check if this is still an issue.

💀 The Debt Collector should spawn immediately after its trigger condition is met. Otherwise, the player may forget what triggered the event.

[TROLLING] Condition met: debt_collector. Waiting for a valid opportunity.

🛢️ Barrels should not be rendered next to doors.

👻 Why are there ALWAYS Banshees in the Royal Throne Room?

🛡️ Hold the Line: Gain +1 DEF per adjacent enemy, up to +3. This should be improved. Perhaps +2 DEF per adjacent enemy?

At night, floating crates visible through the fog of war appear to rest on top of the water rather than float partially submerged in it.

✅ 💎 Merchants sell only one unidentified artifact. Weren't they supposed to sell one trinket artifact and one equipment artifact?

✅ ⚔️ Village Merchant stocks one non-magical weapon per tier from 1 to 4, with random tier-2 and tier-3 picks.

🩸 Check whether the following combat message ordering issue still exists:

Your Sabre of Sherik outpaces the Banshee's War Sickle, striking again!
Your Lifesteal restores 2 HP!
You strike the Banshee with your Sabre of Sherik for 7. 
It is unclear whether the first or second hit triggered Lifesteal.

🧛 Lifesteal should not work against undead enemies or constructs.

☠️ Add an ability that increases damage against undead enemies.

🔮 Add a new, weak AoE spell.
all AoE effects should affect mimics in general.

🌿 Add a special herb that allows Life Potions to be converted into a potion granting a permanent HP boost?
!3 [herbs] 🌿 feat: add special herbs (akin to G2), placed in worldgen, not subject to foraging rng

🗡️ Buff the one-handed weapon skill?

✅ ⚔️ Weaponmaster: switching weapons should not consume a turn. Didn't we already implement this?

👑 This event takes too long to trigger, or we lose track of its progress:

[TROLLING] Champion leader defeated with 5 surviving followers (1/3).

🏹 Monsters spawned during ambushes can be ranged attackers, but they do not start with their bows readied:

The Goblin puts away its ranged weapon and readies bare hands for melee.

🛡️ Add an artifact that blocks the first enemy strike. Don't we already have one?

🪤 Traps are still spawning in dead ends.

📊 Add the Damage Taken statistic to the highscores.

🎯 Add an artifact that increases the critical hit chance.
!3 [gear] ⚔️ - gear: add weapon prefix to increase crit? range: +2-10%. deadly?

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

✅ 🏹 The number of arrows dropped upon death should vary:

You dropped Arrows where you fell.

🌳 The Forest Spirit should activate later and at a randomized point.

🌱 Rooted: attempting to move should not consume a turn. Check if this is still an issue.

🗿 Add a new monster: Stone Golem.

🏃 Monsters should have a chance to flee if they lose their inspiration after their champion is killed.

✅ artifact idea: one that makes weaker monsters run away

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

✅ ⚔️ Should different weapon types have distinct traits? For example, blunt weapons could be particularly effective against undead enemies.

🌀 Add a teleport at the end of the Labyrinth that returns the player to the front of the Tower, outside it?

✅ On the lowest level of the Dwarven Fort, some rooms or passages could be blocked by rubble, since the player loots a Pickaxe on the preceding floor.

👻 Previous Owner: purchased artifacts should be excluded. 

🏰 Take inspiration from Durlag's Tower?

⚔️ Add dual wielding?

🌍 Surface synchronization: monsters using homeReanchor should also have their home positions re-anchored.

🍄 Eating mushrooms should sometimes cause a bad trip instead of poisoning. Define its effects and duration.
bad trip - all enemies are listed as stronger than they actually are

✅ Add the Coward ability:
Similar to Flee, but monsters can flee even at full HP.
✅ Schpukus could have this ability.

✅ Monsters with this ability should be able to open doors and flee through them.

✅ Add a new nocturnal monster: Schpukus.

✅ Breaking crates can cause a Schpukus to spawn, but only on the surface at night.

✅ Creature concept / image generation prompt:
A small, grotesque nocturnal household demon called Szpuk, inspired by obscure Slavic folklore, designed for a medieval Gothic dark fantasy RPG. A bizarre creature no taller than a human knee, with a compact, pear-shaped body covered in coarse, matted black hair, accumulated dust and patches of wrinkled, leathery skin. It has no visible neck. Its disproportionately wide head merges directly into its hunched torso. Two tiny, milky-white eyes peer from beneath heavy folds of skin. Instead of a conventional mouth, it has a crooked vertical slit running down its face. Its short, asymmetric arms end in long, thin, spider-like fingers. Its enormous, disproportionately heavy, knobby wooden-looking feet contrast with its tiny body, producing loud, unnatural thumping sounds as it moves. Fragments of ancient cobwebs, rusty nails, splintered wood and torn fabric are tangled naturally within its fur. Its silhouette resembles a living bundle of forgotten attic debris, animated by a malevolent supernatural presence. Uncanny, primitive, grotesque and mysterious rather than physically intimidating. A forgotten folkloric nightmare, not a conventional fantasy monster. Dark medieval Gothic atmosphere, authentic Eastern European folklore, muted charcoal and earthy brown palette, painterly realism, intricate organic textures, full-body creature concept art, three-quarter view, dark neutral background, distinctive readable silhouette. No skeleton, no ghoul, no zombie, no humanoid anatomy, no goblin, no horns, no glowing magical effects, no oversized teeth, no cartoon aesthetic, no cute features, no weapons, no text.



## Needs refinement

Resolve the design questions in each item before implementation.

✅ Add an automatic installation invitation when Vagabond is opened in a mobile browser. On supported Android browsers, offer a button that opens the native PWA installation prompt; on iOS, show Add to Home Screen instructions. Suppress the invitation for installed players and offer it again after seven days if dismissed.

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

✅ Add protection against poison; define its source and whether it reduces or prevents poisoning.

- 💥 Give a monster a much stronger attack every second attack; consider Vrakeber.

- 🦔 Consider a passive Spineback-like creature that raises its spines instead of attacking and deals heavy retaliatory damage when struck in that state. That enforces timing in combat.

✅️ Add more levers and hidden rooms to the dwarven fort.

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

- ✅ 👹 Reduce the Ogre’s base HP from 108 to 100 and DEF from 6 to 5.

- ✅ 📱 Use 🧺 for Other in both mobile trade columns; keep the text label in inventory.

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

- ✅ 🚪 Change “You open the dwarven door.” to “You open the door.”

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
- ✅ (sth similar) Windstep: When your SPD exceeds the enemy's SPD by 3+, attacks have a chance to immediately move you one tile backward (before enemy manages to strike again).
