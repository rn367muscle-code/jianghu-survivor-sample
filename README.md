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
- 斷水刀 swings automatically every 0.8 seconds toward the last direction you moved. It starts facing world +X.
- Bandits spawn outside the camera view. Contact briefly reddens the screen and the player is invincible.

## Mobile

- The joystick appears on touch devices or after the first touch on a hybrid device. Mouse use hides it.
- The game fits the viewport in portrait and landscape, with a minimum visible world width of 10 units and a render pixel ratio capped at 2. The controls respect screen safe areas, and page scrolling and zoom gestures are disabled.
- If WebGL2 is unavailable, renderer setup fails, or the graphics context is lost, the game displays a Traditional Chinese compatibility message.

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
