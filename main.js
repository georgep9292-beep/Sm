// main.js — Entry Point, Game Loop, Combat, HUD & Save System for Crop & Clash

import { PhysicsWorld } from './physics.js';
import { WorldManager } from './world.js';
import { AdventureManager } from './adventures.js';
import { GameSystems } from './systems.js';

const SAVE_KEY = 'crop_and_clash_save_v1';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7dd3fc);
scene.fog = new THREE.Fog(0x7dd3fc, 26, 68);

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 160);
camera.position.set(0, 12.5, 13);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
document.body.appendChild(renderer.domElement);

const hemiLight = new THREE.HemisphereLight(0xffffff, 0x3f6212, 0.9);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.0);
dirLight.position.set(14, 22, 12);
scene.add(dirLight);

const physics = new PhysicsWorld();
const world = new WorldManager(scene, hemiLight, dirLight, physics);
const adventures = new AdventureManager(scene, physics);
const systems = new GameSystems(physics, world, adventures);

const playerGroup = new THREE.Group();
const bodyMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.9, 1.35, 0.9),
  new THREE.MeshLambertMaterial({ color: 0x3b82f6 })
);
bodyMesh.position.y = 0.675;
const visorMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.55, 0.25, 0.2),
  new THREE.MeshBasicMaterial({ color: 0xfef08a })
);
visorMesh.position.set(0, 0.95, 0.42);
playerGroup.add(bodyMesh, visorMesh);
scene.add(playerGroup);

const slashMesh = new THREE.Mesh(
  new THREE.BoxGeometry(2.3, 0.2, 1.2),
  new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.75 })
);
slashMesh.visible = false;
scene.add(slashMesh);

const player = {
  x: 0,
  z: 4,
  y: 0,
  vy: 0,
  vx: 0,
  vz: 0,
  dirX: 0,
  dirZ: -1,
  dashTimer: 0,
  dashCd: 0,
  attackTimer: 0,
  attackCd: 0,
  invuln: 0
};

const popups = [];
const popupLayer = document.getElementById('popups');

function addPopup(wx, wy, wz, text, color = '#ffffff') {
  const el = document.createElement('div');
  el.className = 'popup';
  el.textContent = text;
  el.style.color = color;
  popupLayer.appendChild(el);
  popups.push({ wx, wy, wz, life: 1.05, el });
}

function updatePopups(dt) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.life -= dt;
    p.wy += dt * 1.4;
    if (p.life <= 0) {
      p.el.remove();
      popups.splice(i, 1);
      continue;
    }
    const vec = new THREE.Vector3(p.wx, p.wy, p.wz).project(camera);
    if (vec.z > 1) {
      p.el.style.opacity = '0';
      continue;
    }
    const sx = (vec.x * 0.5 + 0.5) * w;
    const sy = (-vec.y * 0.5 + 0.5) * h;
    p.el.style.left = `${sx}px`;
    p.el.style.top = `${sy}px`;
    p.el.style.opacity = `${Math.min(1, p.life * 1.6)}`;
  }
}

function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(systems.exportSave()));
  } catch (_) {}
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

function enterRegion(regionId, spawn = null) {
  const pos = world.loadRegion(regionId, spawn, adventures);
  player.x = pos.x;
  player.z = pos.z;
  player.vx = 0;
  player.vz = 0;
  saveGame();
}

const saved = loadGame();
if (saved) systems.importSave(saved);
enterRegion(saved?.regionId || 'homestead', { x: 0, z: 4 });

const keys = new Set();
const touchInput = { x: 0, z: 0 };

