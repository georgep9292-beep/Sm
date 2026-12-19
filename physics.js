// physics.js — Part 1: Spatial Grid, Surface Zones, Sub-Stepped Motion & Collisions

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

    // Sub-step motion so fast dashes or knockbacks never tunnel past obstacles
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
}
// physics.js — Part 2: Hit-Stop, Trauma Camera Rig & Pooled Particle System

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
