// adventures.js — Part 1: Enemy Archetypes, Expeditions, AI State Machine & Region Spawns

export const ENEMY_ARCHETYPES = {
  boggle: {
    id: 'boggle',
    name: 'Field Boggle',
    region: 'wilds',
    maxHp: 28,
    atk: 6,
    speed: 4.1,
    radius: 0.62,
    goldMin: 12,
    goldMax: 22,
    lootChance: 0.55,
    lootLabel: 'Wild Berry',
    lootValue: 14,
    color: 0x65a30d,
    accentColor: 0xa3e635,
    aggroRange: 9.5,
    attackRange: 1.55,
    windupTime: 0.42,
    recoveryTime: 0.65,
    knockbackResist: 0.15
  },
  bramble_hound: {
    id: 'bramble_hound',
    name: 'Bramble Hound',
    region: 'wilds',
    maxHp: 38,
    atk: 8,
    speed: 5.4,
    radius: 0.68,
    goldMin: 18,
    goldMax: 30,
    lootChance: 0.65,
    lootLabel: 'Thorn Pelt',
    lootValue: 20,
    color: 0x92400e,
    accentColor: 0xf59e0b,
    aggroRange: 11.5,
    attackRange: 1.75,
    windupTime: 0.34,
    recoveryTime: 0.55,
    knockbackResist: 0.25
  },
  ruin_sentinel: {
    id: 'ruin_sentinel',
    name: 'Ruin Sentinel',
    region: 'wilds',
    maxHp: 72,
    atk: 12,
    speed: 3.2,
    radius: 0.88,
    goldMin: 35,
    goldMax: 55,
    lootChance: 0.8,
    lootLabel: 'Rune Shard',
    lootValue: 32,
    color: 0x475569,
    accentColor: 0x38bdf8,
    aggroRange: 10.5,
    attackRange: 2.15,
    windupTime: 0.62,
    recoveryTime: 0.85,
    knockbackResist: 0.65
  },
  crystal_mite: {
    id: 'crystal_mite',
    name: 'Crystal Mite',
    region: 'cavern',
    maxHp: 34,
    atk: 9,
    speed: 5.0,
    radius: 0.6,
    goldMin: 16,
    goldMax: 26,
    lootChance: 0.6,
    lootLabel: 'Quartz Chip',
    lootValue: 18,
    color: 0x0284c7,
    accentColor: 0x7dd3fc,
    aggroRange: 10.5,
    attackRange: 1.6,
    windupTime: 0.36,
    recoveryTime: 0.58,
    knockbackResist: 0.2
  },
  cavern_stalker: {
    id: 'cavern_stalker',
    name: 'Deep Stalker',
    region: 'cavern',
    maxHp: 56,
    atk: 13,
    speed: 4.9,
    radius: 0.74,
    goldMin: 26,
    goldMax: 42,
    lootChance: 0.72,
    lootLabel: 'Shadow Silk',
    lootValue: 28,
    color: 0x581c87,
    accentColor: 0xc084fc,
    aggroRange: 12.0,
    attackRange: 1.9,
    windupTime: 0.45,
    recoveryTime: 0.68,
    knockbackResist: 0.35
  },
  golem_warden: {
    id: 'golem_warden',
    name: 'Cavern Warden',
    region: 'cavern',
    maxHp: 115,
    atk: 17,
    speed: 2.9,
    radius: 1.05,
    goldMin: 55,
    goldMax: 85,
    lootChance: 0.95,
    lootLabel: 'Heartstone',
    lootValue: 55,
    color: 0x334155,
    accentColor: 0xf43f5e,
    aggroRange: 12.5,
    attackRange: 2.4,
    windupTime: 0.75,
    recoveryTime: 0.95,
    knockbackResist: 0.8
  }
};

