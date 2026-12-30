import * as THREE from 'three';

function makeCanvas(size = 128): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function noise(ctx: CanvasRenderingContext2D, size: number, amount: number, baseAlpha = 0.08): void {
  for (let i = 0; i < amount; i++) {
    const x = Math.floor(Math.random() * size);
    const y = Math.floor(Math.random() * size);
    const s = Math.random() > 0.7 ? 2 : 1;
    const dark = Math.random() > 0.45;
    ctx.fillStyle = dark ? `rgba(0,0,0,${baseAlpha + Math.random() * 0.14})` : `rgba(220,235,230,${baseAlpha * 0.6})`;
    ctx.fillRect(x, y, s, s);
  }
}

function makeConcrete(): HTMLCanvasElement {
  const s = 128;
  const [c, ctx] = makeCanvas(s);
  ctx.fillStyle = '#4f5754';
  ctx.fillRect(0, 0, s, s);
  // Tile seams
  ctx.strokeStyle = 'rgba(20,24,22,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, s - 2, s - 2);
  ctx.beginPath();
  ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s);
  ctx.moveTo(0, s / 2); ctx.lineTo(s, s / 2);
  ctx.stroke();
  // Wet puddles
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = 'rgba(26,38,38,0.34)';
    ctx.beginPath();
    ctx.ellipse(24 + Math.random() * 80, 24 + Math.random() * 80, 12 + Math.random() * 20, 8 + Math.random() * 14, Math.random(), 0, Math.PI * 2);
    ctx.fill();
  }
  // Oil/rust drips
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = 'rgba(72,48,32,0.28)';
    ctx.fillRect(Math.random() * s, Math.random() * s, 3 + Math.random() * 5, 2 + Math.random() * 6);
  }
  noise(ctx, s, 900, 0.08);
  return c;
}

function makeRustyWall(): HTMLCanvasElement {
  const s = 128;
  const [c, ctx] = makeCanvas(s);
  ctx.fillStyle = '#4e524e';
  ctx.fillRect(0, 0, s, s);
  // Sheet metal panels
  for (let x = 0; x < s; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? '#555a55' : '#494e4a';
    ctx.fillRect(x, 0, 31, s);
    ctx.fillStyle = 'rgba(15,18,16,0.65)';
    ctx.fillRect(x + 31, 0, 1, s);
    // Rivets
    ctx.fillStyle = '#2d312e';
    for (let y = 8; y < s; y += 22) {
      ctx.fillRect(x + 4, y, 2, 2);
      ctx.fillRect(x + 26, y, 2, 2);
    }
  }
  // Rust streaks from top & bottom
  for (let i = 0; i < 28; i++) {
    const rx = Math.random() * s;
    const h = 14 + Math.random() * 48;
    ctx.fillStyle = Math.random() > 0.4 ? 'rgba(112,58,34,0.42)' : 'rgba(84,38,24,0.5)';
    ctx.fillRect(rx, 0, 2 + Math.random() * 5, h);
    ctx.fillRect(rx, s - h * 0.6, 2 + Math.random() * 6, h * 0.6);
  }
  // Lower grime band
  const grad = ctx.createLinearGradient(0, s * 0.65, 0, s);
  grad.addColorStop(0, 'rgba(20,22,20,0)');
  grad.addColorStop(1, 'rgba(24,18,12,0.7)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, s * 0.65, s, s * 0.35);
  noise(ctx, s, 950, 0.08);
  return c;
}

function makeHazardWall(): HTMLCanvasElement {
  const c = makeRustyWall();
  const ctx = c.getContext('2d')!;
  const s = 128;
  // Yellow-black hazard stripe near bottom
  const y0 = 92;
  const h = 18;
  ctx.fillStyle = '#c89b2d';
  ctx.fillRect(0, y0, s, h);
  ctx.fillStyle = '#1b1d1b';
  for (let x = -h; x < s + h; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, y0 + h);
    ctx.lineTo(x + 11, y0 + h);
    ctx.lineTo(x + 11 + h, y0);
    ctx.lineTo(x + h, y0);
    ctx.closePath();
    ctx.fill();
  }
  noise(ctx, s, 320, 0.1);
  return c;
}

function makeGrate(): HTMLCanvasElement {
  const s = 128;
  const [c, ctx] = makeCanvas(s);
  ctx.fillStyle = '#1d2221';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 16) {
    for (let x = 0; x < s; x += 16) {
      ctx.strokeStyle = '#5c6260';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 2, y + 2, 12, 12);
      ctx.fillStyle = '#3d4240';
      ctx.fillRect(x + 7, y + 2, 2, 12);
      ctx.fillRect(x + 2, y + 7, 12, 2);
    }
  }
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = 'rgba(105,56,34,0.34)';
    ctx.fillRect(Math.random() * s, Math.random() * s, 8 + Math.random() * 12, 4 + Math.random() * 8);
  }
  noise(ctx, s, 500, 0.08);
  return c;
}

function makeTile(): HTMLCanvasElement {
  const s = 128;
  const [c, ctx] = makeCanvas(s);
  ctx.fillStyle = '#73827b';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 32) {
    for (let x = 0; x < s; x += 32) {
      const alt = ((x / 32) + (y / 32)) % 2 === 0;
      ctx.fillStyle = alt ? '#7b8c84' : '#64726b';
      ctx.fillRect(x + 1, y + 1, 30, 30);
    }
  }
  // Blood / dirt stains
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i < 3 ? 'rgba(92,28,22,0.32)' : 'rgba(38,40,34,0.28)';
    ctx.beginPath();
    ctx.arc(Math.random() * s, Math.random() * s, 4 + Math.random() * 10, 0, Math.PI * 2);
    ctx.fill();
  }
  noise(ctx, s, 700, 0.07);
  return c;
}

