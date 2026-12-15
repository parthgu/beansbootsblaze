'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { DOGS } from '../data/dogs';
import { DogRig } from '../play/dogRig';
import { addLights, makeRenderer } from '../play/stage';

/**
 * Every dog in every pose, for tuning the models in src/data/dogs.ts.
 * Open /lab while running `npm run dev`. Add ?dog=0 (1, 2) for a close-up and ?yaw=-1.2 to turn them.
 */
export default function Lab() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const renderer = makeRenderer(canvas);
    const scene = new THREE.Scene();
    addLights(scene, 90);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.18 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const q = new URLSearchParams(location.search);
    const only = q.get('dog');
    const yaw = parseFloat(q.get('yaw') ?? '0.6');
    const poses = ['stand', 'sit', 'lie', 'sleep', 'bow', 'rear', 'brace', 'sniff'] as const;
    const rigs: DogRig[] = [];
    DOGS.forEach((d, row) => {
      if (only !== null && +only !== row) return;
      poses.forEach((name, i) => {
        const rig = new DogRig(d.look, row + 1);
        rig.setPose(rig[name]());
        rig.snap();
        rig.root.position.set((i - 3.5) * 21, 0, only !== null ? 0 : (row - 1) * 26);
        rig.root.rotation.y = yaw;
        if (name === 'stand' && row === 2) { rig.gaitAmp = 1; rig.gallop = 1; }
        if (name === 'stand' && row === 0) { rig.gaitAmp = 1; }
        rig.wag = 0.8;
        scene.add(rig.root);
        rigs.push(rig);
      });
    });
    const camera = new THREE.PerspectiveCamera(only !== null ? 12 : 24, 1, 1, 1000);
    const fit = () => {
      const w = window.innerWidth, h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.set(0, only !== null ? 60 : 95, only !== null ? 205 : 190);
      camera.lookAt(0, 4, 0);
      camera.updateProjectionMatrix();
    };
    fit();
    window.addEventListener('resize', fit);
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      for (const r of rigs) { r.gaitPhase += dt * 9; r.update(dt); }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', fit); renderer.dispose(); };
  }, []);
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', background: '#fce8ef' }} />;
}
