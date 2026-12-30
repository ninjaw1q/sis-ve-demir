import * as THREE from 'three';
import config from '../data/config.json';
import { CollisionWorld } from '../engine/Collision';
import { AudioEngine } from '../audio/AudioEngine';
import { ParticleSystem } from '../graphics/Particles';
import { EnemyEntity } from './EnemyAI';
import { InventorySystem } from './InventorySystem';

export interface ShotResult {
  fired: boolean;
  hitEnemy: boolean;
  weakPoint: boolean;
  killed: boolean;
  staggered: boolean;
  message?: string;
}

export class CombatSystem {
  constructor(
    private collision: CollisionWorld,
    private inventory: InventorySystem,
    private audio: AudioEngine,
    private particles: ParticleSystem
  ) {}

  public fireWeapon(
    camera: THREE.PerspectiveCamera,
    aiming: boolean,
    muzzleWorldPos: THREE.Vector3,
    enemies: EnemyEntity[],
    onNoise: (pos: THREE.Vector3, radius: number) => void,
    onKill: (enemy: EnemyEntity) => void
  ): ShotResult {
    const w = this.inventory.getWeaponDef();
    if (w.type === 'ranged') {
      const mag = this.inventory.ammoInMag[w.id] ?? 0;
      if (mag <= 0) {
        this.audio.playClick();
        return { fired: false, hitEnemy: false, weakPoint: false, killed: false, staggered: false, message: 'Şarjör boş! [R] ile doldur' };
      }
      this.inventory.ammoInMag[w.id] = mag - 1;
      if (w.id === 'shotgun') {
        this.audio.playShotgun();
        this.particles.triggerMuzzleFlash(muzzleWorldPos, 32);
      } else {
        this.audio.playPistol();
        this.particles.triggerMuzzleFlash(muzzleWorldPos, 20);
      }
    } else {
      this.audio.playKnife();
    }

    const origin = camera.position.clone();
    const baseDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    onNoise(origin, w.noiseRadius);

    let hitEnemy = false;
    let weakPoint = false;
    let killed = false;
    let staggered = false;

    const dmgMult = this.inventory.getDamageMultiplier();
    const spread = aiming ? w.aimSpread : w.spread;

    for (let p = 0; p < w.pellets; p++) {
      const dir = baseDir.clone();
      if (spread > 0) {
        dir.x += (Math.random() - 0.5) * spread * 2;
        dir.y += (Math.random() - 0.5) * spread * 2;
        dir.z += (Math.random() - 0.5) * spread * 2;
        dir.normalize();
      }
      const end = origin.clone().addScaledVector(dir, w.range);
      const wallHit = this.collision.raycastSegment(origin, end, new Set(['wall', 'door', 'prop']));
      const maxDist = wallHit.hit ? origin.distanceTo(wallHit.point) : w.range;

      // Test active enemies for closest intersection
      let bestDist = maxDist;
      let bestEnemy: EnemyEntity | null = null;
      let bestIsWeak = false;
      let bestPoint = wallHit.point.clone();

      for (const e of enemies) {
        if (!e.active || e.state === 'dead') continue;

        // Weak point sphere test
        const wpPos = e.getWeakPointWorldPos();
        const wpDist = this.raySphere(origin, dir, wpPos, e.def.weakPointRadius);
        if (wpDist !== null && wpDist < bestDist && e.isWeakPointExposed()) {
          bestDist = wpDist;
          bestEnemy = e;
          bestIsWeak = true;
          bestPoint = origin.clone().addScaledVector(dir, wpDist);
          continue;
        }

        // Upper body sphere
        const bodyCenter = e.getBodyCenter();
        const bodyDist = this.raySphere(origin, dir, bodyCenter, e.def.radius * 1.05);
        if (bodyDist !== null && bodyDist < bestDist) {
          bestDist = bodyDist;
          bestEnemy = e;
          bestIsWeak = false;
          bestPoint = origin.clone().addScaledVector(dir, bodyDist);
        }

        // Lower body sphere for tall humanoids (worker / warden)
        if (e.def.id !== 'crawler' && e.state !== 'staggered') {
          const lowDist = this.raySphere(origin, dir, e.getLowerBodyCenter(), e.def.radius * 0.95);
          if (lowDist !== null && lowDist < bestDist) {
            bestDist = lowDist;
            bestEnemy = e;
            bestIsWeak = false;
            bestPoint = origin.clone().addScaledVector(dir, lowDist);
          }
        }
      }

      if (bestEnemy) {
        hitEnemy = true;
        if (bestIsWeak) weakPoint = true;
        const wasStaggered = bestEnemy.state === 'staggered';
        const dmgBase = w.damage * dmgMult;
        const finalDmg = bestIsWeak
          ? dmgBase * w.weakPointMultiplier
          : dmgBase * bestEnemy.def.bodyArmorMultiplier;
        const stg = bestIsWeak
          ? w.weakPointStagger
          : w.staggerDamage * (bestEnemy.def.id === 'warden' && !bestEnemy.isWeakPointExposed() ? 0.35 : 1.0);

        const dead = bestEnemy.applyDamage(finalDmg, stg, dir, w.knockback * 0.45);
        if (bestIsWeak) {
          this.particles.spawnCritBurst(bestPoint);
          this.audio.playCritical();
        } else {
          this.particles.spawnBurst(bestPoint, '#a8221e', 7, 3.4);
        }
        if (!wasStaggered && bestEnemy.state === 'staggered') staggered = true;
        if (dead) {
          killed = true;
          onKill(bestEnemy);
        }
      } else if (wallHit.hit) {
        this.particles.spawnBurst(wallHit.point, '#c9b389', 4, 2.2);
      }
    }

    return { fired: true, hitEnemy, weakPoint, killed, staggered };
  }

  public performKick(
    playerPos: THREE.Vector3,
    target: EnemyEntity,
    enemies: EnemyEntity[],
    onKill: (enemy: EnemyEntity) => void
  ): void {
    this.audio.playKick();
    const dir = new THREE.Vector3(target.pos.x - playerPos.x, 0, target.pos.z - playerPos.z).normalize();
    const dmg = this.inventory.getKickDamage();
    const dead = target.applyDamage(dmg, 0, dir, config.player.kickKnockback);
    target.state = dead ? 'dead' : 'chase';
    target.rig.root.position.y = 0;
    this.particles.spawnBurst(target.getBodyCenter(), '#ffaa44', 14, 4.8);
    if (dead) onKill(target);

    // AoE splash knockback to nearby enemies
    for (const e of enemies) {
      if (e === target || !e.active || e.state === 'dead') continue;
      const d = e.pos.distanceTo(target.pos);
      if (d <= config.player.kickSplashRadius) {
        const sd = new THREE.Vector3(e.pos.x - target.pos.x, 0, e.pos.z - target.pos.z).normalize();
        const sDead = e.applyDamage(config.player.kickSplashDamage, 35, sd, config.player.kickKnockback * 0.7);
        if (sDead) onKill(e);
      }
    }
  }

  private raySphere(origin: THREE.Vector3, dir: THREE.Vector3, center: THREE.Vector3, radius: number): number | null {
    const oc = origin.clone().sub(center);
    const b = oc.dot(dir);
    const c = oc.dot(oc) - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    if (t >= 0) return t;
    return null;
  }
}
