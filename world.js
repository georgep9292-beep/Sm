// world.js — Part 1: Regions, Procedural Textures, Terrain & Homestead/Village Builders

export const REGIONS = {
  homestead: {
    id: 'homestead',
    label: 'Homestead Farm',
    bounds: 22,
    groundColor: 0x3f7d2b,
    turfAccent: 0x4b8f33,
    pathColor: 0x8b623d,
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

function makeNoiseTexture(baseHex, speckHex, repeatX = 6, repeatY = 6, seed = 1) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const baseColor = new THREE.Color(baseHex);
  const speckColor = new THREE.Color(speckHex);

  ctx.fillStyle = `#${baseColor.getHexString()}`;
  ctx.fillRect(0, 0, 128, 128);

  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  ctx.fillStyle = `#${speckColor.getHexString()}`;
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(rand() * 128);
    const y = Math.floor(rand() * 128);
    const w = 1 + Math.floor(rand() * 3);
    const h = 1 + Math.floor(rand() * 3);
    ctx.globalAlpha = 0.14 + rand() * 0.22;
    ctx.fillRect(x, y, w, h);
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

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
    this.ambientEntities = [];

    this.timeOfDay = 0.25;
    this.weather = 'Clear';
    this.weatherTimer = 0;

    this.textures = {
      grass: makeNoiseTexture(0x3f7d2b, 0x265418, 12, 12, 101),
      dirt: makeNoiseTexture(0x8b623d, 0x5c3c20, 8, 2, 202),
      stone: makeNoiseTexture(0x64748b, 0x334155, 4, 4, 303),
      barn: makeNoiseTexture(0x991b1b, 0x691010, 3, 2, 404)
    };

    this.rainGroup = new THREE.Group();
    this._initRain();
    this.scene.add(this.rainGroup);
  }

  _initRain() {
    const geo = new THREE.BoxGeometry(0.035, 0.85, 0.035);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.55
    });
    for (let i = 0; i < 160; i++) {
      const drop = new THREE.Mesh(geo, mat);
      drop.position.set(
        (Math.random() - 0.5) * 48,
        Math.random() * 16,
        (Math.random() - 0.5) * 48
      );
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
    this.ambientEntities = [];
    this.physics.clearColliders();

    const reg = this.region;
    this.scene.background = new THREE.Color(reg.skyColor);
    this.scene.fog = new THREE.Fog(reg.fogColor, 26, 72);

    const groundMat = new THREE.MeshLambertMaterial({
      color: reg.groundColor,
      map: regionId === 'homestead' ? this.textures.grass : null
    });
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(reg.bounds * 2 + 18, reg.bounds * 2 + 18),
      groundMat
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);

    this._addTurfPatches(reg);
    this._buildBorderFences(reg.bounds);
    this._buildTravelGates(reg);

    if (regionId === 'homestead') this._buildHomestead();
    else if (regionId === 'village') this._buildVillage();
    else if (regionId === 'wilds') this._buildWilds();
    else if (regionId === 'cavern') this._buildCavern();

    if (this.physics.rebuildSpatialGrid) {
      this.physics.rebuildSpatialGrid();
    }

    if (adventureManager) {
      adventureManager.onRegionEntered(regionId, this);
    }

    this.applyLighting();
    return spawnPos || { x: 0, z: 4 };
  }

  _addBox(w, h, d, color, x, y, z, solid = true, colliderType = 'circle', radius = 0.8, opts = {}) {
    const mat = new THREE.MeshLambertMaterial({
      color,
      map: opts.map || null
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    mesh.castShadow = opts.castShadow !== false && h > 0.12;
    mesh.receiveShadow = opts.receiveShadow !== false;
    this.root.add(mesh);

    if (solid) {
      if (colliderType === 'box') {
        this.physics.addBoxCollider(x, z, w, d, opts.tag || 'box');
      } else {
        this.physics.addCircleCollider(x, z, radius, opts.tag || 'prop');
      }
    }
    return mesh;
  }

  _addCyl(rt, rb, h, segs, color, x, y, z, solid = false, radius = 0.8, opts = {}) {
    const mat = new THREE.MeshLambertMaterial({
      color,
      map: opts.map || null
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow !== false;
    mesh.receiveShadow = opts.receiveShadow !== false;
    this.root.add(mesh);

    if (solid) {
      this.physics.addCircleCollider(x, z, radius, opts.tag || 'cyl');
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
      this._addBox(pw, 0.02, pd, reg.turfAccent, px, 0.01, pz, false, 'circle', 0.5, {
        castShadow: false
      });
    }
  }

  _addGrassTuft(x, z, scale = 1.0) {
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0x2e6f22 });
    const tipMat = new THREE.MeshLambertMaterial({ color: 0x4d9b34 });

    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.12 * scale, 0.44 * scale, 0.12 * scale), mat);
    b1.position.set(0, 0.22 * scale, 0);
    b1.rotation.z = 0.18;

    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.12 * scale, 0.36 * scale, 0.12 * scale), tipMat);
    b2.position.set(0.14 * scale, 0.18 * scale, 0.08 * scale);
    b2.rotation.z = -0.22;

    const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.1 * scale, 0.3 * scale, 0.1 * scale), mat);
    b3.position.set(-0.12 * scale, 0.15 * scale, -0.06 * scale);
    b3.rotation.x = 0.2;

    g.add(b1, b2, b3);
    g.position.set(x, 0, z);
    this.root.add(g);
    this.ambientEntities.push({
      mesh: g,
      kind: 'grass',
      phase: (x * 0.7 + z * 1.1) % (Math.PI * 2)
    });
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
    rootFlare.castShadow = true;
    rootFlare.receiveShadow = true;

    const trunk = new THREE.Mesh(
      new THREE.BoxGeometry(0.56 * scale, 1.8 * scale, 0.56 * scale),
      new THREE.MeshLambertMaterial({ color: barkColor })
    );
    trunk.position.y = 1.05 * scale;
    trunk.castShadow = true;
    trunk.receiveShadow = true;

    const crown1 = new THREE.Mesh(
      new THREE.BoxGeometry(2.4 * scale, 1.05 * scale, 2.4 * scale),
      new THREE.MeshLambertMaterial({ color: leafDark })
    );
    crown1.position.y = 2.2 * scale;
    crown1.castShadow = true;
    crown1.receiveShadow = true;

    const crown2 = new THREE.Mesh(
      new THREE.BoxGeometry(1.8 * scale, 0.95 * scale, 1.8 * scale),
      new THREE.MeshLambertMaterial({ color: leafMid })
    );
    crown2.position.y = 2.95 * scale;
    crown2.castShadow = true;

    const crown3 = new THREE.Mesh(
      new THREE.BoxGeometry(1.05 * scale, 0.7 * scale, 1.05 * scale),
      new THREE.MeshLambertMaterial({ color: leafLight })
    );
    crown3.position.y = 3.55 * scale;
    crown3.castShadow = true;

    g.add(rootFlare, trunk, crown1, crown2, crown3);
    g.position.set(x, 0, z);
    this.root.add(g);
    this.physics.addCircleCollider(x, z, 0.72 * scale, 'tree');
    this.ambientEntities.push({
      mesh: crown2,
      kind: 'canopy',
      phase: (x * 0.4 + z * 0.6) % (Math.PI * 2)
    });
  }

  _addRockCluster(x, z, scale = 1, color = 0x64748b) {
    const g = new THREE.Group();
    const m1 = new THREE.Mesh(
      new THREE.BoxGeometry(1.3 * scale, 0.85 * scale, 1.1 * scale),
      new THREE.MeshLambertMaterial({ color, map: this.textures.stone })
    );
    m1.position.set(0, 0.425 * scale, 0);
    m1.castShadow = true;
    m1.receiveShadow = true;

    const m2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.85 * scale, 0.55 * scale, 0.8 * scale),
      new THREE.MeshLambertMaterial({ color: 0x475569 })
    );
    m2.position.set(0.55 * scale, 0.275 * scale, 0.35 * scale);
    m2.castShadow = true;
    m2.receiveShadow = true;

    g.add(m1, m2);
    g.position.set(x, 0, z);
    this.root.add(g);
    this.physics.addCircleCollider(x, z, 0.85 * scale, 'rock');
  }

  _addHayBale(x, y, z, rotY = 0) {
    const bale = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.72, 0.78),
      new THREE.MeshLambertMaterial({ color: 0xd9a441 })
    );
    bale.position.set(x, y, z);
    bale.rotation.y = rotY;
    bale.castShadow = true;
    bale.receiveShadow = true;
    this.root.add(bale);
  }

  _addScarecrow(x, z) {
    const g = new THREE.Group();
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 2.1, 0.18),
      new THREE.MeshLambertMaterial({ color: 0x6b4423 })
    );
    post.position.y = 1.05;
    post.castShadow = true;

    const arms = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.16, 0.16),
      new THREE.MeshLambertMaterial({ color: 0x6b4423 })
    );
    arms.position.y = 1.45;
    arms.castShadow = true;

    const coat = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.75, 0.38),
      new THREE.MeshLambertMaterial({ color: 0x1e40af })
    );
    coat.position.y = 1.2;
    coat.castShadow = true;

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.46, 0.46),
      new THREE.MeshLambertMaterial({ color: 0xfde68a })
    );
    head.position.y = 1.88;
    head.castShadow = true;

    const brim = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.1, 0.95),
      new THREE.MeshLambertMaterial({ color: 0x78350f })
    );
    brim.position.y = 2.14;
    brim.castShadow = true;

    const hat = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.32, 0.54),
      new THREE.MeshLambertMaterial({ color: 0x78350f })
    );
    hat.position.y = 2.34;
    hat.castShadow = true;

    g.add(post, arms, coat, head, brim, hat);
    g.position.set(x, 0, z);
    this.root.add(g);
    this.physics.addCircleCollider(x, z, 0.4, 'scarecrow');
    this.ambientEntities.push({
      mesh: arms,
      kind: 'scarecrow_arms',
      phase: (x + z) * 0.5
    });
  }

  _addFarmCart(x, z) {
    const g = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0x7c4a21 });
    const dark = new THREE.MeshLambertMaterial({ color: 0x3b2314 });

    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 1.35), wood);
    bed.position.y = 0.62;
    bed.castShadow = true;
    bed.receiveShadow = true;

    const side1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 0.12), wood);
    side1.position.set(0, 0.92, 0.62);
    side1.castShadow = true;

    const side2 = side1.clone();
    side2.position.z = -0.62;

    const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 12), dark);
    w1.rotation.x = Math.PI / 2;
    w1.position.set(-0.6, 0.42, 0.72);
    w1.castShadow = true;

    const w2 = w1.clone();
    w2.position.z = -0.72;

    const w3 = w1.clone();
    w3.position.set(0.6, 0.42, 0.72);

    const w4 = w1.clone();
    w4.position.set(0.6, 0.42, -0.72);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.12), wood);
    handle.position.set(1.4, 0.68, 0);
    handle.castShadow = true;

    g.add(bed, side1, side2, w1, w2, w3, w4, handle);
    g.position.set(x, 0, z);
    g.rotation.y = 0.35;
    this.root.add(g);
    this.physics.addBoxCollider(x, z, 2.1, 1.4, 'cart');
  }

  _buildBorderFences(b) {
    const postMat = new THREE.MeshLambertMaterial({ color: 0x5c3a21 });
    const railMat = new THREE.MeshLambertMaterial({ color: 0x7c4a21 });
    for (let i = -b; i <= b; i += 4) {
      const coords = [
        [i, 0.7, -b],
        [i, 0.7, b],
        [-b, 0.7, i],
        [b, 0.7, i]
      ];
      for (const [x, y, z] of coords) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), postMat);
        post.position.set(x, y, z);
        post.castShadow = true;
        post.receiveShadow = true;
        this.root.add(post);
      }
      if (i < b) {
        const h1 = new THREE.Mesh(new THREE.BoxGeometry(4, 0.14, 0.12), railMat);
        h1.position.set(i + 2, 0.95, -b);
        h1.castShadow = true;

        const h2 = new THREE.Mesh(new THREE.BoxGeometry(4, 0.14, 0.12), railMat);
        h2.position.set(i + 2, 0.95, b);
        h2.castShadow = true;

        const v1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 4), railMat);
        v1.position.set(-b, 0.95, i + 2);
        v1.castShadow = true;

        const v2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 4), railMat);
        v2.position.set(b, 0.95, i + 2);
        v2.castShadow = true;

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
      this._addBox(3.1, 0.08, 3.1, 0x57534e, gs.x, 0.04, gs.z, false, 'circle', 0.5, {
        castShadow: false
      });
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 0.16, 2.5),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      pad.position.set(gs.x, 0.1, gs.z);
      this.root.add(pad);

      const isHoriz = gs.dir === 'east' || gs.dir === 'west';
      const p1x = isHoriz ? gs.x : gs.x - 1.55;
      const p1z = isHoriz ? gs.z - 1.55 : gs.z;
      const p2x = isHoriz ? gs.x : gs.x + 1.55;
      const p2z = isHoriz ? gs.z + 1.55 : gs.z;

      this._addBox(0.55, 2.1, 0.55, 0x57534e, p1x, 1.05, p1z, true, 'circle', 0.4, {
        map: this.textures.stone
      });
      this._addBox(0.55, 2.1, 0.55, 0x57534e, p2x, 1.05, p2z, true, 'circle', 0.4, {
        map: this.textures.stone
      });
      this._addBox(0.75, 0.35, 0.75, 0xd97706, p1x, 2.25, p1z, false);
      this._addBox(0.75, 0.35, 0.75, 0xd97706, p2x, 2.25, p2z, false);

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

    // Surface zones for physics + dirt tracks & darker stepping stones
    this.physics.addSurfaceZone(9, 0, 20, 2.4, 'dirt', 0);
    this.physics.addSurfaceZone(0, -9, 2.4, 20, 'dirt', 0);
    this.physics.addSurfaceZone(-3.5, -3.2, 1.6, 1.5, 'stone', 0);
    this.physics.addSurfaceZone(4.0, -4.0, 1.6, 1.6, 'stone', 0);

    this._addBox(20, 0.05, 2.4, pCol, 9, 0.025, 0, false, 'circle', 0.5, {
      map: this.textures.dirt,
      castShadow: false
    });
    this._addBox(2.4, 0.05, 20, pCol, 0, 0.025, -9, false, 'circle', 0.5, {
      map: this.textures.dirt,
      castShadow: false
    });
    this._addBox(1.3, 0.06, 1.1, 0x6b6560, -3.5, 0.03, -3.2, false, 'circle', 0.5, {
      castShadow: false
    });
    this._addBox(1.2, 0.06, 1.2, 0x6b6560, 4.0, 0.03, -4.0, false, 'circle', 0.5, {
      castShadow: false
    });

    // Farmhouse with stone foundation, porch, chimney & windows
    this._addBox(5.2, 0.3, 4.2, 0x64748b, -8.5, 0.15, -7, false, 'circle', 0.5, {
      map: this.textures.stone
    });
    this._addBox(4.8, 2.5, 3.8, 0xfef3c7, -8.5, 1.55, -7, true, 'box', 1.9, {
      tag: 'farmhouse'
    });
    this._addBox(4.8, 0.18, 1.15, 0x92400e, -8.5, 0.25, -4.65, false);
    this._addBox(0.18, 1.95, 0.18, 0x78350f, -10.6, 1.25, -4.2, false);
    this._addBox(0.18, 1.95, 0.18, 0x78350f, -6.4, 1.25, -4.2, false);
    this._addBox(0.9, 1.5, 0.18, 0x78350f, -8.5, 1.05, -5.05, false);
    this._addBox(0.8, 0.78, 0.16, 0x38bdf8, -9.9, 1.65, -5.06, false);
    this._addBox(0.8, 0.78, 0.16, 0x38bdf8, -7.1, 1.65, -5.06, false);
    this._addBox(0.75, 1.6, 0.75, 0x7f1d1d, -6.9, 3.9, -7.8, false);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(4.1, 2.1, 4),
      new THREE.MeshLambertMaterial({ color: 0x9a3412 })
    );
    roof.position.set(-8.5, 3.85, -7);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    this.root.add(roof);

    // Red Barn & Cylindrical Silo
    this._addBox(5.6, 3.1, 4.2, 0x991b1b, 10.5, 1.55, -8.5, true, 'box', 2.8, {
      map: this.textures.barn,
      tag: 'barn'
    });
    this._addBox(5.9, 0.45, 4.5, 0x451a03, 10.5, 3.25, -8.5, false);

    const barnRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.3, 1.5, 4),
      new THREE.MeshLambertMaterial({ color: 0x451a03 })
    );
    barnRoof.rotation.y = Math.PI / 4;
    barnRoof.position.set(10.5, 4.1, -8.5);
    barnRoof.castShadow = true;
    this.root.add(barnRoof);

    this._addBox(1.9, 2.1, 0.15, 0x7f1d1d, 10.5, 1.05, -6.35, false);
    this._addBox(2.05, 0.14, 0.2, 0xf8fafc, 10.5, 2.05, -6.32, false);
    this._addBox(0.14, 2.05, 0.2, 0xf8fafc, 9.55, 1.05, -6.32, false);
    this._addBox(0.14, 2.05, 0.2, 0xf8fafc, 11.45, 1.05, -6.32, false);

    this._addCyl(1.15, 1.15, 5.2, 16, 0x94a3b8, 14.7, 2.6, -8.5, true, 1.25, {
      map: this.textures.stone,
      tag: 'silo'
    });
    this._addCyl(1.22, 1.22, 0.18, 16, 0x475569, 14.7, 1.8, -8.5, false);
    this._addCyl(1.22, 1.22, 0.18, 16, 0x475569, 14.7, 3.5, -8.5, false);

    const siloCap = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0x64748b })
    );
    siloCap.position.set(14.7, 5.2, -8.5);
    siloCap.castShadow = true;
    this.root.add(siloCap);

    // Hay bales & wooden barrels
    this._addHayBale(6.4, 0.36, -6.8, 0.1);
    this._addHayBale(7.7, 0.36, -6.7, -0.1);
    this._addHayBale(7.05, 1.08, -6.75, 0.2);
    this._addCyl(0.36, 0.36, 0.85, 10, 0x78350f, -5.7, 0.425, -5.8, true, 0.42);
    this._addCyl(0.36, 0.36, 0.85, 10, 0x92400e, -4.9, 0.425, -6.1, true, 0.42);

    // Campfire ring & flame
    this._addBox(1.5, 0.22, 1.5, 0x57534e, -4.5, 0.11, -3.2, false, 'circle', 0.5, {
      map: this.textures.stone
    });
    const fireCore = this._addBox(0.7, 0.68, 0.7, 0xf97316, -4.5, 0.45, -3.2, true, 'circle', 0.85);
    this.animatedProps.push({ mesh: fireCore, kind: 'fire', baseY: 0.45 });
    this.interactables.push({
      id: 'homestead_fire',
      type: 'campfire',
      x: -4.5,
      z: -3.2,
      radius: 2.4,
      label: 'Rest by Campfire (+25 HP & Extract Loot) [E]'
    });

    // Stone well
    this._addBox(1.8, 1.0, 1.8, 0x64748b, 4.8, 0.5, -4.2, true, 'circle', 1.1, {
      map: this.textures.stone
    });
    this._addBox(1.4, 0.15, 1.4, 0x0284c7, 4.8, 0.95, -4.2, false);
    this._addBox(0.18, 1.3, 0.18, 0x78350f, 4.05, 1.55, -4.2, false);
    this._addBox(0.18, 1.3, 0.18, 0x78350f, 5.55, 1.55, -4.2, false);
    this._addBox(2.0, 0.2, 1.9, 0x7c2d12, 4.8, 2.25, -4.2, false);
    this.interactables.push({
      id: 'homestead_well',
      type: 'well',
      x: 4.8,
      z: -4.2,
      radius: 2.4,
      label: 'Draw Fresh Water (+15g) [E]'
    });

    // Fenced plowed crop field with 8 plots
    this._addBox(9.8, 0.08, 6.0, 0x5c3a21, -2.0, 0.04, 4.6, false, 'circle', 0.5, {
      map: this.textures.dirt
    });
    this._addBox(10.0, 0.35, 0.16, 0x7c4a21, -2.0, 0.18, 1.55, false);
    this._addBox(10.0, 0.35, 0.16, 0x7c4a21, -2.0, 0.18, 7.65, false);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const px = -5.15 + c * 2.1;
        const pz = 3.5 + r * 2.2;
        const soil = this._addBox(1.72, 0.22, 1.58, 0x452715, px, 0.13, pz, false, 'circle', 0.5, {
          castShadow: false
        });
        const sprout = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 0.85, 0.75),
          new THREE.MeshLambertMaterial({ color: 0x4ade80 })
        );
        sprout.position.set(px, 0.58, pz);
        sprout.visible = false;
        sprout.castShadow = true;
        this.root.add(sprout);
        this.plots.push({ x: px, z: pz, stage: 0, growth: 0, soil, sprout });
      }
    }
    this._addScarecrow(-8.2, 4.6);

    // Farm cart & animal pen
    this._addFarmCart(6.8, 3.8);
    this._addBox(5.2, 0.4, 0.14, 0x7c4a21, 10.5, 0.2, 3.0, false);
    this._addBox(5.2, 0.4, 0.14, 0x7c4a21, 10.5, 0.2, 7.8, false);
    this._addBox(0.14, 0.4, 4.8, 0x7c4a21, 13.1, 0.2, 5.4, false);
    this._addHayBale(11.4, 0.36, 6.6, 0.4);

    for (const [gx, gz] of [
      [-13, -1], [-11, 8], [3, 9], [8, 9], [14, -2], [-2, -11], [6, -12], [15, 3]
    ]) {
      this._addGrassTuft(gx, gz, 1.0);
    }

    for (const [tx, tz, sc, warm] of [
      [-15, -12, 1.18, true],
      [-15, 11, 1.1, false],
      [15, 12, 1.2, true]
    ]) {
      this._addTree(tx, tz, sc, warm);
    }
    // world.js — Part 2: Village, Wilds, Cavern, Weather/Time, Ambient Motion & Queries

  _buildVillage() {
    const pCol = this.region.pathColor;

    this.physics.addSurfaceZone(0, 0, 34, 3.2, 'stone', 0);
    this.physics.addSurfaceZone(0, 3.5, 8.5, 6.5, 'stone', 0);

    this._addBox(34, 0.07, 3.2, pCol, 0, 0.035, 0, false, 'circle', 0.5, {
      map: this.textures.stone,
      castShadow: false
    });
    this._addBox(8.5, 0.06, 6.5, 0xcbd5e1, 0, 0.03, 3.5, false, 'circle', 0.5, {
      castShadow: false
    });

    // Central fountain with animated water
    this._addBox(2.9, 0.72, 2.9, 0x64748b, 0, 0.36, 3.5, true, 'box', 1.45, {
      map: this.textures.stone,
      tag: 'fountain'
    });
    const water = this._addBox(2.2, 0.16, 2.2, 0x38bdf8, 0, 0.74, 3.5, false, 'circle', 0.5, {
      castShadow: false
    });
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
      {
        x: -6,
        z: -5,
        color: 0x16a34a,
        awning: 0x4ade80,
        type: 'village_stall',
        label: 'Market Stall (+20g & +1 Ration) [E]'
      },
      {
        x: 2,
        z: -5,
        color: 0x2563eb,
        awning: 0x60a5fa,
        type: 'bulletin_board',
        label: 'Bulletin Board (Cycle Expedition) [E]'
      },
      {
        x: 10,
        z: -5,
        color: 0xd97706,
        awning: 0xfbbf24,
        type: 'village_stall',
        label: 'Supply Crate (+1 Ration) [E]'
      }
    ];
    for (const s of stalls) {
      this._addBox(3.3, 1.95, 2.0, s.color, s.x, 0.975, s.z, true, 'box', 1.65, {
        tag: 'stall'
      });
      this._addBox(3.55, 0.24, 2.35, s.awning, s.x, 2.08, s.z + 0.1, false);
      this._addBox(0.65, 0.4, 0.55, 0xfef08a, s.x - 0.8, 1.15, s.z + 0.75, false);
      this._addBox(0.65, 0.4, 0.55, 0xf87171, s.x + 0.8, 1.15, s.z + 0.75, false);
      this.interactables.push({
        id: `stall_${s.x}`,
        type: s.type,
        x: s.x,
        z: s.z + 1.55,
        radius: 2.5,
        label: s.label
      });
    }

    // Benches, crates, lamp posts & regrowing flower beds
    this._addBox(2.1, 0.55, 0.72, 0x78350f, -4.5, 0.28, 3.5, true, 'box', 1.05);
    this._addBox(2.1, 0.55, 0.72, 0x78350f, 4.5, 0.28, 3.5, true, 'box', 1.05);
    this._addBox(0.95, 0.95, 0.95, 0x92400e, 12.2, 0.475, -3.5, true, 'circle', 0.68);
    this._addBox(0.82, 0.72, 0.82, 0xa16207, 13.3, 0.36, -3.2, true, 'circle', 0.62);

    for (const [lx, lz] of [
      [-8, -1.8],
      [0, -1.8],
      [8, -1.8],
      [-3, 6.5],
      [3, 6.5]
    ]) {
      this._addBox(0.22, 2.45, 0.22, 0x334155, lx, 1.225, lz, true, 'circle', 0.32);
      this._addBox(0.56, 0.14, 0.56, 0x475569, lx, 2.75, lz, false);
      const lantern = this._addBox(0.46, 0.46, 0.46, 0xfef08a, lx, 2.5, lz, false);
      this.animatedProps.push({ mesh: lantern, kind: 'lantern', baseY: 2.5 });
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

    for (const [gx, gz] of [
      [-13, 3],
      [11, -9],
      [-9, 10],
      [10, 8]
    ]) {
      this._addGrassTuft(gx, gz, 0.95);
    }

    this._addTree(-12, -10, 1.05, true);
    this._addTree(13, 9, 1.1, false);
  }

  _buildWilds() {
    this.physics.addSurfaceZone(0, 0, 2.2, 26, 'dirt', 0);
    this._addBox(2.2, 0.06, 26, this.region.pathColor, 0, 0.03, 0, false, 'circle', 0.5, {
      map: this.textures.dirt,
      castShadow: false
    });

    this._addTree(-10, -8, 1.25, false);
    this._addTree(11, -9, 1.15, true);
    this._addTree(-12, 7, 1.1, true);
    this._addTree(10, 8, 1.2, false);

    this._addRockCluster(-13, -1, 1.15);
    this._addRockCluster(12.5, -2, 1.0);
    this._addRockCluster(-4, 11, 0.95);

    // Ancient rune obelisk with animated core
    this._addBox(2.1, 0.35, 2.1, 0x57534e, -7, 0.175, -5, false, 'circle', 0.5, {
      map: this.textures.stone
    });
    this._addBox(1.5, 3.1, 1.5, 0x475569, -7, 1.7, -5, true, 'circle', 1.05, {
      map: this.textures.stone,
      tag: 'obelisk'
    });
    const core = this._addBox(0.55, 1.1, 1.62, 0x38bdf8, -7, 1.8, -5, false);
    this.animatedProps.push({ mesh: core, kind: 'crystal', baseY: 1.8 });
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
    this._addBox(2.0, 1.15, 2.0, 0x0d9488, 7, 0.575, 3, true, 'box', 1.2, {
      tag: 'cache'
    });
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

    for (const [gx, gz] of [
      [-6, 6],
      [6, -6],
      [-14, 12],
      [14, -12],
      [4, 13]
    ]) {
      this._addGrassTuft(gx, gz, 1.2);
    }
  }

  _buildCavern() {
    this.physics.addSurfaceZone(0, 0, 44, 44, 'stone', 0);

    for (const [cx, cz, sc] of [
      [-12, -10, 1.3],
      [12, -10, 1.25],
      [-12, 10, 1.2],
      [12, 10, 1.35],
      [0, -12, 1.4]
    ]) {
      this._addRockCluster(cx, cz, sc, 0x334155);
    }

    // Glowing cavern crystal spires
    const crystalSpecs = [
      { x: -10, z: 0, color: 0x38bdf8, h: 2.2 },
      { x: 10, z: 0, color: 0xc084fc, h: 2.5 },
      { x: 0, z: 11, color: 0x34d399, h: 2.0 }
    ];
    for (const cr of crystalSpecs) {
      const spire = this._addCyl(0.18, 0.65, cr.h, 6, cr.color, cr.x, cr.h * 0.5, cr.z, true, 0.65, {
        tag: 'crystal'
      });
      this.animatedProps.push({ mesh: spire, kind: 'crystal', baseY: cr.h * 0.5 });
    }

    const oreSpecs = [
      { x: -8, z: -6, color: 0xe2e8f0, hp: 3, gold: 25 },
      { x: 8, z: -6, color: 0xfacc15, hp: 4, gold: 40 },
      { x: -7, z: 6, color: 0xf43f5e, hp: 5, gold: 65 },
      { x: 7, z: 6, color: 0x38bdf8, hp: 3, gold: 30 }
    ];
    for (const o of oreSpecs) {
      this._addBox(1.65, 0.25, 1.65, 0x475569, o.x, 0.125, o.z, false, 'circle', 0.5, {
        map: this.textures.stone
      });
      const mesh = this._addBox(1.4, 1.25, 1.4, o.color, o.x, 0.72, o.z, true, 'box', 1.0, {
        tag: 'ore'
      });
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
        if (drop.position.y < 0) drop.position.y = 16;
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
      } else if (prop.kind === 'crystal') {
        prop.mesh.position.y = prop.baseY + Math.sin(elapsed * 2.4 + prop.mesh.position.x) * 0.06;
        prop.mesh.rotation.y = elapsed * 0.45;
      } else if (prop.kind === 'lantern') {
        prop.mesh.position.y = prop.baseY + Math.sin(elapsed * 2.0 + prop.mesh.position.z) * 0.025;
      }
    }

    for (const amb of this.ambientEntities) {
      if (amb.kind === 'grass') {
        amb.mesh.rotation.z = Math.sin(elapsed * 2.6 + amb.phase) * 0.07;
      } else if (amb.kind === 'canopy') {
        amb.mesh.rotation.z = Math.sin(elapsed * 1.3 + amb.phase) * 0.02;
      } else if (amb.kind === 'scarecrow_arms') {
        amb.mesh.rotation.z = Math.sin(elapsed * 1.9 + amb.phase) * 0.05;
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
    this._addRockCluster(-13.5, 2.5, 0.9);
  }
