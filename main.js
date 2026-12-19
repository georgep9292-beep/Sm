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
