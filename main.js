import * as THREE from 'three';
import { createEnemy, createPlayer, posePlayer, setEnemyFlash } from './src/figures.js';
import { createEffects } from './src/effects.js';
import { CONFIG, addXp, createProgress, damageMultiplier, formatAffix, resolveEffects, rollAffixes } from './src/progression.js';

const SPEED = 5.2;
const SLASH_COOLDOWN = 0.8;
const SWING_TIME = 0.18;
const HALF_ARC = 55 * Math.PI / 180;
const SLASH_RADIUS = 3;
const BASE_DAMAGE = 12;
const MAX_ENEMIES = 40;
const ENEMY_TYPES = [
  { id: 'zako', phaseMin: 0, phaseMax: 0.70, hp: 30, speedMul: 1, scale: 1 },
  { id: 'fast', phaseMin: 0.70, phaseMax: 0.85, hp: 22, speedMul: 1.35, scale: 0.88 },
  { id: 'tough', phaseMin: 0.85, phaseMax: 1, hp: 54, speedMul: 0.78, scale: 1.2 },
];
const SPAWN_INTERVAL = 0.6;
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
  const enemies = Array.from({ length: spawnEnabled ? MAX_ENEMIES : 0 }, () => {
    const enemy = createEnemy();
    scene.add(enemy.root);
    return enemy;
  });
  const progress = createProgress();
  let totalXp = 0;
  let roll = rollAffixes(seededRandom(affixSeed));
  let modifiers = resolveEffects(roll.affixes);
  const halfArc = () => HALF_ARC * modifiers.arcMul;
  const radius = () => SLASH_RADIUS * modifiers.lengthMul;
  const effectiveDamage = () => BASE_DAMAGE * damageMultiplier(progress.level) * modifiers.damageMul;
  const slashCooldown = () => SLASH_COOLDOWN / modifiers.intervalDiv;
  const nextThreshold = () => progress.level === CONFIG.maxLevel ? null : CONFIG.threshold(progress.level);
  const effects = createEffects(scene, document.querySelector('#numbers'), halfArc(), radius());

  const weaponCard = document.querySelector('#weapon-card');
  const weaponLevel = document.querySelector('#weapon-level');
  const weaponXp = document.querySelector('#weapon-xp');
  const weaponBar = document.querySelector('#weapon-bar');
  const weaponRarity = document.querySelector('#weapon-rarity');
  const weaponAffixes = document.querySelector('#weapon-affixes');
  const levelFlash = document.querySelector('#level-flash');
  let flashAnimation;
  let glowAnimation;

  function updateProgressHud() {
    const threshold = nextThreshold();
    weaponLevel.textContent = `斷水刀 Lv ${progress.level}${threshold === null ? ' 滿級' : ''}`;
    weaponXp.textContent = threshold === null ? 'MAX' : `修為 ${progress.xp}/${threshold}`;
    weaponBar.max = threshold ?? 1;
    weaponBar.value = threshold === null ? 1 : progress.xp;
  }

  function updateAffixHud() {
    weaponRarity.textContent = roll.rarity;
    weaponRarity.dataset.rarity = roll.rarity;
    weaponAffixes.replaceChildren(...roll.affixes.map(affix => {
      const line = document.createElement('li');
      line.textContent = formatAffix(affix);
      return line;
    }));
  }

  function recordKills(count, type) {
    const amount = CONFIG.xp[type] * count;
    kills += count;
    killsOutput.value = String(kills);
    totalXp += amount;
    const levelsGained = addXp(progress, amount);
    updateProgressHud();
    if (levelsGained) {
      levelFlash.textContent = `斷水刀 Lv${progress.level}`;
      flashAnimation?.cancel();
      glowAnimation?.cancel();
      flashAnimation = levelFlash.animate(
        [{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }],
        { duration: 1200, easing: 'ease-out' },
      );
      glowAnimation = weaponCard.animate(
        [{ boxShadow: '0 0 18px #f4d78aab' }, { boxShadow: '0 0 0 #f4d78a00' }],
        { duration: 800, easing: 'ease-out' },
      );
    }
  }

  function getProgress() {
    return {
      ...progress,
      threshold: nextThreshold(),
      maxLevel: CONFIG.maxLevel,
      totalXp,
      damageMultiplier: damageMultiplier(progress.level),
      affixDamageMul: modifiers.damageMul,
      effectiveDamage: effectiveDamage(),
      rarity: roll.rarity,
      affixes: roll.affixes.map(affix => ({ ...affix })),
      effects: { ...modifiers },
    };
  }

  updateProgressHud();
  updateAffixHud();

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
    if (!running || event.pointerType !== 'touch' || joystickPointer !== null) return;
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
  let slashTimer = slashCooldown();
  let slashAngle = facingAngle;
  let slashX = 0;
  let slashZ = 0;
  let kills = 0;
  let enemyCount = 0;
  let spawnTimer = SPAWN_INTERVAL;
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

  function spawnEnemy() {
    const enemy = enemies.find(candidate => candidate.hp <= 0);
    if (!enemy) return;
    const angle = spawnRandom() * TURN;
    const radius = viewRadius + Math.hypot(position.x - follow.x, position.z - follow.z) + 2 + spawnRandom() * 2.3;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;
    enemy.root.position.set(position.x + x, 0, position.z + z);
    enemy.root.rotation.y = Math.atan2(-x, -z);
    enemy.root.visible = true;
    const phase = spawnRandom();
    const type = ENEMY_TYPES.find(candidate => phase < candidate.phaseMax);
    enemy.type = type.id;
    enemy.hp = type.hp;
    enemy.root.scale.setScalar(type.scale);
    enemy.flash = 0;
    enemy.vx = enemy.vz = 0;
    // Remap the variant's phase bucket without advancing the spawn RNG again.
    enemy.phase = (phase - type.phaseMin) / (type.phaseMax - type.phaseMin) * TURN;
    enemy.speed = (1.63 + spawnRandom() * 0.64) * type.speedMul;
    setEnemyFlash(enemy, false);
    enemyCount++;
  }

  function moveEnemies(dt) {
    const drag = Math.exp(-7.8 * dt);
    for (const enemy of enemies) {
      if (enemy.hp <= 0) continue;
      const at = enemy.root.position;
      const x = position.x - at.x;
      const z = position.z - at.z;
      const distance = Math.hypot(x, z);
      if (distance > 0.7) {
        const stride = Math.min(distance - 0.7, enemy.speed * dt) / distance;
        at.x += x * stride;
        at.z += z * stride;
        const aim = Math.atan2(x, z);
        enemy.root.rotation.y += angleDelta(enemy.root.rotation.y, aim) * (1 - Math.exp(-10 * dt));
      } else {
        touchFlash = 0.2;
      }
      at.x += enemy.vx * dt;
      at.z += enemy.vz * dt;
      enemy.vx *= drag;
      enemy.vz *= drag;
      enemy.phase += dt * (distance > 0.7 ? 9 : 2);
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

  function slashHits() {
    const dx = Math.sin(slashAngle);
    const dz = Math.cos(slashAngle);
    const arc = halfArc();
    const minDot = Math.cos(arc);
    const centerDot = Math.cos(arc / 3);
    const reach = radius();
    let connected = false;
    for (const enemy of enemies) {
      if (enemy.hp <= 0) continue;
      const at = enemy.root.position;
      const x = at.x - slashX;
      const z = at.z - slashZ;
      const distance = Math.hypot(x, z);
      const dot = x * dx + z * dz;
      if (distance > reach || dot < distance * minDot) continue;

      connected = true;
      const damage = effectiveDamage() * (dot >= distance * centerDot ? modifiers.centerMul : 1);
      enemy.hp -= damage;
      const killed = enemy.hp <= 0;
      effects.hit(at.x, at.z, Math.round(damage), killed, dx, dz);
      if (killed) {
        enemy.root.visible = false;
        enemyCount--;
        recordKills(1, enemy.type);
      } else {
        enemy.vx = dx * 5.5;
        enemy.vz = dz * 5.5;
        enemy.flash = 0.1;
        setEnemyFlash(enemy, true);
      }
    }
    if (connected) {
      hitstop = 0.05;
      shake = 0.17;
    }
  }

  function simulate(dt) {
    movePlayer(dt);
    if (spawnEnabled) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer += SPAWN_INTERVAL;
        spawnEnemy();
      }
    }
    touchFlash = Math.max(0, touchFlash - dt * 0.78);
    moveEnemies(dt);
    slashTimer -= dt;
    if (slashAge < SWING_TIME) {
      const before = slashAge;
      slashAge = Math.min(SWING_TIME, slashAge + dt);
      if (before < SWING_TIME * 0.54 && slashAge >= SWING_TIME * 0.54) slashHits();
    }
    if (slashTimer <= 0) {
      slashTimer += slashCooldown();
      slashAge = 0;
      slashAngle = Math.atan2(lastMoveDir.x, lastMoveDir.z);
      slashX = position.x;
      slashZ = position.z;
      slashCount++;
      effects.startSlash(slashX, slashZ, slashAngle);
    }
    updateHeroPose();
    effects.step(dt, swingProgress(slashAge / SWING_TIME));
  }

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
    const simulationDt = dt - stopped;
    if (simulationDt > 0) simulate(simulationDt);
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
      const previousCooldown = slashCooldown();
      roll = rollAffixes(seededRandom(seed), forced);
      modifiers = resolveEffects(roll.affixes);
      slashTimer *= slashCooldown() / previousCooldown;
      effects.setSlashShape(halfArc(), radius());
      updateAffixHud();
      return getProgress();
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
        kills,
        enemyCount,
        slashCount,
        slashing: slashAge < SWING_TIME,
      };
    },
  };

  requestAnimationFrame(frame);
}