export const EXPEDITIONS = [
  {
    id: 'exp_obelisk',
    title: 'Attune the Wilds Obelisk',
    region: 'wilds',
    rewardGold: 75,
    rewardRations: 1,
    summary: 'Travel north into Sunlit Wilds and attune the Ancient Obelisk.'
  },
  {
    id: 'exp_wilds_clear',
    title: 'Clear the Wilds Patrol',
    region: 'wilds',
    rewardGold: 95,
    rewardRations: 1,
    summary: 'Defeat the creatures prowling the Sunlit Wilds & Ruins.'
  },
  {
    id: 'exp_cavern_veins',
    title: 'Mine the Echoing Cavern',
    region: 'cavern',
    rewardGold: 120,
    rewardRations: 2,
    summary: 'Push into Echoing Cavern and shatter ore veins for rich loot.'
  },
  {
    id: 'exp_cavern_warden',
    title: 'Vanquish the Cavern Warden',
    region: 'cavern',
    rewardGold: 160,
    rewardRations: 2,
    summary: 'Defeat the Cavern Warden guarding the deep crystal chamber.'
  }
];

export class AdventureManager {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;

    this.enemyRoot = new THREE.Group();
    this.scene.add(this.enemyRoot);

    this.enemies = [];
    this.lootDrops = [];
    this.expeditionIndex = 0;
    this.completedExpeditions = new Set();
    this.totalKills = 0;
    this.totalExtractedGold = 0;
  }

  get activeExpedition() {
    return EXPEDITIONS[this.expeditionIndex % EXPEDITIONS.length];
  }

  cycleExpedition() {
    this.expeditionIndex = (this.expeditionIndex + 1) % EXPEDITIONS.length;
    return this.activeExpedition;
  }

  clearEnemies() {
    while (this.enemyRoot.children.length > 0) {
      this.enemyRoot.remove(this.enemyRoot.children[0]);
    }
    this.enemies.length = 0;
  }

  clearLootDrops() {
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const drop = this.lootDrops[i];
      if (drop.mesh && drop.mesh.parent) {
        drop.mesh.parent.remove(drop.mesh);
      }
    }
    this.lootDrops.length = 0;
  }

  onRegionEntered(regionId, world) {
    this.clearEnemies();
    this.clearLootDrops();

    const bounds = world.region ? world.region.bounds : 22;
    if (regionId === 'wilds') {
      this._spawnEnemy('boggle', -5.5, 5.5, bounds);
      this._spawnEnemy('boggle', 5.5, -6.5, bounds);
      this._spawnEnemy('bramble_hound', 8.0, 6.5, bounds);
      this._spawnEnemy('ruin_sentinel', -9.0, -9.0, bounds);
    } else if (regionId === 'cavern') {
      this._spawnEnemy('crystal_mite', -5.0, -3.5, bounds);
      this._spawnEnemy('crystal_mite', 5.5, -2.5, bounds);
      this._spawnEnemy('cavern_stalker', -6.5, 4.5, bounds);
      this._spawnEnemy('cavern_stalker', 6.5, 5.0, bounds);
      this._spawnEnemy('golem_warden', 0.0, -8.5, bounds);
    }
  }

  _buildEnemyMesh(arch) {
    const group = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(arch.radius * 1.65, arch.radius * 1.5, arch.radius * 1.65),
      new THREE.MeshLambertMaterial({ color: arch.color })
    );
    body.position.y = arch.radius * 0.85;
    body.castShadow = true;
    body.receiveShadow = true;

    const crest = new THREE.Mesh(
      new THREE.BoxGeometry(arch.radius * 0.9, arch.radius * 0.45, arch.radius * 0.9),
      new THREE.MeshLambertMaterial({ color: arch.accentColor })
    );
    crest.position.y = arch.radius * 1.82;
    crest.castShadow = true;

    const telegraphRing = new THREE.Mesh(
      new THREE.RingGeometry(arch.radius * 0.9, arch.radius * 1.35, 16),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0
      })
    );
    telegraphRing.rotation.x = -Math.PI / 2;
    telegraphRing.position.y = 0.06;

    group.add(body, crest, telegraphRing);
    return { group, body, crest, telegraphRing };
  }

  _spawnEnemy(archetypeId, x, z, bounds = 22) {
    const arch = ENEMY_ARCHETYPES[archetypeId];
    if (!arch) return null;

    const visuals = this._buildEnemyMesh(arch);
    visuals.group.position.set(x, 0, z);
    this.enemyRoot.add(visuals.group);

    const enemy = {
      id: `${archetypeId}_${this.enemies.length}_${Math.floor(Math.random() * 9999)}`,
      archetypeId,
      name: arch.name,
      hp: arch.maxHp,
      maxHp: arch.maxHp,
      atk: arch.atk,
      speed: arch.speed,
      radius: arch.radius,
      bounds,
      x,
      z,
      vx: 0,
      vz: 0,
      dirX: 0,
      dirZ: 1,
      homeX: x,
      homeZ: z,
      patrolTargetX: x,
      patrolTargetZ: z,
      patrolTimer: 0.4 + Math.random() * 1.5,
      state: 'patrol', // 'patrol' | 'chase' | 'windup' | 'strike' | 'recover' | 'stagger'
      stateTimer: 0,
      attackedThisSwing: false,
      flashTimer: 0,
      goldMin: arch.goldMin,
      goldMax: arch.goldMax,
      lootChance: arch.lootChance,
      lootLabel: arch.lootLabel,
      lootValue: arch.lootValue,
      knockbackResist: arch.knockbackResist,
      aggroRange: arch.aggroRange,
      attackRange: arch.attackRange,
      windupTime: arch.windupTime,
      recoveryTime: arch.recoveryTime,
      baseColor: arch.color,
      group: visuals.group,
      body: visuals.body,
      crest: visuals.crest,
      telegraphRing: visuals.telegraphRing
    };

    this.enemies.push(enemy);
    return enemy;
  }

  _pickPatrolPoint(enemy) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 1.5 + Math.random() * 4.5;
    const limit = Math.max(2, enemy.bounds - 3.0);
    enemy.patrolTargetX = Math.max(-limit, Math.min(limit, enemy.homeX + Math.cos(angle) * dist));
    enemy.patrolTargetZ = Math.max(-limit, Math.min(limit, enemy.homeZ + Math.sin(angle) * dist));
    enemy.patrolTimer = 1.6 + Math.random() * 2.2;
  }

  updateEnemies(dt, elapsed, player, onEnemyAttackPlayer) {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e || e.hp <= 0) continue;

      if (e.flashTimer > 0) {
        e.flashTimer = Math.max(0, e.flashTimer - dt);
        e.body.material.color.setHex(e.flashTimer > 0 ? 0xffffff : e.baseColor);
      }

      const toPlayerX = player.x - e.x;
      const toPlayerZ = player.z - e.z;
      const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);

      let ix = 0;
      let iz = 0;

      if (e.state === 'stagger') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = distToPlayer <= e.aggroRange ? 'chase' : 'patrol';
        }
      } else if (e.state === 'patrol') {
        if (distToPlayer <= e.aggroRange) {
          e.state = 'chase';
        } else {
          e.patrolTimer -= dt;
          const dx = e.patrolTargetX - e.x;
          const dz = e.patrolTargetZ - e.z;
          const dPatrol = Math.hypot(dx, dz);
          if (dPatrol < 0.45 || e.patrolTimer <= 0) {
            this._pickPatrolPoint(e);
          } else {
            ix = (dx / dPatrol) * 0.55;
            iz = (dz / dPatrol) * 0.55;
          }
        }
      } else if (e.state === 'chase') {
        if (distToPlayer > e.aggroRange * 1.35) {
          e.state = 'patrol';
          this._pickPatrolPoint(e);
        } else if (distToPlayer <= e.attackRange) {
          e.state = 'windup';
          e.stateTimer = e.windupTime;
          e.attackedThisSwing = false;
          if (distToPlayer > 0.001) {
            e.dirX = toPlayerX / distToPlayer;
            e.dirZ = toPlayerZ / distToPlayer;
          }
        } else if (distToPlayer > 0.001) {
          ix = toPlayerX / distToPlayer;
          iz = toPlayerZ / distToPlayer;
        }
      } else if (e.state === 'windup') {
        e.stateTimer -= dt;
        const progress = 1 - Math.max(0, e.stateTimer / Math.max(0.01, e.windupTime));
        e.telegraphRing.material.opacity = 0.25 + progress * 0.65;
        e.telegraphRing.scale.setScalar(0.85 + progress * 0.35);
        if (e.stateTimer <= 0) {
          e.state = 'strike';
          e.stateTimer = 0.16;
          e.telegraphRing.material.opacity = 0.0;
          if (this.physics.applyImpulse) {
            this.physics.applyImpulse(e, e.dirX, e.dirZ, e.speed * 2.1);
          }
        }
      } else if (e.state === 'strike') {
        e.stateTimer -= dt;
        if (!e.attackedThisSwing && distToPlayer <= e.attackRange + 0.65) {
          e.attackedThisSwing = true;
          if (typeof onEnemyAttackPlayer === 'function') {
            onEnemyAttackPlayer(e);
          }
        }
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = e.recoveryTime;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = distToPlayer <= e.aggroRange ? 'chase' : 'patrol';
        }
      }

      this.physics.stepBody(e, ix, iz, dt, {
        accel: 34,
        maxSpeed: e.speed,
        radius: e.radius,
        bounds: e.bounds
      });

      // Keep enemies gently separated from one another
      for (let j = i + 1; j < this.enemies.length; j++) {
        const other = this.enemies[j];
        if (!other || other.hp <= 0) continue;
        if (this.physics.separateBodies) {
          this.physics.separateBodies(e, e.radius, other, other.radius, 0.5);
        } 
      }

      e.group.position.set(e.x, 0, e.z);
      e.group.rotation.y = Math.atan2(e.dirX || 0, e.dirZ || 1);
      e.crest.position.y =
        e.radius * 1.82 + Math.sin(elapsed * 5.0 + i) * 0.05;
    }
  }
 // adventures.js — Part 2: Combat Hits, Loot Drops, Expeditions & Boss/Wave Helpers

  dealPlayerAttack(player, atkDamage, range = 2.6, minDot = 0.2, onNotify = null) {
    let hitCount = 0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e || e.hp <= 0) continue;

      const inRange =
        this.physics.inRadius(player.x, player.z, e.x, e.z, range + e.radius) &&
        this.physics.inCone(
          player.x,
          player.z,
          player.dirX || 0,
          player.dirZ || -1,
          e.x,
          e.z,
          range + e.radius,
          minDot
        );

      if (!inRange) continue;

      hitCount++;
      e.hp -= atkDamage;
      e.flashTimer = 0.14;

      const kbStrength = Math.max(2.5, 11.5 * (1 - (e.knockbackResist || 0)));
      if (this.physics.applyKnockback) {
        this.physics.applyKnockback(e, player.x, player.z, kbStrength);
      }

      if (e.state !== 'windup' || e.knockbackResist < 0.5) {
        e.state = 'stagger';
        e.stateTimer = 0.24;
        e.telegraphRing.material.opacity = 0.0;
      }

      if (this.physics.spawnBurst) {
        this.physics.spawnBurst(this.scene, e.x, 0.9, e.z, e.accentColor || 0xfacc15, 7, 5.5, 0.22);
      }

      if (e.hp <= 0) {
        this._handleEnemyDefeated(e, i, onNotify);
      }
    }

    if (hitCount > 0) {
      if (this.physics.setHitStop) this.physics.setHitStop(0.035);
      if (this.physics.addShake) this.physics.addShake(0.18, 0.12);
    }

    return hitCount;
  }

  _handleEnemyDefeated(enemy, index, onNotify) {
    this.totalKills += 1;

    if (this.enemyRoot && enemy.group.parent === this.enemyRoot) {
      this.enemyRoot.remove(enemy.group);
    }

    const goldAmt =
      enemy.goldMin +
      Math.floor(Math.random() * Math.max(1, enemy.goldMax - enemy.goldMin + 1));

    this._spawnLootDrop(enemy.x, enemy.z, 'gold', `${goldAmt}g`, goldAmt, 0xfacc15);

    if (Math.random() < (enemy.lootChance || 0.5)) {
      this._spawnLootDrop(
        enemy.x + (Math.random() - 0.5) * 0.9,
        enemy.z + (Math.random() - 0.5) * 0.9,
        'loot',
        enemy.lootLabel || 'Relic',
        enemy.lootValue || 18,
        enemy.accentColor || 0x38bdf8
      );
    }

    if (this.physics.spawnBurst) {
      this.physics.spawnBurst(this.scene, enemy.x, 0.85, enemy.z, 0xf97316, 14, 6.8, 0.28);
    }

    this.enemies.splice(index, 1);

    if (typeof onNotify === 'function') {
      onNotify(`Defeated ${enemy.name}! (+${goldAmt}g drop)`);
    }
  }

  _spawnLootDrop(x, z, kind, label, value, color) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.55, 0.55),
      new THREE.MeshLambertMaterial({ color })
    );
    mesh.position.set(x, 0.45, z);
    mesh.castShadow = true;
    this.enemyRoot.add(mesh);

    this.lootDrops.push({
      id: `drop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      kind,
      label,
      value,
      x,
      z,
      bobPhase: Math.random() * Math.PI * 2,
      mesh
    });
  }

  updateLootDrops(dt, elapsed, player, onPickup) {
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const drop = this.lootDrops[i];
      if (!drop) continue;

      drop.mesh.position.y = 0.45 + Math.sin(elapsed * 4.5 + drop.bobPhase) * 0.12;
      drop.mesh.rotation.y += 2.2 * dt;

      const dx = player.x - drop.x;
      const dz = player.z - drop.z;
      const dist = Math.hypot(dx, dz);

      // Gentle magnetic pull when player gets close
      if (dist < 2.8 && dist > 0.05) {
        const pull = (1 - dist / 2.8) * 7.5 * dt;
        drop.x += (dx / dist) * pull;
        drop.z += (dz / dist) * pull;
        drop.mesh.position.x = drop.x;
        drop.mesh.position.z = drop.z;
      }

      if (dist <= 1.25) {
        if (drop.mesh.parent) {
          drop.mesh.parent.remove(drop.mesh);
        }
        this.lootDrops.splice(i, 1);
        if (typeof onPickup === 'function') {
          onPickup(drop);
        }
      }
    }
  }

  extractLoot(stats, onNotify) {
    const pending = stats.pendingLoot || 0;
    if (pending <= 0) return 0;

    stats.gold = (stats.gold || 0) + pending;
    stats.pendingLoot = 0;
    this.totalExtractedGold += pending;

    if (typeof onNotify === 'function') {
      onNotify(`Extracted ${pending}g of adventure loot!`);
    }
    return pending;
  }

  evaluateExpeditions(regionId, stats, onComplete) {
    const exp = this.activeExpedition;
    if (!exp || this.completedExpeditions.has(exp.id)) return false;

    let met = false;
    if (exp.id === 'exp_obelisk' && stats.attunedObelisk) {
      met = true;
    } else if (exp.id === 'exp_wilds_clear' && regionId === 'wilds' && this.enemies.length === 0) {
      met = true;
    } else if (exp.id === 'exp_cavern_veins' && (stats.oresMined || 0) >= 3) {
      met = true;
    } else if (exp.id === 'exp_cavern_warden') {
      const wardenAlive = this.enemies.some((e) => e.archetypeId === 'golem_warden' && e.hp > 0);
      if (regionId === 'cavern' && !wardenAlive) {
        met = true;
      }
    }

    if (!met) return false;

    this.completedExpeditions.add(exp.id);
    stats.gold = (stats.gold || 0) + (exp.rewardGold || 0);
    stats.rations = (stats.rations || 0) + (exp.rewardRations || 0);

    if (typeof onComplete === 'function') {
      onComplete(exp);
    }

    this.cycleExpedition();
    return true;
  }

  getExpeditionStatusText() {
    const exp = this.activeExpedition;
    if (!exp) return '';
    const doneTag = this.completedExpeditions.has(exp.id) ? ' [DONE]' : ' [ACTIVE]';
    return `${doneTag} Expedition: ${exp.title} (${exp.rewardGold}g)`;
  }

  spawnReinforcementWave(regionId, bounds = 22) {
    if (regionId === 'wilds') {
      this._spawnEnemy('boggle', -8.0, 2.0, bounds);
      this._spawnEnemy('bramble_hound', 8.5, -3.0, bounds);
      return 2;
    }
    if (regionId === 'cavern') {
      this._spawnEnemy('crystal_mite', -7.5, -1.5, bounds);
      this._spawnEnemy('cavern_stalker', 7.5, 2.0, bounds);
      return 2;
    }
    return 0;
  }

  getLivingEnemyCount() {
    let count = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i] && this.enemies[i].hp > 0) count++;
    }
    return count;
  } 
