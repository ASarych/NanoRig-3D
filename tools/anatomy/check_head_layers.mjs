import {solveAnatomyRig,evaluateBoneFieldsLocal,evaluateHeadSurfaceLocal,solveHeadSkinReference} from '../../src/anatomy.ts';
import {faceMuscleReference} from '../../src/faceMuscles.ts';
import {buildHeadCartilage} from '../../src/headCartilage.ts';
const r=solveAnatomyRig({sexProfile:process.argv[2]==='male'?'male':'female'}),p=solveHeadSkinReference(r),a=faceMuscleReference(r);const out={};
for(const m of a.muscles){let n=0,bone=0,skin=0,maxBone=0,maxSkin=0;
 for(const q of m.rows)for(let j=0;j<q.rays.length;j++){const ray=q.rays[j];if(!ray)continue;const angle=-Math.PI/2+Math.PI*j/(q.rays.length-1);
 for(let k=0;k<ray.length;k+=2)for(const f of [.15,.5,.85]){const rr=ray[k]+(ray[k+1]-ray[k])*f,x=rr*Math.cos(angle)*q.xScale,y=q.y,z=q.z+rr*Math.sin(angle)*a.zScale;
 if(y<p.rows[0].y+1||y>p.rows.at(-1).y-1)continue;for(const side of [-1,1]){const b=evaluateBoneFieldsLocal(side*x,y,z,r).bone,s=evaluateHeadSurfaceLocal(side*x,y,z,r);n++;if(b<-.5){bone++;maxBone=Math.max(maxBone,-b);}if(s>1){skin++;maxSkin=Math.max(maxSkin,s);}}
 }}
 out[m.name]={packing:m.packing,samples:n,bonePenetration:bone,maxBoneMm:maxBone,skinOutside:skin,maxSkinMm:maxSkin};
}
for(const p of buildHeadCartilage(r)){let samples=0,outside=0,max=0;for(let i=0;i<p.mesh.positions.length;i+=9){const x=p.mesh.positions[i],y=p.mesh.positions[i+1],z=p.mesh.positions[i+2],d=evaluateHeadSurfaceLocal(x,y,z,r);samples++;if(d>1){outside++;max=Math.max(max,d)}};out[p.id]={samples,skinOutside:outside,maxSkinMm:max};}
console.log(JSON.stringify(out));
