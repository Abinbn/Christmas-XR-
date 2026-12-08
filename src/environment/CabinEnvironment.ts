import * as THREE from 'three';
import {ProceduralTextureSet} from '../textures.ts';
import {FIREPLACE_WORLD_POS, TREE_WORLD_POS} from '../constants.ts';
import {RoomLightingMode} from '../types.ts';

const _dummy = new THREE.Object3D();

export class CabinEnvironment extends THREE.Group {
  private cabinShell = new THREE.Group();
  private arShadows = new THREE.Group();
  private snowMesh: THREE.InstancedMesh;
  private snowPositions: Float32Array;
  private snowSpeeds: Float32Array;
  private snowCount = 36;
  private cabinWarmLight!: THREE.PointLight;
  private hangingLampLight!: THREE.PointLight;
  private lampBulbMat!: THREE.MeshStandardMaterial;
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor(private textures: ProceduralTextureSet) {
    super();
    this.name = 'Alpine Cabin Environment';

    // Non-interactive background surfaces so reticles/rays focus on ornaments & UI
    (this.cabinShell as THREE.Object3D & {xb?: {pointerEvents: 'none'}}).xb = {
      pointerEvents: 'none',
    };
    (this.arShadows as THREE.Object3D & {xb?: {pointerEvents: 'none'}}).xb = {
      pointerEvents: 'none',
    };

    this.buildCabinShell();
    this.buildHangingLamp();
    this.buildContactShadows();

    const {mesh, positions, speeds} = this.buildWindowSnowfall();
    this.snowMesh = mesh;
    this.snowPositions = positions;
    this.snowSpeeds = speeds;
    this.cabinShell.add(this.snowMesh);

    this.add(this.cabinShell, this.arShadows);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private buildCabinShell() {
    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xead7c3,
        map: this.textures.woodAlbebo,
        roughnessMap: this.textures.woodRoughness,
        roughness: 0.72,
        metalness: 0.04,
      })
    );
    const wallLogMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9b391,
        map: this.textures.woodAlbebo,
        roughness: 0.82,
        metalness: 0.02,
      })
    );
    const ceilingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb88b66,
        map: this.textures.woodAlbebo,
        roughness: 0.88,
        metalness: 0.02,
      })
    );
    const beamMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c3620,
        roughness: 0.84,
        metalness: 0.05,
      })
    );
    const rugMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.rugAlbedo,
        roughness: 0.92,
        metalness: 0.0,
      })
    );

    // Cabin plank floor
    const floor = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(7.2, 6.8)),
      floorMat
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0.1, 0, -0.4);
    floor.receiveShadow = true;
    this.cabinShell.add(floor);

    // Cabin plank ceiling so turning/looking upward feels enclosed & cozy
    const ceiling = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(7.2, 6.8)),
      ceilingMat
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0.1, 3.45, -0.4);
    this.cabinShell.add(ceiling);

    // Woven hearth rug sitting 0.01m above floor (prevents Z-fighting)
    const rug = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.2, 0.016, 2.2)),
      rugMat
    );
    rug.position.set(0.15, 0.008, -1.65);
    rug.receiveShadow = true;
    this.cabinShell.add(rug);

    // Back, front (behind user), left, and right cabin walls
    const frontWall = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(7.2, 3.6, 0.16)),
      wallLogMat
    );
    frontWall.position.set(0.1, 1.8, -2.75);
    frontWall.receiveShadow = true;
    this.cabinShell.add(frontWall);

    const rearWall = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(7.2, 3.6, 0.16)),
      wallLogMat
    );
    rearWall.position.set(0.1, 1.8, 2.95);
    this.cabinShell.add(rearWall);

    const leftWall = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.16, 3.6, 6.8)),
      wallLogMat
    );
    leftWall.position.set(-3.45, 1.8, -0.4);
    this.cabinShell.add(leftWall);

    const rightWall = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.16, 3.6, 6.8)),
      wallLogMat
    );
    rightWall.position.set(3.65, 1.8, -0.4);
    this.cabinShell.add(rightWall);

    // Timber log ribs along back wall + ceiling rafters
    const logGeo = this.trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 7.2, 8));
    for (let i = 0; i < 4; i++) {
      const beam = new THREE.Mesh(logGeo, beamMat);
      beam.rotation.z = Math.PI / 2;
      beam.position.set(0.1, 0.45 + i * 0.9, -2.66);
      this.cabinShell.add(beam);
    }

    const rafterGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.18, 6.8));
    for (let rx = -2.4; rx <= 2.6; rx += 1.25) {
      const rafter = new THREE.Mesh(rafterGeo, beamMat);
      rafter.position.set(rx, 3.35, -0.4);
      this.cabinShell.add(rafter);
    }

    // Warm cabin ambient ceiling fill (only active in full room lighting mode)
    this.cabinWarmLight = new THREE.PointLight(0xffd7a3, 2.4, 12, 1.3);
    this.cabinWarmLight.position.set(0.1, 3.05, -0.85);
    this.cabinShell.add(this.cabinWarmLight);

    // Alpine Frosted Window on Left-Back Wall
    const winGroup = new THREE.Group();
    winGroup.position.set(-1.95, 1.72, -2.62);

    const paneMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.textures.windowNightAlbedo,
      })
    );
    const pane = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.18, 1.28)),
      paneMat
    );
    pane.position.z = 0.01;
    winGroup.add(pane);

    const frameHGeo = this.trackGeo(new THREE.BoxGeometry(1.32, 0.08, 0.08));
    const frameVGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 1.4, 0.08));
    const topF = new THREE.Mesh(frameHGeo, beamMat);
    topF.position.set(0, 0.66, 0.03);
    const botF = new THREE.Mesh(frameHGeo, beamMat);
    botF.position.set(0, -0.66, 0.03);
    const leftF = new THREE.Mesh(frameVGeo, beamMat);
    leftF.position.set(-0.62, 0, 0.03);
    const rightF = new THREE.Mesh(frameVGeo, beamMat);
    rightF.position.set(0.62, 0, 0.03);

    const mullionV = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.035, 1.28, 0.04)),
      beamMat
    );
    mullionV.position.z = 0.025;
    const mullionH = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.18, 0.035, 0.04)),
      beamMat
    );
    mullionH.position.z = 0.025;

    const sill = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.42, 0.06, 0.16)),
      beamMat
    );
    sill.position.set(0, -0.71, 0.06);

    winGroup.add(topF, botF, leftF, rightF, mullionV, mullionH, sill);
    this.cabinShell.add(winGroup);
  }

  private buildHangingLamp() {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(0.1, 2.52, -0.65);

    const ironMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x252427,
        roughness: 0.45,
        metalness: 0.82,
      })
    );
    const brassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9ad44,
        roughness: 0.3,
        metalness: 0.85,
      })
    );
    this.lampBulbMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff5db,
        emissive: 0xffc86e,
        emissiveIntensity: 1.4,
        roughness: 0.25,
      })
    );

    // Ceiling canopy & hanging stem from y=3.45 down to lamp y=2.52
    const canopy = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 0.05, 12)),
      ironMat
    );
    canopy.position.y = 0.91;

    const rod = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.88, 8)),
      ironMat
    );
    rod.position.y = 0.47;

    // Flared brass-rimmed lantern shade
    const shade = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.24, 0.16, 16, 1, true)),
      ironMat
    );
    shade.position.y = 0.02;

    const rim = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.24, 0.01, 6, 20)),
      brassMat
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.058;

    const bulb = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.055, 12, 10)),
      this.lampBulbMat
    );
    bulb.position.y = -0.04;

    this.hangingLampLight = new THREE.PointLight(0xffd08a, 2.2, 9.5, 1.35);
    this.hangingLampLight.position.set(0, -0.08, 0);

    lampGroup.add(canopy, rod, shade, rim, bulb, this.hangingLampLight);
    this.cabinShell.add(lampGroup);
  }

  private buildContactShadows() {
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    const shadowGeo = this.trackGeo(new THREE.PlaneGeometry(1.5, 1.5));

    const treeShadow = new THREE.Mesh(shadowGeo, shadowMat);
    treeShadow.rotation.x = -Math.PI / 2;
    treeShadow.position.set(TREE_WORLD_POS[0], 0.022, TREE_WORLD_POS[2]);
    this.arShadows.add(treeShadow);

    const hearthShadow = new THREE.Mesh(shadowGeo, shadowMat);
    hearthShadow.rotation.x = -Math.PI / 2;
    hearthShadow.scale.set(1.25, 0.85, 1);
    hearthShadow.position.set(FIREPLACE_WORLD_POS[0], 0.022, FIREPLACE_WORLD_POS[2]);
    this.arShadows.add(hearthShadow);
  }

  private buildWindowSnowfall() {
    const geo = this.trackGeo(new THREE.OctahedronGeometry(0.011, 0));
    const mat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xeaf6ff,
        transparent: true,
        opacity: 0.85,
      })
    );
    const mesh = new THREE.InstancedMesh(geo, mat, this.snowCount);
    mesh.frustumCulled = false;

    const positions = new Float32Array(this.snowCount * 3);
    const speeds = new Float32Array(this.snowCount);
    for (let i = 0; i < this.snowCount; i++) {
      positions[i * 3] = -1.95 + (Math.random() - 0.5) * 1.05;
      positions[i * 3 + 1] = 1.15 + Math.random() * 1.15;
      positions[i * 3 + 2] = -2.59 + Math.random() * 0.02;
      speeds[i] = 0.12 + Math.random() * 0.16;

      _dummy.position.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      _dummy.scale.setScalar(0.6 + Math.random() * 0.7);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    return {mesh, positions, speeds};
  }

  setLightingMode(mode: RoomLightingMode) {
    if (mode === 'cabin_full') {
      this.cabinWarmLight.intensity = 2.4;
      this.hangingLampLight.intensity = 2.2;
      this.lampBulbMat.emissiveIntensity = 1.4;
    } else if (mode === 'hanging_lamp') {
      this.cabinWarmLight.intensity = 0.35;
      this.hangingLampLight.intensity = 4.2;
      this.lampBulbMat.emissiveIntensity = 2.2;
    } else {
      // Candle & Fireplace light only
      this.cabinWarmLight.intensity = 0.0;
      this.hangingLampLight.intensity = 0.0;
      this.lampBulbMat.emissiveIntensity = 0.08;
    }
  }

  setPassthroughMode(isAR: boolean) {
    this.cabinShell.visible = !isAR;
    this.arShadows.visible = true;
  }

  update(dt: number, elapsed: number) {
    if (!this.cabinShell.visible) return;
    for (let i = 0; i < this.snowCount; i++) {
      const idx = i * 3;
      this.snowPositions[idx + 1] -= this.snowSpeeds[i] * dt;
      const sway = Math.sin(elapsed * 1.3 + i) * 0.06 * dt;
      this.snowPositions[idx] += sway;

      if (this.snowPositions[idx + 1] < 1.1) {
        this.snowPositions[idx + 1] = 2.3;
        this.snowPositions[idx] = -1.95 + (Math.random() - 0.5) * 1.05;
      }

      _dummy.position.set(
        this.snowPositions[idx],
        this.snowPositions[idx + 1],
        this.snowPositions[idx + 2]
      );
      _dummy.scale.setScalar(0.8);
      _dummy.updateMatrix();
      this.snowMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.snowMesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
