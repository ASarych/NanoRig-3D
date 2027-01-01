// Conditional inverse of same-person living anthropometry. This is a
// distribution-conditioned prior, not deterministic individual anatomy.
import {solveDXAComposition,type BodyCompositionReceipt} from './bodyComposition.ts';
import {INVERSE_KEYS,INVERSE_FIT} from './bodyInverseFit.ts';
import {solveSurfaceProtocol,naturalWaistHistoricalRange,type SurfaceProtocolReceipt} from './surfaceProtocol.ts';
import {FEMALE_SKIN_REFERENCE} from './femaleSkinFit.ts';
import type {AnatomyParams,AnatomyRig} from './anatomy.ts';
import type {PostcranialMeasurements} from './postcranial.ts';
import {INVERSE_OSTEO_AXES,INVERSE_OSTEO_LIMITS,INVERSE_OSTEO_TARGETS} from './bodyInverseOsteoFit.ts';
export type InverseKey=(typeof INVERSE_KEYS)[number];
const inputs=['chestCircumferenceMm','waistCircumferenceMm','hipCircumferenceMm','bodyStatureMm','bodyWeightKg','bodyAgeYears'] as const;
const ix=(key:InverseKey)=>INVERSE_KEYS.indexOf(key),clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
function solve(A:number[][],b:number[]){
 const n=b.length,M=A.map((a,i)=>[...a,b[i]]);
 for(let i=0;i<n;i++){let j=i;for(let k=i+1;k<n;k++)if(Math.abs(M[k][i])>Math.abs(M[j][i]))j=k;[M[i],M[j]]=[M[j],M[i]];const v=M[i][i];if(Math.abs(v)<1e-10)throw new Error('Singular body inverse input covariance');for(let k=i;k<=n;k++)M[i][k]/=v;for(let j=0;j<n;j++)if(j!==i){const q=M[j][i];for(let k=i;k<=n;k++)M[j][k]-=q*M[i][k];}}
 return M.map(a=>a[n]);
}
export interface BodyInverseReceipt {
 inputs:Partial<Record<InverseKey,number>>;sourceInputs:Partial<Record<InverseKey,number>>;surfaceProtocol:SurfaceProtocolReceipt;predicted:Record<InverseKey,number>;conditionalSD:Record<InverseKey,number>;
 inputDistance:number;sourceDistance95:number;outsideMarginal:InverseKey[];clippedPredictions:InverseKey[];
 extrapolated:boolean;controls:{femurLength:number;humerusLength:number;pelvicBreadth:number;breadth:number;length:number;ribWeight:number;ribAge:number;adiposity:number;muscleMass:number};
 skeletalCalibration?:{initial:PhysicalAxes;final:PhysicalAxes;initialLandmarkResidualMm:Record<string,number>;finalLandmarkResidualMm:Record<string,number>;bounded:string[]};
 spineAxialScale:number;pelvisSuperiorHeightMm?:number;bodyFatPercentPrior:number;fatFreeMassIndexPrior:number;compositionSEEPercent:number;composition?:BodyCompositionReceipt;compositionSource:string;shapePreferences?:Partial<Record<InverseKey,{control:number;conditionalMeanMm:number;conditionalSdMm:number;requestedMm:number}>>;automaticShapeAnchors?:Partial<Record<InverseKey,number>>;
}
const normalized=(value:number,lo:number,med:number,hi:number)=>clamp((value-med)/Math.max(.001,value<med?med-lo:hi-med),-1,1);
// Draw only validated free coordinates. Age and BMI keep their explicit protocols.
function sampleResiduals(seed: number, corr: readonly (readonly number[])[], selected: number[],
  cov: number[][], valid: string) {
  const free = INVERSE_KEYS.flatMap((k,i) =>
    k !== 'bmi' && k !== 'ageYears' && !selected.includes(i) && valid[i] === '1' ? [i] : []);
  const residuals = Array<number>(INVERSE_KEYS.length).fill(0);
  const rows: number[][] = [], z: number[] = [];
  function uniform() {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return (((t ^ (t >>> 14)) >>> 0) + .5) / 4294967296;
  }
  for (const [i, a] of free.entries()) {
    const weights = solve(cov, selected.map(k => corr[a][k])), row: number[] = [];
    // Cholesky of R_UU - R_UK * inv(R_KK) * R_KU. Some landmarks are linearly dependent.
    for (let j = 0; j <= i; j++) {
      const b = free[j];
      let v = corr[a][b] - weights.reduce((sum, w, k) => sum + w * corr[b][selected[k]], 0);
      for (let k = 0; k < j; k++) v -= row[k] * (j === i ? row[k] : rows[j][k]);
      if (i === j && v < -1e-6) throw Error('Invalid conditional covariance at ' + INVERSE_KEYS[a]);
      row.push(i === j ? (v < 1e-8 ? 0 : Math.sqrt(v)) : rows[j][j] ? v / rows[j][j] : 0);
    }
    rows.push(row);
    z.push(Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform()));
    residuals[a] = row.reduce((sum, v, k) => sum + v * z[k], 0);
  }
  return residuals;
}
export function solveBodyInverse(p:AnatomyParams, seed?: number):BodyInverseReceipt|undefined{
 const mask=inputs.reduce((s,k,i)=>s+(p[k]>0?1<<i:0),0);if(!mask)return;
 const protocol=solveSurfaceProtocol(p)!,sourceValue=(i:number)=>i===1&&p.waistCircumferenceMm>0?protocol.omphalionSeedMm:p[inputs[i]];
 const fit=INVERSE_FIT[p.sexProfile],baseSelected=inputs.flatMap((k,i)=>p[k]>0?[i]:[]),
  corr=fit.correlation as readonly(readonly number[])[],mean=fit.mean as readonly number[],sd=fit.sd as readonly number[],quant=fit.quantiles as readonly(readonly number[])[],
  baseCov=baseSelected.map(i=>baseSelected.map(j=>corr[i][j])),baseZ=baseSelected.map(i=>(sourceValue(i)-mean[i])/sd[i]),baseW=solve(baseCov,baseZ),
  shapePreferences={} as NonNullable<BodyInverseReceipt['shapePreferences']>,shapeValues=new Map<number,number>(),anchored=new Map<number,number>();
 let shapeMask=mask;
 const choices=[['biacromialbreadth',p.shoulderBreadthControl],['hipbreadth',p.hipBreadthControl]] as const;
 // Width-only preference should preserve the same body scale rather
 // than gaining narrow shoulders simply by shrinking the entire person.
 // If height/mass were not supplied, use the already conditioned
 // automatic estimates as latent anchors, disclosed separately.
 if(choices.some(q=>q[1]!==0))for(const i of [3,4])if(!baseSelected.includes(i)){
  const d=baseSelected.map(v=>corr[i][v]),v=clamp(mean[i]+sd[i]*d.reduce((n,x,j)=>n+x*baseW[j],0),quant[i][1],quant[i][5]);
  anchored.set(i,v);shapeMask|=1<<i;
 }
 const shapeBase=baseSelected.concat([...anchored.keys()]),shapeRead=(i:number)=>anchored.get(i)??sourceValue(i),
  shapeCov=shapeBase.map(i=>shapeBase.map(j=>corr[i][j])),shapeZ=shapeBase.map(i=>(shapeRead(i)-mean[i])/sd[i]),shapeW=solve(shapeCov,shapeZ);
 for(let j=0;j<choices.length;j++){const [k,control]=choices[j];if(!control)continue;const i=ix(k),d=shapeBase.map(v=>corr[i][v]),
  center=mean[i]+sd[i]*d.reduce((n,v,k)=>n+v*shapeW[k],0),spread=sd[i]*Math.sqrt(Math.max(0,1-solve(shapeCov,d).reduce((n,v,k)=>n+v*d[k],0))),
  requestedMm=clamp(center+1.6448536269514722*control*spread,quant[i][1],quant[i][5]);
  shapeMask|=1<<(6+j);shapeValues.set(i,requestedMm);shapePreferences[k]={control,conditionalMeanMm:center,conditionalSdMm:spread,requestedMm};
 }
 const selected=shapeBase.concat([...shapeValues.keys()]),read=(i:number)=>shapeValues.get(i)??anchored.get(i)??sourceValue(i),valid=fit.use[String(shapeMask) as keyof typeof fit.use],
  cov=selected.map(i=>selected.map(j=>corr[i][j])),z=selected.map(i=>(read(i)-mean[i])/sd[i]),w=solve(cov,z),
  requested={} as Partial<Record<InverseKey,number>>,sourceInputs={} as Partial<Record<InverseKey,number>>,predicted={} as Record<InverseKey,number>,conditionalSD={} as Record<InverseKey,number>,outsideMarginal:InverseKey[]=[],clippedPredictions:InverseKey[]=[];
 for(const i of selected){const key=INVERSE_KEYS[i],v=shapeValues.get(i)??anchored.get(i)??p[inputs[i]],sv=read(i);if(!anchored.has(i))requested[key]=v;sourceInputs[key]=sv;const q=i===1?naturalWaistHistoricalRange(p.sexProfile):[quant[i][0],quant[i][6]];if(v<q[0]||v>q[1]||sv<quant[i][0]||sv>quant[i][6])outsideMarginal.push(key);}
 const noise = seed === undefined ? undefined : sampleResiduals(seed, corr, selected, cov, valid);
 for(let i=0;i<INVERSE_KEYS.length;i++){
  const key=INVERSE_KEYS[i],isInput=selected.includes(i),use=valid[i]==='1',d=selected.map(j=>corr[i][j]);
  const center = mean[i] + (use ? sd[i] * d.reduce((s,v,j) => s + v*w[j], 0) : 0);
  const raw = isInput ? read(i) : center + sd[i] * (noise?.[i] ?? 0);
  const value = isInput ? raw : clamp(raw,quant[i][1],quant[i][5]);
  predicted[key]=value;if(!isInput&&Math.abs(value-raw)>.001)clippedPredictions.push(key);
  const v=use?1-solve(cov,d).reduce((s,q,j)=>s+q*d[j],0):1;conditionalSD[key]=isInput?0:sd[i]*Math.sqrt(Math.max(0,v));
 }
 // Age is not identified by circumference. Use an explicit mature age
 // or, without one, the source median as a declared demographic prior.
 const age=p.bodyAgeYears||quant[ix('ageYears')][3];predicted.ageYears=age;conditionalSD.ageYears=p.bodyAgeYears?0:sd[ix('ageYears')];
 const q=(k:InverseKey,v=predicted[k])=>{const a=quant[ix(k)];return normalized(v,a[2],a[3],a[4]);};
 const bmi=predicted.weightkg/(predicted.stature/1000)**2,sex=p.sexProfile==='male'?1:0;
 const fat=(b:number)=>clamp(1.2*b+.23*age-10.8*sex-5.4,2,70),ffmi=(b:number)=>b*(1-fat(b)/100),
  composition=solveDXAComposition(p.sexProfile,predicted.stature,predicted.weightkg,predicted.buttockcircumference,age),bf=composition?.predicted.bodyFatPercent??fat(bmi),lean=composition?.fatFreeMassIndex??ffmi(bmi),bmiQ=quant[ix('bmi')];
 predicted.bmi=bmi;
 const weight=p.sexProfile==='female'?[52,72,123]:[63.3,86,132.2];
 const controls={femurLength:q('femurLandmarkLength'),humerusLength:q('humerusLandmarkLength'),pelvicBreadth:q('bicristalbreadth'),breadth:q('headbreadth'),length:q('headlength'),
  ribWeight:normalized(predicted.weightkg,weight[0],weight[1],weight[2]),ribAge:normalized(age,20,50,90),
  adiposity:composition?.residualControls.bodyFatPercent??normalized(bf,fat(bmiQ[2]),fat(bmiQ[3]),fat(bmiQ[4])),muscleMass:composition?.residualControls.appendicularLeanMassIndex??normalized(lean,ffmi(bmiQ[2]),ffmi(bmiQ[3]),ffmi(bmiQ[4]))};
 const inputDistance=Math.sqrt(w.reduce((a,b,i)=>a+b*z[i],0)),sourceDistance95=fit.distance95[String(shapeMask) as keyof typeof fit.distance95];
 // Independent measured HRA female superior crest-to-hip center:
 // single adult reference 150.1116 mm; FAA small female 119 mm.
 // External paired iliocristale–trochanter height is a registration
 // proxy, bounded by these two actual reference geometries rather
 // than unconstrained whole-pelvis scaling.
 const pelvisSuperiorHeightMm=p.sexProfile==='female'?clamp(predicted.iliocristaleheight-predicted.trochanterionheight,119,FEMALE_SKIN_REFERENCE.crestY-FEMALE_SKIN_REFERENCE.hipY):undefined;
 return {inputs:requested,sourceInputs,surfaceProtocol:protocol,predicted,conditionalSD,inputDistance,sourceDistance95,outsideMarginal,clippedPredictions,extrapolated:outsideMarginal.length>0||inputDistance>sourceDistance95||clippedPredictions.length>0||protocol.outsideHistoricalMarginal.length>0||protocol.boundedOutputs.length>0||!!composition?.extrapolated,
  controls,pelvisSuperiorHeightMm,spineAxialScale:predicted.torsoLandmarkLength/quant[ix('torsoLandmarkLength')][3],bodyFatPercentPrior:bf,fatFreeMassIndexPrior:lean,compositionSEEPercent:composition?.cvRMSE.bodyFatPercent??4.1,composition,shapePreferences,automaticShapeAnchors:Object.fromEntries([...anchored.entries()].map(([i,v])=>[INVERSE_KEYS[i],v])),compositionSource:composition?'paired CDC NHANES 2017–2018 DXA':'Deurenberg adult fallback outside DXA age domain'};
}
export function effectiveBodyParameters(p:AnatomyParams,w?:BodyInverseReceipt):AnatomyParams{
 if(!w)return p;
 // Existing morph values remain independent residual deviations from
 // the inferred profile; zero is the conditional central estimate.
 const out={...p};for(const k of Object.keys(w.controls) as (keyof typeof w.controls)[])out[k]=clamp(p[k]+w.controls[k],-1,1);return out;
}

