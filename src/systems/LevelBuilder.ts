import * as THREE from 'three';
import { CollisionWorld } from '../engine/Collision';
import { TextureBank } from '../graphics/ProceduralTextures';
import { createPickupMesh } from '../graphics/Models';
import type { DoorDef, InteractableDef, ItemDef, LightDef, MapData, PickupDef, RoomDef } from '../types';

export interface BuiltDoor {
  def: DoorDef;
  mesh: THREE.Mesh;
  statusLight: THREE.Mesh;
  isOpen: boolean;
  openProgress: number;
  closedPos: THREE.Vector3;
  openPos: THREE.Vector3;
  collisionId: string;
}

export interface BuiltLight {
  def: LightDef;
  light: THREE.PointLight;
  baseIntensity: number;
  phase: number;
}

export interface BuiltInteractable {
  def: InteractableDef;
  group: THREE.Group;
  indicatorMat?: THREE.MeshBasicMaterial;
  used: boolean;
}

export interface BuiltPickup {
  def: PickupDef;
  group: THREE.Group;
  picked: boolean;
}

export class LevelBuilder {
  public doors: BuiltDoor[] = [];
  public lights: BuiltLight[] = [];
  public interactables: BuiltInteractable[] = [];
  public pickups: BuiltPickup[] = [];
  private wallMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private jitterMaterials: THREE.MeshStandardMaterial[] = [];

  constructor(
    private scene: THREE.Scene,
    private collision: CollisionWorld,
    private textures: TextureBank,
    private map: MapData,
    private items: Record<string, ItemDef>
  ) {}

  public build(): void {
    this.collision.clear();
    const T = this.map.wallThickness;

    // Build rooms (floor + ceiling + smart perimeter walls with doorway openings)
    for (const room of this.map.rooms) {
      this.buildRoomFloorCeiling(room);
      this.buildRoomWalls(room, T);
    }

    // Build doors
    for (const d of this.map.doors) {
      this.buildDoor(d, T);
    }

    // Build props
    for (const p of this.map.props) {
      const geo = new THREE.BoxGeometry(p.w, p.h, p.d);
      let mat: THREE.MeshStandardMaterial;
      if (p.type === 'crate') {
        mat = new THREE.MeshStandardMaterial({ map: this.textures.crate, roughness: 0.9, metalness: 0.05 });
      } else if (p.type === 'bed') {
        mat = new THREE.MeshStandardMaterial({ color: '#6b7772', roughness: 0.85, metalness: 0.15 });
      } else if (p.type === 'generator') {
        mat = new THREE.MeshStandardMaterial({ color: '#4d524c', roughness: 0.65, metalness: 0.6 });
      } else if (p.type === 'boiler') {
        mat = new THREE.MeshStandardMaterial({ color: '#5b3f30', roughness: 0.72, metalness: 0.55 });
      } else {
        mat = new THREE.MeshStandardMaterial({ color: '#3b403f', roughness: 0.8, metalness: 0.35 });
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(p.x, p.h * 0.5, p.z);
      if (p.rotY) mesh.rotation.y = p.rotY;
      this.scene.add(mesh);
      this.collision.addBox(`prop_${p.type}_${p.x}_${p.z}`, p.x, p.h * 0.5, p.z, p.w, p.h, p.d, 'prop');

      // Decorative gauges for generator / boiler
      if (p.type === 'generator' || p.type === 'boiler') {
        const glow = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.25, 0.08),
          new THREE.MeshBasicMaterial({ color: p.type === 'generator' ? '#ff9933' : '#e03a2f' })
        );
        glow.position.set(p.x, 1.5, p.z + p.d * 0.5 + 0.05);
        this.scene.add(glow);
      }
    }

