import config from '../data/config.json';
import type { RenderMode, SettingsData } from '../types';

export interface MenuCallbacks {
  onStartNew: () => void;
  onContinue: () => void;
  onResume: () => void;
  onOpenInventory: () => void;
  onReturnTitle: () => void;
  onSettingsChanged: (s: SettingsData) => void;
}

export class Menus {
  private titleEl: HTMLDivElement;
  private pauseEl: HTMLDivElement;
  private settingsEl: HTMLDivElement;
  private endEl: HTMLDivElement;
  private continueBtn: HTMLButtonElement;
  private settingsReturn: 'title' | 'paused' = 'title';

  constructor(
    parent: HTMLElement,
    private settings: SettingsData,
    private cb: MenuCallbacks
  ) {
    // Title screen
    this.titleEl = document.createElement('div');
    this.titleEl.className = 'overlay-screen title-screen';
    this.titleEl.innerHTML = `
      <h1 class="game-logo">${config.title}</h1>
      <div class="game-subtitle">${config.subtitle}</div>
      <div class="menu-buttons">
        <button class="btn primary" id="btn-start">BAŞLA</button>
        <button class="btn" id="btn-continue">DEVAM ET</button>
        <button class="btn" id="btn-settings-title">AYARLAR</button>
      </div>
      <p style="margin-top:26px;font-size:11px;color:#7f948e;letter-spacing:0.12em;">
        WASD Hareket · Fare Bakış · Sağ Tık Nişan · Sol Tık Ateş · E Etkileşim/Tekme · Tab Çanta/Harita
      </p>
    `;
    parent.appendChild(this.titleEl);
    this.continueBtn = this.titleEl.querySelector('#btn-continue')!;

    this.titleEl.querySelector('#btn-start')!.addEventListener('click', () => this.cb.onStartNew());
    this.continueBtn.addEventListener('click', () => this.cb.onContinue());
    this.titleEl.querySelector('#btn-settings-title')!.addEventListener('click', () => this.openSettings('title'));

    // Pause screen
    this.pauseEl = document.createElement('div');
    this.pauseEl.className = 'overlay-screen hidden';
    this.pauseEl.innerHTML = `
      <div class="panel" style="max-width:360px;">
        <div class="panel-header"><h2 class="panel-title">DURAKLATILDI</h2></div>
        <div class="menu-buttons" style="width:100%;">
          <button class="btn primary" id="btn-resume">DEVAM ET</button>
          <button class="btn" id="btn-open-inv">ÇANTA VE HARİTA [TAB]</button>
          <button class="btn" id="btn-settings-pause">AYARLAR</button>
          <button class="btn" id="btn-to-title">ANA MENÜ</button>
        </div>
      </div>
    `;
    parent.appendChild(this.pauseEl);
    this.pauseEl.querySelector('#btn-resume')!.addEventListener('click', () => this.cb.onResume());
    this.pauseEl.querySelector('#btn-open-inv')!.addEventListener('click', () => this.cb.onOpenInventory());
    this.pauseEl.querySelector('#btn-settings-pause')!.addEventListener('click', () => this.openSettings('paused'));
    this.pauseEl.querySelector('#btn-to-title')!.addEventListener('click', () => this.cb.onReturnTitle());

    // Settings screen
    this.settingsEl = document.createElement('div');
    this.settingsEl.className = 'overlay-screen hidden';
    this.settingsEl.innerHTML = `
      <div class="panel" style="max-width:460px;">
        <div class="panel-header">
          <h2 class="panel-title">AYARLAR</h2>
          <button class="btn small" id="btn-settings-back">GERİ</button>
        </div>
        <div class="setting-row">
          <label>Çözünürlük Modu</label>
          <select id="set-mode">
            <option value="ps1">PS1 (240p)</option>
            <option value="ps2">PS2 (480p)</option>
            <option value="hd">Net HD</option>
          </select>
        </div>
        <div class="setting-row">
          <label>4×4 Bayer Dithering</label>
          <input type="checkbox" id="set-dither" />
        </div>
        <div class="setting-row">
          <label>Hafif PS1 Vertex Jitter</label>
          <input type="checkbox" id="set-jitter" />
        </div>
        <div class="setting-row">
          <label>Fare / Bakış Hassasiyeti</label>
          <input type="range" id="set-sens" min="0.4" max="2.2" step="0.1" />
        </div>
        <div class="setting-row">
          <label>Ses Düzeyi</label>
          <input type="range" id="set-vol" min="0" max="1" step="0.05" />
        </div>
        <div class="setting-row">
          <label>Dokunmatik Kontroller</label>
          <select id="set-touch">
            <option value="auto">Otomatik</option>
            <option value="on">Açık</option>
            <option value="off">Kapalı</option>
          </select>
        </div>
      </div>
    `;
    parent.appendChild(this.settingsEl);

    const modeSel = this.settingsEl.querySelector<HTMLSelectElement>('#set-mode')!;
    const ditherChk = this.settingsEl.querySelector<HTMLInputElement>('#set-dither')!;
    const jitterChk = this.settingsEl.querySelector<HTMLInputElement>('#set-jitter')!;
    const sensRng = this.settingsEl.querySelector<HTMLInputElement>('#set-sens')!;
    const volRng = this.settingsEl.querySelector<HTMLInputElement>('#set-vol')!;
    const touchSel = this.settingsEl.querySelector<HTMLSelectElement>('#set-touch')!;

    const push = () => {
      this.settings.renderMode = modeSel.value as RenderMode;
      this.settings.dithering = ditherChk.checked;
      this.settings.vertexJitter = jitterChk.checked;
      this.settings.sensitivity = Number(sensRng.value);
      this.settings.volume = Number(volRng.value);
      this.settings.touchEnabled = touchSel.value as 'auto' | 'on' | 'off';
      this.cb.onSettingsChanged({ ...this.settings });
    };

    [modeSel, ditherChk, jitterChk, sensRng, volRng, touchSel].forEach((el) => el.addEventListener('input', push));
    this.settingsEl.querySelector('#btn-settings-back')!.addEventListener('click', () => {
      this.settingsEl.classList.add('hidden');
      if (this.settingsReturn === 'title') this.titleEl.classList.remove('hidden');
      else this.pauseEl.classList.remove('hidden');
    });

    // End screen (Victory / Game Over)
    this.endEl = document.createElement('div');
    this.endEl.className = 'overlay-screen hidden';
    this.endEl.innerHTML = `
      <div class="panel" style="max-width:440px;text-align:center;">
        <h2 class="game-logo" id="end-title" style="font-size:36px;">BAĞLANTI KESİLDİ</h2>
        <p id="end-body" style="color:#a7b8b3;margin:14px 0 24px;font-size:13px;line-height:1.5;"></p>
        <div class="menu-buttons" style="width:100%;">
          <button class="btn primary" id="btn-end-restart" style="text-align:center;">YENİDEN BAŞLA</button>
          <button class="btn" id="btn-end-title" style="text-align:center;">ANA MENÜ</button>
        </div>
      </div>
    `;
    parent.appendChild(this.endEl);
    this.endEl.querySelector('#btn-end-restart')!.addEventListener('click', () => this.cb.onStartNew());
    this.endEl.querySelector('#btn-end-title')!.addEventListener('click', () => this.cb.onReturnTitle());
  }

