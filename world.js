// world.js — Detailed Multi-Region World, Village Props & Weather System for Crop & Clash

export const REGIONS = {
  homestead: {
    id: 'homestead',
    label: 'Homestead Farm',
    bounds: 22,
    groundColor: 0x3b8728,
    turfAccent: 0x4ea135,
    pathColor: 0x9c663b,
    skyColor: 0x7dd3fc,
    fogColor: 0x7dd3fc,
    neighbors: { east: 'village', north: 'wilds' }
  },
  village: {
    id: 'village',
    label: 'Whispering Village',
    bounds: 22,
    groundColor: 0x5d6e37,
    turfAccent: 0x6f8242,
    pathColor: 0x9ca3af,
    skyColor: 0x93c5fd,
    fogColor: 0x93c5fd,
    neighbors: { west: 'homestead' }
  },
  wilds: {
    id: 'wilds',
    label: 'Sunlit Wilds & Ruins',
    bounds: 24,
    groundColor: 0x2c7530,
    turfAccent: 0x3c913e,
    pathColor: 0x78684a,
    skyColor: 0x67e8f9,
    fogColor: 0x67e8f9,
    neighbors: { south: 'homestead', north: 'cavern' }
  },
  cavern: {
    id: 'cavern',
    label: 'Echoing Cavern',
    bounds: 22,
    groundColor: 0x1b2536,
    turfAccent: 0x27354d,
    pathColor: 0x334155,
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
    const geo = new THREE.BoxGeometry(0.035, 0.85, 0.035);
    const mat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 });
    for (let i = 0; i < 140; i++) {
      const drop = new THREE.Mesh(geo, mat);
      drop.position.set((Math.random() - 0.5) * 46, Math.random() * 15, (Math.random() - 0.5) * 46);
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
    this.scene.fog = new THREE.Fog(reg.fogColor, 26, 70);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(reg.bounds * 2 + 16, reg.bounds * 2 + 16),
      new THREE.MeshLambertMaterial({ color: reg.groundColor })
    );
    ground.rotation.x = -Math.PI / 2;
    this.root.add(ground);

    this._addTurfPatches(reg);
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

  _addTurfPatches(reg) {
    const patchSpots = [
      [-12, -8, 4.5, 3.2],
      [11, -7, 5.0, 3.5],
      [-9, 10, 4.2, 3.8],
      [12, 10, 4.8, 3.0],
      [0, -13, 5.5, 2.8]
    ];
    for (const [px, pz, pw, pd] of patchSpots) {
      this._addBox(pw, 0.025, pd, reg.turfAccent, px, 0.012, pz, false);
    }
  }

  _addTree(x, z, scale = 1, warmLeaves = false) {
    const g = new THREE.Group();
    const barkColor = 0x5c3a21;
    const leafDark = warmLeaves ? 0x2d6a2e : 0x15803d;
    const leafMid = warmLeaves ? 0x4d8b31 : 0x16a34a;
    const leafLight = warmLeaves ? 0x7cb342 : 0x4ade80;

    const rootFlare = new THREE.Mesh(
      new THREE.BoxGeometry(0.85 * scale, 0.35 * scale, 0.85 * scale),
      new THREE.MeshLambertMaterial({ color: barkColor })
    );
    rootFlare.position.y = 0.175 * scale;

    const trunk = new THREE.Mesh(
      new THREE.BoxGeometry(0.56 * scale, 1.8 * scale, 0.56 * scale),
      new THREE.MeshLambertMaterial({ color: barkColor })
    );
    trunk.position.y = 1.05 * scale;

    const crown1 = new THREE.Mesh(
      new THREE.BoxGeometry(2.4 * scale, 1.05 * scale, 2.4 * scale),
      new THREE.MeshLambertMaterial({ color: leafDark })
    );
    crown1.position.y = 2.2 * scale;

    const crown2 = new THREE.Mesh(
      new THREE.BoxGeometry(1.8 * scale, 0.95 * scale, 1.8 * scale),
      new THREE.MeshLambertMaterial({ color: leafMid })
    );
    crown2.position.y = 2.95 * scale;

    const crown3 = new THREE.Mesh(
      new THREE.BoxGeometry(1.05 * scale, 0.7 * scale, 1.05 * scale),
      new THREE.MeshLambertMaterial({ color: leafLight })
    );
    crown3.position.y = 3.55 * scale;

    g.add(rootFlare, trunk, crown1, crown2, crown3);
    g.position.set(x, 0, z);
    this.root.add(g);
    this.physics.addCircleCollider(x, z, 0.72 * scale);
  }

  _addRockCluster(x, z, scale = 1, color = 0x64748b) {
    const g = new THREE.Group();
    const m1 = new THREE.Mesh(
      new THREE.BoxGeometry(1.3 * scale, 0.85 * scale, 1.1 * scale),
      new THREE.MeshLambertMaterial({ color })
    );
    m1.position.set(0, 0.425 * scale, 0);
    const m2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.85 * scale, 0.55 * scale, 0.8 * scale),
      new THREE.MeshLambertMaterial({ color: 0x475569 })
    );
    m2.position.set(0.55 * scale, 0.275 * scale, 0.35 * scale);
    g.add(m1, m2);
    g.position.set(x, 0, z);
    this.root.add(g);
    this.physics.addCircleCollider(x, z, 0.85 * scale);
  }

  _buildBorderFences(b) {
    const postMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const railMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    for (let i = -b; i <= b; i += 4) {
      const coords = [
        [i, 0.7, -b],
        [i, 0.7, b],
        [-b, 0.7, i],
        [b, 0.7, i]
      ];
      for (const [x, y, z] of coords) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.4, 0.42), postMat);
        post.position.set(x, y, z);
        this.root.add(post);
      }
      if (i < b) {
        const h1 = new THREE.Mesh(new THREE.BoxGeometry(4, 0.16, 0.14), railMat);
        h1.position.set(i + 2, 0.95, -b);
        const h2 = new THREE.Mesh(new THREE.BoxGeometry(4, 0.16, 0.14), railMat);
        h2.position.set(i + 2, 0.95, b);
        const v1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 4), railMat);
        v1.position.set(-b, 0.95, i + 2);
        const v2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 4), railMat);
        v2.position.set(b, 0.95, i + 2);
        this.root.add(h1, h2, v1, v2);
      }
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
      this._addBox(3.1, 0.08, 3.1, 0x78716c, gs.x, 0.04, gs.z, false);
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 0.16, 2.5),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      pad.position.set(gs.x, 0.1, gs.z);
      this.root.add(pad);

      // Stone gate pillars
      const isHoriz = gs.dir === 'east' || gs.dir === 'west';
      const p1x = isHoriz ? gs.x : gs.x - 1.55;
      const p1z = isHoriz ? gs.z - 1.55 : gs.z;
      const p2x = isHoriz ? gs.x : gs.x + 1.55;
      const p2z = isHoriz ? gs.z + 1.55 : gs.z;
      this._addBox(0.55, 2.1, 0.55, 0x57534e, p1x, 1.05, p1z, true, 'circle', 0.4);
      this._addBox(0.55, 2.1, 0.55, 0x57534e, p2x, 1.05, p2z, true, 'circle', 0.4);
      this._addBox(0.75, 0.35, 0.75, 0xfbbf24, p1x, 2.25, p1z, false);
      this._addBox(0.75, 0.35, 0.75, 0xfbbf24, p2x, 2.25, p2z, false);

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
    const pCol = this.region.pathColor;
    // Dirt paths & stone stepping trim
    this._addBox(18, 0.06, 2.3, pCol, 9, 0.03, 0, false);
    this._addBox(2.3, 0.06, 18, pCol, 0, 0.03, -9, false);
    this._addBox(1.5, 0.08, 1.5, 0xa8a29e, -3.5, 0.04, -3.2, false);
    this._addBox(1.5, 0.08, 1.5, 0xa8a29e, 4.2, 0.04, -4.0, false);

    // Farmhouse with foundation, porch step, windows & pitched roof
    this._addBox(5.2, 0.28, 4.2, 0x78716c, -8, 0.14, -6, false);
    this._addBox(4.8, 2.5, 3.8, 0xfef3c7, -8, 1.5, -6, true, 'box', 1.9);
    this._addBox(0.9, 1.5, 0.18, 0x78350f, -8, 1.0, -4.05, false);
    this._addBox(0.8, 0.8, 0.16, 0x38bdf8, -9.4, 1.65, -4.06, false);
    this._addBox(0.8, 0.8, 0.16, 0x38bdf8, -6.6, 1.65, -4.06, false);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.0, 2.0, 4), new THREE.MeshLambertMaterial({ color: 0x9a3412 }));
    roof.position.set(-8, 3.75, -6);
    roof.rotation.y = Math.PI / 4;
    this.root.add(roof);

    // Campfire ring & animated flame
    this._addBox(1.5, 0.25, 1.5, 0x57534e, -4.5, 0.125, -3.5, false);
    const fireCore = this._addBox(0.7, 0.68, 0.7, 0xf97316, -4.5, 0.45, -3.5, true, 'circle', 0.85);
    this.animatedProps.push({ mesh: fireCore, kind: 'fire', baseY: 0.45 });
    this.interactables.push({
      id: 'homestead_fire',
      type: 'campfire',
      x: -4.5,
      z: -3.5,
      radius: 2.4,
      label: 'Rest by Campfire (+25 HP & Extract Loot) [E]'
    });

    // Stone well with roof posts
    this._addBox(1.8, 1.0, 1.8, 0x64748b, 5.5, 0.5, -4.5, true, 'circle', 1.1);
    this._addBox(1.4, 0.15, 1.4, 0x0284c7, 5.5, 0.95, -4.5, false);
    this._addBox(0.18, 1.3, 0.18, 0x78350f, 4.75, 1.55, -4.5, false);
    this._addBox(0.18, 1.3, 0.18, 0x78350f, 6.25, 1.55, -4.5, false);
    this._addBox(2.0, 0.2, 1.9, 0x9a3412, 5.5, 2.25, -4.5, false);
    this.interactables.push({
      id: 'homestead_well',
      type: 'well',
      x: 5.5,
      z: -4.5,
      radius: 2.4,
      label: 'Draw Fresh Water (+15g) [E]'
    });

    // Farm garden border & 8 crop plots
    this._addBox(9.2, 0.35, 0.16, 0x92400e, -1.05, 0.18, 1.25, false);
    this._addBox(9.2, 0.35, 0.16, 0x92400e, -1.05, 0.18, 5.95, false);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const px = -4.2 + c * 2.1;
        const pz = 2.5 + r * 2.2;
        const soil = this._addBox(1.65, 0.24, 1.65, 0x7c4a21, px, 0.12, pz, false);
        const sprout = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 0.75), new THREE.MeshLambertMaterial({ color: 0x4ade80 }));
        sprout.position.set(px, 0.58, pz);
        sprout.visible = false;
        this.root.add(sprout);
        this.plots.push({ x: px, z: pz, stage: 0, growth: 0, soil, sprout });
      }
    }

    for (const [tx, tz, sc, warm] of [
      [-14, -12, 1.15, true],
      [14, -12, 1.1, false],
      [-15, 11, 1.05, false],
      [14, 12, 1.2, true]
    ]) {
      this._addTree(tx, tz, sc, warm);
    }
    this._addRockCluster(-12.5, 2.5, 0.9);
  }

  _buildVillage() {
    const pCol = this.region.pathColor;
    // Main cobblestone road & plaza apron
    this._addBox(34, 0.07, 3.2, pCol, 0, 0.035, 0, false);
    this._addBox(8.5, 0.06, 6.5, 0xcbd5e1, 0, 0.03, 3.5, false);

    // Central fountain with basin, water & tiered spout
    this._addBox(2.9, 0.72, 2.9, 0x64748b, 0, 0.36, 3.5, true, 'box', 1.45);
    const water = this._addBox(2.2, 0.16, 2.2, 0x38bdf8, 0, 0.74, 3.5, false);
    this._addBox(0.65, 1.45, 0.65, 0x94a3b8, 0, 1.15, 3.5, false);
    this._addBox(1.2, 0.18, 1.2, 0x94a3b8, 0, 1.55, 3.5, false);
    this.animatedProps.push({ mesh: water, kind: 'water', baseY: 0.74 });
    this.interactables.push({
      id: 'village_fountain',
      type: 'village_fountain',
      x: 0,
      z: 5.3,
      radius: 2.3,
      label: 'Toss Coin in Fountain (+15 HP & +5g) [E]'
    });

    // Market stalls with awnings & goods
    const stalls = [
      { x: -6, z: -5, color: 0x16a34a, awning: 0x4ade80, label: 'Market Stall (+20g & +1 Ration) [E]' },
      { x: 2, z: -5, color: 0x2563eb, awning: 0x60a5fa, label: 'Bulletin Board (Cycle Expedition) [E]' },
      { x: 10, z: -5, color: 0xd97706, awning: 0xfbbf24, label: 'Supply Crate (+1 Ration) [E]' }
    ];
    for (const s of stalls) {
      this._addBox(3.3, 1.95, 2.0, s.color, s.x, 0.975, s.z, true, 'box', 1.65);
      this._addBox(3.55, 0.24, 2.35, s.awning, s.x, 2.08, s.z + 0.1, false);
      this._addBox(0.65, 0.4, 0.55, 0xfef08a, s.x - 0.8, 1.15, s.z + 0.75, false);
      this._addBox(0.65, 0.4, 0.55, 0xf87171, s.x + 0.8, 1.15, s.z + 0.75, false);
      this.interactables.push({
        id: `stall_${s.x}`,
        type: s.x === 2 ? 'bulletin_board' : 'village_stall',
        x: s.x,
        z: s.z + 1.55,
        radius: 2.5,
        label: s.label
      });
    }

    // Wooden benches, cargo crates, lamp posts & regrowing flower beds
    this._addBox(2.1, 0.55, 0.72, 0x78350f, -4.5, 0.28, 3.5, true, 'box', 1.05);
    this._addBox(2.1, 0.55, 0.72, 0x78350f, 4.5, 0.28, 3.5, true, 'box', 1.05);
    this._addBox(0.95, 0.95, 0.95, 0x92400e, 12.2, 0.475, -3.5, true, 'circle', 0.68);
    this._addBox(0.82, 0.72, 0.82, 0xa16207, 13.3, 0.36, -3.2, true, 'circle', 0.62);

    for (const [lx, lz] of [[-8, -1.8], [0, -1.8], [8, -1.8], [-3, 6.5], [3, 6.5]]) {
      this._addBox(0.22, 2.45, 0.22, 0x334155, lx, 1.225, lz, true, 'circle', 0.32);
      this._addBox(0.56, 0.14, 0.56, 0x475569, lx, 2.75, lz, false);
      this._addBox(0.46, 0.46, 0.46, 0xfef08a, lx, 2.5, lz, false);
    }

    const flowerSpots = [
      { x: -8, z: 4.5, color: 0xf43f5e },
      { x: 8, z: 4.5, color: 0xfacc15 },
      { x: -11, z: -4, color: 0xc084fc }
    ];
    flowerSpots.forEach((fs, i) => {
      this._addBox(1.5, 0.14, 1.5, 0x78350f, fs.x, 0.07, fs.z, false);
      const patch = this._addBox(1.25, 0.36, 1.25, fs.color, fs.x, 0.22, fs.z, false);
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

    this._addTree(-12, -10, 1.05, true);
    this._addTree(13, 9, 1.1, false);
  }

  _buildWilds() {
    this._addBox(2.2, 0.06, 26, this.region.pathColor, 0, 0.03, 0, false);

    this._addTree(-10, -8, 1.25, false);
    this._addTree(11, -9, 1.15, true);
    this._addTree(-12, 7, 1.1, true);
    this._addTree(10, 8, 1.2, false);

    this._addRockCluster(-13, -1, 1.15);
    this._addRockCluster(12.5, -2, 1.0);
    this._addRockCluster(-4, 11, 0.95);

    // Ancient rune obelisk with base & glowing core
    this._addBox(2.1, 0.35, 2.1, 0x57534e, -7, 0.175, -5, false);
    this._addBox(1.5, 3.1, 1.5, 0x475569, -7, 1.7, -5, true, 'circle', 1.05);
    this._addBox(0.55, 1.1, 1.62, 0x38bdf8, -7, 1.8, -5, false);
    this.interactables.push({
      id: 'wilds_obelisk',
      type: 'obelisk',
      x: -7,
      z: -5,
      radius: 2.6,
      used: false,
      label: 'Attune Ancient Obelisk (+2 ATK) [E]'
    });

    // Hidden supply cache
    this._addBox(2.0, 1.15, 2.0, 0x0d9488, 7, 0.575, 3, true, 'box', 1.2);
    this._addBox(2.15, 0.2, 2.15, 0xf59e0b, 7, 1.2, 3, false);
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
    // Cavern rock formations & glowing crystal clusters
    for (const [cx, cz, sc] of [
      [-12, -10, 1.3],
      [12, -10, 1.25],
      [-12, 10, 1.2],
      [12, 10, 1.35],
      [0, -12, 1.4]
    ]) {
      this._addRockCluster(cx, cz, sc, 0x334155);
    }

    const oreSpecs = [
      { x: -8, z: -6, color: 0xe2e8f0, hp: 3, gold: 25 },
      { x: 8, z: -6, color: 0xfacc15, hp: 4, gold: 40 },
      { x: -7, z: 6, color: 0xf43f5e, hp: 5, gold: 65 },
      { x: 7, z: 6, color: 0x38bdf8, hp: 3, gold: 30 }
    ];
    for (const o of oreSpecs) {
      this._addBox(1.65, 0.25, 1.65, 0x475569, o.x, 0.125, o.z, false);
      const mesh = this._addBox(1.4, 1.25, 1.4, o.color, o.x, 0.72, o.z, true, 'box', 1.0);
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
        if (drop.position.y < 0) drop.position.y = 15;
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
