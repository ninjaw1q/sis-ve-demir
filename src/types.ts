export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'inventory'
  | 'workbench'
  | 'keypad'
  | 'note'
  | 'victory'
  | 'gameover';

export type RenderMode = 'ps1' | 'ps2' | 'hd';

export type WeaponId = 'pistol' | 'shotgun' | 'knife';

export interface SettingsData {
  renderMode: RenderMode;
  dithering: boolean;
  vertexJitter: boolean;
  sensitivity: number;
  volume: number;
  touchEnabled: 'auto' | 'on' | 'off';
  invertY: boolean;
}

export interface RoomDef {
  id: string;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  height: number;
  floorTex: string;
  wallTex: string;
  ceilingTex: string;
}

export interface DoorDef {
  id: string;
  label: string;
  rooms: string[];
  x: number;
  z: number;
  axis: 'x' | 'z';
  width: number;
  height: number;
  lockType: 'none' | 'power' | 'shortcut' | 'exit';
  requiredItems?: string[];
  unlockFromRoom?: string;
  unlockFlag?: string;
  startsOpen: boolean;
}

export interface LightDef {
  id: string;
  room: string;
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
  distance: number;
  flicker?: boolean;
  alarm?: boolean;
  powerBoost?: number;
}

export interface PropDef {
  type: string;
  room: string;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY?: number;
}

export interface InteractableDef {
  id: string;
  type: 'save_terminal' | 'workbench' | 'keypad_locker' | 'power_switch' | 'note';
  room: string;
  label: string;
  x: number;
  z: number;
  code?: string;
  rewardItem?: string;
  bonusItem?: string;
  setsFlag?: string;
  noteId?: string;
}

export interface PickupDef {
  id: string;
  itemId: string;
  amount: number;
  room: string;
  x: number;
  z: number;
}

export interface EnemySpawnDef {
  id: string;
  type: 'worker' | 'crawler' | 'warden';
  room: string;
  x: number;
  z: number;
  yaw: number;
  patrol: { x: number; z: number }[];
  spawnTrigger: string;
}

export interface MapData {
  wallThickness: number;
  defaultHeight: number;
  playerSpawn: { x: number; y: number; z: number; yaw: number };
  titleCamera: {
    position: { x: number; y: number; z: number };
    lookAt: { x: number; y: number; z: number };
  };
  lockerCode: string;
  rooms: RoomDef[];
  doors: DoorDef[];
  lights: LightDef[];
  props: PropDef[];
  steamVents: { room: string; x: number; y: number; z: number }[];
  interactables: InteractableDef[];
  pickups: PickupDef[];
  enemies: EnemySpawnDef[];
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  type: 'ranged' | 'melee';
  damage: number;
  weakPointMultiplier: number;
  staggerDamage: number;
  weakPointStagger: number;
  magSize: number;
  fireRate: number;
  reloadTime: number;
  range: number;
  pellets: number;
  spread: number;
  aimSpread: number;
  noiseRadius: number;
  recoil: number;
  knockback: number;
  ammoItem: string;
}

export interface EnemyDef {
  id: 'worker' | 'crawler' | 'warden';
  name: string;
  hp: number;
  staggerThreshold: number;
  staggerDuration: number;
  speed: number;
  chaseSpeed: number;
  damage: number;
  attackRange: number;
  windupTime: number;
  attackCooldown: number;
  radius: number;
  height: number;
  sightRange: number;
  sightAngle: number;
  hearingMultiplier: number;
  bodyArmorMultiplier: number;
  weakPointRadius: number;
  weakPointHeight: number;
  color: string;
  weakPointColor: string;
  scrapDrop: number;
}

export interface ItemDef {
  id: string;
  name: string;
  description: string;
  type: 'heal' | 'ammo' | 'battery' | 'currency' | 'key' | 'weapon';
  value: number;
  color: string;
  maxStack: number;
}

export interface NoteDef {
  id: string;
  title: string;
  author: string;
  body: string;
}

export interface UpgradeLevels {
  damage: number;
  capacity: number;
  reload: number;
  kick: number;
}

export interface SaveState {
  version: number;
  timestamp: number;
  player: {
    x: number;
    z: number;
    yaw: number;
    pitch: number;
    hp: number;
    battery: number;
    flashlightOn: boolean;
    activeWeapon: WeaponId;
    ammoInMag: Record<string, number>;
  };
  inventory: {
    items: Record<string, number>;
    unlockedWeapons: WeaponId[];
    upgrades: UpgradeLevels;
    notesRead: string[];
    visitedRooms: string[];
  };
  world: {
    flags: string[];
    pickedUpIds: string[];
    openDoorIds: string[];
    unlockedLockerIds: string[];
    deadEnemyIds: string[];
    escapeTriggered: boolean;
  };
}
