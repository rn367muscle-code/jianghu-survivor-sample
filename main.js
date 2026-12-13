import * as THREE from 'three';
import { createEnemy, createEnemyBatch, createPlayer, posePlayer, setEnemyFlash } from './src/figures.js';
import { createEffects } from './src/effects.js';
import { CONFIG, bladeCharge, createProgress, damageMultiplier, dartPassiveSpeed, talismanPassiveDuration, formatAffix, resolveAffixes, rollAffixes, weaponStats } from './src/progression.js';
import { createCombat } from './src/combat.js';
import { createEnemyGrid } from './src/enemy-grid.js';
import { createHud } from './src/hud.js';

const SPEED = 5.2;
const SWING_TIME = 0.18;
const TURN = Math.PI * 2;
const CRIT_CHANCE = 0.1;
const CRIT_DAMAGE = 1.8;
const HITSTOP = 0.05;
const phases = { blade: 0.38, dart: 0.63, talisman: 0.91 };
const windups = { blade: 0.15, dart: 0.14, talisman: 0.18 };
const statLabels = {
  damage: '傷害', interval: '攻擊間隔', arc: '扇角', radius: '範圍', echoes: '殘響',
  count: '鏢數', hits: '每鏢命中', speed: '鏢速', spread: '散角', duration: '持續',
  delay: '啟動延遲', tick: '傷害間隔',
};

const params = new URLSearchParams(location.search);
const stressTarget = Math.min(1000, Math.max(0, Math.floor(Number(params.get('stress')) || 0)));
const enemyCapacity = Math.max(CONFIG.maxEnemies, stressTarget);
const lowDpr = params.get('lowdpr') === '1';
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
const critRandom = seededRandom(JSON.stringify([runSeed, 'crit']));
const choiceRandom = seededRandom(JSON.stringify([runSeed, 'choices']));

function showWebGLFallback() {
  document.querySelector('#game').hidden = true;
  document.querySelector('#webgl-fallback').hidden = false;
}

