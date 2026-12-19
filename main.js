// main.js — Part 1: 3D Scene & Shadows, Character Rig, Controls & Audio

import { PhysicsWorld } from './physics.js';
import { WorldManager } from './world.js';
import { AdventureManager } from './adventures.js';
import { GameSystems } from './systems.js';

export class CropAndClashApp {
  constructor() {
    this.physics = new PhysicsWorld();
    this.systems = new GameSystems();
    this.systems.loadFromStorage();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      45,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.1,
      140
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const container = document.getElementById('game-container') || document.body;
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x4b5563, 0.85);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfffbeb, 1.0);
    this.dirLight.position.set(16, 24, 14);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 1024;
    this.dirLight.shadow.mapSize.height = 1024;
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 75;
    const d = 24;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);

    this.world = new WorldManager(this.scene, this.hemiLight, this.dirLight, this.physics);
    this.adventures = new AdventureManager(this.scene, this.physics);

    this.player = {
      x: 0,
      z: 4,
      vx: 0,
      vz: 0,
      dirX: 0,
      dirZ: -1,
      dashTimer: 0,
      dashCooldown: 0,
      attackTimer: 0,
      attackCooldown: 0,
      invulnTimer: 0,
      stepTimer: 0.3,
      lastSurface: 'grass',
      rig: null
    };

    this._buildPlayerRig();
    this._setupInputListeners();
    this._setupActionButtons();

    const startSpawn = this.world.loadRegion('homestead', { x: 0, z: 4 }, this.adventures);
    this.player.x = startSpawn.x;
    this.player.z = startSpawn.z;
    this._syncPlayerRig(0);

    this.elapsed = 0;
    this.lastFrameTime = performance.now();
    this.paused = false;
    this._rafId = null;

    this.notify(`Welcome to ${this.world.region.label}!`);
    this.refreshHud();
  }

  _buildPlayerRig() {
    const group = new THREE.Group();

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.78, 0.42),
      new THREE.MeshLambertMaterial({ color: 0x2563eb })
    );
    torso.position.y = 0.88;
    torso.castShadow = true;
    torso.receiveShadow = true;

    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.14, 0.46),
      new THREE.MeshLambertMaterial({ color: 0x78350f })
    );
    belt.position.y = 0.56;
    belt.castShadow = true;

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.56, 0.56),
      new THREE.MeshLambertMaterial({ color: 0xfde68a })
    );
    head.position.y = 1.56;
    head.castShadow = true;

    const brim = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.09, 0.96),
      new THREE.MeshLambertMaterial({ color: 0xd97706 })
    );
    brim.position.y = 1.84;
    brim.castShadow = true;

    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.28, 0.58),
      new THREE.MeshLambertMaterial({ color: 0xd97706 })
    );
    crown.position.y = 2.0;
    crown.castShadow = true;

    const leftLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.48, 0.26),
      new THREE.MeshLambertMaterial({ color: 0x1e3a8a })
    );
    leftLeg.position.set(-0.18, 0.24, 0);
    leftLeg.castShadow = true;

    const rightLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.48, 0.26),
      new THREE.MeshLambertMaterial({ color: 0x1e3a8a })
    );
    rightLeg.position.set(0.18, 0.24, 0);
    rightLeg.castShadow = true;

    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.46, 0.92, 0);

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 1.15),
      new THREE.MeshLambertMaterial({ color: 0xfacc15 })
    );
    blade.position.set(0, 0, -0.52);
    blade.castShadow = true;

    const slashArc = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 2.25, 16, 1, -Math.PI * 0.42, Math.PI * 0.84),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0
      })
    );
    slashArc.rotation.x = -Math.PI / 2;
    slashArc.position.set(0, 0.18, -1.25);

    weaponPivot.add(blade, slashArc);
    group.add(torso, belt, head, brim, crown, leftLeg, rightLeg, weaponPivot);
    this.scene.add(group);

    this.player.rig = {
      group,
      torso,
      head,
      leftLeg,
      rightLeg,
      weaponPivot,
      blade,
      slashArc
    };
  }

  _setupInputListeners() {
    this.keys = new Set();
    this.joyInput = { x: 0, z: 0, active: false };

    window.addEventListener('keydown', (e) => {
      const code = e.code || e.key;
      this.keys.add(code);

      if (code === 'Space' || code === 'KeyJ') {
        e.preventDefault();
        this.doAttack();
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') {
        e.preventDefault();
        this.doDash();
      } else if (code === 'KeyE' || code === 'Enter') {
        e.preventDefault();
        this.doInteract();
      } else if (code === 'KeyQ') {
        e.preventDefault();
        this.doCycleCrop();
      } else if (code === 'KeyR' || code === 'KeyH') {
        e.preventDefault();
        this.doEatRation();
      }
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code || e.key;
      this.keys.delete(code);
    });

    window.addEventListener('resize', () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });

    const stickZone = document.getElementById('joy-zone') || document.getElementById('touch-stick');
    const stickKnob = document.getElementById('joy-knob') || document.getElementById('touch-knob');
    if (stickZone && stickKnob) {
      const maxRadius = 42;
      let pointerId = null;
      let originX = 0;
      let originY = 0;

      const resetStick = () => {
        pointerId = null;
        this.joyInput.x = 0;
        this.joyInput.z = 0;
        this.joyInput.active = false;
        stickKnob.style.transform = 'translate(0px, 0px)';
      };

      const updateStick = (clientX, clientY) => {
        let dx = clientX - originX;
        let dy = clientY - originY;
        const dist = Math.hypot(dx, dy);
        if (dist > maxRadius) {
          dx = (dx / dist) * maxRadius;
          dy = (dy / dist) * maxRadius;
        }
        stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.joyInput.x = dx / maxRadius;
        this.joyInput.z = dy / maxRadius;
        this.joyInput.active = dist > 6;
      };

      stickZone.addEventListener(
        'pointerdown',
        (e) => {
          e.preventDefault();
          pointerId = e.pointerId;
          const rect = stickZone.getBoundingClientRect();
          originX = rect.left + rect.width * 0.5;
          originY = rect.top + rect.height * 0.5;
          if (stickZone.setPointerCapture) {
            try {
              stickZone.setPointerCapture(pointerId);
            } catch (_err) {
              // ignore
            }
          }
          updateStick(e.clientX, e.clientY);
        },
        { passive: false }
      );

      stickZone.addEventListener(
        'pointermove',
        (e) => {
          if (pointerId !== e.pointerId) return;
          e.preventDefault();
          updateStick(e.clientX, e.clientY);
        },
        { passive: false }
      );

      stickZone.addEventListener('pointerup', (e) => {
        if (pointerId === e.pointerId) resetStick();
      });
      stickZone.addEventListener('pointercancel', (e) => {
        if (pointerId === e.pointerId) resetStick();
      });
    }
  }

  _bindPress(id, handler) {
    const el = document.getElementById(id);
    if (!el) return;
    let fired = false;
    const run = (e) => {
      e.preventDefault();
      if (fired) return;
      fired = true;
      setTimeout(() => {
        fired = false;
      }, 90);
      handler();
    };
    el.addEventListener('pointerdown', run, { passive: false });
    el.addEventListener('touchstart', run, { passive: false });
    el.addEventListener('click', (e) => {
      e.preventDefault();
      if (!fired) handler();
    });
  }

  _setupActionButtons() {
    this._bindPress('btn-act', () => this.doInteract());
    this._bindPress('btn-atk', () => this.doAttack());
    this._bindPress('btn-dash', () => this.doDash());
    this._bindPress('btn-eat', () => this.doEatRation());
    this._bindPress('btn-crop', () => this.doCycleCrop());

    this._bindPress('btn-upgrade-forge', () => {
      this.systems.upgradeForge((msg) => this.notify(msg));
      this.systems.saveToStorage();
      this.refreshHud();
    });

    this._bindPress('btn-upgrade-house', () => {
      this.systems.upgradeHouse((msg) => this.notify(msg));
      this.systems.saveToStorage();
      this.refreshHud();
    });

    this._bindPress('btn-hire-worker', () => {
      this.systems.hireWorker((msg) => this.notify(msg));
      this.systems.saveToStorage();
      this.refreshHud();
    });

    this._bindPress('btn-adopt-animal', () => {
      this.systems.adoptAnimal((msg) => this.notify(msg));
      this.systems.saveToStorage();
      this.refreshHud();
    });
  }

  _playTone(freq = 440, duration = 0.08, type = 'triangle', gainPeak = 0.08) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._audioCtx) this._audioCtx = new AudioCtx();
      if (this._audioCtx.state === 'suspended') {
        this._audioCtx.resume().catch(() => {});
      }
      const now = this._audioCtx.currentTime;
      const osc = this._audioCtx.createOscillator();
      const gain = this._audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(gainPeak, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this._audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (_err) {
      // Audio unavailable or blocked
    }
  }
  // main.js — Part 2: Player Actions, Game Loop, HUD/Popups & Boot

  doAttack() {
    if (this.paused) return;
    const p = this.player;
    if (p.attackCooldown > 0) return;

    p.attackTimer = 0.2;
    p.attackCooldown = 0.34;
    this._playTone(320, 0.08, 'sawtooth', 0.06);

    const slashX = p.x + (p.dirX || 0) * 1.45;
    const slashZ = p.z + (p.dirZ || -1) * 1.45;
    if (this.physics.spawnDirectionalSpray) {
      this.physics.spawnDirectionalSpray(
        this.scene,
        slashX,
        0.95,
        slashZ,
        p.dirX || 0,
        p.dirZ || -1,
        0.85,
        0xfacc15,
        7,
        6.5
      );
    }

    const hits = this.systems.handlePlayerAttackHitWorld(
      p,
      this.world,
      this.adventures,
      (msg) => this.notify(msg)
    );

    if (hits > 0) {
      this._playTone(540, 0.09, 'square', 0.07);
    }
    this.refreshHud();
  }

  doDash() {
    if (this.paused) return;
    const p = this.player;
    if (p.dashCooldown > 0 || p.dashTimer > 0) return;

    let dx = p.dirX || 0;
    let dz = p.dirZ || -1;
    const moveInput = this._getMoveInput();
    if (Math.hypot(moveInput.x, moveInput.z) > 0.08) {
      dx = moveInput.x;
      dz = moveInput.z;
    }

    const len = Math.hypot(dx, dz) || 1;
    p.dirX = dx / len;
    p.dirZ = dz / len;
    p.dashTimer = 0.17;
    p.dashCooldown = 0.72;
    p.invulnTimer = Math.max(p.invulnTimer, 0.22);

    if (this.physics.applyImpulse) {
      this.physics.applyImpulse(p, p.dirX, p.dirZ, 18.5);
    } else {
      p.vx = p.dirX * 18.5;
      p.vz = p.dirZ * 18.5;
    }

    if (this.physics.spawnBurst) {
      this.physics.spawnBurst(this.scene, p.x, 0.4, p.z, 0x93c5fd, 6, 4.5, 0.2);
    }
    this._playTone(240, 0.09, 'sine', 0.07);
  }

  doInteract() {
    if (this.paused) return;
    const target = this.world.findNearestInteractable(this.player.x, this.player.z);
    if (!target) {
      this.notify('Nothing nearby to interact with.');
      return;
    }

    const ok = this.systems.handleInteract(
      target,
      this.world,
      this.adventures,
      (targetRegion, spawnPos) => {
        const nextSpawn = this.world.loadRegion(targetRegion, spawnPos, this.adventures);
        this.player.x = nextSpawn.x;
        this.player.z = nextSpawn.z;
        this.player.vx = 0;
        this.player.vz = 0;
        this._syncPlayerRig(0);
        this.notify(`Entered ${this.world.region.label}.`);
      },
      (msg) => this.notify(msg)
    );

    if (ok) {
      this._playTone(620, 0.08, 'triangle', 0.06);
      this.systems.saveToStorage();
    }
    this.refreshHud();
  }

  doCycleCrop() {
    if (this.paused) return;
    const crop = this.systems.cycleSelectedCrop();
    this._playTone(480, 0.06, 'sine', 0.05);
    this.notify(`Selected seed: ${crop.name} (${crop.seedCost}g -> ${crop.sellValue}g)`);
    this.refreshHud();
  }

  doEatRation() {
    if (this.paused) return;
    const ate = this.systems.eatRation((msg) => this.notify(msg));
    if (ate) {
      this._playTone(580, 0.1, 'sine', 0.07);
      if (this.physics.spawnBurst) {
        this.physics.spawnBurst(this.scene, this.player.x, 1.1, this.player.z, 0x4ade80, 8, 4.2, 0.22);
      }
      this.systems.saveToStorage();
      this.refreshHud();
    }
  }

  _getMoveInput() {
    let ix = 0;
    let iz = 0;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;

    if (this.joyInput && this.joyInput.active) {
      ix += this.joyInput.x;
      iz += this.joyInput.z;
    }

    const len = Math.hypot(ix, iz);
    if (len > 1) {
      ix /= len;
      iz /= len;
    }
    return { x: ix, z: iz };
  }

  _onEnemyAttackPlayer(enemy) {
    const p = this.player;
    if (p.invulnTimer > 0) return;

    p.invulnTimer = 0.55;
    if (this.physics.applyKnockback) {
      this.physics.applyKnockback(p, enemy.x, enemy.z, 9.5);
    }
    if (this.physics.addShake) {
      this.physics.addShake(0.28, 0.18);
    }
    if (this.physics.spawnBurst) {
      this.physics.spawnBurst(this.scene, p.x, 0.9, p.z, 0xef4444, 8, 5.2, 0.22);
    }
    this._playTone(150, 0.14, 'sawtooth', 0.09);

    this.systems.damagePlayer(
      enemy.atk || 6,
      () => {
        const spawn = this.world.loadRegion('homestead', { x: 0, z: 4 }, this.adventures);
        p.x = spawn.x;
        p.z = spawn.z;
        p.vx = 0;
        p.vz = 0;
        this.systems.saveToStorage();
      },
      (msg) => this.notify(msg)
    );
    this.refreshHud();
  }

  _syncPlayerRig(dt) {
    const p = this.player;
    const rig = p.rig;
    if (!rig) return;

    rig.group.position.set(p.x, 0, p.z);
    rig.group.rotation.y = Math.atan2(-(p.dirX || 0), -(p.dirZ || -1));

    const speed = Math.hypot(p.vx, p.vz);
    if (speed > 0.35 && dt > 0) {
      const swing = Math.sin(this.elapsed * 14) * Math.min(0.65, speed * 0.08);
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.torso.position.y = 0.88 + Math.abs(Math.sin(this.elapsed * 14)) * 0.04;
    } else {
      rig.leftLeg.rotation.x = 0;
      rig.rightLeg.rotation.x = 0;
      rig.torso.position.y = 0.88;
    }

    if (p.attackTimer > 0) {
      const progress = 1 - p.attackTimer / 0.2;
      rig.weaponPivot.rotation.y = -0.7 + progress * 1.65;
      rig.slashArc.material.opacity = Math.max(0, (1 - progress) * 0.85);
    } else {
      rig.weaponPivot.rotation.y = 0;
      rig.slashArc.material.opacity = 0;
    }

    const blinkHide = p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0;
    rig.group.visible = !blinkHide;
  }

  notify(text) {
    if (!text) return;
    const popups = document.getElementById('popups');
    if (popups) {
      const el = document.createElement('div');
      el.className = 'toast-msg';
      el.textContent = text;
      popups.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        setTimeout(() => {
          if (el.parentNode) el.parentNode.removeChild(el);
        }, 260);
      }, 2200);
    }
  }

  refreshHud() {
    const hudEl = document.getElementById('hud-stats') || document.getElementById('hud');
    const summary = this.systems.formatHudSummary(this.world, this.adventures);
    if (hudEl) {
      hudEl.textContent = summary.expeditionLine
        ? `${summary.statusLine}  |  ${summary.expeditionLine}`
        : summary.statusLine;
    }

    const promptEl = document.getElementById('interact-prompt') || document.getElementById('prompt');
    if (promptEl) {
      const near = this.world.findNearestInteractable(this.player.x, this.player.z);
      promptEl.textContent = near ? near.label : '';
    }

    const setBtnLabel = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    setBtnLabel('btn-upgrade-forge', `Upgrade Forge (${summary.forgeCost}g)`);
    setBtnLabel('btn-upgrade-house', `Upgrade House (${summary.houseCost}g)`);
    setBtnLabel('btn-hire-worker', `Hire Worker (${summary.workerCost}g)`);
    setBtnLabel('btn-adopt-animal', `Adopt Animal (${summary.animalCost}g)`);
  }

  stepFrame(now) {
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.max(0.001, Math.min(0.05, rawDt));

    if (!this.paused) {
      const inHitStop = this.physics.updateHitStop ? this.physics.updateHitStop(dt) : false;
      if (!inHitStop) {
        this.elapsed += dt;

        const p = this.player;
        if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
        if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
        if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
        if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

        const move = this._getMoveInput();
        const bounds = this.world.region ? this.world.region.bounds : 22;

        this.physics.stepBody(p, move.x, move.z, dt, {
          accel: 46,
          maxSpeed: 9.2,
          radius: 0.56,
          bounds,
          onFootstep: (x, z, surfType) => {
            if (surfType === 'mud' || surfType === 'water') {
              if (this.physics.spawnBurst) {
                this.physics.spawnBurst(
                  this.scene,
                  x,
                  0.12,
                  z,
                  surfType === 'water' ? 0x38bdf8 : 0x78350f,
                  3,
                  2.4,
                  0.16
                );
              }
            }
          }
        });

        this.world.update(dt, this.elapsed);
        this.systems.tickWorldSystems(dt, this.world, this.adventures, (msg) => {
          this.notify(msg);
          this.refreshHud();
        });

        this.adventures.updateEnemies(dt, this.elapsed, p, (enemy) =>
          this._onEnemyAttackPlayer(enemy)
        );

        this.adventures.updateLootDrops(dt, this.elapsed, p, (drop) => {
          if (drop.kind === 'gold') {
            this.systems.state.pendingLoot =
              (this.systems.state.pendingLoot || 0) + (drop.value || 0);
            this.notify(`Picked up ${drop.label} (unextracted loot)`);
          } else {
            this.systems.state.pendingLoot =
              (this.systems.state.pendingLoot || 0) + (drop.value || 15);
            this.notify(`Found ${drop.label} (+${drop.value}g loot)`);
          }
          this.refreshHud();
        });

        this._syncPlayerRig(dt);
        this.refreshHud();
      }

      if (this.physics.updateParticles) {
        this.physics.updateParticles(dt);
      }

      if (this.physics.updateCamera) {
        this.physics.updateCamera(
          this.camera,
          this.player.x,
          this.player.z,
          this.player.dirX,
          this.player.dirZ,
          dt
        );
      }
    }

    this.renderer.render(this.scene, this.camera);
    this._rafId = window.requestAnimationFrame((t) => this.stepFrame(t));
  }

  start() {
    if (this._rafId) window.cancelAnimationFrame(this._rafId);
    this.lastFrameTime = performance.now();
    this._rafId = window.requestAnimationFrame((t) => this.stepFrame(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new CropAndClashApp();
  window.cropAndClashApp = app;
  app.start();
});
// physics.js — Complete Single-Class Physics, Camera & Pooled Particle Engine

export const SURFACE_PROFILES = {
  grass: {
    name: 'grass',
    accelMult: 1.0,
    damping: 0.0022,
    maxSpeedMult: 1.0,
    slip: 0.0,
    footstepInterval: 0.34
  },
  dirt: {
    name: 'dirt',
    accelMult: 1.05,
    damping: 0.0018,
    maxSpeedMult: 1.04,
    slip: 0.02,
    footstepInterval: 0.31
  },
  mud: {
    name: 'mud',
    accelMult: 0.65,
    damping: 0.0004,
    maxSpeedMult: 0.68,
    slip: 0.05,
    footstepInterval: 0.45
  },
  stone: {
    name: 'stone',
    accelMult: 1.1,
    damping: 0.0026,
    maxSpeedMult: 1.08,
    slip: 0.01,
    footstepInterval: 0.29
  },
  water: {
    name: 'water',
    accelMult: 0.58,
    damping: 0.0003,
    maxSpeedMult: 0.62,
    slip: 0.08,
    footstepInterval: 0.48
  },
  ice: {
    name: 'ice',
    accelMult: 0.42,
    damping: 0.28,
    maxSpeedMult: 1.18,
    slip: 0.85,
    footstepInterval: 0.38
  }
};

export class SpatialHash {
  constructor(cellSize = 4.0) {
    this.cellSize = cellSize;
    this.invCell = 1.0 / cellSize;
    this.buckets = new Map();
  }

  clear() {
    this.buckets.clear();
  }

  _key(cx, cz) {
    return `${cx},${cz}`;
  }

  _cellCoord(v) {
    return Math.floor(v * this.invCell);
  }

  insert(item, x, z, radius = 0.5) {
    const minX = this._cellCoord(x - radius);
    const maxX = this._cellCoord(x + radius);
    const minZ = this._cellCoord(z - radius);
    const maxZ = this._cellCoord(z + radius);

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const key = this._key(cx, cz);
        let bucket = this.buckets.get(key);
        if (!bucket) {
          bucket = [];
          this.buckets.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  }

  queryCircle(x, z, radius, outSet = new Set()) {
    const minX = this._cellCoord(x - radius);
    const maxX = this._cellCoord(x + radius);
    const minZ = this._cellCoord(z - radius);
    const maxZ = this._cellCoord(z + radius);

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const bucket = this.buckets.get(this._key(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          outSet.add(bucket[i]);
        }
      }
    }
    return outSet;
  }

  queryBox(minXWorld, maxXWorld, minZWorld, maxZWorld, outSet = new Set()) {
    const minX = this._cellCoord(minXWorld);
    const maxX = this._cellCoord(maxXWorld);
    const minZ = this._cellCoord(minZWorld);
    const maxZ = this._cellCoord(maxZWorld);

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const bucket = this.buckets.get(this._key(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          outSet.add(bucket[i]);
        }
      }
    }
    return outSet;
  }

  getBucketCount() {
    return this.buckets.size;
  }
}

