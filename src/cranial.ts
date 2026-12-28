// Physical measurement targets derived from osteometry, in mm. Geometry mappings remain proxies.
import { CRANIAL_PROFILES, CRANIAL_FITS } from './cranialFit.ts';

export type CranialAxis = 'XCB' | 'BBH' | 'GOL';
type CranialTarget = keyof typeof CRANIAL_FITS;
export type CranialMeasurements = Record<CranialAxis | CranialTarget, number>;
type Profile = keyof typeof CRANIAL_PROFILES;
type AxisControls = { breadth: number; vault: number; length: number };

export function cranialTargets(profile: Profile, controls: AxisControls): CranialMeasurements {
  const [lo, mid, hi] = CRANIAL_PROFILES[profile];
  const axis = [controls.breadth, controls.vault, controls.length].map((q, i) => {
    if (!Number.isFinite(q) || Math.abs(q) > 1) throw new Error('Cranial control outside [-1, 1]');
    return mid[i] + q * (q < 0 ? mid[i] - lo[i] : hi[i] - mid[i]);
  });
  const k = profile === 'male' ? 0 : 1;
  const result = { XCB: axis[0], BBH: axis[1], GOL: axis[2] } as CranialMeasurements;
  for (const name of Object.keys(CRANIAL_FITS) as CranialTarget[]) {
    const [model, dimension, centers, axisCenters, slope] = CRANIAL_FITS[name];
    const center = centers[k], x = axisCenters[k];
    result[name] = String(model) === 'axis' ? center * axis[dimension] / x[dimension]
      : center + slope.reduce<number>((sum, w, i) => sum + w * (axis[i] - x[i]), 0);
  }
  return result;
}

/** A normalized independent morph can select a deviation from the conditional prediction.
 * The interval is empirical held-out residual quantiles, not a clinical tolerance. */
export function cranialResidual(name: CranialTarget, q: number): number {
  if (!Number.isFinite(q) || Math.abs(q) > 1) throw new Error('Cranial residual outside [-1, 1]');
  const residual = CRANIAL_FITS[name][6];
  return q < 0 ? -q * residual[0] : q * residual[1];
}

/** Anatomical midsagittal triangle: exact BNL, NPH and BPL distances.
 * The orientation of the basion–nasion axis is still an engineering prior. */
export function maxillaryLandmarks(nasion: [number, number, number], m: CranialMeasurements,
                                  sy: number, sz: number) {
  const axisNorm = Math.hypot(20 * sy, 100 * sz);
  const uy = -20 * sy / axisNorm, uz = -100 * sz / axisNorm;
  if (!(Math.abs(m.BNL - m.NPH) < m.BPL && m.BPL < m.BNL + m.NPH)) {
    throw new Error('Inconsistent basion-nasion-prosthion distances');
  }
  const a = (m.BNL ** 2 + m.NPH ** 2 - m.BPL ** 2) / (2 * m.BNL);
  const h = Math.sqrt(m.NPH ** 2 - a ** 2);
  const basion: [number, number, number] = [0, nasion[1] + uy * m.BNL, nasion[2] + uz * m.BNL];
  const prosthion: [number, number, number] = [0, nasion[1] + uy * a + uz * h, nasion[2] + uz * a - uy * h];
  return { basion, prosthion };
}
