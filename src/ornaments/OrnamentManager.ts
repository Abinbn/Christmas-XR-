import type RAPIER from '@dimforge/rapier3d-simd-compat';
import * as THREE from 'three';
import * as xb from 'xrblocks';
import {
  BOX_WORLD_POS,
  BOX_YAW,
  DINING_TABLE_POS,
  DINING_TABLE_YAW,
  FIREPLACE_WORLD_POS,
  FIREPLACE_YAW,
  THEME_CONFIGS,
  TREE_WORLD_POS,
} from '../constants.ts';
import {HolidayAudioEngine} from '../audio/HolidayAudioEngine.ts';
import {SparkleSystem} from '../fx/SparkleSystem.ts';
import {
  AnchorPoint,
  HolidayThemeId,
  OrnamentKind,
  PlacedOrnamentData,
  PlacementZone,
} from '../types.ts';
import {OrnamentFactory} from './OrnamentFactory.ts';

const _ornPos = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _localPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _invFireplaceQuat = new THREE.Quaternion();

const BOX_PACK_KINDS: OrnamentKind[] = [
  'bauble',
  'icicle',
  'star_ornament',
  'candy_cane',
  'gingerbread',
  'bell',
  'pinecone',
  'snowflake',
];

class CandleTipTrigger extends xb.Script {
  constructor(
    tipMesh: THREE.Mesh,
    private onToggleLit: () => void
  ) {
    super();
    this.name = 'Candle Wick Tip';
    this.position.copy(tipMesh.position);
    tipMesh.position.set(0, 0, 0);
    this.add(tipMesh);
  }

  onObjectSelectStart(event: xb.SelectEvent) {
    event.stopPropagation();
    event.stopGlobalPropagation();
    this.onToggleLit();
  }

  onObjectTouchStart(event: xb.ObjectTouchStartEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.onToggleLit();
  }
}

class OrnamentEntity extends xb.Script {
  readonly data: PlacedOrnamentData;
  readonly isHanging: boolean;
  private pivotGroup = new THREE.Group();
  private flameMesh?: THREE.Mesh;
  private flameHalo?: THREE.Mesh;
  private tipWorldPos = new THREE.Vector3();
  private hasTip = false;
  private lastTipTouchTime = 0;

  // Rapier rigid body & collider handles
  rigidBody: RAPIER.RigidBody | null = null;
  collider: RAPIER.Collider | null = null;
  isDynamicBody = false;

  // Damped harmonic pendulum state (around top hook)
  private angleX = 0;
  private angleZ = 0;
  private velX = 0;
  private velZ = 0;
  isManipulated = false;
  private lastTinkleTime = 0;
  private lastTouchPos = new THREE.Vector3();
  private hasTouchSample = false;

  constructor(
    data: PlacedOrnamentData,
    factory: OrnamentFactory,
    private onDragStep: (entity: OrnamentEntity) => void,
    private onReleaseSnap: (entity: OrnamentEntity) => void,
    private onSwayAudio: (pos: THREE.Vector3, intensity: number) => void,
    private onCandleLitChanged: (entity: OrnamentEntity, lit: boolean) => void
  ) {
    super();
    this.data = data;
    this.name = `Ornament-${data.kind}`;
    this.position.set(data.position[0], data.position[1], data.position[2]);
    this.scale.setScalar(data.scale);

    const visual = factory.createOrnamentVisual(
      data.kind,
      data.theme,
      data.variant
    );
    this.isHanging = visual.isHanging;
    this.flameMesh = visual.flameMesh;
    this.flameHalo = visual.flameHalo;
    this.pivotGroup.rotation.y = data.yaw;
    this.pivotGroup.add(visual.group);

    if (data.kind === 'candle') {
      if (data.lit === undefined) data.lit = true;
      this.syncCandleVisual();
      if (visual.tipTriggerMesh) {
        this.hasTip = true;
        const tipScript = new CandleTipTrigger(visual.tipTriggerMesh, () => {
          this.toggleLit();
        });
        this.pivotGroup.add(tipScript);
      }
    }

    this.add(this.pivotGroup);

    // Enable XR Blocks built-in translation & pinch/ray manipulation
    this.xb = {
      manipulation: {
        actions: {
          translate: {
            faceCamera: false,
            raySmoothing: true,
            pushPull: true,
          },
          rotate: {axis: 'y', space: 'local'},
          scale: {minScale: 0.65, maxScale: 1.75},
        },
      },
    };
  }

