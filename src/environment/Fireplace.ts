import * as THREE from 'three';
import * as xb from 'xrblocks';
import {FIREPLACE_WORLD_POS, FIREPLACE_YAW, THEME_CONFIGS} from '../constants.ts';
import {ProceduralTextureSet} from '../textures.ts';
import {AnchorPoint, HolidayThemeId, LightPattern, RoomLightingMode} from '../types.ts';

const _dummy = new THREE.Object3D();
const _tempColor = new THREE.Color();

export const FIRE_INTENSITY_LABELS = ['Cozy Embers', 'Crackling Hearth', 'Roaring Fire'] as const;

class InteractiveFirebox extends xb.Script {
  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    private onStoke: (worldPos: THREE.Vector3) => void
  ) {
    super();
    this.name = 'Interactive Fireplace Fire';
    const hitMesh = new THREE.Mesh(geometry, material);
    hitMesh.position.set(0, 0.34, 0.08);
    this.add(hitMesh);
  }

  private triggerStoke(event: {stopPropagation?: () => void}) {
    event.stopPropagation?.();
    const wp = new THREE.Vector3();
    this.getWorldPosition(wp);
    wp.y += 0.36;
    this.onStoke(wp);
  }

  onObjectSelectStart(event: xb.SelectEvent) {
    this.triggerStoke(event);
  }

  onObjectTouchStart(event: xb.ObjectTouchStartEvent) {
    event.preventDefault();
    this.triggerStoke(event);
  }
}

