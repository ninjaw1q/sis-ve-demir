import * as THREE from 'three';
import type { EnemyDef, ItemDef } from '../types';

export interface EnemyRig {
  root: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  weakPoint: THREE.Mesh;
  weakPointMat: THREE.MeshStandardMaterial;
  telegraphMat: THREE.MeshBasicMaterial;
}

export interface PlayerRig {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
  pistolMesh: THREE.Group;
  shotgunMesh: THREE.Group;
  knifeMesh: THREE.Group;
}

function mat(color: string, roughness = 0.85, metalness = 0.15): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });
}

export function createPlayerRig(): PlayerRig {
  const root = new THREE.Group();

  const suitMat = mat('#3c4a48', 0.8, 0.2);
  const armorMat = mat('#2a3130', 0.55, 0.5);
  const skinMat = mat('#c7a48a', 0.9, 0.0);
  const accentMat = mat('#c95e3a', 0.65, 0.2);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.78, 0.22), armorMat);
  leftLeg.position.set(-0.14, 0.39, 0);
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.78, 0.22), armorMat);
  rightLeg.position.set(0.14, 0.39, 0);
  root.add(rightLeg);

  const torso = new THREE.Group();
  torso.position.set(0, 0.82, 0);
  root.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.28), suitMat);
  chest.position.set(0, 0.28, 0);
  torso.add(chest);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.38, 0.32), armorMat);
  vest.position.set(0, 0.34, 0);
  torso.add(vest);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.16), armorMat);
  pack.position.set(0, 0.34, 0.2);
  torso.add(pack);

  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.04), accentMat);
  strip.position.set(0, 0.44, 0.28);
  torso.add(strip);

  const head = new THREE.Group();
  head.position.set(0, 0.66, 0);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), skinMat);
  skull.position.set(0, 0.13, 0);
  head.add(skull);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.3), armorMat);
  helmet.position.set(0, 0.22, 0);
  head.add(helmet);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.16), suitMat);
  leftArm.position.set(-0.34, 0.28, -0.05);
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 0.46, 0);
  torso.add(rightArm);

  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.48), suitMat);
  armMesh.position.set(0, -0.06, -0.2);
  rightArm.add(armMesh);

  // Pistol
  const pistolMesh = new THREE.Group();
  pistolMesh.position.set(0, -0.04, -0.46);
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.24), mat('#242728', 0.4, 0.8));
  pistolMesh.add(pBody);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.06), mat('#1a1715', 0.8, 0.2));
  pGrip.position.set(0, -0.07, 0.06);
  pistolMesh.add(pGrip);
  rightArm.add(pistolMesh);

  // Shotgun
  const shotgunMesh = new THREE.Group();
  shotgunMesh.position.set(0, -0.04, -0.52);
  const sBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.62), mat('#323638', 0.45, 0.85));
  shotgunMesh.add(sBarrel);
  const sStock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.22), mat('#5f3d28', 0.85, 0.1));
  sStock.position.set(0, -0.04, 0.24);
  shotgunMesh.add(sStock);
  shotgunMesh.visible = false;
  rightArm.add(shotgunMesh);

  // Knife
  const knifeMesh = new THREE.Group();
  knifeMesh.position.set(0, -0.02, -0.45);
  const kBlade = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.05, 0.34), mat('#b7c2c4', 0.2, 0.95));
  knifeMesh.add(kBlade);
  const kHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.12), mat('#2b221a', 0.8, 0.1));
  kHandle.position.set(0, 0, 0.18);
  knifeMesh.add(kHandle);
  knifeMesh.visible = false;
  rightArm.add(knifeMesh);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, -0.04, -0.72);
  rightArm.add(muzzlePoint);

  return {
    root,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    muzzlePoint,
    pistolMesh,
    shotgunMesh,
    knifeMesh
  };
}