export class PhysicsWorld {
  constructor() {
    this.circleColliders = [];
    this.boxColliders = [];
    this.surfaceZones = [];
    this.spatialGrid = new SpatialHash(4.0);
    this._queryCache = new Set();

    this.particles = [];
    this.particlePool = [];
    this.maxActiveParticles = 320;

    this.hitStopTimer = 0;
    this.shakeTime = 0;
    this.shakeDuration = 0;
    this.shakeIntensity = 0;
    this.trauma = 0;

    this.camPos = new THREE.Vector3(0, 12.5, 13);
    this.camLook = new THREE.Vector3(0, 0.8, 0);
    this.camZoom = 1.0;
    this.targetZoom = 1.0;
  }

  clearColliders() {
    this.circleColliders.length = 0;
    this.boxColliders.length = 0;
    this.surfaceZones.length = 0;
    this.spatialGrid.clear();
  }

  rebuildSpatialGrid() {
    this.spatialGrid.clear();
    for (let i = 0; i < this.circleColliders.length; i++) {
      const c = this.circleColliders[i];
      this.spatialGrid.insert(c, c.x, c.z, c.radius);
    }
    for (let i = 0; i < this.boxColliders.length; i++) {
      const b = this.boxColliders[i];
      const ext = Math.max(b.halfW, b.halfD) * 1.4142;
      this.spatialGrid.insert(b, b.x, b.z, ext);
    }
  }

