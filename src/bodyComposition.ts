// Same-person measured DXA composition, separate from anthropometric
// geometry. CDC 2017–2018 public adults; runtime contains aggregates only.
import {DXA_COMPOSITION} from './bodyCompositionFit.ts';
import type {AnatomyRig,SexProfile} from './anatomy.ts';
import type {LayerSite} from './skinFit.ts';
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

/** Regional DXA fractions are not direct thickness measurements.
 * They condition the existing independent source SAT residual controls.
 * Preserve the person's explicit global control as a residual. */
export function regionalAdiposity(r:AnatomyRig,site:LayerSite):number{
 const c=r.bodyInverse?.composition,local=site==='hip'||site==='buttock'?r.params.glutealAdiposity??0:0;if(!c)return clamp(r.params.adiposity+local,-1,1);
 const key:CompositionTarget=site==='hip'||site==='buttock'?'gynoidFatPercent':site==='chest'||site==='abdomen'||site==='back'?'trunkFatPercent':
  site.startsWith('upperArm')||site.startsWith('forearm')?'armFatPercent':site.startsWith('thigh')||site.startsWith('calf')?'legFatPercent':'bodyFatPercent';
 return clamp(c.residualControls[key]+r.params.adiposity-c.residualControls.bodyFatPercent+local,-1,1);
}
export function regionalMuscularity(r:AnatomyRig,region:'arm'|'leg'|'trunk'|'head'|'hip'):number{
 const c=r.bodyInverse?.composition;if(!c)return r.params.muscleMass;
 const q=r.params.muscleMass-c.residualControls.appendicularLeanMassIndex;
 // DXA lean in the trunk includes organs and is not measured skeletal
 // muscle; the independently measured bone-volume relation and regional
 // muscle thickness priors stay central unless the user changes muscle.
 return clamp(q+(region==='arm'?c.residualControls.armLeanMassIndex:region==='leg'?c.residualControls.legLeanMassIndex:0),-1,1);
}
