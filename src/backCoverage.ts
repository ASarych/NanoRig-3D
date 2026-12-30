// Local posterior soft-tissue priors from healthy primary ultrasound
// cohorts. These are sites, not a uniform regional skin offset.
import type {AnatomyRig} from './anatomy.ts';
import {regionalAdiposity} from './bodyComposition.ts';
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const smooth=(x:number)=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
export interface BackCoverage {weight:number;meanTotalMm:number;sdMm:number;source:string;}
export function posteriorBackCoverage(r:AnatomyRig,y:number,x:number,angle:number):BackCoverage[]{
 if(Math.sin(angle)>=0)return [];
 const out:BackCoverage[]=[],left=x>=0?'left':'right',abs=Math.abs(x),a=r.vertebrae.find(v=>v.id==='L4')!,b=r.vertebrae.find(v=>v.id==='L5')!,d=a.dimensions,
  // Representative generated facet center, same explicit process
  // geometry used by the spine field. Exact clinical probe offset
  // not given, so this is a local registration proxy, not a measured
  // breadth or an instruction to extend the prior along all lumbar.
  facetX=(d.SCW/2+(left==='left'?d.PDWl:d.PDWr)*.48)*.78,
  lumbarY=(a.center[1]+b.center[1])/2,dy=Math.abs(a.center[1]-b.center[1]),dx=(d.EPWu+d.EPWl)/2,
  w=smooth(1-Math.abs(y-lumbarY)/Math.max(1,dy))*smooth(1-Math.abs(abs-facetX)/Math.max(1,dx*.65)),
  sex=r.params.sexProfile,q=clamp(regionalAdiposity(r,'back'),-1,1),mean=sex==='female'?7.4:5.0,sd=sex==='female'?3.3:1.9;
 if(w>0)out.push({weight:w,meanTotalMm:Math.max(.5,mean+q*sd),sdMm:sd,source:'Lariviere et al. 2021 healthy controls n15F+15M, L4/L5 parasagittal STT, DOI 10.1111/joa.13330'});
 if(sex==='female'){
  const inf=r.shoulderGirdle[left].scapula.world[6],siteY=inf[1]-20,siteX=Math.abs(inf[0]),spanY=Math.abs(r.shoulderGirdle[left].scapula.world[24][1]-inf[1]),
   sw=smooth(1-Math.abs(y-siteY)/Math.max(1,spanY*.36))*smooth(1-Math.abs(abs-siteX)/Math.max(1,(d.EPWu+d.EPWl)*.32));
  if(sw>0)out.push({weight:sw,meanTotalMm:Math.max(.5,7.6+q*1.9),sdMm:1.9,source:'Healthy normative-weight women n58 standing subscapular US, IJERPH 19(23)16230 2022'});
 }
 return out;
}
