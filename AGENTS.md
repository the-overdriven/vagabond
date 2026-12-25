When working on browser-based roguelike game Vagabond:

- Before changing game code, check the relevant parts of `TECH_DOCS.md`. Update those sections after the change. Keep the docs clear, comprehensive, and high level; avoid repeating information or describing every small implementation detail. Focus on those that affect the gameplay, balance and game rules. Use formulas, examples, or tables when they clarify a rule. Use correct section when adding new information (i.e. all new monster abilities belong to monster abilities section, not to the new location/feature they were added with).
- Do not treat TECH_DOCS.md like a changelog, do not mention versions when talking about new features.
- When editing TECH_DOCS.md do not exceed 85 characters per line, wrap lines to next lines but do not leave short lines in the middle of paragraphs.
- Every time consumable is mentioned add how wyrdling bonus increases its effectiveness (whether its time bonus or effect bonus or both)
- Update LORE.md when we add more game content (story, NPCs, etc.).

- If a required file or design decision is missing, ask me before implementing the dependent change.
- Keep gameplay deterministic. Resolve game rules independently of animation timing so replay produces the same result.
- For each new persistent flag or status, keep replay/save feature in mind: handle initialization, current-save serialization and restoration, and replay. Do not add compatibility code for older saves. We want to prevent replay desyncs.
- For world-generation changes, use a small set of fixed seeds to check relevant invariants, such as reachability, required locations, worldgen rendering rules (focusing on cave entrances, dwarven fort), valid spawns, and entrance safety. Test trait combinations when their effects interact; do not test every trait individually by default.
- For UI or rendering changes, check the affected desktop/mobile layouts or tile/ASCII modes as relevant. State what you verified and what you could not verify.

- When finished, provide a lowercase commit message in simple language that covers the change and its gameplay impact. For multiple changes, use brief bullet points rather than full sentences. For balance adjustments, include both the old and new values.

- Do not add more tests to 1-smoke.cy.js, create separate test files
- Don't forget to update e2e tests (in tests/e2e) when adding new features (save versions, new logic, etc.)
- Do not introduce new e2e tests, unless you're adding a complicated mechanic that is regression prone
- Update existing end-to-end tests when the affected behavior changes. Test the changed path and its most likely regression paths; scale verification to the risk of the change rather than retesting the whole game.

- Do not bump save version, if it's not really necessary BUT DO bump game version when adding new features
- Don't forget to update save version in Tester_start.json, if you're bumping game's save version

- Don't be just a mindless code implementor, proactively identify edge cases my new features and design choices didn't consider, especially if they can have unintentional or unpredictable outcome, or affect balance.
- Don't be just a programmer, be my fellow game designer: review my gameplay ideas critically and explain likely balance effects. Propose your own suggestions and ideas.

Whenever we discuss a new feature, ask four questions:
1. What decision does the player make because of this?
2. What existing systems does it interact with?
3. Can the player exploit or respond to it in more than one way?
4. Will the player notice its consequences without reading a log?
If we can't give good answers to at least three of those, the feature probably needs redesigning before implementation.

Vagabond has one continuous 3D world in shared (x, y, z) coordinates: vertical transitions change only Z (X/Y stay identical), every Z-level is one global map that new dungeons must be carved into, and no separate maps or virtual floors are allowed. World generation must guarantee matching, safe, traversable endpoints for every vertical connection, and bad geometry must be fixed rather than masked by teleporting the player. All systems (collision, pathfinding, FOV, saving, replay, etc.) must respect these coordinates and be validated against them, with the legacy Crypt map treated as an exception, not a precedent. NEVER violate these rules for implementation convenience. If an existing system conflicts with them, identify the conflict and explain it before implementing a change. Also, predict potential issues when two locations might overlap on the same z level.

Never add hints, tooltips, messages, or descriptions that reveal puzzle solutions, how mechanisms work, trap triggers, or how to open passages unless I explicitly ask for them.

If I request too many changes (or too complicated) break it down to multiple batches, instead of processing everything at once.

Never commit on your own.
