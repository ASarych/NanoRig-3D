import { fit, lipProfile, surface, type Portrait } from './portrait';
import * as THREE from 'three';

export type CrossProfile = 'ellipse' | 'humanTorso' | 'dragonArmor' | 'quadTorso' | 'limbMuscle';

export interface LoftRing {
  p: [number, number, number];
  rx: number;
  ry: number;
  w: [number, number][];
  profile?: CrossProfile;
  ridge?: number;
  bellyFlat?: number;
  pecDepth?: number;
  scaleDisp?: number;
}

export interface FaceMorphs {
  mouthCurve: number;
  eyeSpacing: number;
  eyeWidth: number;
  eyeDepth: number;
  lidFold: number;
  browHeight: number;
  faceLength: number;
  templeWidth: number;
  jawAngle: number;
  chinWidth: number;
  chinDepth: number;
  cheekVolume: number;
  noseTip: number;
  noseCurve: number;
  mouthHeight: number;
  lipDepth: number;
  earSize: number;
  earAngle: number;
  gazeX: number;
  gazeY: number;
  faceWidth: number;   // -1..1
  jawWidth: number;    // -1..1
  cheekbones: number;  // -1..1
  browRidge: number;   // -1..1
  eyeSlant: number;    // -1..1
  eyeSize: number;     // -1..1
  noseSize: number;    // -1..1
  noseWidth: number;   // -1..1
  noseBridge: number;  // -1..1
  lipWidth: number;    // -1..1
  lipFullness: number; // -1..1
  chinLength: number;  // -1..1
}

export const DEFAULT_FACE_MORPHS: FaceMorphs = {
  mouthCurve: 0,
  eyeSpacing: 0,
  eyeWidth: 0,
  eyeDepth: 0,
  lidFold: 0,
  browHeight: 0,
  faceLength: 0,
  templeWidth: 0,
  jawAngle: 0,
  chinWidth: 0,
  chinDepth: 0,
  cheekVolume: 0,
  noseTip: 0,
  noseCurve: 0,
  mouthHeight: 0,
  lipDepth: 0,
  earSize: 0,
  earAngle: 0,
  gazeX: 0,
  gazeY: 0,
  faceWidth: 0.0,
  jawWidth: 0.1,
  cheekbones: 0.22,
  browRidge: 0.15,
  eyeSlant: 0.0,
  eyeSize: 0.05,
  noseSize: 0.05,
  noseWidth: 0.0,
  noseBridge: 0.15,
  lipWidth: 0.0,
  lipFullness: 0.08,
  chinLength: 0.08,
};

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _ref = new THREE.Vector3();

function gauss(d: number, sigma: number): number {
  const t = d / sigma;
  return Math.exp(-t * t);
}

// ============================================================================
// Custom GLSL Subsurface Scattering (SSS) & Backlit Wing Translucency Shaders
// Injects cleanly in linear HDR space right before tonemapping using standard
// vNormal & vViewPosition varyings (100% compatible across Three.js r150-r180+)
// ============================================================================

export function applySkinSSS(
  mat: THREE.MeshPhysicalMaterial,
  sssHex = '#e84824',
  strength = 0.28
): void {
  const sssCol = new THREE.Color(sssHex);
  mat.customProgramCacheKey = () => `nanorig-skin-sss-${sssHex}-${strength.toFixed(2)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSssColor = { value: sssCol };
    shader.uniforms.uSssStrength = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSssColor;
        uniform float uSssStrength;`
      )
      .replace(
        '#include <tonemapping_fragment>',
        `{
          vec3 nSss = normalize(vNormal);
          vec3 vSss = normalize(vViewPosition);
          vec3 keyDirV = normalize((viewMatrix * vec4(0.55, 0.72, 0.62, 0.0)).xyz);
          float ndl = dot(nSss, keyDirV);
          // Warm dermal scatter band right across the shadow terminator (authentic skin SSS)
          float termBand = smoothstep(-0.35, 0.28, ndl) * (1.0 - smoothstep(0.12, 0.72, ndl));
          float fresnelRim = pow(1.0 - max(dot(nSss, vSss), 0.0), 2.6) * smoothstep(-0.4, 0.6, ndl);
          gl_FragColor.rgb += uSssColor * (termBand * 0.68 + fresnelRim * 0.42) * uSssStrength * diffuseColor.rgb;
        }
        #include <tonemapping_fragment>`
      );
  };
  mat.needsUpdate = true;
}

export function applyWingTranslucency(
  mat: THREE.MeshPhysicalMaterial,
  glowHex = '#ff6a24',
  strength = 0.42
): { setColor: (hex: string) => void } {
  const glowCol = new THREE.Color(glowHex);
  mat.customProgramCacheKey = () => `nanorig-wing-sss-${strength.toFixed(2)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWingGlow = { value: glowCol };
    shader.uniforms.uWingStrength = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uWingGlow;
        uniform float uWingStrength;`
      )
      .replace(
        '#include <tonemapping_fragment>',
        `{
          vec3 nW = normalize(vNormal);
          if (!gl_FrontFacing) nW = -nW;
          vec3 vW = normalize(vViewPosition);
          vec3 keyDirV = normalize((viewMatrix * vec4(0.48, 0.68, 0.56, 0.0)).xyz);
          vec3 rimDirV = normalize((viewMatrix * vec4(-0.55, 0.45, -0.58, 0.0)).xyz);
          float backKey = pow(clamp(dot(vW, -keyDirV) * 0.5 + 0.5, 0.0, 1.0), 2.2) * (1.0 - abs(dot(nW, keyDirV)) * 0.35);
          float backRim = pow(clamp(dot(vW, -rimDirV) * 0.5 + 0.5, 0.0, 1.0), 1.8);
          float thinGlow = (backKey * 0.65 + backRim * 0.55) * uWingStrength;
          gl_FragColor.rgb += uWingGlow * thinGlow * (0.45 + diffuseColor.rgb * 0.9);
        }
        #include <tonemapping_fragment>`
      );
  };
  mat.needsUpdate = true;
  return {
    setColor: (hex: string) => {
      glowCol.set(hex);
    },
  };
}

// ============================================================================
// Bone Hierarchy Builder
// ============================================================================

export function createBoneTree(
  specs: { name: string; parent?: string; pos: [number, number, number] }[]
): { root: THREE.Bone; list: THREE.Bone[]; map: Record<string, THREE.Bone>; idx: Record<string, number> } {
  const list: THREE.Bone[] = [];
  const map: Record<string, THREE.Bone> = {};
  const idx: Record<string, number> = {};
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const b = new THREE.Bone();
    b.name = s.name;
    b.position.set(s.pos[0], s.pos[1], s.pos[2]);
    list.push(b);
    map[s.name] = b;
    idx[s.name] = i;
    if (s.parent && map[s.parent]) map[s.parent].add(b);
  }
  return { root: list[0], list, map, idx };
}

// ============================================================================
// High-Density Anatomical Skinned Lofting with 3D Osteoderm & Muscle Relief
// ============================================================================