  toggleLit(forceState?: boolean) {
    if (this.data.kind !== 'candle') return;
    const now = performance.now();
    if (forceState === undefined && now - this.lastTipTouchTime < 280) return;
    this.lastTipTouchTime = now;

    const next = forceState ?? !(this.data.lit ?? true);
    if (forceState !== undefined && this.data.lit === next) return;
    this.data.lit = next;
    this.syncCandleVisual();
    this.onCandleLitChanged(this, next);
  }

  private syncCandleVisual() {
    const lit = this.data.lit !== false;
    if (this.flameMesh) this.flameMesh.visible = lit;
    if (this.flameHalo) this.flameHalo.visible = lit;
  }

  impartImpulse(vx: number, vz: number, playAudio = true) {
    if (!this.isHanging) return;
    this.velX = THREE.MathUtils.clamp(this.velX + vx, -10, 10);
    this.velZ = THREE.MathUtils.clamp(this.velZ + vz, -10, 10);

    const now = performance.now();
    if (playAudio && now - this.lastTinkleTime > 260) {
      this.lastTinkleTime = now;
      this.getWorldPosition(_ornPos);
      const intensity = Math.min(1, (Math.abs(vx) + Math.abs(vz)) * 0.25);
      this.onSwayAudio(_ornPos, intensity);
    }
  }

  onHoverEnter(event: xb.HoverEvent) {
    if (!this.isHanging) return;
    const hitPt = event.intersection?.point;
    const dirX = hitPt ? hitPt.z - this.position.z : 0;
    const dirZ = hitPt ? -(hitPt.x - this.position.x) : 0;
    this.impartImpulse(
      dirX * 16 + (Math.random() - 0.5) * 2.2,
      dirZ * 16 + (Math.random() - 0.5) * 2.2,
      true
    );
  }

  onObjectTouchStart(event: xb.ObjectTouchStartEvent) {
    this.lastTouchPos.copy(event.touchPosition);
    this.hasTouchSample = true;
    this.impartImpulse((Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 4.5, true);
  }

  onObjectTouching(event: xb.ObjectTouchEvent) {
    if (!this.hasTouchSample) {
      this.lastTouchPos.copy(event.touchPosition);
      this.hasTouchSample = true;
      return;
    }
    _delta.subVectors(event.touchPosition, this.lastTouchPos);
    const speed = _delta.length();
    if (speed > 0.002) {
      this.impartImpulse(_delta.z * 95, -_delta.x * 95, speed > 0.008);
    }
    this.lastTouchPos.copy(event.touchPosition);
  }

  onObjectTouchEnd() {
    this.hasTouchSample = false;
  }

  onObjectManipulate(event: xb.ManipulationEvent) {
    if (event.phase === 'start') {
      this.isManipulated = true;
      this.onDragStep(this);
    } else if (event.phase === 'update') {
      this.onDragStep(this);
    } else if (event.phase === 'end' || event.phase === 'cancel') {
      this.isManipulated = false;
      this.data.position = [this.position.x, this.position.y, this.position.z];
      this.data.scale = this.scale.x;
      this.onReleaseSnap(this);
    }
  }

  checkHandProximity(handPoints: THREE.Vector3[], handCount: number) {
    if (this.isManipulated || handCount === 0) return;

    // Candle tip touch-to-light with hand index finger
    if (this.hasTip && this.data.kind === 'candle') {
      this.tipWorldPos.set(0, 0.166 * this.scale.y, 0).add(this.position);
      for (let i = 0; i < handCount; i++) {
        if (handPoints[i].distanceTo(this.tipWorldPos) < 0.062) {
          this.toggleLit(true);
          break;
        }
      }
      return;
    }

    if (!this.isHanging) return;
    _ornPos.set(this.position.x, this.position.y - 0.075 * this.scale.x, this.position.z);

    for (let i = 0; i < handCount; i++) {
      const hp = handPoints[i];
      const dist = hp.distanceTo(_ornPos);
      if (dist < 0.11) {
        const push = (0.11 - dist) * 18;
        this.impartImpulse(
          (hp.z - _ornPos.z) * push,
          -(hp.x - _ornPos.x) * push,
          false
        );
      }
    }
  }

  stepPhysics(dt: number, elapsed: number) {
    if (this.isDynamicBody && this.rigidBody && !this.isManipulated) {
      const t = this.rigidBody.translation();
      const r = this.rigidBody.rotation();
      this.position.set(t.x, t.y, t.z);
      if (this.data.kind === 'candle') {
        // Keep candles upright or gentle tilt
        this.quaternion.set(r.x, r.y, r.z, r.w);
      } else {
        this.quaternion.set(r.x, r.y, r.z, r.w);
      }
    }

    this.data.position[0] = this.position.x;
    this.data.position[1] = this.position.y;
    this.data.position[2] = this.position.z;

    if (this.flameMesh && this.data.lit !== false) {
      const s = 0.88 + 0.16 * Math.sin(elapsed * 13.5 + this.position.x * 10);
      this.flameMesh.scale.set(0.95, s, 0.95);
    }

    if (!this.isHanging || this.isDynamicBody) return;

    const stiffness = 26.0;
    const damping = 3.2;
    const draftX = Math.sin(elapsed * 1.4 + this.position.x * 3.1) * 0.18;
    const draftZ = Math.cos(elapsed * 1.1 + this.position.z * 2.7) * 0.15;

    const accX = -stiffness * this.angleX - damping * this.velX + draftX;
    const accZ = -stiffness * this.angleZ - damping * this.velZ + draftZ;

    this.velX += accX * dt;
    this.velZ += accZ * dt;
    this.angleX = THREE.MathUtils.clamp(this.angleX + this.velX * dt, -0.75, 0.75);
    this.angleZ = THREE.MathUtils.clamp(this.angleZ + this.velZ * dt, -0.75, 0.75);

    this.pivotGroup.rotation.x = this.angleX;
    this.pivotGroup.rotation.z = this.angleZ;
  }
}

export interface PlacementTargets {
  treeMeshes: THREE.Object3D[];
  mantelMeshes: THREE.Object3D[];
  tableMeshes: THREE.Object3D[];
  clampOutOfChimney: (pos: THREE.Vector3, radius?: number) => boolean;
}

export class OrnamentManager extends xb.Script {
  private entities: OrnamentEntity[] = [];
  private factory: OrnamentFactory;
  private treeAnchors: AnchorPoint[] = [];
  private mantelAnchors: AnchorPoint[] = [];
  private placementTargets: PlacementTargets | null = null;
  private raycaster = new THREE.Raycaster();
  private dropPreviewRing: THREE.Mesh;
  private handPointsBuffer: THREE.Vector3[] = [
    new THREE.Vector3(),
    new THREE.Vector3(),
  ];
  private rapier: typeof RAPIER | null = null;
  private rapierWorld: RAPIER.World | null = null;
  private staticCollidersBuilt = false;

