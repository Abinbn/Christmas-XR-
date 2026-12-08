import * as THREE from 'three';
import {THEME_CONFIGS} from '../constants.ts';
import {ProceduralTextureSet} from '../textures.ts';
import {HolidayThemeId, OrnamentKind} from '../types.ts';

export interface OrnamentVisualResult {
  group: THREE.Group;
  isHanging: boolean;
  flameMesh?: THREE.Mesh;
  flameHalo?: THREE.Mesh;
  tipTriggerMesh?: THREE.Mesh;
}

export class OrnamentFactory {
  private geometries = new Map<string, THREE.BufferGeometry>();
  private materials = new Map<string, THREE.Material>();

  constructor(private textures: ProceduralTextureSet) {}

  private getGeo(key: string, create: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geometries.get(key);
    if (!g) {
      g = create();
      this.geometries.set(key, g);
    }
    return g;
  }

  private getMat(key: string, create: () => THREE.Material): THREE.Material {
    let m = this.materials.get(key);
    if (!m) {
      m = create();
      this.materials.set(key, m);
    }
    return m;
  }

  /**
   * Builds a composite 3-8 part ornament mesh group.
   * Hanging ornaments pivot around top hook (0,0,0) and extend downward (-Y).
   * Standing candles pivot at bottom-center (0,0,0) and extend upward (+Y).
   */
  createOrnamentVisual(
    kind: OrnamentKind,
    theme: HolidayThemeId,
    variant: number
  ): OrnamentVisualResult {
    const cfg = THEME_CONFIGS[theme];
    const primaryHex = cfg.ornamentColors[Math.abs(variant) % cfg.ornamentColors.length];
    const accentHex = cfg.ornamentColors[(Math.abs(variant) + 1) % cfg.ornamentColors.length];
    const metalHex = cfg.metalColor;

    const metalMat = this.getMat(`metal-${metalHex}`, () =>
      new THREE.MeshStandardMaterial({
        color: metalHex,
        roughness: 0.22,
        metalness: 0.9,
      })
    );
    const glassMat = this.getMat(`glass-${primaryHex}`, () =>
      new THREE.MeshStandardMaterial({
        color: primaryHex,
        roughness: 0.14,
        metalness: 0.28,
      })
    );
    const accentMat = this.getMat(`accent-${accentHex}`, () =>
      new THREE.MeshStandardMaterial({
        color: accentHex,
        roughness: 0.42,
        metalness: 0.35,
      })
    );

    const group = new THREE.Group();
    let flameMesh: THREE.Mesh | undefined;
    let flameHalo: THREE.Mesh | undefined;
    let tipTriggerMesh: THREE.Mesh | undefined;
    const isHanging = kind !== 'candle';

    const addHook = (yOffset = -0.014) => {
      const wire = new THREE.Mesh(
        this.getGeo('hook-ring', () => new THREE.TorusGeometry(0.011, 0.0022, 8, 16)),
        metalMat
      );
      wire.position.y = -0.006;
      const cap = new THREE.Mesh(
        this.getGeo('cap-cyl', () => new THREE.CylinderGeometry(0.012, 0.015, 0.016, 12)),
        metalMat
      );
      cap.position.y = yOffset;
      group.add(wire, cap);
    };

    switch (kind) {
      case 'bauble': {
        addHook(-0.02);
        const body = new THREE.Mesh(
          this.getGeo('bauble-sphere', () => new THREE.SphereGeometry(0.046, 14, 10)),
          glassMat
        );
        body.position.y = -0.068;
        const band = new THREE.Mesh(
          this.getGeo('bauble-band', () => new THREE.TorusGeometry(0.045, 0.0045, 6, 16)),
          metalMat
        );
        band.rotation.x = Math.PI / 2;
        band.position.y = -0.068;
        const finial = new THREE.Mesh(
          this.getGeo('bauble-finial', () => new THREE.ConeGeometry(0.011, 0.022, 8)),
          metalMat
        );
        finial.rotation.x = Math.PI;
        finial.position.y = -0.12;
        group.add(body, band, finial);
        break;
      }

      case 'icicle': {
        addHook(-0.018);
        const crystalMat = this.getMat(`icicle-${primaryHex}`, () =>
          new THREE.MeshStandardMaterial({
            color: theme === 'classic' ? 0xeef8ff : primaryHex,
            emissive: 0x3b78a8,
            emissiveIntensity: 0.22,
            roughness: 0.12,
            metalness: 0.22,
          })
        );
        const points = [
          new THREE.Vector2(0.018, 0.0),
          new THREE.Vector2(0.024, -0.028),
          new THREE.Vector2(0.014, -0.075),
          new THREE.Vector2(0.007, -0.125),
          new THREE.Vector2(0.0, -0.16),
        ];
        const spire = new THREE.Mesh(
          this.getGeo('icicle-lathe', () => new THREE.LatheGeometry(points, 7)),
          crystalMat
        );
        spire.position.y = -0.024;
        const collar = new THREE.Mesh(
          this.getGeo('icicle-collar', () => new THREE.TorusGeometry(0.016, 0.004, 8, 16)),
          metalMat
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.y = -0.026;
        group.add(spire, collar);
        break;
      }

      case 'star_ornament': {
        addHook(-0.016);
        const starGeo = this.getGeo('star-orn-geo', () => {
          const shape = new THREE.Shape();
          for (let i = 0; i < 10; i++) {
            const r = i % 2 === 0 ? 0.048 : 0.021;
            const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
            const x = Math.cos(a) * r;
            const y = Math.sin(a) * r;
            if (i === 0) shape.moveTo(x, y);
            else shape.lineTo(x, y);
          }
          shape.closePath();
          const g = new THREE.ExtrudeGeometry(shape, {
            depth: 0.014,
            bevelEnabled: true,
            bevelThickness: 0.005,
            bevelSize: 0.004,
            bevelSegments: 2,
          });
          g.center();
          return g;
        });
        const star = new THREE.Mesh(starGeo, metalMat);
        star.position.y = -0.068;
        const centerGem = new THREE.Mesh(
          this.getGeo('star-gem', () => new THREE.OctahedronGeometry(0.014, 0)),
          glassMat
        );
        centerGem.position.set(0, -0.068, 0.01);
        group.add(star, centerGem);
        break;
      }

      case 'candy_cane': {
        const hookGeo = this.getGeo('cane-tube', () => {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.018, -0.022, 0),
            new THREE.Vector3(-0.018, -0.005, 0),
            new THREE.Vector3(0.0, 0.008, 0),
            new THREE.Vector3(0.018, -0.006, 0),
            new THREE.Vector3(0.018, -0.13, 0),
          ]);
          return new THREE.TubeGeometry(curve, 18, 0.011, 8, false);
        });
        const candyMat = this.getMat('candy-stripe', () =>
          new THREE.MeshStandardMaterial({
            map: this.textures.candyStripeAlbedo,
            roughness: 0.22,
            metalness: 0.08,
          })
        );
        const cane = new THREE.Mesh(hookGeo, candyMat);
        const bowMat = this.getMat(`ribbon-${cfg.ribbonColor}`, () =>
          new THREE.MeshStandardMaterial({color: cfg.ribbonColor, roughness: 0.6})
        );
        const bow = new THREE.Mesh(
          this.getGeo('mini-bow', () => new THREE.TorusGeometry(0.015, 0.005, 6, 14)),
          bowMat
        );
        bow.position.set(0.018, -0.045, 0.011);
        bow.scale.set(1.2, 0.7, 0.6);
        group.add(cane, bow);
        break;
      }

