import * as THREE from 'three';
import config from '../data/config.json';
import mapDataJson from '../data/map.json';
import itemsDataJson from '../data/items.json';
import type { GamePhase, ItemDef, MapData, SaveState, SettingsData, UpgradeLevels, WeaponId } from '../types';
import { RetroRenderer } from './Renderer';
import { CollisionWorld } from './Collision';
import { InputManager } from './InputManager';
import { SaveManager } from './SaveManager';
import { DebugOverlay } from './Debug';
import { TextureBank } from '../graphics/ProceduralTextures';
import { createPlayerRig, type PlayerRig } from '../graphics/Models';
import { ParticleSystem } from '../graphics/Particles';
import { AudioEngine } from '../audio/AudioEngine';
import { LevelBuilder } from '../systems/LevelBuilder';
import { EnemyEntity } from '../systems/EnemyAI';
import { CombatSystem } from '../systems/CombatSystem';
import { InteractionSystem, type ContextTarget } from '../systems/InteractionSystem';
import { InventorySystem } from '../systems/InventorySystem';
import { HUD } from '../ui/HUD';
import { Menus } from '../ui/Menus';
import { OverlayUI } from '../ui/OverlayUI';
import { TouchControls } from '../ui/TouchControls';

const MAP = mapDataJson as MapData;
const ITEMS = itemsDataJson as Record<string, ItemDef>;

export class Game {
  private canvas: HTMLCanvasElement;
  private uiRoot: HTMLElement;
  private retro: RetroRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private collision: CollisionWorld;
  private textures: TextureBank;
  private level: LevelBuilder;
  private particles: ParticleSystem;
  private audio: AudioEngine;
  private input: InputManager;
  private inventory: InventorySystem;
  private combat: CombatSystem;
  private interact: InteractionSystem;
  private hud: HUD;
  private menus: Menus;
  private overlays: OverlayUI;
  private touch: TouchControls;
  private debug: DebugOverlay;
  private playerRig: PlayerRig;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private laserLine: THREE.Line;
  private laserGeo: THREE.BufferGeometry;

  private phase: GamePhase = 'title';
  private settings: SettingsData;
  private enemies: EnemyEntity[] = [];
  private flags = new Set<string>();
  private unlockedLockers = new Set<string>();
  private escapeTriggered = false;

  // Player state
  private playerPos = new THREE.Vector3(MAP.playerSpawn.x, 0, MAP.playerSpawn.z);
  private yaw = MAP.playerSpawn.yaw;
  private pitch = -0.06;
  private hp = config.player.maxHp;
  private battery = config.player.maxBattery;
  private flashlightOn = true;
  private fireCooldown = 0;
  private reloadTimer = 0;
  private stepTimer = 0;
  private walkAnim = 0;
  private shakeTime = 0;
  private shakeStrength = 0;
  private hitStopTimer = 0;
  private smoothCamDist = 2.55;
  private kickFovPunch = 0;
  private damageFlash = 0;
  private fade = 0;
  private currentRoomId = 'entrance';
  private currentRoomName = 'Giriş Holü';
  private currentContext: ContextTarget = null;
  private activeLockerId: string | null = null;
  private elapsed = 0;
  private lastTime = performance.now();
  private rafId = 0;
  private jitterAccum = 0;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.settings = SaveManager.loadSettings();

    this.retro = new RetroRenderer(canvas);
    this.retro.setMode(this.settings.renderMode);
    this.retro.setDithering(this.settings.dithering);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(config.palette.fogColor);
    this.scene.fog = new THREE.FogExp2(config.palette.fogColor, config.palette.fogDensity);

    this.camera = new THREE.PerspectiveCamera(config.player.fov, window.innerWidth / window.innerHeight, 0.08, 65);

    // Base cold lighting
    const hemi = new THREE.HemisphereLight(
      config.palette.hemisphereSky,
      config.palette.hemisphereGround,
      config.palette.hemisphereIntensity
    );
    this.scene.add(hemi);
    const ambient = new THREE.AmbientLight(config.palette.ambientColor, config.palette.ambientIntensity);
    this.scene.add(ambient);

    this.collision = new CollisionWorld();
    this.textures = new TextureBank();
    this.level = new LevelBuilder(this.scene, this.collision, this.textures, MAP, ITEMS);
    this.level.build();

