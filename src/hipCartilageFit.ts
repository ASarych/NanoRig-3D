// Numeric native acetabular lunate-domain reference, independent of
// cartilage thickness. Sparse published anchors are not a patient fit.
import type {SexProfile,Vec3} from './anatomy.ts';
import type {AcetabularRim} from './acetabularRim.ts';
import {difference,dot,cross,move,vectorUnit} from './postcranial.ts';
const mul=(a:Vec3,k:number)=>move([0,0,0],a,k),add=(a:Vec3,b:Vec3)=>move(a,b,1),rad=(a:number)=>a*Math.PI/180,deg=(a:number)=>a*180/Math.PI;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export function lunateDomain(q:AcetabularRim,sex:SexProfile){
 // Köhnlein 2009, 66 hips, 16 female / 42 male / 8 unknown:
 // pooled notch 51°, sex mean difference 7.1°. Since the unknown
 // subgroup mean is not published, the known-sex weighted centering
 // at the reported pooled mean is an explicit uncertain approximation.
 const female=sex==='female',notch=51+7.1*(female?42/58:-16/58),half=notch/2;
 // Actual APP and the independently reported acetabular clock tilt
 // (angle of the inferior meridian to the APP plane, not an extra
 // anatomical anteversion rotation).
 const a=q.app.anterior,n=q.normal,ap=difference(a,mul(n,dot(a,n))),L=Math.hypot(...ap),p=vectorUnit(ap);
 let w=vectorUnit(cross(n,p));if(dot(w,q.app.up)>0)w=mul(w,-1);
 const tilt=female?17.9:19.2,phi=Math.asin(clamp(Math.sin(rad(tilt))/L,-1,1)),down=vectorUnit(add(mul(w,Math.cos(phi)),mul(p,Math.sin(phi))));
 let posterior=vectorUnit(cross(n,down));if(dot(posterior,a)>0)posterior=mul(posterior,-1);
 // Textually reported source: articular arc depth >=55° across
 // 10:00–2:00 in 99% male/91% female; mean maximum 76° at 1:00.
 // Full Fig5 digitization was inaccessible. The piecewise shape
 // between these sparse anchors is a numerical interpolation, not
 // additional measured points.
 const anchors=[[half,0],[120,55],[210,76],[240,55],[360-half,0]] as const;
 const value=(angle:number,k:number)=>{
  if(angle<=half||angle>=360-half)return 0;
  for(let i=1;i<anchors.length;i++)if(angle<=anchors[i][0]){
   const [x0,y0]=anchors[i-1],[x1,y1]=anchors[i],t=(angle-x0)/(x1-x0),base=y0+(y1-y0)*t;
   return clamp(base+(i===1||i===4?k*Math.sin(Math.PI*t):0),0,76);
  }return 0;
 };
 // Šalamon 30 specimens: lunate surface 2294 mm²; limbus
 // curvature radius 25.8 mm (full text corrects abstract's label).
 // Normalized hemisphere area is a geometric reference, not OLS
 // from their reported Spearman correlations.
 const targetFraction=2294/(2*Math.PI*25.8**2),fraction=(k:number)=>Array.from({length:720},(_,i)=>Math.sin(rad(value((i+.5)*.5,k)))).reduce((s,x)=>s+x,0)/720;
 let lo=-30,hi=30;for(let i=0;i<36;i++){const v=(lo+hi)/2;if(fraction(v)<targetFraction)lo=v;else hi=v;}
 const coefficient=(lo+hi)/2,depth=(angle:number)=>value(angle,coefficient),
  angle=(v:Vec3)=>{const a=deg(Math.atan2(dot(v,posterior),dot(v,down)));return a<0?a+360:a;};
 return {notchDegrees:notch,tiltDegrees:tilt,down,posterior,targetAreaFraction:targetFraction,analyticAreaFraction:fraction(coefficient),interpolationCoefficient:coefficient,depth,angle,
  contains:(point:Vec3)=>{
   const v=difference(point,q.rimCenter),x=dot(v,q.u)/q.radiusAP,y=dot(v,q.v)/q.radiusSI,r=Math.hypot(x,y),axial=dot(v,q.normal);
   if(r>=.985||r<.12||axial>0)return false;
   const expected=-q.domeDepthMm*Math.sqrt(Math.max(0,1-r*r));
   if(Math.abs(axial-expected)>.65)return false;
   return r>=Math.cos(rad(depth(angle(v))));
  }};
}
