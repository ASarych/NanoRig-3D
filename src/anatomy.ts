import {regionalMuscularity} from './bodyComposition.ts';
import {solveBodyInverse,effectiveBodyParameters,inverseOsteometricTargets,refinePhysicalAxes,recordFinalSkeletalCalibration,type PhysicalAxes,type BodyInverseReceipt} from './bodyInverse.ts';
import {faceMuscleField,faceMuscleSupportPoints} from './faceMuscles.ts';
import {headCartilageFields,buildHeadCartilage} from './headCartilage.ts';
import {headSkinReference,headMembraneFields,headMembraneSkinField,generatedHeadNeckSupport} from './headSkin.ts';
import {cranialCavities,applyCranialCavities,applyMaxillaryAlveolar,mandibularCondyleField,temporalFossaField} from './cranialCavities.ts';
import {hipLandmarks,type HipLandmarks} from './hip.ts';
import {buildPatella,buildHyoid,type PatellaSpec,type HyoidSpec} from './kneeHyoid.ts';
import {ankleTargets,talarEnvelope} from './ankle.ts';
import {wristTargets} from './wrist.ts';
import { footTargets, buildFoot, ankleHeight, footBoneMesh, type FootSpec } from './foot.ts';
import { registerHand, type HandSpec } from './hand.ts';
import { buildCraniovertebral, condyleField, foramenMagnumField, type CraniovertebralSpec } from './upperCervical.ts';
import { buildShoulder, type ShoulderGirdle } from './shoulder.ts';
import { buildSternum,type SternumSpec } from './sternum.ts';
import { buildRibs,ribDemographics,type RibDemographics,type RibSpec } from './ribs.ts';
import {solveStandingSpine,type StandingAlignmentReceipt} from './standingSpine.ts';
import { vertebralChain, type VertebraSpec } from './spine.ts';
import { pelvisAnchors, type PelvisAnchors } from './pelvis.ts';
import { postcranialTargets, postcranialReference, longBoneDimensions, companionLongBones, jointSpan, vectorUnit, move, tibialRegistration, radialRegistration, femurHipWorld, type PostcranialMeasurements, type LongBoneSpec } from './postcranial.ts';
import { mandibleTargets, placeMandible, type MandibleTargets } from './mandible.ts';
import { cranialTargets, cranialResidual, maxillaryLandmarks, type CranialMeasurements } from './cranial.ts';

// Bone-first craniofacial & post-cranial anatomy engine (v18).
// Units: millimetres (mm), Y up, Z forward, X lateral (+X left, -X right).
// Forward dependency pipeline:
//   sexProfile + morphs -> skeletal dimensions -> landmarks -> bone -> muscle -> cartilage -> fat -> skin -> mesh & QA.

export type SexProfile = 'male' | 'female';
export type TissueLayer = 'skin' | 'bone' | 'mandible' | 'cranium' | 'muscle' | 'cartilage' | 'fat';

export const ANATOMY_MORPH_KEYS = [
  'breadth',
  'length',
  'vault',
  'parietal',
  'ridge',
  'asymmetry',
  'jaw',
  'jawSpan',
  'ramus',
  'jawDepth',
  'brow',
  'occiput',
  'temple',
  'age',
  'midface',
  'nose',
  'cheek',
  'adiposity',
  'muscleMass',
  'glutealDevelopment',
  'shoulderDevelopment',
  'armDevelopment',
  'chestDevelopment',
  'backDevelopment',
  'thighDevelopment',
  'calfDevelopment',
  'abdominalDevelopment',
  'glutealAdiposity',
  'femurLength',
  'humerusLength',
  'pelvicBreadth',
  'shoulderBreadthControl',
  'hipBreadthControl',
  'acetabularVersion',
  'acetabularInclination',
  'spineReference',
  'ribAge',
  'ribWeight',
  'costalArchAttachment',
] as const;

export type AnatomyMorphKey = (typeof ANATOMY_MORPH_KEYS)[number];

export interface AnatomyParams {
  sexProfile: SexProfile;
  breadth: number;
  length: number;
  vault: number;
  parietal: number;
  ridge: number;
  asymmetry: number;
  jaw: number;
  jawSpan: number;
  ramus: number;
  jawDepth: number;
  brow: number;
  occiput: number;
  temple: number;
  age: number;
  midface: number;
  nose: number;
  cheek: number;
  adiposity: number;
  muscleMass: number;
  muscleDevelopment:number; // 0..1, measured adult male natural development coordinate (separate normal residual)
  glutealDevelopment:number;
  shoulderDevelopment:number;
  armDevelopment:number;
  chestDevelopment:number;
  backDevelopment:number;
  thighDevelopment:number;
  calfDevelopment:number;
  abdominalDevelopment:number;
  glutealAdiposity:number;
  femurLength:number;
  humerusLength:number;
  pelvicBreadth:number;
  shoulderBreadthControl:number; // conditional width residual if exterior direct profile active
  hipBreadthControl:number;
  acetabularVersion:number;
  acetabularInclination:number;
  spineReference:number;
  ribAge:number;
  ribWeight:number;
  costalArchAttachment:number; // -1 free 8–10, 0 modal 8 joined / 9–10 free, +1 joined 8–10
  chestCircumferenceMm:number; // 0 = source reference
  waistCircumferenceMm:number;
  hipCircumferenceMm:number;
  bodyStatureMm:number; // 0 = conditional prior
  bodyWeightKg:number; // 0 = conditional prior
  bodyAgeYears:number; // 0 = adult source median in inverse mode
  breastVolumeMl:number; // 0 = source-conditioned adult profile
  breastProjectionMm:number; // 0 = source-conditioned forward projection
  areolaDiameterMm:number; // 0 = source profile
  nippleDiameterMm:number; // 0 = source profile
  nippleProjectionMm:number; // 0 = source profile
  blink: number; // [0, 1]
  jawOpen: number; // [0, 1]
}

export const DEFAULT_ANATOMY_PARAMS: AnatomyParams = {
  sexProfile: 'male',
  breadth: 0,
  length: 0,
  vault: 0,
  parietal: 0,
  ridge: 0,
  asymmetry: 0,
  jaw: 0,
  jawSpan: 0,
  ramus: 0,
  jawDepth: 0,
  brow: 0,
  occiput: 0,
  temple: 0,
  age: 0,
  midface: 0,
  nose: 0,
  cheek: 0,
  adiposity: 0,
  muscleMass: 0,
  muscleDevelopment:0,
  glutealDevelopment:0,
  shoulderDevelopment:0,
  armDevelopment:0,
  chestDevelopment:0,
  backDevelopment:0,
  thighDevelopment:0,
  calfDevelopment:0,
  abdominalDevelopment:0,
  glutealAdiposity:0,
  femurLength:0,
  humerusLength:0,
  pelvicBreadth:0,
  shoulderBreadthControl:0,
  hipBreadthControl:0,
  acetabularVersion:0,
  acetabularInclination:0,
  spineReference:0,
  ribAge:0,
  ribWeight:0,
  costalArchAttachment:0,
  chestCircumferenceMm:0,
  waistCircumferenceMm:0,
  hipCircumferenceMm:0,
  bodyStatureMm:0,
  bodyWeightKg:0,
  bodyAgeYears:0,
  breastVolumeMl:0,
  breastProjectionMm:0,
  areolaDiameterMm:0,
  nippleDiameterMm:0,
  nippleProjectionMm:0,
  blink: 0,
  jawOpen: 0,
};

/** Example adult exterior target. Skeleton/tissues are conditioned
 * automatically from all paired anthropometry and the other controls. */
export const FEMALE_90_60_90_PARAMS:Partial<AnatomyParams>={sexProfile:'female',chestCircumferenceMm:900,waistCircumferenceMm:600,hipCircumferenceMm:900,breastProjectionMm:40,shoulderBreadthControl:-1,hipBreadthControl:1,glutealDevelopment:.75};
export const FEMALE_85_55_93_PARAMS:Partial<AnatomyParams>={sexProfile:'female',chestCircumferenceMm:850,waistCircumferenceMm:550,hipCircumferenceMm:930,breastVolumeMl:310,breastProjectionMm:42,shoulderBreadthControl:-1,hipBreadthControl:1,glutealDevelopment:.72,glutealAdiposity:.25};

export interface SexProfileSpec {
  id: SexProfile;
  label: string;
  statureMm: number;
  headOriginY: number;
  cranialScale: number;
  browStrength: number;
  jawWidthFactor: number;
  chinWidthFactor: number;
  gonialSoftness: number; // Higher = softer/more obtuse mandibular angle
  malarLiftMm: number;
  orbitHeightFactor: number;
  orbitTiltBonus: number;
  noseProjFactor: number;
  noseWidthFactor: number;
  lipFullnessBonus: number;
  neckGracility: number;
  // Post-cranial skeletal dimensions (mm / deg)
  shoulderWidthMm: number;
  thoraxWidthMm: number;
  thoraxDepthMm: number;
  pelvisWidthMm: number;
  pelvisDepthMm: number;
  hipSpacingMm: number;
  qAngleDeg: number;
  limbGracility: number;
}

export const SEX_PROFILES: Record<SexProfile, SexProfileSpec> = {
  male: {
    id: 'male',
    label: 'Мужской скелет',
    statureMm: 1755,
    headOriginY: 1657,
    cranialScale: 1.0,
    browStrength: 1.0,
    jawWidthFactor: 1.0,
    chinWidthFactor: 1.0,
    gonialSoftness: 0.0,
    malarLiftMm: 0.0,
    orbitHeightFactor: 1.0,
    orbitTiltBonus: 0.0,
    noseProjFactor: 1.0,
    noseWidthFactor: 1.0,
    lipFullnessBonus: 0.0,
    neckGracility: 1.0,
    shoulderWidthMm: 415,
    thoraxWidthMm: 312,
    thoraxDepthMm: 225,
    pelvisWidthMm: 278,
    pelvisDepthMm: 192,
    hipSpacingMm: 184,
    qAngleDeg: 11,
    limbGracility: 1.0,
  },
  female: {
    id: 'female',
    label: 'Женский скелет',
    statureMm: 1650,
    headOriginY: 1555,
    cranialScale: 0.925,
    browStrength: 0.08,
    jawWidthFactor: 0.80,
    chinWidthFactor: 0.68,
    gonialSoftness: 0.78,
    malarLiftMm: 5.5,
    orbitHeightFactor: 1.14,
    orbitTiltBonus: 0.045,
    noseProjFactor: 0.82,
    noseWidthFactor: 0.80,
    lipFullnessBonus: 2.6,
    neckGracility: 0.78,
    shoulderWidthMm: 342,
    thoraxWidthMm: 256,
    thoraxDepthMm: 184,
    pelvisWidthMm: 318,
    pelvisDepthMm: 210,
    hipSpacingMm: 212,
    qAngleDeg: 16,
    limbGracility: 0.80,
  },
};

export type Vec3 = [number, number, number];

export interface OrbitSpec {
  separation: number;
  width: number;
  height: number;
  depth: number;
  radius: number;
  z: number;
  y: number; // relative to head origin
  thickness: number;
  tilt: number;
}

export interface SideLandmarks {
  condyle: Vec3;
  condylion: Vec3;
  mentale: Vec3;
  notch: Vec3;
  coronoid: Vec3;
  gonion: Vec3;
  body: Vec3;
  chin: Vec3;
  zygoma: Vec3;
  temple: Vec3;
  mastoid: Vec3;
  upperAlveolar: Vec3;
  mouthCorner: Vec3;
  earCenter: Vec3;
  earRadii: Vec3;
}

