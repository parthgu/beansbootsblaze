import * as THREE from 'three';

interface Bit {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  size: number;
}

/** Little cubes that fly up and fall: water from the pool, sand from the pit. */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private bits: Bit[] = [];
  private next = 0;
  private m = new THREE.Matrix4();
  private c = new THREE.Color();

  constructor(private capacity = 280) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), capacity);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < capacity; i++) {
      this.bits.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0 });
      this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
      this.mesh.setColorAt(i, this.c.set(0xffffff));
    }
  }

  /** Throw `count` bits up and outward from a point. `power` scales how hard. */
  emit(x: number, y: number, z: number, colors: number[], count: number, power = 1) {
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % this.capacity;
      const a = Math.random() * Math.PI * 2;
      const out = (4 + Math.random() * 10) * power;
      const b = this.bits[i];
      b.x = x;
      b.y = y;
      b.z = z;
      b.vx = Math.sin(a) * out;
      b.vz = Math.cos(a) * out;
      b.vy = (16 + Math.random() * 16) * power;
      b.life = 0.7 + Math.random() * 0.5;
      b.size = 0.5 + Math.random() * 0.5;
      this.mesh.setColorAt(i, this.c.set(colors[Math.floor(Math.random() * colors.length)]));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    for (let i = 0; i < this.capacity; i++) {
      const b = this.bits[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      b.vy -= 70 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.y < 0) b.life = 0;
      const s = b.life > 0 ? b.size * Math.min(1, b.life * 4) : 0;
      this.m.makeScale(s, s, s).setPosition(b.x, b.y, b.z);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