  private onCountChanged?: () => void;
  private onPlacementStatus?: (msg: string) => void;
  private onCandleCountChanged?: (litCount: number) => void;

  constructor(
    factory: OrnamentFactory,
    private sparkles: SparkleSystem,
    private audio: HolidayAudioEngine,
    onCountChanged?: () => void,
    onPlacementStatus?: (msg: string) => void,
    onCandleCountChanged?: (litCount: number) => void
  ) {
    super();
    this.name = 'Ornament Manager';
    this.factory = factory;
    this.onCountChanged = onCountChanged;
    this.onPlacementStatus = onPlacementStatus;
    this.onCandleCountChanged = onCandleCountChanged;

    const ringGeo = new THREE.RingGeometry(0.036, 0.052, 20);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd97d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.dropPreviewRing = new THREE.Mesh(ringGeo, ringMat);
    this.dropPreviewRing.visible = false;
    (this.dropPreviewRing as THREE.Object3D & {xb?: {pointerEvents: 'none'}}).xb = {
      pointerEvents: 'none',
    };
    this.add(this.dropPreviewRing);
  }

  initPhysics(physics: xb.Physics) {
    this.rapier = physics.RAPIER as unknown as typeof RAPIER;
    this.rapierWorld = physics.blendedWorld as unknown as RAPIER.World;
    if (!this.staticCollidersBuilt) {
      this.buildStaticWorldColliders();
      this.staticCollidersBuilt = true;
    }
    // Attach rigid bodies to any entities loaded before initPhysics ran
    for (const ent of this.entities) {
      if (!ent.rigidBody) {
        this.attachRigidBody(ent);
      }
    }
  }

  private buildStaticWorldColliders() {
    if (!this.rapier || !this.rapierWorld) return;
    const R = this.rapier;
    const world = this.rapierWorld;

    const addFixedBox = (
      wx: number,
      wy: number,
      wz: number,
      hx: number,
      hy: number,
      hz: number,
      yaw = 0
    ) => {
      _tmpQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
      const rb = world.createRigidBody(
        R.RigidBodyDesc.fixed()
          .setTranslation(wx, wy, wz)
          .setRotation({x: _tmpQuat.x, y: _tmpQuat.y, z: _tmpQuat.z, w: _tmpQuat.w})
      );
      world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.6).setRestitution(0.2), rb);
    };