export interface BodyJoints {
  pelvis: Vec3;
  sacrum: Vec3;
  lumbar: Vec3;
  thoraxLow: Vec3;
  thoraxMid: Vec3;
  thoraxTop: Vec3;
  neckBase: Vec3;
  headOrigin: Vec3;
  left: {
    clavicleEnd: Vec3;
    shoulder: Vec3;
    elbow: Vec3;
    wrist: Vec3;
    hand: Vec3;
    iliacCrest: Vec3;
    hip: Vec3;
    trochanter: Vec3;
    knee: Vec3;
    ankle: Vec3;
    heel: Vec3;
    toe: Vec3;
  };
  right: {
    clavicleEnd: Vec3;
    shoulder: Vec3;
    elbow: Vec3;
    wrist: Vec3;
    hand: Vec3;
    iliacCrest: Vec3;
    hip: Vec3;
    trochanter: Vec3;
    knee: Vec3;
    ankle: Vec3;
    heel: Vec3;
    toe: Vec3;
  };
}

export interface AnatomyRig {
  params: AnatomyParams;
  profile: SexProfileSpec;
  sx: number;
  sy: number;
  sz: number;
  cranial: CranialMeasurements;
  mandibular: MandibleTargets;
  jawWidthScale: number;
  jawAngleRad: number;
  orbit: OrbitSpec;
  left: SideLandmarks;
  right: SideLandmarks;
  midline: {
    nasion: Vec3;
    basion: Vec3;
    prosthion: Vec3;
    infradentale: Vec3;
    gnathion: Vec3;
    pogonion: Vec3;
    symphysis: Vec3;
    glabella: Vec3;
    noseTip: Vec3;
    subnasale: Vec3;
    upperLip: Vec3;
    lowerLip: Vec3;
    menton: Vec3;
  };
  body: BodyJoints;
  postcranial:PostcranialMeasurements;
  longBones:LongBoneSpec[];
  pairedBones:LongBoneSpec[];
  pelvisAnatomy:PelvisAnchors;
  vertebrae:VertebraSpec[];
  ribDemographics:RibDemographics;
  ribs:RibSpec[];
  sternum:SternumSpec;
  shoulderGirdle:{left:ShoulderGirdle;right:ShoulderGirdle};
  craniovertebral:CraniovertebralSpec;
  hands:{left:HandSpec;right:HandSpec};
  feet:{left:FootSpec;right:FootSpec};
  patellae:{left:PatellaSpec;right:PatellaSpec};
  hyoid:HyoidSpec;
  hips:{left:HipLandmarks;right:HipLandmarks};
  statureReferenceMm:number;
  statureProxyMm:number;
  anthropometryStatureMm:number;
  bodyInverse?:BodyInverseReceipt;
  standingAlignment:StandingAlignmentReceipt;
}

export interface TissueSample {
  bone: number;
  cranium: number;
  mandible: number;
  muscle: number;
  cartilage: number;
  fat: number;
  skin: number;
}

export interface ExtractedMesh {
  positions: Float32Array;
  normals: Float32Array;
  colors: Uint16Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
  bounds: { min: Vec3; max: Vec3 };
}

export interface AnatomyQAReport {
  ok: boolean;
  vertices: number;
  triangles: number;
  components: number;
  boundaryEdges: number;
  nonManifoldEdges: number;
  minGlobeClearanceMm: number;
  bounds: { min: Vec3; max: Vec3 };
  warnings: string[];
}

export function validateAnatomyParams(input: Partial<AnatomyParams> = {}): AnatomyParams {
  const merged: AnatomyParams = { ...DEFAULT_ANATOMY_PARAMS, ...input };
  if (merged.sexProfile !== 'male' && merged.sexProfile !== 'female') {
    throw new Error(`Invalid sexProfile: ${String(merged.sexProfile)}`);
  }
  for (const key of ANATOMY_MORPH_KEYS) {
    const v = merged[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1) {
      throw new Error(`Anatomy morph "${key}" must be finite in [-1, 1], got ${v}`);
    }
  }
  // Direct physical controls: zero selects a measured cohort reference.
  // The numerical control limits are operational geometry bounds, not
  // universal anatomical or clinical limits.
  const direct={chestCircumferenceMm:[500,1500],waistCircumferenceMm:[500,1500],hipCircumferenceMm:[500,1500],bodyStatureMm:[1350,2000],bodyWeightKg:[35,180],bodyAgeYears:[18,83],breastVolumeMl:[148,500],breastProjectionMm:[20,60],areolaDiameterMm:[10,60],nippleDiameterMm:[2,20],nippleProjectionMm:[.1,20]} as const;
  for(const key of Object.keys(direct) as (keyof typeof direct)[]){
    const v=merged[key],[lo,hi]=direct[key];if(typeof v!=='number'||!Number.isFinite(v)||v!==0&&(v<lo||v>hi))throw new Error(`Physical anatomy control "${key}" must be 0 (auto) or in [${lo},${hi}], got ${v}`);
  }
  const areola=merged.areolaDiameterMm||(merged.sexProfile==='female'?40:24.7),nipple=merged.nippleDiameterMm||(merged.sexProfile==='female'?13:5);
  if(nipple>=areola)throw new Error('Physical nipple diameter must be smaller than areola diameter');
  for (const key of ['blink', 'jawOpen','muscleDevelopment'] as const) {
    const v = merged[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) {
      throw new Error(`Anatomy control "${key}" must be finite in [0, 1], got ${v}`);
    }
  }
  return merged;
}

function rotateAroundCondyle(pt: Vec3, pivot: Vec3, angleRad: number): Vec3 {
  if (angleRad === 0) return pt;
  const dy = pt[1] - pivot[1];
  const dz = pt[2] - pivot[2];
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  // Opening jaw pitches chin down (-Y) and slightly back (-Z) around lateral X axis
  return [pt[0], pivot[1] + dy * c - dz * s, pivot[2] + dy * s + dz * c];
}

const rigSolveCache = new Map<string, AnatomyRig>();