      case 'gingerbread': {
        addHook(-0.016);
        const cookieMat = this.getMat('gingerbread-dough', () =>
          new THREE.MeshStandardMaterial({
            color: 0xa66332,
            roughness: 0.88,
            metalness: 0.02,
          })
        );
        const icingMat = this.getMat('gingerbread-icing', () =>
          new THREE.MeshStandardMaterial({
            color: 0xf9f5ee,
            roughness: 0.55,
            metalness: 0.0,
          })
        );
        const head = new THREE.Mesh(
          this.getGeo('gb-head', () => new THREE.SphereGeometry(0.021, 14, 12)),
          cookieMat
        );
        head.scale.set(1, 1, 0.45);
        head.position.y = -0.038;

        const torso = new THREE.Mesh(
          this.getGeo('gb-torso', () => new THREE.CapsuleGeometry(0.019, 0.028, 6, 12)),
          cookieMat
        );
        torso.scale.set(1, 1, 0.48);
        torso.position.y = -0.075;

        const armGeo = this.getGeo('gb-limb', () => new THREE.CapsuleGeometry(0.0085, 0.026, 4, 8));
        for (const s of [-1, 1]) {
          const arm = new THREE.Mesh(armGeo, cookieMat);
          arm.position.set(s * 0.028, -0.068, 0);
          arm.rotation.z = s * 1.05;
          arm.scale.set(1, 1, 0.5);
          group.add(arm);

          const leg = new THREE.Mesh(armGeo, cookieMat);
          leg.position.set(s * 0.014, -0.112, 0);
          leg.rotation.z = s * 0.3;
          leg.scale.set(1, 1, 0.5);
          group.add(leg);
        }

        const btnGeo = this.getGeo('gb-btn', () => new THREE.SphereGeometry(0.0055, 8, 8));
        const b1 = new THREE.Mesh(btnGeo, glassMat);
        b1.position.set(0, -0.067, 0.01);
        const b2 = new THREE.Mesh(btnGeo, accentMat);
        b2.position.set(0, -0.083, 0.01);
        const smile = new THREE.Mesh(
          this.getGeo('gb-smile', () => new THREE.TorusGeometry(0.008, 0.002, 6, 12, Math.PI)),
          icingMat
        );
        smile.rotation.z = Math.PI;
        smile.position.set(0, -0.04, 0.009);
        group.add(head, torso, b1, b2, smile);
        break;
      }

