# 江湖倖存者

A small static 2.5D browser prototype. No dependencies need to be installed and no build step is required.

## Run

From this directory, run:

```sh
python3 -m http.server 8080
```

Open http://localhost:8080/ in a browser with WebGL2 support. All runtime files are served locally.

Play the hosted version on [GitHub Pages](https://rn367muscle-code.github.io/jianghu-survivor-sample/).

## Controls

- Tap 開始 to begin. The compact HUD shows vitals, level, 修為, and equipped gear. At or below 30% HP, the health bar and screen edges pulse red.
- Tap Ⅱ to pause and inspect affixes, evolution routes, and passive effects. Tap 繼續 to resume or 重新開始 to reload the run.

- Desktop movement uses WASD or the arrow keys. Diagonal keyboard movement uses the same speed as straight movement.
- On mobile, drag in the left portion of the screen to move. The joystick uses an 8% dead zone and a curved response. A full drag reaches maximum speed in about 60 ms, release stops the hero in about 50 ms, and the hero faces the new direction immediately.
- 斷水刀 swings toward the last movement direction in a quick–quick–heavy combo. Heavy swings gain 55% damage and 24% arc, with a longer recovery. Each weapon has a seeded ±8% interval variation and starts on a different phase. Ground cues precede heavy swings, dart volleys, and talisman casts.
- Bandits spawn outside the camera view. Contact damages the player and briefly grants invulnerability. Defeat the boss to win.

## Mobile

- The joystick appears on touch devices or after the first touch on a hybrid device. Mouse use hides it.
- The game fits the viewport in portrait and landscape, with a minimum visible world width of 10 units and a render pixel ratio capped at 1.5. The controls respect screen safe areas, and page scrolling and zoom gestures are disabled.
- If WebGL2 is unavailable, renderer setup fails, or the graphics context is lost, the game displays a Traditional Chinese compatibility message.

Regular enemies render in an instanced batch. Spatial queries cover melee, darts, talisman fields, and crowd separation. Darts, particles, damage numbers, and death effects use bounded pools.

## Weapons and progression

Kills immediately credit shared 修為. Each run level offers up to three weapon unlocks, weapon upgrades, or passive upgrades and pauses combat while a choice is available. The first two cards each offer a new weapon while a slot is free. Batch XP queues cards. Weapon levels use the existing Lv1–8 stat tables and affixes roll once on acquisition.

Hits flash enemies white for 80 ms, show damage numbers, and knock enemies back by an amount based on their type. Critical hits deal 1.8× damage at a 10% chance. Heavy hits and elite or boss kills add 50 ms of hit-stop and a small camera shake. 鎮岳符, 伏岳陣, and 遷山印 apply slows capped at 60% for regular enemies, 30% for elites, and 20% for bosses.

Elites first spawn at 1:00, then every 75 seconds. Each elite kill grants one 精英印記. At Lv8 with the matching passive, the game pauses for a permanent A or B evolution that spends one token. The boss arrives at 5:30. Tuning lives in `src/progression.js`.

Choose up to three of nine passives, each capped at Lv5. 調息, 透勁, and 留痕 retain their weapon synergies. A completed 調息 charge stays ready until the next slash, including after movement resumes. 回春功 regenerates HP, 飲血式 heals on kills, 金鐘罩 generates a shield, 鐵布衫 reduces damage, 凌波微步 adds movement speed and contact dodge, and 會心訣 improves critical hits. Healing comes from passives and kills credit 修為 immediately. Passive effects are inspired by the 00GameDevs effects library (MIT).

鎮岳符 stamps a procedural 八卦 seal into the ground with counter-rotating inkwork, drifting paper motes, and faint indigo marks under slowed enemies. 伏岳陣 highlights its core in gold, and 遷山印 flashes violet-crimson on detonation. Low-DPR and stress modes draw the seal on a single quad. 金鐘罩 forms a translucent bronze bell that rings on absorbed hits, scatters gold shards on break, and descends over the hero when the shield returns.

## Debug

- `?seed=river` sets the seed for spawns, weapon cadence, critical hits, level-up choices, and affix rolls. Spawn positions also depend on player movement and viewport size.
- `?affixseed=blade` changes the affix rolls independently of the spawn seed. `?enemies=0` disables scheduled enemies while keeping combat and debug spawning active.
- `?autostart=1` skips the start screen. `?stress=300`, `?stress=600`, and `?stress=1000` maintain that enemy population with autostart, invulnerability, automatic card picks, and an FPS readout. `?lowdpr=1` lowers the DPR cap to 1. Stress and low-DPR modes disable passive VFX.
- `window.__game.getProgress()` reports run level and XP at the top level and weapon levels and stats under `blade`, `dart`, and `talisman`. `getStats()` reports hits and kills per weapon and the effective player passive stats. `getState()` includes position, movement, HP, time, kills, and run status.
- `grantWeapon(id)`, `grantPassive(id)`, `setLevel(id, level)`, `grantEliteToken(n)`, and `chooseEvolution(id, route)` exercise progression. `chooseEvolution` bypasses the normal eligibility check. `addKills(count, type)` credits simulated kills and their 修為 immediately.
- `spawnEnemy(type, x, z)`, `forceElite()`, `forceBoss()`, `getEnemies()`, `getArrays()`, `setTimeScale(x)`, and `skipTime(seconds)` exercise combat and pacing. `setInvincible(bool)`, `setHp(hp)`, and `killAll(type)` exercise end states.
- `startGame()`, `isStarted()`, `pause()`, `resume()`, and `isPaused()` control or report the game and modal state. `getEvolutionPrompt()` reports the current route offer.
- `getPassives()` returns owned IDs, names, and levels. The IDs are `tiaoxi`, `toujin`, `liuhen`, `regen`, `lifesteal`, `shield`, `ironskin`, `swift`, and `crit`. `grantPassive(id)` acquires or levels one under the regular slot and level limits.
- `getHp()` returns HP, max HP, and remaining shield. `damagePlayer(n)` applies contact mitigation and bypasses debug invincibility and i-frames. `getFx()` returns visible effect counts, including `bell`, `bellRing`, `bellFragments`, `bellRipple`, `seals`, `sealMotes`, and `sealStamp`. `getSeals()` reports visible seal positions, routes, states, layer rotations, and opacity.
- `getLevelUp()` returns `{ open, choices: [{ id, kind, label }] }`. `chooseLevelUp(index)` applies a zero-based choice. `setAutoPick(bool)` toggles automatic selection of the first choice. `getPerf()` returns `{ fps, frameMs, enemies, drawCalls }`, with FPS averaged over roughly two seconds.
- `window.__game.joystick` and `getState().joystick` return touch input snapshots with `active`, `x`, and `y`. Positive axes point right and down in screen space.

## Structure

- `index.html` contains the import map, HUD, and overlay styles.
- `main.js` owns the scene, input, simulation, and debug API.
- `src/figures.js` builds low-poly figures and the instanced enemy batch.
- `src/enemy-grid.js` indexes live enemies for local combat and separation queries.
- `src/combat.js` manages pooled darts and talisman fields.
- `src/talisman-fx.js` draws and pools the procedural seals, motes, and slow marks.
- `src/progression.js` defines weapon stats, levels, affixes, and encounter defaults.
- `src/hud.js` renders progress, vitals, level-up and evolution cards, and outcomes.
- `src/passives.js` defines passive numbers and descriptions.
- `src/passive-fx.js` manages pooled passive effects.
- `src/effects.js` renders blade trails, particles, and damage numbers.
- `vendor/` contains the pinned Three.js 0.187.0 ES modules. Three.js is licensed under the MIT License.

## Hero v2

The procedural wuxia hero uses an ink-blue robe, ivory lining/sash and crimson ribbons,
a painted +Z-facing face, rounded limbs and a jointed walk/idle/diagonal-slash rig.
The 0.18-second blade animation hits at 54% of its swing. A 0.12-second visual recovery
blends back to locomotion. All textures are cached 128px canvas albedo/normal maps.

Expected indexed triangle budget (including the hidden sword, excluding the shadow):

| Parts | Triangles |
| --- | ---: |
| Torso / collar / crossed lapels | 96 + 48 + 160 = 304 |
| Belt / knot / neck | 24 + 64 + 32 = 120 |
| Head / hair cap / headband / topknot / knot ring | 288 + 108 + 24 + 64 + 32 = 516 |
| Two ponytail segments | 160 |
| Ribbon and sash strips | 16 |
| Both arms (shoulder, two sleeves, cuff, hand) | 448 |
| Both legs and boots | 480 |
| Two outer skirts, two linings, two hem bands | 168 |
| Sheath, fittings and sheathed handle | 176 |
| Drawn sword (three boxes and four-sided point) | 44 |
| **Total** | **2,432** |

There are 52 hero meshes and 11 hero materials; the existing blob adds one mesh,
16 triangles and one material. Counts follow the vendored r187 index generation
(capsules include their pole triangles). Confirm with `window.__game.getHeroStats()`.

For screenshots, `window.__game.previewPose('idle', 1)` freezes the breathing time;
`previewPose('walk', 0.25)` freezes a walking-cycle fraction; `previewPose('slash', 0.54)`
freezes the hit pose. `previewPose(null)` restores normal posing. Only posing is overridden:
movement, facing, enemies, effects and attacks continue, so use `?enemies=0` for inspection.
The pose function reuses one state object and allocates no objects per frame.

Static review only on this PC: browser/WebGL rendering and phone frame cost still need
verification, especially face readability, cloth intersections and slash alignment with the trail.
