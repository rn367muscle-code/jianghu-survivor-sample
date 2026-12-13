# 江湖倖存

A small static 2.5D browser prototype. No dependencies need to be installed and no build step is required.

## Run

From this directory, run:

```sh
python3 -m http.server 8080
```

Open http://localhost:8080/ in a browser with WebGL2 support. All runtime files are served locally.

Play the hosted version on [GitHub Pages](https://rn367muscle-code.github.io/jianghu-survivor-sample/).

## Controls

- Desktop movement uses WASD or the arrow keys. Diagonal keyboard movement uses the same speed as straight movement.
- On mobile, drag the bottom-left joystick to move. Drag farther from the center to move faster and release to stop. Up maps to world −Z and right maps to world +X. Keyboard and joystick input can be combined.
- 斷水刀 swings automatically on a base interval of 0.8 seconds toward the last direction you moved. It starts facing world +X.
- Bandits spawn outside the camera view. Contact damages the player and briefly grants invulnerability. Defeat the boss to win.

## Mobile

- The joystick appears on touch devices or after the first touch on a hybrid device. Mouse use hides it.
- The game fits the viewport in portrait and landscape, with a minimum visible world width of 10 units and a render pixel ratio capped at 2. The controls respect screen safe areas, and page scrolling and zoom gestures are disabled.
- If WebGL2 is unavailable, renderer setup fails, or the graphics context is lost, the game displays a Traditional Chinese compatibility message.

## Weapons and progression

The run starts with 斷水刀. 穿雲鏢 unlocks at 25 kills and 鎮岳符 at 70. Kills credit 修為 directly to the weapon that landed the finishing hit. Each weapon rolls its affixes on acquisition, compounds base damage by 8% per level, and gains other upgrades through Lv8. The matching passive unlocks at Lv5.

Elites first spawn at 1:00, then every 75 seconds. Each elite kill grants one 精英印記. At Lv8 with the matching passive, spend one token to choose a permanent A or B evolution. The boss arrives at 5:30. Tuning lives in `src/progression.js`.

## Debug

- `?seed=river` sets the seed for spawn angles, distances, speeds, and animation phases. Spawn positions also depend on player movement and viewport size.
- `?affixseed=blade` changes the affix rolls independently of the spawn seed. `?enemies=0` disables scheduled enemies while keeping combat and debug spawning active.
- `window.__game.getProgress()` reports slots by `blade`, `dart`, and `talisman`, with the legacy blade fields also at the top level. `getStats()` reports hits and kills per weapon. `getState()` includes position, movement, HP, time, kills, and run status.
- `grantWeapon(id)`, `grantPassive(id)`, `setLevel(id, level)`, `grantEliteToken(n)`, and `chooseEvolution(id, route)` exercise progression. `chooseEvolution` bypasses the normal eligibility check. `addKills(count, type)` credits simulated kills to the blade.
- `spawnEnemy(type, x, z)`, `forceElite()`, `forceBoss()`, `getEnemies()`, `getArrays()`, `setTimeScale(x)`, and `skipTime(seconds)` exercise combat and pacing. `setInvincible(bool)`, `setHp(hp)`, and `killAll(type)` exercise end states.
- `rerollForTest(seed, forced)` replaces the blade roll for debugging. For example, pass `{ rarity: '精品', exclusive: '迎鋒', shared: '調律' }` as the second argument. Coverage-expanding affixes restrict the shared slot to 凝勁.
- `window.__game.joystick` and `getState().joystick` return touch input snapshots with `active`, `x`, and `y`. Positive axes point right and down in screen space.

## Structure

- `index.html` contains the import map, HUD, and overlay styles.
- `main.js` owns the scene, input, simulation, and debug API.
- `src/figures.js` builds figures from shared low-poly primitives.
- `src/combat.js` manages pooled darts and talisman fields.
- `src/progression.js` defines weapon stats, levels, affixes, and encounter defaults.
- `src/hud.js` renders progress, vitals, evolution choices, and outcomes.
- `src/effects.js` renders blade trails, particles, and damage numbers.
- `vendor/` contains the pinned Three.js 0.187.0 ES modules. Three.js is licensed under the MIT License.

## Hero v2

The procedural wuxia hero uses an ink-blue robe, ivory lining/sash and crimson ribbons,
a painted +Z-facing face, rounded limbs and a jointed walk/idle/diagonal-slash rig.
The 0.18-second attack and its 54% hit event are unchanged; a 0.12-second visual recovery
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