export function buildSculptedLoft(
  rings: LoftRing[],
  radialSegs: number,
  refRight: [number, number, number] = [1, 0, 0],
  capStart = true,
  capEnd = true
): THREE.BufferGeometry {
  const nR = rings.length;
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  _ref.set(refRight[0], refRight[1], refRight[2]).normalize();

  const pushWeights = (wList: [number, number][]) => {
    let sum = 0;
    // Keep the four largest influences, not the first four listed.
    const clamped = wList.length > 4 ? [...wList].sort((a, b) => b[1] - a[1]).slice(0, 4) : wList;
    for (const [, w] of clamped) sum += w;
    if (sum <= 0) sum = 1;
    for (let k = 0; k < 4; k++) {
      if (k < clamped.length) {
        skinIndices.push(clamped[k][0]);
        skinWeights.push(clamped[k][1] / sum);
      } else {
        skinIndices.push(0);
        skinWeights.push(0);
      }
    }
  };

  for (let i = 0; i < nR; i++) {
    const r = rings[i];
    const pPrev = rings[Math.max(0, i - 1)].p;
    const pNext = rings[Math.min(nR - 1, i + 1)].p;
    _vA.set(pPrev[0], pPrev[1], pPrev[2]);
    _vB.set(pNext[0], pNext[1], pNext[2]);
    _tan.subVectors(_vB, _vA);
    if (_tan.lengthSq() < 1e-8) _tan.set(0, 1, 0);
    else _tan.normalize();

    _up.crossVectors(_tan, _ref);
    if (_up.lengthSq() < 1e-5) _up.crossVectors(_tan, _vA.set(0, 0, 1));
    _up.normalize();
    _right.crossVectors(_up, _tan).normalize();

    const vCoord = i / Math.max(1, nR - 1);
    const prof = r.profile ?? 'ellipse';

    for (let j = 0; j <= radialSegs; j++) {
      const uCoord = j / radialSegs;
      const a = uCoord * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      let lx = ca * r.rx;
      let ly = sa * r.ry;

      if (prof === 'humanTorso') {
        const sgnX = Math.sign(ca);
        const sgnY = Math.sign(sa);
        lx = sgnX * Math.pow(Math.abs(ca), 0.88) * r.rx;
        ly = sgnY * Math.pow(Math.abs(sa), 0.92) * r.ry;
        const pec = r.pecDepth ?? 0;
        if (sa < 0) {
          const centerCleft = Math.exp(-Math.pow(ca / 0.2, 2));
          const pecMound = Math.exp(-Math.pow((Math.abs(ca) - 0.5) / 0.34, 2));
          ly -= pec * (pecMound * 0.18 - centerCleft * 0.11) * r.ry;
        } else {
          const spineGroove = Math.exp(-Math.pow(ca / 0.18, 2));
          ly -= spineGroove * 0.1 * r.ry;
        }
      } else if (prof === 'dragonArmor') {
        // Chiseled predatory reptile silhouette: sharp dorsal keel, muscular rib flank ridges, flat ventral armor
        const sgnX = Math.sign(ca);
        const sgnY = Math.sign(sa);
        const facet = 1 + 0.04 * Math.cos(a * 6);
        lx = sgnX * Math.pow(Math.abs(ca), 0.84) * r.rx * facet;
        ly = sgnY * Math.pow(Math.abs(sa), 0.88) * r.ry * facet;
        if (sa < -0.18) {
          // Flat segmented armored belly scutes
          ly *= 0.80;
          lx *= 0.91;
        } else if (sa > 0.24) {
          // Sharp tapering dorsal ridge + twin paraspinal osteoderm rows
          const t = (sa - 0.24) / 0.76;
          lx *= 1 - 0.44 * t * t;
          ly += (r.ridge ?? 0.06) * t * t * 1.45;
        } else {
          // Concave ribcage flanks & muscular lateral ridge
          lx *= 0.95;
        }
        // Genuine 3D vertex-displaced osteoderm armor relief along back & flanks
        if (r.scaleDisp && r.scaleDisp > 0) {
          const phase = (i % 2) * Math.PI;
          const osteo = Math.pow(Math.max(0, Math.cos(a * 8 + phase)), 2) * Math.max(0, sa + 0.35);
          const ribWave = Math.sin(vCoord * Math.PI * 18) * (1 - Math.abs(sa)) * 0.45;
          const disp = (osteo * 0.85 + ribWave * 0.35) * r.scaleDisp;
          lx += ca * disp;
          ly += sa * disp;
        }
      } else if (prof === 'quadTorso') {
        if (sa < 0) {
          const t = -sa;
          lx *= 1 - 0.26 * t * t;
          ly *= 1.06;
        } else if (sa > 0.4) {
          const t = (sa - 0.4) / 0.6;
          lx *= 1 - 0.22 * t;
          ly += (r.ridge ?? 0.012) * t * t;
        }
      } else if (prof === 'limbMuscle') {
        const taut = 1 + 0.045 * Math.cos(a * 3);
        lx *= taut;
        ly *= 1 - 0.025 * Math.cos(a * 2);
      }

      if (r.ridge && prof === 'ellipse' && sa > 0.35) {
        const t = (sa - 0.35) / 0.65;
        ly += r.ridge * t * t;
        lx *= 1 - 0.28 * t;
      }
      if (r.bellyFlat && sa < 0) {
        ly *= 1 - r.bellyFlat * Math.abs(sa);
      }

      positions.push(
        r.p[0] + _right.x * lx + _up.x * ly,
        r.p[1] + _right.y * lx + _up.y * ly,
        r.p[2] + _right.z * lx + _up.z * ly
      );
      uvs.push(uCoord, vCoord);
      pushWeights(r.w);
    }
  }

  for (let i = 0; i < nR - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a0 = i * cols + j;
      const a1 = a0 + 1;
      const b0 = (i + 1) * cols + j;
      const b1 = b0 + 1;
      indices.push(a0, a1, b1);
      indices.push(a0, b1, b0);
    }
  }

  if (capStart) {
    const centerIdx = positions.length / 3;
    const r0 = rings[0];
    positions.push(r0.p[0], r0.p[1], r0.p[2]);
    uvs.push(0.5, 0);
    pushWeights(r0.w);
    for (let j = 0; j < radialSegs; j++) indices.push(centerIdx, j + 1, j);
  }

  if (capEnd) {
    const centerIdx = positions.length / 3;
    const rLast = rings[nR - 1];
    const base = (nR - 1) * cols;
    positions.push(rLast.p[0], rLast.p[1], rLast.p[2]);
    uvs.push(0.5, 1);
    pushWeights(rLast.w);
    for (let j = 0; j < radialSegs; j++) indices.push(centerIdx, base + j, base + j + 1);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function makeSkinnedLimb(
  pts: { p: [number, number, number]; rx: number; ry: number; b0: number; b1?: number; blend?: number }[],
  radialSegs = 16,
  refRight: [number, number, number] = [1, 0, 0],
  profile: CrossProfile = 'limbMuscle'
): THREE.BufferGeometry {
  const rings: LoftRing[] = pts.map((pt) => ({
    p: pt.p,
    rx: pt.rx,
    ry: pt.ry,
    profile,
    w: pt.b1 !== undefined ? [[pt.b0, 1 - (pt.blend ?? 0.5)], [pt.b1, pt.blend ?? 0.5]] : [[pt.b0, 1]],
  }));
  return buildSculptedLoft(rings, radialSegs, refRight, true, true);
}

// ============================================================================
// Multi-Shell Volumetric 3D Fur Builder (Skinned + Static Head/Ear Shells!)
// Creates concentric normal-extruded alpha-tested fur layers with root-to-tip AO
// ============================================================================

export interface FurShellPack {
  materials: THREE.MeshPhysicalMaterial[];
  syncFromBase: (baseMat: THREE.MeshPhysicalMaterial) => void;
}

export function createShellFurForSkinned(
  baseGeom: THREE.BufferGeometry,
  skeleton: THREE.Skeleton,
  parent: THREE.Object3D,
  shellAlphaTex: THREE.Texture,
  furLength: number,
  layers = 4
): FurShellPack {
  const materials: THREE.MeshPhysicalMaterial[] = [];
  const basePos = baseGeom.attributes.position;
  const baseNorm = baseGeom.attributes.normal;

  for (let l = 1; l <= layers; l++) {
    const t = l / layers;
    const g = baseGeom.clone();
    const pos = g.attributes.position;
    const off = furLength * t;
    const droop = furLength * 0.34 * t * t;

    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(
        i,
        basePos.getX(i) + baseNorm.getX(i) * off,
        basePos.getY(i) + baseNorm.getY(i) * off - droop,
        basePos.getZ(i) + baseNorm.getZ(i) * off
      );
    }
    pos.needsUpdate = true;

    // Root-to-tip ambient occlusion brightening + progressive follicle length fade
    const shade = 0.72 + t * 0.34;
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(shade, shade, shade),
      alphaMap: shellAlphaTex,
      alphaTest: 0.22 + t * 0.56,
      roughness: 0.84,
      metalness: 0.01,
      sheen: 0.65,
      sheenColor: new THREE.Color('#fff4e8'),
      side: THREE.DoubleSide,
    });
    materials.push(mat);

    const sm = new THREE.SkinnedMesh(g, mat);
    sm.castShadow = false;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    sm.bind(skeleton);
    parent.add(sm);
  }

  return {
    materials,
    syncFromBase: (baseMat: THREE.MeshPhysicalMaterial) => {
      materials.forEach((m, idx) => {
        const t = (idx + 1) / layers;
        const shade = 0.72 + t * 0.34;
        m.map = baseMat.map;
        m.normalMap = baseMat.normalMap;
        m.color.setRGB(shade, shade, shade);
        m.roughness = Math.min(0.95, baseMat.roughness + 0.08);
        m.needsUpdate = true;
      });
    },
  };
}

