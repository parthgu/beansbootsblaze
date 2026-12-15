import * as THREE from 'three';

/** Lighting shared by the yard and the dog portraits, so they read as one world. */
export function addLights(scene: THREE.Scene, shadowExtent = 80): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xffe3b0, 1.55));
  const sun = new THREE.DirectionalLight(0xfff0d2, 2.1);
  sun.position.set(-58, 96, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.4;
  sun.shadow.radius = 3;
  const cam = sun.shadow.camera;
  cam.near = 10;
  cam.far = 320;
  cam.left = -shadowExtent;
  cam.right = shadowExtent;
  cam.top = shadowExtent;
  cam.bottom = -shadowExtent;
  scene.add(sun);
  scene.add(sun.target);
  return sun;
}

export function makeRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return renderer;
}
