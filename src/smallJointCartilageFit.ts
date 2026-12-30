// Independent adult primary measurements. Numeric facts only; sources
// and measurement limitations are in docs/anatomy/SMALL_JOINT_CARTILAGE.md.
import type {SexProfile} from './anatomy.ts';
// Cipolletta et al. 2021 Table VI, 1,341 metacarpal heads without
// source US abnormalities, age groups 18–30,31–45,46–65. Digits 2–5.
export const MCP_HEAD_THICKNESS={male:[[.73,.68,.65,.70],[.73,.67,.64,.67],[.69,.63,.63,.65]],female:[[.70,.64,.62,.63],[.65,.54,.53,.59],[.64,.57,.57,.57]]} as const;
export const PIP_CARTILAGE={proximalCondyles:.43,middleBase:.40} as const; // Podolsky 2011, 48 finger surfaces
export const THUMB_CMC_CARTILAGE={trapezium:.8,metacarpal:.7} as const; // Koff 2003 normal fresh-frozen subgroup
export const TOE3_CARTILAGE={proximalCondyle:.26,middleBase:.28,middleCondyle:.20} as const; // Podolsky 2011
export const SI_CARTILAGE={sacral:1.81,iliac:.80} as const; // McLauchlan/Gardner 2002
export const MCP_RECIPROCAL_PRIOR=.60; // hrMRI adult single layer, 2/3 digit female controls
// Existing normalized artistic age control is not an individual's age
// in years. Map its neutral/young/older reference to measured groups.
export function mcpHeadThickness(sex:SexProfile,age:number,digit:number){
 const q=MCP_HEAD_THICKNESS[sex],i=Math.max(0,Math.min(3,digit-1)),a=Math.max(-1,Math.min(1,age));
 return a<0?q[1][i]+(-a)*(q[0][i]-q[1][i]):q[1][i]+a*(q[2][i]-q[1][i]);
}
export function mcpNominalGap(sex:SexProfile,age:number,digit:number){
 return digit===0?1:mcpHeadThickness(sex,age,digit)+MCP_RECIPROCAL_PRIOR+.16;
}
export const THUMB_CMC_NOMINAL_GAP=THUMB_CMC_CARTILAGE.trapezium+THUMB_CMC_CARTILAGE.metacarpal+.16;
