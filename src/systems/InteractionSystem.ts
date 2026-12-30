import * as THREE from 'three';
import config from '../data/config.json';
import { AudioEngine } from '../audio/AudioEngine';
import { BuiltDoor, BuiltInteractable, BuiltPickup, LevelBuilder } from './LevelBuilder';
import { EnemyEntity } from './EnemyAI';
import { InventorySystem } from './InventorySystem';

export type ContextTarget =
  | { kind: 'kick'; enemy: EnemyEntity; label: string }
  | { kind: 'pickup'; pickup: BuiltPickup; label: string }
  | { kind: 'door'; door: BuiltDoor; label: string }
  | { kind: 'interactable'; inter: BuiltInteractable; label: string }
  | null;

export class InteractionSystem {
  constructor(
    private level: LevelBuilder,
    private inventory: InventorySystem,
    private audio: AudioEngine
  ) {}

  public findBestTarget(
    playerPos: THREE.Vector3,
    playerRoomId: string,
    enemies: EnemyEntity[],
    flags: Set<string>
  ): ContextTarget {
    const range = config.player.interactRange;

    // 1. Staggered enemy finisher has top priority
    let bestKick: EnemyEntity | null = null;
    let bestKickDist = config.player.kickRange;
    for (const e of enemies) {
      if (!e.active || e.state !== 'staggered') continue;
      const d = Math.hypot(e.pos.x - playerPos.x, e.pos.z - playerPos.z);
      if (d <= bestKickDist) {
        bestKickDist = d;
        bestKick = e;
      }
    }
    if (bestKick) {
      return { kind: 'kick', enemy: bestKick, label: 'TEKME' };
    }

    // 2. Pickups
    let bestDist = range;
    let best: ContextTarget = null;
    for (const p of this.level.pickups) {
      if (p.picked) continue;
      const d = Math.hypot(p.def.x - playerPos.x, p.def.z - playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        const def = this.inventory.getItemDef(p.def.itemId);
        const amtText = p.def.amount > 1 ? ` (x${p.def.amount})` : '';
        best = { kind: 'pickup', pickup: p, label: `${def?.name ?? p.def.itemId}${amtText}` };
      }
    }

    // 3. Interactables
    for (const inter of this.level.interactables) {
      if (inter.used && (inter.def.type === 'power_switch' || inter.def.type === 'keypad_locker')) continue;
      const d = Math.hypot(inter.def.x - playerPos.x, inter.def.z - playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'interactable', inter, label: inter.def.label };
      }
    }

    // 4. Doors
    for (const door of this.level.doors) {
      const d = Math.hypot(door.def.x - playerPos.x, door.def.z - playerPos.z);
      if (d < Math.max(bestDist, 2.75) && d < 2.8) {
        let label = door.isOpen ? `${door.def.label} (Kapat)` : `${door.def.label} (Aç)`;
        if (!door.isOpen) {
          if (door.def.lockType === 'power' && !flags.has(door.def.unlockFlag ?? 'power_on')) {
            label = `${door.def.label} — Güç Yok`;
          } else if (door.def.lockType === 'shortcut' && !flags.has(door.def.unlockFlag ?? 'shortcut_open')) {
            label = playerRoomId === door.def.unlockFromRoom ? 'Kısayol Mandalını Aç' : 'İçeriden Kilitli';
          } else if (door.def.lockType === 'exit') {
            label = 'Dış Çıkış (2 Sigorta + Kart)';
          }
        }
        bestDist = d;
        best = { kind: 'door', door, label };
      }
    }

    return best;
  }

  public tryPickup(p: BuiltPickup): string {
    p.picked = true;
    p.group.visible = false;
    this.inventory.addItem(p.def.itemId, p.def.amount);
    this.audio.playPickup();
    const def = this.inventory.getItemDef(p.def.itemId);
    return `${def?.name ?? p.def.itemId} alındı${p.def.amount > 1 ? ` (x${p.def.amount})` : ''}`;
  }

  public tryDoor(
    door: BuiltDoor,
    playerRoomId: string,
    flags: Set<string>,
    onVictory: () => void
  ): string {
    if (door.def.lockType === 'exit') {
      const reqs = door.def.requiredItems ?? [];
      const missing = reqs.filter((id) => !this.inventory.hasItem(id));
      if (missing.length > 0) {
        this.audio.playClick();
        const names = missing.map((id) => this.inventory.getItemDef(id)?.name ?? id).join(', ');
        return `Eksik: ${names}`;
      }
      this.audio.playDoorSlam();
      this.level.setDoorOpen(door, true);
      onVictory();
      return 'Dış çıkış kapısı açıldı!';
    }

    if (door.def.lockType === 'power' && !flags.has(door.def.unlockFlag ?? 'power_on')) {
      this.audio.playClick();
      return 'Manyetik kilit kapalı. Jeneratör Odası şalterini aç.';
    }

    if (door.def.lockType === 'shortcut' && !flags.has(door.def.unlockFlag ?? 'shortcut_open')) {
      if (playerRoomId === door.def.unlockFromRoom) {
        flags.add(door.def.unlockFlag ?? 'shortcut_open');
        this.level.refreshDoorStatusColor(door, true);
        this.level.setDoorOpen(door, true);
        this.audio.playDoorSlam();
        return 'Kısayol mandalı açıldı!';
      } else {
        this.audio.playClick();
        return 'Kapı içeriden kilitli (Güvenlik Odası).';
      }
    }

    this.level.setDoorOpen(door, !door.isOpen);
    this.audio.playDoorSlam();
    return door.isOpen ? `${door.def.label} açıldı.` : `${door.def.label} kapatıldı.`;
  }
}