export function createStaticShellFur(
  baseGeom: THREE.BufferGeometry,
  parent: THREE.Object3D,
  shellAlphaTex: THREE.Texture,
  furLength: number,
  layers = 3
): { meshes: THREE.Mesh[]; materials: THREE.MeshPhysicalMaterial[]; rebuildFromBase: () => void; syncFromBase: (baseMat: THREE.MeshPhysicalMaterial) => void } {
  const meshes: THREE.Mesh[] = [];
  const materials: THREE.MeshPhysicalMaterial[] = [];

  for (let l = 1; l <= layers; l++) {
    const t = l / layers;
    const g = baseGeom.clone();
    const shade = 0.75 + t * 0.30;
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(shade, shade, shade),
      alphaMap: shellAlphaTex,
      alphaTest: 0.26 + t * 0.52,
      roughness: 0.85,
      metalness: 0.01,
      sheen: 0.6,
      sheenColor: new THREE.Color('#fff4e8'),
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(g, mat);
    m.castShadow = false;
    m.receiveShadow = true;
    parent.add(m);
    meshes.push(m);
    materials.push(mat);
  }

  const rebuildFromBase = () => {
    const basePos = baseGeom.attributes.position;
    const baseNorm = baseGeom.attributes.normal;
    meshes.forEach((m, idx) => {
      const t = (idx + 1) / layers;
      const off = furLength * t;
      const droop = furLength * 0.28 * t * t;
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        pos.setXYZ(
          i,
          basePos.getX(i) + baseNorm.getX(i) * off,
          basePos.getY(i) + baseNorm.getY(i) * off - droop,
          basePos.getZ(i) + baseNorm.getZ(i) * off
        );
      }
      pos.needsUpdate = true;
      m.geometry.computeVertexNormals();
    });
  };
  rebuildFromBase();

  return {
    meshes,
    materials,
    rebuildFromBase,
    syncFromBase: (baseMat: THREE.MeshPhysicalMaterial) => {
      materials.forEach((m, idx) => {
        const t = (idx + 1) / layers;
        const shade = 0.75 + t * 0.30;
        m.map = baseMat.map;
        m.normalMap = baseMat.normalMap;
        m.color.setRGB(shade, shade, shade);
        m.needsUpdate = true;
      });
    },
  };
}

// ============================================================================
// Rings from crown to menton. Columns are half breadth, anterior and posterior extents in mm.
// A uniform polar grid preserves the UVs used by procedural skin and landmark recipes.
const skull = [
  [0,0,0], [13,16,-24], [25,33,-42], [37,50,-59], [48,65,-73],
  [58,77,-86], [66,86,-96], [72,93,-103], [75,97,-105], [76,96,-102],
  [76,97,-91], [74,97,-79], [71,96,-61], [67,95,-40], [62,94,-19],
  [56,94,3], [47,95,21], [37,94,39], [26,91,53], [14,83,65], [0,75,75],
];