export function createEnemyRig(def: EnemyDef): EnemyRig {
  const root = new THREE.Group();
  const baseMat = mat(def.color, 0.82, def.id === 'warden' ? 0.65 : 0.2);
  const darkMat = mat('#222625', 0.7, 0.5);
  const weakPointMat = new THREE.MeshStandardMaterial({
    color: def.weakPointColor,
    emissive: def.weakPointColor,
    emissiveIntensity: 1.5,
    roughness: 0.3,
    metalness: 0.1
  });
  const telegraphMat = new THREE.MeshBasicMaterial({
    color: def.weakPointColor,
    transparent: true,
    opacity: 0.0
  });

  if (def.id === 'crawler') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.32, 0.92), baseMat);
    body.position.set(0, 0.42, 0);
    root.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.48, -0.5);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.36), darkMat);
    head.add(skull);
    root.add(head);

    const weakPoint = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), weakPointMat);
    weakPoint.position.set(0, 0.02, -0.14);
    head.add(weakPoint);

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.14), darkMat);
    leftArm.position.set(-0.36, 0.26, -0.3);
    root.add(leftArm);

    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.14), darkMat);
    rightArm.position.set(0.36, 0.26, -0.3);
    root.add(rightArm);

    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.14), darkMat);
    leftLeg.position.set(-0.3, 0.22, 0.34);
    root.add(leftLeg);

    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.14), darkMat);
    rightLeg.position.set(0.3, 0.22, 0.34);
    root.add(rightLeg);

    const halo = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.32, 10), telegraphMat);
    halo.position.set(0, 0.02, -0.2);
    head.add(halo);

    return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, weakPoint, weakPointMat, telegraphMat };
  }

  if (def.id === 'warden') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 0.72), baseMat);
    body.position.set(0, 1.38, 0);
    root.add(body);

    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.72, 0.2), darkMat);
    plate.position.set(0, 1.48, -0.38);
    root.add(plate);

    // Shoulder exhausts
    const pipeL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.65, 6), darkMat);
    pipeL.position.set(-0.52, 2.02, 0.18);
    root.add(pipeL);
    const pipeR = pipeL.clone();
    pipeR.position.x = 0.52;
    root.add(pipeR);

    const head = new THREE.Group();
    head.position.set(0, 2.02, 0);
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.46), darkMat);
    head.add(helmet);
    root.add(head);

    // Exposed chest/shoulder amber valve core
    const weakPoint = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), weakPointMat);
    weakPoint.position.set(0, 1.56, -0.49);
    root.add(weakPoint);

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.96, 0.32), baseMat);
    leftArm.position.set(-0.74, 1.36, -0.1);
    root.add(leftArm);

    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.12, 0.34), darkMat);
    rightArm.position.set(0.76, 1.3, -0.2);
    root.add(rightArm);

    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.86, 0.38), darkMat);
    leftLeg.position.set(-0.28, 0.43, 0);
    root.add(leftLeg);

    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.86, 0.38), darkMat);
    rightLeg.position.set(0.28, 0.43, 0);
    root.add(rightLeg);

    const halo = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 10), telegraphMat);
    halo.position.set(0, 1.56, -0.56);
    root.add(halo);

    return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, weakPoint, weakPointMat, telegraphMat };
  }

  // Worker (default humanoid)
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.22), darkMat);
  leftLeg.position.set(-0.15, 0.4, 0);
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.22), darkMat);
  rightLeg.position.set(0.15, 0.4, 0);
  root.add(rightLeg);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.32), baseMat);
  body.position.set(0, 1.12, 0);
  root.add(body);

  const head = new THREE.Group();
  head.position.set(0, 1.5, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.3), darkMat);
  skull.position.set(0, 0.14, 0);
  head.add(skull);
  root.add(head);

  const weakPoint = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.1), weakPointMat);
  weakPoint.position.set(0, 0.15, -0.15);
  head.add(weakPoint);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.68, 0.17), baseMat);
  leftArm.position.set(-0.38, 1.16, -0.18);
  leftArm.rotation.x = 0.55;
  root.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.68, 0.17), baseMat);
  rightArm.position.set(0.38, 1.16, -0.18);
  rightArm.rotation.x = 0.55;
  root.add(rightArm);

  const halo = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 8), telegraphMat);
  halo.position.set(0, 0.15, -0.22);
  head.add(halo);

  return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, weakPoint, weakPointMat, telegraphMat };
}

export function createPickupMesh(item: ItemDef): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({
    color: item.color,
    emissive: item.color,
    emissiveIntensity: item.type === 'key' ? 0.9 : 0.35,
    roughness: 0.45,
    metalness: 0.35,
    flatShading: true
  });

  if (item.id === 'serum') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 6), m);
    body.position.y = 0.2;
    g.add(body);
  } else if (item.id.startsWith('fuse')) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.44, 6), m);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.24;
    g.add(body);
  } else if (item.id === 'access_card') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.04), m);
    body.position.y = 0.28;
    g.add(body);
  } else if (item.id === 'battery') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.16), m);
    body.position.y = 0.2;
    g.add(body);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.2), m);
    body.position.y = 0.16;
    g.add(body);
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.32, 12),
    new THREE.MeshBasicMaterial({ color: item.color, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);

  return g;
}
