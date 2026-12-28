// Exact generated abdominal wall, independent cortical obstacles and
// unified skin; no source polygon or rendering is substituted.
import {solveAnatomyRig} from '../../src/anatomy.ts';
import {buildBodySoftTissue} from '../../src/bodySoftTissue.ts';
import {buildBodyEnvelope,buildUnifiedBodyEnvelope} from '../../src/bodyEnvelope.ts';
import {buildModestyGarments} from '../../src/bodyGarment.ts';
for(const sexProfile of ['male','female']){
 const rig=solveAnatomyRig({sexProfile}),s=buildBodySoftTissue(rig),e=buildBodyEnvelope(rig,s),u=buildUnifiedBodyEnvelope(rig,e);
 const layers=[...s.muscles.filter(q=>q.name==='External oblique'),...s.wallMuscles.filter(q=>q.name==='Internal oblique'||q.name==='Transversus abdominis')];
 const objects=[],add=(id,m,kind,extra={})=>objects.push({id,kind,p:[...m.positions],i:[...m.indices],...extra});
 for(const [id,m] of s.boneMeshes)if(id.includes('.osCoxae')||id==='sacrum'||id.includes('.rib')&&Number(id.split('rib')[1])>=6||/^L[1-5]$|^T1[0-2]$/.test(id))add(id,m,'bone');
 for(const q of layers)add(q.id,q,'abdominal',{boneIds:q.boneIds??[q.origin.bone,q.insertion.bone],volumeMl:q.volumeMl??q.actualVolumeMl,reference:q.reference});
 for(const q of s.muscles.filter(x=>['Rectus abdominis','Pectoralis major','Serratus anterior','Latissimus dorsi','Quadratus lumborum','Gluteus medius','Gluteus maximus'].includes(x.name)))add(q.id,q,'neighbor',{boneIds:[],volumeMl:q.actualVolumeMl,reference:{}});
 // Skin is included for independent section measuring, not as a
 // collision obstacle (muscles intentionally lie inside the skin).
 add('body.skin',u.skin,'skin');
 for(const g of buildModestyGarments(rig,e,u))add(g.id,g,'garment');
 const torso=e.parts.find(p=>p.id==='torso'),coverage={};
 for(const m of layers){let n=0,above=0,maximum=0;for(let i=0;i<m.positions.length;i+=3){const p=[m.positions[i],m.positions[i+1],m.positions[i+2]],d=u.skinField(p);n++;if(d>3){above++;maximum=Math.max(maximum,d);}}coverage[m.id]={n,above3mm:above,maxOutsideMm:maximum};}
 const topo=m=>{const n=m.positions.length/3,e=new Map(),pa=Int32Array.from({length:n},(_,i)=>i),root=i=>{while(pa[i]!==i){pa[i]=pa[pa[i]];i=pa[i];}return i};let area=Infinity;for(let i=0;i<m.indices.length;i+=3){const a=m.indices[i],b=m.indices[i+1],c=m.indices[i+2];pa[root(b)]=root(a);pa[root(c)]=root(a);for(const [x,y] of [[a,b],[b,c],[c,a]]){const k=Math.min(x,y)*n+Math.max(x,y);e.set(k,(e.get(k)??0)+1);}}return {vertices:n,triangles:m.indices.length/3,components:new Set(Array.from(pa,(_,i)=>root(i))).size,nonManifold:[...e.values()].filter(q=>q!==2).length};};
 console.log(JSON.stringify({sexProfile,objects,sourceTargets:e.sourceTargets,girths:e.girths,landmarks:e.landmarks,diagnostics:{coverage,skin:topo(u.skin),fat:topo(u.fat),rings:[{id:'torso',rings:torso.rings.map(q=>({p:q.p,radial:q.skin}))}],layers:layers.map(q=>({id:q.id,volumeMl:q.volumeMl??q.actualVolumeMl,targetMl:q.volumeTargetMl,reference:q.reference,topology:topo(q)}))}}));
}
