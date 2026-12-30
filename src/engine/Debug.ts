export class DebugOverlay {
  private el: HTMLDivElement;
  private visible = false;
  private frames = 0;
  private accum = 0;
  private fps = 60;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'debug-overlay hidden';
    parent.appendChild(this.el);
  }

  public toggle(): void {
    this.visible = !this.visible;
    this.el.classList.toggle('hidden', !this.visible);
  }

  public update(dt: number, info: {
    room: string;
    x: number;
    z: number;
    enemiesAlive: number;
    aiSummary: string;
    flags: string[];
    boxes: number;
    pointerLocked: boolean;
  }): void {
    this.frames++;
    this.accum += dt;
    if (this.accum >= 0.4) {
      this.fps = Math.round(this.frames / this.accum);
      this.frames = 0;
      this.accum = 0;
    }
    if (!this.visible) return;
    this.el.textContent = [
      `FPS: ${this.fps}`,
      `ODA: ${info.room}`,
      `KONUM: ${info.x.toFixed(2)}, ${info.z.toFixed(2)}`,
      `AABB: ${info.boxes}  LOCK: ${info.pointerLocked ? 'ON' : 'OFF'}`,
      `DÜŞMAN: ${info.enemiesAlive} (${info.aiSummary})`,
      `FLAG: ${info.flags.join(', ') || '-'}`
    ].join('\n');
  }
}