export function createSculptedHumanHead(skinMat: THREE.Material) {
  const cols = 200, rows = 140;
  const geo = new THREE.PlaneGeometry(1, 1, cols, rows);
  const pos = geo.attributes.position;
  const arr = pos.array as Float32Array;
  const shade = new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
  geo.setAttribute('color',shade);
  const smooth = THREE.MathUtils.smoothstep;
  const ring = (row: number, axis: number) => {
    const r = row * (skull.length-1) / rows;
    const i = Math.floor(r), t = r-i;
    const at = (j: number) => skull[Math.max(0, Math.min(skull.length-1, i+j))][axis];
    const a = at(-1), b = at(0), c = at(1), d = at(2);
    return b + .5*t*(c-a + t*(2*a-5*b+4*c-d + t*(3*(b-c)+d-a)));
  };

  function applyMorphs(m: FaceMorphs, portrait?: Portrait) {
    let a = 0, v = 0;
    const g = (cx:number, cy:number, sx:number, sy:number) => gauss(a-cx,sx)*gauss(v-cy,sy);
    const width = 1 + .135*m.faceWidth;
    const height = 1 + .10*m.faceLength;
    const nose = 1 + .44*m.noseWidth;
    const tip = -.14 - .018*m.noseSize;
    const lip = [0,0,0];
    const mouth = .205*(1+.34*m.lipWidth);
    for (let row=0; row<=rows; row++) {
      v = Math.cos(Math.PI*row/rows);
      const radius = Math.sin(Math.PI*row/rows);
      const jaw = gauss(v+.53,.29), chin = smooth(-v,.55,.98);
      const w = ring(row,0)*width*(1 + .12*m.jawWidth*jaw + .26*m.chinWidth*chin +
        .08*m.templeWidth*gauss(v-.36,.24));
      const front = ring(row,1) + 11*m.chinDepth*chin;
      const rear = ring(row,2) + 11*m.chinDepth*chin;
      const baseY = v*(v>0 ? 123 : 104*height) - chin*9*m.chinLength;
      for (let col=0; col<=cols; col++) {
        const angle = 2*Math.PI*(col/cols-.5);
        const s = Math.sin(angle), c = Math.cos(angle);
        const u = s*radius;
        a = Math.abs(u);
        const mask = smooth(c,0,.55)*smooth(radius,0,.18);
        const lift = smooth(-v,.12,.85)*(1-chin);
        let x = w*s*(1+.09*c*c);
        let y = baseY + lift*(1-c)*(10-6*m.jawAngle) + 8*chin*radius*(1-c);
        let z = .5*(front+rear+(front-rear)*c);
        const index = row*(cols+1)+col;
        let ao = 1-.34*smooth(-v,.57,.98)*(1-.65*c)-.13*smooth(v,.48,.82);
        if (mask>0) {
          const eye = a-.34;
          const orbit = g(.34,.12,.205,.126);
          const cheek = g(.51,-.045,.242,.165);
          const hollow = g(.53,-.32,.28,.23);
          x += mask*(Math.sign(u)*((3+4*m.cheekbones)*cheek + 4*m.cheekVolume*hollow)
            + 6*m.eyeSpacing*Math.sin(u*4.6)*gauss(v-.12,.23));
          y += mask*(6*m.mouthHeight*g(0,-.415,.42,.16) - 9*m.noseSize*g(0,tip,.24,.16));
          // Orbital rim, canthi, tarsal fold and the soft pad below the lower lid.
          const dy = v-.12-eye*m.eyeSlant*.16;
          const lid = gauss(eye,.155+.024*m.eyeWidth);
          let relief = -(6+4*m.eyeDepth)*orbit + (5+5*m.browRidge)*g(.325,.27+.061*m.browHeight,.24,.08);
          relief += lid*(2.5*gauss(dy-.048,.038)+1.7*gauss(dy+.054,.035)
            -(1.2+m.lidFold)*gauss(dy-.09,.022));
          relief += (4+4*m.cheekbones)*cheek + (5*m.cheekVolume-2)*hollow;
          // Nasal dorsum, tip, columella, alae and nostril recesses.
          const ala = .124*nose;
          relief += (12+7*m.noseBridge)*g(0,.015,.082,.194) + 5*m.noseCurve*g(0,.005,.079,.076);
          relief += (16+7*m.noseTip)*g(0,tip,.15,.096) + 5*g(0,tip-.066,.043,.061);
          relief += 9.6*g(ala,tip-.042,.073*nose,.068) - 4*g(.077*nose,tip-.064,.039*nose,.036);
          relief -= 2.9*g(ala+.056,tip-.055,.042,.069);
          // A pair of soft rolls share the skin boundary and close at the commissures.
          lipProfile(a,m,lip);
          const seam = v-lip[0];
          const span = 1-smooth(a/mouth,.62,1.065);
          const h = seam>0 ? lip[1] : lip[2];
          relief += (4.6+3*m.lipDepth)*g(0,-.398,.35,.2)-1.4*g(0,-.31,.039,.058);
          relief += 1.1*g(.05,-.31,.022,.06);
          relief += span*((4.7+2*m.lipDepth)*gauss(Math.abs(seam)-.44*h,.013+.5*h)-3.3*gauss(seam,.015));
          relief += 4.5*g(0,-.736,.32,.16)-1.8*g(0,-.55,.19,.042)-2.6*g(mouth,lip[0],.044,.046);
          relief -= 2.6*g(.21-.53*(v+.22),-.335,.04,.143);
          ao -= mask*(.31*orbit+.16*g(.35,.175,.19,.056)+.13*g(0,-.545,.25,.065)
            +.28*g(0,tip-.077,.2,.041)+.10*g(ala+.062,tip-.055,.04,.083)
            +.15*g(.21-.53*(v+.22),-.335,.052,.143)+.08*g(.7,.29,.24,.3));
          z += mask*relief;
        }
        shade.setXYZ(index, .23+.77*ao, ao, .04+.96*ao);
        const i = 3*index;
        arr[i] = x*.001;
        arr[i+1] = y*.001;
        arr[i+2] = z*.001;
      }
    }
    const field = portrait && fit(portrait,m,arr,cols,rows);
    shade.needsUpdate = pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return field;
  }

  // Build the exposed cornea and both lid margins directly on the fitted surface.
  function placeEye(eye: THREE.Mesh, side: number, m: FaceMorphs) {
    const eyeGeo = eye.geometry;
    const { position, uv, color } = eyeGeo.attributes;
    const opening = 1+.36*m.eyeSize;
    const half = .164+.031*m.eyeWidth;
    for (let i=0;i<uv.count;i++) {
      const t = i%41/20-1, row = Math.floor(i/41);
      const edge = Math.pow(Math.max(0,1-t*t),.73);
      const f = Math.max(0, Math.min(1,(row-2)/10));
      const u = side*.34+t*half;
      const dy = edge*opening*(.042-.075*f)*(1-.20*side*t);
      const rim = row<2 ? 2-row : Math.min(0,12-row);
      const v = .12+(m.eyeSlant*.025+.006)*side*t + dy + rim*.014*edge;
      const [x,y,z] = surface(arr,cols,rows,u,v);
      position.setXYZ(i,x,y,z+.00028+edge*(.0014+.0021*4*f*(1-f)-.00076*Math.abs(rim)));
      uv.setXY(i,.5+t*half*3.25-.17*m.gazeX,.5+dy*4.1-.012-.1*m.gazeY);
      const shade = rim ? .7 : (.2+.34*smooth(f,0,.62))*(.4+.6*edge);
      color.setXYZ(i,shade,shade*.91,shade*.84);
    }
    position.needsUpdate = uv.needsUpdate = color.needsUpdate = true;
    eyeGeo.computeVertexNormals();
    eyeGeo.computeBoundingSphere();
  }

  applyMorphs(DEFAULT_FACE_MORPHS);
  const mesh = new THREE.Mesh(geo,skinMat);
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, applyMorphs, placeEye };
}

// Sculpted Anatomical Human Outer Ear (Helix rim, concha hollow, soft earlobe)
export function createSculptedHumanEar(side: number, skinMat: THREE.Material): THREE.Mesh {
  const geo = new THREE.SphereGeometry(1,56,44);
  const p = geo.attributes.position;
  const tone = new THREE.BufferAttribute(new Float32Array(p.count*3),3);
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i)*side, y=p.getY(i), z=p.getZ(i);
    const r = Math.hypot(y,z);
    const rim = gauss(r-.868,.115);
    const fold = gauss(z+.33-.56*y*y,.106)*gauss(y-.05,.65);
    const fork = gauss(z-.94*y+.44,.10)*gauss(y-.38,.25);
    const bowl = gauss(z-.01,.42)*gauss(y+.07,.36);
    const canal = gauss(z-.23,.21)*gauss(y+.11,.19);
    const tragus = gauss(z-.57,.18)*gauss(y+.12,.23);
    const front = THREE.MathUtils.smoothstep(x,0,.33);
    const outer = x*7 + front*(4.8*rim+4.6*fold+3.2*fork-2.8*bowl-2.2*canal+5.6*tragus);
    p.setXYZ(i,side*outer*.001,.029*y,.017*z*(1+.15*y)-.005*y);
    const shade = 1-front*(.27*bowl+.34*canal+.17*gauss(r-.67,.16));
    tone.setXYZ(i,shade,shade*(.82+.13*rim),shade*.83);
  }
  geo.setAttribute('color',tone);
  geo.computeVertexNormals();
  const ear = new THREE.Mesh(geo,skinMat);
  ear.castShadow = ear.receiveShadow = true;
  return ear;
}