  addCircleCollider(x, z, radius, tag = 'prop', staticBody = true) {
    const col = {
      kind: 'circle',
      x,
      z,
      radius,
      tag,
      staticBody
    };
    this.circleColliders.push(col);
    this.spatialGrid.insert(col, x, z, radius);
    return col;
  }

  addBoxCollider(x, z, width, depth, tag = 'box', staticBody = true) {
    const halfW = width * 0.5;
    const halfD = depth * 0.5;
    const col = {
      kind: 'box',
      x,
      z,
      width,
      depth,
      halfW,
      halfD,
      tag,
      staticBody
    };
    this.boxColliders.push(col);
    this.spatialGrid.insert(col, x, z, Math.max(halfW, halfD) * 1.4142);
    return col;
  }

  addSurfaceZone(x, z, width, depth, surfaceType = 'dirt', elevation = 0) {
    const profile = SURFACE_PROFILES[surfaceType] || SURFACE_PROFILES.grass;
    const zone = {
      x,
      z,
      width,
      depth,
      halfW: width * 0.5,
      halfD: depth * 0.5,
      surfaceType,
      profile,
      elevation
    };
    this.surfaceZones.push(zone);
    return zone;
  }

  sampleSurface(x, z) {
    for (let i = this.surfaceZones.length - 1; i >= 0; i--) {
      const zne = this.surfaceZones[i];
      if (
        Math.abs(x - zne.x) <= zne.halfW &&
        Math.abs(z - zne.z) <= zne.halfD
      ) {
        return zne;
      }
    }
    return {
      surfaceType: 'grass',
      profile: SURFACE_PROFILES.grass,
      elevation: 0
    };
  }

