import * as THREE from 'three';
import enemiesData from '../data/enemies.json';
import { CollisionWorld } from '../engine/Collision';
import { createEnemyRig, type EnemyRig } from '../graphics/Models';
import { AudioEngine } from '../audio/AudioEngine';
import type { EnemyDef, EnemySpawnDef } from '../types';

const ENEMIES = enemiesData as Record<'worker' | 'crawler' | 'warden', EnemyDef>;

export type AIState = 'idle' | 'patrol' | 'investigate' | 'chase' | 'windup' | 'attack' | 'staggered' | 'dead';

export class EnemyEntity {
  public def: EnemyDef;
  public spawn: EnemySpawnDef;
  public rig: EnemyRig;
  public pos: THREE.Vector3;
  public yaw: number;
  public hp: number;
  public maxHp: number;
  public stagger = 0;
  public state: AIState = 'patrol';
  public stateTimer = 0;
  public patrolIndex = 0;
  public investigateTarget: THREE.Vector3 | null = null;
  public active = true;
  public attackCooldown = 0;
  public hitFlash = 0;
  public knockVel = new THREE.Vector3();
  private hasAlerted = false;
  private attackDelivered = false;
  private animPhase = Math.random() * 6;

  constructor(spawn: EnemySpawnDef, scene: THREE.Scene) {
    this.spawn = spawn;
    this.def = ENEMIES[spawn.type];
    this.rig = createEnemyRig(this.def);
    this.pos = new THREE.Vector3(spawn.x, 0, spawn.z);
    this.yaw = spawn.yaw;
    this.hp = this.def.hp;
    this.maxHp = this.def.hp;
    this.active = spawn.spawnTrigger === 'start';
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    this.rig.root.visible = this.active;
    scene.add(this.rig.root);
  }

  public activate(): void {
    if (this.state === 'dead') return;
    this.active = true;
    this.rig.root.visible = true;
  }

  public getWeakPointWorldPos(): THREE.Vector3 {
    const p = new THREE.Vector3();
    this.rig.weakPoint.getWorldPosition(p);
    return p;
  }

  public getBodyCenter(): THREE.Vector3 {
    const heightScale = this.state === 'staggered' ? 0.36 : 0.56;
    return new THREE.Vector3(this.pos.x, this.def.height * heightScale, this.pos.z);
  }

  public getLowerBodyCenter(): THREE.Vector3 {
    return new THREE.Vector3(this.pos.x, this.def.height * 0.25, this.pos.z);
  }

  public isWeakPointExposed(): boolean {
    if (this.def.id !== 'warden') return true;
    return this.state === 'windup' || this.state === 'attack' || this.state === 'staggered' || this.attackCooldown > 0.4;
  }

  public applyDamage(damage: number, staggerGain: number, knockDir?: THREE.Vector3, knockStrength = 1.5): boolean {
    if (this.state === 'dead') return false;
    this.hp -= damage;
    this.hitFlash = 0.14;
    if (knockDir) {
      this.knockVel.x += knockDir.x * knockStrength;
      this.knockVel.z += knockDir.z * knockStrength;
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.state = 'dead';
      this.stateTimer = 0;
      this.rig.weakPointMat.emissiveIntensity = 0;
      this.rig.telegraphMat.opacity = 0;
      return true;
    }

    this.stagger += staggerGain;
    if (this.stagger >= this.def.staggerThreshold && this.state !== 'staggered') {
      this.stagger = 0;
      this.state = 'staggered';
      this.stateTimer = this.def.staggerDuration;
      this.rig.telegraphMat.opacity = 0;
    } else if (this.state === 'idle' || this.state === 'patrol' || this.state === 'investigate') {
      this.state = 'chase';
    }
    return false;
  }