export function solveAnatomyRig(input: Partial<AnatomyParams> = {}): AnatomyRig {
  const requested=validateAnatomyParams(input);
  const cacheKey = JSON.stringify(requested);
  const cached = rigSolveCache.get(cacheKey);
  if (cached) return cached;
  const bodyInverse=solveBodyInverse(requested);
  const base=assembleAnatomyRig(requested,bodyInverse,undefined,true);
  if(!bodyInverse){
    if(rigSolveCache.size>24)rigSolveCache.clear();
    rigSolveCache.set(cacheKey,base);
    return base;
  }
  const physicalAxes=refinePhysicalAxes(requested,base,bodyInverse),next=assembleAnatomyRig(requested,bodyInverse,physicalAxes,false);
  recordFinalSkeletalCalibration(next);
  if(rigSolveCache.size>24)rigSolveCache.clear();
  rigSolveCache.set(cacheKey,next);
  return next;
}
function assembleAnatomyRig(requested:AnatomyParams,bodyInverse?:BodyInverseReceipt,physicalAxes?:PhysicalAxes,fastPass=false):AnatomyRig{
  const params=effectiveBodyParameters(requested,bodyInverse);
  const profile = SEX_PROFILES[params.sexProfile];
  const cs = profile.cranialScale;

  // Direct physical control values; conditional craniofacial dimensions come from osteometry.
  const cranial = cranialTargets(params.sexProfile, params);
  const sx = cranial.XCB / 140; // XCB = max cranial breadth; proxy vault has 70 mm half-width.
  const sy = cranial.BBH / 134; // BBH is basion-bregma, not overall vault height.
  const sz = cranial.GOL / 183; // GOL is glabella-occiput, not a pure sagittal extent.
  // DKB = medial span, EKB = outer span. Projection assumes coplanar symmetric rims.
  // OBB (oblique caliper breadth) retained as a distinct target; not silently equated.

  const orbit: OrbitSpec = {
    separation: (cranial.EKB + cranial.DKB) / 2,
    width: (cranial.EKB - cranial.DKB) / 2,
    height: cranial.OBH,
    depth: 38 * sz,
    radius: 12 * cs,
    z: 71.5 * sz,
    y: -17 * sy - 2 * params.vault * cs,
    thickness: 1.65 * cs,
    tilt: 0.07 + 0.035 * params.length + profile.orbitTiltBonus,
  };
  if (
    orbit.separation <= orbit.width ||
    Math.min(orbit.width, orbit.height, orbit.depth) < 2 * orbit.radius
  ) {
    throw new Error('Orbital constraint violated: globe does not fit inside orbit');
  }

  const mandibular = mandibleTargets(params.sexProfile,params);
  const jawWidthScale = mandibular.gonialSpan / 100.19101189376161;
  cranial.BPL += cranialResidual('BPL', params.midface);
  const nasion: Vec3 = [0, -16 * sy, (71 + 1.6 * profile.browStrength) * sz];
  const { basion, prosthion } = maxillaryLandmarks(nasion, cranial, sy, sz);
  const midfaceShiftZ = prosthion[2] - 59.5 * sz;
  const jawAngleRad = params.jawOpen * 0.28; // provisional hinge-only range
  const jawThickness = (1 - 0.14 * profile.gonialSoftness) * cs;
  const pivot: Vec3 = [0,-28 * sy,-8 * sz];
  const top: Vec3 = [0,pivot[1]+7.5*jawThickness,pivot[2]];
  const { place } = placeMandible(mandibular,top,prosthion,pivot,jawAngleRad);
  const ml = mandibular.landmarks;
  const infradentale = place(ml.infradentale);
  const gnathion = place(ml.gnathion);
  const pogonion = place(ml.pogonion);
  const symphysis = place(ml.symphysis);

  const buildSide = (side: -1 | 1): SideLandmarks => {
    const condyle: Vec3 = [side * mandibular.condylarSpan/2,pivot[1],pivot[2]];
    const condylion = place([mandibular.condylarSpan/2,0,0],side);
    const coronoid = place(ml.coronion,side);
    const gonion = place(ml.gonion,side);
    const mentale = place(ml.mentale,side);
    const notch = place(ml.notch,side);
    // Body/chin sweep centers are engineering offsets from measured surface landmarks.
    const body = place([Math.max(4,ml.mentale[0]-3*cs),ml.mentale[1]-6*cs,ml.mentale[2]-5*cs],side);
    const chin = place([12.5*cs*profile.chinWidthFactor,(ml.gnathion[1]+ml.pogonion[1])/2+5*cs,
      (ml.gnathion[2]+ml.pogonion[2])/2-5*cs],side);

    const zygoma: Vec3 = [
      side * (cranial.ZYB / 2 - 8.2 * cs + 4.5 * params.cheek * sx),
      (-32 + profile.malarLiftMm + 2.5 * params.cheek) * sy,
      (48 + 3.5 * params.cheek + 0.35 * midfaceShiftZ / Math.max(sz, 0.5)) * sz,
    ];
    const temple: Vec3 = [side * (58 + 3.5 * params.temple) * sx, 20 * sy, -8 * sz];
    const mastoid: Vec3 = [side * 54 * sx, -42 * sy, -30 * sz];
    const upperAlveolar: Vec3 = [side * 33 * sx, prosthion[1] + 17 * sy, prosthion[2] + 2.5 * sz];
    const mouthCornerBase: Vec3 = [
      side * (24 * (1 + 0.07 * params.jaw + 0.05 * params.midface)) * sx,
      prosthion[1],
      prosthion[2] + 13.5 * sz,
    ];
    const mouthCorner = rotateAroundCondyle(mouthCornerBase, condyle, jawAngleRad * 0.35);

    const earCenter: Vec3 = [
      side * 74 * sx,
      (-22 - 2.5 * params.age) * sy,
      (-7 - 3.5 * params.length) * sz,
    ];
    const earRadii: Vec3 = [
      10.5 * sx,
      30.5 * (1 + 0.07 * params.age) * cs,
      15.5 * (1 + 0.05 * params.age) * cs,
    ];
    return {
      condyle,
      condylion,
      mentale,
      notch,
      coronoid,
      gonion,
      body,
      chin,
      zygoma,
      temple,
      mastoid,
      upperAlveolar,
      mouthCorner,
      earCenter,
      earRadii,
    };
  };

  const left = buildSide(1);
  const right = buildSide(-1);

  const noseProj = (22 * profile.noseProjFactor + 6 * params.nose + 3 * params.midface) * sz;
  const noseLen = (1 + 0.11 * params.nose + 0.04 * params.midface) * sy;
  const glabellaZ = (74 + 4.2 * profile.browStrength + 4.5 * params.brow) * sz;

  const glabella: Vec3 = [0, 0 * sy, glabellaZ];
  const noseTip: Vec3 = [0, (-16 - 37 * noseLen / sy) * sy, 71 * sz + noseProj];
  const subnasale: Vec3 = [0, -60 * sy, 72 * sz + midfaceShiftZ * 0.6];
  const upperLip: Vec3 = [0, prosthion[1] + 7 * sy, prosthion[2] + 17.5 * sz + profile.lipFullnessBonus * cs];
  const lowerLipBase: Vec3 = place(ml.infradentale,1,0);
  // Lip thickness remains a tissue prior; the lower lip follows the lower alveolar landmark.
  lowerLipBase[1] -= 6 * sy;
  lowerLipBase[2] += 12 * sz + profile.lipFullnessBonus * cs;
  const lowerLip = rotateAroundCondyle(lowerLipBase,pivot,jawAngleRad * 0.85);
  const menton = gnathion;

  // Physical long-bone measurements; axial end-to-end extent is distinct from joint centers.
  const postcranial=physicalAxes?inverseOsteometricTargets(params,physicalAxes):postcranialTargets(params.sexProfile,params);
  const reference=postcranialReference(params.sexProfile);
  const long=longBoneDimensions(postcranial,params.sexProfile);
  const hScale=profile.statureMm/1755; // torso/head/foot sizing only, not limb lengths
  const pelvisScale=postcranial.BIB/reference.BIB;
  const pelvisAnatomy=pelvisAnchors(profile.id,postcranial,params.acetabularVersion,params.acetabularInclination,bodyInverse?.pelvisSuperiorHeightMm);
  const hipHalf=pelvisAnatomy.hip[0]; // source H-point, scaled through measured independent pelvic dimensions.
  // The previous pose implied 16/25.5 mm lateral offsets. Preserve that as a pose prior,
  // not the quadriceps Q-angle, which requires ASIS, patella and tibial tuberosity.
  const legacyKneeHalf=Math.max(35,hipHalf-(profile.id==='male'?16:25.5)*pelvisScale);
  // Separate adult skeletal stature reference for source regressions. This
  // is Ruff 2012 European Holocene femur maximum length RMA, not geometry
  // and not a measurement of this generated character's external height.
  const statureReferenceMm=(params.sexProfile==='male'?428.5:435.6)+2.72*postcranial.FML;
  const anthropometryStatureMm=bodyInverse?.predicted.stature??statureReferenceMm;
  const wristT=wristTargets(params.sexProfile,postcranial.RML,reference.RML,anthropometryStatureMm);
  long.radius.wrist={t:wristT};long.radius.distalOffset=wristT.radiusOffset;long.radius.distalDiameters=[wristT.grossWidth,wristT.cut[0][1]];
  const footDimensions=footTargets(params.sexProfile,anthropometryStatureMm,postcranial.FML,postcranial.TML);
  const ankleT=ankleTargets(params.sexProfile,postcranial.TML,reference.TML,footDimensions.talus[1]);
  long.tibia.ankle={t:ankleT};long.tibia.distalOffset=ankleT.medialTip;
  long.tibia.distalDiameters=[ankleT.tibWidth,ankleT.tibDepth];
  const ankleY=ankleHeight(footDimensions,long.tibia.distalOffset);
  // Direct-profile preferred quiet stance: heel centers 170 mm (McIlroy & Maki, 262 adults).
  const heelShift=bodyInverse?buildFoot(params.sexProfile,1,footDimensions,[0,ankleY,-10*hScale]).heel[0]:0,
    ankleHalf=bodyInverse?85-heelShift:legacyKneeHalf*.94,
    kneeHalf=bodyInverse?hipHalf+(ankleHalf-hipHalf)*jointSpan(long.femur)/(jointSpan(long.femur)+jointSpan(long.tibia)+long.femur.distalOffset+long.tibia.proximalOffset+5):legacyKneeHalf;
  // The knee rotation center is inside the distal femoral condyles. The
  // tibial plateau is below the physical femoral surface by a reference gap.
  const femY=Math.sqrt(jointSpan(long.femur)**2-(hipHalf-kneeHalf)**2-(14*hScale)**2);
  const femAxis=vectorUnit([kneeHalf-hipHalf,-femY,14*hScale]);
  const kneeProxy:LongBoneSpec={id:'left.femur',name:'femur',proximal:move([0,0,0],femAxis,-jointSpan(long.femur)),distal:[0,0,0],...long.femur};
  let kneeSpan=jointSpan(long.tibia)+long.femur.distalOffset+long.tibia.proximalOffset+5;
  let kneeY=0,tibiaRegistrationOffset=0;
  for(let i=0;i<8;i++){
    kneeY=ankleY+Math.sqrt(kneeSpan**2-(kneeHalf-ankleHalf)**2-(18*hScale)**2);
    const tibAxis=vectorUnit([ankleHalf-kneeHalf,ankleY-kneeY,-18*hScale]);
    tibiaRegistrationOffset=tibialRegistration(kneeProxy,tibAxis,params.sexProfile,long.tibia.proximalOffset,long.tibia.tibialPlateau!.referenceY).offset;
    kneeSpan=jointSpan(long.tibia)+tibiaRegistrationOffset;
  }
  const pelvisY=kneeY+Math.sqrt(jointSpan(long.femur)**2-(hipHalf-kneeHalf)**2-(14*hScale)**2);

  const pelvicWorld=(p:Vec3,side=1):Vec3=>[side*p[0],pelvisY+p[1],-6*hScale+p[2]];
  const sacrumTop:Vec3=pelvicWorld(pelvisAnatomy.points[177].map((v,i)=>(v+pelvisAnatomy.points[216][i])/2) as Vec3);
  const template=vertebralChain(params.spineReference,sacrumTop,params.sexProfile,undefined,undefined,bodyInverse?.spineAxialScale??1),
    standing=solveStandingSpine(template,pelvicWorld(pelvisAnatomy.points[177]),pelvicWorld(pelvisAnatomy.points[216]),[0,pelvisY,-6*hScale],params.sexProfile,bodyInverse?.predicted.ageYears??40),
    vertebrae=standing.vertebrae;
  // Actual balanced standing joint chain; no carried-over translation of
  // the upper thorax from a recumbent disc wedge construction.
  const vc=(id:string)=>vertebrae.find(v=>v.id===id)!.center;
  const neckBaseY=vc('C7')[1];
  const craniovertebral=buildCraniovertebral(params.sexProfile,vertebrae.find(v=>v.id==='C3')!,basion);
  const headOrigin=craniovertebral.headOrigin;
  const statureProxyMm=profile.statureMm+(headOrigin[1]-profile.headOriginY);
  const ribDemo=ribDemographics(params.sexProfile,params.ribAge,params.ribWeight,anthropometryStatureMm);
  const ribs=buildRibs(vertebrae,ribDemo);
  const sternum=buildSternum(params.sexProfile,ribs);
  const shoulderGirdle={
    left:buildShoulder(params.sexProfile,1,anthropometryStatureMm,sternum,postcranial.HHD,bodyInverse?.predicted.biacromialbreadth,params.shoulderBreadthControl,undefined),
    right:buildShoulder(params.sexProfile,-1,anthropometryStatureMm,sternum,postcranial.HHD,bodyInverse?.predicted.biacromialbreadth,params.shoulderBreadthControl,undefined),
  };
  const buildBodySide=(side:-1|1)=>{
    const g=side===1?shoulderGirdle.left:shoulderGirdle.right;
    const shoulder=g.humeralCenter;
    const elbow=move(shoulder,vectorUnit([side*78,-310,2]),jointSpan(long.humerus));
    const foreAxis=vectorUnit([side*52,-250,22]);
    const humerus:LongBoneSpec={id:side===1?'left.humerus':'right.humerus',name:'humerus',proximal:shoulder,distal:elbow,...long.humerus};
    const radialHead=radialRegistration(humerus,foreAxis,long.radius.proximalOffset).head;
    const wrist=move(radialHead,foreAxis,jointSpan(long.radius));
    return {
      clavicleEnd:g.clavicle.ac,
      shoulder,elbow,wrist,hand:move(wrist,[side*20,-110,8],hScale),
      iliacCrest:pelvicWorld(pelvisAnatomy.crest,side),
      hip:[side*hipHalf,pelvisY,-6*hScale] as Vec3,
      trochanter:[side*(hipHalf+34*hScale),pelvisY-12*hScale,-10*hScale] as Vec3,
      knee:[side*kneeHalf,kneeY,8*hScale] as Vec3,
      ankle:[side*ankleHalf,ankleY,-10*hScale] as Vec3,
      heel:[side*ankleHalf,22*hScale,-46*hScale] as Vec3,
      toe:[side*ankleHalf,16*hScale,150*hScale] as Vec3,
    };
  };
  const body:BodyJoints={
    pelvis:[0,pelvisY,-8*hScale],
    sacrum:pelvicWorld(pelvisAnatomy.sacralBody),
    lumbar:vc('L3'),
    thoraxLow:vc('T12'),
    thoraxMid:vc('T6'),
    thoraxTop:vc('T1'),
    neckBase:vc('C7'),
    headOrigin,
    left:buildBodySide(1),right:buildBodySide(-1),
  };
  const longBones:LongBoneSpec[]=[];
  for(const side of ['left','right'] as const){
    const j=body[side];
    longBones.push(
      {id:side+'.femur',name:'femur',proximal:j.hip,distal:j.knee,...long.femur,knee:{...long.femur.knee!,side:side==='left'?1:-1}},
      {id:side+'.tibia',name:'tibia',proximal:move(j.knee,vectorUnit(j.ankle.map((p,i)=>p-j.knee[i]) as Vec3),tibiaRegistrationOffset),distal:j.ankle,...long.tibia},
      {id:side+'.humerus',name:'humerus',proximal:j.shoulder,distal:j.elbow,...long.humerus},
      {id:side+'.radius',name:'radius',proximal:move(j.wrist,vectorUnit([side==='left'?52:-52,-250,22]),-jointSpan(long.radius)),distal:j.wrist,...long.radius},
    );
  }

  const hipSide=(side:'left'|'right')=>{
    const b=longBones.find(b=>b.id===side+'.femur')!,h=hipLandmarks(b.hip!,jointSpan(b));
    body[side].trochanter=femurHipWorld(b,h.gt);return h;
  };
  const hips={left:hipSide('left'),right:hipSide('right')};
  const pairedBones=companionLongBones(longBones,params.sexProfile);
  const kneeSide=(side:'left'|'right')=>buildPatella(params.sexProfile,side==='left'?1:-1,longBones.find(b=>b.id===side+'.femur')!,longBones.find(b=>b.id===side+'.tibia')!,reference.FEB);
  const patellae={left:kneeSide('left'),right:kneeSide('right')};
  const hyoid=buildHyoid(params.sexProfile,vertebrae.find(v=>v.id==='C3')!);
  const handSide=(side:'left'|'right')=>registerHand(params.sexProfile,side==='left'?1:-1,anthropometryStatureMm,longBones.find(b=>b.id===side+'.radius')!,pairedBones.find(b=>b.id===side+'.ulna')!,params.age);
  const hands={left:handSide('left'),right:handSide('right')};
  body.left.hand=hands.left.registration.mcp[2];body.right.hand=hands.right.registration.mcp[2];
  const feet={left:buildFoot(params.sexProfile,1,footDimensions,body.left.ankle),right:buildFoot(params.sexProfile,-1,footDimensions,body.right.ankle)};
  for(const side of ['left','right'] as const){
    const b=feet[side].bones.find(b=>b.id.endsWith('.talus'))!,m=footBoneMesh(b);
    const key=JSON.stringify([params.sexProfile,footDimensions.talus,footDimensions.tch,footDimensions.external]);
    const surface=talarEnvelope(m.positions,m.indices,body[side].ankle,side==='left'?1:-1,key);
    for(const a of [...longBones,...pairedBones])if(a.id.startsWith(side+'.')&&a.ankle)a.ankle={t:a.ankle.t,surface,origin:body[side].ankle};
    body[side].heel=feet[side].heel;
    body[side].toe=feet[side].tip.reduce((a,b)=>a[2]>b[2]?a:b);
  }

  const rig:AnatomyRig={
    params,
    profile,
    sx,
    sy,
    sz,
    cranial,
    mandibular,
    jawWidthScale,
    jawAngleRad,
    orbit,
    left,
    right,
    midline: { nasion, basion, prosthion, infradentale, gnathion, pogonion, symphysis, glabella, noseTip, subnasale, upperLip, lowerLip, menton },
    body,postcranial,longBones,pairedBones,pelvisAnatomy,vertebrae,statureProxyMm,ribDemographics:ribDemo,ribs,sternum,shoulderGirdle,craniovertebral,statureReferenceMm,anthropometryStatureMm,bodyInverse,standingAlignment:standing.alignment,hands,feet,patellae,hyoid,hips,
  };
  orbit.depth=cranialCavities(rig).orbit.depth;
  if(orbit.depth<2*orbit.radius)throw new Error('Fitted orbital depth cannot contain the globe');
  return rig;
}