  sampleElevation(x, z) {
    return this.sampleSurface(x, z).elevation || 0;
  }

  clampToBounds(body, bounds, margin = 0.75) {
    const limit = Math.max(1, bounds - margin);
    if (body.x < -limit) {
      body.x = -limit;
      if (body.vx < 0) body.vx = 0;
    } else if (body.x > limit) {
      body.x = limit;
      if (body.vx > 0) body.vx = 0;
    }
    if (body.z < -limit) {
      body.z = -limit;
      if (body.vz < 0) body.vz = 0;
    } else if (body.z > limit) {
      body.z = limit;
      if (body.vz > 0) body.vz = 0;
    }
  }

  resolveSingleCircle(body, c, radius) {
    const dx = body.x - c.x;
    const dz = body.z - c.z;
    const minDist = radius + c.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq >= minDist * minDist) return false;

    const dist = Math.sqrt(distSq) || 0.0001;
    const nx = dx / dist;
    const nz = dz / dist;
    const overlap = minDist - dist;

    body.x += nx * overlap;
    body.z += nz * overlap;

    const vn = body.vx * nx + body.vz * nz;
    if (vn < 0) {
      body.vx -= vn * nx;
      body.vz -= vn * nz;
    }
    return true;
  }

  resolveSingleBox(body, b, radius) {
    const closestX = Math.max(b.x - b.halfW, Math.min(body.x, b.x + b.halfW));
    const closestZ = Math.max(b.z - b.halfD, Math.min(body.z, b.z + b.halfD));
    const dx = body.x - closestX;
    const dz = body.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq >= radius * radius) return false;

    if (distSq > 0.000001) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = radius - dist;

      body.x += nx * overlap;
      body.z += nz * overlap;

      const vn = body.vx * nx + body.vz * nz;
      if (vn < 0) {
        body.vx -= vn * nx;
        body.vz -= vn * nz;
      }
      return true;
    }

    const penLeft = Math.abs(body.x - (b.x - b.halfW));
    const penRight = Math.abs((b.x + b.halfW) - body.x);
    const penTop = Math.abs(body.z - (b.z - b.halfD));
    const penBottom = Math.abs((b.z + b.halfD) - body.z);
    const minPen = Math.min(penLeft, penRight, penTop, penBottom);

    if (minPen === penLeft) {
      body.x = b.x - b.halfW - radius;
      if (body.vx > 0) body.vx = 0;
    } else if (minPen === penRight) {
      body.x = b.x + b.halfW + radius;
      if (body.vx < 0) body.vx = 0;
    } else if (minPen === penTop) {
      body.z = b.z - b.halfD - radius;
      if (body.vz > 0) body.vz = 0;
    } else {
      body.z = b.z + b.halfD + radius;
      if (body.vz < 0) body.vz = 0;
    }
    return true;
  }

  resolveCircleCollisions(body, radius = 0.55) {
    const queryR = radius + 4.5;
    this._queryCache.clear();
    this.spatialGrid.queryCircle(body.x, body.z, queryR, this._queryCache);

    if (this._queryCache.size === 0) {
      for (let i = 0; i < this.circleColliders.length; i++) {
        this.resolveSingleCircle(body, this.circleColliders[i], radius);
      }
      return;
    }

    for (const item of this._queryCache) {
      if (item.kind === 'circle') {
        this.resolveSingleCircle(body, item, radius);
      }
    }
  }

  resolveBoxCollisions(body, radius = 0.55) {
    const queryR = radius + 5.5;
    this._queryCache.clear();
    this.spatialGrid.queryCircle(body.x, body.z, queryR, this._queryCache);

    if (this._queryCache.size === 0) {
      for (let i = 0; i < this.boxColliders.length; i++) {
        this.resolveSingleBox(body, this.boxColliders[i], radius);
      }
      return;
    }

    for (const item of this._queryCache) {
      if (item.kind === 'box') {
        this.resolveSingleBox(body, item, radius);
      }
    }
  }

  separateBodies(bodyA, radiusA, bodyB, radiusB, weightA = 0.5) {
    const dx = bodyB.x - bodyA.x;
    const dz = bodyB.z - bodyA.z;
    const minDist = radiusA + radiusB;
    const distSq = dx * dx + dz * dz;
    if (distSq >= minDist * minDist) return false;

    const dist = Math.sqrt(distSq) || 0.0001;
    const nx = dx / dist;
    const nz = dz / dist;
    const overlap = minDist - dist;
    const wA = Math.max(0, Math.min(1, weightA));
    const wB = 1 - wA;

    bodyA.x -= nx * overlap * wA;
    bodyA.z -= nz * overlap * wA;
    bodyB.x += nx * overlap * wB;
    bodyB.z += nz * overlap * wB;
    return true;
  }

  stepBody(body, ix, iz, dt, opts = {}) {
    if (this.hitStopTimer > 0 && opts.ignoreHitStop !== true) {
      return this.sampleSurface(body.x, body.z);
    }

    const baseAccel = opts.accel ?? 44;
    const baseMaxSpeed = opts.maxSpeed ?? 9.5;
    const radius = opts.radius ?? 0.55;
    const bounds = opts.bounds ?? 22;

    const surf = this.sampleSurface(body.x, body.z);
    const prof = surf.profile;

    const accel = baseAccel * prof.accelMult;
    const maxSpeed = baseMaxSpeed * prof.maxSpeedMult;
    const damping = opts.damping ?? prof.damping;

    const inputLen = Math.hypot(ix, iz);
    const nx = inputLen > 1 ? ix / inputLen : ix;
    const nz = inputLen > 1 ? iz / inputLen : iz;

    if (Math.hypot(nx, nz) > 0.04) {
      const steerFactor = prof.slip > 0.5 ? 0.35 : 1.0;
      body.vx += nx * accel * steerFactor * dt;
      body.vz += nz * accel * steerFactor * dt;

      if (body.dirX !== undefined && body.dirZ !== undefined) {
        const dLen = Math.hypot(nx, nz) || 1;
        body.dirX = nx / dLen;
        body.dirZ = nz / dLen;
      }
    }

    const decay = Math.pow(damping, dt);
    body.vx *= decay;
    body.vz *= decay;

    const speed = Math.hypot(body.vx, body.vz);
    if (speed > maxSpeed && (!body.dashTimer || body.dashTimer <= 0)) {
      const blend = Math.min(1, dt * 10);
      const targetSpeed = speed + (maxSpeed - speed) * blend;
      body.vx = (body.vx / speed) * targetSpeed;
      body.vz = (body.vz / speed) * targetSpeed;
    }

    if (body.dashTimer && body.dashTimer > 0) {
      body.dashTimer = Math.max(0, body.dashTimer - dt);
    }

    const stepMove = speed * dt;
    const maxStepDist = Math.max(0.18, radius * 0.45);
    const subSteps = Math.max(1, Math.min(6, Math.ceil(stepMove / maxStepDist)));
    const subDt = dt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      body.x += body.vx * subDt;
      body.z += body.vz * subDt;
      this.resolveCircleCollisions(body, radius);
      this.resolveBoxCollisions(body, radius);
      this.clampToBounds(body, bounds, radius + 0.35);
    }

    if (body.stepTimer !== undefined && speed > 0.8) {
      body.stepTimer -= dt * (speed / Math.max(1, maxSpeed));
      if (body.stepTimer <= 0) {
        body.stepTimer = prof.footstepInterval;
        body.lastSurface = surf.surfaceType;
        if (typeof opts.onFootstep === 'function') {
          opts.onFootstep(body.x, body.z, surf.surfaceType);
        }
      }
    }

    return surf;
  }

  applyKnockback(target, sourceX, sourceZ, strength = 10) {
    let dx = target.x - sourceX;
    let dz = target.z - sourceZ;
    const len = Math.hypot(dx, dz);
    if (len < 0.001) {
      dx = 0;
      dz = 1;
    } else {
      dx /= len;
      dz /= len;
    }
    target.vx = (target.vx || 0) + dx * strength;
    target.vz = (target.vz || 0) + dz * strength;
  }

  applyImpulse(target, dirX, dirZ, speed = 14) {
    const len = Math.hypot(dirX, dirZ) || 1;
    target.vx = (dirX / len) * speed;
    target.vz = (dirZ / len) * speed;
  }

  inRadius(ax, az, bx, bz, radius) {
    const dx = ax - bx;
    const dz = az - bz;
    return dx * dx + dz * dz <= radius * radius;
  }

  inCone(originX, originZ, dirX, dirZ, targetX, targetZ, range, minDot = 0.25) {
    const dx = targetX - originX;
    const dz = targetZ - originZ;
    const dist = Math.hypot(dx, dz);
    if (dist > range) return false;
    if (dist < 0.001) return true;
    const dot = (dx / dist) * dirX + (dz / dist) * dirZ;
    return dot >= minDot;
  }

  segmentIntersectsCircle(ax, az, bx, bz, cx, cz, radius) {
    const abx = bx - ax;
    const abz = bz - az;
    const acx = cx - ax;
    const acz = cz - az;
    const abLenSq = abx * abx + abz * abz;
    if (abLenSq < 0.000001) {
      return acx * acx + acz * acz <= radius * radius;
    }
    const t = Math.max(0, Math.min(1, (acx * abx + acz * abz) / abLenSq));
    const closestX = ax + abx * t;
    const closestZ = az + abz * t;
    const dx = cx - closestX;
    const dz = cz - closestZ;
    return dx * dx + dz * dz <= radius * radius;
  }

  setHitStop(duration = 0.045) {
    this.hitStopTimer = Math.max(this.hitStopTimer, duration);
  }

  updateHitStop(dt) {
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return true;
    }
    return false;
  }

  addTrauma(amount = 0.25) {
    this.trauma = Math.max(0, Math.min(1.0, this.trauma + amount));
  }

  addShake(intensity = 0.25, duration = 0.16) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(duration, 0.05);
    this.shakeTime = this.shakeDuration;
    this.addTrauma(Math.min(0.65, intensity * 1.4));
  }

  setTargetZoom(zoom = 1.0) {
    this.targetZoom = Math.max(0.65, Math.min(1.45, zoom));
  }

  computeShakeOffset(dt) {
    let shakeX = 0;
    let shakeY = 0;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const falloff = this.shakeTime / this.shakeDuration;
      const mag = this.shakeIntensity * falloff;
      shakeX += (Math.random() * 2 - 1) * mag;
      shakeY += (Math.random() * 2 - 1) * mag * 0.7;
      if (this.shakeTime === 0) {
        this.shakeIntensity = 0;
      }
    }

    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.65);
      const curve = this.trauma * this.trauma;
      const traumaMag = curve * 0.55;
      shakeX += (Math.random() * 2 - 1) * traumaMag;
      shakeY += (Math.random() * 2 - 1) * traumaMag * 0.75;
    }

    return { x: shakeX, y: shakeY };
  }

  updateCamera(camera, px, pz, dirX, dirZ, dt, opts = {}) {
    const leadDist = opts.leadDist ?? 1.4;
    const heightOffset = opts.heightOffset ?? 12.5;
    const backOffset = opts.backOffset ?? 13.0;
    const followRate = opts.followRate ?? 8.5;

    const zoomRate = 1 - Math.exp(-6.0 * dt);
    this.camZoom += (this.targetZoom - this.camZoom) * zoomRate;

    const leadX = (dirX || 0) * leadDist;
    const leadZ = (dirZ || -1) * leadDist;

    const desiredPosX = px + leadX * 0.55;
    const desiredPosY = heightOffset / this.camZoom;
    const desiredPosZ = pz + (backOffset / this.camZoom) + leadZ * 0.55;

    const lerpRate = 1 - Math.exp(-followRate * dt);
    this.camPos.x += (desiredPosX - this.camPos.x) * lerpRate;
    this.camPos.y += (desiredPosY - this.camPos.y) * lerpRate;
    this.camPos.z += (desiredPosZ - this.camPos.z) * lerpRate;

    const desiredLookX = px + leadX;
    const desiredLookY = opts.lookY ?? 0.8;
    const desiredLookZ = pz + leadZ;

    this.camLook.x += (desiredLookX - this.camLook.x) * lerpRate;
    this.camLook.y += (desiredLookY - this.camLook.y) * lerpRate;
    this.camLook.z += (desiredLookZ - this.camLook.z) * lerpRate;

    const shake = this.computeShakeOffset(dt);
    camera.position.set(this.camPos.x + shake.x, this.camPos.y + shake.y, this.camPos.z);
    camera.lookAt(this.camLook.x, this.camLook.y, this.camLook.z);
  }

  _acquireParticleMesh(scene, color, size) {
    let entry = this.particlePool.pop();
    if (!entry) {
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 1
      });
      const mesh = new THREE.Mesh(geo, mat);
      entry = { mesh };
    } else {
      entry.mesh.material.color.setHex(color);
      entry.mesh.material.opacity = 1;
      entry.mesh.visible = true;
    }

    entry.mesh.scale.setScalar(size);
    if (entry.mesh.parent !== scene) {
      scene.add(entry.mesh);
    }
    return entry.mesh;
  }

  _releaseParticle(p) {
    p.mesh.visible = false;
    if (this.particlePool.length < this.maxActiveParticles) {
      this.particlePool.push({ mesh: p.mesh });
    } else {
      if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
    }
  }

  spawnParticle(scene, cfg = {}) {
    if (this.particles.length >= this.maxActiveParticles) {
      const oldest = this.particles.shift();
      if (oldest) this._releaseParticle(oldest);
    }

    const x = cfg.x ?? 0;
    const y = cfg.y ?? 0.5;
    const z = cfg.z ?? 0;
    const color = cfg.color ?? 0xfacc15;
    const size = cfg.size ?? 0.24;
    const life = cfg.life ?? 0.45;
    const gravity = cfg.gravity ?? 16.0;
    const bounce = cfg.bounce ?? 0.35;
    const floorY = cfg.floorY ?? 0.1;

    const mesh = this._acquireParticleMesh(scene, color, size);
    mesh.position.set(x, y, z);

    const p = {
      mesh,
      baseSize: size,
      vx: cfg.vx ?? 0,
      vy: cfg.vy ?? 2.5,
      vz: cfg.vz ?? 0,
      rx: cfg.rx ?? (Math.random() - 0.5) * 10,
      ry: cfg.ry ?? (Math.random() - 0.5) * 10,
      gravity,
      bounce,
      floorY,
      life,
      maxLife: Math.max(0.05, life)
    };

    this.particles.push(p);
    return p;
  }

  spawnBurst(scene, x, y, z, color = 0xfacc15, count = 8, speed = 5.0, size = 0.24) {
    const safeCount = Math.max(1, Math.min(64, count));
    for (let i = 0; i < safeCount; i++) {
      const angle = (Math.PI * 2 * i) / safeCount + (Math.random() - 0.5) * 0.65;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.spawnParticle(scene, {
        x,
        y,
        z,
        color,
        size: size * (0.75 + Math.random() * 0.5),
        vx: Math.cos(angle) * spd,
        vy: 2.0 + Math.random() * (speed * 0.68),
        vz: Math.sin(angle) * spd,
        life: 0.35 + Math.random() * 0.28,
        gravity: 16.0,
        bounce: 0.35
      });
    }
  }

  spawnDirectionalSpray(scene, x, y, z, dirX, dirZ, spread = 0.7, color = 0x93c5fd, count = 6, speed = 6.0) {
    const baseAngle = Math.atan2(dirZ || -1, dirX || 0);
    for (let i = 0; i < count; i++) {
      const ang = baseAngle + (Math.random() - 0.5) * spread;
      const spd = speed * (0.55 + Math.random() * 0.65);
      this.spawnParticle(scene, {
        x,
        y,
        z,
        color,
        size: 0.2 + Math.random() * 0.12,
        vx: Math.cos(ang) * spd,
        vy: 1.5 + Math.random() * 3.5,
        vz: Math.sin(ang) * spd,
        life: 0.28 + Math.random() * 0.22,
        gravity: 14.0,
        bounce: 0.25
      });
    }
  }

  spawnRingBurst(scene, x, y, z, color = 0x38bdf8, count = 12, speed = 4.5, size = 0.2) {
    const safeCount = Math.max(3, Math.min(48, count));
    for (let i = 0; i < safeCount; i++) {
      const angle = (Math.PI * 2 * i) / safeCount;
      this.spawnParticle(scene, {
        x,
        y,
        z,
        color,
        size,
        vx: Math.cos(angle) * speed,
        vy: 1.2 + Math.random() * 1.4,
        vz: Math.sin(angle) * speed,
        life: 0.32,
        gravity: 10.0,
        bounce: 0.2
      });
    }
  }

  updateParticles(dt) {
    const drag = Math.pow(0.18, dt);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this._releaseParticle(p);
        this.particles.splice(i, 1);
        continue;
      }

      p.vx *= drag;
      p.vz *= drag;
      p.vy -= p.gravity * dt;

      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;

      if (p.mesh.position.y < p.floorY) {
        p.mesh.position.y = p.floorY;
        p.vy = Math.abs(p.vy) * p.bounce;
        p.vx *= 0.75;
        p.vz *= 0.75;
      }

      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;

      const ratio = Math.max(0, p.life / p.maxLife);
      p.mesh.material.opacity = ratio;
      p.mesh.scale.setScalar(p.baseSize * (0.35 + ratio * 0.75));
    }
  }

  clearParticles(scene) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
    }
    this.particles.length = 0;

    for (let i = 0; i < this.particlePool.length; i++) {
      const entry = this.particlePool[i];
      if (entry.mesh.parent) entry.mesh.parent.remove(entry.mesh);
      entry.mesh.geometry.dispose();
      entry.mesh.material.dispose();
    }
    this.particlePool.length = 0;
  }

  getStats() {
    return {
      circleColliders: this.circleColliders.length,
      boxColliders: this.boxColliders.length,
      surfaceZones: this.surfaceZones.length,
      spatialBuckets: this.spatialGrid.getBucketCount(),
      activeParticles: this.particles.length,
      pooledParticles: this.particlePool.length,
      hitStopTimer: this.hitStopTimer,
      trauma: this.trauma
    };
  }
}
  // --- Extended Hazard Zones, Projectiles & Arena Diagnostics ---

  createHazardZone(x, z, radius, dps = 8, color = 0xef4444, duration = 4.0, scene = null) {
    let mesh = null;
    if (scene) {
      mesh = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(0.2, radius * 0.75), radius, 24),
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.45
        })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.05, z);
      scene.add(mesh);
    }

    const hazard = {
      id: `haz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      x,
      z,
      radius,
      dps,
      color,
      life: duration,
      maxLife: Math.max(0.1, duration),
      mesh
    };

    if (!Array.isArray(this.hazards)) {
      this.hazards = [];
    }
    this.hazards.push(hazard);
    return hazard;
  }

  updateHazards(dt, target, onDamage = null) {
    if (!Array.isArray(this.hazards) || this.hazards.length === 0) return;

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.life -= dt;

      if (h.mesh) {
        const ratio = Math.max(0, h.life / h.maxLife);
        h.mesh.material.opacity = 0.15 + ratio * 0.35;
        h.mesh.rotation.z += 1.4 * dt;
      }

      if (target && this.inRadius(target.x, target.z, h.x, h.z, h.radius + 0.45)) {
        if (typeof onDamage === 'function') {
          onDamage(h.dps * dt, h);
        }
      }

      if (h.life <= 0) {
        if (h.mesh && h.mesh.parent) {
          h.mesh.parent.remove(h.mesh);
        }
        if (h.mesh) {
          h.mesh.geometry.dispose();
          h.mesh.material.dispose();
        }
        this.hazards.splice(i, 1);
      }
    }
  }

  clearHazards() {
    if (!Array.isArray(this.hazards)) return;
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (h.mesh && h.mesh.parent) {
        h.mesh.parent.remove(h.mesh);
      }
      if (h.mesh) {
        h.mesh.geometry.dispose();
        h.mesh.material.dispose();
      }
    }
    this.hazards.length = 0;
  }

  spawnProjectile(scene, cfg = {}) {
    if (!Array.isArray(this.projectiles)) {
      this.projectiles = [];
    }

    const x = cfg.x ?? 0;
    const y = cfg.y ?? 0.8;
    const z = cfg.z ?? 0;
    const dirX = cfg.dirX ?? 0;
    const dirZ = cfg.dirZ ?? 1;
    const speed = cfg.speed ?? 11;
    const radius = cfg.radius ?? 0.32;
    const damage = cfg.damage ?? 8;
    const life = cfg.life ?? 2.0;
    const color = cfg.color ?? 0xf97316;
    const friendly = cfg.friendly === true;

    const len = Math.hypot(dirX, dirZ) || 1;
    const vx = (dirX / len) * speed;
    const vz = (dirZ / len) * speed;

    let mesh = null;
    if (scene) {
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(radius * 1.8, radius * 1.8, radius * 1.8),
        new THREE.MeshLambertMaterial({ color })
      );
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      scene.add(mesh);
    }

    const proj = {
      id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      x,
      y,
      z,
      vx,
      vz,
      radius,
      damage,
      life,
      friendly,
      mesh
    };

    this.projectiles.push(proj);
    return proj;
  }

  updateProjectiles(dt, bounds, onHitTarget = null, scene = null) {
    if (!Array.isArray(this.projectiles) || this.projectiles.length === 0) return;
    const limit = Math.max(2, bounds - 0.5);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;

      if (p.mesh) {
        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.rotation.x += 8 * dt;
        p.mesh.rotation.y += 8 * dt;
      }

      const outOfBounds = Math.abs(p.x) > limit || Math.abs(p.z) > limit;
      let hitWall = false;

      if (!outOfBounds) {
        for (let c = 0; c < this.circleColliders.length; c++) {
          const col = this.circleColliders[c];
          if (this.inRadius(p.x, p.z, col.x, col.z, p.radius + col.radius)) {
            hitWall = true;
            break;
          }
        }
      }

      if (!outOfBounds && !hitWall) {
        for (let b = 0; b < this.boxColliders.length; b++) {
          const box = this.boxColliders[b];
          const cx = Math.max(box.x - box.halfW, Math.min(p.x, box.x + box.halfW));
          const cz = Math.max(box.z - box.halfD, Math.min(p.z, box.z + box.halfD));
          if (this.inRadius(p.x, p.z, cx, cz, p.radius)) {
            hitWall = true;
            break;
          }
        }
      }

      let consumed = false;
      if (!outOfBounds && !hitWall && typeof onHitTarget === 'function') {
        consumed = Boolean(onHitTarget(p));
      }

      if (p.life <= 0 || outOfBounds || hitWall || consumed) {
        if ((hitWall || consumed) && scene && this.spawnBurst) {
          this.spawnBurst(scene, p.x, p.y, p.z, 0xfacc15, 5, 3.8, 0.18);
        }
        if (p.mesh && p.mesh.parent) {
          p.mesh.parent.remove(p.mesh);
        }
        if (p.mesh) {
          p.mesh.geometry.dispose();
          p.mesh.material.dispose();
        }
        this.projectiles.splice(i, 1);
      }
    }
  }

  clearProjectiles() {
    if (!Array.isArray(this.projectiles)) return;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.mesh && p.mesh.parent) {
        p.mesh.parent.remove(p.mesh);
      }
      if (p.mesh) {
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
      }
    }
    this.projectiles.length = 0;
  }

  resetDynamicEntities() {
    this.clearHazards();
    this.clearProjectiles();
    this.hitStopTimer = 0;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.trauma = 0;
  }