function makeTileWall(): HTMLCanvasElement {
  const c = makeTile();
  const ctx = c.getContext('2d')!;
  const s = 128;
  ctx.fillStyle = 'rgba(42,58,52,0.5)';
  ctx.fillRect(0, 0, s, 44);
  ctx.fillStyle = 'rgba(20,26,22,0.55)';
  ctx.fillRect(0, 44, s, 3);
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = 'rgba(92,52,32,0.3)';
    ctx.fillRect(Math.random() * s, 44, 2 + Math.random() * 3, 12 + Math.random() * 55);
  }
  return c;
}

function makeCeiling(): HTMLCanvasElement {
  const s = 128;
  const [c, ctx] = makeCanvas(s);
  ctx.fillStyle = '#2d3331';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#1d2220';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, s - 4, s - 4);
  for (let x = 24; x < s; x += 38) {
    ctx.fillStyle = '#3a3f3c';
    ctx.fillRect(x, 0, 8, s);
  }
  noise(ctx, s, 600, 0.09);
  return c;
}

function makeCrate(): HTMLCanvasElement {
  const s = 128;
  const [c, ctx] = makeCanvas(s);
  ctx.fillStyle = '#6c5238';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 22) {
    ctx.fillStyle = y % 44 === 0 ? '#775b3e' : '#634b32';
    ctx.fillRect(0, y, s, 20);
    ctx.fillStyle = 'rgba(25,16,8,0.6)';
    ctx.fillRect(0, y + 20, s, 2);
  }
  ctx.strokeStyle = '#47331f';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, s - 10, s - 10);
  ctx.beginPath();
  ctx.moveTo(8, 8); ctx.lineTo(s - 8, s - 8);
  ctx.stroke();
  noise(ctx, s, 600, 0.08);
  return c;
}

function makeDoor(locked = false): HTMLCanvasElement {
  const s = 128;
  const [c, ctx] = makeCanvas(s);
  ctx.fillStyle = '#414746';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#242928';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, s - 8, s - 8);
  ctx.fillStyle = '#525856';
  ctx.fillRect(16, 16, s - 32, s - 32);
  // Horizontal reinforcement bars
  ctx.fillStyle = '#2e3332';
  ctx.fillRect(10, 44, s - 20, 8);
  ctx.fillRect(10, 78, s - 20, 8);
  // Status stripe
  ctx.fillStyle = locked ? '#c9342a' : '#40b87a';
  ctx.fillRect(s - 28, 56, 10, 18);
  // Rust
  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = 'rgba(105,54,32,0.4)';
    ctx.fillRect(Math.random() * s, Math.random() * s, 4 + Math.random() * 6, 8 + Math.random() * 14);
  }
  noise(ctx, s, 650, 0.08);
  return c;
}

function makeCRT(): HTMLCanvasElement {
  const s = 128;
  const [c, ctx] = makeCanvas(s);
  ctx.fillStyle = '#091f14';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#43d485';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, s - 12, s - 12);
  ctx.fillStyle = '#7cff9c';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('KARAKOL-09', 16, 28);
  ctx.fillStyle = '#59d986';
  ctx.fillRect(16, 40, 84, 5);
  ctx.fillRect(16, 52, 66, 5);
  ctx.fillRect(16, 64, 92, 5);
  ctx.fillStyle = '#e89d3e';
  ctx.fillRect(16, 84, 72, 10);
  // Scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  for (let y = 0; y < s; y += 3) {
    ctx.fillRect(0, y, s, 1);
  }
  return c;
}

export class TextureBank {
  public concrete: THREE.CanvasTexture;
  public rustyWall: THREE.CanvasTexture;
  public hazardWall: THREE.CanvasTexture;
  public grate: THREE.CanvasTexture;
  public tile: THREE.CanvasTexture;
  public tileWall: THREE.CanvasTexture;
  public ceiling: THREE.CanvasTexture;
  public crate: THREE.CanvasTexture;
  public doorOpen: THREE.CanvasTexture;
  public doorLocked: THREE.CanvasTexture;
  public crt: THREE.CanvasTexture;

  constructor() {
    this.concrete = finalizeTexture(makeConcrete(), 2, 2);
    this.rustyWall = finalizeTexture(makeRustyWall(), 1, 1);
    this.hazardWall = finalizeTexture(makeHazardWall(), 1, 1);
    this.grate = finalizeTexture(makeGrate(), 2, 2);
    this.tile = finalizeTexture(makeTile(), 2, 2);
    this.tileWall = finalizeTexture(makeTileWall(), 1, 1);
    this.ceiling = finalizeTexture(makeCeiling(), 2, 2);
    this.crate = finalizeTexture(makeCrate(), 1, 1);
    this.doorOpen = finalizeTexture(makeDoor(false), 1, 1);
    this.doorLocked = finalizeTexture(makeDoor(true), 1, 1);
    this.crt = finalizeTexture(makeCRT(), 1, 1);
  }

  public getFloor(name: string): THREE.CanvasTexture {
    if (name === 'grate') return this.grate;
    if (name === 'tile') return this.tile;
    return this.concrete;
  }

  public getWall(name: string): THREE.CanvasTexture {
    if (name === 'hazardWall') return this.hazardWall;
    if (name === 'tileWall') return this.tileWall;
    return this.rustyWall;
  }
}
