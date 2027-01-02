// Independent measured head cartilage plates. Atlas profile centres are
// numerical anatomical priors; no source polygon is used in the output.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import {HEAD_CARTILAGE_SOURCE} from './headAnatomyFit.ts';

const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const sq=(a:number)=>a*a;
const smin=(a:number,b:number,k:number)=>{const h=Math.max(0,k-Math.abs(a-b))/k;return Math.min(a,b)-h*h*k*.25;};
const ellipse=(x:number,y:number,z:number,c:Vec3,r:Vec3)=>{const a=(x-c[0])/r[0],b=(y-c[1])/r[1],d=(z-c[2])/r[2];return (Math.hypot(a,b,d)-1)*Math.min(...r);};
type Source=typeof HEAD_CARTILAGE_SOURCE[keyof typeof HEAD_CARTILAGE_SOURCE];
type Row=[number,number,number,number[]];
interface Plate {id:string;side:0|1|-1;rows:Row[];thickness:(y:number,z:number)=>number;}
interface Ear {side:1|-1;center:Vec3;ha:number;hw:number;projection:number;rootX:number;lobeH:number;lobeW:number;}
const cache=new WeakMap<AnatomyRig,{plates:Plate[];ears:Ear[]}>();
function piecewise(v:number,p:readonly number[],q:readonly number[]){
 let k=1;while(k<p.length-1&&v>p[k])k++;
 return mix(q[k-1],q[k],clamp((v-p[k-1])/Math.max(1e-6,p[k]-p[k-1]),0,1));
}
export function headCartilageReference(r:AnatomyRig){
 let a=cache.get(r);if(a)return a;
 const m=r.midline,src=HEAD_CARTILAGE_SOURCE,skin=r.params.sexProfile==='male'?1.23:1.12,tip=m.noseTip[2]-skin;
 // Septum dissection: adult average length 33.1 mm, height 29.9 mm;
 // actual nasal height and tip/base anchors constrain the regenerated shape.
 const scaleH=r.cranial.NLH/(r.params.sexProfile==='male'?51.39121629903449:48.23135457164474);
 const height=29.9*scaleH,depth=33.1*(1+.10*r.params.nose)*r.sz;
 const yBase=m.subnasale[1]-1.5,zBase=tip-depth;
 const py=[1475.86,1479.12,1488.89,1512.86],qy=[yBase-3,yBase,m.noseTip[1],yBase+height];
 const pz=[165.03,208.456],qz=[zBase,tip];
 const scaleW=r.cranial.NLB/27.79*(1+.06*r.params.nose);
 const plate=(id:string,s:Source,side:0|1|-1):Plate=>{
  const rows:Row[]=s.rows.map((q): Row => [piecewise(q[0],py,qy),piecewise(q[1],pz,qz),piecewise(q[2],pz,qz),q[3].map(x=>side?x*scaleW:0)]);
  const y0=rows[0][0],y1=rows.at(-1)![0];
  const thickness=(y:number,z:number)=>{
   if(!side){const t=clamp((y-y0)/(y1-y0),0,1),a=piecewise(t,[0,.2,.4,1],[2.61,.855,1.125,1.38]);return a;}
   if(id.includes('Upper'))return 1.34;
   const u=clamp((z-zBase)/depth,0,1);return piecewise(u,[0,.5,1],[.7,.95,.85]);
  };
  return {id,side,rows,thickness};
 };
 const plates=[plate('nasal.septum',src.septum,0),plate('nasal.leftUpper',src.upperLeft,1),plate('nasal.rightUpper',src.upperRight,-1),plate('nasal.leftAlar',src.alarLeft,1),plate('nasal.rightAlar',src.alarRight,-1)];
 // Bozkir: 341 adults 18–25 y; external ears, not cartilage thickness.
 const male=r.params.sexProfile==='male',fullHeight=(male?63.0:59.6)*(1+.035*r.params.age),fullWidth=(male?33.3:31.25)*(1+.025*r.params.age),projection=male?14.5:13.6;
 const ears:Ear[]=[1,-1].map(s=>{
  const side=s as 1|-1,l=side===1?r.left:r.right;
  return {side,center:l.earCenter,ha:fullHeight/2,hw:fullWidth/2,projection,rootX:Math.abs(l.earCenter[0])-l.earRadii[0]*.68,
   lobeH:male?18.3:17.7,lobeW:male?19.4:18.7};
 });
 a={plates,ears};cache.set(r,a);return a;
}
function rowAt(p:Plate,y:number){
 const a=p.rows;let j=1;while(j<a.length-1&&a[j][0]<y)j++;
 const l=a[j-1],r=a[j],t=clamp((y-l[0])/Math.max(.01,r[0]-l[0]),0,1);
 return {lo:mix(l[1],r[1],t),hi:mix(l[2],r[2],t),x:(u:number)=>{const v=clamp((u-.04)/.92,0,1)*(l[3].length-1),i=Math.min(l[3].length-2,Math.floor(v)),f=v-i;return p.side*mix(mix(l[3][i],l[3][i+1],f),mix(r[3][i],r[3][i+1],f),t);}};
}
function midAt(p:Plate,y:number,z:number){const q=rowAt(p,y);return q.x(clamp((z-q.lo)/Math.max(.01,q.hi-q.lo),0,1));}
function gradient(p:Plate,y:number,z:number){const h=.25;return Math.hypot(1,(midAt(p,y+h,z)-midAt(p,y-h,z))/(2*h),(midAt(p,y,z+h)-midAt(p,y,z-h))/(2*h));}
function plateField(p:Plate,x:number,y:number,z:number){
 const ylo=p.rows[0][0],yhi=p.rows.at(-1)![0],a=rowAt(p,y);
 const bound=Math.max(ylo-y,y-yhi,a.lo-z,z-a.hi);
 if(bound>9)return bound;
 return Math.max(bound,Math.abs(x-midAt(p,y,z))/gradient(p,y,z)-p.thickness(y,z)/2);
}
function earDomain(e:Ear,y:number,z:number){const q=(y-e.center[1])/e.ha,w=(z-e.center[2])/e.hw+.22*q;return {q,w,r:Math.hypot(q,w)};}
function earCenterX(e:Ear,y:number,z:number){
 const {q,w,r}=earDomain(e,y,z),lift=.49-.45*w+.14*q;
 // Helix, antihelix, concha and tragus share the cartilage frame.
 const rim=Math.exp(-sq((r-.84)/.18)),concha=Math.exp(-sq((q+.12)/.33)-sq((w-.12)/.39));
 const fold=Math.exp(-sq((r-.51)/.15)-sq((w+.29)/.48)),tragus=Math.exp(-sq((w-.49)/.20)-sq((q+.15)/.23));
 return e.side*(e.rootX+e.projection*(lift+.18*rim-.16*concha+.13*fold+.13*tragus));
}
function earGradient(e:Ear,y:number,z:number){const h=.25;return Math.hypot(1,(earCenterX(e,y+h,z)-earCenterX(e,y-h,z))/(2*h),(earCenterX(e,y,z+h)-earCenterX(e,y,z-h))/(2*h));}
function earField(e:Ear,x:number,y:number,z:number,outer:boolean){
 const {q,w,r}=earDomain(e,y,z),ap=earCenterX(e,y,z),offset=e.side*(x-ap);
 const lower=clamp((-q-.36)/.51,0,1);
 // The cartilage ends above the lobe. Skin continues around the rim.
 const bound=outer?(Math.hypot(q,w*(1+.24*lower))-1)*e.hw:
    Math.max((r-1)*e.hw,(-1+e.lobeH/e.ha-q)*e.ha);
 if(!outer){
  if(bound>8||Math.abs(offset)>10)return Math.max(bound,Math.abs(offset)-4);
  return Math.max(bound,Math.abs(offset)/earGradient(e,y,z)-.3);
 }
 // Grow the medial side into the scalp under the concha. The groove
 // behind the helix gets shallower towards the lower attachment.
 const u=clamp((w+.83-.20*q)/.89,0,1),join=u*u*(3-2*u);
 const flank=Math.max(offset-1.80,-offset-2.05-join*Math.max(0,ap*e.side-e.rootX+6));
 let s=-smin(1.3-bound,-flank*.78,1.8);
 if(q<.36){
  const ly=e.center[1]-e.ha+e.lobeH*.5,lz=e.center[2]+e.hw*.2;
  const lc:Vec3=[earCenterX(e,ly,lz),ly,lz];
  s=smin(s,ellipse(x,y,z,lc,[3.7,e.lobeH*.52,e.lobeW*.48]),3.4);
 }
 return s;
}
export function headCartilageFields(x:number,y:number,z:number,r:AnatomyRig){
 const a=headCartilageReference(r);let nasal=1e3,auricular=1e3,earSkin=1e3;
 // Cheap conservative domain gate for the majority of the head volume.
 if(Math.abs(x)<35&&y>r.midline.subnasale[1]-10&&y<r.orbit.y+10&&z>r.midline.noseTip[2]-50)for(const p of a.plates)nasal=Math.min(nasal,plateField(p,x,y,z));
 if(Math.abs(x)>45&&Math.abs(y-r.left.earCenter[1])<50&&Math.abs(z-r.left.earCenter[2])<35)for(const e of a.ears){
  if(e.side*x<0)continue;auricular=Math.min(auricular,earField(e,x,y,z,false));earSkin=Math.min(earSkin,earField(e,x,y,z,true));
 }
 return {nasal,auricular,earSkin,cartilage:Math.min(nasal,auricular)};
}
function closedPanel(rows:Vec3[][],widths:number[][]):TissueMesh{
 const nx=rows[0].length,ny=rows.length,n=nx*ny,p:number[]=[],ix:number[]=[];
 for(const sign of [-1,1])for(let i=0;i<ny;i++)for(let j=0;j<nx;j++){const q=rows[i][j];p.push(q[0]+sign*widths[i][j]/2,q[1],q[2]);}
 function quad(a:number,b:number,c:number,d:number,rev=false){if(rev)ix.push(a,c,b,a,d,c);else ix.push(a,b,c,a,c,d);}
 for(const off of [0,n])for(let i=0;i<ny-1;i++)for(let j=0;j<nx-1;j++){const a=off+i*nx+j;quad(a,a+1,a+1+nx,a+nx,off===0);}
 const edge=[...Array.from({length:nx},(_,j)=>j),...Array.from({length:ny-1},(_,i)=>(i+1)*nx+nx-1),...Array.from({length:nx-1},(_,i)=>(ny-1)*nx+nx-2-i),...Array.from({length:ny-2},(_,i)=>(ny-2-i)*nx)];
 for(let j=0;j<edge.length;j++){const a=edge[j],b=edge[(j+1)%edge.length];quad(a,b,b+n,a+n);}
 // Exact positive oriented closed volume independent of the panel side.
 let v=0;for(let i=0;i<ix.length;i+=3){const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;v+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]);}
 if(v<0)for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];
 return {positions:Float32Array.from(p),indices:Uint32Array.from(ix)};
}
/** Explicit closed thin plates, independent of coarse head skin voxels. */
export function buildHeadCartilage(r:AnatomyRig){
 const a=headCartilageReference(r),out:{id:string;mesh:TissueMesh}[]=[];
 for(const p of a.plates){
  const ny=33,nz=25,rows:Vec3[][]=[],thick:number[][]=[];
  for(let i=0;i<ny;i++){const y=mix(p.rows[0][0],p.rows.at(-1)![0],i/(ny-1)),q=rowAt(p,y),row:Vec3[]=[],w:number[]=[];
   for(let j=0;j<nz;j++){const z=mix(q.lo,q.hi,j/(nz-1));row.push([midAt(p,y,z),y,z]);w.push(p.thickness(y,z)*gradient(p,y,z));}
   rows.push(row);thick.push(w);}
  out.push({id:p.id,mesh:closedPanel(rows,thick)});
 }
 for(const e of a.ears){
  const ny=35,nz=25,rows:Vec3[][]=[],thick:number[][]=[];
  const ymin=e.center[1]-e.ha+e.lobeH,ymax=e.center[1]+e.ha-.15;
  for(let i=0;i<ny;i++){const y=mix(ymin,ymax,i/(ny-1)),q=(y-e.center[1])/e.ha,w=e.hw*Math.sqrt(Math.max(.0001,1-q*q)),row:Vec3[]=[],t:number[]=[];
   for(let j=0;j<nz;j++){const z=e.center[2]-.22*q*e.hw+w*(2*j/(nz-1)-1);row.push([earCenterX(e,y,z),y,z]);t.push(.6*earGradient(e,y,z));}
   rows.push(row);thick.push(t);}
  out.push({id:e.side===1?'auricle.left':'auricle.right',mesh:closedPanel(rows,thick)});
 }return out;
}
