# Roadmap
## MVP (done in run 1)
- [x] Player movement (keys + touch drag), camera follow
- [x] Auto-fire weapons: Magic Bolt, Orbiting Orbs, Pulse Nova
- [x] Enemies spawn offscreen, chase player; 4 types unlocked over time + boss every 2 min
- [x] Difficulty ramp: spawn rate, HP and speed scale with time
- [x] XP gems, level-ups with 3 random choices (weapons + 5 passives)
- [x] HUD, death screen, best-time via localStorage
- [x] Headless smoke test
## Next
- [x] Balance pass v1 (idle ~50s, kiting bot ~2min; needs real playtest for 5+ min)
- [x] Health pickups, screen shake / hit particles
- [x] Treasure chests (boss drop)
- [x] Garlic aura
- [x] Boomerang
- [x] Whip (arc)
- [x] Weapon evolutions (maxed weapon + paired passive via chest)
- [x] Sound (WebAudio bleeps, M = mute)
- [x] Pause key (P/Esc)
- [x] Themed floor tiles (checker + stones/grass, run 9)
- [x] More enemy variety (wisp swarm, golem; run 11)
- [x] Procedural enemy sprites (wings/horns/eyes tracking player; run 14). Player + heart sprites done run 15; gems/chests still simple
- [x] Spatial hash for enemy separation (run 13; enemy cap 400->800)
- [x] Meta upgrades with gold (run 10)
- [x] Character select (run 12)
- [x] Gem + chest sprites, gem merging (run 17)
- [x] Projectile sprites: bolt + boomerang (run 18)
- [x] Recovery (regen) passive (run 19)
- [x] Horde ring events every 75s (run 20)
- [x] Lightning weapon (run 21)
- [x] Vacuum pickup (run 22)
- [x] Armor passive (run 23)
- [x] Bomb pickup (run 25)
- [x] Luck passive (run 26)
- [x] Growth (XP) passive (run 27)
- [x] Freeze pickup (run 28)
- [x] Boss HP bar (run 31)
- [x] Win condition: survive 10:00 for 'YOU SURVIVED' + 200 bonus gold (run 32)
- [x] Hard mode toggle on title (H): +40% spawns, +50% gold (run 35)
- [x] 'NEW BEST!' marker on end screen (run 37)
- [x] Dash ability with cooldown + i-frames (run 40)
- [x] Bloat enemy that splits on death (run 41)
- [x] End-screen build summary: weapons + passives (pd loop)
- [x] Dasher enemy that lunges periodically (pd loop)
- [x] Mines weapon (pd loop)
- [x] Troll enemy that regenerates unless hit (pd loop)
- [x] Frost Shards weapon: ring of slowing shards; evolves with Armor (pd loop)

## Milestone: varied, replayable 10-minute runs
Goal: two runs should not feel the same. Each item is one loop iteration, ordered by user value. Follow docs/ART.md (12-colour palette, readability rule, 8x8/16x16 grids, smoke EXPECT table) and the MEMORY.md conventions (smoke test covers each feature; sync to origin/main first).
- [x] (product) Level-up reroll: one free reroll per run (key R / button on the card screen), +1 per Luck level. Why: choices are only 3 random cards (`choiceRects`), so a bad draw can wreck a run.
- [x] (product) Timed map events beyond hordes: add a "swarm lane" event (a stream of fast enemies crossing the screen, telegraphed by a banner) alternating with `spawnHorde` every `HORDE_EVERY`. Why: the only scripted event is the 75s ring, so minutes 3-9 feel alike.
- [x] (product) Elite enemies: from 3:00 a small chance a normal enemy spawns as an elite (2.5x HP, larger, tinted, guaranteed heart or chest chance). Why: enemy types unlock on a fixed schedule (`ENEMY_TYPES.from`) and bosses are the only standouts.
- [x] (product) Two more characters: Pyro (Mines start, -10% speed) and Stormcaller (Lightning start, +1 area). Why: `CHARS` has 4 entries and only they define starting weapon variety; cheap to add and gives replay choice.
- [x] (design) Pixel portraits for the character-select screen (16x16 player variants per class, drawn at 3x with the class colour). Why: select screen is text with a tint; ART.md slice 7 left menus without sprites.
- [ ] (design) Elite and swarm-lane readability: distinct elite silhouette marker (crown pixel/ember outline) and banner art that obeys the readability rule at 390px. Why: new threats must be distinguishable by silhouette per ART.md.
- [x] (product) End-screen run stats: kills, level, gold earned, and a one-line "best build" memory in localStorage. Why: the end screen shows a build summary but nothing to beat besides time (`tzs_best`).
- [x] (design) ART.md slice 8: crowded-scene perf check (300+ enemies, 390px) with screenshots, plus visual check of pause/end screens (known leftover in MEMORY.md).

