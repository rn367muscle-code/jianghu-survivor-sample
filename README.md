# 斷水刀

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
- Bandits spawn outside the camera view. Contact briefly reddens the screen and the player is invincible.

## Mobile

- The joystick appears on touch devices or after the first touch on a hybrid device. Mouse use hides it.
- The game fits the viewport in portrait and landscape, with a minimum visible world width of 10 units and a render pixel ratio capped at 2. The controls respect screen safe areas, and page scrolling and zoom gestures are disabled.
- If WebGL2 is unavailable, renderer setup fails, or the graphics context is lost, the game displays a Traditional Chinese compatibility message.

## Progression and affix test build

Defeating 雜兵 or 快兵 earns 1 修為, and defeating 壯兵 earns 2. 斷水刀 levels up immediately and gains 8% compounded base damage per level. Level 8 takes 180 修為. Each run starts with one weapon roll. 凡品 has one 專屬 affix, while 精品 has one 專屬 and one 共用 affix. The weapon card shows the actual roll and current progress. Tuning lives in `src/progression.js`.

- `?seed=river&affixseed=blade` reproduces the weapon roll. Changing only `affixseed` keeps the spawn RNG sequence.
- `window.__game.getProgress()` shows level, progress toward the next level, lifetime earned XP (including XP discarded at cap), damage before any center bonus, and the current roll and multipliers.
- `window.__game.addKills(8)` simulates eight 雜兵 kills. Pass a second argument to use another XP value, such as `addKills(2, 'tough')`. The `elite` and `boss` types are available for XP testing.
- `window.__game.rerollForTest('blade', { rarity: '精品', exclusive: '探鋒', shared: '調律' })` fixes the rarity and affix identities while the seed determines points. Omit the second argument for a seeded random roll. The reroll updates combat, the trail, and the card during the existing run.

## Debug

- `?seed=river` sets the seed for spawn angles, distances, speeds, and animation phases. Spawn positions also depend on player movement and viewport size.
- `?enemies=0` disables spawning. The blade still auto-attacks.
- `window.__game.getState()` returns a snapshot with `playerPos`, `facingAngle`, `lastMoveDir`, `kills`, `enemyCount`, `slashCount`, and `slashing`. Vectors are plain `{x, y, z}` objects. `facingAngle` is the player's eased yaw in radians, with zero facing +Z and π/2 facing +X. `slashing` reports the active weapon animation and `slashCount` increments at the start of each swing.
- Both `window.__game.joystick` and `getState().joystick` return an `{active, x, y}` snapshot. Screen-space axes range from −1 to 1, with positive X to the right and positive Y down. `getState().inputSource` reports `none`, `keyboard`, `joystick`, or `mixed`.

## Structure

- `index.html` contains the import map, HUD, and overlay styles.
- `main.js` owns the scene, input, simulation, and debug API.
- `src/figures.js` builds figures from shared low-poly primitives.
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
