import config from '../data/config.json';
import type { RenderMode, SaveState, SettingsData } from '../types';

const SAVE_KEY = 'sis_ve_demir_save_v1';
const SETTINGS_KEY = 'sis_ve_demir_settings_v1';

export class SaveManager {
  public static saveGame(state: SaveState): boolean {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  public static loadGame(): SaveState | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SaveState;
      if (!parsed || parsed.version !== 1) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  public static hasSave(): boolean {
    return this.loadGame() !== null;
  }

  public static clearSave(): void {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Ignore
    }
  }

  public static loadSettings(): SettingsData {
    const defaults: SettingsData = {
      renderMode: config.render.defaultMode as RenderMode,
      dithering: config.render.defaultDither,
      vertexJitter: config.render.defaultJitter,
      sensitivity: 1.0,
      volume: config.audio.masterVolume,
      touchEnabled: 'auto',
      invertY: false
    };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...(JSON.parse(raw) as Partial<SettingsData>) };
    } catch {
      return defaults;
    }
  }

  public static saveSettings(settings: SettingsData): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }
}