// Sculpted Anatomical Human Hand (Contoured Metacarpal Palm + 5 Naturally Tapered Curled Fingers)
export function buildAnatomicalHand(side: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();

  // Contoured anatomical palm (no Roblox box!)
  const palmGeo = new THREE.SphereGeometry(1, 16, 14);
  const pp = palmGeo.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const ux = pp.getX(i);
    const uy = pp.getY(i);
    const uz = pp.getZ(i);
    let x = ux * 0.016;
    const y = uy * 0.044;
    let z = uz * 0.038;
    // Narrow wrist top, slightly wider knuckle line at bottom
    const wristTaper = 1 - Math.max(0, uy) * 0.24;
    z *= wristTaper;
    // Slight concave palm cup on inner side (-side)
    if (ux * side < 0) x *= 0.76;
    pp.setXYZ(i, x, y, z);
  }
  palmGeo.computeVertexNormals();
  const palm = new THREE.Mesh(palmGeo, mat);
  palm.position.set(0, -0.040, 0.004);
  palm.castShadow = true;
  palm.receiveShadow = true;
  g.add(palm);

  // 4 tapered naturally relaxed curved fingers (index, middle, ring, pinky)
  const fSpecs = [
    { z: 0.025, len: 0.068, r: 0.0072, curl: 0.24 },
    { z: 0.009, len: 0.075, r: 0.0074, curl: 0.28 },
    { z: -0.008, len: 0.070, r: 0.0069, curl: 0.32 },
    { z: -0.024, len: 0.056, r: 0.0060, curl: 0.36 },
  ];
  for (const f of fSpecs) {
    const fGeo = buildRingedHorn(
      [
        [0, -0.076, f.z],
        [-side * 0.006 * f.curl * 4, -0.076 - f.len * 0.45, f.z + 0.002],
        [-side * 0.016 * f.curl * 3.5, -0.076 - f.len * 0.82, f.z + 0.001],
        [-side * 0.024 * f.curl * 3.2, -0.076 - f.len, f.z],
      ],
      f.r,
      f.r * 0.52,
      8,
      8,
      0
    );
    const fm = new THREE.Mesh(fGeo, mat);
    fm.castShadow = true;
    g.add(fm);
  }

  // Sculpted opposable thumb
  const thumbGeo = buildRingedHorn(
    [
      [-side * 0.008, -0.028, 0.028],
      [-side * 0.018, -0.052, 0.046],
      [-side * 0.024, -0.076, 0.054],
      [-side * 0.022, -0.094, 0.052],
    ],
    0.0092,
    0.0056,
    8,
    8,
    0
  );
  const thumb = new THREE.Mesh(thumbGeo, mat);
  thumb.castShadow = true;
  g.add(thumb);

  return g;
}

// ============================================================================
// Alpha-Mapped Curved 3D Hair Ribbon Cards (Game-Engine Multi-Strand Hair!)
// ============================================================================

export interface HairRibbonSpec {
  pts: [number, number, number][];
  width: number;
  tipWidth?: number;
  twist?: number;
}

export function buildHairCardGroup(
  ribbons: HairRibbonSpec[],
  mat: THREE.Material,
  originCenter: [number, number, number] = [0, 0.06, 0]
): THREE.Group {
  const group = new THREE.Group();
  const center = new THREE.Vector3(...originCenter);
  const segs = 12;

  for (const r of ribbons) {
    const curve = new THREE.CatmullRomCurve3(r.pts.map((p) => new THREE.Vector3(...p)));
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const out = _vA.subVectors(pt, center);
      if (out.lengthSq() < 1e-6) out.set(0, 1, 0);
      else out.normalize();

      // Side vector lies tangent to the scalp shell so ribbon hugs the head naturally!
      const side = _vB.crossVectors(tan, out);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      else side.normalize();

      if (r.twist) {
        side.applyAxisAngle(tan, r.twist * t);
      }

      const halfW = THREE.MathUtils.lerp(r.width, r.tipWidth ?? r.width * 0.45, Math.pow(t, 1.15)) * 0.5;
      // Subtle transverse arch across ribbon so it catches specular hair sheen cleanly
      const arch = halfW * 0.22;

      positions.push(
        pt.x - side.x * halfW, pt.y - side.y * halfW, pt.z - side.z * halfW,
        pt.x + out.x * arch, pt.y + out.y * arch, pt.z + out.z * arch,
        pt.x + side.x * halfW, pt.y + side.y * halfW, pt.z + side.z * halfW
      );
      uvs.push(0, 1 - t, 0.5, 1 - t, 1, 1 - t);
    }

    for (let i = 0; i < segs; i++) {
      const a0 = i * 3;
      const b0 = (i + 1) * 3;
      indices.push(a0, a0 + 1, b0 + 1, a0, b0 + 1, b0);
      indices.push(a0 + 1, a0 + 2, b0 + 2, a0 + 1, b0 + 2, b0 + 1);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }

  return group;
}

// Textured Coiled Afro Hair Crown (Sculpted volumetric high-frequency curl surface!)
export function buildAfroHairCrown(mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 44, 34, 0, Math.PI * 2, 0, Math.PI * 0.64);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    // Multi-frequency tight organic curl clusters across the crown & sides
    const coil =
      Math.sin(ux * 34 + uy * 26) * Math.cos(uz * 32 - uy * 22) * 0.0065 +
      Math.sin(ux * 62 - uz * 54) * Math.sin(uy * 58) * 0.0035;
    const rX = 0.112 + coil;
    const rY = 0.128 + coil;
    const rZ = 0.118 + coil;
    pos.setXYZ(i, ux * rX, uy * rY + .102 * Math.max(uz,0)**1.4, uz * rZ);
  }
  geo.computeVertexNormals();
  const crown = new THREE.Mesh(geo, mat);
  crown.position.set(0, 0.088, -0.008);
  crown.rotation.x = -0.05;
  crown.castShadow = true;
  crown.receiveShadow = true;
  g.add(crown);
  return g;
}