export type PhysicalAxes=Record<(typeof INVERSE_OSTEO_AXES)[number],number>;
export function inverseOsteometricTargets(p:AnatomyParams,a:PhysicalAxes):PostcranialMeasurements{
 const sex=p.sexProfile==='male'?0:1,x=INVERSE_OSTEO_AXES.map(k=>a[k]),out={...a} as PostcranialMeasurements;
 for(const k of Object.keys(INVERSE_OSTEO_TARGETS) as (keyof typeof INVERSE_OSTEO_TARGETS)[]){
  const [n,centers,means,weights]=INVERSE_OSTEO_TARGETS[k],w=weights as readonly number[],c=centers[sex] as readonly number[];
  out[k]=means[sex]+w.reduce((s,v,i)=>s+v*(x[i]-c[i]),0);
  if(!(out[k]>0))throw new Error('Invalid inverse osteometric target '+k);
 }
 return out;
}
const axes=(r:AnatomyRig)=>Object.fromEntries(INVERSE_OSTEO_AXES.map(k=>[k,r.postcranial[k]])) as PhysicalAxes;
export function superiorIliacCrestY(r:AnatomyRig){
 // Use the actual superior portion of the generated iliac crest, not
 // the more lateral and lower BIB landmark. The ANSUR measurement
 // height is a skin landmark, so the skeletal point remains a proxy.
 const ids=[330,333,336,339,342,345,348,351,354,357,360];
 return r.body.pelvis[1]+Math.max(...ids.map(k=>r.pelvisAnatomy.points[k][1]));
}
export function actualAnthropometricProxies(r:AnatomyRig){
 const b=r.body.left,rad=r.longBones.find(q=>q.id==='left.radius')!,fib=r.pairedBones.find(q=>q.id==='left.fibula')!,acro=r.shoulderGirdle.left.scapula.world[24],norm=Math.hypot(...fib.distal.map((v,i)=>v-fib.proximal[i])),
  lateralTipY=fib.distal[1]+(fib.distal[1]-fib.proximal[1])*fib.distalOffset/norm;
 return {femurLandmarkLength:b.trochanter[1]-b.knee[1],tibialLandmarkLength:b.knee[1]-lateralTipY,
  humerusLandmarkLength:Math.hypot(...acro.map((v,i)=>v-rad.proximal[i])),radialestylionlength:rad.lengthMm-rad.proximalOffset,
  torsoLandmarkLength:r.body.neckBase[1]-superiorIliacCrestY(r),bicristalbreadth:r.postcranial.BIB,stature:r.statureProxyMm};
}
export function refinePhysicalAxes(p:AnatomyParams,r:AnatomyRig,w:BodyInverseReceipt){
 const initial=axes(r),next={...initial},limits=INVERSE_OSTEO_LIMITS[p.sexProfile],actual=actualAnthropometricProxies(r),bounded:string[]=[];
 const residual=(k:keyof typeof actual)=>w.predicted[k]-actual[k],fit=(k:keyof PhysicalAxes,value:number)=>{const q=limits.axes[INVERSE_OSTEO_AXES.indexOf(k)],b=clamp(value,q[0],q[4]);if(Math.abs(b-value)>.01)bounded.push(k);next[k]=b;};
 // The generative joint coordinates are direct proxies, not identical
 // radiographic external landmarks. Unit-gain correction follows the
 // known physical length coordinate and remains inside osteometric bounds.
 if(!p.femurLength){fit('FBL',initial.FBL+residual('femurLandmarkLength'));fit('TML',initial.TML+residual('tibialLandmarkLength'));}
 if(!p.humerusLength){fit('HML',initial.HML+residual('humerusLandmarkLength'));fit('RML',initial.RML+residual('radialestylionlength'));}
 // Both joint indices constrained to observed complete cases (p01-p99).
 for(let i=0;i<3;i++){
  const fml=inverseOsteometricTargets(p,next).FML,crural=clamp(next.TML,fml*limits.crural[0],fml*limits.crural[4]),brachial=clamp(next.RML,next.HML*limits.brachial[0],next.HML*limits.brachial[4]);
  if(Math.abs(crural-next.TML)>.001&&!bounded.includes('crural'))bounded.push('crural');if(Math.abs(brachial-next.RML)>.001&&!bounded.includes('brachial'))bounded.push('brachial');fit('TML',crural);fit('RML',brachial);
 }
 const q=INVERSE_FIT[p.sexProfile].quantiles[ix('torsoLandmarkLength')],scale=w.spineAxialScale*w.predicted.torsoLandmarkLength/actual.torsoLandmarkLength,
   newScale=clamp(scale,q[1]/q[3],q[5]/q[3]);if(Math.abs(newScale-scale)>.001)bounded.push('spineAxialScale');w.spineAxialScale=newScale;
 w.skeletalCalibration={initial,final:next,initialLandmarkResidualMm:Object.fromEntries(Object.keys(actual).map(k=>[k,residual(k as keyof typeof actual)])),finalLandmarkResidualMm:{},bounded:[...new Set(bounded)]};
 return next;
}
export function recordFinalSkeletalCalibration(r:AnatomyRig){const w=r.bodyInverse;if(!w?.skeletalCalibration)return;const a=actualAnthropometricProxies(r);w.skeletalCalibration.final=axes(r);w.skeletalCalibration.finalLandmarkResidualMm=Object.fromEntries(Object.entries(a).map(([k,v])=>[k,w.predicted[k as InverseKey]-v]));}
