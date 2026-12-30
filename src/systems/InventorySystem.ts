import config from '../data/config.json';
import itemsData from '../data/items.json';
import weaponsData from '../data/weapons.json';
import type { ItemDef, UpgradeLevels, WeaponDef, WeaponId } from '../types';

const ITEMS = itemsData as Record<string, ItemDef>;
const WEAPONS = weaponsData as Record<WeaponId, WeaponDef>;

export class InventorySystem {
  public items: Record<string, number> = {};
  public unlockedWeapons: Set<WeaponId> = new Set(['pistol', 'knife']);
  public activeWeapon: WeaponId = 'pistol';
  public ammoInMag: Record<string, number> = { pistol: 10, shotgun: 5 };
  public upgrades: UpgradeLevels = { damage: 0, capacity: 0, reload: 0, kick: 0 };
  public notesRead: Set<string> = new Set();
  public visitedRooms: Set<string> = new Set(['entrance']);

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.items = {
      ammo_pistol: 18,
      serum: 1,
      scrap: 10
    };
    this.unlockedWeapons = new Set(['pistol', 'knife']);
    this.activeWeapon = 'pistol';
    this.ammoInMag = {
      pistol: WEAPONS.pistol.magSize,
      shotgun: WEAPONS.shotgun.magSize
    };
    this.upgrades = { damage: 0, capacity: 0, reload: 0, kick: 0 };
    this.notesRead = new Set();
    this.visitedRooms = new Set(['entrance']);
  }

  public getItemDef(id: string): ItemDef | undefined {
    return ITEMS[id];
  }

  public getWeaponDef(id: WeaponId = this.activeWeapon): WeaponDef {
    return WEAPONS[id];
  }

  public getCount(itemId: string): number {
    return this.items[itemId] ?? 0;
  }

  public hasItem(itemId: string): boolean {
    return this.getCount(itemId) > 0;
  }

  public addItem(itemId: string, amount = 1): void {
    if (itemId === 'weapon_shotgun') {
      this.unlockedWeapons.add('shotgun');
      if ((this.ammoInMag.shotgun ?? 0) === 0) {
        this.ammoInMag.shotgun = this.getMaxMag('shotgun');
      }
      return;
    }
    const def = ITEMS[itemId];
    const max = def ? def.maxStack : 99;
    this.items[itemId] = Math.min(max, (this.items[itemId] ?? 0) + amount);
  }

  public consumeItem(itemId: string, amount = 1): boolean {
    const cur = this.getCount(itemId);
    if (cur < amount) return false;
    const next = cur - amount;
    if (next <= 0) delete this.items[itemId];
    else this.items[itemId] = next;
    return true;
  }

  public getMaxMag(weaponId: WeaponId): number {
    const w = WEAPONS[weaponId];
    if (w.type === 'melee') return 0;
    return w.magSize + this.upgrades.capacity * config.workbench.bonuses.capacityPerLevel;
  }

  public getReloadTime(weaponId: WeaponId): number {
    const w = WEAPONS[weaponId];
    if (w.type === 'melee') return 0;
    const factor = Math.max(0.45, 1 - this.upgrades.reload * config.workbench.bonuses.reloadFactorPerLevel);
    return w.reloadTime * factor;
  }

  public getDamageMultiplier(): number {
    return 1 + this.upgrades.damage * config.workbench.bonuses.damagePerLevel;
  }

  public getKickDamage(): number {
    return config.player.kickDamage + this.upgrades.kick * config.workbench.bonuses.kickDamagePerLevel;
  }

  public getUpgradeCost(stat: keyof UpgradeLevels): number | null {
    const lvl = this.upgrades[stat];
    if (lvl >= config.workbench.maxLevel) return null;
    return config.workbench.costs[stat][lvl];
  }

  public upgrade(stat: keyof UpgradeLevels): boolean {
    const cost = this.getUpgradeCost(stat);
    if (cost === null) return false;
    if (!this.consumeItem('scrap', cost)) return false;
    this.upgrades[stat]++;
    if (stat === 'capacity') {
      this.ammoInMag.pistol = Math.min(this.getMaxMag('pistol'), (this.ammoInMag.pistol ?? 0) + 2);
      this.ammoInMag.shotgun = Math.min(this.getMaxMag('shotgun'), (this.ammoInMag.shotgun ?? 0) + 1);
    }
    return true;
  }

  public reload(weaponId: WeaponId = this.activeWeapon): number {
    const w = WEAPONS[weaponId];
    if (w.type === 'melee' || !w.ammoItem) return 0;
    const maxMag = this.getMaxMag(weaponId);
    const current = this.ammoInMag[weaponId] ?? 0;
    const needed = maxMag - current;
    if (needed <= 0) return 0;
    const reserve = this.getCount(w.ammoItem);
    const load = Math.min(needed, reserve);
    if (load <= 0) return 0;
    this.consumeItem(w.ammoItem, load);
    this.ammoInMag[weaponId] = current + load;
    return load;
  }

  public getScrap(): number {
    return this.getCount('scrap');
  }
}