// --- Smooth SDF Primitives (negative inside, mm) ---

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

function sdEllipsoid(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number
): number {
  const qx = (px - cx) / rx;
  const qy = (py - cy) / ry;
  const qz = (pz - cz) / rz;
  const k0 = Math.hypot(qx, qy, qz);
  return (k0 - 1) * Math.min(rx, ry, rz);
}

function sdSegment(
  px: number,
  py: number,
  pz: number,
  a: Vec3,
  b: Vec3,
  r0: number,
  r1: number
): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const dd = abx * abx + aby * aby + abz * abz;
  const t = dd > 1e-6 ? Math.max(0, Math.min(1, ((px - a[0]) * abx + (py - a[1]) * aby + (pz - a[2]) * abz) / dd)) : 0;
  const dx = px - (a[0] + abx * t);
  const dy = py - (a[1] + aby * t);
  const dz = pz - (a[2] + abz * t);
  return Math.hypot(dx, dy, dz) - (r0 + (r1 - r0) * t);
}

// Flattened muscle belly along a skeletal attachment axis; thickness is lateral,
// width lies in the sagittal plane. Tendon ends taper independently of belly width.
function sdMuscleBelly(px: number, py: number, pz: number, a: Vec3, b: Vec3,
  thickness: number, width: number, tendon: number): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const length = Math.hypot(dx, dy, dz);
  if (length < 1e-6) return Math.hypot(px-a[0], py-a[1], pz-a[2]) - tendon;
  const ux = dx/length, uy = dy/length, uz = dz/length;
  const lateral = Math.hypot(uy, uz);
  if (lateral < 1e-6) return sdSegment(px, py, pz, a, b, tendon, tendon);
  const vx = lateral, vy = -ux*uy/lateral, vz = -ux*uz/lateral;
  const wx = 0, wy = uz/lateral, wz = -uy/lateral;
  const x = px-a[0], y = py-a[1], z = pz-a[2];
  const along = x*ux+y*uy+z*uz;
  const t = Math.max(0, Math.min(1, along/length));
  const belly = Math.sin(Math.PI*t);
  const rt = tendon+(thickness-tendon)*belly;
  const rw = tendon+(width-tendon)*belly;
  const q = Math.hypot((x*vx+y*vy+z*vz)/rt, (x*wx+y*wy+z*wz)/rw,
    (along-t*length)/tendon);
  return (q-1)*Math.min(rt,rw,tendon);
}

function orbitAperture(dx:number,orbit:OrbitSpec,blink:number,sex:SexProfile):[number,number,number] {
  // Adult palpebral fissure: softer, slightly taller almond aperture on female profile
  const a=Math.min((sex==='male'?27:27.4)/2,orbit.width*.44),height=sex==='male'?8.2:9.5;
  const q=Math.max(-1,Math.min(1,dx/a)),arch=Math.pow(Math.max(0,1-q*q),.68),center=orbit.tilt*dx,meeting=-.06*height*arch;
  return [center+height*.60*arch*(1-blink)+meeting*blink,center-height*.40*arch*(1-blink)+meeting*blink,a];
}

// Inverse cranial vault warp (matching skull_morphology_v12 & DEPENDENCIES.md)
function inverseVaultCoords(
  px: number,
  py: number,
  pz: number,
  rig: AnatomyRig
): [number, number, number] {
  const { params, profile, sx, sy, sz } = rig;
  let X = px / sx;
  let Y = py / sy;
  let Z = pz / sz;

  const gate = Math.exp(-(((Y - 72) / 35) ** 2) - ((Z + 18) / 65) ** 2);
  const pair = Math.exp(-(((Math.abs(X) - 34) / 19) ** 2));
  const mid = Math.exp(-((X / 19) ** 2));
  Y -= gate * (9 * params.parietal * pair + 8 * params.ridge * mid + 5 * params.asymmetry * Math.tanh(X / 25));

  const browScale = (params.brow + 0.55 * (profile.browStrength - 0.6)) * 5.2;
  Z -= browScale * Math.exp(-(((Y - 2) / 12) ** 2) - ((Math.abs(X) - 31) / 24) ** 2);
  Z += 10 * params.occiput * Math.exp(-(((Z + 85) / 35) ** 2) - ((Y - 25) / 55) ** 2 - (X / 65) ** 2);
  X /= 1 + (0.07 * params.temple - 0.03 * params.age) * Math.exp(-(((Y - 5) / 35) ** 2) - ((Z + 5) / 45) ** 2);
  return [X * sx, Y * sy, Z * sz];
}

function ramusField(px:number,py:number,pz:number,condyle:Vec3,coronoid:Vec3,gonion:Vec3,jt:number,cs:number){
  const u=vectorUnit(gonion.map((v,i)=>v-condyle[i]) as Vec3);
  const neck=move(condyle,u,10*cs);
  // Coronion is a measured process tip, not the center of a sphere.
  const towardGonion=vectorUnit(gonion.map((v,i)=>v-coronoid[i]) as Vec3);
  const tipCenter=move(coronoid,towardGonion,6*jt);
  return smin(sdSegment(px,py,pz,neck,gonion,4.5*jt,9.5*jt),
    sdSegment(px,py,pz,tipCenter,gonion,6*jt,8.5*jt),3*cs);
}
const ramusSweepCache=new WeakMap<AnatomyRig,{condyle:Vec3;coronoid:Vec3;gonion:Vec3}[]>();
function infratemporalClearance(bone:number,px:number,py:number,pz:number,rig:AnatomyRig,jt:number){
  const c=rig.left.condyle,ax=Math.abs(px),cs=rig.profile.cranialScale;
  // The coronoid and anterior ramus pass MEDIAL to the zygomatic arch.
  // The old solid sphenoid blocked this corridor. Cut the invariant
  // sweep of the actual measured ramus, not whichever pose is visible.
  if(bone>3||ax<Math.min(c[0],rig.left.coronoid[0])-16||ax>c[0]+16||
     py>c[1]+3||py<c[1]-75||pz<c[2]-18||pz>c[2]+65)return bone;
  // Below the condylar head the posterior neck/ramus also needs
  // clearance. Preserve the measured anterior/posterior TMJ cardinal
  // support at the actual head center and above it.
  if(pz<c[2]+2&&py>c[1]-4)return bone;
  let sweep=ramusSweepCache.get(rig);
  if(!sweep){
    const cor=rotateAroundCondyle(rig.left.coronoid,c,-rig.jawAngleRad);
    const go=rotateAroundCondyle(rig.left.gonion,c,-rig.jawAngleRad);
    sweep=[0,.07,.14,.21,.28].map(a=>({condyle:c,coronoid:rotateAroundCondyle(cor,c,a),gonion:rotateAroundCondyle(go,c,a)}));
    ramusSweepCache.set(rig,sweep);
  }
  let d=Infinity;
  for(const q of sweep)d=Math.min(d,ramusField(ax,py,pz,q.condyle,q.coronoid,q.gonion,jt,cs));
  // The regional 1.5 mm clearance is a geometric prior, not a TMJ
  // measurement; the actual TMJ fossa uses its own primary evidence.
  return Math.max(bone,1.5-d);
}

const maxillaryJawCache=new WeakMap<AnatomyRig,{gonion:Vec3;body:Vec3;chin:Vec3}>();
function posteriorAlveolarClearance(bone:number,x:number,y:number,z:number,rig:AnatomyRig,jt:number){
  const p=rig.midline.prosthion,ax=Math.abs(x),cs=rig.profile.cranialScale;
  // Independent maxillary and mandibular osteometry can disagree
  // near the posterior alveolar region. Keep the anterior prosthion
  // and upper MAB construction; trim only the lower posterior body
  // against the actual neutral lower mandibular sweep.
  if(bone>3||ax<11||y>p[1]+7||z<p[2]-62||z>p[2]-12)return bone;
  let q=maxillaryJawCache.get(rig);
  if(!q){
    const l=rig.left,c=l.condyle;
    q={gonion:rotateAroundCondyle(l.gonion,c,-rig.jawAngleRad),body:rotateAroundCondyle(l.body,c,-rig.jawAngleRad),
      chin:rotateAroundCondyle(l.chin,c,-rig.jawAngleRad)};maxillaryJawCache.set(rig,q);
  }
  const lower=smin(sdSegment(ax,y,z,q.gonion,q.body,9.5*jt,10.5*jt),
    sdSegment(ax,y,z,q.body,q.chin,10.5*jt,9.5*jt),4*cs);
  const local=Math.min(1.2-lower,p[1]+7-y,z-(p[2]-62),p[2]-12-z,ax-11);
  return Math.max(bone,local);
}