window.addEventListener('keydown', (e) => {
  const code = e.code;
  keys.add(code);
  if (code === 'KeyE') doInteract();
  if (code === 'Space' || code === 'KeyJ') doAttack();
  if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') doDash();
  if (code === 'KeyH') {
    if (systems.healWithFood(addPopup, player.x, player.z)) {
      saveGame();
      updateHud();
    }
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

function getMoveInput() {
  let ix = touchInput.x;
  let iz = touchInput.z;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) iz += 1;
  return { ix, iz };
}

function doDash() {
  if (player.dashCd > 0) return;
  player.dashTimer = 0.16;
  player.dashCd = 0.85;
  player.invuln = Math.max(player.invuln, 0.22);
  const { ix, iz } = getMoveInput();
  const len = Math.hypot(ix, iz);
  const dx = len > 0.05 ? ix / len : player.dirX;
  const dz = len > 0.05 ? iz / len : player.dirZ;
  player.dirX = dx;
  player.dirZ = dz;
  player.vx = dx * 22;
  player.vz = dz * 22;
  physics.spawnBurst(scene, player.x, 0.5, player.z, 0x93c5fd, 7, 4.5);
}

function doAttack() {
  if (player.attackCd > 0) return;
  player.attackCd = 0.34;
  player.attackTimer = 0.13;

  const hitX = player.x + player.dirX * 1.45;
  const hitZ = player.z + player.dirZ * 1.45;
  slashMesh.position.set(hitX, 0.85, hitZ);
  slashMesh.rotation.y = Math.atan2(player.dirX, player.dirZ);
  slashMesh.visible = true;

  let hitSomething = false;

  for (let i = adventures.foes.length - 1; i >= 0; i--) {
    const f = adventures.foes[i];
    if (Math.hypot(f.x - hitX, f.z - hitZ) <= f.r + 1.35) {
      f.hp -= systems.state.atk;
      hitSomething = true;
      physics.applyKnockback(f, player.x, player.z, 11.5);
      physics.spawnBurst(scene, f.x, 0.8, f.z, 0xf87171, 7, 5);
      addPopup(f.x, 1.8, f.z, `-${systems.state.atk}`, '#fca5a5');

      if (f.hp <= 0) {
        const reward = f.isBoss ? 80 : 22;
        systems.state.gold += reward;
        adventures.addLootValue(reward);
        physics.spawnBurst(scene, f.x, 0.9, f.z, 0xfacc15, 14, 6.5);
        addPopup(f.x, 2.2, f.z, `+${reward}g!`, '#facc15');
        adventures.foesGroup.remove(f.mesh);
        adventures.foes.splice(i, 1);

        adventures.checkExpeditionProgress(world.currentRegionId, world, (title, expGold) => {
          systems.state.gold += expGold;
          systems.state.questsCompleted += 1;
          addPopup(player.x, 3.0, player.z, `${title}: +${expGold}g!`, '#4ade80');
        });
        saveGame();
      }
    }
  }

  for (const ore of world.ores) {
    if (ore.broken) continue;
    if (Math.hypot(ore.x - hitX, ore.z - hitZ) <= 1.85) {
      ore.hp -= 1;
      hitSomething = true;
      physics.spawnBurst(scene, ore.x, 0.8, ore.z, ore.color, 8, 5);
      addPopup(ore.x, 1.7, ore.z, 'Mining...', '#e2e8f0');
      if (ore.hp <= 0) {
        ore.broken = true;
        ore.mesh.visible = false;
        systems.state.gold += ore.gold;
        adventures.addLootValue(ore.gold);
        addPopup(ore.x, 2.1, ore.z, `+${ore.gold}g Ore!`, '#fde047');
        saveGame();
      }
    }
  }

  if (hitSomething) {
    physics.addShake(0.22, 0.14);
  }
}

function doInteract() {
  const target = world.findNearestInteractable(player.x, player.z);
  const res = systems.handleInteraction(target, player, addPopup);
  if (res.changedRegion) {
    enterRegion(res.changedRegion.id, res.changedRegion.spawn);
  } else if (res.dirty) {
    saveGame();
  }
  updateHud();
}

function handlePlayerHit(dmg, fromX, fromZ) {
  const s = systems.state;
  s.hp = Math.max(0, s.hp - dmg);
  player.invuln = 0.75;
  physics.applyKnockback(player, fromX, fromZ, 12.5);
  physics.addShake(0.35, 0.2);
  physics.spawnBurst(scene, player.x, 0.9, player.z, 0xef4444, 10, 5.5);
  addPopup(player.x, 2.1, player.z, `-${dmg} HP`, '#f87171');

  if (s.hp <= 0) {
    s.hp = Math.round(s.maxHp * 0.75);
    adventures.carriedLootValue = 0;
    addPopup(player.x, 2.6, player.z, 'Revived at Homestead (Carried Loot Lost)', '#fca5a5');
    enterRegion('homestead', { x: 0, z: 4 });
  }
  updateHud();
}

const hudRegion = document.getElementById('hud-region');
const hudStats = document.getElementById('hud-stats');
const hudQuest = document.getElementById('hud-quest');
const hudPrompt = document.getElementById('hud-prompt');

function updateHud() {
  const s = systems.state;
  const exp = adventures.activeExpedition;
  hudRegion.textContent = `${world.region.label} • ${world.getTimeLabel()}`;
  hudStats.textContent =
    `HP ${Math.ceil(s.hp)}/${s.maxHp} | Gold ${s.gold} | Rations ${s.food} | ATK ${s.atk} (Forge Lv.${s.forgeLevel}) | House Lv.${s.houseLevel} | Workers ${s.workers}/4 | Animals ${s.animals}/4 | Loot ${adventures.carriedLootValue}g`;
  hudQuest.textContent = exp
    ? `${exp.completed ? '[DONE] ' : '[ACTIVE] '}${exp.title} (${exp.rewardGold}g)`
    : '';

  const nearest = world.findNearestInteractable(player.x, player.z);
  hudPrompt.textContent = nearest ? nearest.label : '';
}

document.getElementById('btn-forge').addEventListener('click', () => {
  if (systems.forgeUpgrade(addPopup, player.x, player.z)) {
    saveGame();
    updateHud();
  }
});

document.getElementById('btn-house').addEventListener('click', () => {
  if (systems.upgradeHomestead(addPopup, player.x, player.z)) {
    saveGame();
    updateHud();
  }
});

document.getElementById('btn-worker').addEventListener('click', () => {
  if (systems.hireWorker(addPopup, player.x, player.z)) {
    saveGame();
    updateHud();
  }
});

document.getElementById('btn-animal').addEventListener('click', () => {
  if (systems.buyAnimal(addPopup, player.x, player.z)) {
    saveGame();
    updateHud();
  }
});

document.getElementById('btn-heal').addEventListener('click', () => {
  if (systems.healWithFood(addPopup, player.x, player.z)) {
    saveGame();
    updateHud();
  }
});

document.getElementById('btn-act').addEventListener('click', doInteract);
document.getElementById('btn-atk').addEventListener('click', doAttack);
document.getElementById('btn-dash').addEventListener('click', doDash);

const pad = document.getElementById('joy-pad');
const knob = document.getElementById('joy-knob');
let joyActive = false;

function updateJoystick(clientX, clientY) {
  const rect = pad.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.36;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    dx = (dx / dist) * maxR;
    dy = (dy / dist) * maxR;
  }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  touchInput.x = dx / maxR;
  touchInput.z = dy / maxR;
}

pad.addEventListener('pointerdown', (e) => {
  joyActive = true;
  pad.setPointerCapture(e.pointerId);
  updateJoystick(e.clientX, e.clientY);
});

pad.addEventListener('pointermove', (e) => {
  if (joyActive) updateJoystick(e.clientX, e.clientY);
});

function releaseJoystick() {
  joyActive = false;
  knob.style.transform = 'translate(0px, 0px)';
  touchInput.x = 0;
  touchInput.z = 0;
}

pad.addEventListener('pointerup', releaseJoystick);
pad.addEventListener('pointercancel', releaseJoystick);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let lastTime = performance.now();
let elapsed = 0;
let hudTimer = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;

  player.dashCd = Math.max(0, player.dashCd - dt);
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.invuln = Math.max(0, player.invuln - dt);

  if (player.attackTimer > 0) {
    player.attackTimer = Math.max(0, player.attackTimer - dt);
    if (player.attackTimer === 0) slashMesh.visible = false;
  }

  const { ix, iz } = getMoveInput();
  physics.stepBody(player, ix, iz, dt, {
    accel: 46,
    damping: 0.0022,
    maxSpeed: 9.8,
    radius: 0.55,
    bounds: world.region.bounds
  });

  const speed = Math.hypot(player.vx, player.vz);
  const walkBob = speed > 0.6 ? Math.abs(Math.sin(elapsed * 12)) * 0.1 : 0;
  playerGroup.position.set(player.x, walkBob, player.z);
  playerGroup.rotation.y = Math.atan2(player.dirX, player.dirZ);
  bodyMesh.material.color.setHex(player.invuln > 0 ? 0x93c5fd : 0x3b82f6);

  world.update(dt, elapsed);
  adventures.updateFoes(dt, elapsed, player, handlePlayerHit);
  systems.updatePassiveIncome(dt, (msg, col) => {
    addPopup(player.x, 2.2, player.z, msg, col);
    updateHud();
  });

  physics.updateParticles(dt);
  physics.updateCamera(camera, player.x, player.z, player.dirX, player.dirZ, dt);
  updatePopups(dt);

  hudTimer += dt;
  if (hudTimer >= 0.15) {
    hudTimer = 0;
    updateHud();
  }

  renderer.render(scene, camera);
}

updateHud();
requestAnimationFrame(animate);
