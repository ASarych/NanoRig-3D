// Saito & Tamura 1992 Table 3, 10 healthy adult women, 215 sites.
// Their measured thickness includes cutis; facts only, not source artwork.
// Columns FA (anterior medial), FD (mammillary), G (lateral), BD
// (scapular), BA (posterior medial). All values are mean/SD in mm.
export const TRUNK_COVERAGE_SOURCE=[
 [9,[[6.2,3.3],[8.1,1.9],[6.1,1.9],[5.9,1.9],[5.0,1.9]]],
 [10,[[7.3,3.4],[7.3,2.1],[5.8,1.5],[6.4,2.0],[5.5,1.6]]],
 [11,[[9.7,4.8],[7.3,1.6],[6.0,1.4],[7.1,1.9],[5.7,2.0]]],
 [12,[[11.9,7.0],[7.6,2.5],[8.6,2.0],[7.6,2.2],[5.7,1.6]]],
 [13,[[12.4,6.3],[8.1,2.8],[9.1,2.7],[8.3,2.3],[6.9,2.3]]],
 [14,[[13.7,7.3],[8.0,2.9],[8.2,3.8],[8.8,2.9],[7.4,2.7]]],
] as const;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*clamp(t,0,1);
const smooth=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t);};
/** Numerical interpolation across measured lines. Source mamillary and
 * scapular positions are independent angular registration proxies,
 * not exact polar coordinates from the study. Line 14 abdominal
 * level registers approximately to the current living omphalion. */
export function femaleTrunkCoverage(y:number,angle:number,underbust:number,waist:number,omphalion:number,hip:number,bust:number){
 if(!(hip<omphalion&&omphalion<waist&&waist<underbust&&underbust<bust)||y<hip||y>bust)return;
 const k=y>=underbust?9:y>=waist?9+3*(underbust-y)/(underbust-waist):12+2*clamp((waist-y)/(waist-omphalion),0,1),
  u=Math.asin(clamp(Math.sin(angle),-1,1)),a=clamp((Math.PI/2-u)/(Math.PI/4),0,4),i=Math.min(4,Math.floor(k)-9),j=Math.min(3,Math.floor(a)),f=k-9-i,g=a-j;
 const sample=(q:0|1)=>mix(mix(TRUNK_COVERAGE_SOURCE[i][1][j][q],TRUNK_COVERAGE_SOURCE[i][1][j+1][q],g),mix(TRUNK_COVERAGE_SOURCE[i+1][1][j][q],TRUNK_COVERAGE_SOURCE[i+1][1][j+1][q],g),f);
 const weight=smooth((y-hip)/Math.max(1,omphalion-hip))*smooth((bust-y)/Math.max(1,bust-underbust));
 return {meanTotalMm:sample(0),sdTotalMm:sample(1),weight,sourceLine:k};
}