/** Independent bone field for high-resolution cranial surfaces. */
export function evaluateBoneFieldsLocal(px:number,py:number,pz:number,rig:AnatomyRig) {
  const { profile, sx, sy, sz, orbit, left, right, midline } = rig;
  const cs = profile.cranialScale;

  // --- 1. BONE FIELD ---
  const [vx, vy, vz] = inverseVaultCoords(px, py, pz, rig);
  // Neurocranium vault
  let bone = sdEllipsoid(vx, vy, vz, 0, 24 * sy, -22 * sz, 70 * sx, 78 * sy, 85 * sz);

  // Sphenoid / ethmoid cranial base bridging neurocranium, zygoma, and maxilla (per SKELETON.md)
  const sphenoid = sdEllipsoid(px, py, pz, 0, -24 * sy, 14 * sz, 52 * sx, 38 * sy, 48 * sz);
  bone = smin(bone, sphenoid, 9 * cs);

  // Maxilla & midface alveolar block (responds to midface!)
  const maxilla = sdEllipsoid(px, py, pz, 0, (midline.prosthion[1] + midline.nasion[1]) / 2 - 2.5 * sy,
    midline.prosthion[2] - 15.5 * sz, 46 * sx, 34 * sy, 34 * sz);
  bone = smin(bone, maxilla, 9 * cs);

  // Solid orbital rim + posterior orbital socket backing (eliminates V17 thin-shell detachment!)
  const ax = Math.abs(px);
  const odx = ax - orbit.separation * 0.5;
  const ody = py - orbit.y;
  const odz = pz - orbit.z;
  const orbitalBack = sdEllipsoid(odx, ody, odz, 0, 0, -14 * sz, orbit.width * .525, orbit.height * .515, 23 * sz);
  bone = smin(bone, orbitalBack, 7 * cs);

  // Nasal root bone (nasion -> upper bridge)
  const nasalBoneEnd: Vec3 = [
    0,
    midline.nasion[1] * 0.45 + midline.noseTip[1] * 0.55,
    midline.nasion[2] * 0.45 + midline.noseTip[2] * 0.55,
  ];
  bone = smin(bone, sdSegment(px, py, pz, midline.nasion, nasalBoneEnd, 7.5 * cs, 6.2 * cs), 4 * cs);

  // Mandible + zygomatic arch (bilateral)
  const jawThickness = (1 - 0.14 * profile.gonialSoftness) * cs;
  const sides = [left, right];
  let mandible = 1e4;
  for (let s = 0; s < 2; s++) {
    const l = sides[s];
    // Measured ML/AP condylar head and coronion/ramus.
    mandible=smin(mandible,mandibularCondyleField(px,py,pz,rig,l.condyle),1.4*cs);
    mandible=smin(mandible,ramusField(px,py,pz,l.condyle,l.coronoid,l.gonion,jawThickness,cs),2.5*cs);
    // Mandibular body & symphysis
    mandible = smin(mandible, sdSegment(px, py, pz, l.gonion, l.body, 9.5 * jawThickness, 10.5 * jawThickness), 4 * cs);
    mandible = smin(mandible, sdSegment(px, py, pz, l.body, l.chin, 10.5 * jawThickness, 9.5 * jawThickness), 4 * cs);
    // Zygomatic arch: zygoma -> temple
    bone = smin(bone, sdSegment(px, py, pz, l.zygoma, l.temple, 8.2 * cs, 6.8 * cs), 5 * cs);
  }
  // Symphyseal mental protuberance (chin bridge connecting L/R chin landmarks)
  mandible = smin(mandible, sdSegment(px, py, pz, left.chin, right.chin, 9.2 * jawThickness, 9.2 * jawThickness), 4 * cs);

  // Keep the V19 soft-tissue neck envelope but remove its fake bone
  // cylinder: all seven cervical vertebrae now have separate named geometry.
  const cTop: Vec3 = [0, -45 * sy, -22 * sz];
  const cBot: Vec3 = [0, -162 * sy, -18 * sz];
  const neckEnvelope = sdSegment(px, py, pz, cTop, cBot, 23 * cs * profile.neckGracility, 25 * cs * profile.neckGracility);
  const skinSupport=Math.min(smin(bone,neckEnvelope,7*cs),mandible);

  // Basicranial aperture, paired occipital condyles and a hollow neurocranial
  // cavity. Thickness/shape of the cavity remains an explicit surface prior.
  const base=rig.craniovertebral.skullBase,by=midline.basion[1],bz=midline.basion[2];
  const basalArea=(1-Math.hypot(px/46,(pz-(bz-13))/35))*35;
  bone=Math.max(bone,Math.min(by-.6-py,basalArea));
  const innerVault=sdEllipsoid(vx,vy,vz,0,24*sy,-22*sz,61*sx,69*sy,76*sz);
  bone=Math.max(bone,-innerVault);
  // Bony basioccipital buttresses join each measured condylar lobe to the
  // surrounding vault; internal shape of these attachments is unmeasured.
  for(const sign of [-1,1]){
    const a:Vec3=[sign*base.condyleCenterX,base.condyleCenterY+base.condyleHeight*.3,base.condyleCenterZ];
    const b:Vec3=[sign*(base.condyleCenterX+20),by+1,base.condyleCenterZ-2];
    bone=smin(bone,sdSegment(px,py,pz,a,b,5.5,7.0),1.8*cs);
  }
  bone=smin(bone,condyleField(px,py,pz,base),1.8*cs);
  const fm=foramenMagnumField(px,py,pz,base,by);
  // The frontonasal/medial orbital buttress must stay attached when
  // the skull is narrow. The source interorbital distance bounds this
  // central bony support; the actual orbital and nasal voids are cut
  // afterwards. A previous narrow-only grid exposed two tiny
  // unsupported medial fragments at the nasal root.
  const nasalBridge:Vec3=[0,midline.nasion[1]-5*sy,midline.nasion[2]-12*sz];
  const rootRadius=Math.min(8*cs,rig.cranial.DKB/2-1);
  bone=smin(bone,sdSegment(px,py,pz,midline.nasion,nasalBridge,rootRadius,rootRadius),2*cs);
  bone=applyMaxillaryAlveolar(bone,px,py,pz,rig);
  bone=applyCranialCavities(bone,px,py,pz,rig);
  bone=temporalFossaField(bone,px,py,pz,rig);
  bone=infratemporalClearance(bone,px,py,pz,rig,jawThickness);
  bone=posteriorAlveolarClearance(bone,px,py,pz,rig,jawThickness);
  const cranium=Math.max(bone,-fm);
  bone = Math.min(cranium,mandible); // preserve the two independent bone fields
  return {bone,cranium,mandible,skinSupport,vx,vy,vz,nasalBoneEnd,ax,odx,ody,odz,sides};
}

// Evaluate the independent tissues at head-local coordinates, in mm.
function evaluateHeadTissuesInternal(px: number, py: number, pz: number, rig: AnatomyRig,rawOnly=false): TissueSample & {nasal:number;earSkin:number} {
  const {params,profile,sx,sy,sz,orbit,left,right,midline}=rig;
  const cs=profile.cranialScale,muscleScale=1+.22*regionalMuscularity(rig,'head'),fatScale=1+.35*params.adiposity;
  const {bone,cranium,mandible,vx,vy,vz,odx,ody,odz,sides}=evaluateBoneFieldsLocal(px,py,pz,rig);
  // --- 2. MUSCLE & TENDON FIELD ---
  let muscle = 1e4;
  for (let s = 0; s < 2; s++) {
    const l = sides[s];
    const sign = s === 0 ? 1 : -1;
    // Masseter: zygoma -> gonion
    muscle = smin(
      muscle,
      sdMuscleBelly(px, py, pz, l.zygoma, l.gonion, (params.sexProfile==='male'?11.83:9.84)*.5*muscleScale, 17 * cs, Math.min(3.5,3.5*cs)),
      5 * cs
    );
    // Temporalis: temporal fossa -> CORONOID process (fixing V17!)
    muscle = smin(
      muscle,
      smin(
        sdMuscleBelly(px, py, pz, [l.temple[0], l.temple[1] + 24 * sy, l.temple[2] + 15 * sz],
          l.coronoid, 4.5 * cs * muscleScale, 10 * cs, 3 * cs),
        smin(
          sdMuscleBelly(px, py, pz, l.temple, l.coronoid, 5 * cs * muscleScale, 12 * cs, 3 * cs),
          sdMuscleBelly(px, py, pz, [l.temple[0] - sign * 5 * sx, l.temple[1] + 12 * sy, l.temple[2] - 25 * sz],
            l.coronoid, 4 * cs * muscleScale, 10 * cs, 3 * cs),
          2 * cs
        ), 2 * cs
      ),
      5 * cs
    );
    // A head-only preview retains the older local neck proxy. In the
    // full-body path the actual registered trapezius is a separate
    // generated anatomical mesh and supplies the head membrane.
    if(!generatedHeadNeckSupport(rig)){
    const trapTop: Vec3 = [sign * 22 * cs, -52 * sy, -42 * sz];
    const trapBot: Vec3 = [sign * 46 * cs * profile.neckGracility, -162 * sy, -38 * sz];
    muscle = smin(
      muscle,
      sdSegment(px, py, pz, trapTop, trapBot, 16 * cs * profile.neckGracility, 26 * cs * profile.neckGracility * muscleScale),
      8 * cs
    );
    }
  }
  // Source-conditioned facial expression muscles: the actual 10 named
  // BodyParts3D cross-sectional interval profiles replace the oversized
  // old fusiform mouth, cheek and anterior neck geometric priors.
  muscle=Math.min(muscle,faceMuscleField(px,py,pz,rig,(x,y,z)=>evaluateBoneFieldsLocal(x,y,z,rig).bone));

  // Orbicularis oculi: measured 1.56-mm full thickness (52 adults,
  // ultrasound), not the former 11–15 mm mound. The ring width and
  // course are explicit geometric priors following the actual orbital rim.
  const orbitalRing = Math.hypot(odx / (orbit.width*.5125), ody / (orbit.height*.5));
  const ringDepth = -5 * sz + 5 * sz * Math.max(0, 1 - orbitalRing);
  const oculiSheet = (Math.hypot((orbitalRing-.86)*17*cs/4.2,(odz-ringDepth)/.78)-1)*.78;
  muscle = smin(muscle,oculiSheet,1.0);

  // --- 3. INDEPENDENT NASAL & AURICULAR CARTILAGE PLATES ---
  const {cartilage,nasal,earSkin}=headCartilageFields(px,py,pz,rig);

  // --- 4. INDEPENDENT DEEP FACIAL ADIPOSE SUPPORT ---
  // Superficial SAT is independently measured and solved as a shell,
  // not three large balls in front of the facial cortex. The buccal
  // fat is deep; primary 80-cadaver data: total 10.2 / 8.9 ml and
  // mean thickness 6 mm. A single thin deep compartment represents
  // the total envelope as an explicit prior; individual lobes remain
  // unresolved. This controls volume without an oversized lateral pad.
  const ageDrop=4.2*Math.max(0,params.age)*sy,cheekFactor=1+.25*params.cheek;
  let fat=1e4;
  for(const l of sides){
   const sign=Math.sign(l.zygoma[0]),targetMl=(params.sexProfile==='male'?10.2:8.9)*fatScale*cheekFactor,
    halfX=3*fatScale,halfY=Math.max(21,Math.abs(l.zygoma[1]-l.chin[1])*.43),
    halfZ=targetMl*1000/(4*Math.PI/3*halfX*halfY),
    c:Vec3=[sign*(Math.abs(l.upperAlveolar[0])*.75+5),.56*l.zygoma[1]+.44*l.mouthCorner[1]-ageDrop*.5,
     .52*l.zygoma[2]+.48*l.mouthCorner[2]-17*sz];
   fat=Math.min(fat,sdEllipsoid(px,py,pz,c[0],c[1],c[2],halfX,halfY,halfZ));
  }
  // Only a locally measured 6-mm superficial submental support,
  // anchored to the actual moving mandible, not a 22-mm deep ball.
  const submental=sdEllipsoid(px,py,pz,0,midline.menton[1]-2.5*sy,midline.menton[2]-15*sz,19*sx,3*fatScale,17*sz);
  fat=Math.min(fat,submental);

  // --- 5. INDEPENDENT HEAD SKIN/SAT MEMBRANE ---
  // The one-time rest solve samples only the actual interior fields;
  // no old skin union is a hidden target or a recursive dependency.
  if(rawOnly)return {bone,cranium,mandible,muscle,cartilage,fat,skin:1e4,nasal,earSkin};
  const reference=solveHeadSkinReference(rig),membrane=headMembraneFields(reference,px,py,pz,rig);
  const skin=evaluateHeadSurfaceLocal(px,py,pz,rig,membrane.skin,earSkin);
  fat=Math.min(fat,membrane.fat);
  return {bone,cranium,mandible,muscle,cartilage,fat,skin,nasal,earSkin};
}
/** Exterior surface only: the rest membrane is already computed from the
 * actual internal geometry. Fine sampling never repeats all muscle fields. */
