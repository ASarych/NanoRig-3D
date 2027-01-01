// Exact conservative angular rejection for radial ray/segment queries.
// The ray intersection itself is unchanged. An angular bin can only
// omit segments whose (optionally extended) positive cone cannot
// intersect ANY direction in the bin. Near-origin and antipodal
// segments are deliberately unclassified, hence tested everywhere.
const TAU=2*Math.PI;
function span(x:number,y:number,a:number,b:number,n:number,extension:number):[number,number]{
 const dx=a-x,dy=b-y,p=x-extension*dx,q=y-extension*dy,u=a+extension*dx,v=b+extension*dy,
  m=Math.hypot(p,q),k=Math.hypot(u,v);
 if(!(m>1e-7&&k>1e-7))return [0,n-1];
 const s=Math.atan2(q,p),d=Math.atan2(p*v-q*u,p*u+q*v);
 if(!Number.isFinite(d)||Math.abs(d)>Math.PI-1e-6)return [0,n-1];
 // A full neighboring bin on each side conservatively covers all
 // endpoint/angle roundoff and the half-open bin convention.
 return [Math.floor(Math.min(s,s+d)/TAU*n)-1,Math.floor(Math.max(s,s+d)/TAU*n)+1];
}
export function forAngularBins(x:number,y:number,a:number,b:number,n:number,extension:number,f:(j:number)=>void){
 const [lo,hi]=span(x,y,a,b,n,extension);
 if(hi-lo+1>=n){for(let j=0;j<n;j++)f(j);return;}
 for(let j=lo;j<=hi;j++)f((j%n+n)%n);
}
export function angularBin(x:number,y:number,n:number){
 const a=Math.atan2(y,x);return (Math.floor(a/TAU*n)%n+n)%n;
}
