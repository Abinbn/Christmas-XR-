import * as THREE from 'three';
import * as xb from 'xrblocks';
import {DINING_TABLE_POS, DINING_TABLE_YAW, INSTRUCTION_PAPERS, TREE_WORLD_POS} from '../constants.ts';
import {ProceduralTextureSet} from '../textures.ts';

export interface ChairSeatInfo {
  index: number;
  seatWorldPos: THREE.Vector3;
  lookTargetWorldPos: THREE.Vector3;
}

class InteractiveChair extends xb.Script {
  private cushionMat: THREE.MeshStandardMaterial;

  constructor(
    readonly chairIndex: number,
    cushionMat: THREE.MeshStandardMaterial,
    hitMesh: THREE.Mesh,
    private onSit: (chairIndex: number) => void
  ) {
    super();
    this.name = `Dining Chair ${chairIndex + 1}`;
    this.cushionMat = cushionMat;
    this.add(hitMesh);
  }

  onHoverEnter() {
    this.cushionMat.emissiveIntensity = 0.24;
  }

  onHoverExit() {
    this.cushionMat.emissiveIntensity = 0.0;
  }

  onObjectSelectStart(event: xb.SelectEvent) {
    event.stopPropagation();
    this.onSit(this.chairIndex);
  }

  onObjectTouchStart(event: xb.ObjectTouchStartEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.onSit(this.chairIndex);
  }
}

class InteractivePaper extends xb.Script {
  private basePos = new THREE.Vector3();
  private hovered = false;

  constructor(
    readonly paperIndex: number,
    mesh: THREE.Mesh,
    private onInspect: (paperIndex: number) => void
  ) {
    super();
    this.name = `Guide Paper: ${INSTRUCTION_PAPERS[paperIndex]?.title ?? paperIndex}`;
    this.basePos.copy(mesh.position);
    mesh.position.set(0, 0, 0);
    this.position.copy(this.basePos);
    this.rotation.copy(mesh.rotation);
    mesh.rotation.set(0, 0, 0);
    this.add(mesh);
  }

  onHoverEnter() {
    this.hovered = true;
    this.position.y = this.basePos.y + 0.012;
  }

  onHoverExit() {
    this.hovered = false;
    this.position.y = this.basePos.y;
  }

  onObjectSelectStart(event: xb.SelectEvent) {
    event.stopPropagation();
    this.onInspect(this.paperIndex);
  }

  onObjectTouchStart(event: xb.ObjectTouchStartEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.onInspect(this.paperIndex);
  }

  isHovered(): boolean {
    return this.hovered;
  }
}