export function evaluateHeadSurfaceLocal(px:number,py:number,pz:number,rig:AnatomyRig,radial?:number,ear?:number){
 const {params,profile,sy,sz,orbit,midline,left}=rig,cs=profile.cranialScale;
 const base=radial??headMembraneSkinField(solveHeadSkinReference(rig),px,py,pz,rig),
  earSkin=ear??headCartilageFields(px,py,pz,rig).earSkin;
 let skin=smin(base,earSkin,2.4*cs);
 const odx=Math.abs(px)-orbit.separation*.5,ody=py-orbit.y,odz=pz-orbit.z,dist=Math.hypot(odx,ody,odz);
 // The globe is now a direct lower support in the solved membrane.
 // No second detached lid shell is pasted over that surface.
 if(params.blink<.995){
  const [hi,lo,a]=orbitAperture(odx,orbit,params.blink,params.sexProfile);
  const aperture=Math.max(Math.abs(odx)-a,ody-hi,lo-ody,-(odz-1.2*cs));
  skin=Math.max(skin,-aperture);
 }
 skin=Math.max(skin,orbit.radius+.85*cs-dist);
 const lipMidY=(midline.upperLip[1]+midline.lowerLip[1])/2,lipMidZ=(midline.upperLip[2]+midline.lowerLip[2])/2,
  mouthHalfW=Math.abs(left.mouthCorner[0])*.92,fissureH=(1.5+8.5*params.jawOpen)*cs;
 const oralCut=sdEllipsoid(px,py,pz,0,lipMidY,lipMidZ+3*cs,mouthHalfW,fissureH,12*cs);
 skin=smax(skin,-oralCut,.9*cs);
 // Geometric vestibule prior anchored to the separate nasal plates.
 const nostrilX=rig.cranial.NLB*.25,nostrilY=midline.noseTip[1]-7*sy,nostrilZ=midline.noseTip[2]-8*sz;
 const nasalVestibule=sdEllipsoid(Math.abs(px),py,pz,nostrilX,nostrilY,nostrilZ,2*cs,4.8*sy,5.4*sz);
 if(nasalVestibule<2){
  const cartilage=headCartilageFields(px,py,pz,rig).nasal,protectedVestibule=Math.max(nasalVestibule,.75-cartilage);
  skin=smax(skin,-protectedVestibule,.45*cs);
 }
 return smax(skin,-148*sy-py,2.0*cs);
}

/** Independent head membrane with auditable measured skin and SAT depths. */
export function solveHeadSkinReference(rig:AnatomyRig){
 const cortex=(x:number,y:number,z:number)=>evaluateBoneFieldsLocal(x,y,z,rig).bone;
 return headSkinReference(rig,(x,y,z)=>evaluateHeadTissuesInternal(x,y,z,rig,true),cortex,()=>{
  const p=faceMuscleSupportPoints(rig,cortex);
  p.push(...(generatedHeadNeckSupport(rig)??[]));
  for(const q of buildHeadCartilage(rig))if(q.id.startsWith('nasal.'))
   for(let i=0;i<q.mesh.positions.length;i+=3)p.push([q.mesh.positions[i],q.mesh.positions[i+1],q.mesh.positions[i+2]]);
  return p;
 });
}
export function evaluateTissuesLocal(px:number,py:number,pz:number,rig:AnatomyRig):TissueSample{
 return evaluateHeadTissuesInternal(px,py,pz,rig);
}

// --- Watertight Marching Tetrahedra (6 Kuhn tets per cell, 0 cracks, 0 non-manifold) ---

// 6 positively-oriented Kuhn tetrahedra sharing diagonal 0-7
const KUHN_TETS: readonly [number, number, number, number][] = [
  [0, 5, 1, 7],
  [0, 1, 3, 7],
  [0, 3, 2, 7],
  [0, 2, 6, 7],
  [0, 6, 4, 7],
  [0, 4, 5, 7],
];

const CORNER_OFFSET: readonly [number, number, number][] = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0],
  [1, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [0, 1, 1],
  [1, 1, 1],
];

// Even-parity orientation check for permutation of (0,1,2,3)
function isOddPerm(a: number, b: number, c: number, d: number): boolean {
  let inv = 0;
  const arr = [a, b, c, d];
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      if (arr[i] > arr[j]) inv++;
    }
  }
  return (inv & 1) === 1;
}

export interface GridSpec {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  step: number;
}

export function defaultHeadGrid(rig: AnatomyRig, step = 4.5): GridSpec {
  const x = Math.max(rig.sx, rig.profile.cranialScale);
  const y = Math.max(rig.sy, rig.profile.cranialScale);
  const z = Math.max(rig.sz, rig.profile.cranialScale);
  return {
    minX: -Math.ceil((116 * x) / step) * step,
    maxX: Math.ceil((116 * x) / step) * step,
    minY: -Math.ceil((164 * y) / step) * step,
    maxY: Math.ceil((136 * y) / step) * step,
    minZ: -Math.ceil((136 * z) / step) * step,
    maxZ: Math.ceil((124 * z) / step) * step,
    step,
  };
}

export interface AnatomyVolume {
  rig: AnatomyRig;
  grid: GridSpec;
  nx: number;
  ny: number;
  nz: number;
  fields: Record<TissueLayer, Float32Array>;
}

export function sampleAnatomyVolume(rig: AnatomyRig, step = 4.5): AnatomyVolume {
  const grid = defaultHeadGrid(rig, step);
  const nx = Math.round((grid.maxX - grid.minX) / step) + 1;
  const ny = Math.round((grid.maxY - grid.minY) / step) + 1;
  const nz = Math.round((grid.maxZ - grid.minZ) / step) + 1;
  const total = nx * ny * nz;
  const fields: Record<TissueLayer, Float32Array> = {
    bone: new Float32Array(total),
    cranium: new Float32Array(total),
    mandible: new Float32Array(total),
    muscle: new Float32Array(total),
    cartilage: new Float32Array(total),
    fat: new Float32Array(total),
    skin: new Float32Array(total),
  };

  let idx = 0;
  for (let ix = 0; ix < nx; ix++) {
    const px = grid.minX + ix * step;
    for (let iy = 0; iy < ny; iy++) {
      const py = grid.minY + iy * step;
      for (let iz = 0; iz < nz; iz++) {
        const pz = grid.minZ + iz * step;
        const sample = evaluateTissuesLocal(px, py, pz, rig);
        fields.bone[idx] = sample.bone;
        fields.cranium[idx] = sample.cranium;
        fields.mandible[idx] = sample.mandible;
        fields.muscle[idx] = sample.muscle;
        fields.cartilage[idx] = sample.cartilage;
        fields.fat[idx] = sample.fat;
        fields.skin[idx] = sample.skin;
        idx++;
      }
    }
  }
  sealInternalCavities(fields.skin, nx, ny, nz);
  return { rig, grid, nx, ny, nz, fields };
}

export function sampleHeadSkinVolume(rig:AnatomyRig,step=2.5):AnatomyVolume{
 const grid=defaultHeadGrid(rig,step),nx=Math.round((grid.maxX-grid.minX)/step)+1,ny=Math.round((grid.maxY-grid.minY)/step)+1,nz=Math.round((grid.maxZ-grid.minZ)/step)+1,
  skin=new Float32Array(nx*ny*nz),empty=new Float32Array(0),ref=solveHeadSkinReference(rig);
 let i=0;
 for(let x=0;x<nx;x++)for(let y=0;y<ny;y++)for(let z=0;z<nz;z++){
  const px=grid.minX+x*step,py=grid.minY+y*step,pz=grid.minZ+z*step;
  skin[i++]=evaluateHeadSurfaceLocal(px,py,pz,rig,headMembraneSkinField(ref,px,py,pz,rig));
 }
 sealInternalCavities(skin,nx,ny,nz);
 return {rig,grid,nx,ny,nz,fields:{skin,bone:empty,cranium:empty,mandible:empty,muscle:empty,cartilage:empty,fat:empty}};
}

/** Cranial and mandibular bone-only sampling uses a finer grid than skin,
 * avoiding repeated evaluation of unrelated muscle, fat and cartilage. */
export function sampleAnatomyBoneVolume(rig:AnatomyRig,step=2):AnatomyVolume {
  const grid=defaultHeadGrid(rig,step);
  // Neck is a separate vertebral chain; no skin/neck envelope in this field.
  const lower=Math.min(rig.midline.gnathion[1],rig.left.chin[1],rig.right.chin[1],rig.left.body[1],rig.right.body[1],
    rig.left.gonion[1],rig.right.gonion[1],rig.midline.prosthion[1])-16;
  grid.minY=Math.floor(lower/step)*step;
  const nx=Math.round((grid.maxX-grid.minX)/step)+1,ny=Math.round((grid.maxY-grid.minY)/step)+1,nz=Math.round((grid.maxZ-grid.minZ)/step)+1;
  const total=nx*ny*nz,empty=new Float32Array(0);
  const fields:Record<TissueLayer,Float32Array>={bone:new Float32Array(total),cranium:new Float32Array(total),
    mandible:new Float32Array(total),skin:empty,fat:empty,cartilage:empty,muscle:empty};
  let i=0;
  for(let ix=0;ix<nx;ix++)for(let iy=0;iy<ny;iy++)for(let iz=0;iz<nz;iz++){
    const x=grid.minX+ix*step,y=grid.minY+iy*step,z=grid.minZ+iz*step;
    const b=evaluateBoneFieldsLocal(x,y,z,rig);
    fields.bone[i]=b.bone;fields.cranium[i]=b.cranium;fields.mandible[i]=b.mandible;i++;
  }
  return {rig,grid,nx,ny,nz,fields};
}
export function extractAnatomyBoneLayer(volume:AnatomyVolume,layer:'bone'|'cranium'|'mandible'='bone'){
  return extractAnatomyLayer(volume,layer,'#ffffff',(x,y,z)=>evaluateBoneFieldsLocal(x,y,z,volume.rig)[layer]);
}
/** Preserve separate skull and mandible solids in the scene; packed mesh
 * is only the compatibility/export representation, not a boolean union. */
export function buildAnatomyHeadBones(rig:AnatomyRig,step=2){
  const volume=sampleAnatomyBoneVolume(rig,step);
  const cranium=extractAnatomyBoneLayer(volume,'cranium'),mandible=extractAnatomyBoneLayer(volume,'mandible');
  const positions=new Float32Array(cranium.positions.length+mandible.positions.length);
  const normals=new Float32Array(positions.length),colors=new Uint16Array(cranium.colors.length+mandible.colors.length);
  const indices=new Uint32Array(cranium.indices.length+mandible.indices.length);
  positions.set(cranium.positions);positions.set(mandible.positions,cranium.positions.length);
  normals.set(cranium.normals);normals.set(mandible.normals,cranium.normals.length);
  colors.set(cranium.colors);colors.set(mandible.colors,cranium.colors.length);
  indices.set(cranium.indices);
  for(let j=0;j<mandible.indices.length;j++)indices[cranium.indices.length+j]=mandible.indices[j]+cranium.vertexCount;
  const bounds={min:cranium.bounds.min.map((v,i)=>Math.min(v,mandible.bounds.min[i])) as Vec3,
    max:cranium.bounds.max.map((v,i)=>Math.max(v,mandible.bounds.max[i])) as Vec3};
  const boneMesh={positions,normals,colors,indices,bounds,vertexCount:positions.length/3,triangleCount:indices.length/3};
  return {cranium,mandible,boneMesh};
}