## Milestone: Feels great to play
Vision: a stranger plays on a phone for ten minutes and wants to replay. Game feel over features. Each item is one small PR with a smoke assertion and a 390px screenshot in the PR body. Already present: enemy hit flash, floating damage numbers, small shake on horde/bomb (check before adding).
- [x] (feel) Hit feedback pass 1: default knockback away from the player (non-bosses), kill-pop particles, shake scaled to damage taken.
- [x] (feel) Hit feedback pass 2: tiny hit-stop on kills, and damage numbers coloured/larger for crits and elites.
- [x] (feel) Level-up moment: short freeze + screen flash + chime, cards slide in, XP bar pulse before the screen opens.
- [x] (feel) Difficulty curve pass 1: 5:00 spawn spike (x1.6 for 30s, 'THE SURGE!' banner) then a relief window (x0.6 for 60s).
- [x] (feel) Difficulty curve pass 2: wraith (blinks) unlocks at 5:00; titan climax boss at 9:00 with telegraphed ground slam.
- [ ] (feel) Meaningful build choice (first level-up = 3 distinct weapons DONE; evolutions/branching + build summary remain): every run offers a decision (weapon evolutions or branching passives; first level-up offers 3 distinct weapons), shown on the end screen as the build summary.
- [x] (feel) Phone ergonomics: touch joystick dead-zone and size, dash button target >= 48px, nothing important under thumbs.
- [ ] (feel) Death and restart: run stats (bosses/elites/hurt line done), "best build" memory so a replay feels motivated.

## Milestone: Farm while you survive
Vision: survivors-genre pressure with a farming loop in the middle of the run: you work the land between fights, and the land pays you back. v1 is in; each next item is one small PR with a smoke assertion.
- [x] (farm v1) Choppable woodland: trees (1.6s, wood + seed + rare heart), mushrooms (heart/seed), new grass tufts (cut by running through, regrow after 45s). Seeds: F / PLANT button sows a crop at your feet; it ripens in 20s; enemies standing on it trample it; walking over a ripe crop heals 20 HP + XP gem; 15% golden crops heal 40 + WELL FED (+25% dmg, 20s). Wood sells for 1 gold at run end; end screen shows a Farm line.
- [x] (farm) Soul Garden: kills near a growing crop feed it, reaping bursts nearby foes, dash-chop (2026-11-08).
- [x] (powers) Replace VS-copy powers: Possession, Thornseed, Phantom Step; Soul Eater, Rooted, Green Thumb (2026-11-08).
- [ ] (farm) Real playtest of Soul Garden numbers: SOUL_R/SOUL_GROW/HARVEST_R, is the 30s base growth too slow without kills?
- [x] (farm) Spend wood mid-run: build a scarecrow/fence that slows enemies around your crops (makes the field worth defending). (2026-11-15: 3-wood scarecrow wards, up to 3, slow nearby foes by 35%; B key and touch button.)
- [x] (farm) Crop variety: pumpkin seeds from lanterns heal, soulberries from grass add XP, and tree-thorn seeds attack nearby foes (2026-11-18).
- [x] (farm) Harvest Moon event: at 4:00 all crops ripen, nearby uncut grass bursts with soulberry seeds, then a horde arrives after a six-second harvest window (2026-11-26).
- [ ] (farm) Real playtest: are seeds too rare/common, does trampling feel fair, is standing still to chop a fun risk?