    // Build lights
    for (const l of this.map.lights) {
      const point = new THREE.PointLight(l.color, l.intensity, l.distance, 1.4);
      point.position.set(l.x, l.y, l.z);
      this.scene.add(point);
      this.lights.push({
        def: l,
        light: point,
        baseIntensity: l.intensity,
        phase: Math.random() * 10
      });

      // Fixture mesh
      const fixture = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.08, 0.18),
        new THREE.MeshBasicMaterial({ color: l.color })
      );
      fixture.position.set(l.x, l.y + 0.18, l.z);
      this.scene.add(fixture);
    }

    // Build interactables
    for (const inter of this.map.interactables) {
      this.buildInteractable(inter);
    }

    // Build pickups
    for (const pk of this.map.pickups) {
      const itemDef = this.items[pk.itemId];
      if (!itemDef) continue;
      const g = createPickupMesh(itemDef);
      g.position.set(pk.x, 0, pk.z);
      this.scene.add(g);
      this.pickups.push({ def: pk, group: g, picked: false });
    }
  }

  private getWallMat(name: string): THREE.MeshStandardMaterial {
    if (this.wallMatCache.has(name)) return this.wallMatCache.get(name)!;
    const mat = new THREE.MeshStandardMaterial({
      map: this.textures.getWall(name),
      roughness: 0.9,
      metalness: 0.12
    });
    this.wallMatCache.set(name, mat);
    this.jitterMaterials.push(mat);
    return mat;
  }

  private buildRoomFloorCeiling(room: RoomDef): void {
    const floorTex = this.textures.getFloor(room.floorTex).clone();
    floorTex.needsUpdate = true;
    floorTex.repeat.set(Math.max(1, Math.round(room.w / 3)), Math.max(1, Math.round(room.d / 3)));

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(room.w, room.d),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.18 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(room.x + room.w * 0.5, 0, room.z + room.d * 0.5);
    this.scene.add(floor);

    const ceilTex = this.textures.ceiling.clone();
    ceilTex.needsUpdate = true;
    ceilTex.repeat.set(Math.max(1, Math.round(room.w / 3.5)), Math.max(1, Math.round(room.d / 3.5)));

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(room.w, room.d),
      new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.95, metalness: 0.1 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(room.x + room.w * 0.5, room.height, room.z + room.d * 0.5);
    this.scene.add(ceil);
  }

  private buildRoomWalls(room: RoomDef, T: number): void {
    const mat = this.getWallMat(room.wallTex);
    const x0 = room.x;
    const x1 = room.x + room.w;
    const z0 = room.z;
    const z1 = room.z + room.d;
    const h = room.height;

    const addWallSegment = (cx: number, cz: number, sx: number, sy: number, sz: number, cy: number, id: string) => {
      if (sx <= 0.05 || sy <= 0.05 || sz <= 0.05) return;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      mesh.position.set(cx, cy, cz);
      this.scene.add(mesh);
      this.collision.addBox(id, cx, cy, cz, sx, sy, sz, 'wall');
    };

    const buildEdge = (side: 'N' | 'S' | 'W' | 'E') => {
      const isHoriz = side === 'N' || side === 'S';
      const coord = side === 'N' ? z0 : side === 'S' ? z1 : side === 'W' ? x0 : x1;
      const min = isHoriz ? x0 : z0;
      const max = isHoriz ? x1 : z1;

      // Gather doors lying on this edge for this room
      const openings: { start: number; end: number; height: number }[] = [];
      for (const d of this.map.doors) {
        if (!d.rooms.includes(room.id)) continue;
        if (isHoriz && d.axis === 'x' && Math.abs(d.z - coord) < 0.15) {
          openings.push({ start: d.x - d.width * 0.5, end: d.x + d.width * 0.5, height: d.height });
        }
        if (!isHoriz && d.axis === 'z' && Math.abs(d.x - coord) < 0.15) {
          openings.push({ start: d.z - d.width * 0.5, end: d.z + d.width * 0.5, height: d.height });
        }
      }
      openings.sort((a, b) => a.start - b.start);

      let cursor = min;
      let idx = 0;
      for (const op of openings) {
        const s = Math.max(min, op.start);
        const e = Math.min(max, op.end);
        if (s > cursor + 0.05) {
          const len = s - cursor;
          const mid = cursor + len * 0.5;
          if (isHoriz) addWallSegment(mid, coord, len, h, T, h * 0.5, `w_${room.id}_${side}_${idx++}`);
          else addWallSegment(coord, mid, T, h, len, h * 0.5, `w_${room.id}_${side}_${idx++}`);
        }
        // Header above doorway
        const headerH = h - op.height;
        if (headerH > 0.05) {
          const len = e - s;
          const mid = s + len * 0.5;
          if (isHoriz) addWallSegment(mid, coord, len, headerH, T, op.height + headerH * 0.5, `wh_${room.id}_${side}_${idx++}`);
          else addWallSegment(coord, mid, T, headerH, len, op.height + headerH * 0.5, `wh_${room.id}_${side}_${idx++}`);
        }
        cursor = Math.max(cursor, e);
      }

      if (cursor < max - 0.05) {
        const len = max - cursor;
        const mid = cursor + len * 0.5;
        if (isHoriz) addWallSegment(mid, coord, len, h, T, h * 0.5, `w_${room.id}_${side}_${idx++}`);
        else addWallSegment(coord, mid, T, h, len, h * 0.5, `w_${room.id}_${side}_${idx++}`);
      }
    };

    // To avoid duplicating shared interior walls visually/physically, build all edges with slight inset?
    // Actually shared edges overlap cleanly; skipping duplicate solid boxes isn't necessary with static AABBs,
    // wait: for doors on shared edges, building BOTH sides cleanly works ONLY if both rooms include the door in `d.rooms`!
    // We already include both rooms in `d.rooms` in map.json!
    buildEdge('N');
    buildEdge('S');
    buildEdge('W');
    buildEdge('E');
  }

  private buildDoor(d: DoorDef, T: number): void {
    const locked = d.lockType !== 'none';
    const sx = d.axis === 'x' ? d.width : T * 0.45;
    const sz = d.axis === 'z' ? d.width : T * 0.45;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(sx, d.height, sz),
      new THREE.MeshStandardMaterial({
        map: locked ? this.textures.doorLocked : this.textures.doorOpen,
        roughness: 0.65,
        metalness: 0.5
      })
    );
    const closedPos = new THREE.Vector3(d.x, d.height * 0.5, d.z);
    const openPos = closedPos.clone();
    if (d.axis === 'x') openPos.x += d.width * 0.92;
    else openPos.z += d.width * 0.92;
    mesh.position.copy(d.startsOpen ? openPos : closedPos);
    this.scene.add(mesh);

    // Status beacon above door
    const statusLight = new THREE.Mesh(
      new THREE.BoxGeometry(d.axis === 'x' ? 0.4 : 0.12, 0.14, d.axis === 'z' ? 0.4 : 0.12),
      new THREE.MeshBasicMaterial({ color: locked ? '#e03a2f' : '#4ee38b' })
    );
    statusLight.position.set(d.x, d.height + 0.16, d.z);
    this.scene.add(statusLight);

    const collisionId = `door_${d.id}`;
    this.collision.addBox(collisionId, d.x, d.height * 0.5, d.z, sx, d.height, sz, 'door');
    if (d.startsOpen) this.collision.setActive(collisionId, false);

    this.doors.push({
      def: d,
      mesh,
      statusLight,
      isOpen: d.startsOpen,
      openProgress: d.startsOpen ? 1 : 0,
      closedPos,
      openPos,
      collisionId
    });
  }

  private buildInteractable(inter: InteractableDef): void {
    const g = new THREE.Group();
    g.position.set(inter.x, 0, inter.z);
    let indicatorMat: THREE.MeshBasicMaterial | undefined;

    if (inter.type === 'save_terminal' || inter.type === 'note') {
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 1.05, 0.55),
        new THREE.MeshStandardMaterial({ color: '#3b4240', roughness: 0.7, metalness: 0.45 })
      );
      stand.position.y = 0.525;
      g.add(stand);

      if (inter.type === 'save_terminal' || inter.noteId === 'note_security') {
        const screen = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.42, 0.08),
          new THREE.MeshBasicMaterial({ map: this.textures.crt })
        );
        screen.position.set(0, 1.24, 0.14);
        screen.rotation.x = -0.25;
        g.add(screen);
      } else {
        const paper = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.03, 0.4),
          new THREE.MeshBasicMaterial({ color: '#d7cfb8' })
        );
        paper.position.set(0, 1.06, 0);
        g.add(paper);
      }
      indicatorMat = new THREE.MeshBasicMaterial({ color: inter.type === 'save_terminal' ? '#7cff9c' : '#e8d08e' });
    } else if (inter.type === 'workbench') {
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.92, 0.85),
        new THREE.MeshStandardMaterial({ color: '#5c4632', roughness: 0.85, metalness: 0.2 })
      );
      bench.position.y = 0.46;
      g.add(bench);
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.12, 0.12),
        new THREE.MeshBasicMaterial({ color: '#f4b96e' })
      );
      lamp.position.set(0, 1.32, 0);
      g.add(lamp);
      this.collision.addBox(`inter_${inter.id}`, inter.x, 0.46, inter.z, 2.0, 0.92, 0.85, 'prop');
    } else if (inter.type === 'keypad_locker') {
      const locker = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 2.05, 0.72),
        new THREE.MeshStandardMaterial({ color: '#3b4948', roughness: 0.55, metalness: 0.6 })
      );
      locker.position.y = 1.025;
      g.add(locker);
      indicatorMat = new THREE.MeshBasicMaterial({ color: '#e03a2f' });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.08), indicatorMat);
      pad.position.set(0.28, 1.25, -0.37);
      g.add(pad);
      this.collision.addBox(`inter_${inter.id}`, inter.x, 1.025, inter.z, 0.95, 2.05, 0.72, 'prop');
    } else if (inter.type === 'power_switch') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 1.25, 0.42),
        new THREE.MeshStandardMaterial({ color: '#4c4f49', roughness: 0.65, metalness: 0.55 })
      );
      box.position.y = 1.15;
      g.add(box);
      indicatorMat = new THREE.MeshBasicMaterial({ color: '#e03a2f' });
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), indicatorMat);
      lamp.position.set(0, 1.56, -0.22);
      g.add(lamp);
    }

    this.scene.add(g);
    this.interactables.push({ def: inter, group: g, indicatorMat, used: false });
  }

  public getRoomAt(x: number, z: number): RoomDef | undefined {
    return this.map.rooms.find((r) => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d);
  }

  public setDoorOpen(door: BuiltDoor, open: boolean): void {
    door.isOpen = open;
    this.collision.setActive(door.collisionId, !open);
    const mat = door.statusLight.material as THREE.MeshBasicMaterial;
    mat.color.set(open ? '#4ee38b' : door.def.lockType === 'none' ? '#4ee38b' : '#e03a2f');
  }

  public refreshDoorStatusColor(door: BuiltDoor, unlocked: boolean): void {
    const mat = door.statusLight.material as THREE.MeshBasicMaterial;
    mat.color.set(unlocked ? '#4ee38b' : '#e03a2f');
    const doorMat = door.mesh.material as THREE.MeshStandardMaterial;
    doorMat.map = unlocked ? this.textures.doorOpen : this.textures.doorLocked;
    doorMat.needsUpdate = true;
  }

  private flickerCooldown = 0;

  public update(
    dt: number,
    elapsed: number,
    powerOn: boolean,
    onFlicker?: (pos: THREE.Vector3) => void
  ): void {
    // Animate sliding doors
    for (const d of this.doors) {
      const target = d.isOpen ? 1 : 0;
      if (Math.abs(d.openProgress - target) > 0.005) {
        d.openProgress += (target - d.openProgress) * Math.min(1, dt * 6.5);
        d.mesh.position.lerpVectors(d.closedPos, d.openPos, d.openProgress);
      }
    }

    this.flickerCooldown = Math.max(0, this.flickerCooldown - dt);

    // Flicker lamps & alarm pulse
    for (const l of this.lights) {
      let mult = powerOn && l.def.powerBoost ? l.def.powerBoost : 1.0;
      if (l.def.flicker) {
        const s = Math.sin(elapsed * 9.5 + l.phase) * Math.sin(elapsed * 23.0 + l.phase * 2);
        if (s > 0.72) {
          mult *= 0.22;
          if (onFlicker && this.flickerCooldown <= 0) {
            this.flickerCooldown = 0.65 + Math.random() * 0.9;
            onFlicker(l.light.position);
          }
        } else {
          mult *= 0.9 + Math.sin(elapsed * 4.2 + l.phase) * 0.1;
        }
      }
      if (l.def.alarm && powerOn) {
        mult *= 0.55 + 0.55 * Math.sin(elapsed * 4.8 + l.phase);
      }
      l.light.intensity = l.baseIntensity * mult;
    }

    // Rotate pickups softly
    for (const p of this.pickups) {
      if (p.picked) continue;
      p.group.rotation.y += dt * 1.1;
      p.group.position.y = Math.sin(elapsed * 2.4 + p.def.x) * 0.05;
    }
  }
}
