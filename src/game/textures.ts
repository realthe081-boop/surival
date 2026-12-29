import * as THREE from 'three';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTexturePack {
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  plankMap: THREE.CanvasTexture;
  plankBump: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  soilMap: THREE.CanvasTexture;
  grassBladeMap: THREE.CanvasTexture;
  terrainDetailBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  footprintTex: THREE.CanvasTexture;
  softParticle: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy = 4): ProceduralTexturePack {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Tree Bark albedo + bump
  const [barkC, barkCtx] = makeCanvas(256);
  const [barkBC, barkBCtx] = makeCanvas(256);
  barkCtx.fillStyle = '#4c3829';
  barkCtx.fillRect(0, 0, 256, 256);
  barkBCtx.fillStyle = '#808080';
  barkBCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = (i * 19) % 256;
    const w = 2 + (i % 6);
    const shade = 48 + ((i * 37) % 38);
    barkCtx.fillStyle = `rgb(${shade + 22}, ${shade + 6}, ${shade - 10})`;
    barkCtx.fillRect(x, 0, w, 256);
    const bShade = 60 + ((i * 53) % 140);
    barkBCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    barkBCtx.fillRect(x, 0, w, 256);
  }
  for (let i = 0; i < 240; i++) {
    const x = (i * 73) % 256;
    const y = (i * 41) % 256;
    barkCtx.fillStyle = i % 2 === 0 ? 'rgba(30,20,12,0.45)' : 'rgba(120,95,72,0.28)';
    barkCtx.fillRect(x, y, 3, 18 + (i % 26));
    barkBCtx.fillStyle = i % 2 === 0 ? 'rgba(30,30,30,0.6)' : 'rgba(220,220,220,0.4)';
    barkBCtx.fillRect(x, y, 3, 18 + (i % 26));
  }

  // 2. Wood Planks albedo + bump
  const [plankC, plankCtx] = makeCanvas(256);
  const [plankBC, plankBCtx] = makeCanvas(256);
  plankCtx.fillStyle = '#8b5e3c';
  plankCtx.fillRect(0, 0, 256, 256);
  plankBCtx.fillStyle = '#888';
  plankBCtx.fillRect(0, 0, 256, 256);
  const plankRows = 4;
  const rowH = 256 / plankRows;
  for (let r = 0; r < plankRows; r++) {
    const y = r * rowH;
    const tone = r % 2 === 0 ? 1 : -1;
    plankCtx.fillStyle = `rgb(${144 + tone * 14}, ${98 + tone * 10}, ${62 + tone * 8})`;
    plankCtx.fillRect(0, y + 2, 256, rowH - 4);
    for (let g = 0; g < 18; g++) {
      plankCtx.strokeStyle = `rgba(60,36,18,${0.1 + (g % 3) * 0.06})`;
      plankCtx.beginPath();
      const gy = y + 4 + g * ((rowH - 8) / 18);
      plankCtx.moveTo(0, gy);
      plankCtx.bezierCurveTo(85, gy + Math.sin(g + r) * 3, 170, gy - Math.cos(g) * 3, 256, gy);
      plankCtx.stroke();
    }
    plankCtx.fillStyle = '#2d1c10';
    plankCtx.fillRect(0, y, 256, 3);
    plankBCtx.fillStyle = '#202020';
    plankBCtx.fillRect(0, y, 256, 4);
    const seamX = ((r * 97 + 64) % 200) + 24;
    plankCtx.fillRect(seamX, y, 3, rowH);
    plankBCtx.fillRect(seamX, y, 3, rowH);
  }

  // 3. Stone masonry albedo + bump
  const [stoneC, stoneCtx] = makeCanvas(256);
  const [stoneBC, stoneBCtx] = makeCanvas(256);
  stoneCtx.fillStyle = '#5a5f63';
  stoneCtx.fillRect(0, 0, 256, 256);
  stoneBCtx.fillStyle = '#303030';
  stoneBCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 6; r++) {
    const y = r * (256 / 6);
    const offset = (r % 2) * 32;
    for (let c = -1; c < 5; c++) {
      const x = c * 64 + offset;
      const v = 112 + (((r * 31 + c * 17) & 7) * 9);
      stoneCtx.fillStyle = `rgb(${v}, ${v + 3}, ${v + 6})`;
      stoneCtx.fillRect(x + 3, y + 3, 58, 36);
      stoneCtx.fillStyle = `rgba(255,255,255,0.08)`;
      stoneCtx.fillRect(x + 3, y + 3, 58, 5);
      stoneBCtx.fillStyle = `rgb(${160 + (v - 112)},${160 + (v - 112)},${160 + (v - 112)})`;
      stoneBCtx.fillRect(x + 3, y + 3, 58, 36);
    }
  }

  // 4. Soil tilled patch
  const [soilC, soilCtx] = makeCanvas(128);
  soilCtx.fillStyle = '#4a3220';
  soilCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    soilCtx.fillStyle = '#332114';
    soilCtx.fillRect(0, y, 128, 5);
    soilCtx.fillStyle = '#5e4028';
    soilCtx.fillRect(0, y + 5, 128, 8);
  }
  for (let i = 0; i < 220; i++) {
    soilCtx.fillStyle = i % 2 === 0 ? 'rgba(95,68,42,0.5)' : 'rgba(28,18,10,0.45)';
    soilCtx.fillRect((i * 29) % 128, (i * 53) % 128, 3, 2);
  }

  // 5. Grass blade tuft alpha texture (bright natural meadow)
  const [gbC, gbCtx] = makeCanvas(64);
  gbCtx.clearRect(0, 0, 64, 64);
  const blades = [
    { x: 10, h: 48, bend: -5, w: 6 },
    { x: 22, h: 58, bend: -2, w: 7 },
    { x: 34, h: 62, bend: 3, w: 7 },
    { x: 46, h: 52, bend: 6, w: 6 },
    { x: 54, h: 40, bend: 9, w: 5 },
  ];
  for (const b of blades) {
    const grad = gbCtx.createLinearGradient(0, 64, 0, 64 - b.h);
    grad.addColorStop(0, '#365e24');
    grad.addColorStop(0.55, '#649c3a');
    grad.addColorStop(1, '#9cd156');
    gbCtx.fillStyle = grad;
    gbCtx.beginPath();
    gbCtx.moveTo(b.x - b.w * 0.5, 64);
    gbCtx.quadraticCurveTo(b.x + b.bend * 0.5, 64 - b.h * 0.55, b.x + b.bend, 64 - b.h);
    gbCtx.quadraticCurveTo(b.x + b.w * 0.5 + b.bend * 0.3, 64 - b.h * 0.5, b.x + b.w * 0.5, 64);
    gbCtx.closePath();
    gbCtx.fill();
  }

  // 6. Terrain fine micro-relief bump map
  const [tbC, tbCtx] = makeCanvas(256);
  tbCtx.fillStyle = '#808080';
  tbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const x = (i * 97) % 256;
    const y = (i * 61) % 256;
    const s = 2 + (i % 5);
    const v = 96 + ((i * 43) % 64);
    tbCtx.fillStyle = `rgb(${v},${v},${v})`;
    tbCtx.fillRect(x, y, s, s);
  }

  // 7. Contact Shadow Disc
  const [csC, csCtx] = makeCanvas(128);
  const csGrad = csCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(0,0,0,0.55)');
  csGrad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  csGrad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);

  // 8. Footprint decal
  const [fpC, fpCtx] = makeCanvas(64);
  fpCtx.clearRect(0, 0, 64, 64);
  fpCtx.fillStyle = 'rgba(30,22,15,0.62)';
  fpCtx.beginPath();
  fpCtx.ellipse(32, 24, 10, 15, 0, 0, Math.PI * 2);
  fpCtx.fill();
  fpCtx.beginPath();
  fpCtx.ellipse(32, 48, 7.5, 8.5, 0, 0, Math.PI * 2);
  fpCtx.fill();

  // 9. Soft particle sprite (mist, dust, splash, bubble)
  const [spC, spCtx] = makeCanvas(64);
  const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255,255,255,1)');
  spGrad.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  spGrad.addColorStop(1, 'rgba(255,255,255,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);

  const barkMap = finalizeTexture(barkC, true, 1, 2, aniso);
  const barkBump = finalizeTexture(barkBC, false, 1, 2, aniso);
  const plankMap = finalizeTexture(plankC, true, 1, 1, aniso);
  const plankBump = finalizeTexture(plankBC, false, 1, 1, aniso);
  const stoneMap = finalizeTexture(stoneC, true, 1, 1, aniso);
  const stoneBump = finalizeTexture(stoneBC, false, 1, 1, aniso);
  const soilMap = finalizeTexture(soilC, true, 2, 2, aniso);
  const grassBladeMap = finalizeTexture(gbC, true, 1, 1, aniso);
  grassBladeMap.wrapS = THREE.ClampToEdgeWrapping;
  grassBladeMap.wrapT = THREE.ClampToEdgeWrapping;
  const terrainDetailBump = finalizeTexture(tbC, false, 36, 36, aniso);
  const contactShadow = finalizeTexture(csC, true, 1, 1, 1);
  const footprintTex = finalizeTexture(fpC, true, 1, 1, 1);
  const softParticle = finalizeTexture(spC, true, 1, 1, 1);

  return {
    barkMap,
    barkBump,
    plankMap,
    plankBump,
    stoneMap,
    stoneBump,
    soilMap,
    grassBladeMap,
    terrainDetailBump,
    contactShadow,
    footprintTex,
    softParticle,
    dispose: () => {
      barkMap.dispose();
      barkBump.dispose();
      plankMap.dispose();
      plankBump.dispose();
      stoneMap.dispose();
      stoneBump.dispose();
      soilMap.dispose();
      grassBladeMap.dispose();
      terrainDetailBump.dispose();
      contactShadow.dispose();
      footprintTex.dispose();
      softParticle.dispose();
    },
  };
}
