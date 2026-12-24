import * as THREE from 'three';

const DEFAULT_POOL_SIZE = 110;
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class SparkleSystem extends THREE.Group {
  private mesh: THREE.InstancedMesh;
  private geo: THREE.BufferGeometry;
  private mat: THREE.Material;
  private readonly poolSize: number;

  private active: Uint8Array;
  private posX: Float32Array;
  private posY: Float32Array;
  private posZ: Float32Array;
  private velX: Float32Array;
  private velY: Float32Array;
  private velZ: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private baseScale: Float32Array;
  private cursor = 0;
  private activeCount = 0;

  /** @param poolSize particle budget — smaller on mobile/low-end devices. */
  constructor(poolSize: number = DEFAULT_POOL_SIZE) {
    super();
    this.name = 'Placement Sparkle FX';
    this.poolSize = Math.max(8, Math.floor(poolSize));
    this.active = new Uint8Array(this.poolSize);
    this.posX = new Float32Array(this.poolSize);
    this.posY = new Float32Array(this.poolSize);
    this.posZ = new Float32Array(this.poolSize);
    this.velX = new Float32Array(this.poolSize);
    this.velY = new Float32Array(this.poolSize);
    this.velZ = new Float32Array(this.poolSize);
    this.age = new Float32Array(this.poolSize);
    this.life = new Float32Array(this.poolSize);
    this.baseScale = new Float32Array(this.poolSize);
    (this as THREE.Object3D & {xb?: {pointerEvents: 'none'}}).xb = {
      pointerEvents: 'none',
    };

    // Faceted 4-point star diamond glint
    this.geo = new THREE.OctahedronGeometry(0.016, 0);
    this.geo.scale(0.65, 1.4, 0.65);

    this.mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, this.poolSize);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < this.poolSize; i++) {
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(0xffd97d);
      this.mesh.setColorAt(i, _color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.add(this.mesh);
  }

  emitBurst(worldPos: THREE.Vector3, colorHex = 0xffd97d, count = 22) {
    for (let n = 0; n < count; n++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.poolSize;

      if (!this.active[idx]) {
        this.active[idx] = 1;
        this.activeCount++;
      }
      this.posX[idx] = worldPos.x + (Math.random() - 0.5) * 0.04;
      this.posY[idx] = worldPos.y + (Math.random() - 0.5) * 0.04;
      this.posZ[idx] = worldPos.z + (Math.random() - 0.5) * 0.04;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const speed = 0.25 + Math.random() * 0.52;
      this.velX[idx] = Math.sin(phi) * Math.cos(theta) * speed;
      this.velY[idx] = Math.cos(phi) * speed * 0.7 + 0.24;
      this.velZ[idx] = Math.sin(phi) * Math.sin(theta) * speed;

      this.age[idx] = 0;
      this.life[idx] = 0.55 + Math.random() * 0.45;
      this.baseScale[idx] = 0.7 + Math.random() * 0.85;

      _color.setHex(colorHex);
      if (n % 2 === 0) _color.offsetHSL(0, 0, 0.18);
      this.mesh.setColorAt(idx, _color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number, elapsed: number) {
    if (this.activeCount === 0) return;
    let anyUpdated = false;
    for (let i = 0; i < this.poolSize; i++) {
      if (!this.active[i]) continue;
      anyUpdated = true;
      this.age[i] += dt;
      const t = this.age[i] / this.life[i];
      if (t >= 1) {
        this.active[i] = 0;
        this.activeCount = Math.max(0, this.activeCount - 1);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      this.velY[i] -= 0.75 * dt; // Gentle fairy-dust gravity
      this.posX[i] += this.velX[i] * dt;
      this.posY[i] += this.velY[i] * dt;
      this.posZ[i] += this.velZ[i] * dt;

      const envelope = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
      const twinkle = 0.75 + 0.25 * Math.sin(elapsed * 22 + i * 1.7);
      const s = Math.max(0, this.baseScale[i] * envelope * twinkle);

      _dummy.position.set(this.posX[i], this.posY[i], this.posZ[i]);
      _dummy.rotation.set(elapsed * 3 + i, elapsed * 4.5 + i, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyUpdated) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