  public hearNoise(origin: THREE.Vector3, radius: number): void {
    if (!this.active || this.state === 'dead' || this.state === 'staggered' || this.state === 'chase') return;
    const d = this.pos.distanceTo(origin);
    if (d <= radius * this.def.hearingMultiplier) {
      this.investigateTarget = origin.clone();
      this.state = 'investigate';
      this.stateTimer = 5.0;
    }
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    flashlightOn: boolean,
    collision: CollisionWorld,
    audio: AudioEngine,
    onAttackPlayer: (dmg: number, enemy: EnemyEntity) => void
  ): void {
    if (!this.active) return;

    // Hit flash feedback on BOTH weak point and main body + recoil tilt
    const bodyMat = this.rig.body.material as THREE.MeshStandardMaterial;
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      this.rig.weakPointMat.emissiveIntensity = 3.4;
      bodyMat.emissive.set('#802418');
      bodyMat.emissiveIntensity = 1.4;
      this.rig.body.rotation.x = 0.22;
    } else {
      const exposed = this.isWeakPointExposed();
      this.rig.weakPointMat.emissiveIntensity = exposed ? 1.5 : 0.25;
      bodyMat.emissiveIntensity = 0;
      this.rig.body.rotation.x = THREE.MathUtils.lerp(this.rig.body.rotation.x, 0, Math.min(1, dt * 10));
    }

    // Apply knockback velocity
    if (this.knockVel.lengthSq() > 0.01) {
      this.pos.x += this.knockVel.x * dt;
      this.pos.z += this.knockVel.z * dt;
      this.knockVel.multiplyScalar(Math.max(0, 1 - dt * 6.5));
      collision.resolveCircleXZ(this.pos, this.def.radius, this.def.height);
    }

    if (this.state === 'dead') {
      this.rig.root.rotation.x = THREE.MathUtils.lerp(this.rig.root.rotation.x, -Math.PI * 0.48, dt * 6);
      this.rig.root.position.set(this.pos.x, Math.max(0.18, this.rig.root.position.y - dt * 0.9), this.pos.z);
      return;
    }

    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    const toPlayer = new THREE.Vector3(playerPos.x - this.pos.x, 0, playerPos.z - this.pos.z);
    const dist = toPlayer.length();

    // Sight + LOS check
    const eye = new THREE.Vector3(this.pos.x, this.def.height * 0.78, this.pos.z);
    const pEye = new THREE.Vector3(playerPos.x, 1.35, playerPos.z);
    const sightRange = this.def.sightRange * (flashlightOn ? 1.25 : 0.85);
    const canSee = dist < sightRange && collision.hasLineOfSight(eye, pEye);

    if (this.state === 'staggered') {
      this.stateTimer -= dt;
      this.rig.root.position.set(this.pos.x, -0.26, this.pos.z);
      this.rig.root.rotation.y = this.yaw;
      this.rig.head.rotation.x = 0.65;
      this.rig.weakPointMat.emissiveIntensity = Math.sin(performance.now() * 0.018) > 0 ? 3.5 : 0.8;
      if (this.stateTimer <= 0) {
        this.state = 'chase';
        this.rig.root.position.y = 0;
        this.rig.head.rotation.x = 0;
      }
      return;
    }

    this.rig.root.position.set(this.pos.x, 0, this.pos.z);
    this.rig.head.rotation.x = 0;