// Sculpted Braided Locs / Dreadlocks radiating naturally from crown
export function buildBraidedLocsHair(mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const count = 26;
  for (let i = 0; i < count; i++) {
    const ring = i < 16 ? 0 : 1;
    const idxInRing = ring === 0 ? i : i - 16;
    const nRing = ring === 0 ? 16 : 10;
    // Sweep around sides and back, leaving forehead clean
    const ang = ((idxInRing / (nRing - 1)) - 0.5) * (ring === 0 ? 2.75 : 2.35);
    const sx = Math.sin(ang);
    const cz = -Math.cos(ang);
    const r0 = ring === 0 ? 0.048 : 0.032;
    const rMid = ring === 0 ? 0.106 : 0.122;
    const sway = ((i % 3) - 1) * 0.012;
    const drop = ring === 0 ? -0.095 : -0.155;
    const locGeo = buildRingedHorn(
      [
        [sx * r0, 0.180, cz * r0 + 0.008],
        [sx * rMid, 0.125, cz * rMid - 0.005],
        [sx * (rMid + 0.012) + sway, 0.015, cz * (rMid + 0.01) - 0.012],
        [sx * (rMid + 0.006) - sway * 0.5, drop, cz * (rMid + 0.006) - 0.018],
      ],
      0.0105,
      0.0072,
      8,
      16,
      26 // Tight braided texture ridges along each loc!
    );
    const m = new THREE.Mesh(locGeo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

// ============================================================================
// High-Subdivision Catenary Skinned Dragon Wing Membrane (~1,000+ smooth tris/wing!)
// ============================================================================

interface WingAnchor {
  p: [number, number, number];
  u: number;
  v: number;
  w: [number, number][];
}

export function buildSubdividedWingMembrane(
  side: number,
  anchors: {
    sh: WingAnchor;
    el: WingAnchor;
    wr: WingAnchor;
    f1: WingAnchor;
    f2: WingAnchor;
    f3: WingAnchor;
    f4: WingAnchor;
    flA: WingAnchor;
    flB: WingAnchor;
  }
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const pushBlendWeights = (items: { w: [number, number][]; factor: number }[]) => {
    const accum = new Map<number, number>();
    for (const it of items) {
      if (it.factor <= 1e-5) continue;
      for (const [bIdx, bw] of it.w) {
        accum.set(bIdx, (accum.get(bIdx) ?? 0) + bw * it.factor);
      }
    }
    const sorted = Array.from(accum.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const total = sorted.reduce((s, e) => s + e[1], 0) || 1;
    for (let k = 0; k < 4; k++) {
      if (k < sorted.length) {
        skinIndices.push(sorted[k][0]);
        skinWeights.push(sorted[k][1] / total);
      } else {
        skinIndices.push(0);
        skinWeights.push(0);
      }
    }
  };

  // Adds a smoothly subdivided curved catenary bay (A -> B leading edge, C -> D trailing scalloped edge)
  const addCatenaryBay = (
    A: WingAnchor,
    B: WingAnchor,
    C: WingAnchor,
    D: WingAnchor,
    subU: number,
    subV: number,
    scallopLift: number,
    camberLift: number
  ) => {
    const base = positions.length / 3;
    const cols = subU + 1;

    for (let iv = 0; iv <= subV; iv++) {
      const tv = iv / subV; // 0 = leading/root, 1 = trailing/tip edge
      for (let iu = 0; iu <= subU; iu++) {
        const tu = iu / subU; // 0 = left spar, 1 = right spar

        const wA = (1 - tu) * (1 - tv);
        const wB = tu * (1 - tv);
        const wC = (1 - tu) * tv;
        const wD = tu * tv;

        // Smooth taut catenary scallop curving inward along the trailing edge (tv -> 1)
        const midU = Math.sin(tu * Math.PI);
        const scallop = midU * Math.pow(tv, 1.55) * scallopLift;
        // Subtle aerodynamic dome billow across the middle of the membrane bay
        const camber = midU * Math.sin(tv * Math.PI) * camberLift;

        // Pull trailing scallop gracefully toward the leading midpoint (authentic taut bat/dragon membrane!)
        const leadX = A.p[0] * (1 - tu) + B.p[0] * tu;
        const leadY = A.p[1] * (1 - tu) + B.p[1] * tu;
        const leadZ = A.p[2] * (1 - tu) + B.p[2] * tu;
        const trailX = C.p[0] * (1 - tu) + D.p[0] * tu;
        const trailY = C.p[1] * (1 - tu) + D.p[1] * tu;
        const trailZ = C.p[2] * (1 - tu) + D.p[2] * tu;

        const pull = scallop; // fraction toward leading spar
        const px = THREE.MathUtils.lerp(leadX, trailX, tv * (1 - pull * 0.24));
        const py = THREE.MathUtils.lerp(leadY, trailY, tv * (1 - pull * 0.24)) + camber;
        const pz = THREE.MathUtils.lerp(leadZ, trailZ, tv * (1 - pull * 0.24)) + camber * 0.4;

        positions.push(px, py, pz);
        uvs.push(
          A.u * wA + B.u * wB + C.u * wC + D.u * wD,
          A.v * wA + B.v * wB + C.v * wC + D.v * wD
        );
        pushBlendWeights([
          { w: A.w, factor: wA },
          { w: B.w, factor: wB },
          { w: C.w, factor: wC },
          { w: D.w, factor: wD },
        ]);
      }
    }

    for (let iv = 0; iv < subV; iv++) {
      for (let iu = 0; iu < subU; iu++) {
        const i0 = base + iv * cols + iu;
        const i1 = i0 + 1;
        const i2 = base + (iv + 1) * cols + iu;
        const i3 = i2 + 1;
        if (side > 0) {
          indices.push(i0, i1, i3, i0, i3, i2);
        } else {
          indices.push(i0, i3, i1, i0, i2, i3);
        }
      }
    }
  };

  // 5 rich curved anatomical membrane bays (Plagiopatagium + 3 Interdigital Dactylopatagia + Propatagium)
  // Bay 1: Shoulder-Elbow to FlankA-FlankB
  addCatenaryBay(anchors.sh, anchors.el, anchors.flA, anchors.flB, 8, 8, 0.72, 0.08);
  // Bay 2: Elbow-Wrist to FlankB-Finger4 (broad inner lift bay)
  addCatenaryBay(anchors.el, anchors.wr, anchors.flB, anchors.f4, 10, 10, 0.95, 0.14);
  // Bay 3: Wrist-Wrist (fanned) to Finger4-Finger3
  addCatenaryBay(anchors.wr, anchors.wr, anchors.f4, anchors.f3, 8, 8, 0.82, 0.10);
  // Bay 4: Wrist-Wrist to Finger3-Finger2
  addCatenaryBay(anchors.wr, anchors.wr, anchors.f3, anchors.f2, 8, 8, 0.85, 0.11);
  // Bay 5: Wrist-Wrist to Finger2-Finger1 (outer primary wingtip!)
  addCatenaryBay(anchors.wr, anchors.wr, anchors.f2, anchors.f1, 8, 8, 0.78, 0.09);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// ============================================================================
// Sharp Sculpted Detail Primitives (Ringed Horns, Blade Spines, Sickle Claws)
// ============================================================================

export function buildRingedHorn(
  points: [number, number, number][],
  baseR: number,
  tipR: number,
  radialSegs = 12,
  lenSegs = 22,
  ridgeFreq = 18
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(lenSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cols = radialSegs + 1;

  for (let i = 0; i <= lenSegs; i++) {
    const t = i / lenSegs;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const smoothR = THREE.MathUtils.lerp(baseR, tipR, Math.pow(t, 0.85));
    const ridge = ridgeFreq > 0 ? 1 + (1 - t * 0.7) * 0.13 * Math.sin(t * ridgeFreq * Math.PI) : 1;

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const rx = smoothR * ridge * (ridgeFreq > 0 ? 1 + 0.08 * Math.cos(a * 4) : 1);
      const ry = smoothR * ridge * (ridgeFreq > 0 ? 0.86 : 1);
      const ca = Math.cos(a) * rx;
      const sa = Math.sin(a) * ry;
      positions.push(
        pt.x + N.x * ca + B.x * sa,
        pt.y + N.y * ca + B.y * sa,
        pt.z + N.z * ca + B.z * sa
      );
      uvs.push(j / radialSegs, t);
    }
  }

  for (let i = 0; i < lenSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a0 = i * cols + j;
      const a1 = a0 + 1;
      const b0 = (i + 1) * cols + j;
      const b1 = b0 + 1;
      indices.push(a0, b0, b1);
      indices.push(a0, b1, a1);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function buildBladeSpine(height: number, baseLen: number, thickness: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-baseLen * 0.5, 0);
  s.quadraticCurveTo(-baseLen * 0.15, height * 0.55, -baseLen * 0.45, height);
  s.quadraticCurveTo(baseLen * 0.15, height * 0.65, baseLen * 0.5, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.6,
    bevelSize: thickness * 0.45,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateY(Math.PI / 2);
  return geo;
}

export function buildTalonClaw(length: number, radius: number): THREE.BufferGeometry {
  return buildRingedHorn(
    [
      [0, 0, 0],
      [0, 0.015 * length, 0.45 * length],
      [0, -0.14 * length, 0.85 * length],
      [0, -0.34 * length, 1.0 * length],
    ],
    radius,
    radius * 0.06,
    8,
    10,
    4
  );
}

// Curved concave sculpted animal ear (NOT a solid cone!)
export function buildSculptedEar(height: number, width: number, curveBack = 0.12): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 12, 14);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    const y = p.getY(i);
    const ny = (y + height * 0.5) / height;
    const nx = x / (width * 0.5);
    const taper = Math.pow(1 - ny, 0.72) * (0.35 + 0.65 * Math.sin(Math.min(1, ny * 1.45) * Math.PI * 0.5));
    x *= taper;
    const cup = (nx * nx - 0.65) * width * 0.34 * (1 - ny * 0.65);
    const sweep = -ny * ny * height * curveBack;
    p.setXYZ(i, x, y + height * 0.5, cup + sweep);
  }
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// High-Res Sculpted Elder Dragon Cranium + Curved Fangs (ZERO Boxes/Cones!)
// ============================================================================

export function createSculptedDragonHead(
  scaleMat: THREE.Material,
  hornMat: THREE.Material,
  jawMat: THREE.Material
) {
  const upperGroup = new THREE.Group();
  const jawGroup = new THREE.Group();

  // Fierce crocodilian/elder-dragon upper cranium & tapering snout with osteoderm ridges
  const skullRings: LoftRing[] = [
    { p: [0, 0.03, -0.18], rx: 0.23, ry: 0.165, w: [[0, 1]], profile: 'dragonArmor', ridge: 0.055, scaleDisp: 0.012 },
    { p: [0, 0.055, 0.02], rx: 0.26, ry: 0.185, w: [[0, 1]], profile: 'dragonArmor', ridge: 0.075, scaleDisp: 0.014 },
    { p: [0, 0.045, 0.22], rx: 0.195, ry: 0.145, w: [[0, 1]], profile: 'dragonArmor', ridge: 0.065, scaleDisp: 0.011 },
    { p: [0, 0.028, 0.42], rx: 0.145, ry: 0.112, w: [[0, 1]], profile: 'dragonArmor', ridge: 0.052, scaleDisp: 0.009 },
    { p: [0, 0.020, 0.62], rx: 0.115, ry: 0.090, w: [[0, 1]], profile: 'dragonArmor', ridge: 0.046, scaleDisp: 0.008 },
    { p: [0, 0.016, 0.78], rx: 0.088, ry: 0.072, w: [[0, 1]], profile: 'dragonArmor', ridge: 0.032, scaleDisp: 0.006 },
    { p: [0, 0.004, 0.90], rx: 0.048, ry: 0.044, w: [[0, 1]], profile: 'dragonArmor', ridge: 0.015 },
  ];
  const skullGeo = buildSculptedLoft(skullRings, 24, [1, 0, 0], true, true);
  const sp = skullGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    let x = sp.getX(i);
    let y = sp.getY(i);
    const z = sp.getZ(i);
    // Flat serrated upper gumline
    if (y < -0.02 && z > 0.12) y = -0.02 + (y + 0.02) * 0.22;
    // Deep orbital sockets at |x| ~ 0.17, z ~ 0.21
    const sock = gauss(Math.abs(x) - 0.18, 0.07) * gauss(z - 0.21, 0.11) * gauss(y - 0.05, 0.08);
    x -= Math.sign(x) * 0.052 * sock;
    // Sculpted flared nostril bosses built seamlessly into the snout (zero boxes!)
    const flare = gauss(Math.abs(x) - 0.072, 0.045) * gauss(z - 0.74, 0.075) * gauss(y - 0.045, 0.042);
    x += Math.sign(x) * 0.028 * flare;
    y += 0.024 * flare;
    // Subtle temporal fenestra hollow behind the eye
    const temp = gauss(Math.abs(x) - 0.22, 0.06) * gauss(z + 0.02, 0.09) * gauss(y - 0.06, 0.06);
    x -= Math.sign(x) * 0.022 * temp;
    sp.setXYZ(i, x, y, z);
  }
  skullGeo.computeVertexNormals();
  const skullMesh = new THREE.Mesh(skullGeo, scaleMat);
  skullMesh.castShadow = true;
  skullMesh.receiveShadow = true;
  upperGroup.add(skullMesh);

  // Swept nasal horn & snout ridge blades
  const nasalHorn = new THREE.Mesh(buildBladeSpine(0.15, 0.18, 0.020), hornMat);
  nasalHorn.position.set(0, 0.072, 0.76);
  nasalHorn.rotation.x = 0.26;
  upperGroup.add(nasalHorn);

  const midRidge = new THREE.Mesh(buildBladeSpine(0.085, 0.20, 0.018), hornMat);
  midRidge.position.set(0, 0.11, 0.44);
  upperGroup.add(midRidge);

  for (const side of [-1, 1]) {
    // Sculpted overhanging supraorbital brow shield
    const brow = new THREE.Mesh(
      buildRingedHorn(
        [
          [side * 0.10, 0.125, 0.36],
          [side * 0.18, 0.162, 0.19],
          [side * 0.245, 0.175, -0.04],
          [side * 0.29, 0.165, -0.24],
        ],
        0.042,
        0.008,
        10,
        14,
        10
      ),
      hornMat
    );
    brow.castShadow = true;
    upperGroup.add(brow);

    // Armored lower orbital rim cradling the glowing reptilian eye
    const lowerRim = new THREE.Mesh(
      buildRingedHorn(
        [
          [side * 0.12, 0.04, 0.34],
          [side * 0.175, 0.025, 0.21],
          [side * 0.21, 0.045, 0.08],
        ],
        0.022,
        0.012,
        7,
        8,
        0
      ),
      scaleMat
    );
    upperGroup.add(lowerRim);

    // Swept cheekbone jugal spikes
    for (let k = 0; k < 3; k++) {
      const spk = new THREE.Mesh(
        buildRingedHorn(
          [
            [side * (0.20 + k * 0.01), -0.01 - k * 0.025, 0.04 - k * 0.07],
            [side * (0.28 + k * 0.02), -0.02 - k * 0.02, -0.15 - k * 0.08],
            [side * (0.33 + k * 0.02), -0.01 - k * 0.01, -0.34 - k * 0.09],
          ],
          0.028 - k * 0.004,
          0.004,
          8,
          10,
          6
        ),
        hornMat
      );
      upperGroup.add(spk);
    }

    // 6 curved recurved reptilian fangs per side (true curved teeth, zero flat cones!)
    for (let f = 0; f < 6; f++) {
      const fLen = f === 1 ? 0.12 : 0.082 - f * 0.006;
      const fz = 0.22 + f * 0.115;
      const fx = side * (0.125 - f * 0.0145);
      const fang = new THREE.Mesh(
        buildRingedHorn(
          [
            [fx, -0.018, fz],
            [fx * 0.96, -0.018 - fLen * 0.55, fz - 0.006],
            [fx * 0.92, -0.018 - fLen, fz - 0.022],
          ],
          0.0135,
          0.0022,
          7,
          6,
          0
        ),
        hornMat
      );
      upperGroup.add(fang);
    }
  }

  // Sculpted angular lower jaw + curved lower fangs + sculpted curved tongue
  const jawRings: LoftRing[] = [
    { p: [0, -0.022, -0.02], rx: 0.175, ry: 0.076, w: [[0, 1]], profile: 'dragonArmor', scaleDisp: 0.009 },
    { p: [0, -0.032, 0.22], rx: 0.138, ry: 0.068, w: [[0, 1]], profile: 'dragonArmor', scaleDisp: 0.008 },
    { p: [0, -0.028, 0.48], rx: 0.098, ry: 0.056, w: [[0, 1]], profile: 'dragonArmor', scaleDisp: 0.006 },
    { p: [0, -0.010, 0.72], rx: 0.054, ry: 0.042, w: [[0, 1]], profile: 'dragonArmor' },
  ];
  const jawGeo = buildSculptedLoft(jawRings, 18, [1, 0, 0], true, true);
  const jawMesh = new THREE.Mesh(jawGeo, scaleMat);
  jawMesh.castShadow = true;
  jawGroup.add(jawMesh);

  const chinSpike = new THREE.Mesh(buildBladeSpine(0.12, 0.16, 0.02), hornMat);
  chinSpike.rotation.x = Math.PI - 0.35;
  chinSpike.position.set(0, -0.055, 0.58);
  jawGroup.add(chinSpike);

  // Sculpted tapered curved tongue (replaces crude BoxGeometry tongue!)
  const tongueGeo = buildRingedHorn(
    [
      [0, 0.008, 0.08],
      [0, 0.022, 0.28],
      [0, 0.016, 0.48],
      [0, 0.006, 0.62],
    ],
    0.036,
    0.006,
    8,
    10,
    0
  );
  tongueGeo.scale(1.25, 0.42, 1);
  jawGroup.add(new THREE.Mesh(tongueGeo, jawMat));

  for (const side of [-1, 1]) {
    for (let f = 0; f < 5; f++) {
      const fz = 0.18 + f * 0.115;
      const fx = side * (0.106 - f * 0.014);
      const lFang = new THREE.Mesh(
        buildRingedHorn(
          [
            [fx, 0.005, fz],
            [fx * 0.96, 0.045, fz - 0.005],
            [fx * 0.93, 0.072, fz - 0.015],
          ],
          0.0105,
          0.002,
          6,
          5,
          0
        ),
        hornMat
      );
      jawGroup.add(lFang);
    }
  }

  return { upperGroup, jawGroup };
}

// ============================================================================
// High-Res Sculpted Seamless Feline & Canine Heads (Ready for Volumetric Shell Fur!)
// ============================================================================

export function createSculptedBeastHead(
  kind: 'cat' | 'dog',
  furMat: THREE.Material,
  noseMat: THREE.Material
) {
  const geo = new THREE.SphereGeometry(1, 44, 34);
  geo.rotateY(-Math.PI / 2);
  const posAttr = geo.attributes.position;
  const baseUnit = new Float32Array(posAttr.array.length);
  baseUnit.set(posAttr.array as Float32Array);

  const isCat = kind === 'cat';

  const applyMorphs = (snoutLen: number, cheekWidth: number) => {
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < posAttr.count; i++) {
      const ux = baseUnit[i * 3];
      const uy = baseUnit[i * 3 + 1];
      const uz = baseUnit[i * 3 + 2];

      let x = ux * (isCat ? 0.088 : 0.108);
      let y = uy * (isCat ? 0.078 : 0.098);
      let z = uz * (isCat ? 0.086 : 0.114);

      const cheekMask = gauss(Math.abs(ux) - 0.72, 0.28) * gauss(uy + 0.12, 0.32) * gauss(uz - 0.15, 0.45);
      x += Math.sign(ux) * (isCat ? 0.022 : 0.019) * (1 + cheekWidth * 0.65) * cheekMask;

      if (uz > 0.1) {
        const front = THREE.MathUtils.smoothstep(uz, 0.1, 0.55);

        const eyeL = gauss(ux - (isCat ? 0.44 : 0.4), 0.18) * gauss(uy - 0.15, 0.15);
        const eyeR = gauss(ux + (isCat ? 0.44 : 0.4), 0.18) * gauss(uy - 0.15, 0.15);
        z -= (isCat ? 0.015 : 0.017) * (eyeL + eyeR) * front;

        const brow = (gauss(ux - 0.38, 0.2) + gauss(ux + 0.38, 0.2)) * gauss(uy - 0.35, 0.12) * front;
        z += (isCat ? 0.011 : 0.015) * brow;
        y += 0.008 * brow;

        const muzzleMask = gauss(ux, isCat ? 0.36 : 0.33) * gauss(uy + 0.22, isCat ? 0.31 : 0.29) * front;
        const muzzleReach = (isCat ? 0.058 : 0.148) * (0.82 + snoutLen * 0.36);
        z += muzzleReach * muzzleMask;
        y -= (isCat ? 0.012 : 0.022) * muzzleMask;
        x *= 1 - (isCat ? 0.22 : 0.30) * muzzleMask;

        const pads = (gauss(ux - 0.15, 0.11) + gauss(ux + 0.15, 0.11)) * gauss(uy + 0.32, 0.13) * front;
        z += (isCat ? 0.015 : 0.017) * pads;
      }

      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  };

  applyMorphs(0.5, 0.0);
  const headMesh = new THREE.Mesh(geo, furMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;

  const noseGeo = new THREE.SphereGeometry(isCat ? 0.0135 : 0.026, 18, 14);
  const np = noseGeo.attributes.position;
  for (let i = 0; i < np.count; i++) {
    let x = np.getX(i);
    let y = np.getY(i);
    let z = np.getZ(i);
    if (y < 0) x *= 0.65;
    y *= 0.78;
    z *= 0.75;
    np.setXYZ(i, x, y, z);
  }
  noseGeo.computeVertexNormals();
  const noseMesh = new THREE.Mesh(noseGeo, noseMat);
  noseMesh.position.set(0, isCat ? -0.014 : -0.018, isCat ? 0.138 : 0.254);

  return { headMesh, headGeo: geo, noseMesh, applyMorphs };
}

// ============================================================================
// Tapered Fur Ruff / Tuft Builder (Used for Mane Accents & Animal Cheek Ruffs)
// ============================================================================

export function buildHairStrandCluster(
  strands: { pts: [number, number, number][]; w: number; tipW?: number }[],
  mat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  for (const s of strands) {
    const geo = buildRingedHorn(s.pts, s.w, s.tipW ?? s.w * 0.16, 7, 10, 0);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    g.add(m);
  }
  return g;
}
