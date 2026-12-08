import * as THREE from 'three';
import {THEME_CONFIGS, TREE_WORLD_POS} from '../constants.ts';
import {AnchorPoint, HolidayThemeId, LightPattern, TopperKind} from '../types.ts';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _tempColor = new THREE.Color();

export class ChristmasTree extends THREE.Group {
  private foliageGroup = new THREE.Group();
  private boughCones: THREE.Mesh[] = [];
  private needlesInstanced!: THREE.InstancedMesh;
  private lightBulbsMesh!: THREE.InstancedMesh;
  private garlandMat!: THREE.MeshStandardMaterial;
  private giftBoxMats: THREE.MeshStandardMaterial[] = [];
  private giftRibbonMats: THREE.MeshStandardMaterial[] = [];
  private bulbCount = 72;
  private bulbBaseColors: THREE.Color[] = [];
  private bulbPhases = new Float32Array(this.bulbCount);
  private bulbsDirty = true;
  private topperHolder = new THREE.Group();
  private toppers: Record<TopperKind, THREE.Group>;
  private activeTopper: TopperKind = 'star';
  private activeTheme: HolidayThemeId = 'classic';
  private lightMode: LightPattern = 'twinkle';
  private lightBrightness = 0.85;
  private localAnchors: {pos: THREE.Vector3; normal: THREE.Vector3}[] = [];

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor() {
    super();
    this.name = 'Alpine Christmas Tree';
    this.position.set(TREE_WORLD_POS[0], TREE_WORLD_POS[1], TREE_WORLD_POS[2]);

    // Non-raycasted for default reticle so rays pass cleanly to ornaments & UI;
    // explicit raycasting in OrnamentManager targets `boughCones` directly!
    (this as THREE.Object3D & {xb?: {pointerEvents: 'none'}}).xb = {
      pointerEvents: 'none',
    };

    this.buildStandAndSkirt();
    this.buildGiftBoxesUnderTree();
    this.buildTrunkAndBoughs();
    this.buildPineNeedlesInstanced();
    this.buildTinselGarland();
    this.buildFairyLights();
    this.toppers = {
      star: this.buildStarTopper(),
      crystal: this.buildCrystalTopper(),
      ribbon: this.buildRibbonTopper(),
    };
    this.topperHolder.position.set(0, 2.02, 0);
    this.add(this.topperHolder);
    this.setTopper('star');
    this.generateBranchAnchors();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private buildStandAndSkirt() {
    // Festive quilted velvet tree skirt
    const skirtProfile = [
      new THREE.Vector2(0.06, 0.045),
      new THREE.Vector2(0.28, 0.032),
      new THREE.Vector2(0.54, 0.015),
      new THREE.Vector2(0.58, 0.004),
    ];
    const skirtGeo = this.trackGeo(new THREE.LatheGeometry(skirtProfile, 36));
    const skirtMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7c1922,
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.receiveShadow = true;
    this.add(skirt);

    // Gold braided skirt trim ring
    const trimGeo = this.trackGeo(new THREE.TorusGeometry(0.56, 0.014, 10, 40));
    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9ad44,
        roughness: 0.35,
        metalness: 0.72,
      })
    );
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.012;
    this.add(trim);

    // Turned cast-brass pot collar
    const standProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.16, 0.0),
      new THREE.Vector2(0.13, 0.09),
      new THREE.Vector2(0.15, 0.14),
      new THREE.Vector2(0.09, 0.15),
    ];
    const standGeo = this.trackGeo(new THREE.LatheGeometry(standProfile, 24));
    const standMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b2416,
        roughness: 0.55,
        metalness: 0.2,
      })
    );
    const stand = new THREE.Mesh(standGeo, standMat);
    stand.castShadow = true;
    this.add(stand);
  }

  private buildGiftBoxesUnderTree() {
    const specs = [
      {pos: [0.34, 0.075, 0.34], size: [0.22, 0.15, 0.19], yaw: 0.35, boxColor: 0xb81d24, ribColor: 0xe6bf55},
      {pos: [-0.36, 0.065, 0.37], size: [0.18, 0.13, 0.18], yaw: -0.45, boxColor: 0x1e6b3c, ribColor: 0xf2e3c6},
      {pos: [0.06, 0.055, 0.48], size: [0.16, 0.11, 0.14], yaw: 0.12, boxColor: 0xd4a024, ribColor: 0xb81d24},
    ];

    for (const spec of specs) {
      const boxGroup = new THREE.Group();
      boxGroup.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      boxGroup.rotation.y = spec.yaw;

      const boxMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: spec.boxColor,
          roughness: 0.55,
          metalness: 0.08,
        })
      );
      const ribMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: spec.ribColor,
          roughness: 0.3,
          metalness: 0.55,
        })
      );
      this.giftBoxMats.push(boxMat);
      this.giftRibbonMats.push(ribMat);

      const boxMesh = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(spec.size[0], spec.size[1], spec.size[2])),
        boxMat
      );
      boxMesh.castShadow = true;
      boxMesh.receiveShadow = true;

      const bandX = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(spec.size[0] + 0.008, spec.size[1] + 0.006, 0.028)),
        ribMat
      );
      const bandZ = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.028, spec.size[1] + 0.006, spec.size[2] + 0.008)),
        ribMat
      );
      const bow = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(0.024, 0.007, 6, 12)),
        ribMat
      );
      bow.position.y = spec.size[1] * 0.5 + 0.012;
      bow.rotation.x = Math.PI / 2;

      boxGroup.add(boxMesh, bandX, bandZ, bow);
      this.add(boxGroup);
    }
  }

  private buildTrunkAndBoughs() {
    const trunkProfile = [
      new THREE.Vector2(0.085, 0.08),
      new THREE.Vector2(0.068, 0.65),
      new THREE.Vector2(0.042, 1.35),
      new THREE.Vector2(0.016, 1.98),
    ];
    const trunkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x452919,
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    const trunk = new THREE.Mesh(
      this.trackGeo(new THREE.LatheGeometry(trunkProfile, 14)),
      trunkMat
    );
    trunk.castShadow = true;
    this.add(trunk);

    const boughMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x164427,
        roughness: 0.85,
        metalness: 0.02,
        flatShading: true,
      })
    );

    const tiers = [
      {y: 0.52, r: 0.66, h: 0.54},
      {y: 0.78, r: 0.57, h: 0.5},
      {y: 1.04, r: 0.48, h: 0.46},
      {y: 1.28, r: 0.39, h: 0.42},
      {y: 1.5, r: 0.3, h: 0.36},
      {y: 1.7, r: 0.21, h: 0.31},
      {y: 1.88, r: 0.12, h: 0.26},
    ];

    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      const cone = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(t.r, t.h, 11, 1)),
        boughMat
      );
      cone.position.y = t.y;
      cone.rotation.y = i * 0.45;
      cone.castShadow = true;
      cone.receiveShadow = true;
      this.boughCones.push(cone);
      this.foliageGroup.add(cone);
    }
    this.add(this.foliageGroup);
  }

  private buildPineNeedlesInstanced() {
    const count = 150;
    const tuftGeo = this.trackGeo(new THREE.ConeGeometry(0.055, 0.15, 5));
    tuftGeo.rotateX(Math.PI * 0.42);
    const tuftMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.86,
        metalness: 0.02,
      })
    );
    const inst = new THREE.InstancedMesh(tuftGeo, tuftMat, count);
    inst.castShadow = false;
    inst.receiveShadow = true;
    this.needlesInstanced = inst;

    for (let i = 0; i < count; i++) {
      const t = i / count;
      const y = 0.36 + t * 1.62;
      const angle = i * 2.39996; // Golden angle distribution
      const maxR = this.radiusAtY(y);
      const r = maxR * (0.72 + (i % 5) * 0.07);

      _dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      _dummy.rotation.set(0, -angle + Math.PI / 2, 0);
      const s = 0.9 + ((i * 7) % 11) * 0.03;
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    this.foliageGroup.add(inst);
    this.updatePineNeedleColors('classic');
  }

  private updatePineNeedleColors(theme: HolidayThemeId) {
    if (!this.needlesInstanced) return;
    const shades =
      theme === 'winter'
        ? [0x1c5138, 0x2d6d55, 0x4c8875, 0x9fc8c8] // Subtle frost-kissed tips
        : theme === 'whimsical'
          ? [0x1b5c34, 0x287846, 0x164a2a, 0x358d53]
          : [0x1a502d, 0x226338, 0x154024, 0x2b7042];
    const count = this.needlesInstanced.count;
    for (let i = 0; i < count; i++) {
      _color.setHex(shades[i % shades.length]);
      this.needlesInstanced.setColorAt(i, _color);
    }
    if (this.needlesInstanced.instanceColor) {
      this.needlesInstanced.instanceColor.needsUpdate = true;
    }
  }

  private buildTinselGarland() {
    const points: THREE.Vector3[] = [];
    const turns = 4.6;
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = 0.44 + t * 1.44;
      const r = this.radiusAtY(y) * 1.03;
      const angle = t * turns * Math.PI * 2 + 1.1;
      points.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const ribbonGeo = this.trackGeo(new THREE.TubeGeometry(curve, 48, 0.014, 5, false));
    this.garlandMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: THEME_CONFIGS.classic.ribbonColor,
        roughness: 0.35,
        metalness: 0.45,
      })
    );
    this.add(new THREE.Mesh(ribbonGeo, this.garlandMat));
  }

  private radiusAtY(y: number): number {
    const clamped = THREE.MathUtils.clamp((y - 0.3) / 1.72, 0, 1);
    return THREE.MathUtils.lerp(0.68, 0.06, clamped);
  }

  private buildFairyLights() {
    const points: THREE.Vector3[] = [];
    const turns = 6.5;
    const steps = 68;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = 0.38 + t * 1.56;
      const r = this.radiusAtY(y) * 1.02;
      const angle = t * turns * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const wireGeo = this.trackGeo(new THREE.TubeGeometry(curve, 64, 0.004, 5, false));
    const wireMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0d2817,
        roughness: 0.7,
        metalness: 0.1,
      })
    );
    this.add(new THREE.Mesh(wireGeo, wireMat));

    const bulbGeo = this.trackGeo(new THREE.SphereGeometry(0.016, 8, 6));
    const bulbMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
      })
    );
    this.lightBulbsMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, this.bulbCount);

    for (let i = 0; i < this.bulbCount; i++) {
      const t = i / (this.bulbCount - 1);
      const pt = curve.getPointAt(t);
      _dummy.position.copy(pt);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.lightBulbsMesh.setMatrixAt(i, _dummy.matrix);
      this.bulbPhases[i] = i * 0.57;
      this.bulbBaseColors.push(new THREE.Color(0xffd28a));
    }
    this.lightBulbsMesh.instanceMatrix.needsUpdate = true;
    this.lightBulbsMesh.computeBoundingSphere();
    this.add(this.lightBulbsMesh);
    this.applyThemeColors('classic');
  }

  private buildStarTopper(): THREE.Group {
    const group = new THREE.Group();
    const starShape = new THREE.Shape();
    const spikes = 5;
    const outerR = 0.115;
    const innerR = 0.048;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / (spikes * 2)) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) starShape.moveTo(x, y);
      else starShape.lineTo(x, y);
    }
    starShape.closePath();

    const starGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(starShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.008,
        bevelSegments: 2,
      })
    );
    starGeo.center();

    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf7ca52,
        emissive: 0xffb32c,
        emissiveIntensity: 0.55,
        roughness: 0.18,
        metalness: 0.92,
      })
    );
    const starMesh = new THREE.Mesh(starGeo, goldMat);
    starMesh.position.y = 0.09;
    group.add(starMesh);

    const gemMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff3c4,
        emissive: 0xffe494,
        emissiveIntensity: 1.1,
        roughness: 0.1,
        metalness: 0.2,
      })
    );
    const gem = new THREE.Mesh(
      this.trackGeo(new THREE.OctahedronGeometry(0.028, 0)),
      gemMat
    );
    gem.position.set(0, 0.09, 0.02);
    group.add(gem);

    const coil = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.018, 0.026, 0.06, 12)),
      goldMat
    );
    coil.position.y = -0.01;
    group.add(coil);

    return group;
  }

  private buildCrystalTopper(): THREE.Group {
    const group = new THREE.Group();
    const crystalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdff4ff,
        emissive: 0x7bc8ff,
        emissiveIntensity: 0.45,
        roughness: 0.08,
        metalness: 0.25,
      })
    );
    const silverMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe3ecf5,
        roughness: 0.2,
        metalness: 0.9,
      })
    );

    const centerSpire = new THREE.Mesh(
      this.trackGeo(new THREE.OctahedronGeometry(0.075, 0)),
      crystalMat
    );
    centerSpire.scale.set(0.65, 1.85, 0.65);
    centerSpire.position.y = 0.11;
    group.add(centerSpire);

    const shardGeo = this.trackGeo(new THREE.ConeGeometry(0.022, 0.11, 5));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(shardGeo, crystalMat);
      shard.position.set(Math.cos(a) * 0.04, 0.06, Math.sin(a) * 0.04);
      shard.rotation.z = -Math.cos(a) * 0.65;
      shard.rotation.x = Math.sin(a) * 0.65;
      group.add(shard);
    }

    const collar = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.022, 0.028, 0.055, 12)),
      silverMat
    );
    collar.position.y = -0.01;
    group.add(collar);
    return group;
  }

  private buildRibbonTopper(): THREE.Group {
    const group = new THREE.Group();
    const velvetMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc91e2b,
        roughness: 0.68,
        metalness: 0.08,
      })
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4c55b,
        roughness: 0.25,
        metalness: 0.85,
      })
    );

    const knot = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.036, 16, 12)),
      velvetMat
    );
    knot.position.y = 0.06;
    group.add(knot);

    const loopGeo = this.trackGeo(new THREE.TorusGeometry(0.056, 0.018, 10, 24));
    for (const dir of [-1, 1]) {
      const loop = new THREE.Mesh(loopGeo, velvetMat);
      loop.position.set(dir * 0.064, 0.075, 0);
      loop.rotation.y = dir * 0.25;
      loop.scale.set(1.15, 0.72, 0.6);
      group.add(loop);

      const tail = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.032, 0.16, 0.01)),
        velvetMat
      );
      tail.position.set(dir * 0.048, -0.02, 0.02);
      tail.rotation.z = dir * 0.34;
      group.add(tail);
    }

    const trim = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.034, 0.008, 8, 20)),
      goldMat
    );
    trim.position.y = 0.06;
    group.add(trim);
    return group;
  }

  private generateBranchAnchors() {
    const layers = [
      {y: 0.56, count: 9},
      {y: 0.82, count: 8},
      {y: 1.08, count: 8},
      {y: 1.32, count: 7},
      {y: 1.54, count: 6},
      {y: 1.74, count: 5},
    ];
    for (let l = 0; l < layers.length; l++) {
      const layer = layers[l];
      const r = this.radiusAtY(layer.y) * 0.96;
      for (let i = 0; i < layer.count; i++) {
        const a = (i / layer.count) * Math.PI * 2 + l * 0.35;
        const pos = new THREE.Vector3(Math.cos(a) * r, layer.y, Math.sin(a) * r);
        const normal = new THREE.Vector3(Math.cos(a), 0.25, Math.sin(a)).normalize();
        this.localAnchors.push({pos, normal});
      }
    }
  }

  /** Exposed bough cones so Raycaster can snap ornaments anywhere on the tree */
  getRayTargets(): THREE.Object3D[] {
    return this.boughCones;
  }

  getAnchorsWorld(): AnchorPoint[] {
    return this.localAnchors.map((a, idx) => ({
      id: `tree-${idx}`,
      zone: 'tree',
      anchorType: 'hang',
      position: a.pos.clone().add(this.position),
      normal: a.normal.clone(),
    }));
  }

  setTopper(kind: TopperKind) {
    this.activeTopper = kind;
    this.topperHolder.clear();
    this.topperHolder.add(this.toppers[kind]);
  }

  getTopper(): TopperKind {
    return this.activeTopper;
  }

  applyThemeColors(theme: HolidayThemeId) {
    this.activeTheme = theme;
    const cfg = THEME_CONFIGS[theme];
    const palette = cfg.lightColors;
    for (let i = 0; i < this.bulbCount; i++) {
      this.bulbBaseColors[i].setHex(palette[i % palette.length]);
    }
    if (this.garlandMat) {
      this.garlandMat.color.setHex(cfg.ribbonColor);
    }
    this.giftBoxMats.forEach((mat, idx) => {
      mat.color.setHex(cfg.ornamentColors[idx % cfg.ornamentColors.length]);
    });
    this.giftRibbonMats.forEach((mat) => {
      mat.color.setHex(cfg.metalColor);
    });
    this.updatePineNeedleColors(theme);
    this.bulbsDirty = true;
  }

  setLightSettings(mode: LightPattern, brightness: number) {
    this.lightMode = mode;
    this.lightBrightness = THREE.MathUtils.clamp(brightness, 0.05, 1.0);
    this.bulbsDirty = true;
  }

  update(elapsed: number) {
    this.topperHolder.rotation.y = Math.sin(elapsed * 0.7) * 0.12;

    if (this.lightMode === 'steady' && !this.bulbsDirty) {
      return;
    }

    const baseGain = 0.2 + this.lightBrightness * 1.15;
    for (let i = 0; i < this.bulbCount; i++) {
      let pulse = 1.0;
      const phase = this.bulbPhases[i];
      if (this.lightMode === 'twinkle') {
        pulse = 0.45 + 0.55 * Math.sin(elapsed * 3.1 + phase * 2.1);
      } else if (this.lightMode === 'chase') {
        const wave = Math.sin(elapsed * 5.2 - i * 0.45);
        pulse = wave > 0.2 ? 1.15 : 0.25;
      } else if (this.lightMode === 'hearth') {
        pulse = 0.65 + 0.35 * Math.sin(elapsed * 4.4 + phase) * Math.cos(elapsed * 2.3 + i);
      }
      _tempColor.copy(this.bulbBaseColors[i]).multiplyScalar(baseGain * pulse);
      this.lightBulbsMesh.setColorAt(i, _tempColor);
    }
    if (this.lightBulbsMesh.instanceColor) {
      this.lightBulbsMesh.instanceColor.needsUpdate = true;
    }
    this.bulbsDirty = false;
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