## Milestone: Spooky graveyard identity (2026-11-01, owner request)
Owner: "make the game a bit more unique with a more consistent and interesting spooky theme". First pass done (PR: graveyard props, fog, vignette, spooky event names, themed title). Next ideas, one per loop iteration:
- [x] (design) Kill fx: a small ghost wisp rises from slain undead (bats/ghouls/wraiths) instead of generic pixels.
- [x] (design) Rename/reskin the remaining non-spooky bits so names match the night: gems now render as souls and chests as coffins (2026-11-22).
- [x] (feel) Low drone + occasional distant bell (WebAudio only, no assets), off with M. (2026-11-28: quiet two-tone drone, bell every 28-42s after 18s; stops outside active play.)
- [x] (design) Moon phase: the night slowly reddens toward 9:00 (titan), dawn light at 10:00 win (done with art slice 7, `NIGHT` keyframes).

## Milestone: Graphic overhaul (2026-11-01, owner request; plan in docs/ART.md)
One small PR per slice, 390px + desktop screenshots, perf check, smoke EXPECT entries.
- [x] (art) 1 Ground: tiled dirt/grass/path variation + soft fog layer, no flat navy.
- [x] (art) 1b Bigger and easier to see (owner): world zoom (`ZOOM` 1.5, or 2 when min(W,H) >= 900; `VW/VH` = visible world), HUD at 2x font minimum, 18px bars, bigger DASH/PLANT/pause buttons, taller level-up cards, end screen stacks lines with wrap (390px overlap fixed). All later slices keep this scale.
- [x] (art) 2 Player + 6 characters: 4-frame walk, 2-frame idle bob, distinct silhouettes (per-character head + held item: mage hat+staff, knight helm+sword, druid antlers+staff, rogue mask+scarf+boomerang, pyro flame+torch, storm spikes+rod).
- [ ] (art) 3 Enemies: silhouette rules, 3-frame walk, death frames.
- [ ] (art) 4 Weapon/projectile VFX pass (trail, glow, ring, arc, lightning).
- [ ] (art) 5 Pickups as souls/coffins + farming sprites matching the theme.
- [ ] (art) 6 HUD/menus: pixel frames, weapon/passive icons (sizes + end screen done in 1b).
- [x] (art) 7 Lighting: 1/4-res light map (player light, jack-o'-lantern/crop/magic pools + coloured glow), night tint indigo -> blood moon at 9:00 -> dawn at 10:00 (2026-11-09).

### Blocked on Tony
- Real 5+ minute human playtest for balance numbers (needs a person playing on a phone/desktop; bot results only approximate).
- Any music/audio assets or licensed art: need files and licence confirmation from Tony.
- Public hosting/analytics or leaderboard: needs a decision and credentials.

## Flutter mobile packaging port (codex-flutter, 2026-11-01)
- [x] Isolated Android/iOS Flutter host with the committed canvas engine bundled offline.
- [x] Touch camp menu, character/shop/difficulty controls, pause and lifecycle handling.
- [x] Browser smoke plus actual Android WebView integration tests.
- [x] Optimized Android APK installed and played offline on API 36 emulator; native screenshots of camp, combat and a naturally reached level-up.
- [ ] Build and test on macOS/iPhone; configure owned IDs and production signing before store release.
- [x] Share root index.html/src with web development; generate mobile assets automatically before builds and reject stale bundles.
- [x] Adopt shared web touch menus/input/farming, remove duplicate mobile-only implementations, test both entry points plus actual Android runtime.
