import { MANDIBLE_FIT } from './mandibleFit.ts';
import type { SexProfile, Vec3 } from './anatomy.ts';

type JawControls = { jawSpan: number; jaw: number; ramus: number; jawDepth: number };
type Landmark = (typeof MANDIBLE_FIT.landmarks)[number];

export interface MandibleTargets {
  condylarSpan: number; // Cs-Cs distance
  gonialSpan: number; // projected Go-Go onto condylar axis
  ramusHeight: number; // Go midpoint to Cs midpoint vertical projection
  alveolarDepth: number; // infradentale projection on local anteroposterior axis
  landmarks: Record<Landmark, Vec3>; // symmetric, in jaw-local frame
}

export function mandibleTargets(profile: SexProfile, q: JawControls): MandibleTargets {
  const [lo, mid, hi] = MANDIBLE_FIT.widthPercentilesMm[profile];
  const k = profile === 'male' ? 0 : 1;
  const x = [q.jawSpan,q.jaw,q.ramus,q.jawDepth].map((v,i) => {
    if (!Number.isFinite(v) || Math.abs(v)>1) throw new Error('Invalid mandibular control');
    return mid[i]+v*(v<0 ? mid[i]-lo[i] : hi[i]-mid[i]);
  });
  const center = MANDIBLE_FIT.inputCenters[k], out = MANDIBLE_FIT.outputCenters[k];
  const flat = out.map((v,j) => v+x.reduce((sum,a,i) => sum+(a-center[i])*MANDIBLE_FIT.slopes[i][j],0));
  const landmarks = Object.fromEntries(MANDIBLE_FIT.landmarks.map((name,i) =>
    [name, flat.slice(i*3,i*3+3) as Vec3])) as Record<Landmark,Vec3>;
  landmarks.gonion = [x[1]/2,-x[2],0];
  landmarks.infradentale[2] = x[3];
  return {condylarSpan:x[0],gonialSpan:x[1],ramusHeight:x[2],alveolarDepth:x[3],landmarks};
}

/** Transfer intrinsic CT shape without scaling. Cross-study cranial placement is a proxy:
 * anchor the superior condylion midpoint and orient the alveolar ray toward maxillary prosthion.
 * This cannot determine dental occlusion or the patient-specific TMJ center. */
export function placeMandible(m: MandibleTargets, top: Vec3, prosthion: Vec3, pivot: Vec3, opening: number) {
  const id = m.landmarks.infradentale;
  const neutral = Math.atan2(id[1],id[2])-Math.atan2(prosthion[1]-top[1],prosthion[2]-top[2]);
  const c = Math.cos(neutral),s = Math.sin(neutral),co = Math.cos(opening),so=Math.sin(opening);
  const place = (local: Vec3, side: number = 1, pose = 1): Vec3 => {
    const y=top[1]+local[1]*c-local[2]*s, z=top[2]+local[1]*s+local[2]*c;
    const dy=y-pivot[1],dz=z-pivot[2];
    if(pose===0) return [side*local[0],y,z];
    return [side*local[0],pivot[1]+dy*co-dz*so,pivot[2]+dy*so+dz*co];
  };
  return {place, neutral};
}
