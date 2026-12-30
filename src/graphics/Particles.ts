import * as THREE from 'three';

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface SteamCloud {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  phase: number;
  speed: number;
}

export class ParticleSystem {
  private scene: THREE.Scene;
  private bursts: BurstParticle[] = [];
  private dust: THREE.Points;
  private steam: SteamCloud[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
  private steamGeo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
  private steamMat = new THREE.MeshBasicMaterial({ color: '#b4c7c4', transparent: true, opacity: 0.16, depthWrite: false });
  private muzzleLight: THREE.PointLight;
  private muzzleTimer = 0;

  constructor(scene: THREE.Scene, steamVents: { x: number; y: number; z: number }[]) {
    this.scene = scene;

    // Floating dust particles across facility
    const count = 240;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 38 + 4;
      positions[i * 3 + 1] = Math.random() * 3.8 + 0.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 44 - 2;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#cbd7d2',
      size: 0.055,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this.dust = new THREE.Points(dustGeo, dustMat);
    scene.add(this.dust);

    // Steam vents
    for (const v of steamVents) {
      for (let i = 0; i < 4; i++) {
        const mesh = new THREE.Mesh(this.steamGeo, this.steamMat);
        mesh.position.set(v.x, v.y, v.z);
        scene.add(mesh);
        this.steam.push({
          mesh,
          origin: new THREE.Vector3(v.x, v.y, v.z),
          phase: i * 0.25 + Math.random() * 0.2,
          speed: 0.35 + Math.random() * 0.2
        });
      }
    }

    // Muzzle flash light (brighter, wider range to illuminate corridor walls)
    this.muzzleLight = new THREE.PointLight('#ffbd6b', 0, 14, 1.35);
    scene.add(this.muzzleLight);
  }

  private muzzleMaxIntensity = 0;

  public spawnBurst(pos: THREE.Vector3, color: string, count = 8, speed = 3.2): void {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        Math.random() * 1.4 + 0.2,
        (Math.random() - 0.5) * 2
      ).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      this.scene.add(mesh);
      this.bursts.push({ mesh, vel, life: 0.36 + Math.random() * 0.24, maxLife: 0.6 });
    }
  }

  public spawnCritBurst(pos: THREE.Vector3): void {
    this.spawnBurst(pos, '#fff2b2', 7, 4.4);
    this.spawnBurst(pos, '#ff8e2b', 10, 3.2);
  }

  public triggerMuzzleFlash(pos: THREE.Vector3, intensity = 22): void {
    this.muzzleLight.position.copy(pos);
    this.muzzleMaxIntensity = intensity;
    this.muzzleLight.intensity = intensity;
    this.muzzleTimer = 0.095;
  }

  public update(dt: number, elapsed: number): void {
    // Drift dust subtly
    this.dust.position.y = Math.sin(elapsed * 0.35) * 0.14;
    this.dust.position.x = Math.cos(elapsed * 0.18) * 0.18;

    // Update steam clouds
    for (const s of this.steam) {
      s.phase = (s.phase + dt * s.speed) % 1.0;
      const p = s.phase;
      s.mesh.position.set(
        s.origin.x + Math.sin(elapsed + p * 6) * 0.25 * p,
        s.origin.y + p * 2.2,
        s.origin.z + Math.cos(elapsed + p * 5) * 0.25 * p
      );
      const sc = 0.6 + p * 1.8;
      s.mesh.scale.setScalar(sc);
      s.mesh.rotation.y = elapsed * 0.4 + p * 2;
    }

    // Update bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bursts.splice(i, 1);
        continue;
      }
      b.vel.y -= 9.5 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      const s = Math.max(0.2, b.life / b.maxLife);
      b.mesh.scale.setScalar(s);
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
      this.muzzleLight.intensity = this.muzzleMaxIntensity * (this.muzzleTimer / 0.095);
    }
  }
}
