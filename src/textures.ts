import * as THREE from 'three';

export type CoatPattern =
  | 'solid'
  | 'tabby'
  | 'spotted'
  | 'tuxedo'
  | 'siamese'
  | 'shepherd'
  | 'husky'
  | 'wolf'
  | 'brindle'
  | 'scales'
  | 'obsidian'
  | 'magma';

export type FaceMarking = 'none' | 'scar' | 'warpaint' | 'runes';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
  dispose: () => void;
}

export interface HairCardTextures {
  map: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  dispose: () => void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function toTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy = 4,
  rx = 1,
  ry = 1
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.2): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [outCanvas, outCtx] = makeCanvas(w, h);
  const out = outCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number) => {
    const xx = (x + w) % w;
    const yy = (y + h) % h;
    return src[(yy * w + xx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(out, 0, 0);
  return outCanvas;
}

function shiftHex(hex: string, deltaL: number, deltaS = 0, deltaH = 0): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(
    (hsl.h + deltaH + 1) % 1,
    THREE.MathUtils.clamp(hsl.s + deltaS, 0, 1),
    THREE.MathUtils.clamp(hsl.l + deltaL, 0.02, 0.98)
  );
  return '#' + c.getHexString();
}

// ============================================================================
// 1. EXACT UV-ALIGNED 1024x1024 PHOTOREALISTIC HUMAN FACE TEXTURE SET
// SphereGeometry rotated by -PI/2 maps:
//   u = 0.5 -> front center (+Z), v = 0.5 -> equator (y=0)
//   In Canvas2D: x = u * W, y = (1 - v) * H (flipY=true in Three.js)
//   So front-center is x = 0.5*W, y = 0.5*H; +X (left face) is u < 0.5 (x < 0.5*W)
//   Wait: let's verify exact Three.js SphereGeometry UV-to-XYZ after rotateY(-PI/2):
//   Before rot: phi = u*2PI, theta = (1-v)*PI
//     x0 = -cos(phi)*sin(theta), y0 = cos(theta), z0 = sin(phi)*sin(theta)
//   After rotateY(-PI/2): x = -z0 = -sin(phi)*sin(theta), y = y0, z = x0 = -cos(phi)*sin(theta)
//   Wait: at u=0.5 (phi=PI): cos(PI)=-1 => z = +sin(theta) (+Z FRONT!).
//   At u=0.5 + du (phi=PI + d): sin(PI+d) = -sin(d) => x = +sin(d)*sin(theta) (+X!).
//   At v > 0.5 (upper hemisphere, canvas y < 0.5*H): theta < PI/2 => y = +cos(theta) (+Y!).
// ============================================================================

export type FaceTextureMorphs = import('./sculpt').FaceMorphs;

export function createHumanFaceTextures(
  baseHex: string,
  hairHex: string,
  marking: FaceMarking,
  accentHex: string,
  blushAmt: number,
  frecklesAmt: number,
  stubbleAmt: number,
  morphs: FaceTextureMorphs,
  anisotropy = 4,
  beard = 0,
  spots: [number, number, number][] = []
): PBRTextureSet {
  const W = 1024;
  const H = 1024;
  const HW = 512;
  const HH = 512;
  const [c, ctx] = makeCanvas(W, H);
  const [h, hctx] = makeCanvas(HW, HH);
  const [r, rctx] = makeCanvas(HW, HH);
  const rng = mulberry32(412);

  const baseColor = new THREE.Color(baseHex);
  const baseHsl = { h: 0, s: 0, l: 0 };
  baseColor.getHSL(baseHsl);
  const skinL = baseHsl.l; // ~0.22 (deep African) .. ~0.82 (fair Nordic)
  const isDeepSkin = skinL < 0.44;
  const isMedSkin = skinL >= 0.44 && skinL < 0.65;

  // Convert normalized facial (ux, uy) on front face to canvas (px, py)
  // Exact inverse of SphereGeometry rotated by -PI/2
  const facePt = (ux: number, uy: number, scale = 1): [number, number] => {
    const theta = Math.acos(THREE.MathUtils.clamp(uy, -0.999, 0.999));
    const sT = Math.max(0.05, Math.sin(theta));
    const phi = Math.PI + Math.asin(THREE.MathUtils.clamp(ux / sT, -0.999, 0.999));
    const u = phi / (Math.PI * 2);
    const v = 1 - theta / Math.PI;
    return [u * W * scale, (1 - v) * H * scale];
  };

  // Base dermal skin + melanin-calibrated roughness + neutral height
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, W, H);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, HW, HH);
  // Deeper melanin skin naturally reflects crisp specular sheen slightly stronger on T-zone
  rctx.fillStyle = isDeepSkin ? '#8c8c8c' : '#9c9c9c';
  rctx.fillRect(0, 0, HW, HH);

  // Organic multi-frequency dermal mottling (sub-dermal blood vessels & melanin variation)
  const warmSub = shiftHex(baseHex, -0.04, 0.08, -0.015);
  const paleSub = shiftHex(baseHex, 0.04, -0.05, 0.01);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? warmSub : paleSub;
    ctx.globalAlpha = 0.055;
    ctx.beginPath();
    ctx.arc(rng() * W, rng() * H, 10 + rng() * 38, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const drawZone = (ux: number, uy: number, radX: number, radY: number, color: string, alpha: number) => {
    const [px, py] = facePt(ux, uy);
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, radY / radX);
    const g = ctx.createRadialGradient(0, 0, radX * 0.08, 0, 0, radX);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(0, 0, radX, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Melanin-aware 3 Facial Color Zones
  const foreheadTint = shiftHex(baseHex, isDeepSkin ? 0.05 : 0.035, isDeepSkin ? 0.04 : -0.04, 0.015);
  const rosyTint = isDeepSkin
    ? shiftHex(baseHex, -0.03, 0.14, -0.015)
    : isMedSkin
      ? shiftHex(baseHex, -0.05, 0.18, -0.02)
      : shiftHex(baseHex, -0.06, 0.24, -0.025);
  const jawCool = shiftHex(baseHex, -0.05, -0.08, 0.03);
  const aoShadow = shiftHex(baseHex, isDeepSkin ? -0.14 : -0.24, 0.06, -0.01);
  const highlightTint = shiftHex(baseHex, isDeepSkin ? 0.09 : 0.06, -0.03, 0.01);

  drawZone(0, 0.42, 132, 85, foreheadTint, 0.28);
  const bStrength = (isDeepSkin ? 0.09 : 0.14) + blushAmt * (isDeepSkin ? 0.14 : 0.24);
  drawZone(0.42, -0.04, 80, 56, rosyTint, bStrength);
  drawZone(-0.42, -0.04, 80, 56, rosyTint, bStrength);
  drawZone(0, -0.10, 44, 48, rosyTint, bStrength * 0.78);
  drawZone(0, -0.58, 125, 85, jawCool, 0.16);

  // Subtle cheekbone & nose bridge specular highlights (stronger on higher bridge / prominent cheekbones)
  const bridgeHi = 0.14 + Math.max(0, morphs.noseBridge) * 0.16;
  drawZone(0, -0.02, 18 - morphs.noseWidth * 4, 52, highlightTint, bridgeHi);
  const cheekHi = 0.10 + Math.max(0, morphs.cheekbones) * 0.14;
  drawZone(0.48, -0.01, 46, 30, highlightTint, cheekHi);
  drawZone(-0.48, -0.01, 46, 30, highlightTint, cheekHi);

  // Glossy T-zone roughness map (forehead, nose bridge, cheekbones)
  for (const [ux, uy, rx] of [[0, 0.36, 36], [0, -0.08, 18], [0.44, -0.02, 26], [-0.44, -0.02, 26]]) {
    const [px, py] = facePt(ux, uy, 0.5);
    const rg = rctx.createRadialGradient(px, py, 2, px, py, rx);
    rg.addColorStop(0, isDeepSkin ? 'rgba(92,92,92,0.55)' : 'rgba(112,112,112,0.45)');
    rg.addColorStop(1, 'rgba(156,156,156,0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(px, py, rx, 0, Math.PI * 2);
    rctx.fill();
  }

  // Dynamic facial landmark factors driven directly by FaceMorphs!
  const slantDy = morphs.eyeSlant * 0.028; // Outer eye corner vertical tilt
  const eyeOpen = 0.036 + morphs.eyeSize * 0.014; // Upper lid height above eye center
  const epicanthic = THREE.MathUtils.clamp(morphs.eyeSlant * 0.7 - morphs.eyeSize * 0.45, 0, 1);
  const browDrop = -morphs.browRidge * 0.018;
  const noseWScale = 1 + morphs.noseWidth * 0.44;
  const noseTipY = -0.195 - morphs.noseSize * 0.022;
  const lipWScale = 1 + morphs.lipWidth * 0.32;
  const lipThickScale = 1 + morphs.lipFullness * 0.52;

  // Dynamic Eye Sockets, Epicanthic / Double Eyelid Crease, Crisp Eyelash Line, Brows & Nostrils
  for (const s of [-1, 1]) {
    // Eye socket shadow & subtle orbital depth (deeper with strong browRidge, softer with epicanthic hood)
    const sockAlpha = THREE.MathUtils.clamp(0.36 + morphs.browRidge * 0.14 - epicanthic * 0.16, 0.14, 0.54);
    drawZone(s * 0.34, 0.14, 52, 34, aoShadow, sockAlpha);
    drawZone(s * 0.34, 0.045, 42, 20, shiftHex(baseHex, -0.13, 0.05, -0.02), 0.25);

    // Upper eyelid crease: prominent curved double lid on open eyes, softly tapered/monolid when epicanthic -> 1
    const creaseVis = THREE.MathUtils.clamp(0.58 - epicanthic * 0.46, 0.08, 0.65);
    const [e0x, e0y] = facePt(s * 0.21, 0.152 - slantDy * 0.35);
    const [e1x, e1y] = facePt(s * 0.34, 0.165 + eyeOpen + slantDy * 0.2);
    const [e2x, e2y] = facePt(s * 0.47, 0.142 + slantDy * 0.85);
    ctx.strokeStyle = aoShadow;
    ctx.globalAlpha = creaseVis;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(e0x, e0y);
    ctx.quadraticCurveTo(e1x, e1y, e2x, e2y);
    ctx.stroke();

    // Inner epicanthic fold skin drape (authentic East Asian medial canthus curvature)
    if (epicanthic > 0.18) {
      const [ep0x, ep0y] = facePt(s * 0.20, 0.132);
      const [ep1x, ep1y] = facePt(s * 0.24, 0.105);
      ctx.strokeStyle = aoShadow;
      ctx.globalAlpha = epicanthic * 0.48;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(ep0x, ep0y);
      ctx.quadraticCurveTo(ep0x + s * 4, ep1y - 2, ep1x, ep1y);
      ctx.stroke();
    }

    // Fine Individual Painted Eyebrow Hairs adapting to browRidge & eyeSlant
    ctx.strokeStyle = hairHex;
    ctx.lineCap = 'round';
    const browDensity = Math.round(83 + Math.max(0, morphs.browRidge) * 18);
    for (let k = 0; k < browDensity; k++) {
      const t = k / (browDensity - 1);
      const bux = s * (0.135 + t * 0.39);
      const arch = Math.sin(t * Math.PI * 0.85) * (0.044 - morphs.browRidge * 0.014);
      const buy = 0.214 + morphs.browHeight*.061 + browDrop + arch - t * (0.016 - slantDy * 0.65);
      const [bx, by] = facePt(bux, buy);
      const len = 6 + (1 - Math.abs(t - 0.35)) * (8 + morphs.browRidge * 3);
      const tilt = s * (0.25 + t * 0.55);
      ctx.globalAlpha = (0.24 + (1 - Math.abs(t - 0.45)) * 0.35) * (0.72 + rng() * 0.28);
      ctx.lineWidth = 1.6 + rng() * (1.4 + Math.max(0, morphs.browRidge) * 0.6);
      ctx.beginPath();
      ctx.moveTo(bx, by + (rng() - 0.5) * 8);
      ctx.lineTo(bx + Math.sin(tilt) * len, by - Math.cos(tilt) * len * 0.55);
      ctx.stroke();

      const [hbx, hby] = facePt(bux, buy, 0.5);
      hctx.strokeStyle = '#a4a4a4';
      hctx.lineWidth = 1.2;
      hctx.beginPath();
      hctx.moveTo(hbx, hby);
      hctx.lineTo(hbx + Math.sin(tilt) * len * 0.5, hby - Math.cos(tilt) * len * 0.28);
      hctx.stroke();
    }

    // Dynamic Nostril Pits & Alar Nose Wing Crease (tracks noseWidth & noseSize!)
    const nostrilUx = s * (0.081 * noseWScale);
    const [nx, ny] = facePt(nostrilUx, noseTipY);
    ctx.fillStyle = isDeepSkin ? '#160b09' : '#241412';
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(nx, ny, 5.3 * noseWScale, 4.0 * (0.85 + Math.max(0, morphs.noseWidth) * 0.35), s * 0.32, 0, Math.PI * 2);
    ctx.fill();
    drawZone(s * (0.125 * noseWScale), noseTipY + 0.025, 22 * noseWScale, 18, aoShadow, 0.36);

    // Subtle nasolabial fold connecting nose wing to mouth corner
    const [nf0x, nf0y] = facePt(s * (0.145 * noseWScale), noseTipY - 0.005);
    const [nf1x, nf1y] = facePt(s * (0.235 * lipWScale), -0.39);
    ctx.strokeStyle = aoShadow;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(nf0x, nf0y);
    ctx.quadraticCurveTo((nf0x + nf1x) * 0.5 + s * 6, (nf0y + nf1y) * 0.5, nf1x, nf1y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Photorealistic Dynamic Vermilion Lips (Tracks lipWidth & lipFullness + Melanin Two-Tone Pigmentation!)
  const upperLipCol = shiftHex(baseHex,-.19,-.05,-.042);
  const lowerLipCol = shiftHex(baseHex,-.11,.01,-.053);
  const lipDark = shiftHex(upperLipCol, -.11, .05);

  const cornerUx = 0.205 * lipWScale;
  const mouthY = -0.415;
  const upPeakY = mouthY + 0.056 * lipThickScale;
  const upDipY = mouthY + 0.041 * lipThickScale;
  const loBotY = mouthY - 0.072 * lipThickScale;

  const [mLx, mLy] = facePt(-cornerUx, mouthY);
  const [mRx, mRy] = facePt(cornerUx, mouthY);
  const [mCx, mCy] = facePt(0, mouthY + 0.003);
  const [uLx, uLy] = facePt(-0.072 * lipWScale, upPeakY);
  const [uRx, uRy] = facePt(0.072 * lipWScale, upPeakY);
  const [uDipX, uDipY] = facePt(0, upDipY);
  const [loCx, loCy] = facePt(0, loBotY);

  ctx.save();
  // Upper Lip Fill
  ctx.fillStyle = upperLipCol;
  ctx.globalAlpha = isDeepSkin ? 0.90 : 0.85;
  ctx.beginPath();
  ctx.moveTo(mLx, mLy);
  ctx.quadraticCurveTo(uLx - 14 * lipWScale, uLy, uLx, uLy);
  ctx.quadraticCurveTo(uDipX, uDipY + 2, uDipX, uDipY);
  ctx.quadraticCurveTo(uDipX, uDipY + 2, uRx, uRy);
  ctx.quadraticCurveTo(uRx + 14 * lipWScale, uRy, mRx, mRy);
  ctx.quadraticCurveTo(mCx, mCy + 5, mLx, mLy);
  ctx.closePath();
  ctx.fill();

  // Lower Lip Fill (warmer inner tone on deeper skin!)
  ctx.fillStyle = lowerLipCol;
  ctx.globalAlpha = isDeepSkin ? 0.88 : 0.84;
  ctx.beginPath();
  ctx.moveTo(mLx, mLy);
  ctx.quadraticCurveTo(mCx, mCy + 5, mRx, mRy);
  ctx.quadraticCurveTo(loCx + 32 * lipWScale, loCy, loCx, loCy);
  ctx.quadraticCurveTo(loCx - 32 * lipWScale, loCy, mLx, mLy);
  ctx.closePath();
  ctx.fill();

  // Glossy lip roughness mask (half-res rctx)
  const [rmLx, rmLy] = facePt(-cornerUx, mouthY, 0.5);
  const [rmRx, rmRy] = facePt(cornerUx, mouthY, 0.5);
  const [ruLx, ruLy] = facePt(-0.072 * lipWScale, upPeakY, 0.5);
  const [ruRx, ruRy] = facePt(0.072 * lipWScale, upPeakY, 0.5);
  const [ruDipX, ruDipY] = facePt(0, upDipY, 0.5);
  const [rloCx, rloCy] = facePt(0, loBotY, 0.5);
  rctx.fillStyle = '#818181';
  rctx.beginPath();
  rctx.moveTo(rmLx, rmLy);
  rctx.quadraticCurveTo(ruLx, ruLy, ruDipX, ruDipY);
  rctx.quadraticCurveTo(ruRx, ruRy, rmRx, rmRy);
  rctx.quadraticCurveTo(rloCx, rloCy, rmLx, rmLy);
  rctx.closePath();
  rctx.fill();

  // Mouth parting shadow line & natural vertical lip micro-creases
  ctx.strokeStyle = lipDark;
  ctx.globalAlpha = .69;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mLx, mLy);
  ctx.quadraticCurveTo(mCx, mCy + 5, mRx, mRy);
  ctx.stroke();

  ctx.strokeStyle = lipDark;
  ctx.globalAlpha = 0.1;
  ctx.lineWidth = 1.1;
  const creaseCount = Math.round(9 * lipWScale);
  for (let i = -creaseCount; i <= creaseCount; i++) {
    const x = mCx + i * 7.2;
    ctx.beginPath();
    ctx.moveTo(x, uDipY + 5);
    ctx.lineTo(x + (rng() - 0.5) * 3, loCy - 4);
    ctx.stroke();
  }
  ctx.restore();

  // Under-lip labiomental chin shadow
  drawZone(0, loBotY - 0.065, 48 * lipWScale, 22, aoShadow, 0.34);

  // Natural Freckles across nose bridge & cheeks
  if (frecklesAmt > 0.02) {
    const fCol = shiftHex(baseHex, -0.22, 0.08);
    ctx.fillStyle = fCol;
    for (let i = 0; i < Math.floor(190 * frecklesAmt); i++) {
      const fux = (rng() - 0.5) * 0.96;
      const fuy = -0.14 + (rng() - 0.5) * 0.22;
      const [fx, fy] = facePt(fux, fuy);
      ctx.globalAlpha = (0.2 + rng() * 0.35) * frecklesAmt;
      ctx.beginPath();
      ctx.arc(fx, fy, 1.3 + rng() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Painted Stubble / Beard Follicle Shadow (adapts cleanly around mouth width!)
  if (stubbleAmt > 0.02) {
    ctx.fillStyle = hairHex;
    for (let i = 0; i < Math.floor(3400 * stubbleAmt); i++) {
      const sux = (rng() - 0.5) * 1.38;
      const suy = -0.28 - rng() * 0.56;
      if (Math.abs(sux) < cornerUx + 0.025 && suy > loBotY - 0.01 && suy < upPeakY + 0.015) continue;
      if (suy > -0.32 && Math.abs(sux) < 0.32 && Math.abs(sux) > 0.16) continue;
      const [sx, sy] = facePt(sux, suy);
      ctx.globalAlpha = (0.14 + rng() * 0.26) * stubbleAmt;
      ctx.fillRect(sx, sy, 1.8, 3.2);
    }
    ctx.globalAlpha = 1;
  }

  // Facial Scars / War Paint / Runes
  if (marking === 'scar') {
    const [s0x, s0y] = facePt(-0.28, 0.34);
    const [s1x, s1y] = facePt(-0.36, 0.04);
    const [s2x, s2y] = facePt(-0.31, -0.24);
    ctx.strokeStyle = shiftHex(baseHex, -0.26, 0.16, -0.02);
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(s0x, s0y);
    ctx.quadraticCurveTo(s1x, s1y, s2x, s2y);
    ctx.stroke();

    hctx.strokeStyle = '#252525';
    hctx.lineWidth = 4;
    hctx.beginPath();
    hctx.moveTo(s0x * 0.5, s0y * 0.5);
    hctx.quadraticCurveTo(s1x * 0.5, s1y * 0.5, s2x * 0.5, s2y * 0.5);
    hctx.stroke();
    ctx.globalAlpha = 1;
  } else if (marking === 'warpaint') {
    const [wLx, wLy] = facePt(-0.56, 0.14);
    const [wRx, wRy] = facePt(0.56, 0.14);
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wLx, wLy);
    ctx.lineTo(wRx, wRy);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (marking === 'runes') {
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4.5;
    ctx.globalAlpha = 0.85;
    for (const s of [-1, 1]) {
      const [rx, ry] = facePt(s * 0.42, -0.14);
      ctx.beginPath();
      ctx.moveTo(rx, ry - 26);
      ctx.lineTo(rx, ry + 34);
      ctx.moveTo(rx - 14, ry - 10);
      ctx.lineTo(rx + 14, ry + 8);
      ctx.moveTo(rx + 14, ry - 10);
      ctx.lineTo(rx - 14, ry + 8);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  for (const [x,y,radius] of spots)
    drawZone(x,y,radius,radius*1.28,shiftHex(baseHex,-.42,.05),.9);

  if (beard >= 4) {
    ctx.save();
    const full = beard === 5;
    const dark = shiftHex(hairHex,-.05);
    drawZone(0,-.85,102,90,dark,.83);
    for (const side of [-1,1]) {
      drawZone(side*.38,-.66,47,55,dark,.65);
      if (full) {
        drawZone(side*.68,-.38,71,86,dark,.58);
        drawZone(side*.14,-.305,38,20,dark,.58);
      }
    }
    const light = shiftHex(hairHex,.21);
    for (let i=0;i<91000;i++) {
      const a = (rng()-.5)*3.2;
      const b = .18 + rng()*1.38;
      const x = Math.abs(Math.sin(a)*Math.cos(b)), y = Math.sin(b);
      const fuzz = .215*(rng()-.5);
      const jaw = y+fuzz > (full ? .53-.33*x : .665-.24*x) &&
        (full ? Math.abs(a)<1.48+fuzz : x<.53+fuzz);
      const patch = y>.505 && y<.72 && x<.093+fuzz*.38;
      const moustache = y+fuzz*.4>.246+.19*x && y<.331+.15*x && x<.31+fuzz;
      if (!jaw && !patch && !moustache || y>.32 && y<.52 && x<.285) continue;
      const left = W*(.5+a/(2*Math.PI)), top = H*(.5+b/Math.PI);
      ctx.strokeStyle = rng()<.10 ? light : dark;
      ctx.globalAlpha = (.28+.71*rng())*(moustache && !full ? .08 : 1);
      ctx.lineWidth = .55+.75*rng();
      ctx.beginPath();
      ctx.moveTo(left,top);
      ctx.lineTo(left-5*Math.sin(a)+4*rng()-2,top+1.5+6*rng());
      ctx.stroke();
    }
    ctx.restore();
  }

  // Fine dermal skin pores across 512px height map (4x faster bake, sharp micro-relief!)
  for (let i = 0; i < 9500; i++) {
    const x = rng() * HW;
    const y = rng() * HH;
    const v = 102 + Math.floor(rng() * 52);
    hctx.fillStyle = `rgb(${v},${v},${v})`;
    hctx.fillRect(x, y, 1.3, 1.3);
  }

  // Warm and cool micro-variation only on exposed skin.
  ctx.save();
  for(let i=0;i<32000;i++){
    ctx.globalAlpha=.027+.036*rng();
    ctx.fillStyle=i%2 ? '#ffdbc2' : '#682f29';
    ctx.fillRect(W*(.24+.52*rng()),H*(.22+.65*rng()),1.8,1.6);
  }
  ctx.restore();
  const map = toTex(c, true, anisotropy, 1, 1);
  const normalMap = toTex(heightToNormalCanvas(h, 1.25), false, anisotropy, 1, 1);
  const roughnessMap = toTex(r, false, anisotropy, 1, 1);
  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

// ============================================================================
// 2. ALPHA-MAPPED MULTI-STRAND HAIR CARD TEXTURE (Wispy Photorealistic Strands!)
// ============================================================================

export function createHairCardTextures(hairHex: string, anisotropy = 4): HairCardTextures {
  const W = 256;
  const H = 512;
  const [c, ctx] = makeCanvas(W, H);
  const [a, actx] = makeCanvas(W, H);
  const [h, hctx] = makeCanvas(W, H);
  const rng = mulberry32(606);

  const rootCol = shiftHex(hairHex, -0.16);
  const tipCol = shiftHex(hairHex, 0.12);
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, rootCol);
  bgGrad.addColorStop(0.55, hairHex);
  bgGrad.addColorStop(1, tipCol);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  actx.fillStyle = '#000000';
  actx.fillRect(0, 0, W, H);
  hctx.fillStyle = '#606060';
  hctx.fillRect(0, 0, W, H);

  // Draw hundreds of fine individual tapered strands with natural length variation
  for (let i = 0; i < 420; i++) {
    const x0 = W * (0.14 + rng() * 0.72);
    const sway = (rng() - 0.5) * 32;
    const len = H * (0.58 + rng() * 0.41);
    const shade = (rng() - 0.5) * 0.22;

    ctx.strokeStyle = shiftHex(hairHex, shade);
    ctx.lineWidth = 1.2 + rng() * 2.4;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.bezierCurveTo(x0 + sway * 0.4, len * 0.35, x0 - sway * 0.3, len * 0.7, x0 + sway * 0.2, len);
    ctx.stroke();

    // Soft feathered alpha strand tapering to a crisp wisp
    const ag = actx.createLinearGradient(0, 0, 0, len);
    ag.addColorStop(0, '#ffffff');
    ag.addColorStop(0.74, '#eaeaea');
    ag.addColorStop(1, '#000000');
    actx.strokeStyle = ag;
    actx.lineWidth = 1.8 + rng() * 2.5;
    actx.beginPath();
    actx.moveTo(x0, 0);
    actx.bezierCurveTo(x0 + sway * 0.4, len * 0.35, x0 - sway * 0.3, len * 0.7, x0 + sway * 0.2, len);
    actx.stroke();

    const hv = 110 + Math.floor(rng() * 130);
    hctx.strokeStyle = `rgb(${hv},${hv},${hv})`;
    hctx.lineWidth = 2;
    hctx.beginPath();
    hctx.moveTo(x0, 0);
    hctx.bezierCurveTo(x0 + sway * 0.4, len * 0.35, x0 - sway * 0.3, len * 0.7, x0 + sway * 0.2, len);
    hctx.stroke();
  }

  const map = toTex(c, true, anisotropy, 1, 1);
  const alphaMap = toTex(a, false, anisotropy, 1, 1);
  const normalMap = toTex(heightToNormalCanvas(h, 2.0), false, anisotropy, 1, 1);
  return {
    map,
    alphaMap,
    normalMap,
    dispose: () => {
      map.dispose();
      alphaMap.dispose();
      normalMap.dispose();
    },
  };
}

// ============================================================================
// 3. VOLUMETRIC SHELL-FUR ALPHA STRAND MAP (For 5-Layer Shell Fur on Cat & Dog!)
// ============================================================================

export function createFurShellAlphaTexture(density = 1.0, anisotropy = 4): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  const rng = mulberry32(991);

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, S, S);

  // Thousands of fine hair-tip follicles with varied heights encoded in brightness (0..255)!
  // Higher shell layers use higher alphaTest, so shorter hairs disappear smoothly leaving realistic tapered fur tips!
  const count = Math.floor(24000 * density);
  for (let i = 0; i < count; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const heightVal = Math.floor(40 + Math.pow(rng(), 0.75) * 215);
    const r = 0.8 + rng() * 1.4;
    ctx.fillStyle = `rgb(${heightVal},${heightVal},${heightVal})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.8, r * 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return toTex(c, false, anisotropy, 5, 5);
}

// ============================================================================
// 4. BODY SKIN, FABRIC, ARMOR, FUR, DRAGON SCALES, WINGS, EYES, STONE STAGE
// ============================================================================

export function createArmorTextures(baseHex: string, metallic: boolean, anisotropy = 4): PBRTextureSet {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  const [h, hctx] = makeCanvas(S, S);
  const rng = mulberry32(metallic ? 512 : 303);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, S, S);

  if (metallic) {
    for (let i = 0; i < 420; i++) {
      const y = rng() * S;
      ctx.strokeStyle = i % 2 === 0 ? shiftHex(baseHex, 0.08) : shiftHex(baseHex, -0.09);
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 1 + rng() * 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y + (rng() - 0.5) * 14);
      ctx.stroke();

      hctx.strokeStyle = i % 2 === 0 ? '#9e9e9e' : '#646464';
      hctx.lineWidth = 1.5;
      hctx.beginPath();
      hctx.moveTo(0, y);
      hctx.lineTo(S, y + (rng() - 0.5) * 14);
      hctx.stroke();
    }
    for (let i = 0; i < 28; i++) {
      const x = rng() * S;
      const y = rng() * S;
      const len = 18 + rng() * 55;
      const ang = rng() * Math.PI;
      ctx.strokeStyle = shiftHex(baseHex, 0.2);
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
      hctx.strokeStyle = '#383838';
      hctx.lineWidth = 1.6;
      hctx.beginPath();
      hctx.moveTo(x, y);
      hctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      hctx.stroke();
    }
  } else {
    // Realistic diagonal denim / wool / leather micro-weave
    const dark = shiftHex(baseHex, -0.07);
    const light = shiftHex(baseHex, 0.05);
    for (let y = 0; y < S; y += 6) {
      ctx.strokeStyle = y % 12 === 0 ? dark : light;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
      hctx.strokeStyle = y % 12 === 0 ? '#686868' : '#969696';
      hctx.beginPath();
      hctx.moveTo(0, y);
      hctx.lineTo(S, y);
      hctx.stroke();
    }
    for (let i = 0; i < 4000; i++) {
      const x = rng() * S;
      const y = rng() * S;
      const v = 90 + Math.floor(rng() * 75);
      hctx.fillStyle = `rgb(${v},${v},${v})`;
      hctx.fillRect(x, y, 2, 2);
    }
  }
  ctx.globalAlpha = 1;

  const map = toTex(c, true, anisotropy, 3, 3);
  const normalMap = toTex(heightToNormalCanvas(h, metallic ? 2.0 : 1.5), false, anisotropy, 3, 3);
  return { map, normalMap, dispose: () => { map.dispose(); normalMap.dispose(); } };
}

export function createFurTextures(
  primaryHex: string,
  secondaryHex: string,
  pattern: CoatPattern,
  anisotropy = 4
): PBRTextureSet {
  const W = 512;
  const H = 512;
  const [c, ctx] = makeCanvas(W, H);
  const [h, hctx] = makeCanvas(W, H);
  const rng = mulberry32(88 + pattern.length * 31);

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, W, H);
  hctx.fillStyle = '#7a7a7a';
  hctx.fillRect(0, 0, W, H);

  if (pattern === 'tabby') {
    const dorsal = ctx.createLinearGradient(0, 0, W, 0);
    dorsal.addColorStop(0.12, 'rgba(0,0,0,0)');
    dorsal.addColorStop(0.25, secondaryHex);
    dorsal.addColorStop(0.38, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = dorsal;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = secondaryHex;
    ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const y = (i / 16) * H + 10;
      ctx.lineWidth = 6 + rng() * 10;
      ctx.globalAlpha = 0.6 + rng() * 0.25;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(W * 0.24, y - 24, W * 0.48, y + 18, W * 0.62, y - 5);
      ctx.stroke();
    }
    const belly = ctx.createLinearGradient(W * 0.58, 0, W * 0.92, 0);
    belly.addColorStop(0, 'rgba(255,255,255,0)');
    belly.addColorStop(0.5, shiftHex(primaryHex, 0.24, -0.1));
    belly.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = belly;
    ctx.fillRect(W * 0.58, 0, W * 0.34, H);
  } else if (pattern === 'spotted') {
    for (let i = 0; i < 95; i++) {
      const x = rng() * W;
      const y = rng() * H;
      const rx = 7 + rng() * 14;
      const ry = 6 + rng() * 11;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rng() * Math.PI);
      ctx.fillStyle = secondaryHex;
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      if (rx > 12) {
        ctx.fillStyle = shiftHex(primaryHex, -0.05);
        ctx.globalAlpha = 0.62;
        ctx.beginPath();
        ctx.ellipse(2, 1, rx * 0.48, ry * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else if (pattern === 'tuxedo' || pattern === 'husky' || pattern === 'wolf') {
    const g = ctx.createLinearGradient(W * 0.52, 0, W * 0.96, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.22, secondaryHex);
    g.addColorStop(0.78, secondaryHex);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.globalAlpha = pattern === 'wolf' ? 0.82 : 0.95;
    ctx.fillRect(W * 0.52, 0, W * 0.44, H);
    if (pattern === 'wolf') {
      const dg = ctx.createLinearGradient(0, 0, W * 0.5, 0);
      dg.addColorStop(0, 'rgba(0,0,0,0)');
      dg.addColorStop(0.5, shiftHex(primaryHex, -0.24));
      dg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = dg;
      ctx.globalAlpha = 0.78;
      ctx.fillRect(0, 0, W * 0.5, H);
    }
  } else if (pattern === 'siamese') {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, secondaryHex);
    g.addColorStop(0.2, primaryHex);
    g.addColorStop(0.78, primaryHex);
    g.addColorStop(1, secondaryHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else if (pattern === 'shepherd') {
    const gx = ctx.createLinearGradient(0, 0, W * 0.62, 0);
    gx.addColorStop(0, 'rgba(0,0,0,0)');
    gx.addColorStop(0.18, secondaryHex);
    gx.addColorStop(0.65, secondaryHex);
    gx.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gx;
    ctx.globalAlpha = 0.92;
    ctx.fillRect(0, H * 0.12, W * 0.62, H * 0.74);
  } else if (pattern === 'brindle') {
    ctx.strokeStyle = secondaryHex;
    for (let i = 0; i < 75; i++) {
      const x = rng() * W;
      const y = rng() * H;
      ctx.lineWidth = 3 + rng() * 6;
      ctx.globalAlpha = 0.5 + rng() * 0.35;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 28, y + 12, x + 56, y - 8);
      ctx.stroke();
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0.25, shiftHex(primaryHex, -0.06));
    g.addColorStop(0.75, shiftHex(primaryHex, 0.08));
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.globalAlpha = 1;

  // Dense directional fur strokes
  const lightFur = shiftHex(primaryHex, 0.14);
  const darkFur = shiftHex(primaryHex, -0.14);
  ctx.lineWidth = 1.2;
  hctx.lineWidth = 1.6;
  for (let i = 0; i < 10500; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const len = 7 + rng() * 18;
    const dx = (rng() - 0.5) * 3.5;
    ctx.strokeStyle = i % 2 === 0 ? lightFur : darkFur;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + len);
    ctx.stroke();

    const hv = 55 + Math.floor(rng() * 165);
    hctx.strokeStyle = `rgb(${hv},${hv},${hv})`;
    hctx.beginPath();
    hctx.moveTo(x, y);
    hctx.lineTo(x + dx, y + len);
    hctx.stroke();
  }
  ctx.globalAlpha = 1;

  const map = toTex(c, true, anisotropy, 1, 1);
  const normalMap = toTex(heightToNormalCanvas(h, 2.5), false, anisotropy, 1, 1);
  return { map, normalMap, dispose: () => { map.dispose(); normalMap.dispose(); } };
}

export function createDragonScaleTextures(
  primaryHex: string,
  accentHex: string,
  glowHex: string,
  pattern: CoatPattern,
  anisotropy = 4
): PBRTextureSet {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  const [h, hctx] = makeCanvas(S, S);
  const [em, ectx] = makeCanvas(S, S);
  const rng = mulberry32(pattern === 'obsidian' ? 777 : pattern === 'magma' ? 999 : 404);

  const isMagma = pattern === 'magma';
  const isObsidian = pattern === 'obsidian';

  const groove = isMagma ? glowHex : shiftHex(primaryHex, -0.32);
  ctx.fillStyle = groove;
  ctx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#0c0c0c';
  hctx.fillRect(0, 0, S, S);
  ectx.fillStyle = isMagma ? glowHex : '#000000';
  ectx.fillRect(0, 0, S, S);

  const cols = 14;
  const rows = 18;
  const cellW = S / cols;
  const cellH = S / rows;

  for (let row = -1; row <= rows + 1; row++) {
    const offset = (row % 2) * (cellW * 0.5);
    for (let col = -1; col <= cols + 1; col++) {
      const cx = col * cellW + offset;
      const cy = row * cellH;
      const rx = cellW * 0.55;
      const ry = cellH * 0.74;
      const jitter = (rng() - 0.5) * 0.09;

      const sBase = shiftHex(primaryHex, jitter);
      const sEdge = shiftHex(isObsidian ? accentHex : primaryHex, 0.18 + jitter);

      const drawScalePath = (gctx: CanvasRenderingContext2D, shrink = 1) => {
        const w = rx * shrink;
        const hh = ry * shrink;
        gctx.beginPath();
        gctx.moveTo(cx, cy - hh);
        gctx.lineTo(cx + w * 0.92, cy - hh * 0.18);
        gctx.lineTo(cx + w * 0.72, cy + hh * 0.58);
        gctx.lineTo(cx, cy + hh * 1.04);
        gctx.lineTo(cx - w * 0.72, cy + hh * 0.58);
        gctx.lineTo(cx - w * 0.92, cy - hh * 0.18);
        gctx.closePath();
      };

      const g = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
      g.addColorStop(0, sEdge);
      g.addColorStop(0.55, sBase);
      g.addColorStop(1, shiftHex(primaryHex, -0.22));
      ctx.fillStyle = g;
      drawScalePath(ctx, 0.92);
      ctx.fill();

      ctx.strokeStyle = isMagma ? glowHex : shiftHex(primaryHex, -0.35);
      ctx.lineWidth = isMagma ? 2.4 : 2.0;
      ctx.stroke();

      ctx.strokeStyle = sEdge;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry * 0.72);
      ctx.lineTo(cx, cy + ry * 0.78);
      ctx.stroke();
      ctx.globalAlpha = 1;

      const hg = hctx.createRadialGradient(cx, cy - ry * 0.1, rx * 0.05, cx, cy, ry);
      hg.addColorStop(0, '#ffffff');
      hg.addColorStop(0.55, '#b8b8b8');
      hg.addColorStop(1, '#121212');
      hctx.fillStyle = hg;
      drawScalePath(hctx, 0.9);
      hctx.fill();
      hctx.strokeStyle = '#ffffff';
      hctx.lineWidth = 2.6;
      hctx.beginPath();
      hctx.moveTo(cx, cy - ry * 0.65);
      hctx.lineTo(cx, cy + ry * 0.7);
      hctx.stroke();

      if (isMagma) {
        ectx.fillStyle = '#000000';
        drawScalePath(ectx, 0.86);
        ectx.fill();
      }
    }
  }

  const map = toTex(c, true, anisotropy, 3, 4);
  const normalMap = toTex(heightToNormalCanvas(h, 3.6), false, anisotropy, 3, 4);
  const emissiveMap = isMagma ? toTex(em, true, anisotropy, 3, 4) : undefined;
  return {
    map,
    normalMap,
    emissiveMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      emissiveMap?.dispose();
    },
  };
}

export function createWingMembraneTextures(baseHex: string, veinHex: string, anisotropy = 4): PBRTextureSet {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  const [h, hctx] = makeCanvas(S, S);
  const rng = mulberry32(919);

  const grad = ctx.createRadialGradient(S * 0.5, S * 0.55, S * 0.08, S * 0.5, S * 0.5, S * 0.65);
  grad.addColorStop(0, shiftHex(baseHex, 0.16, 0.1));
  grad.addColorStop(0.65, baseHex);
  grad.addColorStop(1, shiftHex(baseHex, -0.25));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  hctx.fillStyle = '#707070';
  hctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 64; i++) {
    const sx = rng() * S * 0.35;
    const sy = rng() * S;
    ctx.strokeStyle = veinHex;
    ctx.globalAlpha = 0.38 + rng() * 0.3;
    ctx.lineWidth = 1.4 + rng() * 2.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    let px = sx;
    let py = sy;
    for (let s = 0; s < 6; s++) {
      px += S * 0.13 + rng() * 24;
      py += (rng() - 0.5) * 44;
      ctx.lineTo(px, py);
    }
    ctx.stroke();

    hctx.strokeStyle = '#c8c8c8';
    hctx.lineWidth = 2.4;
    hctx.beginPath();
    hctx.moveTo(sx, sy);
    hctx.lineTo(px, py);
    hctx.stroke();
  }
  ctx.globalAlpha = 1;

  const map = toTex(c, true, anisotropy, 1, 1);
  const normalMap = toTex(heightToNormalCanvas(h, 2.4), false, anisotropy, 1, 1);
  return { map, normalMap, dispose: () => { map.dispose(); normalMap.dispose(); } };
}

export function createEyeTexture(irisHex: string, slitPupil: boolean, anisotropy = 4): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  const cx = S / 2;
  const cy = S / 2;

  ctx.fillStyle = slitPupil ? '#cfc6b0' : '#ebe7de';
  ctx.fillRect(0, 0, S, S);

  const scl = ctx.createRadialGradient(cx, cy, S * 0.14, cx, cy, S * 0.5);
  scl.addColorStop(0, 'rgba(0,0,0,0)');
  scl.addColorStop(0.75, 'rgba(130,55,48,0.12)');
  scl.addColorStop(1, 'rgba(32,14,12,0.48)');
  ctx.fillStyle = scl;
  ctx.fillRect(0, 0, S, S);

  const irisR = slitPupil ? S * 0.39 : S * 0.25;
  const ig = ctx.createRadialGradient(cx, cy, irisR * 0.14, cx, cy, irisR);
  ig.addColorStop(0, shiftHex(irisHex, 0.3));
  ig.addColorStop(0.45, irisHex);
  ig.addColorStop(0.84, shiftHex(irisHex, -0.28));
  ig.addColorStop(1, '#060608');
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  const rng = mulberry32(73);
  for (let i = 0; i < 120; i++) {
    const ang = (i / 120) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? shiftHex(irisHex, 0.36) : shiftHex(irisHex, -0.24);
    ctx.globalAlpha = 0.36;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * irisR * 0.24, cy + Math.sin(ang) * irisR * 0.24);
    ctx.lineTo(
      cx + Math.cos(ang) * irisR * (0.86 + rng() * 0.1),
      cy + Math.sin(ang) * irisR * (0.86 + rng() * 0.1)
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#030305';
  ctx.beginPath();
  if (slitPupil) ctx.ellipse(cx, cy, irisR * 0.14, irisR * 0.84, 0, 0, Math.PI * 2);
  else ctx.arc(cx, cy, irisR * 0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.beginPath();
  ctx.arc(cx - irisR * 0.26, cy - irisR * 0.26, irisR * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.arc(cx + irisR * 0.22, cy + irisR * 0.24, irisR * 0.06, 0, Math.PI * 2);
  ctx.fill();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.74)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.34)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function createStonePedestalTextures(anisotropy = 4): PBRTextureSet {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  const [h, hctx] = makeCanvas(S, S);
  const rng = mulberry32(1234);

  const g = ctx.createRadialGradient(S / 2, S / 2, 12, S / 2, S / 2, S / 2);
  g.addColorStop(0, '#242832');
  g.addColorStop(0.68, '#171a22');
  g.addColorStop(1, '#0d0f14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 4000; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const v = 90 + Math.floor(rng() * 75);
    ctx.fillStyle = `rgba(${v},${v + 4},${v + 12},0.06)`;
    ctx.fillRect(x, y, 3, 3);
    hctx.fillStyle = `rgb(${v},${v},${v})`;
    hctx.fillRect(x, y, 2.5, 2.5);
  }

  ctx.strokeStyle = 'rgba(215, 168, 92, 0.2)';
  ctx.lineWidth = 2;
  hctx.strokeStyle = '#303030';
  hctx.lineWidth = 3;
  for (const r of [110, 185, 232]) {
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
    ctx.stroke();
    hctx.beginPath();
    hctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
    hctx.stroke();
  }

  const map = toTex(c, true, anisotropy, 1, 1);
  const normalMap = toTex(heightToNormalCanvas(h, 2.0), false, anisotropy, 1, 1);
  return { map, normalMap, dispose: () => { map.dispose(); normalMap.dispose(); } };
}