export class Fireplace extends THREE.Group {
  private fireLight: THREE.PointLight;
  private sharedCandleLight: THREE.PointLight;
  private flames: THREE.Mesh[] = [];
  private emberMat!: THREE.MeshStandardMaterial;
  private garlandBulbs!: THREE.InstancedMesh;
  private shelfMesh!: THREE.Mesh;
  private bulbCount = 24;
  private bulbBaseColors: THREE.Color[] = [];
  private bulbsDirty = true;
  private lightMode: LightPattern = 'twinkle';
  private lightBrightness = 0.85;
  private roomLighting: RoomLightingMode = 'cabin_full';
  private fireLevel = 1; // 0 = cozy, 1 = crackling, 2 = roaring
  private litCandleCount = 1;
  private wreathBowMat!: THREE.MeshStandardMaterial;
  private localAnchors: {
    id: string;
    anchorType: 'hang' | 'ledge';
    pos: THREE.Vector3;
    normal: THREE.Vector3;
  }[] = [];

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor(
    private textures: ProceduralTextureSet,
    private onFireStoked?: (level: number, worldPos: THREE.Vector3) => void
  ) {
    super();
    this.name = 'Alpine Stone Fireplace';
    this.position.set(
      FIREPLACE_WORLD_POS[0],
      FIREPLACE_WORLD_POS[1],
      FIREPLACE_WORLD_POS[2]
    );
    this.rotation.y = FIREPLACE_YAW;

    (this as THREE.Object3D & {xb?: {pointerEvents: 'none'}}).xb = {
      pointerEvents: 'none',
    };

    this.fireLight = new THREE.PointLight(0xff8e3c, 3.0, 7.8, 1.4);
    this.fireLight.position.set(0, 0.44, 0.28);
    this.add(this.fireLight);

    // Single shared warm glow light driven by number of lit mantel candles
    this.sharedCandleLight = new THREE.PointLight(0xffc970, 0.6, 4.5, 1.6);
    this.sharedCandleLight.position.set(0, 1.52, 0.34);
    this.add(this.sharedCandleLight);

    this.buildStoneStructure();
    this.buildMantelAndGarland();
    this.buildWreath();
    this.buildFireboxAndFlames();
    this.generateMantelAnchors();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private buildStoneStructure() {
    const stoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.stoneAlbedo,
        bumpMap: this.textures.stoneBump,
        bumpScale: 0.025,
        roughness: 0.9,
        metalness: 0.03,
      })
    );
    const slateMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2b2928,
        roughness: 0.72,
        metalness: 0.08,
      })
    );

    // Raised slate hearthstone base (grounded at y = 0)
    const hearthBase = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.52, 0.1, 0.68)),
      slateMat
    );
    hearthBase.position.set(0, 0.05, 0.05);
    hearthBase.receiveShadow = true;
    hearthBase.castShadow = true;
    this.add(hearthBase);

    const pierGeo = this.trackGeo(new THREE.BoxGeometry(0.28, 1.12, 0.46));
    const leftPier = new THREE.Mesh(pierGeo, stoneMat);
    leftPier.position.set(-0.52, 0.62, -0.02);
    leftPier.castShadow = true;
    leftPier.receiveShadow = true;

    const rightPier = new THREE.Mesh(pierGeo, stoneMat);
    rightPier.position.set(0.52, 0.62, -0.02);
    rightPier.castShadow = true;
    rightPier.receiveShadow = true;

    const backWall = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.86, 1.12, 0.12)),
      slateMat
    );
    backWall.position.set(0, 0.62, -0.2);

    const lintel = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.32, 0.28, 0.46)),
      stoneMat
    );
    lintel.position.set(0, 1.04, -0.02);

    // Upper chimney breast: front stone face is at localZ = -0.06 + 0.18 = +0.12
    const chimney = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.06, 1.55, 0.36)),
      stoneMat
    );
    chimney.position.set(0, 2.02, -0.06);

    this.add(leftPier, rightPier, backWall, lintel, chimney);
  }

  private buildMantelAndGarland() {
    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc89e78,
        map: this.textures.woodAlbebo,
        roughness: 0.68,
        metalness: 0.05,
      })
    );

    // Heavy carved timber mantelpiece shelf (top surface at localY = 1.28, localZ = -0.25 .. +0.31)
    this.shelfMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.48, 0.1, 0.56)),
      woodMat
    );
    this.shelfMesh.position.set(0, 1.23, 0.03);
    this.shelfMesh.castShadow = true;
    this.shelfMesh.receiveShadow = true;
    this.add(this.shelfMesh);

    const corbelGeo = this.trackGeo(new THREE.BoxGeometry(0.11, 0.14, 0.16));
    for (const x of [-0.55, 0.55]) {
      const corbel = new THREE.Mesh(corbelGeo, woodMat);
      corbel.position.set(x, 1.13, 0.18);
      this.add(corbel);
    }

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.64, 1.18, 0.31),
      new THREE.Vector3(-0.34, 1.09, 0.34),
      new THREE.Vector3(0, 1.14, 0.33),
      new THREE.Vector3(0.34, 1.09, 0.34),
      new THREE.Vector3(0.64, 1.18, 0.31),
    ]);
    const garlandGeo = this.trackGeo(new THREE.TubeGeometry(curve, 36, 0.042, 8, false));
    const pineMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x194829,
        roughness: 0.85,
        metalness: 0.02,
      })
    );
    this.add(new THREE.Mesh(garlandGeo, pineMat));

    const bulbGeo = this.trackGeo(new THREE.SphereGeometry(0.013, 8, 6));
    const bulbMat = this.trackMat(new THREE.MeshBasicMaterial({color: 0xffffff}));
    this.garlandBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, this.bulbCount);
    for (let i = 0; i < this.bulbCount; i++) {
      const t = i / (this.bulbCount - 1);
      const pt = curve.getPointAt(t);
      _dummy.position.set(pt.x, pt.y - 0.01, pt.z + 0.04);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.garlandBulbs.setMatrixAt(i, _dummy.matrix);
      this.bulbBaseColors.push(new THREE.Color(0xffd28a));
    }
    this.garlandBulbs.instanceMatrix.needsUpdate = true;
    this.garlandBulbs.computeBoundingSphere();
    this.add(this.garlandBulbs);
    this.applyThemeColors('classic');
  }

  private buildWreath() {
    const wreathGroup = new THREE.Group();
    wreathGroup.position.set(0, 1.76, 0.14);

    const pineMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1b502d,
        roughness: 0.84,
        metalness: 0.02,
      })
    );
    const ring = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.22, 0.055, 10, 28)),
      pineMat
    );
    wreathGroup.add(ring);

    const berryMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc9202a,
        roughness: 0.3,
        metalness: 0.1,
      })
    );
    const berryGeo = this.trackGeo(new THREE.SphereGeometry(0.016, 8, 8));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const b = new THREE.Mesh(berryGeo, berryMat);
      b.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.048);
      wreathGroup.add(b);
    }

    this.wreathBowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb81d24,
        roughness: 0.6,
        metalness: 0.1,
      })
    );
    const bowLoopGeo = this.trackGeo(new THREE.TorusGeometry(0.045, 0.014, 8, 18));
    for (const dir of [-1, 1]) {
      const loop = new THREE.Mesh(bowLoopGeo, this.wreathBowMat);
      loop.position.set(dir * 0.05, -0.22, 0.05);
      loop.scale.set(1.1, 0.75, 0.6);
      wreathGroup.add(loop);
    }
    this.add(wreathGroup);
  }

  private buildFireboxAndFlames() {
    const ironMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1c1b1c,
        roughness: 0.55,
        metalness: 0.75,
      })
    );
    const barkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b261b,
        roughness: 0.94,
        metalness: 0.0,
      })
    );
    this.emberMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x451205,
        emissive: 0xff4500,
        emissiveIntensity: 1.4,
        roughness: 0.9,
      })
    );

    const emberBed = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.24, 0.27, 0.05, 16)),
      this.emberMat
    );
    emberBed.position.set(0, 0.13, 0.0);
    this.add(emberBed);

    const logGeo = this.trackGeo(new THREE.CylinderGeometry(0.052, 0.058, 0.48, 10));
    logGeo.rotateZ(Math.PI / 2);
    const log1 = new THREE.Mesh(logGeo, barkMat);
    log1.position.set(0, 0.2, 0.04);
    log1.rotation.y = 0.2;
    const log2 = new THREE.Mesh(logGeo, barkMat);
    log2.position.set(0.02, 0.21, -0.05);
    log2.rotation.y = -0.24;
    const log3 = new THREE.Mesh(logGeo, barkMat);
    log3.position.set(0, 0.27, 0.0);
    log3.rotation.y = 0.04;
    this.add(log1, log2, log3);

    const barGeo = this.trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6));
    for (let bx = -0.22; bx <= 0.22; bx += 0.09) {
      const bar = new THREE.Mesh(barGeo, ironMat);
      bar.position.set(bx, 0.18, 0.16);
      this.add(bar);
    }

    const flameColors = [0xff5500, 0xff8c1a, 0xffcc33, 0xff6e1a, 0xffae22];
    for (let i = 0; i < 5; i++) {
      const fMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: flameColors[i],
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const flame = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(0.055 - i * 0.005, 0.24 + (i % 2) * 0.07, 8)),
        fMat
      );
      flame.position.set((i - 2) * 0.075, 0.34, (i % 2 === 0 ? 0.02 : -0.02));
      this.flames.push(flame);
      this.add(flame);
    }

    // Interactive invisible trigger over the flames/logs so user can click or touch to stoke the fire
    const hitGeo = this.trackGeo(new THREE.BoxGeometry(0.68, 0.54, 0.42));
    const hitMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const fireTrigger = new InteractiveFirebox(hitGeo, hitMat, (wp) => {
      this.stokeFire(wp);
    });
    this.add(fireTrigger);
  }

  stokeFire(worldPos?: THREE.Vector3) {
    this.fireLevel = (this.fireLevel + 1) % 3;
    const wp = worldPos ?? this.getFireWorldPosition();
    this.onFireStoked?.(this.fireLevel, wp);
  }

  getFireLevel(): number {
    return this.fireLevel;
  }

  setLitCandleCount(count: number) {
    this.litCandleCount = count;
  }

  setRoomLightingMode(mode: RoomLightingMode) {
    this.roomLighting = mode;
  }

  private generateMantelAnchors() {
    const hookXs = [-0.52, -0.26, 0.0, 0.26, 0.52];
    for (let i = 0; i < hookXs.length; i++) {
      this.localAnchors.push({
        id: `mantel-hang-${i}`,
        anchorType: 'hang',
        pos: new THREE.Vector3(hookXs[i], 1.15, 0.35),
        normal: new THREE.Vector3(0, 0, 1),
      });
    }

    // Seated cleanly at localZ = 0.23 in front of chimney stone front face (0.12)
    const ledgeXs = [-0.5, -0.25, 0.0, 0.25, 0.5];
    for (let i = 0; i < ledgeXs.length; i++) {
      this.localAnchors.push({
        id: `mantel-ledge-${i}`,
        anchorType: 'ledge',
        pos: new THREE.Vector3(ledgeXs[i], 1.285, 0.23),
        normal: new THREE.Vector3(0, 1, 0),
      });
    }
  }

  /** Exposed shelf mesh for raycast placement */
  getRayTargets(): THREE.Object3D[] {
    return [this.shelfMesh];
  }

  /** Clamp a world point out of the chimney stone wall (localZ <= 0.175 when above mantel) */
  clampWorldOutOfChimney(worldPos: THREE.Vector3, radius = 0.05): boolean {
    const invQuat = this.quaternion.clone().invert();
    const local = worldPos.clone().sub(this.position).applyQuaternion(invQuat);

    let clamped = false;
    // Above mantel (y >= 1.25): chimney stone front is at localZ = 0.12; keep objects >= 0.12 + radius
    if (
      local.y >= 1.22 &&
      local.y <= 2.9 &&
      Math.abs(local.x) <= 0.56 + radius &&
      local.z < 0.12 + radius &&
      local.z > -0.28
    ) {
      local.z = 0.12 + radius;
      clamped = true;
    }

    if (clamped) {
      worldPos.copy(local).applyQuaternion(this.quaternion).add(this.position);
    }
    return clamped;
  }

  getAnchorsWorld(): AnchorPoint[] {
    this.updateMatrixWorld();
    return this.localAnchors.map((a) => {
      const worldPos = a.pos.clone().applyMatrix4(this.matrixWorld);
      const worldNormal = a.normal
        .clone()
        .applyQuaternion(this.quaternion)
        .normalize();
      return {
        id: a.id,
        zone: 'mantel',
        anchorType: a.anchorType,
        position: worldPos,
        normal: worldNormal,
      };
    });
  }

  getFireWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    out.set(0, 0.36, 0.1).applyMatrix4(this.matrixWorld);
    return out;
  }

  applyThemeColors(theme: HolidayThemeId) {
    const cfg = THEME_CONFIGS[theme];
    for (let i = 0; i < this.bulbCount; i++) {
      this.bulbBaseColors[i].setHex(cfg.lightColors[i % cfg.lightColors.length]);
    }
    if (this.wreathBowMat) {
      this.wreathBowMat.color.setHex(cfg.ribbonColor);
    }
    this.bulbsDirty = true;
  }

  setLightSettings(mode: LightPattern, brightness: number) {
    this.lightMode = mode;
    this.lightBrightness = THREE.MathUtils.clamp(brightness, 0.05, 1.0);
    this.bulbsDirty = true;
  }

  update(elapsed: number) {
    const levelScale = this.fireLevel === 0 ? 0.62 : this.fireLevel === 2 ? 1.48 : 1.0;
    const modeBoost = this.roomLighting === 'candle_hearth' ? 1.32 : 1.0;

    const flicker =
      (2.4 +
        Math.sin(elapsed * 9.3) * 0.32 +
        Math.cos(elapsed * 15.7) * 0.18 +
        Math.sin(elapsed * 23.1) * 0.1) *
      levelScale *
      modeBoost;
    this.fireLight.intensity = flicker;
    this.emberMat.emissiveIntensity = 1.1 + this.fireLevel * 0.65;

    const candleBoost = this.roomLighting === 'candle_hearth' ? 1.15 : 0.45;
    this.sharedCandleLight.intensity = Math.min(2.6, this.litCandleCount * candleBoost) *
      (0.92 + 0.08 * Math.sin(elapsed * 11));

    for (let i = 0; i < this.flames.length; i++) {
      const flame = this.flames[i];
      const wave = Math.sin(elapsed * (8 + i * 2.1) + i * 1.3);
      flame.scale.set(
        (0.86 + wave * 0.1) * (0.82 + this.fireLevel * 0.18),
        (0.8 + Math.cos(elapsed * (11 + i) + i) * 0.24) * levelScale,
        (0.86 - wave * 0.08) * (0.82 + this.fireLevel * 0.18)
      );
      flame.rotation.z = wave * 0.12;
    }

    if (this.lightMode === 'steady' && !this.bulbsDirty) {
      return;
    }

    const baseGain = 0.2 + this.lightBrightness * 1.1;
    for (let i = 0; i < this.bulbCount; i++) {
      let pulse = 1.0;
      if (this.lightMode === 'twinkle') {
        pulse = 0.45 + 0.55 * Math.sin(elapsed * 3.1 + i * 0.9);
      } else if (this.lightMode === 'chase') {
        pulse = Math.sin(elapsed * 5.2 - i * 0.55) > 0.2 ? 1.15 : 0.25;
      } else if (this.lightMode === 'hearth') {
        pulse = 0.65 + 0.35 * Math.sin(elapsed * 4.2 + i);
      }
      _tempColor.copy(this.bulbBaseColors[i]).multiplyScalar(baseGain * pulse);
      this.garlandBulbs.setColorAt(i, _tempColor);
    }
    if (this.garlandBulbs.instanceColor) {
      this.garlandBulbs.instanceColor.needsUpdate = true;
    }
    this.bulbsDirty = false;

    void _tempColor;
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