    if (this.state === 'patrol' || this.state === 'idle') {
      if (canSee) {
        this.state = 'chase';
        if (!this.hasAlerted) {
          this.hasAlerted = true;
          audio.playEnemyAlert(dist);
        }
      } else if (this.spawn.patrol.length > 0) {
        const target = this.spawn.patrol[this.patrolIndex];
        const dx = target.x - this.pos.x;
        const dz = target.z - this.pos.z;
        const pd = Math.hypot(dx, dz);
        if (pd < 0.45) {
          this.patrolIndex = (this.patrolIndex + 1) % this.spawn.patrol.length;
        } else {
          this.moveToward(target.x, target.z, this.def.speed, dt, collision);
        }
      }
    } else if (this.state === 'investigate') {
      if (canSee) {
        this.state = 'chase';
        audio.playEnemyAlert(dist);
      } else if (this.investigateTarget) {
        const pd = Math.hypot(this.investigateTarget.x - this.pos.x, this.investigateTarget.z - this.pos.z);
        this.stateTimer -= dt;
        if (pd > 0.65) {
          this.moveToward(this.investigateTarget.x, this.investigateTarget.z, this.def.speed * 1.15, dt, collision);
        }
        if (this.stateTimer <= 0 || pd <= 0.65) {
          this.state = 'patrol';
          this.investigateTarget = null;
        }
      } else {
        this.state = 'patrol';
      }
    } else if (this.state === 'chase') {
      if (!canSee && dist > sightRange * 1.1) {
        this.investigateTarget = playerPos.clone();
        this.state = 'investigate';
        this.stateTimer = 4.0;
      } else if (dist <= this.def.attackRange && this.attackCooldown <= 0) {
        this.state = 'windup';
        this.stateTimer = this.def.windupTime;
        this.attackDelivered = false;
        this.rig.telegraphMat.opacity = 0.85;
      } else if (dist > this.def.attackRange * 0.85) {
        this.moveToward(playerPos.x, playerPos.z, this.def.chaseSpeed, dt, collision);
      }
    } else if (this.state === 'windup') {
      this.faceToward(playerPos.x, playerPos.z, dt);
      this.stateTimer -= dt;
      const pulse = 0.45 + 0.55 * Math.sin(performance.now() * 0.032);
      this.rig.telegraphMat.opacity = pulse;
      this.rig.rightArm.rotation.x = -1.2;
      if (this.stateTimer <= 0) {
        this.state = 'attack';
        this.stateTimer = 0.25;
        this.rig.telegraphMat.opacity = 0;
        // Crawler lunge
        if (this.def.id === 'crawler') {
          const dir = toPlayer.clone().normalize();
          this.knockVel.x += dir.x * 5.2;
          this.knockVel.z += dir.z * 5.2;
        }
      }
    } else if (this.state === 'attack') {
      this.stateTimer -= dt;
      this.rig.rightArm.rotation.x = 0.85;
      if (!this.attackDelivered && dist <= this.def.attackRange + 0.65) {
        this.attackDelivered = true;
        onAttackPlayer(this.def.damage, this);
      }
      if (this.stateTimer <= 0) {
        this.state = 'chase';
        this.attackCooldown = this.def.attackCooldown;
        this.rig.rightArm.rotation.x = 0.55;
      }
    }

    // Procedural walk animation
    const moving = this.state === 'patrol' || this.state === 'investigate' || (this.state === 'chase' && dist > this.def.attackRange);
    if (moving) {
      this.animPhase += dt * (this.state === 'chase' ? 8.5 : 5.0);
      const sw = Math.sin(this.animPhase) * 0.45;
      this.rig.leftLeg.rotation.x = sw;
      this.rig.rightLeg.rotation.x = -sw;
      this.rig.leftArm.rotation.x = 0.55 - sw * 0.35;
      if (this.state !== 'windup' && this.state !== 'attack') {
        this.rig.rightArm.rotation.x = 0.55 + sw * 0.35;
      }
    } else {
      this.rig.leftLeg.rotation.x = 0;
      this.rig.rightLeg.rotation.x = 0;
    }

    this.rig.root.rotation.y = this.yaw;
  }

  private faceToward(tx: number, tz: number, dt: number): void {
    const desired = Math.atan2(-(tx - this.pos.x), -(tz - this.pos.z));
    let diff = desired - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * Math.min(1, dt * 8.0);
  }

  private moveToward(tx: number, tz: number, speed: number, dt: number, collision: CollisionWorld): void {
    this.faceToward(tx, tz, dt);
    const dx = tx - this.pos.x;
    const dz = tz - this.pos.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return;
    this.pos.x += (dx / len) * speed * dt;
    this.pos.z += (dz / len) * speed * dt;
    collision.resolveCircleXZ(this.pos, this.def.radius, this.def.height);
  }
}
