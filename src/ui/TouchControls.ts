import { InputManager } from '../engine/InputManager';

export class TouchControls {
  public readonly el: HTMLDivElement;
  private knob: HTMLDivElement;
  private joyId: number | null = null;
  private joyCenter = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private enabled = false;

  constructor(parent: HTMLElement, private input: InputManager) {
    this.el = document.createElement('div');
    this.el.className = 'touch-controls hidden';
    this.el.innerHTML = `
      <div class="touch-joystick" id="t-joy"><div class="touch-knob" id="t-knob"></div></div>
      <div class="touch-look-zone" id="t-look"></div>
      <div class="touch-buttons">
        <button class="touch-btn" id="t-flash">FENER</button>
        <button class="touch-btn" id="t-reload">ŞARJÖR</button>
        <button class="touch-btn" id="t-inv">HARİTA</button>
        <button class="touch-btn" id="t-aim">NİŞAN</button>
        <button class="touch-btn kick" id="t-use">TEKME/E</button>
        <button class="touch-btn fire" id="t-fire">ATEŞ</button>
      </div>
    `;
    parent.appendChild(this.el);

    const joy = this.el.querySelector<HTMLDivElement>('#t-joy')!;
    this.knob = this.el.querySelector<HTMLDivElement>('#t-knob')!;
    const look = this.el.querySelector<HTMLDivElement>('#t-look')!;

    joy.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      const rect = joy.getBoundingClientRect();
      this.joyId = t.identifier;
      this.joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      this.updateJoy(t.clientX, t.clientY);
    }, { passive: false });

    joy.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joyId) this.updateJoy(t.clientX, t.clientY);
      }
    }, { passive: false });

    const endJoy = () => {
      this.joyId = null;
      this.input.touchMoveX = 0;
      this.input.touchMoveZ = 0;
      this.knob.style.transform = 'translate(0px, 0px)';
    };
    joy.addEventListener('touchend', endJoy);
    joy.addEventListener('touchcancel', endJoy);

    look.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this.lookId = t.identifier;
      this.lookLast = { x: t.clientX, y: t.clientY };
    }, { passive: false });

    look.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.lookId) {
          const dx = t.clientX - this.lookLast.x;
          const dy = t.clientY - this.lookLast.y;
          this.lookLast = { x: t.clientX, y: t.clientY };
          this.input.addTouchLook(dx * 2.2, dy * 2.0);
        }
      }
    }, { passive: false });

    const endLook = () => { this.lookId = null; };
    look.addEventListener('touchend', endLook);
    look.addEventListener('touchcancel', endLook);

    const bindTap = (id: string, fn: () => void) => {
      this.el.querySelector(id)!.addEventListener('touchstart', (e) => {
        e.preventDefault();
        fn();
      }, { passive: false });
    };

    bindTap('#t-flash', () => this.input.queueTouchAction('flashlight'));
    bindTap('#t-reload', () => this.input.queueTouchAction('reload'));
    bindTap('#t-inv', () => this.input.queueTouchAction('inventory'));
    bindTap('#t-use', () => this.input.queueTouchAction('interact'));

    const aimBtn = this.el.querySelector('#t-aim')!;
    aimBtn.addEventListener('touchstart', (e) => { e.preventDefault(); this.input.touchAim = true; }, { passive: false });
    aimBtn.addEventListener('touchend', () => { this.input.touchAim = false; });

    const fireBtn = this.el.querySelector('#t-fire')!;
    fireBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.input.touchFire = true;
      this.input.queueTouchAction('fire');
    }, { passive: false });
    fireBtn.addEventListener('touchend', () => { this.input.touchFire = false; });
  }

  private updateJoy(x: number, y: number): void {
    const maxR = 40;
    let dx = x - this.joyCenter.x;
    let dy = y - this.joyCenter.y;
    const len = Math.hypot(dx, dy);
    if (len > maxR) {
      dx = (dx / len) * maxR;
      dy = (dy / len) * maxR;
    }
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    this.input.touchMoveX = dx / maxR;
    this.input.touchMoveZ = dy / maxR;
  }

  public configure(mode: 'auto' | 'on' | 'off', playing: boolean): void {
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.enabled = mode === 'on' || (mode === 'auto' && isTouchDevice);
    this.el.classList.toggle('hidden', !(this.enabled && playing));
  }
}
