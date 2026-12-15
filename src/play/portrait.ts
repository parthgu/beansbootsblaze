import * as THREE from 'three';
import { DOG_BY_ID, type DogId } from '../data/dogs';
import { DogRig } from './dogRig';
import { addLights } from './stage';
import { VoxelGrid, voxelMesh } from './voxel';

export type PortraitPose = 'sit' | 'lie' | 'bow' | 'stand' | 'sleep';

const cache = new Map<string, string>();
let renderer: THREE.WebGLRenderer | null = null;

/**
 * A still picture of one dog on a cushion, as a PNG data URL.
 * It is the very same model that runs about in the park, drawn once and reused.
 */
export function portrait(id: DogId, pose: PortraitPose, cushion: string): string {
  const key = `${id}:${pose}:${cushion}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const W = 1100;
  const H = 920;
  const scene = stage(34);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.16 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // A round, quilted cushion.
  const size = 20;
  const grid = new VoxelGrid(size, 3, size);
  const base = new THREE.Color(cushion);
  const light = base.clone().lerp(new THREE.Color(0xffffff), 0.35).getHex();
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x - size / 2 + 0.5, z - size / 2 + 0.5);
      if (r > size / 2) continue;
      const rim = r > size / 2 - 2;
      grid.box(x, 0, z, x, rim ? 2 : 1, z, rim ? base.getHex() : light);
    }
  const pad = voxelMesh(grid, { origin: [size / 2, 0, size / 2], jitter: 0.02 });
  pad.receiveShadow = true;
  scene.add(pad);

  const rig = new DogRig(DOG_BY_ID[id].look, 1);
  rig.setPose({ ...rig[pose](), tongue: pose === 'bow' ? 1 : 0, ear: pose === 'sleep' ? 0 : 0.25 });
  rig.snap();
  rig.root.position.y = 2;
  rig.root.rotation.y = pose === 'lie' || pose === 'sleep' ? -0.75 : 0.5;
  scene.add(rig.root);

  const camera = new THREE.PerspectiveCamera(20, W / H, 1, 500);
  camera.position.set(0, 30, 74);
  camera.lookAt(0, 7.5, 0);

  return shoot(key, scene, camera, W, H);
}

/**
 * Just the head, looking at you, for the small round pictures next to a dog's name.
 * Every head fills its picture, so the three come out the same size whatever the dog's.
 */
export function face(id: DogId): string {
  const key = `${id}:face`;
  const hit = cache.get(key);
  if (hit) return hit;

  const S = 320;
  const scene = stage(34);
  const rig = new DogRig(DOG_BY_ID[id].look, 1);
  rig.setPose({ ...rig.sit(), tongue: 0, ear: 0.25 });
  rig.snap();
  rig.root.rotation.y = 0.3;
  scene.add(rig.root);
  rig.root.updateMatrixWorld(true);

  // The crown rides on the head, so its parent is the head: ears, tuft, nose and all.
  const box = new THREE.Box3().setFromObject(rig.crown.parent!);
  const middle = box.getCenter(new THREE.Vector3());
  const reach = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) / 2;
  const far = 120;
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(Math.atan((reach * 1.06) / far)) * 2, 1, 1, 500);
  camera.position.set(middle.x + 6, middle.y + 10, middle.z + far);
  camera.lookAt(middle);

  return shoot(key, scene, camera, S, S);
}

function stage(shadowExtent: number): THREE.Scene {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  const scene = new THREE.Scene();
  addLights(scene, shadowExtent);
  return scene;
}

function shoot(key: string, scene: THREE.Scene, camera: THREE.Camera, w: number, h: number): string {
  renderer!.setSize(w, h, false);
  renderer!.render(scene, camera);
  const url = renderer!.domElement.toDataURL('image/png');
  cache.set(key, url);
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
  return url;
}
