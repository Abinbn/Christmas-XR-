import * as THREE from 'three';
import {INSTRUCTION_PAPERS} from './constants.ts';
import {InstructionPaperData} from './types.ts';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export interface ProceduralTextureSet {
  woodAlbebo: THREE.CanvasTexture;
  woodRoughness: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  rugAlbedo: THREE.CanvasTexture;
  candyStripeAlbedo: THREE.CanvasTexture;
  knitAlbedo: THREE.CanvasTexture;
  windowNightAlbedo: THREE.CanvasTexture;
  cardboardAlbedo: THREE.CanvasTexture;
  paperTextures: THREE.CanvasTexture[];
  contactShadow: THREE.CanvasTexture;
  sparkleSprite: THREE.CanvasTexture;
  applyAnisotropy: (maxAnisotropy: number) => void;
  dispose: () => void;
}

function drawPaperIcon(ctx: CanvasRenderingContext2D, idx: number, cx: number, cy: number) {
  ctx.save();
  ctx.translate(cx, cy);
  if (idx === 0) {
    // Glossy red bauble + pine sprig
    ctx.strokeStyle = '#9a7b2c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -18, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#c8232c';
    ctx.beginPath();
    ctx.arc(0, 4, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(-6, -2, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (idx === 1) {
    // Festive stocking
    ctx.fillStyle = '#b4222b';
    ctx.beginPath();
    ctx.roundRect(-9, -14, 18, 28, 6);
    ctx.roundRect(-9, 6, 25, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#f5f0e4';
    ctx.fillRect(-11, -18, 22, 9);
  } else if (idx === 2) {
    // Lit candle & flame
    ctx.fillStyle = '#d4a024';
    ctx.fillRect(-14, 12, 28, 5);
    ctx.fillStyle = '#efe2c8';
    ctx.fillRect(-8, -8, 16, 20);
    ctx.fillStyle = '#ff981a';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.quadraticCurveTo(8, -14, 0, -10);
    ctx.quadraticCurveTo(-8, -14, 0, -24);
    ctx.fill();
  } else {
    // Wooden chair & keycap
    ctx.strokeStyle = '#6e4526';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-12, -18);
    ctx.lineTo(-12, 16);
    ctx.moveTo(-12, 2);
    ctx.lineTo(12, 2);
    ctx.lineTo(12, 16);
    ctx.stroke();
    ctx.fillStyle = '#243b55';
    ctx.beginPath();
    ctx.roundRect(2, -18, 18, 15, 3);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('C', 11, -7);
  }
  ctx.restore();
}

function createPaperTexture(paper: InstructionPaperData, paperIdx: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 320);

  // Warm parchment paper sheet
  ctx.fillStyle = '#f6eedc';
  ctx.fillRect(0, 0, 256, 320);

  // Subtle paper margin border
  ctx.strokeStyle = paper.accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 236, 300);

  // Header strip
  ctx.fillStyle = paper.accentHex;
  ctx.fillRect(10, 10, 236, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(paper.title, 128, 32);
  ctx.font = '600 11px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(paper.subtitle.toUpperCase(), 128, 47);

  // Illustrated emblem
  ctx.fillStyle = 'rgba(0,0,0,0.045)';
  ctx.beginPath();
  ctx.arc(128, 88, 28, 0, Math.PI * 2);
  ctx.fill();
  drawPaperIcon(ctx, paperIdx, 128, 88);

  // Item guide rows
  let y = 132;
  ctx.textAlign = 'left';
  for (const item of paper.items) {
    ctx.fillStyle = '#1f242d';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(item.name, 20, y);

    ctx.fillStyle = paper.accentHex;
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(`[${item.keybind}]`, 20, y + 14);

    ctx.fillStyle = '#474c57';
    ctx.font = '10px sans-serif';
    const words = item.tip.split(' ');
    let line = '';
    let ly = y + 27;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 214) {
        ctx.fillText(line, 20, ly);
        line = w;
        ly += 12;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 20, ly);
    y += 57;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTextureSet(): ProceduralTextureSet {
  // 1. Warm Cedar Wood Planks (Albedo + Roughness)
  const [woodCanvas, woodCtx] = makeCanvas(512, 512);
  const [woodRoughCanvas, woodRoughCtx] = makeCanvas(512, 512);

  woodCtx.fillStyle = '#7e4f33';
  woodCtx.fillRect(0, 0, 512, 512);
  woodRoughCtx.fillStyle = '#999999';
  woodRoughCtx.fillRect(0, 0, 512, 512);

  const plankCount = 6;
  const plankH = 512 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const shade = (p % 3 - 1) * 14;
    woodCtx.fillStyle = `rgb(${132 + shade}, ${84 + shade * 0.6}, ${54 + shade * 0.4})`;
    woodCtx.fillRect(0, y0 + 2, 512, plankH - 4);

    for (let i = 0; i < 32; i++) {
      const gy = y0 + 4 + ((i * 19) % (plankH - 8));
      woodCtx.fillStyle = i % 2 === 0 ? 'rgba(42, 20, 8, 0.16)' : 'rgba(180, 122, 78, 0.14)';
      woodCtx.fillRect(0, gy, 512, 1.6);
      woodRoughCtx.fillStyle = i % 2 === 0 ? 'rgba(190,190,190,0.35)' : 'rgba(110,110,110,0.3)';
      woodRoughCtx.fillRect(0, gy, 512, 1.8);
    }

    woodCtx.fillStyle = '#3b2112';
    woodCtx.fillRect(0, y0, 512, 3);
    woodRoughCtx.fillStyle = '#e5e5e5';
    woodRoughCtx.fillRect(0, y0, 512, 3);
  }

  const woodAlbebo = new THREE.CanvasTexture(woodCanvas);
  woodAlbebo.colorSpace = THREE.SRGBColorSpace;
  woodAlbebo.wrapS = THREE.RepeatWrapping;
  woodAlbebo.wrapT = THREE.RepeatWrapping;
  woodAlbebo.repeat.set(3, 3);

  const woodRoughness = new THREE.CanvasTexture(woodRoughCanvas);
  woodRoughness.wrapS = THREE.RepeatWrapping;
  woodRoughness.wrapT = THREE.RepeatWrapping;
  woodRoughness.repeat.set(3, 3);

  // 2. Alpine Hearth Stone (Albedo + Bump)
  const [stoneCanvas, stoneCtx] = makeCanvas(512, 512);
  const [stoneBumpCanvas, stoneBumpCtx] = makeCanvas(512, 512);
  stoneCtx.fillStyle = '#4e4843';
  stoneCtx.fillRect(0, 0, 512, 512);
  stoneBumpCtx.fillStyle = '#303030';
  stoneBumpCtx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const rowH = 512 / rows;
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let r = 0; r < rows; r++) {
    let x = (r % 2) * -42;
    while (x < 512) {
      const w = 78 + Math.floor(rand() * 58);
      const v = 96 + Math.floor(rand() * 44);
      const warm = Math.floor(rand() * 18);
      stoneCtx.fillStyle = `rgb(${v + warm}, ${v + Math.floor(warm * 0.5)}, ${v - 2})`;
      stoneCtx.beginPath();
      stoneCtx.roundRect(x + 3, r * rowH + 3, w - 6, rowH - 6, 8);
      stoneCtx.fill();

      const bv = 155 + Math.floor(rand() * 80);
      stoneBumpCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      stoneBumpCtx.beginPath();
      stoneBumpCtx.roundRect(x + 4, r * rowH + 4, w - 8, rowH - 8, 8);
      stoneBumpCtx.fill();
      x += w;
    }
  }
  const stoneAlbedo = new THREE.CanvasTexture(stoneCanvas);
  stoneAlbedo.colorSpace = THREE.SRGBColorSpace;
  stoneAlbedo.wrapS = THREE.RepeatWrapping;
  stoneAlbedo.wrapT = THREE.RepeatWrapping;
  stoneAlbedo.repeat.set(1.5, 1.5);

  const stoneBump = new THREE.CanvasTexture(stoneBumpCanvas);
  stoneBump.wrapS = THREE.RepeatWrapping;
  stoneBump.wrapT = THREE.RepeatWrapping;
  stoneBump.repeat.set(1.5, 1.5);

  // 3. Cozy Woven Nordic Hearth Rug
  const [rugCanvas, rugCtx] = makeCanvas(512, 512);
  rugCtx.fillStyle = '#6f1d24';
  rugCtx.fillRect(0, 0, 512, 512);
  rugCtx.strokeStyle = '#d9c39e';
  rugCtx.lineWidth = 14;
  rugCtx.strokeRect(24, 24, 464, 464);
  rugCtx.strokeStyle = '#1f4d36';
  rugCtx.lineWidth = 8;
  rugCtx.strokeRect(46, 46, 420, 420);

  rugCtx.fillStyle = 'rgba(232, 209, 165, 0.25)';
  for (let gx = 80; gx <= 432; gx += 44) {
    for (let gy = 80; gy <= 432; gy += 44) {
      rugCtx.beginPath();
      rugCtx.moveTo(gx, gy - 10);
      rugCtx.lineTo(gx + 10, gy);
      rugCtx.lineTo(gx, gy + 10);
      rugCtx.lineTo(gx - 10, gy);
      rugCtx.closePath();
      rugCtx.fill();
    }
  }
  const rugAlbedo = new THREE.CanvasTexture(rugCanvas);
  rugAlbedo.colorSpace = THREE.SRGBColorSpace;

  // 4. Peppermint Candy Stripe Texture
  const [candyCanvas, candyCtx] = makeCanvas(256, 256);
  candyCtx.fillStyle = '#f8f9fa';
  candyCtx.fillRect(0, 0, 256, 256);
  candyCtx.fillStyle = '#d62828';
  for (let i = -256; i < 512; i += 48) {
    candyCtx.beginPath();
    candyCtx.moveTo(i, 0);
    candyCtx.lineTo(i + 24, 0);
    candyCtx.lineTo(i + 280, 256);
    candyCtx.lineTo(i + 256, 256);
    candyCtx.closePath();
    candyCtx.fill();
  }
  const candyStripeAlbedo = new THREE.CanvasTexture(candyCanvas);
  candyStripeAlbedo.colorSpace = THREE.SRGBColorSpace;
  candyStripeAlbedo.wrapS = THREE.RepeatWrapping;
  candyStripeAlbedo.wrapT = THREE.RepeatWrapping;
  candyStripeAlbedo.repeat.set(2, 6);

  // 5. Knit Stocking Texture
  const [knitCanvas, knitCtx] = makeCanvas(128, 128);
  knitCtx.fillStyle = '#ffffff';
  knitCtx.fillRect(0, 0, 128, 128);
  knitCtx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      knitCtx.fillRect(x, y, 3, 5);
      knitCtx.fillRect(x + 4, y + 3, 3, 5);
    }
  }
  const knitAlbedo = new THREE.CanvasTexture(knitCanvas);
  knitAlbedo.colorSpace = THREE.SRGBColorSpace;
  knitAlbedo.wrapS = THREE.RepeatWrapping;
  knitAlbedo.wrapT = THREE.RepeatWrapping;
  knitAlbedo.repeat.set(3, 4);

  // 6. Alpine Twilight Window Panorama
  const [winCanvas, winCtx] = makeCanvas(512, 512);
  const skyGrad = winCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0, '#0b1528');
  skyGrad.addColorStop(0.58, '#1a2d4c');
  skyGrad.addColorStop(1, '#294265');
  winCtx.fillStyle = skyGrad;
  winCtx.fillRect(0, 0, 512, 512);

  winCtx.fillStyle = 'rgba(235, 244, 255, 0.9)';
  winCtx.beginPath();
  winCtx.arc(385, 115, 26, 0, Math.PI * 2);
  winCtx.fill();
  winCtx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (let i = 0; i < 42; i++) {
    const sx = (i * 97 + 31) % 500;
    const sy = (i * 53 + 17) % 270;
    winCtx.fillRect(sx, sy, 2, 2);
  }
  winCtx.fillStyle = '#182b44';
  winCtx.beginPath();
  winCtx.moveTo(0, 360);
  winCtx.quadraticCurveTo(140, 290, 290, 340);
  winCtx.quadraticCurveTo(410, 380, 512, 315);
  winCtx.lineTo(512, 512);
  winCtx.lineTo(0, 512);
  winCtx.closePath();
  winCtx.fill();

  winCtx.fillStyle = '#0c1a2a';
  for (let px = 20; px < 500; px += 46) {
    const ph = 70 + ((px * 13) % 55);
    winCtx.beginPath();
    winCtx.moveTo(px, 440 - ph);
    winCtx.lineTo(px - 22, 440);
    winCtx.lineTo(px + 22, 440);
    winCtx.closePath();
    winCtx.fill();
  }
  const windowNightAlbedo = new THREE.CanvasTexture(winCanvas);
  windowNightAlbedo.colorSpace = THREE.SRGBColorSpace;

  // 7. Corrugated Kraft Cardboard Box Texture (256x256)
  const [boxCanvas, boxCtx] = makeCanvas(256, 256);
  boxCtx.fillStyle = '#b48756';
  boxCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    boxCtx.fillStyle = y % 12 === 0 ? 'rgba(92, 62, 32, 0.14)' : 'rgba(235, 195, 145, 0.12)';
    boxCtx.fillRect(0, y, 256, 3);
  }
  // Holiday packing label & red twine band
  boxCtx.fillStyle = '#f5eedc';
  boxCtx.fillRect(42, 74, 172, 108);
  boxCtx.strokeStyle = '#b81d24';
  boxCtx.lineWidth = 4;
  boxCtx.strokeRect(48, 80, 160, 96);
  boxCtx.fillStyle = '#1f4d36';
  boxCtx.font = 'bold 20px sans-serif';
  boxCtx.textAlign = 'center';
  boxCtx.fillText('HOLIDAY', 128, 118);
  boxCtx.fillStyle = '#b81d24';
  boxCtx.font = 'bold 18px sans-serif';
  boxCtx.fillText('ORNAMENTS', 128, 142);
  boxCtx.fillStyle = '#5c3c1e';
  boxCtx.font = '12px sans-serif';
  boxCtx.fillText('CLICK TO UNBOX', 128, 164);

  const cardboardAlbedo = new THREE.CanvasTexture(boxCanvas);
  cardboardAlbedo.colorSpace = THREE.SRGBColorSpace;

  // 8. Scattered Instruction Paper Textures (256x320)
  const paperTextures = INSTRUCTION_PAPERS.map((paper, idx) =>
    createPaperTexture(paper, idx)
  );

  // 9. Soft Radial Contact Shadow
  const [shadowCanvas, shadowCtx] = makeCanvas(256, 256);
  const shGrad = shadowCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
  shGrad.addColorStop(0, 'rgba(10, 6, 4, 0.65)');
  shGrad.addColorStop(0.55, 'rgba(10, 6, 4, 0.25)');
  shGrad.addColorStop(1, 'rgba(10, 6, 4, 0)');
  shadowCtx.fillStyle = shGrad;
  shadowCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 10. Soft Sparkle Glow Sprite
  const [sparkCanvas, sparkCtx] = makeCanvas(128, 128);
  const spGrad = sparkCtx.createRadialGradient(64, 64, 2, 64, 64, 60);
  spGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  spGrad.addColorStop(0.28, 'rgba(255, 240, 195, 0.85)');
  spGrad.addColorStop(1, 'rgba(255, 210, 120, 0)');
  sparkCtx.fillStyle = spGrad;
  sparkCtx.fillRect(0, 0, 128, 128);
  const sparkleSprite = new THREE.CanvasTexture(sparkCanvas);
  sparkleSprite.colorSpace = THREE.SRGBColorSpace;

  const allTextures: THREE.Texture[] = [
    woodAlbebo,
    woodRoughness,
    stoneAlbedo,
    stoneBump,
    rugAlbedo,
    candyStripeAlbedo,
    knitAlbedo,
    windowNightAlbedo,
    cardboardAlbedo,
    ...paperTextures,
    contactShadow,
    sparkleSprite,
  ];

  return {
    woodAlbebo,
    woodRoughness,
    stoneAlbedo,
    stoneBump,
    rugAlbedo,
    candyStripeAlbedo,
    knitAlbedo,
    windowNightAlbedo,
    cardboardAlbedo,
    paperTextures,
    contactShadow,
    sparkleSprite,
    applyAnisotropy: (maxAnisotropy: number) => {
      const a = Math.min(maxAnisotropy, 8);
      for (const tex of allTextures) {
        tex.anisotropy = a;
        tex.needsUpdate = true;
      }
    },
    dispose: () => {
      for (const tex of allTextures) {
        tex.dispose();
      }
    },
  };
}
