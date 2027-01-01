// Same-person measured DXA composition, separate from anthropometric
// geometry. CDC 2017–2018 public adults; runtime contains aggregates only.
import {DXA_COMPOSITION} from './bodyCompositionFit.ts';
import type {AnatomyRig,SexProfile} from './anatomy.ts';
import {distalFatScale, localSAT, type LayerSite} from './skinFit.ts';
export const COMPOSITION_TARGETS=['bodyFatPercent','appendicularLeanMassIndex','armFatPercent','legFatPercent','trunkFatPercent','gynoidFatPercent','armLeanMassIndex','legLeanMassIndex'] as const;
export type CompositionTarget=typeof COMPOSITION_TARGETS[number];
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const mix=(a:number,b:number,f:number)=>a+(b-a)*clamp(f,0,1);
export interface BodyCompositionReceipt {
 source:'NHANES 2017–2018 paired adult DXA';sourceN:number;sourceStrata:number;predictors:{BMI:number;hipToStature:number;ageYears:number;statureCm:number};
 predicted:Record<CompositionTarget,number>;normalBMIReference:Record<CompositionTarget,[number,number,number]>;cvRMSE:Record<CompositionTarget,number>;
 residualControls:Record<CompositionTarget,number>;boundedInputs:string[];boundedOutputs:string[];extrapolated:boolean;
 fatFreeMassIndex:number;estimatedFatKg:number;estimatedFatFreeKg:number;estimatedAppendicularLeanKg:number;
}
const controls=(x:number,q:readonly number[])=>clamp((x-q[1])/Math.max(.001,x<q[1]?q[1]-q[0]:q[2]-q[1]),-1,1);
export function solveDXAComposition(sex:SexProfile,statureMm:number,massKg:number,hipCircumferenceMm:number,ageYears:number):BodyCompositionReceipt|undefined{
 if(!(statureMm>0&&massKg>0&&hipCircumferenceMm>0)||ageYears<20||ageYears>59)return;
 const source=DXA_COMPOSITION[sex],bmi=massKg/(statureMm/1000)**2,
  predictors={BMI:bmi,hipToStature:hipCircumferenceMm/statureMm,ageYears,statureCm:statureMm/10},
  keys=Object.keys(predictors),values=Object.values(predictors),boundedInputs:string[]=[],boundedOutputs:string[]=[];
 const z=values.map((v,i)=>{const range=source.predictorQuantiles[i],value=clamp(v,range[0],range[6]);if(Math.abs(v-value)>1e-6)boundedInputs.push(keys[i]);return (value-source.predictorMean[i])/source.predictorSD[i];});
 const predicted={} as BodyCompositionReceipt['predicted'],normalBMIReference={} as BodyCompositionReceipt['normalBMIReference'],
  cvRMSE={} as BodyCompositionReceipt['cvRMSE'],residualControls={} as BodyCompositionReceipt['residualControls'];
 const normals=source.normalBMIReference,f=(ageYears-normals[0].ageMidpoint)/(normals[1].ageMidpoint-normals[0].ageMidpoint);
 for(let i=0;i<COMPOSITION_TARGETS.length;i++){
  const k=COMPOSITION_TARGETS[i],m=source.models[i],b=[1,...z,z[0]**2],value=m.coef.reduce((v,c,j)=>v+c*b[j],0),bounds=source.targetQuantiles[i],out=clamp(value,bounds[0],bounds[6]);
  if(Math.abs(out-value)>1e-6)boundedOutputs.push(k);
  const q=normals[0].q16_50_84[i].map((a,j)=>mix(a,normals[1].q16_50_84[i][j],f)) as [number,number,number];
  predicted[k]=out;normalBMIReference[k]=q;cvRMSE[k]=m.heldOutRMSE;residualControls[k]=controls(out,q);
 }
 const estimatedFatKg=massKg*predicted.bodyFatPercent/100,estimatedFatFreeKg=massKg-estimatedFatKg;
 return {source:'NHANES 2017–2018 paired adult DXA',sourceN:source.n,sourceStrata:source.strata,predictors,predicted,normalBMIReference,cvRMSE,residualControls,boundedInputs,boundedOutputs,extrapolated:!!(boundedInputs.length||boundedOutputs.length),
  fatFreeMassIndex:estimatedFatFreeKg/(statureMm/1000)**2,estimatedFatKg,estimatedFatFreeKg,estimatedAppendicularLeanKg:predicted.appendicularLeanMassIndex*(statureMm/1000)**2};
}

