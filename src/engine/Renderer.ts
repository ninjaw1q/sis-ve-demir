import * as THREE from 'three';
import config from '../data/config.json';
import type { RenderMode } from '../types';

const POST_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const POST_FRAGMENT = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uQuantize;
  uniform float uDither;
  uniform float uGrain;
  uniform float uLowHp;
  uniform float uDamageFlash;
  uniform float uFade;
  varying vec2 vUv;

  float bayer4x4(vec2 pos) {
    int x = int(mod(pos.x, 4.0));
    int y = int(mod(pos.y, 4.0));
    int index = x + y * 4;
    if (index == 0) return 0.0 / 16.0;
    if (index == 1) return 8.0 / 16.0;
    if (index == 2) return 2.0 / 16.0;
    if (index == 3) return 10.0 / 16.0;
    if (index == 4) return 12.0 / 16.0;
    if (index == 5) return 4.0 / 16.0;
    if (index == 6) return 14.0 / 16.0;
    if (index == 7) return 6.0 / 16.0;
    if (index == 8) return 3.0 / 16.0;
    if (index == 9) return 11.0 / 16.0;
    if (index == 10) return 1.0 / 16.0;
    if (index == 11) return 9.0 / 16.0;
    if (index == 12) return 15.0 / 16.0;
    if (index == 13) return 7.0 / 16.0;
    if (index == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    vec2 uv = vUv;
    vec3 col = texture2D(tDiffuse, uv).rgb;

    // Slight cold-industrial grade
    col = pow(max(col, vec3(0.0)), vec3(0.95));
    col.b *= 1.04;
    col.g *= 1.01;

    // 4x4 Bayer ordered dithering + color quantization
    if (uDither > 0.01 && uQuantize < 100.0) {
      float b = bayer4x4(uv * uResolution) - 0.5;
      col += b * (1.0 / uQuantize) * uDither;
    }
    if (uQuantize < 100.0) {
      col = floor(col * uQuantize + 0.5) / uQuantize;
    }

    // Subtle film grain
    float n = (hash(uv * uResolution + fract(uTime * 17.3)) - 0.5) * uGrain;
    col += n;

    // Vignette
    vec2 centered = uv - 0.5;
    float dist = dot(centered, centered);
    float vig = smoothstep(0.68, 0.14, dist);
    col *= mix(0.42, 1.0, vig);

    // Subtle CRT scanlines on PS1/PS2 modes
    if (uQuantize < 100.0) {
      float scan = sin(uv.y * uResolution.y * 3.14159) * 0.035;
      col -= scan * (uQuantize < 24.0 ? 1.2 : 0.65);
    }

    // Low HP red edge pulse
    if (uLowHp > 0.001) {
      float pulse = 0.55 + 0.45 * sin(uTime * 5.2);
      float edge = smoothstep(0.16, 0.56, length(centered));
      col = mix(col, vec3(0.75, 0.06, 0.04), edge * uLowHp * pulse * 0.62);
    }

    // Instant damage flash
    if (uDamageFlash > 0.001) {
      col = mix(col, vec3(0.92, 0.14, 0.1), uDamageFlash * 0.48);
    }

    // Fade to black
    col *= (1.0 - clamp(uFade, 0.0, 1.0));

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export class RetroRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  private target: THREE.WebGLRenderTarget;
  private postScene: THREE.Scene;
  private postCamera: THREE.OrthographicCamera;
  private postMaterial: THREE.ShaderMaterial;
  private mode: RenderMode = config.render.defaultMode as RenderMode;
  private dithering: boolean = config.render.defaultDither;
  private width = 1280;
  private height = 720;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.target = new THREE.WebGLRenderTarget(640, 360, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat
    });

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.postMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        uResolution: { value: new THREE.Vector2(640, 360) },
        uTime: { value: 0 },
        uQuantize: { value: 34.0 },
        uDither: { value: 0.72 },
        uGrain: { value: 0.028 },
        uLowHp: { value: 0.0 },
        uDamageFlash: { value: 0.0 },
        uFade: { value: 0.0 }
      },
      vertexShader: POST_VERTEX,
      fragmentShader: POST_FRAGMENT,
      depthTest: false,
      depthWrite: false
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial);
    this.postScene.add(quad);

    this.resize(window.innerWidth, window.innerHeight);
  }

  public setMode(mode: RenderMode): void {
    this.mode = mode;
    this.updateTargetSize();
  }

  public setDithering(enabled: boolean): void {
    this.dithering = enabled;
    const m = config.render.modes[this.mode];
    this.postMaterial.uniforms.uDither.value = enabled ? m.dither : 0.0;
  }

  public resize(w: number, h: number): void {
    this.width = Math.max(1, Math.floor(w));
    this.height = Math.max(1, Math.floor(h));
    this.renderer.setSize(this.width, this.height, false);
    this.updateTargetSize();
  }

  private updateTargetSize(): void {
    const modeCfg = config.render.modes[this.mode];
    const aspect = this.width / Math.max(1, this.height);
    let tw = this.width;
    let th = this.height;
    if (modeCfg.height > 0) {
      th = modeCfg.height;
      tw = Math.max(160, Math.round(th * aspect));
    } else {
      const pr = Math.min(window.devicePixelRatio || 1, 1.5);
      tw = Math.floor(this.width * pr);
      th = Math.floor(this.height * pr);
    }

    if (this.target.width !== tw || this.target.height !== th) {
      this.target.dispose();
      this.target = new THREE.WebGLRenderTarget(tw, th, {
        minFilter: modeCfg.height > 0 ? THREE.NearestFilter : THREE.LinearFilter,
        magFilter: modeCfg.height > 0 ? THREE.NearestFilter : THREE.LinearFilter,
        format: THREE.RGBAFormat
      });
      this.postMaterial.uniforms.tDiffuse.value = this.target.texture;
    }

    this.postMaterial.uniforms.uResolution.value.set(tw, th);
    this.postMaterial.uniforms.uQuantize.value = modeCfg.quantize;
    this.postMaterial.uniforms.uDither.value = this.dithering ? modeCfg.dither : 0.0;
    this.postMaterial.uniforms.uGrain.value = modeCfg.grain;
  }

  public render(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    elapsed: number,
    lowHp: number,
    damageFlash: number,
    fade = 0
  ): void {
    this.postMaterial.uniforms.uTime.value = elapsed;
    this.postMaterial.uniforms.uLowHp.value = lowHp;
    this.postMaterial.uniforms.uDamageFlash.value = damageFlash;
    this.postMaterial.uniforms.uFade.value = fade;

    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(scene, camera);

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }

  public dispose(): void {
    this.target.dispose();
    this.postMaterial.dispose();
    this.renderer.dispose();
  }
}