      case 'bell': {
        addHook(-0.014);
        const bellPoints = [
          new THREE.Vector2(0.008, 0.0),
          new THREE.Vector2(0.024, -0.016),
          new THREE.Vector2(0.029, -0.048),
          new THREE.Vector2(0.042, -0.072),
          new THREE.Vector2(0.036, -0.075),
        ];
        const bellBody = new THREE.Mesh(
          this.getGeo('bell-lathe', () => new THREE.LatheGeometry(bellPoints, 14)),
          metalMat
        );
        bellBody.position.y = -0.022;
        const clapper = new THREE.Mesh(
          this.getGeo('bell-clapper', () => new THREE.SphereGeometry(0.011, 10, 8)),
          metalMat
        );
        clapper.position.y = -0.098;
        const holly = new THREE.Mesh(
          this.getGeo('bell-holly', () => new THREE.SphereGeometry(0.008, 8, 8)),
          accentMat
        );
        holly.position.set(0.015, -0.024, 0.014);
        group.add(bellBody, clapper, holly);
        break;
      }

      case 'pinecone': {
        addHook(-0.016);
        const coneMat = this.getMat('pinecone-brown', () =>
          new THREE.MeshStandardMaterial({
            color: 0x6b4226,
            roughness: 0.88,
            metalness: 0.04,
            flatShading: true,
          })
        );
        const frostMat = this.getMat('pinecone-frost', () =>
          new THREE.MeshStandardMaterial({
            color: 0xeaf4ff,
            roughness: 0.65,
            metalness: 0.05,
          })
        );
        const scales = [
          {y: -0.036, r: 0.026, h: 0.028},
          {y: -0.056, r: 0.034, h: 0.032},
          {y: -0.078, r: 0.03, h: 0.034},
          {y: -0.1, r: 0.021, h: 0.032},
        ];
        scales.forEach((s, idx) => {
          const tier = new THREE.Mesh(
            this.getGeo(`pc-tier-${idx}`, () => new THREE.ConeGeometry(s.r, s.h, 7)),
            coneMat
          );
          tier.rotation.x = Math.PI;
          tier.rotation.y = idx * 0.45;
          tier.position.y = s.y;
          group.add(tier);
        });
        const frostCap = new THREE.Mesh(
          this.getGeo('pc-frost', () => new THREE.SphereGeometry(0.022, 10, 8)),
          frostMat
        );
        frostCap.scale.set(1.1, 0.5, 1.1);
        frostCap.position.y = -0.024;
        group.add(frostCap);
        break;
      }

