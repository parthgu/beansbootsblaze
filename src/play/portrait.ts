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
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setSize(W, H, false);
  }

  const scene = new THREE.Scene();
  addLights(scene, 34);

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

  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  cache.set(key, url);

  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
  return url;
}
