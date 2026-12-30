// Historical paired measurement protocol bridge. Modern morphology
// remains the ANSUR-II conditional model; do not confuse natural
// indentation with the navel-level ANSUR-II waist.
import type {AnatomyParams,SexProfile} from './anatomy.ts';
import {SURFACE_PROTOCOL_FIT} from './surfaceProtocolFit.ts';
const keys=['chestCircumferenceMm','waistCircumferenceMm','hipCircumferenceMm','bodyStatureMm','bodyWeightKg','bodyAgeYears'] as const;
const names=['omphalionMinusNaturalMm','naturalHeightAboveOmphalionMm','underbustCircumferenceMm','bustpointBreadthMm','neckBustpointLengthMm','buttockPointBelowTrochanterMm'] as const;
type Model={cols:readonly number[];mean:readonly number[];sd:readonly number[];targetMean:readonly number[];weights:readonly (readonly number[])[];cvRMSE:readonly number[];};
type Source={n:number;inputQuantiles:readonly (readonly number[])[];targetQuantiles:readonly (readonly number[])[];models:Record<string,Model>;};
export interface SurfaceProtocolReceipt {
 naturalWaistInputMm:number;omphalionSeedMm:number;predicted:Record<typeof names[number],number>;cvRMSE:Record<typeof names[number],number>;outsideHistoricalMarginal:string[];boundedOutputs:string[];sourceN:number;
}
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export function solveSurfaceProtocol(p:AnatomyParams):SurfaceProtocolReceipt|undefined{
 const selected=keys.map(k=>p[k]),mask=selected.reduce((n,v,i)=>n+(v>0?1<<i:0),0);if(!mask)return;
 const src=SURFACE_PROTOCOL_FIT[p.sexProfile] as unknown as Source,m=src.models[String(mask)],x=m.cols.map((i,j)=>(selected[i]-m.mean[j])/m.sd[j]);
 const outsideHistoricalMarginal=m.cols.filter(i=>selected[i]<src.inputQuantiles[i][0]||selected[i]>src.inputQuantiles[i][6]).map(i=>keys[i]),boundedOutputs:string[]=[];
 const predicted=Object.fromEntries(names.map((k,i)=>{const raw=m.targetMean[i]+m.weights[i].reduce((n,w,j)=>n+w*x[j],0),q=src.targetQuantiles[i],value=clamp(raw,q[0],q[6]);if(Math.abs(raw-value)>.001)boundedOutputs.push(k);return [k,value];})) as SurfaceProtocolReceipt['predicted'];
 const cvRMSE=Object.fromEntries(names.map((k,i)=>[k,m.cvRMSE[i]])) as SurfaceProtocolReceipt['cvRMSE'];
 return {naturalWaistInputMm:p.waistCircumferenceMm,omphalionSeedMm:p.waistCircumferenceMm>0?p.waistCircumferenceMm+predicted.omphalionMinusNaturalMm:0,predicted,cvRMSE,outsideHistoricalMarginal,boundedOutputs,sourceN:src.n};
}
export function naturalWaistHistoricalRange(sex:SexProfile){const q=SURFACE_PROTOCOL_FIT[sex].inputQuantiles[1];return [q[0],q[6]] as const;}
