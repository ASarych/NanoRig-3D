import type {AnatomyRig,Vec3} from './anatomy.ts';
import {browLine,lipSection,orbitAperture} from './faceRig.ts';

const sat=(x:number)=>Math.max(0,Math.min(1,x));
const fade=(t:number)=>{t=sat(t);return t*t*(3-2*t);};
const mix=(x:number,y:number,t:number)=>x+(y-x)*t;
const sq=(x:number)=>x*x;
const bell=(x:number,w:number)=>Math.exp(-sq(x/w));
const softMin=(a:number,b:number,k:number)=>Math.min(a,b)-sq(Math.max(0,k-Math.abs(a-b)))*.25/k;
const softMax=(a:number,b:number,k:number)=>-softMin(-a,-b,k);
function oval(x:number,y:number,z:number,a:number,b:number,c:number) {
  return (Math.sqrt(sq(x/a)+sq(y/b)+sq(z/c))-1)*Math.min(a,b,c);
}

// Residual contour in the local frame of the solved head. Shape coefficients are
// dimensionless modelling priors, not additional clinical measurements.
export function faceRelief(r:AnatomyRig,x:number,y:number,z:number,base:number) {
  const {params:p,orbit:o,midline:m,sx,sy,sz,cranial:k}=r;
  const c=r.profile.cranialScale,ax=Math.abs(x), X=ax/sx, Y=(y-o.y)/sy;
  const chin=m.pogonion[1], lipZ=mix((m.upperLip[2]+m.lowerLip[2])*.5,m.upperLip[2],p.jawOpen);
  const pad=p.adiposity,reach=k.ZYB*.51-13*sx*fade((-Y-38)/60);
  const mandible=(y-chin)/sy-(.012-.0018*p.jaw)*X*X;
  // Inframandibular turn from the moving chin to the cervical envelope.
  if(y<chin && z>0 && X<56) {
    const h=(m.menton[1]-y)/sy;
    const under=(h-8.1-1.6*pad+.011*X*X)*sy+.23*(z-m.menton[2]);
    const throat=z-(25+3*pad-.007*X*X+.010*sq(Math.max(0,h-16)))*sz;
    const trim=softMin(under,throat,22*c);
    base=mix(base,softMax(base,trim,13*c),fade((56-X)/22)*fade((chin-y)/(13*sy))*fade(z/(20*sz)));
  }
  const blend=fade((reach-ax)/(24*sx))*fade((z/sz-12)/32)*fade((mandible+15)/22)*fade((92-Y)/47);
  if(!blend)return base;

  const dx=ax-o.separation*.5, ex=dx/sx, ey=(y-o.y-o.tilt*dx)/sy;
  const d=(y-m.noseTip[1])/sy, nose=p.nose;
  const lip=lipSection(r,x), v=(y-lip.line)/sy;
  const jaw=fade((-v-6)/Math.max(12,(lip.line-chin)/sy-6));
  const browT=sat(.5+dx/(o.width*1.13)), browY=(y-browLine(r,browT))/sy;
  const front=o.z+o.radius+1.65*sz;
  const sweep=p.jawOpen*fade((m.upperLip[1]+3*sy-y)/(m.upperLip[1]-m.lowerLip[1]+6*sy));
  const muzzle=lipZ-1.7*sz+(m.lowerLip[2]-m.upperLip[2])*sweep;
  const forehead=mix(front,m.glabella[2]+9*sz,.26)+sz*(2.6-.0034*sq(Math.max(0,Y-18)));
  const center=mix(mix(front,forehead,fade((Y-4)/27)),muzzle,fade((-Y-18)/35));
  const lower=mix(center,m.pogonion[2]+(11.6+1.5*pad)*sz,jaw);
  const taper=mix(.0055,.0102,fade((-Y-28)/60));
  let depth=lower+sz*(.6*pad-taper*X*X-.015*sq(Math.max(0,X-36)));
  // Brow ridge, orbital hollow, malar fat and the lower cheek.
  depth+=sz*((5.0+1.4*p.brow)*bell(ex,22)*bell(browY,8.7)
    +2.6*bell(X,15)*bell(Y-18,14)
    +5.6*bell(ex-7,21)*bell(ey-6,15)+3.8*bell(ex-16,10)*bell(ey+3,15)-3.5*bell(ex,14.5)*bell(ey-1,8.7)
    +(4.6+1.85*p.cheek+1.6*pad)*bell(ex-5,22)*bell(Y+21+2.5*p.age,17.5)
    +(3.7+2.8*pad+1.2*p.cheek)*bell(ex-8,20)*bell(Y+37,25));
  // Nasion and dorsum taper into the rounded tip. Keep the lip plane and nose
  // separate even on a short nose or a protruding dental arch.
  const nasalWidth=k.NLB*(1+.06*nose), N=ax/nasalWidth;
  const tip=softMax(m.noseTip[2]+3.8*sz,lipZ+(18+3*nose)*sz,6*sz);
  const bridge=fade((m.nasion[1]-y+6*sy)/(m.nasion[1]-m.noseTip[1]+6*sy));
  const ridge=(2.1+bridge*((tip-center)/sz-3.85))*fade((d+11)/14)*fade((23-Y)/17);
  depth+=sz*(ridge*bell(N,.335+.084*bridge)-2.1*bell(N-.57,.19)*bell(d-6,11)
    +3.2*bell(N-.36,.25)*bell(d+.5,7.3));
  // Philtral columns, paired vermilion cushions, mental fold and modiolus.
  const u=lip.u, upper=v>0;
  const lv=(Math.abs(y-lip.line)-lip.gap)/sy;
  const tall=(upper?lip.upper:lip.lower)/sy;
  const phil=(y-m.upperLip[1])/sy;
  depth+=sz*(.78*bell(X-3.9,2.55)*bell(phil-1,5.9)-.38*bell(X,2.7)*bell(phil-2,5.5)
    +(upper?3.85:3.55)*(1-u*u)**.66*bell(lv-.41*tall,1.62+.52*tall)
    -2.15*bell(v+10+lip.gap/sy,3.9)*bell(X,16)
    +2.1*bell(X,15)*bell((y-chin)/sy-1,9)
    -.022*sq(Math.min(0,mandible-3))
    -1.45*bell((ax-lip.width)/sx,4.9)*bell(v,4.6)
    -(.48+.30*p.age)*bell((ax-lip.width)/sx+3+.24*v,5.2)*bell(v-12,12));
  let f=(z-depth)*.94;
  if(N<1.1 && Math.abs(d)<20){
    const dz=(z-tip)/sz, scale=Math.max(.95,(tip-lipZ)/(17.5*sz));
    f=softMin(f,c*oval(N*26,d-.3,dz+8.9,8.25,8.1,9.1),4.1*c);
    f=softMin(f,c*oval(N*26-9.45,d+2.9,dz+15.75*scale,6.45,5.75,7.8*scale),3.8*c);
    f=softMin(f,c*oval(N*26,d+5,dz+11.5*scale,3.6,4.9,7.1*scale),3.6*c);
  }
  if(Math.abs(ex)<27 && Math.abs(ey)<23){
    const [hi,lo,a]=orbitAperture(dx,o,p.blink,p.sexProfile);
    const dy=y-o.y,top=(dy-hi)/sy,bottom=(lo-dy)/sy;
    const lid=fade((a*1.35-Math.abs(dx))/(.65*a));
    const fold=lid*(.64*bell(top-.5,1.55)+.31*bell(bottom-.7,2.25)
      -.69*bell(top-4.6,1.63)-.19*bell(bottom-4.7,2.3));
    const rim=Math.sqrt(sq(dx/1.22)+sq(dy/1.11)+sq(z-o.z))-o.radius-2.05*c;
    f=softMin(f,rim,4.6*c)-fold*c;
  }
  return mix(base,f,blend);
}

