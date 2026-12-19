// physics.js — Physics, Collision, Particles & Camera Rig for Crop & Clash

export class PhysicsWorld {
  constructor() {
    this.gravity = 26;
    this.colliders = []; // { x, z, r } circle colliders or { x, z, hw, hd } box colliders
    this.particles = [];
    this.shakeTime = 0;
    this.shakePower = 0;
  }

  clearColliders() {
    this.colliders = [];
  }

  addCircleCollider(x, z, r) {
    this.colliders.push({ kind: 'circle', x, z, r });
  }

  addBoxCollider(x, z, width, depth) {
    this.colliders.push({ kind: 'box', x, z, hw: width / 2, hd: depth / 2 });
  }

  addShake(power = 0.25, duration = 0.16) {
    this.shakePower = Math.max(this.shakePower, power);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  /**
   * Moves an entity with smooth acceleration, exponential damping,
   * boundary clamping, and sliding collision resolution.
   */
  stepBody(body, inputX, inputZ, dt, options = {}) {
    const accel = options.accel ?? 44;
    const damping = options.damping ?? 0.0025;
    const maxSpeed = options.maxSpeed ?? 9.5;
    const radius = options.radius ?? 0.55;
    const bounds = options.bounds ?? 22;

    if (body.dashTimer > 0) {
      body.dashTimer = Math.max(0, body.dashTimer - dt);
    } else if (inputX !== 0 || inputZ !== 0) {
      const len = Math.hypot(inputX, inputZ) || 1;
      const nx = inputX / len;
      const nz = inputZ / len;
      body.dirX = nx;
      body.dirZ = nz;
      body.vx += nx * accel * dt;
      body.vz += nz * accel * dt;
    }

    // Exponential damping feels consistent across 30Hz, 60Hz, and 120Hz screens
    const drag = Math.pow(damping, dt);
    body.vx *= body.dashTimer > 0 ? Math.pow(0.22, dt) : drag;
    body.vz *= body.dashTimer > 0 ? Math.pow(0.22, dt) : drag;

    // Clamp non-dash speed
    if (body.dashTimer <= 0) {
      const sp = Math.hypot(body.vx, body.vz);
      if (sp > maxSpeed) {
        body.vx = (body.vx / sp) * maxSpeed;
        body.vz = (body.vz / sp) * maxSpeed;
      }
    }

    body.x += body.vx * dt;
    body.z += body.vz * dt;

    // Vertical hop/bob physics if supported
    if (typeof body.y === 'number') {
      body.vy = (body.vy || 0) - this.gravity * dt;
      body.y += body.vy * dt;
      if (body.y < 0) {
        body.y = 0;
        body.vy = 0;
        body.grounded = true;
      }
    }

    // World border clamp
    const limit = bounds - radius - 0.6;
    if (body.x < -limit) { body.x = -limit; body.vx = Math.max(0, body.vx); }
    if (body.x > limit) { body.x = limit; body.vx = Math.min(0, body.vx); }
    if (body.z < -limit) { body.z = -limit; body.vz = Math.max(0, body.vz); }
    if (body.z > limit) { body.z = limit; body.vz = Math.min(0, body.vz); }

    // Sliding collision against circles and AABBs
    for (const col of this.colliders) {
      if (col.kind === 'circle') {
        const dx = body.x - col.x;
        const dz = body.z - col.z;
        const dist = Math.hypot(dx, dz);
        const minDist = col.r + radius;
        if (dist > 0.0001 && dist < minDist) {
          const nx = dx / dist;
          const nz = dz / dist;
          body.x = col.x + nx * minDist;
          body.z = col.z + nz * minDist;
          const dot = body.vx * nx + body.vz * nz;
          if (dot < 0) {
            body.vx -= dot * nx;
            body.vz -= dot * nz;
          }
        }
      } else if (col.kind === 'box') {
        const closestX = Math.max(col.x - col.hw, Math.min(body.x, col.x + col.hw));
        const closestZ = Math.max(col.z - col.hd, Math.min(body.z, col.z + col.hd));
        const dx = body.x - closestX;
        const dz = body.z - closestZ;
        const dist = Math.hypot(dx, dz);
        if (dist < radius) {
          if (dist > 0.0001) {
            const nx = dx / dist;
            const nz = dz / dist;
            body.x = closestX + nx * radius;
            body.z = closestZ + nz * radius;
          } else {
            // Inside box fallback: push out along shortest axis
            const ox = col.hw + radius - Math.abs(body.x - col.x);
            const oz = col.hd + radius - Math.abs(body.z - col.z);
            if (ox < oz) {
              body.x += body.x >= col.x ? ox : -ox;
            } else {
              body.z += body.z >= col.z ? oz : -oz;
            }
          }
        }
      }
    }
  }

  applyKnockback(body, fromX, fromZ, force = 12) {
    const dx = body.x - fromX;
    const dz = body.z - fromZ;
    const dist = Math.hypot(dx, dz) || 1;
    body.vx += (dx / dist) * force;
    body.vz += (dz / dist) * force;
    if (typeof body.vy === 'number') body.vy = Math.max(body.vy, 4.5);
  }

  spawnBurst(scene, x, y, z, colorHex, count = 8, speed = 5.5) {
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      scene.add(mesh);
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.7);
      this.particles.push({
        mesh,
        scene,
        vx: Math.cos(angle) * spd,
        vy: 3.5 + Math.random() * 4.5,
        vz: Math.sin(angle) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8
      });
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= this.gravity * 0.75 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.mesh.position.y < 0.08) {
        p.mesh.position.y = 0.08;
        p.vy *= -0.45;
        p.vx *= 0.78;
        p.vz *= 0.78;
      }
      const scale = Math.max(0.05, p.life / p.maxLife);
      p.mesh.scale.setScalar(scale);
    }
  }

  updateCamera(camera, targetX, targetZ, dirX, dirZ, dt, height = 12.5, dist = 12.5) {
    let sx = 0, sy = 0, sz = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      sx = (Math.random() - 0.5) * this.shakePower;
      sy = (Math.random() - 0.5) * this.shakePower * 0.5;
      sz = (Math.random() - 0.5) * this.shakePower;
      if (this.shakeTime === 0) this.shakePower = 0;
    }
    const desired = new THREE.Vector3(
      targetX + dirX * 1.15 + sx,
      height + sy,
      targetZ + dist + dirZ * 0.85 + sz
    );
    const alpha = 1 - Math.pow(0.0012, dt);
    camera.position.lerp(desired, alpha);
    camera.lookAt(targetX + dirX * 0.4, 0.8, targetZ - 1.0);
  }
}