function createRenderer() {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', { antialias: !stressTarget && !lowDpr, alpha: false });
    if (!context) return null;

    // The renderer reports construction failures before throwing. The fallback handles them here.
    const previousConsole = THREE.getConsoleFunction();
    THREE.setConsoleFunction(() => {});
    try {
      return new THREE.WebGLRenderer({ canvas, context, antialias: !stressTarget && !lowDpr });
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
  const freeEnemies = [];
  const grid = createEnemyGrid(enemies, enemyCapacity);
  const drawEnemies = createEnemyBatch(scene, enemyCapacity);
  fpsOutput.parentElement.hidden = !stressTarget;
  const enemyMaterials = new Map();
  const weapons = Object.fromEntries(Object.keys(CONFIG.weapons).map(id => [id, {
    id, ...createProgress(), owned: false, rarity: null, affixes: [], evolution: null, timer: 0,
  }]));
  const weaponIds = Object.keys(weapons);
  for (const id of weaponIds) weapons[id].cadenceRandom = seededRandom(JSON.stringify([runSeed, id, 'cadence']));
  const passives = new Map();
  const run = createProgress();
  let pendingLevels = 0;
  let levelChoices = [];
  let presentedLevels = 0;
  let autoPick = Boolean(stressTarget);
  let progressDirty = true;
  const hits = { blade: 0, dart: 0, talisman: 0 };
  const weaponKills = { ...hits };
  const stats = {};
  const hud = createHud(weapons, passives, (id, route) => evolve(id, route, false), chooseLevelUp);
  const effects = createEffects(scene, document.querySelector('#numbers'), CONFIG.weapons.blade.base.arc, CONFIG.weapons.blade.base.radius);
  const combat = createCombat(scene, enemies, grid, player.root.position, damageEnemy);

  const STICK_RADIUS = 52; // Knob travel; the visual base radius is 60px.
  const DEADZONE = 0.08;
  const CURVE = 0.8;

  const keys = new Set();
  const moveKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
  window.addEventListener('keydown', event => {
    if (moveKeys.has(event.code) && !levelChoices.length) {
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
    const out = m ** CURVE;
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
    if (!running || dead || won || levelChoices.length || event.pointerType !== 'touch' || joystickPointer !== null) return;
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
    const pixelRatio = Math.min(lowDpr ? 1 : 1.5, window.devicePixelRatio || 1);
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
  const currentSlash = {};
  let combo = 0;
  let nextHeavy = false;
  let chargeTime = 0;
  let charged = false;
  const followupSlashes = Array.from({ length: 6 }, () => ({}));
  let followupCount = 0;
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
  let invincible = Boolean(stressTarget);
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
    const targetSpeed = SPEED * out;
    targetVelocity.copy(lastMoveDir).multiplyScalar(targetSpeed);
    const change = targetVelocity.distanceTo(velocity);
    const transition = targetSpeed < velocity.length() ? 0.05 : 0.06;
    if (change > 0) velocity.lerp(targetVelocity, Math.min(1, SPEED * dt / (transition * change)));
    const speedActual = velocity.length();
    position.addScaledVector(velocity, dt);
    walkPhase += dt * speedActual * (13 / SPEED);
    gait += (THREE.MathUtils.clamp(speedActual / SPEED * 1.4, 0, 1) - gait) * (1 - Math.exp(-16 * dt));
    facingAngle = Math.atan2(lastMoveDir.x, lastMoveDir.z);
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
    stats[id] = weaponStats(weapons[id], passives.get(CONFIG.weapons[id].passive) ?? 0);
  }

  function runThreshold() {
    return CONFIG.threshold(Math.min(run.level, CONFIG.maxLevel));
  }

  function refreshProgress() {
    progressDirty = false;
    killsOutput.value = String(kills);
    hud.progress(eliteTokens, run, runThreshold());
    hud.showChoice(!levelChoices.length && !dead && !won && eliteTokens > 0
      ? weaponIds.find(canEvolve) : null);
  }

  function grantWeapon(id, announce = true) {
    if (!Object.hasOwn(weapons, id) || weapons[id].owned) return false;
    const seed = id === 'blade' ? affixSeed : JSON.stringify([affixSeed, id]);
    const roll = rollAffixes(seededRandom(seed), {}, id);
    Object.assign(weapons[id], roll, { owned: true });
    recompute(id);
    weapons[id].timer = phases[id] + weapons[id].cadenceRandom() * 0.08;
    if (announce) hud.toast(`獲得 ${CONFIG.weapons[id].name} — ${roll.rarity} · ${roll.affixes.map(a => formatAffix(a)).join('・')}`);
    progressDirty = true;
    return true;
  }

  function grantPassive(passive, upgrade = false) {
    const id = weaponIds.find(id => CONFIG.weapons[id].passive === passive);
    if (!id || (!upgrade && passives.has(passive))) return false;
    const level = (passives.get(passive) ?? 0) + 1;
    passives.set(passive, level);
    if (weapons[id].owned) recompute(id);
    hud.toast(`${CONFIG.weapons[id].passiveName} Lv${level}`);
    progressDirty = true;
    return true;
  }

  function upgradeChoice(id, spec) {
    const weapon = weapons[id];
    const level = weapon.level + 1;
    const next = weaponStats({ ...weapon, level }, passives.get(spec.passive) ?? 0);
    const changes = [];
    for (const [key, label] of Object.entries(statLabels)) {
      if (next[key] === undefined || next[key] === stats[id][key]) continue;
      const delta = (next[key] - stats[id][key]) * (key === 'arc' || key === 'spread' ? 180 / Math.PI : 1);
      const unit = ['interval', 'delay', 'tick', 'duration'].includes(key) ? '秒' : key === 'arc' || key === 'spread' ? '°' : '';
      changes.push(`${label} ${delta > 0 ? '+' : ''}${Number(delta.toFixed(2))}${unit}`);
    }
    return { id, kind: 'upgrade', label: `${spec.name} Lv${level}`, detail: changes.join(' · ') };
  }

  function passiveChoice(id, spec) {
    const level = (passives.get(spec.passive) ?? 0) + 1;
    const detail = id === 'blade' ? `靜止 ${bladeCharge(level).toFixed(2)} 秒，強化下一刀`
      : id === 'dart' ? (level === 1 ? '每鏢命中 +1（最多 4 名）' : `鏢速 +${Math.round(dartPassiveSpeed(level) * 100)}%`)
      : `符陣持續 +${Number(talismanPassiveDuration(level).toFixed(2))} 秒`;
    return { id: spec.passive, kind: 'passive', label: `${spec.passiveName} Lv${level}`, detail };
  }

  function drawChoices() {
    const pool = [];
    const newWeapons = [];
    for (const id of weaponIds) {
      const spec = CONFIG.weapons[id];
      if (!weapons[id].owned) {
        const detail = id === 'dart' ? '向最近敵人投擲穿透飛鏢' : '在腳下布置減速傷敵的符陣';
        newWeapons.push({ id, kind: 'weapon', label: `新武器 · ${spec.name}`, detail });
      } else if (weapons[id].level < CONFIG.maxLevel) {
        pool.push(upgradeChoice(id, spec));
      }
      pool.push(passiveChoice(id, spec));
    }
    const guaranteed = presentedLevels < 2 && newWeapons.length
      ? newWeapons.splice(Math.floor(choiceRandom() * newWeapons.length), 1) : [];
    pool.push(...newWeapons);
    while (guaranteed.length < 3) {
      guaranteed.push(pool.splice(Math.floor(choiceRandom() * pool.length), 1)[0]);
    }
    return guaranteed;
  }

  function applyLevelChoice(index) {
    const choice = levelChoices[index];
    levelChoices = [];
    presentedLevels++;
    pendingLevels--;
    if (choice.kind === 'weapon') grantWeapon(choice.id);
    else if (choice.kind === 'passive') grantPassive(choice.id, true);
    else {
      const weapon = weapons[choice.id];
      weapon.level++;
      recompute(choice.id);
      hud.toast(choice.label);
    }
  }

  function presentLevels() {
    if (dead || won) return;
    for (let picks = 0; pendingLevels && picks < 32; picks++) {
      if (!levelChoices.length) levelChoices = drawChoices();
      if (!autoPick) {
        resetInput();
        velocity.set(0, 0, 0);
        hud.showLevel(levelChoices, presentedLevels + 2);
        break;
      }
      applyLevelChoice(0);
    }
    if (!levelChoices.length) hud.showLevel(levelChoices);
    if (progressDirty) refreshProgress();
  }

  function chooseLevelUp(index) {
    if (!Number.isInteger(index) || !levelChoices[index] || dead || won) return false;
    applyLevelChoice(index);
    presentLevels();
    return true;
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
    if (type === 'elite') eliteTokens += count;
    const amount = CONFIG.xp[type] * count;
    const weapon = weapons[id];
    weapon.totalXp += amount;
    weapon.xp += amount;
    run.totalXp += amount;
    run.xp += amount;
    let threshold = runThreshold();
    while (run.level < CONFIG.maxLevel && run.xp >= threshold) {
      run.level++;
      pendingLevels++;
      run.xp -= threshold;
      threshold = runThreshold();
    }
    const extra = Math.floor(run.xp / threshold);
    run.level += extra;
    pendingLevels += extra;
    run.xp -= extra * threshold;
    progressDirty = true;
  }

  function publicWeapon(id) {
    const weapon = weapons[id];
    const { owned, rarity, level, xp, totalXp, evolution } = weapon;
    const affixes = resolveAffixes(weapon, evolution, passives.get(CONFIG.weapons[id].passive) ?? 0)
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
    return { ...slots.blade, ...run, threshold: runThreshold(), maxLevel: null, ...slots };
  }

  function spawnEnemy(type, x, z) {
    if (!Object.hasOwn(CONFIG.enemies, type) || dead || won || (type === 'boss' && bossSpawned)) return null;
    const spec = CONFIG.enemies[type];
    let enemy = freeEnemies.pop();
    const special = type === 'elite' || type === 'boss';
    const reused = !enemy && enemies.length >= enemyCapacity;
    // Reserve timed encounters even when the pool is full of regular enemies.
    if (reused && special) {
      enemy = enemies.find(candidate => candidate.type !== 'elite' && candidate.type !== 'boss');
      if (!enemy && type === 'boss') enemy = enemies.find(candidate => candidate.type === 'elite');
    }
    if (!enemy) {
      if (reused) return null;
      enemy = { root: { position: new THREE.Vector3(), rotation: { y: 0 }, scale: new THREE.Vector3() } };
      enemies.push(enemy);
    }
    if (special && !enemy.figure) {
      enemy.figure = createEnemy();
      scene.add(enemy.figure.root);
    }
    if (enemy.figure) enemy.figure.root.visible = special;
    enemy.special = special;
    const angle = spawnRandom() * TURN;
    const radius = viewRadius + Math.hypot(position.x - follow.x, position.z - follow.z) + 2 + spawnRandom() * 2.3;
    const offsetX = Math.sin(angle) * radius;
    const offsetZ = Math.cos(angle) * radius;
    enemy.root.position.set(x ?? position.x + offsetX, 0, z ?? position.z + offsetZ);
    enemy.root.rotation.y = Math.atan2(position.x - enemy.root.position.x, position.z - enemy.root.position.z);
    if (special) {
      const figure = enemy.figure;
      if (!enemyMaterials.has(type)) {
        const ink = new THREE.MeshBasicMaterial({ color: spec.tint });
        const trim = new THREE.MeshBasicMaterial({ color: spec.tint });
        trim.color.multiplyScalar(0.58);
        enemyMaterials.set(type, figure.materials.map((material, i) =>
          i === 0 || i === 5 || i === 7 ? ink : i === 1 || i === 4 ? trim : material));
      }
      figure.materials = enemyMaterials.get(type);
      setEnemyFlash(figure, false);
    }
    const baseSpeed = (1.63 + spawnRandom() * 0.64) * spec.speed;
    Object.assign(enemy, { id: ++enemyId, type, hp: spec.hp, maxHp: spec.hp, flash: 0,
      vx: 0, vz: 0, phase: spawnRandom() * TURN, baseSpeed, speed: baseSpeed, rawSlow: 0, slow: 0 });
    enemy.root.scale.setScalar(spec.scale);
    grid.invalidate();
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
    levelChoices = [];
    hud.showLevel(levelChoices);
    refreshProgress();
    hud.end(victory, time, kills);
  }

  function setHp(value) {
    if (!Number.isFinite(value) || dead || won) return hp;
    hp = THREE.MathUtils.clamp(value, 0, maxHp);
    if (hp === 0) endRun(false);
    hud.vitals(hp, maxHp, time, boss);
    return hp;
  }

  const neighbors = [];
  function moveEnemies(dt) {
    const drag = Math.exp(-7.8 * dt);
    const turn = 1 - Math.exp(-10 * dt);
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
      let stepX = enemy.vx * dt;
      let stepZ = enemy.vz * dt;
      if (distance > contact) {
        const stride = Math.min(distance - contact, enemy.speed * dt) / distance;
        stepX += x * stride;
        stepZ += z * stride;
        const aim = Math.atan2(x, z);
        enemy.root.rotation.y += angleDelta(enemy.root.rotation.y, aim) * turn;
      } else if (!invincible && hurtCooldown === 0) {
        touchFlash = 0.55;
        hurtCooldown = CONFIG.iFrames;
        setHp(hp - CONFIG.enemies[enemy.type].contact);
        if (dead) return;
      }
      const reach = 0.95;
      grid.query(at.x - reach, at.z - reach, at.x + reach, at.z + reach, neighbors, 12);
      let pushX = 0;
      let pushZ = 0;
      for (const other of neighbors) {
        if (enemy === other) continue;
        const ox = at.x - other.root.position.x;
        const oz = at.z - other.root.position.z;
        const gap = Math.hypot(ox, oz);
        const separation = 0.31 * (enemy.root.scale.x + other.root.scale.x);
        if (gap >= separation) continue;
        if (gap > 0.001) {
          const force = (separation - gap) / gap;
          pushX += ox * force;
          pushZ += oz * force;
        } else {
          pushX += enemy.id < other.id ? -0.2 : 0.2;
          pushZ += (enemy.id ^ other.id) & 1 ? 0.15 : -0.15;
        }
      }
      enemy.nextX = at.x + stepX + THREE.MathUtils.clamp(pushX, -0.9, 0.9) * dt * 3;
      enemy.nextZ = at.z + stepZ + THREE.MathUtils.clamp(pushZ, -0.9, 0.9) * dt * 3;
      enemy.vx *= drag;
      enemy.vz *= drag;
      enemy.phase += dt * (distance > contact ? 9 * (1 - enemy.slow) : 2);
    }
    for (const enemy of enemies) {
      if (enemy.hp > 0) enemy.root.position.set(enemy.nextX, 0, enemy.nextZ);
    }
    grid.invalidate();
  }

  function damageEnemy(enemy, damage, id, dx, dz, heavy = false, debugKill = false) {
    if (enemy.hp <= 0 || dead || won) return;
    hits[id]++;
    const crit = !debugKill && critRandom() < CRIT_CHANCE;
    if (crit) damage *= CRIT_DAMAGE;
    enemy.hp = Math.max(0, enemy.hp - damage);
    const at = enemy.root.position;
    const killed = enemy.hp === 0;
    effects.hit(at.x, at.z, Math.round(damage), killed, dx, dz, crit, enemy.root.scale.x);
    if (heavy || (killed && enemy.special)) {
      hitstop = HITSTOP;
      shake = enemy.type === 'boss' && killed ? 0.21 : 0.16;
    }
    if (killed) {
      if (enemy.figure) enemy.figure.root.visible = false;
      freeEnemies.push(enemy);
      enemyCount--;
      recordKills(1, enemy.type, id);
      if (enemy === boss) {
        boss = null;
        endRun(true);
      }
      return;
    }
    if (dx === 0 && dz === 0) {
      dx = at.x - position.x;
      dz = at.z - position.z;
      const distance = Math.hypot(dx, dz) || 1;
      dx /= distance;
      dz /= distance;
    }
    const resistance = enemy.type === 'boss' ? 0.08 : enemy.type === 'elite' ? 0.35 : 1;
    const push = resistance * (heavy ? 6.4 : id === 'blade' ? 4 : 2.2);
    enemy.vx += dx * push;
    enemy.vz += dz * push;
    enemy.flash = visualTime + 0.08;
    if (enemy.special) setEnemyFlash(enemy.figure, true);
  }

  const slashTargets = [];
  function slashHits({ x, z, angle, arc, radius, damage, stats, center, heavy }) {
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    const minDot = Math.cos(arc);
    const centerDot = Math.cos(arc / 3);
    grid.query(x - radius, z - radius, x + radius, z + radius, slashTargets);
    for (const enemy of slashTargets) {
      const at = enemy.root.position;
      const ox = at.x - x;
      const oz = at.z - z;
      const distance = Math.hypot(ox, oz);
      const dot = ox * dx + oz * dz;
      if (distance > radius || dot < distance * minDot) continue;
      damageEnemy(enemy, damage * stats.affixDamage(dot >= distance * centerDot ? center : 0), 'blade', dx, dz, heavy);
    }
  }

  function showSlash(slash) {
    effects.setSlashShape(slash.arc, slash.radius);
    effects.startSlash(slash.x, slash.z, slash.angle);
  }

  function queueSlash(angle, arc, radius, damage, delay) {
    if (followupCount === followupSlashes.length) return;
    const slash = followupSlashes[followupCount++];
    slash.x = currentSlash.x;
    slash.z = currentSlash.z;
    slash.angle = angle;
    slash.stats = currentSlash.stats;
    slash.arc = arc;
    slash.radius = radius;
    slash.damage = damage;
    slash.center = 0;
    slash.heavy = false;
    slash.at = time + SWING_TIME * 0.54 + delay;
  }

  function beginSlash() {
    const statsNow = stats.blade;
    const route = weapons.blade.evolution;
    const c = CONFIG.combat;
    const heavy = nextHeavy;
    slashAge = 0;
    slashAngle = facingAngle;
    slashCount++;
    const damage = statsNow.damage * (charged ? c.empowered : 1) * (heavy ? 1.55 : 1);
    charged = false;
    chargeTime = 0;
    currentSlash.x = position.x;
    currentSlash.z = position.z;
    currentSlash.angle = slashAngle;
    currentSlash.stats = statsNow;
    currentSlash.arc = statsNow.arc * (heavy ? 1.24 : 1);
    currentSlash.radius = statsNow.radius * (heavy ? 1.12 : 1);
    currentSlash.center = statsNow.center;
    currentSlash.damage = damage * (route === 'B' ? c.bladeB.frontDamage : 1);
    currentSlash.heavy = heavy;
    if (route === 'B') {
      queueSlash(slashAngle + Math.PI, statsNow.backArc, statsNow.backRadius, damage * c.bladeB.backDamage, c.bladeB.gap);
    } else if (!route && slashCount % 4 === 0) {
      for (let i = 1; i <= statsNow.echoes; i++) {
        queueSlash(slashAngle, currentSlash.arc, currentSlash.radius, damage * c.echoDamage, c.echoInterval * i);
      }
    }
    showSlash(currentSlash);
  }

  function jitter(weapon) {
    return 0.92 + 0.16 * weapon.cadenceRandom();
  }

  function stepWeapons(dt) {
    const blade = weapons.blade;
    if (passives.has('tiaoxi') && !charged) {
      chargeTime = velocity.lengthSq() === 0 ? chargeTime + dt : 0;
      charged = chargeTime >= bladeCharge(passives.get('tiaoxi'));
    }
    if (slashAge < SWING_TIME) {
      const before = slashAge;
      slashAge = Math.min(SWING_TIME, slashAge + dt);
      if (before < SWING_TIME * 0.54 && slashAge >= SWING_TIME * 0.54) slashHits(currentSlash);
    }
    while (followupCount && followupSlashes[0].at <= time && !won) {
      const slash = followupSlashes[0];
      for (let i = 1; i < followupCount; i++) followupSlashes[i - 1] = followupSlashes[i];
      followupSlashes[--followupCount] = slash;
      showSlash(slash);
      slashHits(slash);
    }
    if (won) return;
    blade.timer -= dt;
    if (blade.timer <= 0) {
      beginSlash();
      combo = (combo + 1) % 3;
      blade.timer += stats.blade.interval * (nextHeavy ? 1.28 : 0.82) * jitter(blade);
      nextHeavy = combo === 2;
    }
    const dart = weapons.dart;
    if (dart.owned && (dart.timer -= dt) <= 0) {
      dart.timer = combat.fireDarts(stats.dart, dart.evolution) ? stats.dart.interval * jitter(dart) : windups.dart + 0.12;
    }
    const talisman = weapons.talisman;
    if (talisman.owned && (talisman.timer -= dt) <= 0) {
      talisman.timer += stats.talisman.interval * jitter(talisman);
      combat.placeArray(stats.talisman, talisman.evolution);
    }
  }

  function updateSpawns(includeRegular) {
    if (stressTarget) {
      while (enemyCount < stressTarget) {
        const angle = spawnRandom() * TURN;
        const radius = 2 + Math.sqrt(spawnRandom()) * (5 + Math.sqrt(stressTarget) * 0.13);
        if (spawnEnemy('zako', position.x + Math.cos(angle) * radius, position.z + Math.sin(angle) * radius) === null) break;
      }
      return;
    }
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
    updateSpawns(true);
    touchFlash = Math.max(0, touchFlash - dt * 0.78);
    for (const enemy of enemies) enemy.rawSlow = 0;
    combat.stepArrays(dt);
    if (won || (!autoPick && pendingLevels)) return;
    moveEnemies(dt);
    if (dead) return;
    combat.stepDarts(dt);
    if (!won && (autoPick || !pendingLevels)) stepWeapons(dt);
  }

  grantWeapon('blade', false);
  updateSpawns(false);
  refreshProgress();
  hud.vitals(hp, maxHp, time, boss);

  function draw(dt, movementDt) {
    follow.lerp(position, 1 - Math.exp(-5.5 * movementDt));
    const strength = shake * shake * 5.4;
    const x = follow.x + Math.sin(visualTime * 121) * strength;
    const z = follow.z + Math.cos(visualTime * 143) * strength;
    shake = Math.max(0, shake - dt);
    camera.position.set(x, 16, z + 16);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    ground.position.set(Math.round(follow.x / 4) * 4, 0, Math.round(follow.z / 4) * 4);
    vignette.style.opacity = touchFlash;
    for (const enemy of enemies) {
      if (enemy.hp <= 0) continue;
      if (enemy.flash > 0 && enemy.flash <= visualTime) {
        enemy.flash = 0;
        if (enemy.special) setEnemyFlash(enemy.figure, false);
      }
      if (!enemy.special) continue;
      const { root, body, limbs } = enemy.figure;
      root.position.copy(enemy.root.position);
      root.rotation.y = enemy.root.rotation.y;
      root.scale.copy(enemy.root.scale);
      const step = Math.sin(enemy.phase);
      body.position.y = 0.69 + Math.abs(step) * 0.04;
      for (const { arm, leg, side } of limbs) {
        arm.rotation.x = -0.39 + side * step * 0.23;
        leg.rotation.x = -side * step * 0.45;
      }
    }
    drawEnemies(enemies, x, z, camera.right + 1, camera.top * Math.SQRT2 + 2);
    const bladeWindup = weapons.blade.evolution === 'A' ? CONFIG.combat.bladeA.windup : nextHeavy ? windups.blade : 0;
    effects.windup(0, position, weapons.blade.timer, bladeWindup, facingAngle);
    effects.windup(1, position, weapons.dart.timer, weapons.dart.owned && enemyCount ? windups.dart : 0, facingAngle);
    effects.windup(2, position, weapons.talisman.timer, weapons.talisman.owned ? windups.talisman : 0, facingAngle);
    effects.drawNumbers(camera, width, height);
    renderer.render(scene, camera);
  }

  let previousTime = performance.now();
  // Rolling frame durations. A fixed ring is ample even on 240Hz displays.
  const frameTimes = new Float64Array(1024);
  let frameStart = 0;
  let frameCount = 0;
  let frameSum = 0;
  let frameMs = 0;
  let nextFpsReadout = 0;
  function getPerf() {
    return { fps: frameSum > 0 ? frameCount / frameSum : 0, frameMs,
      enemies: enemyCount, drawCalls: renderer.info.render.calls };
  }

  function frame(now) {
    if (!running) return;
    const elapsed = Math.max(0, (now - previousTime) / 1000);
    previousTime = now;
    frameMs = elapsed * 1000;
    const dt = Math.min(elapsed, 0.06);
    visualTime += elapsed;
    const paused = dead || won || levelChoices.length > 0;
    const movementDt = paused ? 0 : dt * timeScale;
    if (movementDt > 0) movePlayer(movementDt);
    const stopped = paused ? 0 : Math.min(hitstop, dt);
    hitstop -= stopped;
    let remaining = paused ? 0 : (dt - stopped) * timeScale;
    while (remaining > 1e-6 && !dead && !won && (autoPick || !pendingLevels)) {
      const step = Math.min(remaining, 1 / 30);
      simulate(step);
      remaining -= step;
      if (hitstop > 0) break;
    }
    if (!dead && !won && ((pendingLevels && !levelChoices.length) || progressDirty)) presentLevels();
    if (stressTarget && enemyCount < stressTarget) updateSpawns(true);
    updateHeroPose();
    effects.step(dt, swingProgress(slashAge / SWING_TIME));
    hud.vitals(hp, maxHp, time, boss);
    draw(dt, movementDt);

    while (frameCount && (frameCount === frameTimes.length || frameSum - frameTimes[frameStart] + elapsed >= 2)) {
      frameSum -= frameTimes[frameStart];
      frameCount--;
      frameStart = (frameStart + 1) % frameTimes.length;
    }
    frameTimes[(frameStart + frameCount++) % frameTimes.length] = elapsed;
    frameSum += elapsed;
    if (stressTarget && now >= nextFpsReadout) {
      fpsOutput.value = String(Math.round(getPerf().fps));
      nextFpsReadout = now + 250;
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
      if (count > 0) {
        recordKills(count, type);
        presentLevels();
      }
      return getProgress();
    },
    getLevelUp: () => ({ open: levelChoices.length > 0,
      choices: levelChoices.map(({ id, kind, label }) => ({ id, kind, label })) }),
    chooseLevelUp,
    setAutoPick(value) {
      autoPick = Boolean(value);
      presentLevels();
      return autoPick;
    },
    getPerf,
    grantWeapon(id) {
      const granted = grantWeapon(id);
      if (granted) refreshProgress();
      return granted;
    },
    grantPassive(id) {
      const granted = grantPassive(id);
      if (granted) refreshProgress();
      return granted;
    },
    setLevel(id, level) {
      if (!Object.hasOwn(weapons, id) || !Number.isInteger(level) || level < 1 || level > CONFIG.maxLevel) return false;
      grantWeapon(id);
      Object.assign(weapons[id], { level, xp: 0 });
      recompute(id);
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
      for (let i = 0; i < followupCount; i++) followupSlashes[i].at += seconds;
      time += seconds;
      updateSpawns(false);
      hud.vitals(hp, maxHp, time, boss);
      return time;
    },
    getEnemies: () => enemies.filter(enemy => enemy.hp > 0).map(enemy => {
      const { id, type, hp, maxHp, speed, baseSpeed, slow } = enemy;
      const { x, z } = enemy.root.position;
      return { id, type, hp, maxHp, speed, baseSpeed, slow, speedFactor: 1 - slow, x, z };
    }),
    getArrays: combat.getArrays,
    getStats: () => ({ hits: { ...hits }, kills: { ...weaponKills } }),
    setInvincible(value) { invincible = Boolean(stressTarget) || Boolean(value); },
    spawnEnemy,
    setHp,
    killAll(type) {
      for (const enemy of enemies) {
        if (enemy.hp > 0 && enemy !== boss && (!type || type === enemy.type)) {
          damageEnemy(enemy, enemy.hp, 'blade', 0, 0, false, true);
        }
      }
      if (boss && (!type || type === 'boss')) damageEnemy(boss, boss.hp, 'blade', 0, 0, false, true);
      presentLevels();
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
        kills, hp, maxHp, dead, won, time, eliteTokens, passives: [...passives.keys()], passiveLevels: Object.fromEntries(passives), weapons: getWeapons(),
        enemyCount,
        slashCount,
        slashAngle,
        heavySlash: Boolean(currentSlash.heavy),
        slashing: slashAge < SWING_TIME,
      };
    },
  };

  requestAnimationFrame(frame);
}