function localFat(r: AnatomyRig, site: LayerSite) {
  const p = r.params;
  if (site === 'hip' || site === 'buttock') return p.glutealAdiposity ?? 0;
  if (site === 'abdomen') return p.abdominalAdiposity ?? 0;
  if (site === 'chest') return p.chestAdiposity ?? 0;
  if (site === 'back') return p.backAdiposity ?? 0;
  if (site.startsWith('upperArm') || site.startsWith('forearm')) return p.armAdiposity ?? 0;
  if (site.startsWith('thigh')) return p.thighAdiposity ?? 0;
  if (site.startsWith('calf')) return p.calfAdiposity ?? 0;
  return 0;
}
function fatPrior(r: AnatomyRig, site: LayerSite) {
  const c = r.bodyInverse?.composition;
  if (!c) return r.bodyInverse?.controls.adiposity ?? 0;
  const key: CompositionTarget = site === 'hip' || site === 'buttock' ? 'gynoidFatPercent'
    : site === 'chest' || site === 'abdomen' || site === 'back' ? 'trunkFatPercent'
    : site.startsWith('upperArm') || site.startsWith('forearm') ? 'armFatPercent'
    : site.startsWith('thigh') || site.startsWith('calf') ? 'legFatPercent' : 'bodyFatPercent';
  return c.residualControls[key];
}
export function regionalAdiposity(r: AnatomyRig, site: LayerSite): number {
  const base = r.bodyInverse?.controls.adiposity ?? 0;
  const delta = r.recipe ? r.requested.adiposity : r.params.adiposity - base;
  return clamp(fatPrior(r, site) + delta + localFat(r, site), -1, 1);
}

// Some sites have a second measured positive knot. Segment tables end at +1.
export function siteFatControl(r: AnatomyRig, site: LayerSite) {
  const female = r.params.sexProfile === 'female';
  const upper = site === 'abdomen' || site === 'thighFront' || (!female && site === 'chest') ||
    (female && (site === 'hip' || site.startsWith('upperArm'))) ? 2 : 1;
  const prior = site === 'hand' || site === 'foot' ? 0 : fatPrior(r, site);
  const requested = prior + r.requested.adiposity + localFat(r, site);
  return {requested, anchor: clamp(requested, -1, upper)};
}

export function siteFatMm(r: AnatomyRig, site: LayerSite) {
  const sex = r.params.sexProfile;
  if (!r.recipe) return localSAT(sex, site, regionalAdiposity(r, site));
  if (site === 'hand' || site === 'foot') {
    return localSAT(sex, site, fatPrior(r, site)) * distalFatScale(site, r.requested.adiposity);
  }
  const {requested, anchor} = siteFatControl(r, site);
  const mm = localSAT(sex, site, anchor);
  if (requested === anchor) return mm;
  // Explicit editing extrapolation past the last knot, disclosed by inspect.
  return Math.max(.12, mm * (mm / localSAT(sex, site, 0)) ** ((requested - anchor) / anchor));
}

export function regionalMuscularity(r:AnatomyRig,region:'arm'|'leg'|'trunk'|'head'|'hip'):number{
  const c = r.bodyInverse?.composition;
  // Trunk lean includes organs. Only arm and leg priors condition skeletal muscle.
  const prior = c ? region === 'arm' ? c.residualControls.armLeanMassIndex
    : region === 'leg' ? c.residualControls.legLeanMassIndex : 0 : r.bodyInverse?.controls.muscleMass ?? 0;
  if (r.recipe) return prior + r.requested.muscleMass;
  if (!c) return r.params.muscleMass;
  return clamp(prior + r.params.muscleMass - c.residualControls.appendicularLeanMassIndex, -1, 1);
}