// 6-neighbor volumetric exterior flood-fill (VALIDATION.md):
// Marks all outside air voxels reachable from the grid boundary; any enclosed internal pocket
// (e.g. closed-eye socket at blink=1 or deep cranial cavities) is sealed negative so the skin
// isosurface is guaranteed to be a single closed outer manifold.
function sealInternalCavities(field: Float32Array, nx: number, ny: number, nz: number): void {
  const total = nx * ny * nz;
  const strideY = nz;
  const strideX = ny * nz;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tryPush = (idx: number) => {
    if (!visited[idx] && field[idx] >= 0) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let ix = 0; ix < nx; ix++) {
    for (let iy = 0; iy < ny; iy++) {
      tryPush(ix * strideX + iy * strideY);
      tryPush(ix * strideX + iy * strideY + (nz - 1));
    }
  }
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      tryPush(ix * strideX + iz);
      tryPush(ix * strideX + (ny - 1) * strideY + iz);
    }
  }
  for (let iy = 0; iy < ny; iy++) {
    for (let iz = 0; iz < nz; iz++) {
      tryPush(iy * strideY + iz);
      tryPush((nx - 1) * strideX + iy * strideY + iz);
    }
  }

  while (head < tail) {
    const cur = queue[head++];
    const iz = cur % nz;
    const iy = ((cur - iz) / nz) % ny;
    const ix = (cur - iz - iy * nz) / strideX;
    if (ix > 0) tryPush(cur - strideX);
    if (ix + 1 < nx) tryPush(cur + strideX);
    if (iy > 0) tryPush(cur - strideY);
    if (iy + 1 < ny) tryPush(cur + strideY);
    if (iz > 0) tryPush(cur - 1);
    if (iz + 1 < nz) tryPush(cur + 1);
  }

  for (let i = 0; i < total; i++) {
    if (field[i] >= 0 && !visited[i]) {
      field[i] = -Math.max(0.5, field[i]);
    }
  }
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.85, 0.71, 0.61];
  const n = parseInt(clean, 16);
  if (!Number.isFinite(n)) return [0.85, 0.71, 0.61];
  // Convert sRGB hex to linear-friendly vertex tint matching Three.js sRGB material color
  const s2l = (c: number) => Math.pow(c / 255, 2.2);
  return [s2l((n >> 16) & 255), s2l((n >> 8) & 255), s2l(n & 255)];
}

function skinColorAt(
  px: number,
  py: number,
  pz: number,
  rig: AnatomyRig,
  baseRgb: [number, number, number],
  out: [number, number, number]
): void {
  const female = rig.profile.id === 'female';
  let r = baseRgb[0];
  let g = baseRgb[1];
  let b = baseRgb[2];

  // Natural vermilion lip tint with subtle Cupid's-bow shaping
  const lipY = 0.5 * (rig.midline.upperLip[1] + rig.midline.lowerLip[1]);
  const lipZ = 0.5 * (rig.midline.upperLip[2] + rig.midline.lowerLip[2]);
  const mouthW = Math.abs(rig.left.mouthCorner[0]) * (female ? 0.96 : 1.02);
  const bowOffset = female ? 1.3 * Math.cos(Math.min(Math.PI, (Math.abs(px) / Math.max(4, mouthW * 0.42)) * Math.PI)) : 0;
  const lipH = (female ? 7.6 : 7.8) * rig.profile.cranialScale;
  const lipW = Math.exp(
    -((px / mouthW) ** 2) -
      (((py - (lipY + (py > lipY ? bowOffset * 0.45 : 0))) / lipH) ** 2) -
      (((pz - lipZ) / (10.5 * rig.profile.cranialScale)) ** 2)
  );
  if (lipW > 0.02 && pz > lipZ - 11) {
    const k = Math.min(1, lipW * (female ? 0.68 : 0.42));
    const lr = Math.min(1, r * 0.94 + (female ? 0.16 : 0.12));
    const lg = g * (female ? 0.54 : 0.58);
    const lb = b * (female ? 0.58 : 0.60);
    r = r * (1 - k) + lr * k;
    g = g * (1 - k) + lg * k;
    b = b * (1 - k) + lb * k;
  }

  // Soft warm malar cheek blush
  const cheekW = Math.exp(
    -(((Math.abs(px) - rig.left.zygoma[0] * 0.76) / 23) ** 2) -
      (((py - (rig.left.zygoma[1] - 6)) / 18) ** 2) -
      (((pz - (rig.left.zygoma[2] + 18)) / 24) ** 2)
  );
  if (cheekW > 0.02) {
    const k = cheekW * (female ? 0.20 : 0.09);
    r = Math.min(1, r * (1 + 0.11 * k));
    g = Math.max(0, g * (1 - 0.08 * k));
    b = Math.max(0, b * (1 - 0.07 * k));
  }

  // Soft arched brow & subtle upper lashline definition
  const ax = Math.abs(px);
  const bx = ax - rig.orbit.separation * 0.5;
  const browArch = female ? 2.6 * Math.exp(-(((bx - 5.5) / 11) ** 2)) - 1.2 * Math.max(0, (bx - 12) / 10) : 0;
  const browW = Math.exp(
    -((bx / (female ? 15.5 : 17)) ** 2) -
      (((py - (rig.orbit.y + (female ? 14.5 : 15) * rig.sy + browArch)) / (female ? 3.4 : 4.8)) ** 2) -
      (((pz - (rig.orbit.z + 4)) / 12) ** 2)
  );
  if (browW > 0.05) {
    const k = browW * (female ? 0.26 : 0.24);
    r *= 1 - k * 0.44;
    g *= 1 - k * 0.50;
    b *= 1 - k * 0.54;
  }

  if (female) {
    const lashW = Math.exp(
      -((bx / 12.5) ** 2) -
        (((py - (rig.orbit.y + 4.4 * rig.sy)) / 2.0) ** 2) -
        (((pz - (rig.orbit.z + 11.5)) / 5.0) ** 2)
    );
    if (lashW > 0.08) {
      const k = lashW * 0.30;
      r *= 1 - k * 0.52;
      g *= 1 - k * 0.56;
      b *= 1 - k * 0.58;
    }
  }

  out[0] = Math.max(0, Math.min(1, r));
  out[1] = Math.max(0, Math.min(1, g));
  out[2] = Math.max(0, Math.min(1, b));
}

const LAYER_BASE_COLOR: Record<Exclude<TissueLayer, 'skin'>, [number, number, number]> = {
  cranium: [0.86,0.84,0.73],
  mandible: [0.92,0.82,0.66],
  bone: [0.91, 0.87, 0.78],
  muscle: [0.68, 0.22, 0.2],
  cartilage: [0.58, 0.78, 0.84],
  fat: [0.93, 0.8, 0.44],
};

export function extractAnatomyLayer(
  volume: AnatomyVolume,
  layer: TissueLayer = 'skin',
  skinColorHex = '#dfb89d',
  evaluateOverride?: (x:number,y:number,z:number)=>number
): ExtractedMesh {
  const { rig, grid, nx, ny, nz } = volume;
  const field = volume.fields[layer];
  const strideY = nz;
  const strideX = ny * nz;
  const step = grid.step;

  const edgeToVertex = new Map<number, number>();
  const posList: number[] = [];
  const triList: number[] = [];

  // Map a grid edge (u, v) where u < v to a unique integer key (safe up to 2^53)
  const totalGridPts = nx * ny * nz;
  const getEdgeVertex = (u: number, v: number, fu: number, fv: number): number => {
    let a = u;
    let b = v;
    let fa = fu;
    let fb = fv;
    if (a > b) {
      a = v;
      b = u;
      fa = fv;
      fb = fu;
    }
    const key = a * totalGridPts + b;
    const existing = edgeToVertex.get(key);
    if (existing !== undefined) return existing;

    const izA = a % nz;
    const iyA = ((a - izA) / nz) % ny;
    const ixA = (a - izA - iyA * nz) / strideX;

    const izB = b % nz;
    const iyB = ((b - izB) / nz) % ny;
    const ixB = (b - izB - iyB * nz) / strideX;

    const denom = fb - fa;
    let t = Math.abs(denom) > 1e-8 ? -fa / denom : 0.5;
    t = Math.max(0.001, Math.min(0.999, t));

    const x = grid.minX + (ixA + (ixB - ixA) * t) * step;
    const y = grid.minY + (iyA + (iyB - iyA) * t) * step;
    const z = grid.minZ + (izA + (izB - izA) * t) * step;

    const vid = posList.length / 3;
    posList.push(x, y, z);
    edgeToVertex.set(key, vid);
    return vid;
  };

  const cornerIdx = new Int32Array(8);
  const cornerVal = new Float32Array(8);

  for (let ix = 0; ix < nx - 1; ix++) {
    for (let iy = 0; iy < ny - 1; iy++) {
      for (let iz = 0; iz < nz - 1; iz++) {
        const base = ix * strideX + iy * strideY + iz;
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [ox, oy, oz] = CORNER_OFFSET[c];
          const gi = base + ox * strideX + oy * strideY + oz;
          cornerIdx[c] = gi;
          const v = field[gi];
          cornerVal[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        for (let ti = 0; ti < 6; ti++) {
          const tet = KUHN_TETS[ti];
          const ins: number[] = [];
          const outs: number[] = [];
          for (let k = 0; k < 4; k++) {
            const c = tet[k];
            if (cornerVal[c] < 0) ins.push(k);
            else outs.push(k);
          }
          const ni = ins.length;
          if (ni === 0 || ni === 4) continue;

          if (ni === 1 || ni === 3) {
            const single = ni === 1 ? ins[0] : outs[0];
            const rest = ni === 1 ? outs : ins;
            let [r0, r1, r2] = rest;
            if (isOddPerm(single, r0, r1, r2)) {
              const tmp = r1;
              r1 = r2;
              r2 = tmp;
            }
            const ca = tet[single];
            const cb = tet[r0];
            const cc = tet[r1];
            const cd = tet[r2];
            const e0 = getEdgeVertex(cornerIdx[ca], cornerIdx[cb], cornerVal[ca], cornerVal[cb]);
            const e1 = getEdgeVertex(cornerIdx[ca], cornerIdx[cc], cornerVal[ca], cornerVal[cc]);
            const e2 = getEdgeVertex(cornerIdx[ca], cornerIdx[cd], cornerVal[ca], cornerVal[cd]);
            if (ni === 1) {
              triList.push(e0, e1, e2);
            } else {
              triList.push(e0, e2, e1);
            }
          } else {
            // ni === 2, no === 2
            const [a, b] = ins;
            let [c, d] = outs;
            if (isOddPerm(a, b, c, d)) {
              const tmp = c;
              c = d;
              d = tmp;
            }
            const ca = tet[a];
            const cb = tet[b];
            const cc = tet[c];
            const cd = tet[d];
            const p0 = getEdgeVertex(cornerIdx[ca], cornerIdx[cc], cornerVal[ca], cornerVal[cc]);
            const p1 = getEdgeVertex(cornerIdx[ca], cornerIdx[cd], cornerVal[ca], cornerVal[cd]);
            const p2 = getEdgeVertex(cornerIdx[cb], cornerIdx[cd], cornerVal[cb], cornerVal[cd]);
            const p3 = getEdgeVertex(cornerIdx[cb], cornerIdx[cc], cornerVal[cb], cornerVal[cc]);
            triList.push(p0, p1, p2, p0, p2, p3);
          }
        }
      }
    }
  }

  const vertexCount = posList.length / 3;
  const positions = new Float32Array(posList);
  const indices = new Uint32Array(triList);

  // Volume-preserving Taubin fairing passes for smooth outer skin (removes tetrahedral micro-ripples & harsh ridges)
  if (vertexCount > 0 && indices.length > 0) {
    const smoothPasses = layer === 'skin' ? 3 : 1;
    for (let p = 0; p < smoothPasses; p++) {
      taubinSmooth(positions, indices, 0.33, -0.34);
    }
    // Hard anatomical clearance projection around both eyeballs so eyelids never clip the cornea
    if (layer === 'skin') {
      const minClear = rig.orbit.radius + 0.45 * rig.profile.cranialScale;
      const halfSep = rig.orbit.separation * 0.5;
      const oy = rig.orbit.y;
      const oz = rig.orbit.z;
      for (let i = 0; i < vertexCount; i++) {
        const px = positions[i * 3];
        const py = positions[i * 3 + 1];
        const pz = positions[i * 3 + 2];
        const sx = px < 0 ? -1 : 1;
        const dx = px - sx * halfSep;
        const dy = py - oy;
        const dz = pz - oz;
        const d = Math.hypot(dx, dy, dz);
        if (d < minClear && d > 1e-5) {
          const s = minClear / d;
          positions[i * 3] = sx * halfSep + dx * s;
          positions[i * 3 + 1] = oy + dy * s;
          positions[i * 3 + 2] = oz + dz * s;
        }
      }
    }
  }

  // Compute smooth analytic SDF gradient normals + anatomical vertex colors
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Uint16Array(vertexCount * 4);
  const eps = Math.max(0.45, step * 0.16);
  const fieldAt=evaluateOverride??((x:number,y:number,z:number)=>evaluateTissuesLocal(x,y,z,rig)[layer]);
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  const rgb: [number, number, number] = [0.85, 0.72, 0.62];
  const baseSkinRgb = hexToRgb01(skinColorHex);

  for (let i = 0; i < vertexCount; i++) {
    const px = positions[i * 3];
    const py = positions[i * 3 + 1];
    const pz = positions[i * 3 + 2];
    if (px < min[0]) min[0] = px;
    if (py < min[1]) min[1] = py;
    if (pz < min[2]) min[2] = pz;
    if (px > max[0]) max[0] = px;
    if (py > max[1]) max[1] = py;
    if (pz > max[2]) max[2] = pz;

    const gx = fieldAt(px+eps,py,pz)-fieldAt(px-eps,py,pz);
    const gy = fieldAt(px,py+eps,pz)-fieldAt(px,py-eps,pz);
    const gz = fieldAt(px,py,pz+eps)-fieldAt(px,py,pz-eps);
    const len = Math.hypot(gx, gy, gz) || 1;
    normals[i * 3] = gx / len;
    normals[i * 3 + 1] = gy / len;
    normals[i * 3 + 2] = gz / len;

    if (layer === 'skin') {
      skinColorAt(px, py, pz, rig, baseSkinRgb, rgb);
    } else {
      const c = LAYER_BASE_COLOR[layer];
      rgb[0] = c[0];
      rgb[1] = c[1];
      rgb[2] = c[2];
    }
    colors[i * 4] = Math.round(rgb[0] * 65535);
    colors[i * 4 + 1] = Math.round(rgb[1] * 65535);
    colors[i * 4 + 2] = Math.round(rgb[2] * 65535);
    colors[i * 4 + 3] = 65535;
  }

  return {
    positions,
    normals,
    colors,
    indices,
    vertexCount,
    triangleCount: indices.length / 3,
    bounds: { min, max },
  };
}

function taubinSmooth(positions: Float32Array, indices: Uint32Array, lambda: number, mu: number): void {
  const n = positions.length / 3;
  const sum = new Float32Array(positions.length);
  const deg = new Uint32Array(n);

  const pass = (factor: number) => {
    sum.fill(0);
    deg.fill(0);
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i];
      const b = indices[i + 1];
      const c = indices[i + 2];
      // Accumulate 1-ring neighbor sums
      sum[a * 3] += positions[b * 3] + positions[c * 3];
      sum[a * 3 + 1] += positions[b * 3 + 1] + positions[c * 3 + 1];
      sum[a * 3 + 2] += positions[b * 3 + 2] + positions[c * 3 + 2];
      deg[a] += 2;

      sum[b * 3] += positions[a * 3] + positions[c * 3];
      sum[b * 3 + 1] += positions[a * 3 + 1] + positions[c * 3 + 1];
      sum[b * 3 + 2] += positions[a * 3 + 2] + positions[c * 3 + 2];
      deg[b] += 2;

      sum[c * 3] += positions[a * 3] + positions[b * 3];
      sum[c * 3 + 1] += positions[a * 3 + 1] + positions[b * 3 + 1];
      sum[c * 3 + 2] += positions[a * 3 + 2] + positions[b * 3 + 2];
      deg[c] += 2;
    }
    for (let i = 0; i < n; i++) {
      const d = deg[i];
      if (!d) continue;
      const inv = 1 / d;
      positions[i * 3] += factor * (sum[i * 3] * inv - positions[i * 3]);
      positions[i * 3 + 1] += factor * (sum[i * 3 + 1] * inv - positions[i * 3 + 1]);
      positions[i * 3 + 2] += factor * (sum[i * 3 + 2] * inv - positions[i * 3 + 2]);
    }
  };

  pass(lambda);
  pass(mu);
}