    // Cabin Floor (y = 0)
    addFixedBox(0.1, -0.25, -0.4, 4.5, 0.25, 4.5, 0);

    // Fireplace helper in fireplace local coords
    const fpQuat = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, FIREPLACE_YAW);
    const addFpLocalBox = (lx: number, ly: number, lz: number, hx: number, hy: number, hz: number) => {
      _localPos.set(lx, ly, lz).applyQuaternion(fpQuat).add(
        new THREE.Vector3(FIREPLACE_WORLD_POS[0], FIREPLACE_WORLD_POS[1], FIREPLACE_WORLD_POS[2])
      );
      addFixedBox(_localPos.x, _localPos.y, _localPos.z, hx, hy, hz, FIREPLACE_YAW);
    };
    // Hearth base, mantel shelf, and solid stone chimney wall (front face at localZ = +0.12)
    addFpLocalBox(0, 0.05, 0.05, 0.76, 0.05, 0.34);
    addFpLocalBox(0, 1.23, 0.03, 0.74, 0.05, 0.28);
    addFpLocalBox(0, 2.02, -0.06, 0.54, 0.78, 0.18);
    addFpLocalBox(-0.52, 0.62, -0.02, 0.14, 0.56, 0.23);
    addFpLocalBox(0.52, 0.62, -0.02, 0.14, 0.56, 0.23);

    // Cardboard Ornament Box floor & 4 walls
    const boxQuat = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, BOX_YAW);
    const addBoxLocal = (lx: number, ly: number, lz: number, hx: number, hy: number, hz: number) => {
      _localPos.set(lx, ly, lz).applyQuaternion(boxQuat).add(
        new THREE.Vector3(BOX_WORLD_POS[0], BOX_WORLD_POS[1], BOX_WORLD_POS[2])
      );
      addFixedBox(_localPos.x, _localPos.y, _localPos.z, hx, hy, hz, BOX_YAW);
    };
    addBoxLocal(0, 0.018, 0, 0.23, 0.018, 0.18);
    addBoxLocal(0, 0.12, 0.173, 0.23, 0.12, 0.008);
    addBoxLocal(0, 0.12, -0.173, 0.23, 0.12, 0.008);
    addBoxLocal(-0.223, 0.12, 0, 0.008, 0.12, 0.18);
    addBoxLocal(0.223, 0.12, 0, 0.008, 0.12, 0.18);

    // Dining Table top collider (top surface at y = 0.762)
    addFixedBox(DINING_TABLE_POS[0], 0.735, DINING_TABLE_POS[2], 0.56, 0.028, 0.37, DINING_TABLE_YAW);

    // Tree base stand & skirt
    addFixedBox(TREE_WORLD_POS[0], 0.02, TREE_WORLD_POS[2], 0.52, 0.02, 0.52, 0);
  }

  private attachRigidBody(ent: OrnamentEntity) {
    if (!this.rapier || !this.rapierWorld) return;
    this.detachRigidBody(ent);

    const R = this.rapier;
    const isDynamic =
      ent.data.zone === 'free' || ent.data.zone === 'box' || ent.data.zone === 'table';
    ent.isDynamicBody = isDynamic;

    const desc = (
      isDynamic ? R.RigidBodyDesc.dynamic() : R.RigidBodyDesc.kinematicPositionBased()
    )
      .setTranslation(ent.position.x, ent.position.y, ent.position.z)
      .setLinearDamping(1.8)
      .setAngularDamping(2.8);

    const rb = this.rapierWorld.createRigidBody(desc);
    const colliderDesc =
      ent.data.kind === 'candle'
        ? R.ColliderDesc.cuboid(0.036, 0.072, 0.036)
        : R.ColliderDesc.ball(0.044);
    colliderDesc.setRestitution(0.22).setFriction(0.65);

    const col = this.rapierWorld.createCollider(colliderDesc, rb);
    ent.rigidBody = rb;
    ent.collider = col;
  }

  private detachRigidBody(ent: OrnamentEntity) {
    if (ent.rigidBody && this.rapierWorld) {
      try {
        this.rapierWorld.removeRigidBody(ent.rigidBody);
      } catch {
        // ignore if already removed
      }
    }
    ent.rigidBody = null;
    ent.collider = null;
  }

  private setEntityDynamic(ent: OrnamentEntity, dynamic: boolean) {
    if (!this.rapier || !ent.rigidBody) {
      ent.isDynamicBody = dynamic;
      return;
    }
    ent.isDynamicBody = dynamic;
    if (dynamic) {
      ent.rigidBody.setBodyType(this.rapier.RigidBodyType.Dynamic, true);
      ent.rigidBody.setTranslation({x: ent.position.x, y: ent.position.y, z: ent.position.z}, true);
      ent.rigidBody.setLinvel({x: 0, y: -0.05, z: 0}, true);
      ent.rigidBody.setAngvel({x: 0, y: 0, z: 0}, true);
    } else {
      ent.rigidBody.setBodyType(this.rapier.RigidBodyType.KinematicPositionBased, true);
      ent.rigidBody.setNextKinematicTranslation({
        x: ent.position.x,
        y: ent.position.y,
        z: ent.position.z,
      });
      ent.quaternion.identity();
    }
  }

  setPlacementTargets(targets: PlacementTargets) {
    this.placementTargets = targets;
  }

  setAnchors(treeAnchors: AnchorPoint[], mantelAnchors: AnchorPoint[]) {
    this.treeAnchors = treeAnchors;
    this.mantelAnchors = mantelAnchors;
  }

  loadOrnaments(list: PlacedOrnamentData[]) {
    this.clearAll(false);
    for (const item of list) {
      this.addOrnamentEntity({...item, position: [...item.position]});
    }
    this.onCountChanged?.();
    this.onCandleCountChanged?.(this.getLitCandleCount());
  }

  spawnBoxAssortment(theme: HolidayThemeId, spawnPositions: THREE.Vector3[]) {
    for (let i = 0; i < spawnPositions.length; i++) {
      const p = spawnPositions[i];
      const kind = BOX_PACK_KINDS[i % BOX_PACK_KINDS.length];
      const data: PlacedOrnamentData = {
        id: `box-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        kind,
        theme,
        zone: 'box',
        position: [p.x, p.y, p.z],
        yaw: Math.random() * Math.PI * 2,
        scale: 0.92,
        variant: i % 5,
      };
      this.addOrnamentEntity(data);
    }
    this.onCountChanged?.();
  }

  spawnOrnament(kind: OrnamentKind, theme: HolidayThemeId): PlacedOrnamentData {
    const isLedgeItem = kind === 'candle';
    const preferMantel = kind === 'stocking' || kind === 'candle';
    const pool = preferMantel ? this.mantelAnchors : this.treeAnchors;

    const chosenAnchor = this.findOpenAnchor(
      pool,
      isLedgeItem ? 'ledge' : 'hang'
    );

    let pos: [number, number, number];
    let yaw = (Math.random() - 0.5) * 0.6;
    let zone: PlacementZone = preferMantel ? 'mantel' : 'tree';

    if (chosenAnchor) {
      pos = [
        chosenAnchor.position.x,
        chosenAnchor.position.y,
        chosenAnchor.position.z,
      ];
      if (preferMantel) {
        yaw = FIREPLACE_YAW;
      } else {
        yaw = Math.atan2(chosenAnchor.normal.x, chosenAnchor.normal.z);
      }
    } else {
      pos = [
        (Math.random() - 0.5) * 0.4,
        1.25 + (Math.random() - 0.5) * 0.2,
        -1.2,
      ];
      zone = 'free';
    }

    const data: PlacedOrnamentData = {
      id: `orn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      theme,
      zone,
      position: pos,
      yaw,
      scale: 1,
      variant: Math.floor(Math.random() * 5),
      ...(kind === 'candle' ? {lit: true} : {}),
    };

    const entity = this.addOrnamentEntity(data);
    entity.impartImpulse((Math.random() - 0.5) * 4.0, (Math.random() - 0.5) * 4.0, false);

    _ornPos.set(pos[0], pos[1], pos[2]);
    this.sparkles.emitBurst(_ornPos, THEME_CONFIGS[theme].sparkleColor, 26);
    this.audio.playSparkleChime(_ornPos);

    this.onCountChanged?.();
    if (kind === 'candle') {
      this.onCandleCountChanged?.(this.getLitCandleCount());
    }
    return data;
  }

  private findOpenAnchor(
    anchors: AnchorPoint[],
    anchorType: 'hang' | 'ledge'
  ): AnchorPoint | null {
    const candidates = anchors.filter((a) => a.anchorType === anchorType);
    if (candidates.length === 0) return null;

    const open = candidates.filter((anchor) => {
      for (const ent of this.entities) {
        if (ent.position.distanceTo(anchor.position) < 0.14) return false;
      }
      return true;
    });

    const list = open.length > 0 ? open : candidates;
    const frontFacing = list.filter((a) => a.normal.z > -0.15);
    const pickFrom = frontFacing.length > 0 ? frontFacing : list;
    return pickFrom[Math.floor(Math.random() * pickFrom.length)];
  }

  private addOrnamentEntity(data: PlacedOrnamentData): OrnamentEntity {
    const entity = new OrnamentEntity(
      data,
      this.factory,
      (dragged) => this.handleDragStep(dragged),
      (released) => this.handleReleaseSnap(released),
      (pos, intensity) => this.audio.playOrnamentTinkle(pos, intensity),
      (candleEnt, lit) => {
        const tipPos = candleEnt.position.clone().add(new THREE.Vector3(0, 0.17, 0));
        this.sparkles.emitBurst(tipPos, lit ? 0xffc845 : 0x99aabb, 18);
        if (lit) this.audio.playSparkleChime(tipPos);
        this.onCandleCountChanged?.(this.getLitCandleCount());
        this.onPlacementStatus?.(
          lit ? 'Candle lit! Touch tip again to snuff.' : 'Candle snuffed out.'
        );
      }
    );
    this.entities.push(entity);
    this.add(entity);
    if (this.rapierWorld) {
      this.attachRigidBody(entity);
    }
    return entity;
  }

  private getHangedStockings(): OrnamentEntity[] {
    return this.entities.filter(
      (e) => e.data.kind === 'stocking' && e.data.zone === 'mantel'
    );
  }

  private raycastPlacement(entity: OrnamentEntity): {
    zone: PlacementZone;
    point: THREE.Vector3;
    normal: THREE.Vector3;
    stocking?: OrnamentEntity;
  } | null {
    // 1. Check hanged stocking pockets first (requires >= 1 stocking hanged on mantel)
    const stockings = this.getHangedStockings();
    if (
      stockings.length > 0 &&
      entity.data.kind !== 'stocking' &&
      entity.data.kind !== 'candle'
    ) {
      let bestSock: OrnamentEntity | null = null;
      let bestDist = 0.24;
      const pocketPos = new THREE.Vector3();
      for (const sock of stockings) {
        pocketPos.set(sock.position.x, sock.position.y - 0.035, sock.position.z + 0.02);
        const d = entity.position.distanceTo(pocketPos);
        if (d < bestDist) {
          bestDist = d;
          bestSock = sock;
        }
      }
      if (bestSock) {
        return {
          zone: 'stocking',
          point: new THREE.Vector3(
            bestSock.position.x + (Math.random() - 0.5) * 0.015,
            bestSock.position.y - 0.02,
            bestSock.position.z + 0.018
          ),
          normal: new THREE.Vector3(0, 0, 1),
          stocking: bestSock,
        };
      }
    }

    if (!this.placementTargets) return null;

    // Cast ray from camera through the dragged ornament position
    xb.core.camera.getWorldPosition(_rayOrigin);
    _rayDir.subVectors(entity.position, _rayOrigin).normalize();
    this.raycaster.set(_rayOrigin, _rayDir);
    this.raycaster.far = 6.0;

    // 2. Raycast Tree Boughs (hang anywhere on the tree!)
    if (entity.isHanging && entity.data.kind !== 'stocking') {
      const treeHits = this.raycaster.intersectObjects(this.placementTargets.treeMeshes, false);
      if (treeHits.length > 0) {
        const hit = treeHits[0];
        const n = hit.face?.normal
          ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
          : _rayDir.clone().negate();
        const pt = hit.point.clone().addScaledVector(n, 0.025);
        return {zone: 'tree', point: pt, normal: n};
      }

      // Direct proximity inside tree cone if user pushed hand right into branches
      const dx = entity.position.x - TREE_WORLD_POS[0];
      const dz = entity.position.z - TREE_WORLD_POS[2];
      const distXZ = Math.hypot(dx, dz);
      const y = entity.position.y;
      const clampedT = THREE.MathUtils.clamp((y - 0.3) / 1.72, 0, 1);
      const treeR = THREE.MathUtils.lerp(0.68, 0.06, clampedT);
      if (y >= 0.32 && y <= 1.98 && distXZ <= treeR + 0.16) {
        const ang = Math.atan2(dz, dx);
        const surfR = Math.max(0.08, treeR * 0.96);
        const pt = new THREE.Vector3(
          TREE_WORLD_POS[0] + Math.cos(ang) * surfR,
          y,
          TREE_WORLD_POS[2] + Math.sin(ang) * surfR
        );
        const n = new THREE.Vector3(Math.cos(ang), 0.25, Math.sin(ang)).normalize();
        return {zone: 'tree', point: pt, normal: n};
      }
    }

    // 3. Raycast Mantel Shelf (for candles or upright/mantel decor)
    const mantelHits = this.raycaster.intersectObjects(this.placementTargets.mantelMeshes, false);
    if (mantelHits.length > 0) {
      const hit = mantelHits[0];
      const pt = hit.point.clone();
      pt.y = 1.285;
      this.placementTargets.clampOutOfChimney(pt, 0.06);
      return {zone: 'mantel', point: pt, normal: new THREE.Vector3(0, 1, 0)};
    }

    return null;
  }

  private handleDragStep(entity: OrnamentEntity) {
    if (entity.isDynamicBody) {
      this.setEntityDynamic(entity, false);
    }

    // Enforce chimney wall & floor collisions while dragging
    this.placementTargets?.clampOutOfChimney(entity.position, 0.055);
    if (entity.position.y < 0.08) entity.position.y = 0.08;
    entity.quaternion.identity();

    if (entity.rigidBody) {
      entity.rigidBody.setNextKinematicTranslation({
        x: entity.position.x,
        y: entity.position.y,
        z: entity.position.z,
      });
    }

    // Preview drop indicator
    const target = this.raycastPlacement(entity);
    if (target) {
      this.dropPreviewRing.visible = true;
      this.dropPreviewRing.position.copy(target.point);
      this.dropPreviewRing.lookAt(
        target.point.x + target.normal.x,
        target.point.y + target.normal.y,
        target.point.z + target.normal.z
      );
      (this.dropPreviewRing.material as THREE.MeshBasicMaterial).color.setHex(
        target.zone === 'stocking' ? 0x5eead4 : 0xffd97d
      );
    } else {
      this.dropPreviewRing.visible = false;
    }
  }

  private handleReleaseSnap(entity: OrnamentEntity) {
    this.dropPreviewRing.visible = false;
    this.placementTargets?.clampOutOfChimney(entity.position, 0.06);

    // 1. Check raycast / proximity placement on Stocking or Tree anywhere
    const rayResult = this.raycastPlacement(entity);
    if (rayResult && rayResult.zone === 'stocking') {
      entity.position.copy(rayResult.point);
      if (entity.scale.x > 0.78) entity.scale.setScalar(0.72);
      entity.data.zone = 'stocking';
      entity.data.position = [entity.position.x, entity.position.y, entity.position.z];
      entity.data.scale = entity.scale.x;
      this.setEntityDynamic(entity, false);
      entity.impartImpulse((Math.random() - 0.5) * 3.5, (Math.random() - 0.5) * 3.5, false);
      this.sparkles.emitBurst(entity.position, THEME_CONFIGS[entity.data.theme].sparkleColor, 24);
      this.audio.playSparkleChime(entity.position);
      this.onPlacementStatus?.('Tucked ornament neatly inside the stocking!');
      this.onCountChanged?.();
      return;
    }

    if (rayResult && rayResult.zone === 'tree') {
      entity.position.copy(rayResult.point);
      entity.data.zone = 'tree';
      entity.data.position = [entity.position.x, entity.position.y, entity.position.z];
      this.setEntityDynamic(entity, false);
      entity.impartImpulse((Math.random() - 0.5) * 5.2, (Math.random() - 0.5) * 5.2, false);
      this.sparkles.emitBurst(entity.position, THEME_CONFIGS[entity.data.theme].sparkleColor, 26);
      this.audio.playSparkleChime(entity.position);
      this.onPlacementStatus?.('Hung ornament on the tree branch!');
      this.onCountChanged?.();
      return;
    }

    // 2. Check magnetic mantel anchors for stockings & candles (or mantel raycast)
    if (entity.data.kind === 'stocking' || entity.data.kind === 'candle') {
      const desiredType = entity.data.kind === 'candle' ? 'ledge' : 'hang';
      let bestAnchor: AnchorPoint | null = null;
      let bestDist = 0.34;
      for (const anchor of this.mantelAnchors) {
        if (anchor.anchorType !== desiredType) continue;
        const d = entity.position.distanceTo(anchor.position);
        if (d < bestDist) {
          bestDist = d;
          bestAnchor = anchor;
        }
      }
      if (bestAnchor) {
        entity.position.copy(bestAnchor.position);
        entity.data.zone = 'mantel';
        entity.data.position = [entity.position.x, entity.position.y, entity.position.z];
        this.setEntityDynamic(entity, false);
        this.sparkles.emitBurst(entity.position, THEME_CONFIGS[entity.data.theme].sparkleColor, 24);
        this.audio.playSparkleChime(entity.position);
        this.onPlacementStatus?.(
          entity.data.kind === 'stocking'
            ? 'Stocking hung! Drag small ornaments into its cuff.'
            : 'Candle seated on mantel. Touch its tip to light!'
        );
        this.onCountChanged?.();
        return;
      }
      if (rayResult && rayResult.zone === 'mantel' && entity.data.kind === 'candle') {
        entity.position.copy(rayResult.point);
        entity.data.zone = 'mantel';
        entity.data.position = [entity.position.x, entity.position.y, entity.position.z];
        this.setEntityDynamic(entity, false);
        this.sparkles.emitBurst(entity.position, THEME_CONFIGS[entity.data.theme].sparkleColor, 24);
        this.audio.playSparkleChime(entity.position);
        this.onCountChanged?.();
        return;
      }
    }

    // 3. Otherwise release into Rapier3D dynamic gravity so it falls onto table / box / floor!
    entity.data.zone = 'free';
    this.setEntityDynamic(entity, true);
    this.sparkles.emitBurst(entity.position, THEME_CONFIGS[entity.data.theme].sparkleColor, 16);
    this.audio.playOrnamentTinkle(entity.position, 0.7);
    this.onPlacementStatus?.('Released into Rapier physics — grab again anytime!');
    this.onCountChanged?.();
  }

  rethemeAll(newTheme: HolidayThemeId) {
    const current = this.exportOrnaments().map((o) => ({
      ...o,
      theme: newTheme,
    }));
    this.loadOrnaments(current);

    for (let i = 0; i < Math.min(current.length, 8); i++) {
      const p = current[i].position;
      _ornPos.set(p[0], p[1], p[2]);
      this.sparkles.emitBurst(_ornPos, THEME_CONFIGS[newTheme].sparkleColor, 12);
    }
  }

  clearAll(notify = true) {
    for (const ent of this.entities) {
      this.detachRigidBody(ent);
      this.remove(ent);
    }
    this.entities = [];
    if (notify) {
      this.onCountChanged?.();
      this.onCandleCountChanged?.(0);
    }
  }

  exportOrnaments(): PlacedOrnamentData[] {
    return this.entities.map((e) => ({
      ...e.data,
      position: [e.position.x, e.position.y, e.position.z],
      scale: Number(e.scale.x.toFixed(3)),
    }));
  }

  getCount(): number {
    return this.entities.length;
  }

  getLitCandleCount(): number {
    let count = 0;
    for (const ent of this.entities) {
      if (ent.data.kind === 'candle' && ent.data.lit !== false) count++;
    }
    return count;
  }

  getHangedStockingCount(): number {
    return this.getHangedStockings().length;
  }

  step(dt: number, elapsed: number) {
    let handCount = 0;
    const hands = xb.user?.hands;
    if (hands?.hands) {
      const leftHand = hands.hands[xb.Handedness.LEFT];
      if (leftHand?.visible) {
        const leftTip = hands.getIndexTip(xb.Handedness.LEFT);
        if (leftTip) {
          leftTip.getWorldPosition(this.handPointsBuffer[handCount++]);
        }
      }
      const rightHand = hands.hands[xb.Handedness.RIGHT];
      if (rightHand?.visible) {
        const rightTip = hands.getIndexTip(xb.Handedness.RIGHT);
        if (rightTip) {
          rightTip.getWorldPosition(this.handPointsBuffer[handCount++]);
        }
      }
    }

    for (let i = 0; i < this.entities.length; i++) {
      const ent = this.entities[i];
      if (handCount > 0) {
        ent.checkHandProximity(this.handPointsBuffer, handCount);
      }
      ent.stepPhysics(dt, elapsed);
    }
    void _invFireplaceQuat;
  }

  override dispose() {
    this.clearAll(false);
    this.dropPreviewRing.geometry.dispose();
    (this.dropPreviewRing.material as THREE.Material).dispose();
    super.dispose();
  }
}
