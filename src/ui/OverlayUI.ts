import notesData from '../data/notes.json';
import config from '../data/config.json';
import type { MapData, NoteDef, UpgradeLevels, WeaponId } from '../types';
import { InventorySystem } from '../systems/InventorySystem';
import { BuiltDoor } from '../systems/LevelBuilder';

const NOTES = notesData as Record<string, NoteDef>;

export interface OverlayCallbacks {
  onClose: () => void;
  onUseItem: (itemId: string) => void;
  onSelectWeapon: (weaponId: WeaponId) => void;
  onUpgrade: (stat: keyof UpgradeLevels) => void;
  onKeypadSubmit: (code: string) => boolean;
}

export class OverlayUI {
  private invEl: HTMLDivElement;
  private benchEl: HTMLDivElement;
  private keypadEl: HTMLDivElement;
  private noteEl: HTMLDivElement;
  private keypadCode = '';

  constructor(
    parent: HTMLElement,
    private map: MapData,
    private inventory: InventorySystem,
    private cb: OverlayCallbacks
  ) {
    // CRT Inventory & Live 2D Vector Map
    this.invEl = document.createElement('div');
    this.invEl.className = 'overlay-screen hidden';
    parent.appendChild(this.invEl);

    // Workbench
    this.benchEl = document.createElement('div');
    this.benchEl.className = 'overlay-screen hidden';
    parent.appendChild(this.benchEl);

    // Keypad Locker
    this.keypadEl = document.createElement('div');
    this.keypadEl.className = 'overlay-screen hidden';
    parent.appendChild(this.keypadEl);

    // Note Reader
    this.noteEl = document.createElement('div');
    this.noteEl.className = 'overlay-screen hidden';
    parent.appendChild(this.noteEl);
  }

  public hideAll(): void {
    this.invEl.classList.add('hidden');
    this.benchEl.classList.add('hidden');
    this.keypadEl.classList.add('hidden');
    this.noteEl.classList.add('hidden');
  }

