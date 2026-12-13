import * as THREE from 'three';
import { createEnemy, createPlayer, posePlayer, setEnemyFlash } from './src/figures.js';
import { createEffects } from './src/effects.js';
import { CONFIG, addXp, createProgress, damageMultiplier, formatAffix, resolveAffixes, rollAffixes, weaponStats } from './src/progression.js';
import { createCombat } from './src/combat.js';
import { createHud } from './src/hud.js';

const SPEED = 5.2;
const SWING_TIME = 0.18;
const TURN = Math.PI * 2;

const params = new URLSearchParams(location.search);
const spawnEnabled = params.get('enemies') !== '0';
const runSeed = params.get('seed') ?? String(Math.random());
const affixSeed = JSON.stringify([runSeed, params.get('affixseed')]);

function seededRandom(seedText) {
  let seed = 2166136261;
  for (const character of String(seedText)) {
    seed = Math.imul(seed ^ character.codePointAt(0), 16777619) >>> 0;
  }
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const spawnRandom = seededRandom(runSeed);

function showWebGLFallback() {
  document.querySelector('#game').hidden = true;
  document.querySelector('#webgl-fallback').hidden = false;
}

function createRenderer() {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!context) return null;

    // The renderer reports construction failures before throwing. The fallback handles them here.
    const previousConsole = THREE.getConsoleFunction();
    THREE.setConsoleFunction(() => {});
    try {
      return new THREE.WebGLRenderer({ canvas, context, antialias: true });
    } finally {
      THREE.setConsoleFunction(previousConsole);
    }
  } catch {
    return null;
  }
}

document.addEventListener('gesturestart', event => event.preventDefault(), { passive: false });
document.addEventListener('dblclick', event => event.preventDefault());
let lastTap = null;
document.addEventListener('touchend', event => {
  if (event.target.closest?.('button')) return;
  if (event.touches.length || event.changedTouches.length !== 1) {
    lastTap = null;
    return;
  }
  const { clientX: x, clientY: y } = event.changedTouches[0];
  const time = event.timeStamp;
  if (lastTap && time - lastTap.time < 300 && Math.hypot(x - lastTap.x, y - lastTap.y) < 24) {
    event.preventDefault();
    lastTap = null;
    return;
  }
  lastTap = { x, y, time };
}, { passive: false });

const renderer = createRenderer();
if (renderer) startGame(renderer);
else showWebGLFallback();

