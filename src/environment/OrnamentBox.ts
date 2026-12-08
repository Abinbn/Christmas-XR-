import * as THREE from 'three';
import * as xb from 'xrblocks';
import {BOX_WORLD_POS, BOX_YAW} from '../constants.ts';
import {ProceduralTextureSet} from '../textures.ts';

class BoxFlapTrigger extends xb.Script {
  constructor(
    mesh: THREE.Mesh,
    private onToggle: (worldPos: THREE.Vector3) => void
  ) {
    super();
    this.name = 'Ornament Box Trigger';
    this.add(mesh);
  }

  private fire(event: {stopPropagation?: () => void}) {
    event.stopPropagation?.();
    const wp = new THREE.Vector3();
    this.getWorldPosition(wp);
    wp.y += 0.2;
    this.onToggle(wp);
  }

  onObjectSelectStart(event: xb.SelectEvent) {
    this.fire(event);
  }

  onObjectTouchStart(event: xb.ObjectTouchStartEvent) {
    event.preventDefault();
    this.fire(event);
  }
}

export class OrnamentBox extends xb.Script {
  private leftFlapPivot = new THREE.Group();
  private rightFlapPivot = new THREE.Group();
  private frontFlapPivot = new THREE.Group();
  private backFlapPivot = new THREE.Group();
  private boxBaseMesh!: THREE.Mesh;