  private openSettings(returnTo: 'title' | 'paused'): void {
    this.settingsReturn = returnTo;
    this.titleEl.classList.add('hidden');
    this.pauseEl.classList.add('hidden');
    this.settingsEl.classList.remove('hidden');

    (this.settingsEl.querySelector('#set-mode') as HTMLSelectElement).value = this.settings.renderMode;
    (this.settingsEl.querySelector('#set-dither') as HTMLInputElement).checked = this.settings.dithering;
    (this.settingsEl.querySelector('#set-jitter') as HTMLInputElement).checked = this.settings.vertexJitter;
    (this.settingsEl.querySelector('#set-sens') as HTMLInputElement).value = String(this.settings.sensitivity);
    (this.settingsEl.querySelector('#set-vol') as HTMLInputElement).value = String(this.settings.volume);
    (this.settingsEl.querySelector('#set-touch') as HTMLSelectElement).value = this.settings.touchEnabled;
  }

  public showTitle(hasSave: boolean): void {
    this.continueBtn.disabled = !hasSave;
    this.titleEl.classList.remove('hidden');
    this.pauseEl.classList.add('hidden');
    this.settingsEl.classList.add('hidden');
    this.endEl.classList.add('hidden');
  }

  public showPause(): void {
    this.titleEl.classList.add('hidden');
    this.pauseEl.classList.remove('hidden');
    this.settingsEl.classList.add('hidden');
    this.endEl.classList.add('hidden');
  }

  public showEnd(victory: boolean, subtitle: string): void {
    this.titleEl.classList.add('hidden');
    this.pauseEl.classList.add('hidden');
    this.settingsEl.classList.add('hidden');
    this.endEl.classList.remove('hidden');
    const t = this.endEl.querySelector<HTMLElement>('#end-title')!;
    t.textContent = victory ? 'KAÇIŞ BAŞARILI' : 'HAYATİ SİNYAL YOK';
    t.style.color = victory ? '#7cff9c' : '#e03a2f';
    this.endEl.querySelector<HTMLElement>('#end-body')!.textContent = subtitle;
  }

  public hideAll(): void {
    this.titleEl.classList.add('hidden');
    this.pauseEl.classList.add('hidden');
    this.settingsEl.classList.add('hidden');
    this.endEl.classList.add('hidden');
  }
}
