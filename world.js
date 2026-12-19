// world.js — Multi-Region World, Village Props & Weather System for Crop & Clash

export const REGIONS = {
  homestead: {
    id: 'homestead',
    label: 'Homestead Farm',
    bounds: 22,
    groundColor: 0x3f8f29,
    skyColor: 0x7dd3fc,
    fogColor: 0x7dd3fc,
    neighbors: { east: 'village', north: 'wilds' }
  },
  village: {
    id: 'village',
    label: 'Whispering Village',
    bounds: 22,
    groundColor: 0x64743b,
    skyColor: 0x93c5fd,
    fogColor: 0x93c5fd,
    neighbors: { west: 'homestead' }
  },
  wilds: {
    id: 'wilds',
    label: 'Sunlit Wilds & Ruins',
    bounds: 24,
    groundColor: 0x2f7a32,
    skyColor: 0x67e8f9,
    fogColor: 0x67e8f9,
    neighbors: { south: 'homestead', north: 'cavern' }
  },
  cavern: {
    id: 'cavern',
    label: 'Echoing Cavern',
    bounds: 22,
    groundColor: 0x1e293b,
    skyColor: 0x090d16,
    fogColor: 0x090d16,
    neighbors: { south: 'wilds' }
  }
};

export class WorldManager {
  constructor(scene, hemiLight, dirLight, physics) {
    this.scene = scene;
    this.hemiLight = hemiLight;
    this.dirLight = dirLight;
    this.physics = physics;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.currentRegionId = 'homestead';
    this.discovered = new Set(['homestead']);
    this.interactables = [];
    this.plots = [];
    this.ores = [];
    this.animatedProps = [];
    this.timeOfDay = 0.25;
    this.weather = 'Clear';
    this.weatherTimer = 0;

    this.rainGroup = new THREE.Group();
    this._initRain();
    this.scene.add(this.rainGroup);
  }