  private opened = false;
  private flapAngle = 0; // 0 = closed flat, 1 = open wide
  private targetFlapAngle = 0;
  private hasInitialUnboxSpawn = false;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor(
    private textures: ProceduralTextureSet,
    private onUnboxStateChange?: (opened: boolean, firstTime: boolean, worldPos: THREE.Vector3) => void
  ) {
    super();
    this.name = 'Cardboard Ornament Box';
    this.position.set(BOX_WORLD_POS[0], BOX_WORLD_POS[1], BOX_WORLD_POS[2]);
    this.rotation.y = BOX_YAW;

    this.buildBox();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private buildBox() {
    const W = 0.46;
    const H = 0.24;
    const D = 0.36;
    const T = 0.014;

    const cardMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.cardboardAlbedo,
        roughness: 0.88,
        metalness: 0.02,
      })
    );
    const innerMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9c7246,
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    const tissueMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4ece0,
        roughness: 0.95,
        metalness: 0.0,
      })
    );

    // Bottom floor of box (grounded at y = 0)
    this.boxBaseMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(W, T, D)),
      innerMat
    );
    this.boxBaseMesh.position.y = T * 0.5;
    this.boxBaseMesh.receiveShadow = true;
    this.boxBaseMesh.castShadow = true;
    this.add(this.boxBaseMesh);

    // Soft packing tissue lining bottom
    const tissue = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(W - 0.032, 0.022, D - 0.032)),
      tissueMat
    );
    tissue.position.y = 0.026;
    this.add(tissue);

    // 4 Box walls
    const frontWall = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(W, H, T)),
      cardMat
    );
    frontWall.position.set(0, H * 0.5, D * 0.5 - T * 0.5);
    frontWall.castShadow = true;
    frontWall.receiveShadow = true;

    const backWall = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(W, H, T)),
      cardMat
    );
    backWall.position.set(0, H * 0.5, -D * 0.5 + T * 0.5);

    const leftWall = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(T, H, D - T * 2)),
      cardMat
    );
    leftWall.position.set(-W * 0.5 + T * 0.5, H * 0.5, 0);

    const rightWall = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(T, H, D - T * 2)),
      cardMat
    );
    rightWall.position.set(W * 0.5 - T * 0.5, H * 0.5, 0);

    this.add(frontWall, backWall, leftWall, rightWall);

    // Left & Right main top flaps
    this.leftFlapPivot.position.set(-W * 0.5 + T * 0.5, H, 0);
    const leftFlapMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(W * 0.5, 0.01, D - 0.01)),
      cardMat
    );
    leftFlapMesh.position.set(W * 0.25, 0, 0);
    this.leftFlapPivot.add(leftFlapMesh);

    this.rightFlapPivot.position.set(W * 0.5 - T * 0.5, H, 0);
    const rightFlapMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(W * 0.5, 0.01, D - 0.01)),
      cardMat
    );
    rightFlapMesh.position.set(-W * 0.25, 0, 0);
    this.rightFlapPivot.add(rightFlapMesh);

    // Front & Back short flaps
    this.frontFlapPivot.position.set(0, H - 0.008, D * 0.5 - T * 0.5);
    const frontFlapMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(W - 0.04, 0.008, D * 0.28)),
      innerMat
    );
    frontFlapMesh.position.set(0, 0, -D * 0.14);
    this.frontFlapPivot.add(frontFlapMesh);

    this.backFlapPivot.position.set(0, H - 0.008, -D * 0.5 + T * 0.5);
    const backFlapMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(W - 0.04, 0.008, D * 0.28)),
      innerMat
    );
    backFlapMesh.position.set(0, 0, D * 0.14);
    this.backFlapPivot.add(backFlapMesh);

    this.add(
      this.leftFlapPivot,
      this.rightFlapPivot,
      this.frontFlapPivot,
      this.backFlapPivot
    );

    // Interactive lid/box hitbox so clicking or pinching unboxes it
    const hitGeo = this.trackGeo(new THREE.BoxGeometry(W + 0.06, H + 0.08, D + 0.06));
    const hitMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(0, H * 0.55, 0);
    const trigger = new BoxFlapTrigger(hitMesh, (wp) => {
      this.toggleUnbox(wp);
    });
    this.add(trigger);
  }

  toggleUnbox(worldPos?: THREE.Vector3) {
    this.setOpened(!this.opened, worldPos);
  }

  setOpened(open: boolean, worldPos?: THREE.Vector3) {
    if (this.opened === open) return;
    this.opened = open;
    this.targetFlapAngle = open ? 1 : 0;
    const firstTime = open && !this.hasInitialUnboxSpawn;
    if (firstTime) this.hasInitialUnboxSpawn = true;

    const wp = worldPos ?? this.getBoxWorldCenter();
    this.onUnboxStateChange?.(open, firstTime, wp);
  }

  isOpened(): boolean {
    return this.opened;
  }

  markSpawnedInitial() {
    this.hasInitialUnboxSpawn = true;
  }

  getBoxWorldCenter(out = new THREE.Vector3()): THREE.Vector3 {
    out.set(0, 0.18, 0).applyMatrix4(this.matrixWorld);
    return out;
  }

  getInteriorSpawnWorldPositions(count = 8): THREE.Vector3[] {
    this.updateMatrixWorld();
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const lx = -0.135 + col * 0.09 + (Math.random() - 0.5) * 0.02;
      const lz = -0.075 + row * 0.14 + (Math.random() - 0.5) * 0.02;
      const ly = 0.19 + (i % 2) * 0.035;
      out.push(new THREE.Vector3(lx, ly, lz).applyMatrix4(this.matrixWorld));
    }
    return out;
  }

  getRayTargets(): THREE.Object3D[] {
    return [this.boxBaseMesh];
  }

  update(dt: number) {
    if (Math.abs(this.flapAngle - this.targetFlapAngle) > 0.002) {
      const lerpFactor = Math.min(1, dt * 8.5);
      this.flapAngle += (this.targetFlapAngle - this.flapAngle) * lerpFactor;

      const mainRot = this.flapAngle * 2.15; // ~123 deg open
      const sideRot = this.flapAngle * 2.05;
      this.leftFlapPivot.rotation.z = mainRot;
      this.rightFlapPivot.rotation.z = -mainRot;
      this.frontFlapPivot.rotation.x = sideRot;
      this.backFlapPivot.rotation.x = -sideRot;
    }
  }

  override dispose() {
    super.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