// --- Topological & Anatomical QA Gate (VALIDATION.md) ---

export function validateAnatomyMesh(mesh: ExtractedMesh, rig: AnatomyRig): AnatomyQAReport {
  const warnings: string[] = [];
  const n = mesh.vertexCount;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  const edgeCounts = new Map<number, number>();
  const addEdge = (u: number, v: number) => {
    unite(u, v);
    const a = u < v ? u : v;
    const b = u < v ? v : u;
    const k = a * n + b;
    edgeCounts.set(k, (edgeCounts.get(k) ?? 0) + 1);
  };

  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i];
    const b = mesh.indices[i + 1];
    const c = mesh.indices[i + 2];
    if (a === b || b === c || a === c) continue;
    addEdge(a, b);
    addEdge(b, c);
    addEdge(c, a);
  }

  let boundaryEdges = 0;
  let nonManifoldEdges = 0;
  for (const c of edgeCounts.values()) {
    if (c === 1) boundaryEdges++;
    else if (c > 2) nonManifoldEdges++;
  }

  const roots = new Set<number>();
  for (let i = 0; i < n; i++) roots.add(find(i));
  const components = roots.size;

  // Check globe clearance from both eyeball centers
  const { separation, y: oy, z: oz, radius } = rig.orbit;
  let minGlobeClearanceMm = Infinity;
  for (let i = 0; i < n; i++) {
    const px = mesh.positions[i * 3];
    const py = mesh.positions[i * 3 + 1];
    const pz = mesh.positions[i * 3 + 2];
    const d = Math.hypot(Math.abs(px) - separation * 0.5, py - oy, pz - oz) - radius;
    if (d < minGlobeClearanceMm) minGlobeClearanceMm = d;
  }

  if (components !== 1) warnings.push(`Найдено компонент: ${components} (ожидалась 1)`);
  if (boundaryEdges > 0) warnings.push(`Открытых рёбер: ${boundaryEdges}`);
  if (nonManifoldEdges > 0) warnings.push(`Неманифолдных рёбер: ${nonManifoldEdges}`);
  if (minGlobeClearanceMm < 0.2) warnings.push(`Зазор глазного яблока мал: ${minGlobeClearanceMm.toFixed(2)} мм`);

  const ok = components === 1 && boundaryEdges === 0 && nonManifoldEdges === 0 && minGlobeClearanceMm >= 0.2;
  return {
    ok,
    vertices: n,
    triangles: mesh.triangleCount,
    components,
    boundaryEdges,
    nonManifoldEdges,
    minGlobeClearanceMm: Number(minGlobeClearanceMm.toFixed(3)),
    bounds: mesh.bounds,
    warnings,
  };
}

/** Refine an undersampled shell, not its topology. Never delete detached geometry to pass QA. */
export function buildAnatomyHead(rig:AnatomyRig,step=4.5,skinColorHex='#dfb89d'){
 const volume=sampleAnatomyVolume(rig,step),skinStep=Math.min(step,2.5);
 let surface=sampleHeadSkinVolume(rig,skinStep),skinMesh=extractAnatomyLayer(surface,'skin',skinColorHex,(x,y,z)=>evaluateHeadSurfaceLocal(x,y,z,rig)),qa=validateAnatomyMesh(skinMesh,rig);
 if(!qa.ok&&skinStep>1.8){
  surface=sampleHeadSkinVolume(rig,1.8);skinMesh=extractAnatomyLayer(surface,'skin',skinColorHex,(x,y,z)=>evaluateHeadSurfaceLocal(x,y,z,rig));qa=validateAnatomyMesh(skinMesh,rig);
 }
 return {volume,skinMesh,qa};
}

/** Outer skin surface ONLY: internal skull/muscles/cartilage/fat remain pure mathematics; no internal meshes or 7-layer volumes are generated. */
export function buildAnatomyHeadSkinOnly(rig:AnatomyRig,step=3.2,skinColorHex='#dfb89d'){
 const skinStep=Math.max(2.4,Math.min(step,3.4));
 let surface=sampleHeadSkinVolume(rig,skinStep),skinMesh=extractAnatomyLayer(surface,'skin',skinColorHex,(x,y,z)=>evaluateHeadSurfaceLocal(x,y,z,rig)),qa=validateAnatomyMesh(skinMesh,rig);
 if(!qa.ok&&skinStep>2.4){
  surface=sampleHeadSkinVolume(rig,2.4);skinMesh=extractAnatomyLayer(surface,'skin',skinColorHex,(x,y,z)=>evaluateHeadSurfaceLocal(x,y,z,rig));qa=validateAnatomyMesh(skinMesh,rig);
 }
 return {skinMesh,qa};
}

// --- Static glTF 2.0 (.glb) Exporter (compatible with cleanMesh & external DCCs) ---

export function exportAnatomyGLB(mesh: ExtractedMesh): ArrayBuffer {
  const n = mesh.vertexCount;
  // Convert mm -> metres and shift bottom to Y = 0
  const minY = mesh.bounds.min[1];
  const posM = new Float32Array(n * 3);
  const minPos = [Infinity, Infinity, Infinity];
  const maxPos = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    const x = mesh.positions[i * 3] * 0.001;
    const y = (mesh.positions[i * 3 + 1] - minY) * 0.001;
    const z = mesh.positions[i * 3 + 2] * 0.001;
    posM[i * 3] = x;
    posM[i * 3 + 1] = y;
    posM[i * 3 + 2] = z;
    if (x < minPos[0]) minPos[0] = x;
    if (y < minPos[1]) minPos[1] = y;
    if (z < minPos[2]) minPos[2] = z;
    if (x > maxPos[0]) maxPos[0] = x;
    if (y > maxPos[1]) maxPos[1] = y;
    if (z > maxPos[2]) maxPos[2] = z;
  }

  const useU16 = n <= 65535;
  const idxBuf = useU16 ? Uint16Array.from(mesh.indices) : mesh.indices;
  const arrays = [posM, mesh.normals, mesh.colors, idxBuf];

  let byteSize = 0;
  const bufferViews = arrays.map((arr) => {
    const pad = (4 - (byteSize & 3)) & 3;
    byteSize += pad;
    const byteOffset = byteSize;
    byteSize += arr.byteLength;
    return { buffer: 0, byteOffset, byteLength: arr.byteLength };
  });
  const totalBin = (byteSize + 3) & ~3;

  const json = {
    asset: { version: '2.0', generator: 'NanoRig-3D Anatomy v18' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [
      {
        primitives: [
          {
            indices: 3,
            attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 },
          },
        ],
      },
    ],
    buffers: [{ byteLength: totalBin }],
    bufferViews,
    accessors: [
      { type: 'VEC3', count: n, bufferView: 0, componentType: 5126, min: minPos, max: maxPos },
      { type: 'VEC3', count: n, bufferView: 1, componentType: 5126 },
      { type: 'VEC4', count: n, bufferView: 2, componentType: 5123, normalized: true },
      { type: 'SCALAR', count: idxBuf.length, bufferView: 3, componentType: useU16 ? 5123 : 5125 },
    ],
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonPad = (jsonBytes.length + 3) & ~3;
  const totalBytes = 28 + jsonPad + totalBin;
  const out = new ArrayBuffer(totalBytes);
  const dv = new DataView(out);
  const u8 = new Uint8Array(out);

  dv.setUint32(0, 0x46546c67, true); // glTF
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalBytes, true);
  dv.setUint32(12, jsonPad, true);
  dv.setUint32(16, 0x4e4f534a, true); // JSON
  u8.set(jsonBytes, 20);
  for (let i = jsonBytes.length; i < jsonPad; i++) u8[20 + i] = 0x20;

  dv.setUint32(20 + jsonPad, totalBin, true);
  dv.setUint32(24 + jsonPad, 0x004e4942, true); // BIN
  arrays.forEach((arr, i) => {
    u8.set(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), 28 + jsonPad + bufferViews[i].byteOffset);
  });
  return out;
}
