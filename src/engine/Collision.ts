import * as THREE from 'three';

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  active: boolean;
  tag?: 'wall' | 'door' | 'prop';
}

export class CollisionWorld {
  public boxes: AABB[] = [];
  private byId = new Map<string, AABB>();

  public clear(): void {
    this.boxes = [];
    this.byId.clear();
  }

  public addBox(
    id: string,
    centerX: number,
    centerY: number,
    centerZ: number,
    sizeX: number,
    sizeY: number,
    sizeZ: number,
    tag: 'wall' | 'door' | 'prop' = 'wall'
  ): AABB {
    const box: AABB = {
      id,
      minX: centerX - sizeX * 0.5,
      maxX: centerX + sizeX * 0.5,
      minY: centerY - sizeY * 0.5,
      maxY: centerY + sizeY * 0.5,
      minZ: centerZ - sizeZ * 0.5,
      maxZ: centerZ + sizeZ * 0.5,
      active: true,
      tag
    };
    this.boxes.push(box);
    this.byId.set(id, box);
    return box;
  }

  public setActive(id: string, active: boolean): void {
    const box = this.byId.get(id);
    if (box) box.active = active;
  }

  /** Resolves circle-vs-AABB in XZ plane with smooth sliding */
  public resolveCircleXZ(
    pos: { x: number; z: number },
    radius: number,
    yHeight = 1.0
  ): void {
    for (let pass = 0; pass < 2; pass++) {
      for (const b of this.boxes) {
        if (!b.active) continue;
        if (b.maxY < 0.05 || b.minY > yHeight) continue;

        const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          } else {
            // Inside box: push out along nearest face
            const left = Math.abs(pos.x - b.minX);
            const right = Math.abs(b.maxX - pos.x);
            const front = Math.abs(pos.z - b.minZ);
            const back = Math.abs(b.maxZ - pos.z);
            const minPen = Math.min(left, right, front, back);
            if (minPen === left) pos.x = b.minX - radius;
            else if (minPen === right) pos.x = b.maxX + radius;
            else if (minPen === front) pos.z = b.minZ - radius;
            else pos.z = b.maxZ + radius;
          }
        }
      }
    }
  }

  /** 3D segment vs AABB slab raycast for camera spring-arm, LOS, and bullets */
  public raycastSegment(
    start: THREE.Vector3,
    end: THREE.Vector3,
    includeTags?: Set<'wall' | 'door' | 'prop'>
  ): { hit: boolean; t: number; point: THREE.Vector3; box?: AABB } {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const dz = end.z - start.z;

    let bestT = 1.0;
    let bestBox: AABB | undefined;

    for (const b of this.boxes) {
      if (!b.active) continue;
      if (includeTags && b.tag && !includeTags.has(b.tag)) continue;

      let tMin = 0.0;
      let tMax = bestT;

      // X slab
      if (Math.abs(dx) < 1e-7) {
        if (start.x < b.minX || start.x > b.maxX) continue;
      } else {
        const inv = 1 / dx;
        let t1 = (b.minX - start.x) * inv;
        let t2 = (b.maxX - start.x) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      // Y slab
      if (Math.abs(dy) < 1e-7) {
        if (start.y < b.minY || start.y > b.maxY) continue;
      } else {
        const inv = 1 / dy;
        let t1 = (b.minY - start.y) * inv;
        let t2 = (b.maxY - start.y) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      // Z slab
      if (Math.abs(dz) < 1e-7) {
        if (start.z < b.minZ || start.z > b.maxZ) continue;
      } else {
        const inv = 1 / dz;
        let t1 = (b.minZ - start.z) * inv;
        let t2 = (b.maxZ - start.z) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (tMin < bestT && tMin >= 0) {
        bestT = tMin;
        bestBox = b;
      }
    }

    const point = new THREE.Vector3(
      start.x + dx * bestT,
      start.y + dy * bestT,
      start.z + dz * bestT
    );
    return { hit: !!bestBox, t: bestT, point, box: bestBox };
  }

  public hasLineOfSight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const res = this.raycastSegment(a, b, new Set(['wall', 'door']));
    return !res.hit;
  }
}