// A narrow opening expands behind the lip rolls. The back wall spans
// several rows of tissue so that both arcs can open around the jaw hinge.
export function oralRecess(r:AnatomyRig,x:number,y:number,z:number) {
  const {midline:m,sy,sz}=r;
  const lipY=(m.upperLip[1]+m.lowerLip[1])*.5,lipZ=(m.upperLip[2]+m.lowerLip[2])*.5;
  if(z<lipZ-31*sz||Math.abs(x)>42*r.sx||Math.abs(y-lipY)>29*sy)return 1e3;
  const lip=lipSection(r,x,y);
  const depth=(lip.front-z)/sz;
  const pad=fade((depth-2.1)/7.2);
  const height=.92*lip.gap+5.75*sy*pad*(1-.53*lip.u*lip.u);
  const sidewall=Math.abs(x)-lip.width*(1-.12*pad);
  const back=(depth-11.45)*sz;
  return softMax(Math.abs(y-lip.line)-height,softMax(sidewall,back,3*sz),.8+2.2*pad);
}

// Apertures are evaluated after skin and ear union. The inner lid surface is
// concentric with the real eyeball, with a rounded transition at the free margin.
export function faceOpenings(r:AnatomyRig,x:number,y:number,z:number,skin:number,cartilage:()=>number) {
  const {params:p,orbit:o,midline:m,sy,sz}=r,c=r.profile.cranialScale;
  const dx=Math.abs(x)-o.separation*.5,dy=y-o.y,dz=z-o.z;
  if(Math.abs(dx)<21*c && Math.abs(dy)<21*c && dz>-20*c) {
    let voidEye=o.radius+.72*c-Math.hypot(dx,dy,dz);
    if(p.blink<.995){
      const [hi,lo,a]=orbitAperture(dx,o,p.blink,p.sexProfile);
      // Reserve half the free-edge bevel inside the analytic aperture.
      const bevel=.13*c*fade((a-Math.abs(dx))/(2.8*c))*(1-p.blink);
      const slit=Math.min(a-Math.abs(dx),hi-dy-bevel,dy-lo-bevel,dz-1.2*c);
      voidEye=softMax(voidEye,slit,.9*c);
    }
    skin=softMax(skin,voidEye,.95*c);
  }
  const lipZ=mix((m.upperLip[2]+m.lowerLip[2])*.5,m.upperLip[2],p.jawOpen);
  skin=softMax(skin,-oralRecess(r,x,y,z),.87*c);
  const d=(y-m.noseTip[1])/sy;
  if(Math.abs(x)<23*c && d<3 && d>-16){
    const tip=softMax(m.noseTip[2]+3.8*sz,lipZ+(18+3*p.nose)*sz,6*sz);
    const X=Math.abs(x)*26/(r.cranial.NLB*(1+.06*p.nose)), Z=(z-tip)/sz;
    const scale=Math.max(.95,(tip-lipZ)/(17.5*sz));
    const hole=c*oval(X-7.46+.17*(d+7),d+9.35-.29*(Z/scale+8.9)-.23*(X-7.5),Z/scale+8.9,3.71,2.33,6.35);
    if(hole<2)skin=softMax(skin,Math.min(-hole,cartilage()-.75),.58*c);
  }
  return skin;
}