export class DiningSet extends xb.Script {
  private tableTopMesh!: THREE.Mesh;
  private chairGroups: THREE.Group[] = [];
  private chairSeats: ChairSeatInfo[] = [];

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor(
    private textures: ProceduralTextureSet,
    private onSitChair?: (seat: ChairSeatInfo) => void,
    private onInspectPaper?: (paperIndex: number) => void
  ) {
    super();
    this.name = 'Cabin Dining Table & Chairs';
    this.position.set(DINING_TABLE_POS[0], DINING_TABLE_POS[1], DINING_TABLE_POS[2]);
    this.rotation.y = DINING_TABLE_YAW;

    this.buildTable();
    this.buildChairs();
    this.buildScatteredPapers();
    this.updateMatrixWorld(true);
    this.computeChairSeats();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private buildTable() {
    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc29267,
        map: this.textures.woodAlbebo,
        roughness: 0.65,
        metalness: 0.05,
      })
    );
    const darkWoodMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c3720,
        roughness: 0.78,
        metalness: 0.04,
      })
    );

    // Table top at localY = 0.735 (top surface at y = 0.762)
    this.tableTopMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.12, 0.055, 0.74)),
      woodMat
    );
    this.tableTopMesh.position.set(0, 0.735, 0);
    this.tableTopMesh.castShadow = true;
    this.tableTopMesh.receiveShadow = true;
    this.add(this.tableTopMesh);

    // Under-table apron frame
    const apron = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.98, 0.06, 0.6)),
      darkWoodMat
    );
    apron.position.set(0, 0.68, 0);
    this.add(apron);

    // 4 solid legs
    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.058, 0.71, 0.058));
    for (const lx of [-0.46, 0.46]) {
      for (const lz of [-0.27, 0.27]) {
        const leg = new THREE.Mesh(legGeo, darkWoodMat);
        leg.position.set(lx, 0.355, lz);
        leg.castShadow = true;
        this.add(leg);
      }
    }

    // Small festive candle-holder centerpiece mug/bowl on corner of table
    const runnerMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7c1d24,
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    const runner = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.32, 0.004, 0.7)),
      runnerMat
    );
    runner.position.set(-0.34, 0.764, 0);
    this.add(runner);
  }

  private buildChairs() {
    const frameMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b4024,
        roughness: 0.75,
        metalness: 0.04,
      })
    );

    const chairSpecs = [
      // Chair 0: Front-side chair facing directly toward the Christmas tree & hearth
      {pos: [-0.08, 0, 0.62] as const, yaw: 0.16},
      // Chair 1: Right-side chair angled toward table & tree
      {pos: [0.68, 0, -0.02] as const, yaw: Math.PI * 0.48},
    ];

    const seatGeo = this.trackGeo(new THREE.BoxGeometry(0.42, 0.042, 0.42));
    const cushionGeo = this.trackGeo(new THREE.BoxGeometry(0.37, 0.032, 0.37));
    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.038, 0.44, 0.038));
    const postGeo = this.trackGeo(new THREE.BoxGeometry(0.038, 0.48, 0.038));
    const railGeo = this.trackGeo(new THREE.BoxGeometry(0.4, 0.075, 0.032));
    const hitGeo = this.trackGeo(new THREE.BoxGeometry(0.48, 0.92, 0.48));
    const hitMat = this.trackMat(
      new THREE.MeshBasicMaterial({transparent: true, opacity: 0, depthWrite: false})
    );

    chairSpecs.forEach((spec, idx) => {
      const chairGroup = new THREE.Group();
      chairGroup.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      chairGroup.rotation.y = spec.yaw;

      const cushionMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x8e242b,
          emissive: 0xe5b84b,
          emissiveIntensity: 0.0,
          roughness: 0.88,
          metalness: 0.02,
        })
      );

      const seat = new THREE.Mesh(seatGeo, frameMat);
      seat.position.set(0, 0.44, 0);
      seat.castShadow = true;
      seat.receiveShadow = true;

      const cushion = new THREE.Mesh(cushionGeo, cushionMat);
      cushion.position.set(0, 0.472, 0);

      chairGroup.add(seat, cushion);

      for (const lx of [-0.17, 0.17]) {
        for (const lz of [-0.17, 0.17]) {
          const leg = new THREE.Mesh(legGeo, frameMat);
          leg.position.set(lx, 0.22, lz);
          chairGroup.add(leg);
        }
      }

      // Backrest on +Z side (since chair faces -Z toward tree & table)
      for (const bx of [-0.17, 0.17]) {
        const post = new THREE.Mesh(postGeo, frameMat);
        post.position.set(bx, 0.68, 0.18);
        chairGroup.add(post);
      }
      const topRail = new THREE.Mesh(railGeo, frameMat);
      topRail.position.set(0, 0.88, 0.18);
      const midRail = new THREE.Mesh(railGeo, frameMat);
      midRail.position.set(0, 0.68, 0.18);
      chairGroup.add(topRail, midRail);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.set(0, 0.48, 0);
      const trigger = new InteractiveChair(idx, cushionMat, hitMesh, (cIdx) => {
        const info = this.chairSeats[cIdx];
        if (info) this.onSitChair?.(info);
      });
      chairGroup.add(trigger);

      this.chairGroups.push(chairGroup);
      this.add(chairGroup);
    });
  }

  private buildScatteredPapers() {
    const paperGeo = this.trackGeo(new THREE.PlaneGeometry(0.185, 0.23));
    paperGeo.rotateX(-Math.PI / 2);

    const placements = [
      {x: -0.14, z: 0.14, yaw: 0.18},
      {x: 0.08, z: 0.09, yaw: -0.24},
      {x: 0.29, z: 0.15, yaw: 0.31},
      {x: 0.18, z: -0.14, yaw: -0.12},
    ];

    placements.forEach((p, idx) => {
      const tex = this.textures.paperTextures[idx];
      if (!tex) return;
      const mat = this.trackMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.84,
          metalness: 0.0,
        })
      );
      const sheet = new THREE.Mesh(paperGeo, mat);
      sheet.position.set(p.x, 0.766 + idx * 0.0008, p.z);
      sheet.rotation.y = p.yaw;

      const paperScript = new InteractivePaper(idx, sheet, (pIdx) => {
        this.onInspectPaper?.(pIdx);
      });
      this.add(paperScript);
    });
  }

  private computeChairSeats() {
    this.chairSeats = this.chairGroups.map((chair, idx) => {
      const seatWorldPos = new THREE.Vector3(0, 1.12, -0.02).applyMatrix4(chair.matrixWorld);
      // Tree & hearth focal midpoint so seated POV frames both the tree and fireplace!
      const lookTargetWorldPos = new THREE.Vector3(
        TREE_WORLD_POS[0] * 0.45 + 0.12,
        1.18,
        TREE_WORLD_POS[2]
      );
      return {
        index: idx,
        seatWorldPos,
        lookTargetWorldPos,
      };
    });
  }

  getChairSeat(index = 0): ChairSeatInfo {
    return this.chairSeats[index] ?? this.chairSeats[0];
  }

  getTableRayTargets(): THREE.Object3D[] {
    return [this.tableTopMesh];
  }

  override dispose() {
    super.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