  _initRain() {
    const geo = new THREE.BoxGeometry(0.04, 0.75, 0.04);
    const mat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 });
    for (let i = 0; i < 120; i++) {
      const drop = new THREE.Mesh(geo, mat);
      drop.position.set((Math.random() - 0.5) * 44, Math.random() * 14, (Math.random() - 0.5) * 44);
      this.rainGroup.add(drop);
    }
    this.rainGroup.visible = false;
  }

  get region() {
    return REGIONS[this.currentRegionId];
  }

  loadRegion(regionId, spawnPos = null, adventureManager = null) {
    this.currentRegionId = regionId;
    this.discovered.add(regionId);

    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.interactables = [];
    this.plots = [];
    this.ores = [];
    this.animatedProps = [];
    this.physics.clearColliders();

    const reg = this.region;
    this.scene.background = new THREE.Color(reg.skyColor);
    this.scene.fog = new THREE.Fog(reg.fogColor, 26, 68);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(reg.bounds * 2 + 12, reg.bounds * 2 + 12),
      new THREE.MeshLambertMaterial({ color: reg.groundColor })
    );
    ground.rotation.x = -Math.PI / 2;
    this.root.add(ground);

    this._buildBorderFences(reg.bounds);
    this._buildTravelGates(reg);

    if (regionId === 'homestead') this._buildHomestead();
    else if (regionId === 'village') this._buildVillage();
    else if (regionId === 'wilds') this._buildWilds();
    else if (regionId === 'cavern') this._buildCavern();

    if (adventureManager) {
      adventureManager.onRegionEntered(regionId, this);
    }

    this.applyLighting();
    return spawnPos || { x: 0, z: 4 };
  }

  _addBox(w, h, d, color, x, y, z, solid = true, colliderType = 'circle', radius = 0.8) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
    mesh.position.set(x, y, z);
    this.root.add(mesh);
    if (solid) {
      if (colliderType === 'box') {
        this.physics.addBoxCollider(x, z, w, d);
      } else {
        this.physics.addCircleCollider(x, z, radius);
      }
    }
    return mesh;
  }

  _addTree(x, z, scale = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.6 * scale, 1.8 * scale, 0.6 * scale), new THREE.MeshLambertMaterial({ color: 0x5c3a21 }));
    trunk.position.y = 0.9 * scale;
    const crown1 = new THREE.Mesh(new THREE.BoxGeometry(2.3 * scale, 1.2 * scale, 2.3 * scale), new THREE.MeshLambertMaterial({ color: 0x15803d }));
    crown1.position.y = 2.1 * scale;
    const crown2 = new THREE.Mesh(new THREE.BoxGeometry(1.5 * scale, 1.0 * scale, 1.5 * scale), new THREE.MeshLambertMaterial({ color: 0x22c55e }));
    crown2.position.y = 3.0 * scale;
    g.add(trunk, crown1, crown2);
    g.position.set(x, 0, z);
    this.root.add(g);
    this.physics.addCircleCollider(x, z, 0.7 * scale);
  }

  _buildBorderFences(b) {
    const mat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    for (let i = -b; i <= b; i += 4) {
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), mat); p1.position.set(i, 0.7, -b);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), mat); p2.position.set(i, 0.7, b);
      const p3 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), mat); p3.position.set(-b, 0.7, i);
      const p4 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), mat); p4.position.set(b, 0.7, i);
      this.root.add(p1, p2, p3, p4);
    }
  }

  _buildTravelGates(reg) {
    const b = reg.bounds - 2.2;
    const gateSpecs = [
      { dir: 'east', x: b, z: 0, spawn: { x: -b + 2.5, z: 0 } },
      { dir: 'west', x: -b, z: 0, spawn: { x: b - 2.5, z: 0 } },
      { dir: 'north', x: 0, z: -b, spawn: { x: 0, z: b - 2.5 } },
      { dir: 'south', x: 0, z: b, spawn: { x: 0, z: -b + 2.5 } }
    ];
    for (const gs of gateSpecs) {
      const target = reg.neighbors[gs.dir];
      if (!target) continue;
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.16, 2.6),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      pad.position.set(gs.x, 0.08, gs.z);
      this.root.add(pad);
      this.interactables.push({
        id: `gate_${gs.dir}`,
        type: 'portal',
        x: gs.x,
        z: gs.z,
        radius: 2.5,
        label: `Travel to ${REGIONS[target].label} (E)`,
        targetRegion: target,
        targetSpawn: gs.spawn
      });
    }
  }

  _buildHomestead() {
    this._addBox(18, 0.06, 2.2, 0x9a6238, 9, 0.03, 0, false);
    this._addBox(2.2, 0.06, 18, 0x9a6238, 0, 0.03, -9, false);

    this._addBox(4.8, 2.6, 3.8, 0xfef3c7, -8, 1.3, -6, true, 'box', 1.9);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 1.9, 4), new THREE.MeshLambertMaterial({ color: 0x9a3412 }));
    roof.position.set(-8, 3.55, -6); roof.rotation.y = Math.PI / 4;
    this.root.add(roof);

    const fireCore = this._addBox(0.7, 0.65, 0.7, 0xf97316, -4.5, 0.35, -3.5, true, 'circle', 0.8);
    this.animatedProps.push({ mesh: fireCore, kind: 'fire', baseY: 0.35 });
    this.interactables.push({
      id: 'homestead_fire',
      type: 'campfire',
      x: -4.5,
      z: -3.5,
      radius: 2.4,
      label: 'Rest by Campfire (+25 HP) [E]'
    });

    this._addBox(1.8, 1.0, 1.8, 0x64748b, 5.5, 0.5, -4.5, true, 'circle', 1.1);
    this.interactables.push({
      id: 'homestead_well',
      type: 'well',
      x: 5.5,
      z: -4.5,
      radius: 2.4,
      label: 'Draw Fresh Water (+15g) [E]'
    });

    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const px = -4.2 + c * 2.1;
        const pz = 2.5 + r * 2.2;
        const soil = this._addBox(1.6, 0.22, 1.6, 0x7c4a21, px, 0.11, pz, false);
        const sprout = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.7), new THREE.MeshLambertMaterial({ color: 0x4ade80 }));
        sprout.position.set(px, 0.55, pz);
        sprout.visible = false;
        this.root.add(sprout);
        this.plots.push({ x: px, z: pz, stage: 0, growth: 0, soil, sprout });
      }
    }

    for (const [tx, tz] of [[-14, -12], [14, -12], [-15, 11], [14, 12]]) {
      this._addTree(tx, tz, 1.1);
    }
  }

  _buildVillage() {
    this._addBox(34, 0.07, 3.0, 0x9ca3af, 0, 0.035, 0, false);

    // Central fountain with animated water
    this._addBox(2.6, 0.7, 2.6, 0x64748b, 0, 0.35, 3.5, true, 'box', 1.3);
    const water = this._addBox(2.0, 0.16, 2.0, 0x38bdf8, 0, 0.72, 3.5, false);
    this._addBox(0.6, 1.4, 0.6, 0x94a3b8, 0, 1.1, 3.5, false);
    this.animatedProps.push({ mesh: water, kind: 'water', baseY: 0.72 });
    this.interactables.push({
      id: 'village_fountain',
      type: 'village_fountain',
      x: 0,
      z: 5.2,
      radius: 2.3,
      label: 'Toss Coin in Fountain (+15 HP & +5g) [E]'
    });

    // Stalls
    const stalls = [
      { x: -6, z: -5, color: 0x16a34a, label: 'Market Stall (+20g & +1 Ration) [E]' },
      { x: 2, z: -5, color: 0x2563eb, label: 'Bulletin Board (Cycle Expedition) [E]' },
      { x: 10, z: -5, color: 0xd97706, label: 'Supply Crate (+1 Ration) [E]' }
    ];
    for (const s of stalls) {
      this._addBox(3.2, 2.0, 2.0, s.color, s.x, 1.0, s.z, true, 'box', 1.6);
      this.interactables.push({
        id: `stall_${s.x}`,
        type: s.x === 2 ? 'bulletin_board' : 'village_stall',
        x: s.x,
        z: s.z + 1.5,
        radius: 2.5,
        label: s.label
      });
    }

    // Benches, crates, lanterns & regrowing flowers
    this._addBox(2.0, 0.55, 0.7, 0x78350f, -4.5, 0.28, 3.5, true, 'box', 1.0);
    this._addBox(2.0, 0.55, 0.7, 0x78350f, 4.5, 0.28, 3.5, true, 'box', 1.0);
    this._addBox(0.9, 0.9, 0.9, 0x92400e, 12.2, 0.45, -3.5, true, 'circle', 0.65);
    this._addBox(0.8, 0.7, 0.8, 0xa16207, 13.3, 0.35, -3.2, true, 'circle', 0.6);

    for (const [lx, lz] of [[-8, -1.8], [0, -1.8], [8, -1.8], [-3, 6.5], [3, 6.5]]) {
      this._addBox(0.2, 2.4, 0.2, 0x334155, lx, 1.2, lz, true, 'circle', 0.3);
      this._addBox(0.45, 0.45, 0.45, 0xfef08a, lx, 2.5, lz, false);
    }

    const flowerSpots = [
      { x: -8, z: 4.5, color: 0xf43f5e },
      { x: 8, z: 4.5, color: 0xfacc15 },
      { x: -11, z: -4, color: 0xc084fc }
    ];
    flowerSpots.forEach((fs, i) => {
      const patch = this._addBox(1.3, 0.35, 1.3, fs.color, fs.x, 0.18, fs.z, false);
      this.interactables.push({
        id: `village_flower_${i}`,
        type: 'village_flower',
        x: fs.x,
        z: fs.z,
        radius: 1.9,
        cooldown: 0,
        mesh: patch,
        label: 'Gather Wildflowers (+12g) [E]'
      });
    });

    this._addTree(-12, -10, 1.0);
    this._addTree(13, 9, 1.1);
  }

  _buildWilds() {
    this._addTree(-10, -8, 1.25);
    this._addTree(11, -9, 1.15);
    this._addTree(-12, 7, 1.05);
    this._addTree(10, 8, 1.2);

    this._addBox(1.5, 3.2, 1.5, 0x475569, -7, 1.6, -5, true, 'circle', 1.0);
    this.interactables.push({
      id: 'wilds_obelisk',
      type: 'obelisk',
      x: -7,
      z: -5,
      radius: 2.6,
      used: false,
      label: 'Attune Ancient Obelisk (+2 ATK) [E]'
    });

    this._addBox(2.0, 1.2, 2.0, 0x0d9488, 7, 0.6, 3, true, 'box', 1.2);
    this.interactables.push({
      id: 'wilds_forage',
      type: 'forage_cache',
      x: 7,
      z: 3,
      radius: 2.5,
      used: false,
      label: 'Search Hidden Cache (+35g & +1 Ration) [E]'
    });
  }

  _buildCavern() {
    const oreSpecs = [
      { x: -8, z: -6, color: 0xe2e8f0, hp: 3, gold: 25 },
      { x: 8, z: -6, color: 0xfacc15, hp: 4, gold: 40 },
      { x: -7, z: 6, color: 0xf43f5e, hp: 5, gold: 65 },
      { x: 7, z: 6, color: 0x38bdf8, hp: 3, gold: 30 }
    ];
    for (const o of oreSpecs) {
      const mesh = this._addBox(1.4, 1.2, 1.4, o.color, o.x, 0.6, o.z, true, 'box', 1.0);
      this.ores.push({ ...o, mesh, broken: false });
    }
  }

  update(dt, elapsed) {
    this.timeOfDay = (this.timeOfDay + dt * 0.015) % 1;
    this.weatherTimer += dt;
    if (this.weatherTimer > 28) {
      this.weatherTimer = 0;
      this.weather = this.weather === 'Clear' ? 'Rain' : 'Clear';
    }
    this.applyLighting();

    const showRain = this.weather === 'Rain' && this.currentRegionId !== 'cavern';
    this.rainGroup.visible = showRain;
    if (showRain) {
      for (const drop of this.rainGroup.children) {
        drop.position.y -= 24 * dt;
        if (drop.position.y < 0) drop.position.y = 14;
      }
    }

    const rainMult = this.weather === 'Rain' ? 1.45 : 1.0;
    for (const p of this.plots) {
      if (p.stage === 1) {
        p.growth += dt * 0.14 * rainMult;
        p.sprout.visible = true;
        p.sprout.scale.setScalar(0.35 + Math.min(1, p.growth) * 0.75);
        if (p.growth >= 1) {
          p.stage = 2;
          p.sprout.scale.setScalar(1.2);
        }
      }
    }

    for (const prop of this.animatedProps) {
      if (prop.kind === 'fire') {
        prop.mesh.position.y = prop.baseY + Math.sin(elapsed * 12) * 0.06;
        prop.mesh.scale.y = 0.9 + Math.cos(elapsed * 15) * 0.18;
      } else if (prop.kind === 'water') {
        prop.mesh.position.y = prop.baseY + Math.sin(elapsed * 4) * 0.03;
      }
    }

    for (const item of this.interactables) {
      if (item.cooldown && item.cooldown > 0) {
        item.cooldown = Math.max(0, item.cooldown - dt);
        if (item.cooldown === 0 && item.mesh) item.mesh.visible = true;
      }
    }
  }

  applyLighting() {
    if (this.currentRegionId === 'cavern') {
      this.hemiLight.intensity = 0.65;
      this.dirLight.intensity = 0.75;
      return;
    }
    const dayFactor = 0.55 + 0.45 * Math.sin(this.timeOfDay * Math.PI * 2);
    const rainFactor = this.weather === 'Rain' ? 0.72 : 1.0;
    this.hemiLight.intensity = dayFactor * rainFactor;
    this.dirLight.intensity = (0.4 + dayFactor * 0.7) * rainFactor;
  }

  getTimeLabel() {
    if (this.currentRegionId === 'cavern') return 'Deep';
    if (this.weather === 'Rain') return 'Rainy';
    if (this.timeOfDay < 0.2) return 'Dawn';
    if (this.timeOfDay < 0.65) return 'Day';
    if (this.timeOfDay < 0.8) return 'Dusk';
    return 'Night';
  }

  findNearestInteractable(x, z) {
    let best = null;
    let bestDist = Infinity;
    for (const item of this.interactables) {
      if (item.used || (item.cooldown && item.cooldown > 0)) continue;
      const d = Math.hypot(x - item.x, z - item.z);
      if (d <= item.radius && d < bestDist) {
        best = item;
        bestDist = d;
      }
    }
    for (const p of this.plots) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d <= 1.8 && d < bestDist) {
        bestDist = d;
        best = {
          type: p.stage === 0 ? 'plant_plot' : (p.stage === 2 ? 'harvest_plot' : 'growing_plot'),
          plot: p,
          label: p.stage === 0 ? 'Plant Crop (E)' : (p.stage === 2 ? 'Harvest Crop (E)' : 'Crop Growing...')
        };
      }
    }
    return best;
  }
}
