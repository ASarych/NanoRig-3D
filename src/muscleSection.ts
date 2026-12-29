// Source anatomical muscle sections store factors in polar ray angles
// about the measured section centroid, not ellipse-parametric angles.
export function muscleSectionPoint(a:number,b:number,theta:number,outline?:readonly number[]):[number,number]{
 const c=Math.cos(theta),s=Math.sin(theta);
 if(!outline?.length)return [a*c,b*s];
 const x=((theta/(2*Math.PI))%1+1)%1*outline.length,i=Math.floor(x),t=x-i,
  factor=outline[i]*(1-t)+outline[(i+1)%outline.length]*t,
  radius=factor/Math.hypot(c/a,s/b);
 return [radius*c,radius*s];
}
/** Preserve each measured oriented cross-sectional area independently.
 * A polar outline factor is not area normalized merely because the
 * underlying equivalent ellipse has the measured area. */
export function measuredMuscleSectionAxes(area:number,aspect:number,outline?:readonly number[]):[number,number]{
 const a=Math.sqrt(area*aspect/Math.PI),b=Math.sqrt(area/(aspect*Math.PI));
 if(!outline?.length)return [a,b];
 const pts=outline.map((_,j)=>muscleSectionPoint(a,b,2*Math.PI*j/outline.length,outline));
 let actual=0;for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[(i+1)%pts.length];actual+=p[0]*q[1]-q[0]*p[1];}
 const k=Math.sqrt(area/Math.max(1e-12,Math.abs(actual)*.5));
 return [a*k,b*k];
}