      case 'snowflake': {
        addHook(-0.014);
        const snowMat = this.getMat(`snowflake-${theme}`, () =>
          new THREE.MeshStandardMaterial({
            color: theme === 'classic' ? 0xf5f9ff : primaryHex,
            emissive: 0x70b8ff,
            emissiveIntensity: 0.25,
            roughness: 0.16,
            metalness: 0.35,
          })
        );
        const armGeo = this.getGeo('sf-arm', () => new THREE.BoxGeometry(0.008, 0.092, 0.006));
        const barbGeo = this.getGeo('sf-barb', () => new THREE.BoxGeometry(0.006, 0.026, 0.005));
        const holder = new THREE.Group();
        holder.position.y = -0.068;
        for (let i = 0; i < 3; i++) {
          const arm = new THREE.Mesh(armGeo, snowMat);
          arm.rotation.z = (i * Math.PI) / 3;
          holder.add(arm);
        }
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const barb = new THREE.Mesh(barbGeo, snowMat);
          barb.position.set(Math.cos(a) * 0.028, Math.sin(a) * 0.028, 0);
          barb.rotation.z = a + Math.PI / 4;
          holder.add(barb);
        }
        const jewel = new THREE.Mesh(
          this.getGeo('sf-jewel', () => new THREE.OctahedronGeometry(0.013, 0)),
          metalMat
        );
        holder.add(jewel);
        group.add(holder);
        break;
      }

      case 'stocking': {
        const ring = new THREE.Mesh(
          this.getGeo('hook-ring', () => new THREE.TorusGeometry(0.011, 0.0022, 8, 16)),
          metalMat
        );
        ring.position.y = -0.005;
        const sockColor = cfg.stockingColor;
        const sockMat = this.getMat(`stocking-${sockColor}`, () =>
          new THREE.MeshStandardMaterial({
            color: sockColor,
            map: this.textures.knitAlbedo,
            roughness: 0.92,
            metalness: 0.0,
          })
        );
        const furMat = this.getMat('stocking-fur', () =>
          new THREE.MeshStandardMaterial({
            color: 0xf7f4ee,
            roughness: 0.95,
            metalness: 0.0,
          })
        );

        const cuff = new THREE.Mesh(
          this.getGeo('st-cuff', () => new THREE.CylinderGeometry(0.044, 0.042, 0.048, 16)),
          furMat
        );
        cuff.position.y = -0.038;

        const leg = new THREE.Mesh(
          this.getGeo('st-leg', () => new THREE.CylinderGeometry(0.036, 0.035, 0.14, 16)),
          sockMat
        );
        leg.position.y = -0.125;

        const foot = new THREE.Mesh(
          this.getGeo('st-foot', () => new THREE.CapsuleGeometry(0.035, 0.068, 6, 12)),
          sockMat
        );
        foot.rotation.z = Math.PI / 2.2;
        foot.position.set(0.038, -0.198, 0);

        const toe = new THREE.Mesh(
          this.getGeo('st-toe', () => new THREE.SphereGeometry(0.036, 12, 10)),
          furMat
        );
        toe.position.set(0.072, -0.204, 0);

        group.add(ring, cuff, leg, foot, toe);
        break;
      }

      case 'candle': {
        const saucer = new THREE.Mesh(
          this.getGeo('candle-saucer', () => new THREE.CylinderGeometry(0.044, 0.034, 0.014, 18)),
          metalMat
        );
        saucer.position.y = 0.007;

        const waxColor = theme === 'winter' ? 0xeef6ff : 0xfaf0dc;
        const waxMat = this.getMat(`wax-${waxColor}`, () =>
          new THREE.MeshStandardMaterial({
            color: waxColor,
            roughness: 0.58,
            metalness: 0.02,
          })
        );
        const pillar = new THREE.Mesh(
          this.getGeo('candle-pillar', () => new THREE.CylinderGeometry(0.026, 0.028, 0.13, 16)),
          waxMat
        );
        pillar.position.y = 0.078;

        const collar = new THREE.Mesh(
          this.getGeo('candle-wax-lip', () => new THREE.TorusGeometry(0.025, 0.005, 8, 16)),
          waxMat
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 0.142;

        const wick = new THREE.Mesh(
          this.getGeo('candle-wick', () => new THREE.CylinderGeometry(0.0025, 0.0025, 0.016, 6)),
          this.getMat('wick-black', () => new THREE.MeshBasicMaterial({color: 0x222222}))
        );
        wick.position.y = 0.149;

        const flameMat = this.getMat('candle-flame-mat', () =>
          new THREE.MeshBasicMaterial({
            color: 0xffc845,
            transparent: true,
            opacity: 0.94,
          })
        );
        flameMesh = new THREE.Mesh(
          this.getGeo('candle-flame', () => new THREE.ConeGeometry(0.0095, 0.032, 8)),
          flameMat
        );
        flameMesh.position.y = 0.171;

        const haloMat = this.getMat('candle-halo-mat', () =>
          new THREE.MeshBasicMaterial({
            color: 0xffaa33,
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        flameHalo = new THREE.Mesh(
          this.getGeo('candle-halo', () => new THREE.SphereGeometry(0.024, 8, 6)),
          haloMat
        );
        flameHalo.position.y = 0.171;

        // Touch / click hit target strictly on the candle tip (wick + flame)
        const hitMat = this.getMat('hit-proxy-mat', () =>
          new THREE.MeshBasicMaterial({
            transparent: true,
            opacity: 0,
            depthWrite: false,
          })
        );
        tipTriggerMesh = new THREE.Mesh(
          this.getGeo('candle-tip-hit', () => new THREE.SphereGeometry(0.042, 8, 6)),
          hitMat
        );
        tipTriggerMesh.position.y = 0.166;

        group.add(saucer, pillar, collar, wick, flameMesh, flameHalo);
        break;
      }
    }

    // Add invisible soft hit-padding sphere for effortless XR pinching & pointing
    const hitMat = this.getMat('hit-proxy-mat', () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const hitGeo = this.getGeo('hit-proxy-geo', () => new THREE.SphereGeometry(0.064, 8, 6));
    const hitProxy = new THREE.Mesh(hitGeo, hitMat);
    hitProxy.position.y = isHanging ? -0.075 : 0.062;
    group.add(hitProxy);

    return {group, isHanging, flameMesh, flameHalo, tipTriggerMesh};
  }

  dispose() {
    for (const g of this.geometries.values()) g.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.geometries.clear();
    this.materials.clear();
  }
}
