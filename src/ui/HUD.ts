import type { ContextTarget } from '../systems/InteractionSystem';

export class HUD {
  public readonly el: HTMLDivElement;
  private roomEl: HTMLDivElement;
  private objEl: HTMLDivElement;
  private hpFill: HTMLDivElement;
  private hpText: HTMLSpanElement;
  private batFill: HTMLDivElement;
  private batText: HTMLSpanElement;
  private scrapText: HTMLDivElement;
  private weaponNameEl: HTMLDivElement;
  private ammoMainEl: HTMLDivElement;
  private ammoSubEl: HTMLDivElement;
  private crosshairEl: HTMLDivElement;
  private hitMarkerEl: HTMLDivElement;
  private contextEl: HTMLDivElement;
  private toastEl: HTMLDivElement;
  private lockHintEl: HTMLDivElement;
  private hitTimer = 0;
  private toastTimer = 0;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hud hidden';
    this.el.innerHTML = `
      <div class="hud-top-left">
        <span>KONUM</span>
        <strong id="hud-room">Giriş Holü</strong>
      </div>
      <div class="hud-top-right" id="hud-obj">2 Sigorta + 1 Erişim Kartı</div>
      <div class="crosshair" id="hud-crosshair"></div>
      <div class="hit-marker" id="hud-hit"></div>
      <div class="context-prompt hidden" id="hud-context"></div>
      <div class="toast hidden" id="hud-toast"></div>
      <div class="lock-hint hidden" id="hud-lockhint">Bakış için ekrana tıkla · [Tab] Çanta/Harita · [Esc] Duraklat</div>
      <div class="hud-bottom-left">
        <div class="bar-row">
          <span class="bar-label">CAN</span>
          <div class="bar-track"><div class="bar-fill hp healthy" id="hud-hp-fill"></div></div>
          <span id="hud-hp-text">100</span>
        </div>
        <div class="bar-row">
          <span class="bar-label">PİL</span>
          <div class="bar-track"><div class="bar-fill bat" id="hud-bat-fill"></div></div>
          <span id="hud-bat-text">100</span>
        </div>
        <div class="bar-row" style="color:#b49a74;">
          <span class="bar-label">HRD</span>
          <div id="hud-scrap">0 Hurda</div>
        </div>
      </div>
      <div class="hud-bottom-right">
        <div class="weapon-name" id="hud-wname">M9-K TABANCA</div>
        <div class="ammo-readout" id="hud-ammo-main">10</div>
        <div class="ammo-sub" id="hud-ammo-sub">/ 18</div>
      </div>
    `;
    parent.appendChild(this.el);

    this.roomEl = this.el.querySelector('#hud-room')!;
    this.objEl = this.el.querySelector('#hud-obj')!;
    this.hpFill = this.el.querySelector('#hud-hp-fill')!;
    this.hpText = this.el.querySelector('#hud-hp-text')!;
    this.batFill = this.el.querySelector('#hud-bat-fill')!;
    this.batText = this.el.querySelector('#hud-bat-text')!;
    this.scrapText = this.el.querySelector('#hud-scrap')!;
    this.weaponNameEl = this.el.querySelector('#hud-wname')!;
    this.ammoMainEl = this.el.querySelector('#hud-ammo-main')!;
    this.ammoSubEl = this.el.querySelector('#hud-ammo-sub')!;
    this.crosshairEl = this.el.querySelector('#hud-crosshair')!;
    this.hitMarkerEl = this.el.querySelector('#hud-hit')!;
    this.contextEl = this.el.querySelector('#hud-context')!;
    this.toastEl = this.el.querySelector('#hud-toast')!;
    this.lockHintEl = this.el.querySelector('#hud-lockhint')!;
  }

  public setVisible(v: boolean): void {
    this.el.classList.toggle('hidden', !v);
  }

  public showToast(msg: string, duration = 2.6): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    this.toastTimer = duration;
  }

  public triggerHitMarker(weakPoint: boolean): void {
    this.hitMarkerEl.style.borderColor = weakPoint ? '#ffae36' : '#f0f0f0';
    this.hitMarkerEl.classList.add('show');
    this.hitTimer = 0.14;
  }

  public update(
    dt: number,
    state: {
      roomName: string;
      objectiveText: string;
      hp: number;
      maxHp: number;
      battery: number;
      scrap: number;
      weaponName: string;
      ammoMag: string;
      ammoReserve: string;
      aiming: boolean;
      context: ContextTarget;
      showLockHint: boolean;
    }
  ): void {
    this.roomEl.textContent = state.roomName;
    this.objEl.textContent = state.objectiveText;
    const hpPct = Math.max(0, Math.min(100, (state.hp / state.maxHp) * 100));
    this.hpFill.style.width = `${hpPct}%`;
    this.hpFill.classList.toggle('healthy', hpPct > 45);
    this.hpText.textContent = String(Math.ceil(state.hp));

    const batPct = Math.max(0, Math.min(100, state.battery));
    this.batFill.style.width = `${batPct}%`;
    this.batText.textContent = String(Math.round(batPct));

    this.scrapText.textContent = `${state.scrap} Hurda`;
    this.weaponNameEl.textContent = state.weaponName.toUpperCase();
    this.ammoMainEl.textContent = state.ammoMag;
    this.ammoSubEl.textContent = state.ammoReserve;
    this.crosshairEl.classList.toggle('aiming', state.aiming);
    this.lockHintEl.classList.toggle('hidden', !state.showLockHint);

    if (state.context) {
      this.contextEl.classList.remove('hidden');
      this.contextEl.classList.toggle('kick', state.context.kind === 'kick');
      this.contextEl.textContent = `[E] ${state.context.label}`;
    } else {
      this.contextEl.classList.add('hidden');
    }

    if (this.hitTimer > 0) {
      this.hitTimer -= dt;
      if (this.hitTimer <= 0) this.hitMarkerEl.classList.remove('show');
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.add('hidden');
    }
  }
}