export function faceTint(r:AnatomyRig,x:number,y:number,z:number,rgb:Vec3) {
  const {orbit:o,sy,sz,params:p}=r, ax=Math.abs(x);
  if(z<25*sz)return;
  const lip=lipSection(r,x,y),v=y-lip.line,d=Math.abs(v)-lip.gap;
  const Z=(z-lip.centerZ)/sz;
  const vermilion=fade(((v>0?lip.upper:lip.lower)+1.05*sy-d)/(2.3*sy))*
    fade((lip.width-ax)/(4*r.sx))*fade((Z+14)/7);
  const interior=fade((-Z-2.9-6*lip.u*lip.u)/5.5)*fade((lip.width+1.2-ax)/4.5)*fade((10-d/sy)/3);
  const seam=fade((1.4-d/sy)/2.1)*fade((lip.width+.6-ax)/4.4)*fade((Z+21)/6)*fade((1-Z)/4);
  const dx=ax-o.separation*.5, dy=y-o.y;
  const [hi,lo,a]=orbitAperture(dx,o,p.blink,p.sexProfile);
  const arc=fade((a+1- Math.abs(dx))/4)*fade((z-o.z+2)/8);
  const lid=arc*(.67*bell(dy-hi,1.11*sy)+.32*bell(dy-lo,1.02*sy));
  const t=.5+dx/(o.width*1.13),edge=fade(t/.16)*fade((1-t)/.23);
  const brow=edge*bell((y-browLine(r,sat(t)))/sy,(2.65+.55*p.brow)*(1.1-.42*sat(t)))*fade((z-o.z+19)/16);
  const shade=(1-.42*seam)*(1-.92*interior);
  rgb[0]*=shade*(1-.18*vermilion)*(1-lid)*(1-.79*brow);
  rgb[1]*=shade*(1-.49*vermilion)*(1-lid)*(1-.84*brow);
  rgb[2]*=shade*(1-.43*vermilion)*(1-lid)*(1-.87*brow);
}