    this.particles = new ParticleSystem(this.scene, MAP.steamVents);
    this.audio = new AudioEngine();
    this.audio.setVolume(this.settings.volume);

    this.input = new InputManager(canvas);
    this.input.sensitivity = this.settings.sensitivity;
    this.input.invertY = this.settings.invertY;

    this.inventory = new InventorySystem();
    this.combat = new CombatSystem(this.collision, this.inventory, this.audio, this.particles);
    this.interact = new InteractionSystem(this.level, this.inventory, this.audio);

    // Player articulated model
    this.playerRig = createPlayerRig();
    this.playerRig.root.position.copy(this.playerPos);
    this.scene.add(this.playerRig.root);

    // Shoulder-mounted flashlight
    this.flashlight = new THREE.SpotLight(config.palette.flashlightColor, 26, 20, Math.PI * 0.22, 0.55, 1.35);
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Aim laser beam
    this.laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -5)]);
    this.laserLine = new THREE.Line(
      this.laserGeo,
      new THREE.LineBasicMaterial({ color: config.palette.laserColor, transparent: true, opacity: 0.8 })
    );
    this.laserLine.visible = false;
    this.scene.add(this.laserLine);

    // Enemies
    this.spawnAllEnemies();

    // UI
    this.hud = new HUD(uiRoot);
    this.touch = new TouchControls(uiRoot, this.input);
    this.debug = new DebugOverlay(uiRoot);
    this.menus = new Menus(uiRoot, this.settings, {
      onStartNew: () => this.startNewGame(),
      onContinue: () => this.continueGame(),
      onResume: () => this.setPhase('playing'),
      onOpenInventory: () => this.openInventory(),
      onReturnTitle: () => this.setPhase('title'),
      onSettingsChanged: (s) => this.applySettings(s)
    });
    this.overlays = new OverlayUI(uiRoot, MAP, this.inventory, {
      onClose: () => this.setPhase('playing'),
      onUseItem: (id) => this.useInventoryItem(id),
      onSelectWeapon: (w) => this.selectWeapon(w),
      onUpgrade: (stat) => this.upgradeStat(stat),
      onKeypadSubmit: (code) => this.submitKeypad(code)
    });

    this.menus.showTitle(SaveManager.hasSave());

    // Canvas click locks pointer during gameplay
    canvas.addEventListener('click', () => {
      this.audio.unlock();
      if (this.phase === 'playing') this.input.requestPointerLock();
    });
    window.addEventListener('resize', this.onResize);

    this.rafId = requestAnimationFrame(this.loop);
  }

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.retro.resize(w, h);
  };

  private spawnAllEnemies(): void {
    for (const e of this.enemies) this.scene.remove(e.rig.root);
    this.enemies = MAP.enemies.map((s) => new EnemyEntity(s, this.scene));
  }

  private applySettings(s: SettingsData): void {
    this.settings = s;
    SaveManager.saveSettings(s);
    this.retro.setMode(s.renderMode);
    this.retro.setDithering(s.dithering);
    this.input.sensitivity = s.sensitivity;
    this.input.invertY = s.invertY;
    this.audio.setVolume(s.volume);
    this.touch.configure(s.touchEnabled, this.phase === 'playing');
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.menus.hideAll();
    this.overlays.hideAll();
    this.hud.setVisible(phase === 'playing');
    this.touch.configure(this.settings.touchEnabled, phase === 'playing');
    this.playerRig.root.visible = phase !== 'title';

    if (phase === 'title') {
      this.input.releasePointerLock();
      this.menus.showTitle(SaveManager.hasSave());
    } else if (phase === 'paused') {
      this.input.releasePointerLock();
      this.menus.showPause();
    } else if (phase === 'playing') {
      this.input.requestPointerLock();
    } else if (phase === 'inventory' || phase === 'workbench' || phase === 'keypad' || phase === 'note') {
      this.input.releasePointerLock();
    } else if (phase === 'victory') {
      this.input.releasePointerLock();
      this.menus.showEnd(true, 'Karakol-09 dış çıkış kapısı açıldı. Sislerin içinden kurtuldun.');
    } else if (phase === 'gameover') {
      this.input.releasePointerLock();
      this.menus.showEnd(false, 'Karanlık koridorlarda yaşam sinyalin kesildi.');
    }
  }

  private startNewGame(): void {
    this.audio.unlock();
    this.inventory.reset();
    this.flags.clear();
    this.unlockedLockers.clear();
    this.escapeTriggered = false;
    this.playerPos.set(MAP.playerSpawn.x, 0, MAP.playerSpawn.z);
    this.yaw = MAP.playerSpawn.yaw;
    this.pitch = -0.05;
    this.hp = config.player.maxHp;
    this.battery = config.player.maxBattery;
    this.flashlightOn = true;
    this.damageFlash = 0;
    this.fade = 0.6;
    this.syncWeaponMesh();

    // Reset doors, pickups, interactables, enemies
    for (const d of this.level.doors) {
      this.level.setDoorOpen(d, d.def.startsOpen);
      this.level.refreshDoorStatusColor(d, d.def.lockType === 'none');
    }
    for (const p of this.level.pickups) {
      p.picked = false;
      p.group.visible = true;
    }
    for (const i of this.level.interactables) {
      i.used = false;
      if (i.indicatorMat && (i.def.type === 'power_switch' || i.def.type === 'keypad_locker')) {
        i.indicatorMat.color.set('#e03a2f');
      }
    }
    this.spawnAllEnemies();

    this.setPhase('playing');
    this.hud.showToast('Çıkış için 2 Sigorta + 1 Erişim Kartı bul.', 4.0);
  }

  private continueGame(): void {
    const save = SaveManager.loadGame();
    if (!save) {
      this.startNewGame();
      return;
    }
    this.audio.unlock();
    this.startNewGame();
    this.playerPos.set(save.player.x, 0, save.player.z);
    this.yaw = save.player.yaw;
    this.pitch = save.player.pitch;
    this.hp = save.player.hp;
    this.battery = save.player.battery;
    this.flashlightOn = save.player.flashlightOn;
    this.inventory.items = { ...save.inventory.items };
    this.inventory.unlockedWeapons = new Set(save.inventory.unlockedWeapons);
    this.inventory.activeWeapon = save.player.activeWeapon;
    this.inventory.ammoInMag = { ...save.player.ammoInMag };
    this.inventory.upgrades = { ...save.inventory.upgrades };
    this.inventory.notesRead = new Set(save.inventory.notesRead);
    this.inventory.visitedRooms = new Set(save.inventory.visitedRooms);
    this.flags = new Set(save.world.flags);
    this.unlockedLockers = new Set(save.world.unlockedLockerIds);
    this.escapeTriggered = save.world.escapeTriggered;
    this.syncWeaponMesh();

    for (const p of this.level.pickups) {
      if (save.world.pickedUpIds.includes(p.def.id)) {
        p.picked = true;
        p.group.visible = false;
      }
    }
    for (const d of this.level.doors) {
      const unlocked =
        d.def.lockType === 'none' ||
        (d.def.lockType === 'power' && this.flags.has('power_on')) ||
        (d.def.lockType === 'shortcut' && this.flags.has('shortcut_open'));
      this.level.refreshDoorStatusColor(d, unlocked);
      if (save.world.openDoorIds.includes(d.def.id)) this.level.setDoorOpen(d, true);
    }
    for (const e of this.enemies) {
      if (save.world.deadEnemyIds.includes(e.spawn.id)) {
        e.hp = 0;
        e.state = 'dead';
      } else if (e.spawn.spawnTrigger === 'power_on' && this.flags.has('power_on')) {
        e.activate();
      } else if (e.spawn.spawnTrigger === 'fuse_2' && this.escapeTriggered) {
        e.activate();
      }
    }
    this.hud.showToast('Kayıt yüklendi.', 2.0);
  }

  private saveCurrentGame(): void {
    const state: SaveState = {
      version: 1,
      timestamp: Date.now(),
      player: {
        x: this.playerPos.x,
        z: this.playerPos.z,
        yaw: this.yaw,
        pitch: this.pitch,
        hp: this.hp,
        battery: this.battery,
        flashlightOn: this.flashlightOn,
        activeWeapon: this.inventory.activeWeapon,
        ammoInMag: { ...this.inventory.ammoInMag }
      },
      inventory: {
        items: { ...this.inventory.items },
        unlockedWeapons: [...this.inventory.unlockedWeapons],
        upgrades: { ...this.inventory.upgrades },
        notesRead: [...this.inventory.notesRead],
        visitedRooms: [...this.inventory.visitedRooms]
      },
      world: {
        flags: [...this.flags],
        pickedUpIds: this.level.pickups.filter((p) => p.picked).map((p) => p.def.id),
        openDoorIds: this.level.doors.filter((d) => d.isOpen).map((d) => d.def.id),
        unlockedLockerIds: [...this.unlockedLockers],
        deadEnemyIds: this.enemies.filter((e) => e.state === 'dead').map((e) => e.spawn.id),
        escapeTriggered: this.escapeTriggered
      }
    };
    SaveManager.saveGame(state);
    this.hp = config.player.maxHp;
    this.audio.playPickup();
    this.hud.showToast('Oyun kaydedildi ve can tazelendi.', 2.8);
  }

  private openInventory(): void {
    this.setPhase('inventory');
    this.overlays.showInventory(
      { x: this.playerPos.x, z: this.playerPos.z },
      this.level.doors,
      this.flags,
      this.yaw
    );
  }

  private useInventoryItem(itemId: string): void {
    const def = this.inventory.getItemDef(itemId);
    if (!def) return;
    if (def.type === 'heal') {
      if (this.hp >= config.player.maxHp) return;
      if (this.inventory.consumeItem(itemId, 1)) {
        this.hp = Math.min(config.player.maxHp, this.hp + def.value);
        this.audio.playPickup();
        this.hud.showToast(`+${def.value} Can yenilendi.`, 2.0);
      }
    } else if (def.type === 'battery') {
      if (this.inventory.consumeItem(itemId, 1)) {
        this.battery = config.player.maxBattery;
        this.audio.playClick();
        this.hud.showToast('El feneri pili dolduruldu.', 2.0);
      }
    }
  }

  private selectWeapon(id: WeaponId): void {
    if (!this.inventory.unlockedWeapons.has(id)) return;
    this.inventory.activeWeapon = id;
    this.reloadTimer = 0;
    this.syncWeaponMesh();
    this.audio.playClick();
  }

  private syncWeaponMesh(): void {
    const w = this.inventory.activeWeapon;
    this.playerRig.pistolMesh.visible = w === 'pistol';
    this.playerRig.shotgunMesh.visible = w === 'shotgun';
    this.playerRig.knifeMesh.visible = w === 'knife';
  }

  private upgradeStat(stat: keyof UpgradeLevels): void {
    if (this.inventory.upgrade(stat)) {
      this.audio.playReload();
      this.hud.showToast('Silah geliştirildi!', 1.8);
    }
  }

  private submitKeypad(code: string): boolean {
    const locker = this.level.interactables.find((i) => i.def.id === this.activeLockerId);
    if (!locker) return false;
    if (code === (locker.def.code ?? MAP.lockerCode)) {
      locker.used = true;
      this.unlockedLockers.add(locker.def.id);
      if (locker.indicatorMat) locker.indicatorMat.color.set('#4ee38b');
      if (locker.def.rewardItem) this.inventory.addItem(locker.def.rewardItem, 1);
      if (locker.def.bonusItem) this.inventory.addItem(locker.def.bonusItem, 6);
      this.audio.playDoorSlam();
      this.setPhase('playing');
      this.hud.showToast('Dolap açıldı: S-12 Pompalı + 6 Fişek alındı!', 3.6);
      return true;
    }
    this.audio.playClick();
    return false;
  }

  private handleContextInteract(): void {
    const t = this.currentContext;
    if (!t) return;
    if (t.kind === 'kick') {
      this.combat.performKick(this.playerPos, t.enemy, this.enemies, (dead) => this.onEnemyKilled(dead));
      this.hitStopTimer = config.player.hitStopSeconds;
      this.shakeTime = 0.28;
      this.shakeStrength = 0.16;
      this.kickFovPunch = 6.5;
      this.hud.triggerHitMarker(true);
      this.hud.showToast('BİTİRİCİ TEKME!', 1.2);
      return;
    }
    if (t.kind === 'pickup') {
      const msg = this.interact.tryPickup(t.pickup);
      this.hud.showToast(msg, 2.4);
      if (t.pickup.def.itemId === 'fuse_2' && !this.escapeTriggered) {
        this.escapeTriggered = true;
        for (const e of this.enemies) {
          if (e.spawn.spawnTrigger === 'fuse_2') e.activate();
        }
        this.hud.showToast('Sigorta II alındı! Dış çıkışa dön — koridorda hareket var!', 3.8);
        this.audio.playPowerSwitch();
      }
      return;
    }
    if (t.kind === 'door') {
      const msg = this.interact.tryDoor(t.door, this.currentRoomId, this.flags, () => {
        this.setPhase('victory');
      });
      this.hud.showToast(msg, 2.6);
      return;
    }
    if (t.kind === 'interactable') {
      const inter = t.inter;
      if (inter.def.type === 'save_terminal') {
        this.saveCurrentGame();
      } else if (inter.def.type === 'workbench') {
        this.setPhase('workbench');
        this.overlays.showWorkbench();
      } else if (inter.def.type === 'keypad_locker') {
        this.activeLockerId = inter.def.id;
        this.setPhase('keypad');
        this.overlays.showKeypad();
      } else if (inter.def.type === 'note' && inter.def.noteId) {
        this.setPhase('note');
        this.overlays.showNote(inter.def.noteId);
      } else if (inter.def.type === 'power_switch' && !inter.used) {
        inter.used = true;
        if (inter.indicatorMat) inter.indicatorMat.color.set('#4ee38b');
        this.flags.add('power_on');
        this.audio.playPowerSwitch();
        const boilerDoor = this.level.doors.find((d) => d.def.id === 'door_boiler');
        if (boilerDoor) this.level.refreshDoorStatusColor(boilerDoor, true);
        for (const e of this.enemies) {
          if (e.spawn.spawnTrigger === 'power_on') e.activate();
        }
        this.hud.showToast('GÜÇ AÇILDI! Kazan Dairesi kilidi açıldı — dikkat, pusu!', 3.8);
      }
    }
  }

  private onEnemyKilled(enemy: EnemyEntity): void {
    this.inventory.addItem('scrap', enemy.def.scrapDrop);
    this.hud.showToast(`${enemy.def.name} etkisiz (+${enemy.def.scrapDrop} Hurda)`, 2.1);
  }

  private notifyNoise(origin: THREE.Vector3, radius: number): void {
    for (const e of this.enemies) e.hearNoise(origin, radius);
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += rawDt;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= rawDt;
      this.retro.render(this.scene, this.camera, this.elapsed, this.getLowHpFactor(), this.damageFlash, this.fade);
      return;
    }

    const inp = this.input.poll(rawDt);
    if (inp.debugPressed) this.debug.toggle();

    // Global phase toggles
    if (inp.inventoryPressed) {
      if (this.phase === 'playing') this.openInventory();
      else if (this.phase === 'inventory') this.setPhase('playing');
    } else if (inp.pausePressed) {
      if (this.phase === 'playing') this.setPhase('paused');
      else if (this.phase === 'paused' || this.phase === 'inventory' || this.phase === 'workbench' || this.phase === 'keypad' || this.phase === 'note') {
        this.setPhase('playing');
      }
    }

    this.level.update(rawDt, this.elapsed, this.flags.has('power_on'), (lampPos) => {
      this.audio.playLampBuzz(lampPos.distanceTo(this.playerPos));
    });
    this.particles.update(rawDt, this.elapsed);

    if (this.phase === 'title') {
      const tc = MAP.titleCamera;
      this.camera.position.set(
        tc.position.x + Math.sin(this.elapsed * 0.28) * 0.35,
        tc.position.y + Math.sin(this.elapsed * 0.45) * 0.06,
        tc.position.z
      );
      this.camera.lookAt(tc.lookAt.x, tc.lookAt.y, tc.lookAt.z);
      this.laserLine.visible = false;
      this.flashlight.intensity = 10;
      this.flashlight.position.copy(this.camera.position);
      this.flashlightTarget.position.set(tc.lookAt.x, tc.lookAt.y, tc.lookAt.z);
      this.retro.render(this.scene, this.camera, this.elapsed, 0, 0, 0);
      return;
    }

    if (this.phase === 'playing') {
      this.updatePlaying(rawDt, inp);
    }

    this.fade = Math.max(0, this.fade - rawDt * 1.4);
    this.damageFlash = Math.max(0, this.damageFlash - rawDt * 3.0);

    // Optional subtle PS1 camera vertex jitter feel
    if (this.settings.vertexJitter && this.phase === 'playing') {
      this.jitterAccum += rawDt;
      if (this.jitterAccum > 0.04) {
        this.jitterAccum = 0;
        const j = config.render.jitterStrength;
        this.camera.position.x += (Math.random() - 0.5) * j;
        this.camera.position.y += (Math.random() - 0.5) * j;
      }
    }

    this.retro.render(this.scene, this.camera, this.elapsed, this.getLowHpFactor(), this.damageFlash, this.fade);
  };

  private getLowHpFactor(): number {
    const r = this.hp / config.player.maxHp;
    return r < 0.42 ? Math.min(1, (0.42 - r) / 0.42) : 0;
  }

  private updatePlaying(dt: number, inp: ReturnType<InputManager['poll']>): void {
    // Camera look
    this.yaw -= inp.lookX;
    this.pitch = THREE.MathUtils.clamp(this.pitch - inp.lookY, -0.78, 0.72);

    // Quick weapon slots / serum
    if (inp.slotPressed === 1) this.selectWeapon('pistol');
    else if (inp.slotPressed === 2) {
      if (this.inventory.unlockedWeapons.has('shotgun')) this.selectWeapon('shotgun');
      else this.selectWeapon('knife');
    } else if (inp.slotPressed === 3) {
      if (this.inventory.hasItem('serum') && this.hp < config.player.maxHp) {
        this.useInventoryItem('serum');
      } else {
        this.selectWeapon('knife');
      }
    }

    // Flashlight toggle & battery
    if (inp.flashlightPressed) {
      this.flashlightOn = !this.flashlightOn;
      this.audio.playClick();
    }
    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - config.player.batteryDrainPerSec * dt);
      if (this.battery <= 0.1) this.flashlightOn = false;
    } else {
      this.battery = Math.min(config.player.maxBattery, this.battery + config.player.batteryRechargePerSec * dt);
    }

    // Movement
    const moveMag = Math.hypot(inp.moveX, inp.moveZ);
    const sprinting = inp.sprint && !inp.aim && moveMag > 0.1;
    const speed = inp.aim
      ? config.player.aimSpeed
      : sprinting
        ? config.player.sprintSpeed
        : config.player.walkSpeed;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const vel = new THREE.Vector3()
      .addScaledVector(right, inp.moveX)
      .addScaledVector(forward, -inp.moveZ);

    if (vel.lengthSq() > 0.001) {
      vel.normalize().multiplyScalar(speed);
      this.playerPos.x += vel.x * dt;
      this.playerPos.z += vel.z * dt;
      this.collision.resolveCircleXZ(this.playerPos, config.player.radius, config.player.height);

      // Footsteps & noise ring
      this.stepTimer -= dt * (sprinting ? 1.45 : 1.0);
      this.walkAnim += dt * (sprinting ? 12.5 : 8.0);
      if (this.stepTimer <= 0) {
        this.stepTimer = 0.44;
        const room = this.level.getRoomAt(this.playerPos.x, this.playerPos.z);
        this.audio.playFootstep(room?.floorTex === 'grate', sprinting ? 1.25 : 0.85);
        this.notifyNoise(this.playerPos, sprinting ? config.player.sprintNoiseRadius : config.player.walkNoiseRadius);
      }
    } else {
      this.walkAnim = 0;
    }

    // Update room discovery
    const room = this.level.getRoomAt(this.playerPos.x, this.playerPos.z);
    if (room) {
      this.currentRoomId = room.id;
      this.currentRoomName = room.name;
      this.inventory.visitedRooms.add(room.id);
    }

    // Player rig positioning & procedural walk bob
    this.playerRig.root.position.set(this.playerPos.x, 0, this.playerPos.z);
    this.playerRig.root.rotation.y = this.yaw;
    const legSwing = Math.sin(this.walkAnim) * 0.42;
    this.playerRig.leftLeg.rotation.x = legSwing;
    this.playerRig.rightLeg.rotation.x = -legSwing;
    this.playerRig.rightArm.rotation.x = inp.aim ? this.pitch + 0.08 : this.pitch * 0.55 - 0.12;

    // Over-the-shoulder camera with TWO-STAGE wall/door/prop collision spring-arm raycast
    this.kickFovPunch = Math.max(0, this.kickFovPunch - dt * 28);
    const targetFov = (inp.aim ? config.player.aimFov : config.player.fov) + this.kickFovPunch;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 11));
    this.camera.updateProjectionMatrix();

    const off = inp.aim ? config.player.aimCameraOffset : config.player.cameraOffset;
    const spineOrigin = new THREE.Vector3(this.playerPos.x, off.up, this.playerPos.z);
    const desiredPivot = new THREE.Vector3(
      this.playerPos.x + right.x * off.right,
      off.up,
      this.playerPos.z + right.z * off.right
    );
    const camObstacles = new Set<'wall' | 'door' | 'prop'>(['wall', 'door', 'prop']);

    // Stage 1: ensure shoulder pivot itself never clips into a right-hand wall/corner
    const pivotRay = this.collision.raycastSegment(spineOrigin, desiredPivot, camObstacles);
    const safePivot = pivotRay.hit
      ? spineOrigin.clone().lerp(pivotRay.point, Math.max(0, pivotRay.t - 0.18))
      : desiredPivot;

    const camDir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      -Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    ).normalize();
    const desiredCam = safePivot.clone().addScaledVector(camDir, off.back);
    desiredCam.y = THREE.MathUtils.clamp(desiredCam.y, 0.55, 3.25);

    // Stage 2: raycast back from safePivot to desired camera position with smooth spring-arm recovery
    const camRay = this.collision.raycastSegment(safePivot, desiredCam, camObstacles);
    const targetCamDist = camRay.hit
      ? Math.max(0.28, safePivot.distanceTo(camRay.point) - 0.24)
      : off.back;
    const lerpRate = targetCamDist < this.smoothCamDist ? 24 : 9;
    this.smoothCamDist = THREE.MathUtils.lerp(this.smoothCamDist, targetCamDist, Math.min(1, dt * lerpRate));

    const safeDir = desiredCam.clone().sub(safePivot).normalize();
    this.camera.position.copy(safePivot).addScaledVector(safeDir, this.smoothCamDist);
    this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, 0.52, 3.3);

    // Subtle walk bob + recoil/kick shake
    if (moveMag > 0.1) {
      this.camera.position.y += Math.sin(this.walkAnim * 2) * (inp.aim ? 0.01 : 0.025);
    }
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      this.camera.position.x += (Math.random() - 0.5) * this.shakeStrength;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeStrength;
    }

    const lookTarget = this.camera.position.clone().add(
      new THREE.Vector3(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch)
      ).multiplyScalar(12)
    );
    this.camera.lookAt(lookTarget);

    // Flashlight follows shoulder & aim direction
    this.flashlight.intensity = this.flashlightOn ? 26 * (0.45 + 0.55 * (this.battery / 100)) : 0;
    this.flashlight.position.copy(this.playerPos).add(new THREE.Vector3(0, 1.48, 0)).addScaledVector(right, 0.24);
    this.flashlightTarget.position.copy(lookTarget);

    // Laser sight while aiming ranged weapon
    const activeWep = this.inventory.getWeaponDef();
    if (inp.aim && activeWep.type === 'ranged') {
      const muzzlePos = new THREE.Vector3();
      this.playerRig.muzzlePoint.getWorldPosition(muzzlePos);
      const endPos = muzzlePos.clone().addScaledVector(
        new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion),
        18
      );
      const hit = this.collision.raycastSegment(muzzlePos, endPos, new Set(['wall', 'door', 'prop']));
      this.laserGeo.setFromPoints([muzzlePos, hit.hit ? hit.point : endPos]);
      this.laserLine.visible = true;
    } else {
      this.laserLine.visible = false;
    }

    // Reloading
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const loaded = this.inventory.reload();
        if (loaded > 0) this.hud.showToast(`Şarjör dolduruldu (+${loaded})`, 1.4);
      }
    } else if (inp.reloadPressed && activeWep.type === 'ranged') {
      const maxMag = this.inventory.getMaxMag(activeWep.id);
      const curMag = this.inventory.ammoInMag[activeWep.id] ?? 0;
      if (curMag < maxMag && this.inventory.getCount(activeWep.ammoItem) > 0) {
        this.reloadTimer = this.inventory.getReloadTime(activeWep.id);
        this.audio.playReload();
        this.hud.showToast('Şarjör değiştiriliyor...', this.reloadTimer);
      }
    }

    // Firing
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (inp.firePressed && this.fireCooldown <= 0 && this.reloadTimer <= 0) {
      const muzzlePos = new THREE.Vector3();
      this.playerRig.muzzlePoint.getWorldPosition(muzzlePos);
      const res = this.combat.fireWeapon(
        this.camera,
        inp.aim,
        muzzlePos,
        this.enemies,
        (pos, rad) => this.notifyNoise(pos, rad),
        (dead) => this.onEnemyKilled(dead)
      );
      if (res.fired) {
        this.fireCooldown = activeWep.fireRate;
        this.pitch = Math.min(0.72, this.pitch + activeWep.recoil);
        this.shakeTime = 0.08;
        this.shakeStrength = activeWep.id === 'shotgun' ? 0.09 : 0.03;
        if (res.hitEnemy) this.hud.triggerHitMarker(res.weakPoint);
        if (res.staggered) this.hud.showToast('Sersemledi! Yaklaş ve [E] TEKME at!', 1.8);
      } else if (res.message) {
        this.hud.showToast(res.message, 1.8);
      }
    }

    // Context interaction / Kick finisher
    this.currentContext = this.interact.findBestTarget(this.playerPos, this.currentRoomId, this.enemies, this.flags);
    if (inp.interactPressed) this.handleContextInteract();

    // Update enemies
    let nearestDist = 99;
    const aiCounts: Record<string, number> = {};
    for (const e of this.enemies) {
      e.update(dt, this.playerPos, this.flashlightOn, this.collision, this.audio, (dmg) => {
        this.hp = Math.max(0, this.hp - dmg);
        this.damageFlash = 1.0;
        this.shakeTime = 0.22;
        this.shakeStrength = 0.12;
        this.audio.playKick();
        if (this.hp <= 0) this.setPhase('gameover');
      });
      if (e.active && e.state !== 'dead') {
        nearestDist = Math.min(nearestDist, e.pos.distanceTo(this.playerPos));
        aiCounts[e.state] = (aiCounts[e.state] ?? 0) + 1;
      }
    }

    this.audio.update(dt, nearestDist, this.hp / config.player.maxHp);

    // Objective text
    const haveF1 = this.inventory.hasItem('fuse_1') ? 1 : 0;
    const haveF2 = this.inventory.hasItem('fuse_2') ? 1 : 0;
    const haveCard = this.inventory.hasItem('access_card') ? 1 : 0;
    const objText =
      haveF1 + haveF2 === 2 && haveCard === 1
        ? 'GİRİŞ HOLÜNE DÖN VE KAÇ!'
        : `Sigorta ${haveF1 + haveF2}/2 · Kart ${haveCard}/1`;

    this.hud.update(dt, {
      roomName: this.currentRoomName,
      objectiveText: objText,
      hp: this.hp,
      maxHp: config.player.maxHp,
      battery: this.battery,
      scrap: this.inventory.getScrap(),
      weaponName: activeWep.name,
      ammoMag: activeWep.type === 'melee' ? '∞' : String(this.inventory.ammoInMag[activeWep.id] ?? 0),
      ammoReserve: activeWep.type === 'melee' ? 'YAKIN' : `/ ${this.inventory.getCount(activeWep.ammoItem)}`,
      aiming: inp.aim,
      context: this.currentContext,
      showLockHint: !this.input.pointerLocked && this.settings.touchEnabled !== 'on'
    });

    const aiSummary = Object.entries(aiCounts).map(([k, v]) => `${k}:${v}`).join(' ');
    this.debug.update(dt, {
      room: this.currentRoomId,
      x: this.playerPos.x,
      z: this.playerPos.z,
      enemiesAlive: this.enemies.filter((e) => e.active && e.state !== 'dead').length,
      aiSummary: aiSummary || 'none',
      flags: [...this.flags],
      boxes: this.collision.boxes.length,
      pointerLocked: this.input.pointerLocked
    });
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.input.dispose();
    this.retro.dispose();
  }
}
