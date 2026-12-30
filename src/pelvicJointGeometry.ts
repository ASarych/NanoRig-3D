// Actual FAA source articular landmark domains in pelvis-local mm.
import type {PelvisAnchors} from './pelvis.ts';
import type {Vec3} from './anatomy.ts';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
type Point=[number,number];

export function polygonDistance(outline:Point[],y:number,z:number){
 let inside=false,d=Infinity;
 for(let j=0;j<outline.length;j++){
  const a=outline[j],b=outline[(j+1)%outline.length];
  const dy=b[0]-a[0],dz=b[1]-a[1],u=clamp(((y-a[0])*dy+(z-a[1])*dz)/Math.max(1e-8,dy*dy+dz*dz),0,1),ey=y-a[0]-u*dy,ez=z-a[1]-u*dz;
  d=Math.min(d,ey*ey+ez*ez);
  if((a[0]>y)!==(b[0]>y)&&z<a[1]+(y-a[0])*(b[1]-a[1])/(b[0]-a[0]))inside=!inside;
 }
 return (inside?-1:1)*Math.sqrt(d);
}
function contour(points:Point[],steps=6){
 // Closed Catmull–Rom interpolation through actual named landmarks.
 const out:Point[]=[];
 for(let i=0;i<points.length;i++){
  const a=points[(i+points.length-1)%points.length],b=points[i],c=points[(i+1)%points.length],d=points[(i+2)%points.length];
  for(let j=0;j<steps;j++){const t=j/steps,t2=t*t,t3=t2*t;
   out.push([0,1].map(k=>.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3)) as Point);
  }
 }return out;
}
const area=(q:Point[])=>Math.abs(q.reduce((n,a,i)=>n+a[0]*q[(i+1)%q.length][1]-a[1]*q[(i+1)%q.length][0],0))/2;
export function sacroiliacFacet(p:PelvisAnchors){
 const points=p.points,ids=[267,270,273,276,279,282,264],boundary=ids.map(i=>[points[i][1],points[i][2]] as Point),outline=contour(boundary),c=points[261];
 const inPlane=[...ids,261].map(i=>points[i]);
 const lateralX=(y:number,z:number)=>{let n=0,w=0;for(const q of inPlane){const a=1/(.35+(y-q[1])**2+(z-q[2])**2);n+=Math.abs(q[0])*a;w+=a;}return n/w;};
 // Measured source midpoint 261 is an interior reference, not a
 // fabricated polygon boundary. The seven actual margin landmarks
 // define the auricular outline in the sagittal projection.
 return {center:[Math.abs(c[0]),c[1],c[2]] as Vec3,outline,lateralX,projectedAreaMm2:area(outline),distance:(y:number,z:number)=>polygonDistance(outline,y,z),
  bounds: [Math.min(...outline.map(q=>q[0])),Math.max(...outline.map(q=>q[0])),Math.min(...outline.map(q=>q[1])),Math.max(...outline.map(q=>q[1]))] as const,
  ids};
}
export function pubicFacet(p:PelvisAnchors){
 const q=p.points,ids=[183,426,423,429],points=ids.map(i=>q[i]),outline=contour(points.map(q=>[q[1],q[2]] as Point),8),
  center:Vec3=[points.reduce((n,q)=>n+q[0],0)/4,points.reduce((n,q)=>n+q[1],0)/4,points.reduce((n,q)=>n+q[2],0)/4],
  male=p.sex==='male',discRange=male?[2.4,4.5]:[2.2,4.2],discTarget=(discRange[0]+discRange[1])/2,hy=.3,half=(discTarget+2*hy)/2,min=(discRange[0]+2*hy)/2;
 // The four actual FAA points include superior/inferior ends and
 // anterior/posterior facet margins. Their lateral coordinates
 // determine relative curvature/wedge. Recenter only the measured
 // disc-thickness reference so the two bones do not touch.
 const originalX=(y:number,z:number)=>{
  let sum=0,w=0;for(const q of points){const h=1/(.35+(y-q[1])**2+(z-q[2])**2);sum+=Math.abs(q[0])*h;w+=h;}return sum/w;
 };
 const xref=originalX(center[1],center[2]),medialX=(y:number,z:number)=>clamp(half+originalX(y,z)-xref,min,(discRange[1]+2*hy)/2);
 return {center,points,outline,projectedAreaMm2:area(outline),distance:(y:number,z:number)=>polygonDistance(outline,y,z),ids,medialX,discTargetMm:discTarget,discRangeMm:discRange,hyalineTargetMm:hy,
  discCraniocaudalReferenceMm:male?42.15:36.85,discAPReferenceMm:male?18.8:15.0,centralGapTargetMm:2*half};
}