function startGame(renderer) {
  let running = true;
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    running = false;
    resetInput();
    showWebGLFallback();
  });

  const field = document.querySelector('#field');
  const killsOutput = document.querySelector('#kills');
  const fpsOutput = document.querySelector('#fps');
  const vignette = document.querySelector('#vignette');
  field.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101d20);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  scene.add(new THREE.AmbientLight(0xb7d3d5, 1.45));
  const sun = new THREE.DirectionalLight(0xffe5b9, 2.45);
  sun.position.set(-5, 9, 4);
  scene.add(sun);

  function makeGround() {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 64;
    const ink = tile.getContext('2d');
    ink.fillStyle = '#26383a';
    ink.fillRect(0, 0, 64, 64);
    ink.fillStyle = '#223335';
    ink.fillRect(0, 0, 32, 32);
    ink.fillRect(32, 32, 32, 32);
    const wash = ink.createRadialGradient(37, 28, 2, 37, 28, 23);
    wash.addColorStop(0, '#111f233d');
    wash.addColorStop(1, '#111f2300');
    ink.fillStyle = wash;
    ink.fillRect(0, 0, 64, 64);
    ink.fillStyle = '#71858226';
    for (let offset = 0; offset < 64; offset += 32) {
      ink.fillRect(offset, 0, 1, 64);
      ink.fillRect(0, offset, 64, 1);
    }
    ink.fillStyle = '#83958c36';
    ink.fillRect(0, 0, 3, 3);
    ink.fillRect(32, 32, 2, 2);
    const texture = new THREE.CanvasTexture(tile);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(64, 64);
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(256, 256), new THREE.MeshBasicMaterial({ map: texture }));
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);
    return mesh;
  }

  const ground = makeGround();
  const player = createPlayer();
  player.root.rotation.y = Math.PI / 2;
  scene.add(player.root);
  const enemies = [];
  const enemyMaterials = new Map();
  const weapons = Object.fromEntries(Object.keys(CONFIG.weapons).map(id => [id, {
    id, ...createProgress(), owned: false, rarity: null, affixes: [], evolution: null, timer: 0,
  }]));
  const passives = new Set();
  const hits = { blade: 0, dart: 0, talisman: 0 };
  const weaponKills = { ...hits };
  const stats = {};
  const hud = createHud(weapons, passives, (id, route) => evolve(id, route, false));
  const effects = createEffects(scene, document.querySelector('#numbers'), CONFIG.weapons.blade.base.arc, CONFIG.weapons.blade.base.radius);
  const combat = createCombat(scene, enemies, player.root.position, damageEnemy);

  const STICK_RADIUS = 52; // Knob travel; the visual base radius is 60px.
  const DEADZONE = 0.08;
  const CURVE = 1.3;
  const TAU_ACCEL = 0.04;
  const TAU_DECEL = 0.035;
  const TURN_RATE = 16;

  const keys = new Set();
  const moveKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
  window.addEventListener('keydown', event => {
    if (moveKeys.has(event.code)) {
      event.preventDefault();
      keys.add(event.code);
      if (!joystick.active) showTouchControls(false);
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  const joystick = { active: false, x: 0, y: 0, baseX: 0, baseY: 0, knobX: 0, knobY: 0 };
  const joystickBase = document.querySelector('#joystick');
  const controlsHint = document.querySelector('#controls-hint');
  const keyboardHint = controlsHint.textContent;
  let joystickPointer = null;
  let ghostHint = true;

  function showTouchControls(show) {
    joystickBase.hidden = !show;
    controlsHint.textContent = show ? '左半邊螢幕按住拖曳移動，斷水刀自動朝最後移動方向揮砍' : keyboardHint;
    if (show && ghostHint) {
      setBase(76, window.innerHeight - 150, true);
      setKnob(0, 0);
      joystickBase.classList.add('ghost');
    }
  }

  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  showTouchControls(hasTouch && window.matchMedia('(pointer: coarse), (hover: none)').matches);
  window.addEventListener('pointerdown', event => {
    if (!running) return;
    if (event.pointerType === 'touch') showTouchControls(true);
    if (event.pointerType === 'mouse' && !joystick.active) showTouchControls(false);
  }, { capture: true });
  window.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && !joystick.active && !joystickBase.hidden) showTouchControls(false);
  });

  function setKnob(x, y) {
    joystick.knobX = joystick.baseX + x;
    joystick.knobY = joystick.baseY + y;
    joystickBase.style.setProperty('--knob-x', `${x}px`);
    joystickBase.style.setProperty('--knob-y', `${y}px`);
  }

  function setBase(x, y, clampToSafeArea = false) {
    if (clampToSafeArea) {
      const style = getComputedStyle(field);
      const inset = side => parseFloat(style.getPropertyValue(`--safe-${side}`)) || 0;
      x = THREE.MathUtils.clamp(x, 64 + inset('left'), window.innerWidth - 64 - inset('right'));
      y = THREE.MathUtils.clamp(y, 64 + inset('top'), window.innerHeight - 64 - inset('bottom'));
    }
    joystick.baseX = x;
    joystick.baseY = y;
    joystickBase.style.left = `${x}px`;
    joystickBase.style.top = `${y}px`;
  }

  function updateJoystick(event, followBase = true) {
    if (event.pointerId !== joystickPointer) return;
    const x = event.clientX - joystick.baseX;
    const y = event.clientY - joystick.baseY;
    const distance = Math.hypot(x, y);
    const travel = Math.min(distance, STICK_RADIUS);
    const nx = distance ? x / distance : 0;
    const ny = distance ? y / distance : 0;
    // After activation, let the base follow excess drag without an edge clamp.
    if (followBase && distance > STICK_RADIUS) {
      setBase(event.clientX - nx * STICK_RADIUS, event.clientY - ny * STICK_RADIUS);
    }
    setKnob(nx * travel, ny * travel);

    const d = travel / STICK_RADIUS;
    // Remap the live range so full speed arrives at 92% travel.
    const m = THREE.MathUtils.clamp((d - DEADZONE) / (0.92 - DEADZONE), 0, 1);
    const out = d > DEADZONE ? 0.18 + 0.82 * Math.pow(m, CURVE) : 0;
    joystick.x = nx * out;
    joystick.y = ny * out;
  }

  function resetJoystick() {
    const pointer = joystickPointer;
    joystickPointer = null;
    Object.assign(joystick, { active: false, x: 0, y: 0 });
    ghostHint = false;
    joystickBase.classList.remove('active', 'ghost');
    setKnob(0, 0);
    if (pointer !== null && field.hasPointerCapture(pointer)) {
      field.releasePointerCapture(pointer);
    }
  }

  field.addEventListener('pointerdown', event => {
    if (!running || dead || won || event.pointerType !== 'touch' || joystickPointer !== null) return;
    if (event.clientX > window.innerWidth * 0.65 || event.clientY < window.innerHeight * 0.15) return;
    event.preventDefault();
    joystickPointer = event.pointerId;
    joystick.active = true;
    ghostHint = false;
    joystickBase.classList.remove('ghost');
    joystickBase.classList.add('active');
    setBase(event.clientX, event.clientY, true);
    field.setPointerCapture(event.pointerId);
    updateJoystick(event, false);
  });
  field.addEventListener('pointermove', updateJoystick);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    field.addEventListener(type, event => {
      if (event.pointerId === joystickPointer) resetJoystick();
    });
  }
  for (const type of ['contextmenu', 'touchmove']) {
    field.addEventListener(type, event => {
      if (running) event.preventDefault();
    }, { passive: false });
  }

  function resetInput() {
    keys.clear();
    resetJoystick();
  }
  window.addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetInput();
  });

  let width = 1;
  let height = 1;
  let viewRadius = 0;
  function resize() {
    if (!running) return;
    width = Math.max(1, field.clientWidth);
    height = Math.max(1, field.clientHeight);
    const halfWidth = Math.max(5, 6.5 * width / height);
    const halfHeight = halfWidth * height / width;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    effects.resize(pixelRatio);
    viewRadius = Math.hypot(halfWidth, (halfHeight + 1.5) * Math.SQRT2);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  window.visualViewport?.addEventListener('resize', resize);
  resize();

  const position = player.root.position;
  const follow = new THREE.Vector3();
  const lastMoveDir = new THREE.Vector3(1, 0, 0);
  const velocity = new THREE.Vector3();
  const targetVelocity = new THREE.Vector3();
  let walkPhase = 0;
  let gait = 0;
  let facingAngle = Math.PI / 2;
  let slashCount = 0;
  let slashAge = SWING_TIME;
  let slashAngle = facingAngle;
  let currentSlash;
  let pendingSlash;
  let chargeTime = 0;
  let charged = false;
  const followupSlashes = [];
  let kills = 0;
  let enemyCount = 0;
  let enemyId = 0;
  let time = 0;
  let timeScale = 1;
  let nextSpawn = CONFIG.spawnInterval;
  let nextElite = CONFIG.eliteFirst;
  let bossSpawned = false;
  let boss = null;
  let eliteTokens = 0;
  const maxHp = CONFIG.playerHp;
  let hp = maxHp;
  let invincible = false;
  let hurtCooldown = 0;
  let dead = false;
  let won = false;
  let hitstop = 0;
  let shake = 0;
  let touchFlash = 0;
  let visualTime = 0;

  function angleDelta(from, to) {
    return Math.atan2(Math.sin(to - from), Math.cos(to - from));
  }

  function smooth(start, end, value) {
    const t = THREE.MathUtils.clamp((value - start) / (end - start), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function swingProgress(progress) {
    return smooth(0.16, 0.86, progress);
  }

  function movePlayer(dt) {
    const x = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    const z = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
    const keyboardMoving = x !== 0 || z !== 0;
    const moveX = keyboardMoving ? x : joystick.x;
    const moveZ = keyboardMoving ? z : joystick.y;
    const out = keyboardMoving ? 1 : Math.hypot(moveX, moveZ);
    if (out > 0) {
      lastMoveDir.set(moveX, 0, moveZ * Math.SQRT2).normalize();
    }
    const targetSpeed = SPEED * out * (slashAge < SWING_TIME ? 0.72 : 1);
    targetVelocity.copy(lastMoveDir).multiplyScalar(targetSpeed);
    const tau = targetSpeed < velocity.length() ? TAU_DECEL : TAU_ACCEL;
    velocity.lerp(targetVelocity, 1 - Math.exp(-dt / tau));
    if (velocity.length() < 0.05) velocity.set(0, 0, 0);
    const speedActual = velocity.length();
    position.addScaledVector(velocity, dt);
    walkPhase += dt * speedActual * (13 / SPEED);
    gait += (THREE.MathUtils.clamp(speedActual / SPEED * 1.4, 0, 1) - gait) * (1 - Math.exp(-16 * dt));
    const direction = out > 0 && speedActual > 0 ? velocity : lastMoveDir;
    const look = slashAge < SWING_TIME ? slashAngle : Math.atan2(direction.x, direction.z);
    const turn = angleDelta(facingAngle, look) * (1 - Math.exp(-TURN_RATE * dt));
    facingAngle += THREE.MathUtils.clamp(turn, -18 * dt, 18 * dt);
    facingAngle = angleDelta(0, facingAngle);
    player.root.rotation.y = facingAngle;
  }

  const heroPoseState = { time: 0, walkPhase: 0, gait: 0, slashing: false, slashProgress: 0, aim: 0, recovery: 0 };
  let previewMode = null;
  let previewTime = 0;
  let wasSwinging = false;
  let recoveryUntil = 0;
  function updateHeroPose() {
    const preview = previewMode !== null;
    const swinging = slashAge < SWING_TIME;
    if (wasSwinging && !swinging) recoveryUntil = visualTime + 0.12;
    wasSwinging = swinging;
    heroPoseState.time = preview ? previewTime : visualTime;
    heroPoseState.walkPhase = preview ? (previewMode === 'walk' ? previewTime * TURN : 0) : walkPhase;
    heroPoseState.gait = preview ? Number(previewMode === 'walk') : gait;
    heroPoseState.slashing = preview ? previewMode === 'slash' : swinging;
    heroPoseState.slashProgress = preview
      ? (previewMode === 'slash' ? THREE.MathUtils.clamp(previewTime, 0, 1) : 0)
      : slashAge / SWING_TIME;
    heroPoseState.aim = preview ? 0 : angleDelta(facingAngle, slashAngle);
    heroPoseState.recovery = preview ? 0 : THREE.MathUtils.clamp((recoveryUntil - visualTime) / 0.12, 0, 1);
    posePlayer(player, heroPoseState);
  }

  function recompute(id) {
    stats[id] = weaponStats(weapons[id], passives.has(CONFIG.weapons[id].passive));
  }

  function refreshProgress() {
    hud.progress(eliteTokens);
    hud.showChoice(!dead && !won && eliteTokens > 0
      ? Object.keys(weapons).find(id => canEvolve(id)) : null);
  }

  function grantWeapon(id, announce = true) {
    if (!Object.hasOwn(weapons, id) || weapons[id].owned) return false;
    const seed = id === 'blade' ? affixSeed : JSON.stringify([affixSeed, id]);
    const roll = rollAffixes(seededRandom(seed), {}, id);
    Object.assign(weapons[id], roll, { owned: true });
    recompute(id);
    weapons[id].timer = id === 'blade' ? stats[id].interval : 0;
    if (announce) hud.toast(`獲得 ${CONFIG.weapons[id].name} — ${roll.rarity} · ${roll.affixes.map(a => formatAffix(a)).join('・')}`);
    refreshProgress();
    return true;
  }

  function grantPassive(passive) {
    const id = Object.keys(weapons).find(id => CONFIG.weapons[id].passive === passive);
    if (!id || passives.has(passive)) return false;
    passives.add(passive);
    if (weapons[id].owned) recompute(id);
    hud.toast(`獲得 ${CONFIG.weapons[id].passiveName}`);
    refreshProgress();
    return true;
  }

  function levelChanged(weapon) {
    const spec = CONFIG.weapons[weapon.id];
    recompute(weapon.id);
    hud.toast(`${spec.name} Lv${weapon.level}`);
    if (weapon.level >= CONFIG.passiveLevel) grantPassive(spec.passive);
  }

  function canEvolve(id) {
    const weapon = weapons[id];
    return weapon.owned && !weapon.evolution && weapon.level === CONFIG.maxLevel
      && passives.has(CONFIG.weapons[id].passive);
  }

  function evolve(id, route, bypass) {
    if (!Object.hasOwn(weapons, id) || !['A', 'B'].includes(route) || dead || won) return false;
    const weapon = weapons[id];
    if (!weapon.owned || weapon.evolution || (!bypass && (!canEvolve(id) || eliteTokens < 1))) return false;
    if (eliteTokens > 0) eliteTokens--;
    weapon.evolution = route;
    recompute(id);
    hud.toast(`進化 · ${CONFIG.weapons[id].routes[route]}`);
    refreshProgress();
    return true;
  }

  function recordKills(count, type, id = 'blade') {
    kills += count;
    weaponKills[id] += count;
    killsOutput.value = String(kills);
    if (type === 'elite') eliteTokens += count;
    const weapon = weapons[id];
    if (addXp(weapon, CONFIG.xp[type] * count)) levelChanged(weapon);
    for (const [slot, spec] of Object.entries(CONFIG.weapons)) {
      if (kills >= spec.unlock) grantWeapon(slot);
    }
    refreshProgress();
  }

  function publicWeapon(id) {
    const weapon = weapons[id];
    const { owned, rarity, level, xp, totalXp, evolution } = weapon;
    const affixes = resolveAffixes(weapon, evolution, passives.has(CONFIG.weapons[id].passive))
      .map(({ id, name, kind, points, value, label, effect }) => ({ id, name, kind, points, value, label, effect }));
    const { affixDamage, ...values } = stats[id] ?? {};
    return {
      id, owned, level, xp, totalXp, rarity, affixes, evolution,
      threshold: level === CONFIG.maxLevel ? null : CONFIG.threshold(level),
      maxLevel: CONFIG.maxLevel,
      damageMultiplier: damageMultiplier(level),
      affixDamageMul: affixDamage?.(0),
      effectiveDamage: affixDamage ? values.damage * affixDamage(0) : undefined,
      effects: id === 'blade' ? {
        arcMul: 1 + (affixes.find(a => a.id === 'wide' && !a.effect)?.value ?? 0),
        lengthMul: 1 + (affixes.find(a => (a.effect ?? a.id) === 'reach')?.value ?? 0),
        centerMul: 1 + (values.center ?? 0),
        damageMul: affixDamage?.(0),
        intervalDiv: 1 + (affixes.find(a => a.id === 'tempo')?.value ?? 0),
      } : values,
      stats: values,
    };
  }

  const getWeapons = () => Object.fromEntries(Object.keys(weapons).map(id => [id, publicWeapon(id)]));
  function getProgress() {
    const slots = getWeapons();
    return { ...slots.blade, ...slots };
  }

  function spawnEnemy(type, x, z) {
    if (!Object.hasOwn(CONFIG.enemies, type) || dead || won || (type === 'boss' && bossSpawned)) return null;
    const spec = CONFIG.enemies[type];
    let enemy = enemies.find(candidate => candidate.hp <= 0);
    const reused = !enemy && enemies.length >= CONFIG.maxEnemies;
    // Reserve timed encounters even when the pool is full of regular enemies.
    if (reused && (type === 'elite' || type === 'boss')) {
      enemy = enemies.find(candidate => candidate.type !== 'elite' && candidate.type !== 'boss');
      if (!enemy && type === 'boss') enemy = enemies.find(candidate => candidate.type === 'elite');
    }
    if (!enemy) {
      if (reused) return null;
      enemy = createEnemy();
      enemy.normalMaterials = enemy.materials;
      enemies.push(enemy);
      scene.add(enemy.root);
    }
    const angle = spawnRandom() * TURN;
    const radius = viewRadius + Math.hypot(position.x - follow.x, position.z - follow.z) + 2 + spawnRandom() * 2.3;
    const offsetX = Math.sin(angle) * radius;
    const offsetZ = Math.cos(angle) * radius;
    enemy.root.position.set(x ?? position.x + offsetX, 0, z ?? position.z + offsetZ);
    enemy.root.rotation.y = Math.atan2(position.x - enemy.root.position.x, position.z - enemy.root.position.z);
    enemy.root.visible = true;
    if (spec.tint && !enemyMaterials.has(type)) {
      const ink = new THREE.MeshBasicMaterial({ color: spec.tint });
      const trim = new THREE.MeshBasicMaterial({ color: spec.tint });
      trim.color.multiplyScalar(0.58);
      enemyMaterials.set(type, enemy.normalMaterials.map((material, i) =>
        i === 0 || i === 5 || i === 7 ? ink : i === 1 || i === 4 ? trim : material));
    }
    enemy.materials = enemyMaterials.get(type) ?? enemy.normalMaterials;
    const baseSpeed = (1.63 + spawnRandom() * 0.64) * spec.speed;
    Object.assign(enemy, { id: ++enemyId, type, hp: spec.hp, maxHp: spec.hp, flash: 0,
      vx: 0, vz: 0, phase: spawnRandom() * TURN, baseSpeed, speed: baseSpeed, rawSlow: 0, slow: 0 });
    enemy.root.scale.setScalar(spec.scale);
    setEnemyFlash(enemy, false);
    if (!reused) enemyCount++;
    if (type === 'boss') {
      boss = enemy;
      bossSpawned = true;
      hud.vitals(hp, maxHp, time, boss);
    }
    return enemy.id;
  }

  function endRun(victory) {
    won = victory;
    dead = !victory;
    resetInput();
    velocity.set(0, 0, 0);
    hud.end(victory, time, kills);
  }

  function setHp(value) {
    if (!Number.isFinite(value) || dead || won) return hp;
    hp = THREE.MathUtils.clamp(value, 0, maxHp);
    if (hp === 0) endRun(false);
    hud.vitals(hp, maxHp, time, boss);
    return hp;
  }

  function moveEnemies(dt) {
    const drag = Math.exp(-7.8 * dt);
    hurtCooldown = Math.max(0, hurtCooldown - dt);
    const caps = CONFIG.caps;
    for (const enemy of enemies) {
      if (enemy.hp <= 0) continue;
      enemy.slow = enemy.type === 'elite' ? Math.min(caps.eliteSlow, enemy.rawSlow / 2)
        : Math.min(enemy.rawSlow, enemy.type === 'boss' ? caps.bossSlow : caps.slow);
      enemy.speed = enemy.baseSpeed * (1 - enemy.slow);
      const at = enemy.root.position;
      const x = position.x - at.x;
      const z = position.z - at.z;
      const distance = Math.hypot(x, z);
      const contact = 0.7 + (enemy.root.scale.x - 1) * 0.28;
      if (distance > contact) {
        const stride = Math.min(distance - contact, enemy.speed * dt) / distance;
        at.x += x * stride;
        at.z += z * stride;
        const aim = Math.atan2(x, z);
        enemy.root.rotation.y += angleDelta(enemy.root.rotation.y, aim) * (1 - Math.exp(-10 * dt));
      } else if (!invincible && hurtCooldown === 0) {
        touchFlash = 0.55;
        hurtCooldown = CONFIG.iFrames;
        setHp(hp - CONFIG.enemies[enemy.type].contact);
        if (dead) return;
      }
      at.x += enemy.vx * dt;
      at.z += enemy.vz * dt;
      enemy.vx *= drag;
      enemy.vz *= drag;
      enemy.phase += dt * (distance > contact ? 9 * (1 - enemy.slow) : 2);
      const step = Math.sin(enemy.phase);
      enemy.body.position.y = 0.69 + Math.abs(step) * 0.04;
      for (const { arm, leg, side } of enemy.limbs) {
        arm.rotation.x = -0.39 + side * step * 0.23;
        leg.rotation.x = -side * step * 0.45;
      }
      if (enemy.flash > 0) {
        enemy.flash -= dt;
        if (enemy.flash <= 0) setEnemyFlash(enemy, false);
      }
    }
  }

  function damageEnemy(enemy, damage, id, dx, dz) {
    if (enemy.hp <= 0 || dead || won) return;
    hits[id]++;
    enemy.hp = Math.max(0, enemy.hp - damage);
    const at = enemy.root.position;
    const killed = enemy.hp === 0;
    effects.hit(at.x, at.z, Math.round(damage), killed, dx, dz);
    if (killed) {
      enemy.root.visible = false;
      enemyCount--;
      recordKills(1, enemy.type, id);
      if (enemy === boss) {
        boss = null;
        endRun(true);
      }
    } else {
      if (id === 'blade') {
        const push = 5.5 / enemy.root.scale.x ** 2;
        enemy.vx = dx * push;
        enemy.vz = dz * push;
      }
      enemy.flash = 0.1;
      setEnemyFlash(enemy, true);
    }
  }

  function slashHits({ x, z, angle, arc, radius, damage, stats, center }) {
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    const minDot = Math.cos(arc);
    const centerDot = Math.cos(arc / 3);
    let connected = false;
    for (const enemy of enemies) {
      if (enemy.hp <= 0) continue;
      const at = enemy.root.position;
      const ox = at.x - x;
      const oz = at.z - z;
      const distance = Math.hypot(ox, oz);
      const dot = ox * dx + oz * dz;
      if (distance > radius || dot < distance * minDot) continue;
      connected = true;
      damageEnemy(enemy, damage * stats.affixDamage(dot >= distance * centerDot ? center : 0), 'blade', dx, dz);
    }
    if (connected) {
      hitstop = 0.035;
      shake = 0.17;
    }
  }

  let visualArc;
  let visualRadius;
  function showSlash(slash) {
    if (visualArc !== slash.arc || visualRadius !== slash.radius) {
      effects.setSlashShape(slash.arc, slash.radius);
      visualArc = slash.arc;
      visualRadius = slash.radius;
    }
    effects.startSlash(slash.x, slash.z, slash.angle);
  }

  function beginSlash() {
    const { stats, route, angle } = pendingSlash;
    const c = CONFIG.combat;
    pendingSlash = null;
    slashAge = 0;
    slashAngle = angle;
    slashCount++;
    const damage = stats.damage * (charged ? c.empowered : 1);
    charged = false;
    chargeTime = 0;
    currentSlash = { x: position.x, z: position.z, angle, stats, arc: stats.arc,
      radius: stats.radius, center: stats.center, damage: damage * (route === 'B' ? c.bladeB.frontDamage : 1) };
    if (route === 'B') {
      followupSlashes.push({ ...currentSlash, angle: angle + Math.PI, arc: stats.backArc, radius: stats.backRadius,
        center: 0, damage: damage * c.bladeB.backDamage, at: time + SWING_TIME * 0.54 + c.bladeB.gap });
    } else if (!route && slashCount % 4 === 0) {
      for (let i = 1; i <= stats.echoes; i++) {
        followupSlashes.push({ ...currentSlash, damage: damage * c.echoDamage,
          at: time + SWING_TIME * 0.54 + c.echoInterval * i });
      }
    }
    showSlash(currentSlash);
  }

  function stepWeapons(dt) {
    const blade = weapons.blade;
    if (passives.has('tiaoxi') && !charged) {
      chargeTime = velocity.lengthSq() === 0 ? chargeTime + dt : 0;
      charged = chargeTime >= CONFIG.combat.charge;
    }
    if (slashAge < SWING_TIME) {
      const before = slashAge;
      slashAge = Math.min(SWING_TIME, slashAge + dt);
      if (before < SWING_TIME * 0.54 && slashAge >= SWING_TIME * 0.54) slashHits(currentSlash);
    }
    while (followupSlashes.length && followupSlashes[0].at <= time && !won) {
      const slash = followupSlashes.shift();
      showSlash(slash);
      slashHits(slash);
    }
    if (won) return;
    blade.timer -= dt;
    if (blade.timer <= 0) {
      blade.timer += stats.blade.interval;
      pendingSlash = { stats: stats.blade, route: blade.evolution, angle: Math.atan2(lastMoveDir.x, lastMoveDir.z),
        at: time + (blade.evolution === 'A' ? CONFIG.combat.bladeA.windup : 0) };
    }
    if (pendingSlash?.at <= time) beginSlash();
    const dart = weapons.dart;
    if (dart.owned && (dart.timer -= dt) <= 0) {
      dart.timer = combat.fireDarts(stats.dart, dart.evolution) ? stats.dart.interval : 0;
    }
    const talisman = weapons.talisman;
    if (talisman.owned && (talisman.timer -= dt) <= 0) {
      talisman.timer = stats.talisman.interval;
      combat.placeArray(stats.talisman, talisman.evolution);
    }
  }

  function updateSpawns(includeRegular) {
    if (!spawnEnabled) return;
    if (!bossSpawned && time >= CONFIG.bossTime) spawnEnemy('boss');
    if (time >= nextElite) {
      const due = 1 + Math.floor((time - nextElite) / CONFIG.eliteInterval);
      nextElite += due * CONFIG.eliteInterval;
      for (let i = 0; i < Math.min(due, CONFIG.maxEnemies); i++) {
        if (spawnEnemy('elite') === null) break;
      }
    }
    if (time < nextSpawn) return;
    const escalation = Math.min(1, time / CONFIG.bossTime);
    if (includeRegular && enemyCount < CONFIG.maxEnemies) {
      const choice = spawnRandom();
      const tough = 0.15 + escalation * 0.23;
      const fast = 0.15 + escalation * 0.19;
      spawnEnemy(choice < tough ? 'tough' : choice < tough + fast ? 'fast' : 'zako');
    }
    nextSpawn = time + THREE.MathUtils.lerp(CONFIG.spawnInterval, CONFIG.minSpawnInterval, escalation);
  }

  function simulate(dt) {
    time += dt;
    movePlayer(dt);
    updateSpawns(true);
    touchFlash = Math.max(0, touchFlash - dt * 0.78);
    for (const enemy of enemies) enemy.rawSlow = 0;
    combat.stepArrays(dt);
    if (won) return;
    moveEnemies(dt);
    if (dead) return;
    combat.stepDarts(dt);
    if (!won) stepWeapons(dt);
    updateHeroPose();
  }

  grantWeapon('blade', false);
  hud.vitals(hp, maxHp, time, boss);

  function draw(dt, simulationDt) {
    follow.lerp(position, 1 - Math.exp(-5.5 * simulationDt));
    visualTime += dt;
    const strength = shake * shake * 5.4;
    const x = follow.x + Math.sin(visualTime * 121) * strength;
    const z = follow.z + Math.cos(visualTime * 143) * strength;
    shake = Math.max(0, shake - dt);
    camera.position.set(x, 16, z + 16);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    ground.position.set(Math.round(follow.x / 4) * 4, 0, Math.round(follow.z / 4) * 4);
    vignette.style.opacity = touchFlash;
    effects.drawNumbers(camera, width, height);
    renderer.render(scene, camera);
  }

  let previousTime = performance.now();
  let fpsTime = 0;
  let frames = 0;
  function frame(now) {
    if (!running) return;
    const elapsed = Math.max(0, (now - previousTime) / 1000);
    previousTime = now;
    const dt = Math.min(elapsed, 0.05);
    const stopped = Math.min(hitstop, dt);
    hitstop -= stopped;
    const simulationDt = (dt - stopped) * timeScale;
    let remaining = simulationDt;
    while (remaining > 0 && !dead && !won) {
      const step = Math.min(remaining, 1 / 60);
      simulate(step);
      remaining -= step;
    }
    effects.step(dt, swingProgress(slashAge / SWING_TIME));
    hud.vitals(hp, maxHp, time, boss);
    draw(dt, simulationDt);

    fpsTime += elapsed;
    frames++;
    if (fpsTime >= 0.5) {
      fpsOutput.value = String(Math.round(frames / fpsTime));
      fpsTime = 0;
      frames = 0;
    }
    requestAnimationFrame(frame);
  }

  window.__game = {
    getProgress,
    addKills(count, type = 'zako') {
      const knownType = Object.prototype.hasOwnProperty.call(CONFIG.xp, type);
      if (!Number.isSafeInteger(count) || count < 0 || !knownType) {
        throw new RangeError('無效的擊倒數或敵人類型');
      }
      if (count > 0) recordKills(count, type);
      return getProgress();
    },
    rerollForTest(seed = affixSeed, forced) {
      const previousCooldown = stats.blade.interval;
      Object.assign(weapons.blade, rollAffixes(seededRandom(seed), forced));
      recompute('blade');
      weapons.blade.timer *= stats.blade.interval / previousCooldown;
      refreshProgress();
      return getProgress();
    },
    grantWeapon,
    grantPassive,
    setLevel(id, level) {
      if (!Object.hasOwn(weapons, id) || !Number.isInteger(level) || level < 1 || level > CONFIG.maxLevel) return false;
      grantWeapon(id);
      Object.assign(weapons[id], { level, xp: 0 });
      levelChanged(weapons[id]);
      refreshProgress();
      return true;
    },
    forceElite: () => spawnEnemy('elite', position.x + 4, position.z - 1),
    forceBoss: () => spawnEnemy('boss', position.x + 4, position.z + 2),
    grantEliteToken(count = 1) {
      if (!Number.isSafeInteger(count) || count < 0) return false;
      eliteTokens += count;
      refreshProgress();
      return eliteTokens;
    },
    chooseEvolution: (id, route) => evolve(id, route, true),
    setTimeScale(value) {
      if (!Number.isFinite(value) || value < 0 || value > 20) return false;
      timeScale = value;
      return true;
    },
    skipTime(seconds) {
      if (!Number.isFinite(time + seconds) || !Number.isFinite(seconds) || seconds < 0 || dead || won) return false;
      // Preserve combat lifetimes while moving the encounter schedule forward.
      for (const slash of followupSlashes) slash.at += seconds;
      if (pendingSlash) pendingSlash.at += seconds;
      time += seconds;
      updateSpawns(false);
      hud.vitals(hp, maxHp, time, boss);
      return time;
    },
    getEnemies: () => enemies.filter(enemy => enemy.hp > 0).map(enemy => {
      const { id, type, hp, maxHp, speed, baseSpeed, slow } = enemy;
      const { x, z } = enemy.root.position;
      return { id, type, hp, maxHp, speed, baseSpeed, slow, x, z };
    }),
    getArrays: combat.getArrays,
    getStats: () => ({ hits: { ...hits }, kills: { ...weaponKills } }),
    setInvincible(value) { invincible = Boolean(value); },
    spawnEnemy,
    setHp,
    killAll(type) {
      for (const enemy of enemies) {
        if (enemy.hp > 0 && enemy !== boss && (!type || type === enemy.type)) {
          damageEnemy(enemy, enemy.hp, 'blade', 0, 0);
        }
      }
      if (boss && (!type || type === 'boss')) damageEnemy(boss, boss.hp, 'blade', 0, 0);
    },
    // Pose-only override: simulation, facing, cooldown and damage keep running.
    previewPose(mode, t = 0) {
      if (mode !== null && mode !== 'idle' && mode !== 'walk' && mode !== 'slash') {
        throw new RangeError('Pose mode must be idle, walk, slash, or null');
      }
      if (!Number.isFinite(t)) throw new TypeError('Pose time must be finite');
      previewMode = mode;
      previewTime = t;
      updateHeroPose();
    },
    getHeroStats() {
      let triangles = 0;
      let shadowTriangles = 0;
      let meshes = 0;
      const materials = new Set();
      // Include hidden weapon meshes so the count is stable during attacks.
      player.root.traverse(mesh => {
        if (!mesh.isMesh) return;
        meshes++;
        const geometry = mesh.geometry;
        const count = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
        if (geometry.type === 'CircleGeometry' && mesh.material.isMeshBasicMaterial) {
          shadowTriangles += count;
        } else {
          triangles += count;
          for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            materials.add(material);
          }
        }
      });
      return {
        triangles, shadowTriangles, meshes,
        materials: [...materials].map(material => ({
          name: material.name, hasMap: !!material.map, hasNormalMap: !!material.normalMap,
          roughness: material.roughness, metalness: material.metalness,
        })),
      };
    },
    get joystick() {
      return { ...joystick };
    },
    getState() {
      const keyboardMoving = (keys.has('KeyD') || keys.has('ArrowRight')) !== (keys.has('KeyA') || keys.has('ArrowLeft'))
        || (keys.has('KeyS') || keys.has('ArrowDown')) !== (keys.has('KeyW') || keys.has('ArrowUp'));
      const joystickMoving = joystick.x !== 0 || joystick.y !== 0;
      const inputSource = keyboardMoving ? 'keyboard' : (joystickMoving ? 'joystick' : 'none');
      return {
        joystick: { ...joystick },
        inputSource,
        playerPos: { x: position.x, y: position.y, z: position.z },
        velocity: { x: velocity.x, z: velocity.z },
        speed: velocity.length(),
        facingAngle,
        lastMoveDir: { x: lastMoveDir.x, y: lastMoveDir.y, z: lastMoveDir.z },
        kills, hp, maxHp, dead, won, time, eliteTokens, passives: [...passives], weapons: getWeapons(),
        enemyCount,
        slashCount,
        slashing: slashAge < SWING_TIME,
      };
    },
  };

  requestAnimationFrame(frame);
}
