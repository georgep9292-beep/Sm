// adventures.js — Expeditions, Foes, Boss Archetypes & Loot Extraction for Crop & Clash

const EXPEDITIONS = [
  {
    id: 'relic_hunt',
    title: 'Expedition: Attune the Wilds Obelisk',
    targetRegion: 'wilds',
    rewardGold: 75,
    completed: false
  },
  {
    id: 'cavern_clear',
    title: 'Expedition: Clear Cavern Guardians',
    targetRegion: 'cavern',
    rewardGold: 110,
    completed: false
  }
];

export class AdventureManager {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.foesGroup = new THREE.Group();
    this.scene.add(this.foesGroup);
    this.foes = [];
    this.expeditionIndex = 0;
    this.carriedLootValue = 0;
  }

  get activeExpedition() {
    return EXPEDITIONS[this.expeditionIndex] || null;
  }

  cycleExpedition() {
    if (EXPEDITIONS.length === 0) return;
    this.expeditionIndex = (this.expeditionIndex + 1) % EXPEDITIONS.length;
  }

  clearFoes() {
    while (this.foesGroup.children.length > 0) {
      this.foesGroup.remove(this.foesGroup.children[0]);
    }
    this.foes = [];
  }

  onRegionEntered(regionId, world) {
    this.clearFoes();
    const bounds = world.region.bounds;

    if (regionId === 'wilds') {
      this._spawnFoe(4, -4, 15, 4, 0xef4444, 'stalker', bounds);
      this._spawnFoe(-3, 6, 15, 4, 0xef4444, 'stalker', bounds);
      this._spawnFoe(8, 5, 12, 3, 0xf97316, 'dasher', bounds);
    } else if (regionId === 'cavern') {
      this._spawnFoe(0, -5, 32, 7, 0xa855f7, 'boss_slammer', bounds);
      this._spawnFoe(-6, 1, 18, 5, 0xec4899, 'stalker', bounds);
      this._spawnFoe(6, 1, 18, 5, 0xec4899, 'stalker', bounds);
    }
  }

  _spawnFoe(x, z, hp, dmg, color, archetype = 'stalker', bounds = 22) {
    const isBoss = archetype.startsWith('boss_');
    const size = isBoss ? 1.65 : 1.05;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(size, size, size),
      new THREE.MeshLambertMaterial({ color })
    );
    mesh.position.set(x, size / 2, z);
    this.foesGroup.add(mesh);

    this.foes.push({
      x,
      z,
      y: 0,
      vy: 0,
      vx: 0,
      vz: 0,
      dirX: 0,
      dirZ: 1,
      hp,
      maxHp: hp,
      dmg,
      r: size * 0.58,
      archetype,
      isBoss,
      bounds,
      windup: 0,
      lungeCd: 1.5 + Math.random() * 1.5,
      mesh
    });
  }

  updateFoes(dt, elapsed, player, onPlayerHit) {
    for (let i = this.foes.length - 1; i >= 0; i--) {
      const f = this.foes[i];
      const dx = player.x - f.x;
      const dz = player.z - f.z;
      const dist = Math.hypot(dx, dz) || 1;

      f.lungeCd = Math.max(0, f.lungeCd - dt);
      let ix = 0;
      let iz = 0;

      if (f.windup > 0) {
        f.windup = Math.max(0, f.windup - dt);
        f.mesh.scale.y = 0.72;
        if (f.windup === 0) {
          const lungeForce = f.isBoss ? 17 : 13;
          f.vx += (dx / dist) * lungeForce;
          f.vz += (dz / dist) * lungeForce;
          f.lungeCd = f.isBoss ? 2.2 : 2.8;
        }
      } else {
        f.mesh.scale.y = 1.0;
        if (dist < 15) {
          ix = dx / dist;
          iz = dz / dist;
        }
        if (dist < 6.5 && f.lungeCd <= 0) {
          f.windup = 0.42;
        }
      }

      this.physics.stepBody(f, ix, iz, dt, {
        accel: f.isBoss ? 24 : 20,
        damping: 0.004,
        maxSpeed: f.isBoss ? 7.2 : 6.2,
        radius: f.r,
        bounds: f.bounds
      });

      const baseH = f.isBoss ? 0.825 : 0.525;
      const hop = Math.abs(Math.sin(elapsed * 8 + i)) * (f.isBoss ? 0.16 : 0.12);
      f.mesh.position.set(f.x, baseH + hop, f.z);
      f.mesh.rotation.y = Math.atan2(dx, dz);

      if (dist < f.r + 0.7 && player.invuln <= 0) {
        onPlayerHit(f.dmg, f.x, f.z);
      }
    }
  }

  addLootValue(amount) {
    this.carriedLootValue += amount;
  }

  extractLoot(onExtracted) {
    if (this.carriedLootValue <= 0) return;
    const bonus = Math.round(this.carriedLootValue * 0.25);
    const total = this.carriedLootValue + bonus;
    this.carriedLootValue = 0;
    onExtracted(total, bonus);
  }

  checkExpeditionProgress(regionId, world, onReward) {
    const exp = this.activeExpedition;
    if (!exp || exp.completed || exp.targetRegion !== regionId) return;

    if (regionId === 'wilds') {
      const obelisk = world.interactables.find((it) => it.id === 'wilds_obelisk');
      if (obelisk && obelisk.used) {
        exp.completed = true;
        onReward(exp.title, exp.rewardGold);
      }
    } else if (regionId === 'cavern' && this.foes.length === 0) {
      exp.completed = true;
      onReward(exp.title, exp.rewardGold);
    }
  }
}