  public showInventory(
    playerPos: { x: number; z: number },
    doors: BuiltDoor[],
    flags: Set<string>,
    playerYaw = 0
  ): void {
    this.hideAll();
    this.invEl.classList.remove('hidden');

    const itemCards = Object.entries(this.inventory.items)
      .map(([id, qty]) => {
        const def = this.inventory.getItemDef(id);
        const usable = def?.type === 'heal' || def?.type === 'battery';
        return `<button class="inv-slot" data-item="${id}" title="${def?.description ?? ''}">
          <span style="color:${def?.color ?? '#fff'};font-weight:700;">${def?.name ?? id}</span>
          <span class="qty">x${qty}${usable ? ' · KULLAN' : ''}</span>
        </button>`;
      })
      .join('');

    const weaponBtns = (['pistol', 'shotgun', 'knife'] as WeaponId[])
      .filter((w) => this.inventory.unlockedWeapons.has(w))
      .map((w, idx) => {
        const def = this.inventory.getWeaponDef(w);
        const active = this.inventory.activeWeapon === w;
        return `<button class="btn small" data-weapon="${w}" style="${active ? 'border-color:#7cff9c;color:#7cff9c;' : ''}">[${idx + 1}] ${def.shortName}</button>`;
      })
      .join('');

    const noteBtns = [...this.inventory.notesRead]
      .map((nid) => {
        const n = NOTES[nid];
        if (!n) return '';
        return `<button class="note-btn" data-note="${nid}">▸ ${n.title}</button>`;
      })
      .join('');

    const mapSvg = this.buildMapSvg(playerPos, doors, flags, playerYaw);

    this.invEl.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h2 class="panel-title">CRT ÇANTA & KARAKOL-09 HARİTASI</h2>
          <button class="btn small" id="inv-close">KAPAT [TAB]</button>
        </div>
        <div class="crt-grid">
          <div>
            <div style="font-size:11px;color:#7f948e;margin-bottom:6px;letter-spacing:0.14em;">HIZLI SİLAH</div>
            <div style="display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap;">${weaponBtns}</div>
            <div style="font-size:11px;color:#7f948e;margin-bottom:6px;letter-spacing:0.14em;">ENVANTER</div>
            <div class="inv-slots">${itemCards || '<span style="color:#7f948e;font-size:12px;">Çanta boş.</span>'}</div>
            <div style="font-size:11px;color:#7f948e;margin-top:14px;letter-spacing:0.14em;">OKUNAN NOTLAR</div>
            <div class="notes-list">${noteBtns || '<span style="color:#7f948e;font-size:12px;">Henüz not yok.</span>'}</div>
          </div>
          <div>
            <div style="font-size:11px;color:#7f948e;margin-bottom:6px;letter-spacing:0.14em;">OTOMATİK HARİTA</div>
            ${mapSvg}
            <div style="display:flex;gap:12px;font-size:10px;color:#93aba3;margin-top:6px;flex-wrap:wrap;">
              <span><b style="color:#4ee38b;">■</b> Açık</span>
              <span><b style="color:#e03a2f;">■</b> Kilitli</span>
              <span><b style="color:#f4b96e;">▲</b> Yönün</span>
              <span><b style="color:#7cff9c;">★</b> Kayıt</span>
              <span><b style="color:#ff6a55;">EXIT</b> Çıkış</span>
            </div>
          </div>
        </div>
      </div>
    `;

    this.invEl.querySelector('#inv-close')!.addEventListener('click', () => this.cb.onClose());
    this.invEl.querySelectorAll('[data-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.item!;
        this.cb.onUseItem(id);
        this.showInventory(playerPos, doors, flags, playerYaw);
      });
    });
    this.invEl.querySelectorAll('[data-weapon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onSelectWeapon((btn as HTMLElement).dataset.weapon as WeaponId);
        this.showInventory(playerPos, doors, flags, playerYaw);
      });
    });
    this.invEl.querySelectorAll('[data-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.showNote((btn as HTMLElement).dataset.note!);
      });
    });
  }

  private buildMapSvg(
    playerPos: { x: number; z: number },
    doors: BuiltDoor[],
    flags: Set<string>,
    playerYaw: number
  ): string {
    const minX = -16, maxX = 23, minZ = -26, maxZ = 20;
    const vbW = maxX - minX;
    const vbH = maxZ - minZ;

    const roomsSvg = this.map.rooms
      .map((r) => {
        const visited = this.inventory.visitedRooms.has(r.id);
        if (!visited) {
          return `<rect x="${r.x}" y="${r.z}" width="${r.w}" height="${r.d}" fill="rgba(10,20,16,0.45)" stroke="#234237" stroke-width="0.2" stroke-dasharray="0.9 0.7"/>`;
        }
        return `<rect x="${r.x}" y="${r.z}" width="${r.w}" height="${r.d}" fill="#12271f" stroke="#43d485" stroke-width="0.34"/>
        <rect x="${r.x + 0.6}" y="${r.z + r.d / 2 - 1.25}" width="${r.w - 1.2}" height="2.4" rx="0.4" fill="rgba(7,18,14,0.72)"/>
        <text x="${r.x + r.w / 2}" y="${r.z + r.d / 2 + 0.38}" fill="#9dffc0" font-size="1.28" font-weight="bold" text-anchor="middle" font-family="monospace">${r.name}</text>`;
      })
      .join('');

    const doorsSvg = doors
      .map((d) => {
        const unlocked =
          d.def.lockType === 'none' ||
          (d.def.lockType === 'power' && flags.has(d.def.unlockFlag ?? 'power_on')) ||
          (d.def.lockType === 'shortcut' && flags.has(d.def.unlockFlag ?? 'shortcut_open')) ||
          d.isOpen;
        const col = unlocked ? '#4ee38b' : '#ff4d40';
        const w = d.def.axis === 'x' ? 2.5 : 0.9;
        const h = d.def.axis === 'z' ? 2.5 : 0.9;
        const exitLabel = d.def.lockType === 'exit'
          ? `<text x="${d.def.x}" y="${d.def.z + 1.9}" fill="#ff7366" font-size="1.2" font-weight="bold" text-anchor="middle" font-family="monospace">EXIT</text>`
          : '';
        return `<rect x="${d.def.x - w / 2}" y="${d.def.z - h / 2}" width="${w}" height="${h}" fill="${col}" stroke="#07120e" stroke-width="0.18"/>${exitLabel}`;
      })
      .join('');

    const saveTerm = this.map.interactables.find((i) => i.type === 'save_terminal');
    const saveSvg = saveTerm && this.inventory.visitedRooms.has(saveTerm.room)
      ? `<text x="${saveTerm.x}" y="${saveTerm.z + 0.6}" fill="#7cff9c" font-size="2.3" text-anchor="middle">★</text>`
      : '';

    // Player facing arrow (yaw=0 points toward -Z / up on map)
    const deg = -(playerYaw * 180) / Math.PI;
    const playerArrow = `<g transform="translate(${playerPos.x}, ${playerPos.z}) rotate(${deg})">
      <polygon points="0,-1.45 1.0,1.05 0,0.45 -1.0,1.05" fill="#f4b96e" stroke="#000" stroke-width="0.22"/>
    </g>`;

    return `<svg class="map-svg" viewBox="${minX} ${minZ} ${vbW} ${vbH}">${roomsSvg}${doorsSvg}${saveSvg}${playerArrow}</svg>`;
  }

  public showWorkbench(): void {
    this.hideAll();
    this.benchEl.classList.remove('hidden');

    const stats: { key: keyof UpgradeLevels; label: string; desc: string }[] = [
      { key: 'damage', label: 'ATEŞ GÜCÜ', desc: 'Tüm silah hasarını +%22 artırır' },
      { key: 'capacity', label: 'ŞARJÖR', desc: 'Şarjör kapasitesini +2 artırır' },
      { key: 'reload', label: 'DOLDURMA', desc: 'Şarjör değiştirme hızını artırır' },
      { key: 'kick', label: 'TEKME GÜCÜ', desc: 'Bitirici tekme hasarını artırır' }
    ];

    const scrap = this.inventory.getScrap();
    const cards = stats
      .map((s) => {
        const lvl = this.inventory.upgrades[s.key];
        const cost = this.inventory.getUpgradeCost(s.key);
        const canAfford = cost !== null && scrap >= cost;
        return `<div class="upgrade-card">
          <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
            <strong style="color:#f4b96e;">${s.label}</strong>
            <span style="color:#7cff9c;">SV ${lvl}/${config.workbench.maxLevel}</span>
          </div>
          <div style="font-size:11px;color:#8fa39d;margin-bottom:10px;">${s.desc}</div>
          <button class="btn small" data-upg="${s.key}" ${!canAfford ? 'disabled' : ''}>
            ${cost === null ? 'MAKSİMUM' : `GELİŞTİR (${cost} Hurda)`}
          </button>
        </div>`;
      })
      .join('');

    this.benchEl.innerHTML = `
      <div class="panel" style="max-width:560px;">
        <div class="panel-header">
          <h2 class="panel-title">GELİŞTİRME TEZGAHI</h2>
          <button class="btn small" id="bench-close">KAPAT</button>
        </div>
        <div style="margin-bottom:12px;color:#b49a74;font-size:13px;">Mevcut Hurda: <strong>${scrap}</strong></div>
        <div class="upgrade-grid">${cards}</div>
      </div>
    `;

    this.benchEl.querySelector('#bench-close')!.addEventListener('click', () => this.cb.onClose());
    this.benchEl.querySelectorAll('[data-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onUpgrade((btn as HTMLElement).dataset.upg as keyof UpgradeLevels);
        this.showWorkbench();
      });
    });
  }

  public showKeypad(): void {
    this.hideAll();
    this.keypadCode = '';
    this.keypadEl.classList.remove('hidden');

    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'SİL', '0', 'OK'];
    this.keypadEl.innerHTML = `
      <div class="panel" style="max-width:300px;">
        <div class="panel-header">
          <h2 class="panel-title">ŞİFRELİ DOLAP</h2>
          <button class="btn small" id="kp-close">X</button>
        </div>
        <div class="keypad-display" id="kp-disp">---</div>
        <div class="keypad-grid">
          ${keys.map((k) => `<button class="btn" data-kp="${k}">${k}</button>`).join('')}
        </div>
      </div>
    `;

    const disp = this.keypadEl.querySelector('#kp-disp')!;
    const refresh = () => {
      disp.textContent = this.keypadCode.padEnd(3, '-');
    };

    this.keypadEl.querySelector('#kp-close')!.addEventListener('click', () => this.cb.onClose());
    this.keypadEl.querySelectorAll('[data-kp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = (btn as HTMLElement).dataset.kp!;
        if (k === 'SİL') {
          this.keypadCode = this.keypadCode.slice(0, -1);
          refresh();
        } else if (k === 'OK') {
          const ok = this.cb.onKeypadSubmit(this.keypadCode);
          if (!ok) {
            this.keypadCode = '';
            disp.textContent = 'ERR';
            setTimeout(refresh, 420);
          }
        } else if (this.keypadCode.length < 3) {
          this.keypadCode += k;
          refresh();
        }
      });
    });
  }

  public showNote(noteId: string): void {
    const note = NOTES[noteId];
    if (!note) return;
    this.inventory.notesRead.add(noteId);
    this.hideAll();
    this.noteEl.classList.remove('hidden');

    const body = note.body.replace('{{LOCKER_CODE}}', this.map.lockerCode);
    this.noteEl.innerHTML = `
      <div class="panel" style="max-width:520px;">
        <div class="panel-header">
          <h2 class="panel-title">${note.title}</h2>
          <button class="btn small" id="note-close">KAPAT</button>
        </div>
        <div style="font-size:11px;color:#f4b96e;margin-bottom:10px;">${note.author}</div>
        <p style="white-space:pre-line;line-height:1.6;font-size:13px;color:#dce5e1;margin:0;">${body}</p>
      </div>
    `;
    this.noteEl.querySelector('#note-close')!.addEventListener('click', () => this.cb.onClose());
  }
}
