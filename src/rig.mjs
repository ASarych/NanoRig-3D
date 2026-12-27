// Normalized Y-up humanoids in A-pose, +Z forward. Shared by Node and the viewport.
import {equipmentPatches} from './equipment.mjs';
const sub=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export const humanoid=Object.freeze({
  id:'NanoRig.Humanoid.1',
  names:Object.freeze(['Hips','Spine','Chest','Neck','Head',...['Left','Right'].flatMap(side=>
    ['Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot'].map(part=>side+part))]),
  parents:Object.freeze([-1,0,1,2,3, 2,5,6,7,0,9,10, 2,12,13,14,0,16,17])
});

// Export bone-name retargeting tables (same 19-bone hierarchy, engine-standard names).
export const bonePresets=Object.freeze({
  nanorig: humanoid.names,
  mixamo: Object.freeze(['mixamorig:Hips','mixamorig:Spine','mixamorig:Spine2','mixamorig:Neck','mixamorig:Head',
    ...['Left','Right'].flatMap(s=>['Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot'].map(p=>'mixamorig:'+s+p))]),
  ue: Object.freeze(['pelvis','spine_01','spine_03','neck_01','head',
    'clavicle_l','upperarm_l','lowerarm_l','hand_l','thigh_l','calf_l','foot_l',
    'clavicle_r','upperarm_r','lowerarm_r','hand_r','thigh_r','calf_r','foot_r']),
  unity: Object.freeze(['Hips','Spine','Chest','Neck','Head',
    ...['Left','Right'].flatMap(s=>['Shoulder','UpperArm','LowerArm','Hand','UpperLeg','LowerLeg','Foot'].map(p=>s+p))])
});
export const boneStandards=Object.keys(bonePresets);

function validateJointOffsets(jointOffsets){
  if(jointOffsets===undefined||jointOffsets===null)return null;
  if(typeof jointOffsets!=='object'||Array.isArray(jointOffsets))throw Error('jointOffsets: expected { [boneName]: [dx,dy,dz] }');
  const out=new Map();
  for(const [name,vec] of Object.entries(jointOffsets)){
    const id=humanoid.names.indexOf(name);
    if(id<0)throw Error('Unknown jointOffset bone: '+name);
    if(!Array.isArray(vec)||vec.length!==3||vec.some(x=>typeof x!=='number'||!Number.isFinite(x)||Math.abs(x)>.15))
      throw Error('jointOffsets['+name+']: expected [dx,dy,dz] within ±0.15');
    out.set(id,vec);
  }
  return out;
}

function validateRigidAttach(rigidAttach){
  if(rigidAttach===undefined||rigidAttach===null)return [];
  if(!Array.isArray(rigidAttach))throw Error('rigidAttach: expected array of { bone, patch? | box? }');
  return rigidAttach.map((rule,idx)=>{
    if(!rule||typeof rule!=='object')throw Error('Invalid rigidAttach['+idx+']');
    const boneId=humanoid.names.indexOf(rule.bone);
    if(boneId<0)throw Error('Unknown rigidAttach bone: '+rule.bone);
    const hasPatch=typeof rule.patch==='string'&&rule.patch.length>0;
    const hasBox=Array.isArray(rule.box);
    if(!hasPatch&&!hasBox)throw Error('rigidAttach['+idx+']: provide patch or box');
    if(hasBox&&(rule.box.length!==6||rule.box.some(x=>typeof x!=='number'||!Number.isFinite(x))||
      rule.box[0]>=rule.box[3]||rule.box[1]>=rule.box[4]||rule.box[2]>=rule.box[5]))
      throw Error('rigidAttach['+idx+'].box: expected [minX,minY,minZ,maxX,maxY,maxZ] with min < max');
    return {bone:rule.bone,boneId,patch:hasPatch?rule.patch:null,box:hasBox?rule.box:null};
  });
}

/** @param {any} mesh @param {{equipment?: boolean | Record<string, number>, jointOffsets?: Record<string, number[]>, rigidAttach?: Array<{bone: string, patch?: string, box?: number[]}>}} [options] */
export function bindBody(mesh,{equipment=true,jointOffsets,rigidAttach}={}){
  const {index:idx,info}=mesh;
  const pos=mesh.neutral;
  const count=info.vertices;
  if(Math.abs(info.max[1]-1)>.04||Math.abs(info.min[1])>.04)throw Error('Need normalized Y-up mesh');
  if(info.max[2]-info.min[2]<.05)throw Error('Body is too flat for a humanoid rig');
  const offsets=validateJointOffsets(jointOffsets);
  const attachRules=validateRigidAttach(rigidAttach);
  const vector=i=>[pos[3*i],pos[3*i+1],pos[3*i+2]];
  const xyz=Array.from({length:count},(_,i)=>vector(i));
  const quant=(points,k,t=.5)=>points.map(a=>a[k]).sort((a,b)=>a-b)[Math.min(points.length-1,Math.floor(t*points.length))];
  const mid=(ps,def)=>ps.length>4?[0,1,2].map(k=>quant(ps,k)):def;
  const {names,parents}=humanoid,joints=[],segments=[];
  function add(name,parent,p){
    const id=names.indexOf(name);
    if(id<0||parents[id]!==parent)throw Error('Invalid humanoid hierarchy');
    const off=offsets?.get(id);
    joints[id]=off?[p[0]+off[0],p[1]+off[1],p[2]+off[2]]:p;
    return id;
  }
  const boots=xyz.filter(([x,y])=>Math.abs(x)>.025&&y>.003&&y<.051);
  if(boots.length<8)throw Error('Expected boots on both sides');
  const heel=quant(boots,2,.035);
  const hem=xyz.reduce((v,[x,y])=>Math.abs(x)<.025?Math.min(v,y):v,.46);
  const cape=hem<.19 && xyz.some(([x,y,d])=>y>.10&&y<.29&&d<heel-.022);
  const headZ=mid(xyz.filter(([x,y])=>Math.abs(x)<.08&&y>.88),[0,0,0])[2];
  const z=.35*headZ+.65*quant(boots,2,.45);
  // Estimate half pelvic breadth below the hands. Limit the influence of skirts.
  const band=xyz.filter(([x,y])=>y>.395&&y<.475&&Math.abs(x)<.19).map(([x])=>[Math.abs(x)]);
  const breadth=band.length?quant(band,0,.85):.11;
  const half=Math.max(.049,Math.min(.089,.54*breadth));
  const h=.498-Math.max(0,half-.067)*2.3;
  const root=add('Hips',-1,[0,h+.007,z]), spine=add('Spine',root,[0,h+.082,z]), chest=add('Chest',spine,[0,.705,z]);
  const neck=add('Neck',chest,[0,.823,z]),head=add('Head',neck,[0,.867,z]);
  segments.push([root,spine],[spine,chest],[chest,neck],[neck,head],[head,[0,.975,z]]);
  for(const side of [1,-1]){
    const tag=side>0?'Left':'Right';
    const arm=xyz.filter(([x,y])=>side*x>.14&&y>.4&&y<.7);
    if(arm.length<16)throw Error('Expected separated arms');
    const reach=side*quant(arm,0,side>0 ? .985 : .015);
    const hand=mid(arm.filter(p=>side*p[0]>reach*.86),[side*.27,.51,z]);
    const elbowY=.8+(hand[1]-.8)*.54;
    const ring=arm.filter(p=>Math.abs(p[1]-elbowY)<.038&&side*p[0]>.14&&p[2]>z-.05);
    const elbow=mid(ring,[side*.18,elbowY,z]);
    elbow[0]=side*Math.max(.147,Math.min(.217,Math.abs(elbow[0])-.014));
    elbow[1]=elbowY;elbow[2]=Math.min(z+.025,elbow[2]);
    const shoulder=add(tag+'Shoulder',chest,[side*.041,.79,z]);
    const upper=add(tag+'Arm',shoulder,[side*Math.min(.144,Math.abs(elbow[0])*.61),.789,z]);
    const lower=add(tag+'ForeArm',upper,elbow);
    const wrist=add(tag+'Hand',lower,hand.map((v,k)=>v*.85+elbow[k]*.15));
    segments.push([shoulder,upper],[upper,lower],[lower,wrist],[wrist,hand]);
    const footPoints=xyz.filter(([x,y,zFoot])=>side*x>.017&&y<.107&&y>.047&&zFoot>heel-.01);
    const foot=mid(footPoints,[side*.085,.08,z]);
    foot[1]=.065;
    const sole=boots.filter(([x])=>x*side>0);
    if(sole.length>=6){
      foot[0]=quant(sole,0,.5);
      foot[2]=quant(sole,2,.29);
    }
    const hip=add(tag+'UpLeg',root,[side*half,h,z]);
    const knee=add(tag+'Leg',hip,[foot[0]*.88,h*.555,foot[2]+.022]);
    const ankle=add(tag+'Foot',knee,foot);
    segments.push([hip,knee],[knee,ankle],[ankle,[foot[0],.02,foot[2]+.1]]);
  }
  // Seed by bone distance in the neutral mesh, diffuse across welded adjacency.
  const N=names.length, links=xyz.map(()=>new Set()), seen=new Map();
  function connect(a,b){links[a].add(b);links[b].add(a)}
  for(let i=0;i<idx.length;i+=3)for(let k=0;k<3;k++)connect(idx[i+k],idx[i+(k+1)%3]);
  let weights=xyz.map((p,i)=>{
    const key=p.join(',');
    if(seen.has(key))connect(i,seen.get(key));else seen.set(key,i);
    const w=new Float32Array(N);
    let best=Infinity,owner=0;
    for(const [id,b] of segments){
      const a=joints[id],d=sub(typeof b==='number'?joints[b]:b,a),r=sub(p,a);
      const f=Math.min(1,Math.max(0,dot(r,d)/Math.max(1e-8,dot(d,d))));
      const t=r.map((v,k)=>v-f*d[k]);
      let dist=dot(t,t);
      const arm=/Shoulder|Arm|Hand/.test(names[id]),leg=/Leg|Foot/.test(names[id]);
      const [x,y,depth]=p;
      if(arm && (y>.856||(y<.38&&Math.abs(x)<.225)||Math.abs(x)<Math.min(.209,.084+(.74-y)*.44)&&y<.74||depth<z-.067&&y<.745&&Math.abs(x)<.148)) dist+=.16;
      if(leg && y>.57) dist+=.12;
      if(!arm && y>.44&&y<.72&&Math.abs(x)>Math.max(.18,Math.min(.209,.084+(.74-y)*.44))&&depth>z-.05)dist+=.1;
      if(dist<best){best=dist;owner=id}
    }
    w[owner]=1;
    if(p[1]<.50 && Math.abs(p[0])<.215){
      const back=cape ? Math.min(1,Math.max(0,(heel-.007-p[2])/.035)):0;
      const center=Math.max(0,1-Math.abs(p[0])/.074)*Math.min(1,Math.max(0,(p[1]-hem+.04)/.065));
      const f=Math.min(1,Math.max(back,center)*Math.max(0,(p[1]-.044)/.052));
      w[owner]*=1-f;w[root]+=f;
    }
    return w;
  });
  // Blend spatially before diffusion so dense areas and split panels bend together.
  const grid=new Map();
  function sample([x,y,z],w,write){
    const u=x*23,v=y*23,t=z*23;
    const i=Math.floor(u),j=Math.floor(v),k=Math.floor(t);
    let total=0;
    for(let a=i;a<=i+1;a++)for(let b=j;b<=j+1;b++)for(let c=k;c<=k+1;c++){
      const key=a*4096+b*64+c;
      const f=(1-Math.abs(u-a))*(1-Math.abs(v-b))*(1-Math.abs(t-c));
      if(!grid.has(key))grid.set(key,new Float32Array(N+1));
      const row=grid.get(key);
      if(write){for(let n=0;n<N;n++)row[n]+=w[n]*f;row[N]+=f}
      else if(row[N]){for(let n=0;n<N;n++)w[n]+=row[n]*f/row[N];total+=f}
    }
    if(!write&&total)for(let n=0;n<N;n++)w[n]/=total;
  }
  weights.forEach((w,i)=>sample(xyz[i],w,true));
  weights.forEach((w,i)=>{w.fill(0);sample(xyz[i],w,false)});
  for(let pass=0;pass<7;pass++)weights=weights.map((w,i)=>{
    const r=w.slice();if(!links[i].size)return r;
    for(let j=0;j<N;j++)r[j]*=.43;
    for(const k of links[i])for(let j=0;j<N;j++)r[j]+=.57*weights[k][j]/links[i].size;
    return r;
  });
  const locked=new Uint8Array(count),weld=xyz.map(p=>seen.get(p.join(',')));
  const ji=new Uint8Array(count*4),ws=new Float32Array(count*4);
  for(let i=0;i<count;i++){
    if(weld[i]!==i)continue;
    const w=weights[i];
    const [x,y]=xyz[i];
    // Keep central plates, collars and straps attached to the trunk.
    const central=Math.max(0,Math.min(1,(.125-Math.abs(x))/.048,(y-.52)/.10,(.855-y)/.06));
    if(central>0)for(const j of [5,6,7,8,12,13,14,15]){
      const mass=w[j]*central;w[chest]+=mass;w[j]-=mass;
    }
    if(y<.026 && (!cape||xyz[i][2]>heel-.005) && Math.abs(x)>.018){
      locked[i]=1;w.fill(0);w[x>0?11:18]=1;
    }
  }
  // Limit skin strain at bind time. Sample both swing legs and bent elbows.
  const probeRig={names,points:joints,width:2*half,soles:[0,0]},clips=new Map();
  function sampleMotion(frames,packed=false){
    const refs=packed?Array.from({length:N},()=>[]):null;
    if(refs)ji.forEach((j,k)=>refs[j].push(k));
    const stride=3*frames.length,motion=new Float32Array(count*(packed?4:N)*stride);
    frames.forEach(([mode,frame],f)=>{
      if(!clips.has(mode))clips.set(mode,motionClip(probeRig,mode));
      const probe=clips.get(mode);
      const q=[],world=[];
      for(let j=0;j<N;j++){
        const parent=parents[j],track=probe.channels.find(c=>c.id===j&&c.width===4);
        const local=track?track.data.subarray(frame*4,frame*4+4):[0,0,0,1];
        // Root motion is common to both endpoints and cancels out.
        q[j]=j?mul(q[parent],local):[0,0,0,1];
        const rotate=(v,r)=>mul(mul(r,[...v,0]),inv(r)).slice(0,3);
        world[j]=j?rotate(sub(joints[j],joints[parent]),q[parent]).map((v,k)=>v+world[parent][k]):joints[j];
        const axes=[[1,0,0],[0,1,0],[0,0,1]].map(v=>rotate(v,q[j]));
        for(let n=0;n<(refs?refs[j].length:count);n++){
          const slot=refs?refs[j][n]:n*N+j,i=refs?slot>>2:n;
          const x=xyz[i][0]-joints[j][0],y=xyz[i][1]-joints[j][1],z=xyz[i][2]-joints[j][2];
          const start=slot*stride+3*f;
          for(let k=0;k<3;k++)motion[start+k]=world[j][k]+x*axes[0][k]+y*axes[1][k]+z*axes[2][k];
        }
      }
    });
    return motion;
  }
  const stride=12,motion=sampleMotion([0,17,36,53].map(f=>['sprint',f]));
  const edges=[],delta=new Float32Array(stride);
  for(let i=0;i<count;i++)for(const j of links[i])if(i<j){
    const a=weld[i],b=weld[j],d=sub(xyz[a],xyz[b]);
    if(a!==b)edges.push([a,b,.21*Math.sqrt(dot(d,d))]);
  }
  const localCount=edges.length;
  for(let i=0;i<localCount;i++){
    let [a,b]=edges[i],len=0;
    for(let step=0;step<3;step++){
      let next=b;
      for(const k of links[b]){
        const p=xyz[k],q=xyz[a],d=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2;
        if(d>len){len=d;next=k}
      }
      b=next;
    }
    if(len>0)edges.push([a,weld[b],.18*Math.sqrt(len)]);
  }
  for(let pass=0;pass<26;pass++){
    if(pass===6){
      edges.length=localCount;
      edges.sort((a,b)=>b[2]-a[2]);
    }
    if(pass===11)for(const w of weights){
      const ids=names.map((_,j)=>j).sort((a,b)=>w[b]-w[a]);
      for(let j=4;j<N;j++)w[ids[j]]=0;
      const sum=w.reduce((a,b)=>a+b,0);
      for(let j=0;j<N;j++)w[j]/=sum;
    }
    for(let e=0;e<edges.length;e++){
      const [a,b,limit]=edges[e],u=weights[a],v=weights[b];
      if(locked[a]&&locked[b])continue;
      delta.fill(0);
      for(let j=0;j<N;j++){
        const diff=(u[j]-v[j])*.5;
        if(Math.abs(diff)<1e-6)continue;
        const l=(a*N+j)*stride,r=(b*N+j)*stride;
        for(let k=0;k<stride;k++)delta[k]+=diff*(motion[l+k]+motion[r+k]);
      }
      let peak=0;
      for(let k=0;k<stride;k+=3)peak=Math.max(peak,delta[k]**2+delta[k+1]**2+delta[k+2]**2);
      if(peak<=limit*limit)continue;
      const gain=1.22*(1-limit/Math.sqrt(peak))/(locked[a]||locked[b]?1.22:2);
      for(let j=0;j<N;j++){
        const change=(u[j]-v[j])*gain;
        if(!locked[a]&&(pass<11||u[j]))u[j]-=change;
        if(!locked[b]&&(pass<11||v[j]))v[j]+=change;
      }
      if(pass>=11){
        let l=0,r=0;
        for(let j=0;j<N;j++){l+=u[j];r+=v[j]}
        for(let j=0;j<N;j++){u[j]/=l;v[j]/=r}
      }
    }
  }
  for(let i=0;i<count;i++){
    const w=weights[weld[i]];
    const ids=names.map((_,j)=>j).sort((a,b)=>w[b]-w[a]).slice(0,4);
    const total=ids.reduce((s,j)=>s+w[j],0);
    ids.forEach((j,k)=>{ji[4*i+k]=j;ws[4*i+k]=w[j]/total});
  }

  const gear=equipmentPatches(xyz,idx,weld,joints,heel,equipment);
  if(gear.parts.some(p=>p.stiffness>0)){
    const probes=[['walk',9],['walk',45],['swagger',21],['swagger',57],...[0,18,36,54].map(f=>['sprint',f])];
    refineGear(xyz,weld,edges,gear,locked,ws,sampleMotion(probes,true),probes.length);
  }

  // Apply explicit 100% rigid bone attachments (props, weapons, shields, helmets, rigid plates).
  if(attachRules.length){
    const hMesh=info.max[1]-info.min[1], cx=(info.min[0]+info.max[0])/2, cz=(info.min[2]+info.max[2])/2;
    for(const rule of attachRules){
      let patchIdx=-1;
      if(rule.patch){
        patchIdx=gear.parts.findIndex(p=>p.id===rule.patch)+1;
        if(!patchIdx)throw Error('Unknown rigidAttach patch: '+rule.patch);
      }
      for(let i=0;i<count;i++){
        let hit=false;
        if(patchIdx>0 && gear.labels[i]===patchIdx) hit=true;
        if(rule.box){
          const [minX,minY,minZ,maxX,maxY,maxZ]=rule.box;
          const nx=(xyz[i][0]-cx)/hMesh, ny=(xyz[i][1]-info.min[1])/hMesh, nz=(xyz[i][2]-cz)/hMesh;
          if(nx>=minX&&nx<=maxX&&ny>=minY&&ny<=maxY&&nz>=minZ&&nz<=maxZ) hit=true;
        }
        if(hit){
          ji[4*i]=rule.boneId;ji[4*i+1]=0;ji[4*i+2]=0;ji[4*i+3]=0;
          ws[4*i]=1;ws[4*i+1]=0;ws[4*i+2]=0;ws[4*i+3]=0;
        }
      }
    }
    // Keep split seam vertices identical after rigid attachment.
    for(let i=0;i<count;i++)if(weld[i]!==i){
      ji.set(ji.subarray(4*weld[i],4*weld[i]+4),4*i);
      ws.set(ws.subarray(4*weld[i],4*weld[i]+4),4*i);
    }
  }

  // Cache surface anchors once, then update only joint offsets when sliders change.
  const anchors=joints.map(p=>xyz.map((q,i)=>{
    const d=sub(p,q);return [i,dot(d,d)];
  }).sort((a,b)=>a[1]-b[1]).slice(0,32));
  function fit(){
    const points=joints.map((p,j)=>{
      const near=anchors[j],sum=near.reduce((s,[,d])=>s+1/(.0002+d),0);
      return p.map((v,k)=>v+near.reduce((s,[i,d])=>
        s+(mesh.positions[3*i+k]-xyz[i][k])/(.0002+d),0)/sum);
    });
    const width=(points[9][0]-points[16][0])*(1+.14*(mesh.read?.().hips??0));
    const soles=[Infinity,Infinity];
    for(let i=0;i<count;i++)if(pos[3*i+1]<.09){
      const side=pos[3*i]>0?0:1;
      soles[side]=Math.min(soles[side],mesh.positions[3*i+1]);
    }
    if(!soles.every(Number.isFinite))throw Error('Need a boot on each side of the center');
    return {names,parents,ji,ws,points,width,soles,equipment:gear,local:points.map((p,i)=>i?sub(p,points[parents[i]]):p)};
  }
  return fit;
}

// Correct actual posed edge lengths without adding influences or changing animation tracks.
function refineGear(xyz,weld,edges,gear,locked,ws,bonePos,F){
  const stride=3*F,posed=new Float32Array(xyz.length*stride);
  for(let i=0;i<xyz.length;i++)if(weld[i]===i)for(let k=0;k<4;k++){
    const w=ws[4*i+k],off=(4*i+k)*stride;
    if(w)for(let t=0;t<stride;t++)posed[i*stride+t]+=w*bonePos[off+t];
  }
  const strength=Float32Array.from(gear.labels,k=>k?gear.parts[k-1].stiffness:0);
  const stencil=strength.slice(),rows=[];
  for(const [a,b] of edges){
    stencil[a]=Math.max(stencil[a],.45*strength[b]);stencil[b]=Math.max(stencil[b],.45*strength[a]);
  }
  for(const [a,b] of edges)if(stencil[a]||stencil[b]){
    const rest=Math.hypot(...sub(xyz[a],xyz[b]));if(rest<1e-6)continue;
    const s=Math.max(strength[a],strength[b]);
    rows.push([a,b,rest,.23-.18*s]);
  }
  const chords=[],extremes=gear.parts.map(()=>Array(6));
  for(let i=0;i<weld.length;i++)if(weld[i]===i&&strength[i]){
    const e=extremes[gear.labels[i]-1];
    for(let k=0;k<3;k++){
      if(e[k*2]===undefined||xyz[i][k]<xyz[e[k*2]][k])e[k*2]=i;
      if(e[k*2+1]===undefined||xyz[i][k]>xyz[e[k*2+1]][k])e[k*2+1]=i;
    }
  }
  for(const e of extremes)for(let k=0;k<6;k+=2){
    const a=e[k],b=e[k+1];if(a===undefined||a===b)continue;
    const L=Math.hypot(...sub(xyz[a],xyz[b]));
    if(L>.03)chords.push([a,b,L,.21-.15*strength[a],.001]);
  }
  const cap=Float32Array.from(stencil,s=>.22*Math.sqrt(s));
  const initial=ws.slice(),donor=[0,0],recv=[0,0],slope=[0,0];
  const constraints=chords.concat(rows);
  for(let pass=0;pass<9;pass++)for(const [a,b,L,tol,maxStep=.025] of constraints){
    let worst=tol*L,at=0,dx,dy,dz,sign;
    for(let t=0;t<stride;t+=3){
      const A=a*stride+t,B=b*stride+t,x=posed[A]-posed[B],y=posed[A+1]-posed[B+1],z=posed[A+2]-posed[B+2];
      const d=Math.sqrt(x*x+y*y+z*z),error=Math.abs(d-L);
      if(error>worst&&d>1e-8){worst=error;at=t;sign=d>L?1:-1;dx=x/d;dy=y/d;dz=z/d}
    }
    if(!sign)continue;
    for(let side=0;side<2;side++){
      const i=side?b:a;let hi=-Infinity,lo=Infinity;
      if(!locked[i]&&stencil[i])for(let k=4*i;k<4*i+4;k++)if(initial[k]>1e-7){
        const h=k*stride+at;
        const g=(bonePos[h]*dx+bonePos[h+1]*dy+bonePos[h+2]*dz)*sign*(side?-1:1);
        if(ws[k]>Math.max(0,initial[k]-cap[i])+1e-7&&g>hi){hi=g;donor[side]=k}
        if(ws[k]<Math.min(1,initial[k]+cap[i])-1e-7&&g<lo){lo=g;recv[side]=k}
      }
      slope[side]=Math.max(0,hi-lo);
    }
    const scale=.38*(worst-tol*L)/(slope[0]**2+slope[1]**2+1e-8);
    for(let side=0;side<2;side++)if(slope[side]>1e-7){
      const i=side?b:a,u=donor[side],v=recv[side];
      const h=Math.min(scale*slope[side],maxStep,ws[u]-Math.max(0,initial[u]-cap[i]),Math.min(1,initial[v]+cap[i])-ws[v]);
      if(h<=0)continue;
      ws[u]-=h;ws[v]+=h;
      const l=u*stride,r=v*stride;
      for(let t=0;t<stride;t++)posed[i*stride+t]+=h*(bonePos[r+t]-bonePos[l+t]);
    }
  }
  for(let i=0;i<xyz.length;i++)if(weld[i]!==i)ws.set(ws.subarray(4*weld[i],4*weld[i]+4),4*i);
}

/**
 * Headless rig & skinning deformation auditor (Node 24 or Browser).
 * Evaluates posed edge strain, floor penetration, limb-torso clearance, and joint symmetry.
 * @param {any} mesh
 * @param {any} rig
 * @param {{modes?: string[], profile?: string, includeVertexStretch?: boolean}} [options]
 */
export function auditRig(mesh,rig,{modes=['walk','swagger','sprint'],profile='neutral',includeVertexStretch=false}={}){
  if(!Array.isArray(modes)||!modes.length)throw Error('auditRig: expected a non-empty list of clips');
  const pos=mesh.positions, idx=mesh.index, count=mesh.info.vertices;
  const {names,parents,ji,ws,points,equipment}=rig, N=names.length;

  // Build unique welded edge list once
  const seen=new Map(), weld=new Uint32Array(count), edgeSet=new Set(), edges=[];
  for(let i=0;i<count;i++){
    const k=pos[3*i]+','+pos[3*i+1]+','+pos[3*i+2];
    if(!seen.has(k))seen.set(k,i);
    weld[i]=seen.get(k);
  }
  for(let t=0;t<idx.length;t+=3){
    const tri=[weld[idx[t]],weld[idx[t+1]],weld[idx[t+2]]];
    for(let k=0;k<3;k++){
      const a=tri[k],b=tri[(k+1)%3];
      if(a===b)continue;
      const key=Math.min(a,b)*count+Math.max(a,b);
      if(!edgeSet.has(key)){
        edgeSet.add(key);
        const L=Math.hypot(pos[3*a]-pos[3*b],pos[3*a+1]-pos[3*b+1],pos[3*a+2]-pos[3*b+2]);
        if(L>1e-5)edges.push([a,b,L]);
      }
    }
  }

  // Joint symmetry check (Left vs Right pairs: Shoulder..Foot = 5..11 vs 12..18)
  let jointSymmetryDelta=0, worstSymBone='none';
  for(let k=0;k<7;k++){
    const L=points[5+k], R=points[12+k];
    const d=Math.hypot(L[0]+R[0],L[1]-R[1],L[2]-R[2]);
    if(d>jointSymmetryDelta){jointSymmetryDelta=d;worstSymBone=names[5+k].replace('Left','');}
  }

  const posed=new Float32Array(count*3);
  const vertexStretch=includeVertexStretch?new Float32Array(count):null;
  // One slot per edge, sampled frame and clip; a typed array sorts numerically and without boxing.
  const strains=new Float64Array(edges.length*4*modes.length);
  let strainCount=0;
  let maxEdgeStretch=0, worstInfo={clip:'',frame:0,bone:'Hips',patch:null,at:[0,0,0],stretch:0};
  const hotspotMap=new Map();
  let minFootY=Infinity, limbTorsoHits=0, limbSamples=0;
  const bootVerts=[];
  for(let i=0;i<count;i++)if(weld[i]===i && pos[3*i+1]<.08)bootVerts.push(i);

  const rotate=(v,r)=>mul(mul(r,[...v,0]),inv(r)).slice(0,3);
  for(const mode of modes){
    const clip=motionClip(rig,mode,{profile});
    // Four evenly spaced phases of this clip; extra clips have 48 frames, locomotion 72.
    const frames=clip.times.length-1, sampleFrames=[0,1,2,3].map(i=>Math.round(i*frames/4));
    const trackMap=new Map();
    for(const ch of clip.channels)trackMap.set(ch.id+':'+ch.path,ch.data);
    for(const frame of sampleFrames){
      const q=[], world=[], axes=[];
      for(let j=0;j<N;j++){
        const parent=parents[j];
        const rData=trackMap.get(j+':rotation');
        const tData=trackMap.get(j+':translation');
        const localQ=rData?rData.subarray(frame*4,frame*4+4):[0,0,0,1];
        const localT=tData?tData.subarray(frame*3,frame*3+3):(j?sub(points[j],points[parent]):points[0]);
        q[j]=j?mul(q[parent],localQ):localQ;
        world[j]=j?rotate(localT,q[parent]).map((v,k)=>v+world[parent][k]):[localT[0],localT[1],localT[2]];
        axes[j]=[[1,0,0],[0,1,0],[0,0,1]].map(v=>rotate(v,q[j]));
      }
      // Skin welded vertices
      for(let i=0;i<count;i++){
        if(weld[i]!==i)continue;
        let px=0,py=0,pz=0;
        const ox=pos[3*i],oy=pos[3*i+1],oz=pos[3*i+2];
        for(let k=0;k<4;k++){
          const w=ws[4*i+k];if(!w)continue;
          const j=ji[4*i+k], dx=ox-points[j][0], dy=oy-points[j][1], dz=oz-points[j][2], ax=axes[j], wj=world[j];
          px+=w*(wj[0]+dx*ax[0][0]+dy*ax[1][0]+dz*ax[2][0]);
          py+=w*(wj[1]+dx*ax[0][1]+dy*ax[1][1]+dz*ax[2][1]);
          pz+=w*(wj[2]+dx*ax[0][2]+dy*ax[1][2]+dz*ax[2][2]);
        }
        posed[3*i]=px;posed[3*i+1]=py;posed[3*i+2]=pz;
      }
      // Foot floor penetration
      for(const i of bootVerts)if(posed[3*i+1]<minFootY)minFootY=posed[3*i+1];

      // Limb vs torso centerline clearance check
      const chestP=world[2], hipsP=world[0];
      for(let i=0;i<count;i++){
        if(weld[i]!==i)continue;
        const primary=ji[4*i];
        if(primary===6||primary===7||primary===8||primary===13||primary===14||primary===15){
          const py=posed[3*i+1];
          if(py>hipsP[1]+.02 && py<chestP[1]+.06){
            limbSamples++;
            const rTorso=Math.hypot(posed[3*i]-chestP[0],posed[3*i+2]-chestP[2]);
            if(rTorso<.052)limbTorsoHits++;
          }
        }
      }

      // Edge strain measurement
      for(let e=0;e<edges.length;e++){
        const [a,b,L]=edges[e];
        const d=Math.hypot(posed[3*a]-posed[3*b],posed[3*a+1]-posed[3*b+1],posed[3*a+2]-posed[3*b+2]);
        const strain=Math.abs(d-L)/L;
        strains[strainCount++]=strain;
        if(vertexStretch){
          if(strain>vertexStretch[a])vertexStretch[a]=strain;
          if(strain>vertexStretch[b])vertexStretch[b]=strain;
        }
        if(strain>.18 || strain>maxEdgeStretch){
          const bone=names[ji[4*a]];
          const pId=equipment?.labels?.[a]?equipment.parts[equipment.labels[a]-1]?.id??null:null;
          const hKey=(pId??'body')+'@'+bone;
          const prev=hotspotMap.get(hKey);
          if(!prev||strain>prev.stretch){
            hotspotMap.set(hKey,{clip:mode,frame,bone,patch:pId,stretch:+strain.toFixed(3),
              at:[+((pos[3*a]+pos[3*b])/2).toFixed(3),+((pos[3*a+1]+pos[3*b+1])/2).toFixed(3),+((pos[3*a+2]+pos[3*b+2])/2).toFixed(3)]});
          }
          if(strain>maxEdgeStretch){
            maxEdgeStretch=strain;
            worstInfo=hotspotMap.get(hKey);
          }
        }
      }
    }
  }
  if(vertexStretch)for(let i=0;i<count;i++)if(weld[i]!==i)vertexStretch[i]=vertexStretch[weld[i]];
  const sorted=strains.subarray(0,strainCount).sort();
  const p99=strainCount?sorted[Math.min(strainCount-1,Math.floor(strainCount*.99))]:0;
  const footFloorPenetrationMm=Math.max(0,Math.round((-minFootY)*1750));
  const limbTorsoCollision=limbSamples?+(limbTorsoHits/limbSamples).toFixed(4):0;
  const hotspots=[...hotspotMap.values()].sort((a,b)=>b.stretch-a.stretch).slice(0,5);
  const warnings=[];
  if(maxEdgeStretch>.45)warnings.push(`High edge stretch ${(maxEdgeStretch*100).toFixed(0)}% at ${worstInfo.patch??worstInfo.bone} (${worstInfo.clip})`);
  if(footFloorPenetrationMm>18)warnings.push(`Foot dips ${footFloorPenetrationMm}mm below floor`);
  if(jointSymmetryDelta>.045)warnings.push(`Left/Right joint asymmetry ${(jointSymmetryDelta*100).toFixed(1)}% at ${worstSymBone}`);
  if(limbTorsoCollision>.05)warnings.push(`Arm-torso overlap ${(limbTorsoCollision*100).toFixed(1)}%`);

  return {
    ok: warnings.length===0,
    maxEdgeStretch: +maxEdgeStretch.toFixed(3),
    p99EdgeStretch: +p99.toFixed(3),
    footFloorPenetrationMm,
    limbTorsoCollision,
    jointSymmetryDelta: +jointSymmetryDelta.toFixed(4),
    worstSymBone,
    worst: worstInfo,
    hotspots,
    warnings,
    ...(vertexStretch?{vertexStretch}:{})
  };
}

/** @param {any} mesh @param {any} rig @param {any} [clip] @param {{bones?: string}} [options] */
export function rigGLB(mesh,rig,clip,{bones='nanorig'}={}){
  if(!boneStandards.includes(bones))throw Error('Unknown bone standard: '+bones+' (expected '+boneStandards.join('|')+')');
  const exportNames=bonePresets[bones];
  const {parents,ji,ws,points:joints}=rig;
  const glb=mesh.exportGLB(),n=new DataView(glb).getUint32(12,true);
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(glb,20,n)));
  const chunks=[new Uint8Array(glb,28+n)];
  let size=chunks[0].length;
  function pad4(){
    const rem=size&3;
    if(rem){const p=new Uint8Array(4-rem);chunks.push(p);size+=p.length}
  }
  function push(array,type,dim,componentType=5126,extra={}){
    pad4();
    const buf=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    const bufferView=json.bufferViews.push({buffer:0,byteOffset:size,byteLength:buf.length})-1;
    chunks.push(buf);size+=buf.length;
    return json.accessors.push({type,componentType,bufferView,count:array.length/dim,...extra})-1;
  }
  const attrs=json.meshes[0].primitives[0].attributes;
  attrs.JOINTS_0=push(ji,'VEC4',4,5121);attrs.WEIGHTS_0=push(ws,'VEC4',4);
  const inverse=new Float32Array(joints.flatMap(([x,y,z])=>[1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1]));
  const nodes=joints.map((p,i)=>json.nodes.push({name:exportNames[i],translation:parents[i]<0?p:sub(p,joints[parents[i]])})-1);
  parents.forEach((parent,i)=>{if(parent>=0)(json.nodes[nodes[parent]].children??=[]).push(nodes[i])});
  json.skins=[{name:humanoid.id,joints:nodes,skeleton:nodes[0],inverseBindMatrices:push(inverse,'MAT4',16),extras:{boneStandard:bones}}];
  json.nodes[0].skin=0;json.scenes[json.scene??0].nodes.push(nodes[0]);

  if(clip){
    json.animations=[];
    for(const take of Array.isArray(clip)?clip:[clip]){
      const input=push(take.times,'SCALAR',1,5126,{min:[0],max:[take.period]});
      const anim={name:take.name,samplers:[],channels:[],extras:{stride:take.distance,profile:take.profile,hipSwing:take.hipSwing,bow:take.bow}};
      for(const {id,path,data,width} of take.channels){
        const output=push(data,width===3?'VEC3':'VEC4',width);
        const sampler=anim.samplers.push({input,output,interpolation:'LINEAR'})-1;
        anim.channels.push({sampler,target:{node:nodes[id],path}});
      }
      json.animations.push(anim);
    }
  }
  pad4();
  json.buffers[0].byteLength=size;
  const body=new TextEncoder().encode(JSON.stringify(json)),len=(body.length+3)&~3;
  const out=new Uint8Array(28+len+size),view=new DataView(out.buffer);
  [0x46546c67,2,out.length,len,0x4e4f534a].forEach((v,i)=>view.setUint32(4*i,v,true));
  out.fill(32,20,20+len);out.set(body,20);
  view.setUint32(20+len,size,true);view.setUint32(24+len,0x004e4942,true);
  let offset=28+len;
  for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.length}
  return out.buffer;
}

// Time per complete stride, nominal travel, stance fraction, swing lift,
// forward lean, arm swing, elbow bend, vertical compression. Distances scale with legs.
const styles={
  idle:    [3.4, 0,   1,   0,    .01, 0,   .18,0],
  relaxed: [1.35,.43,.62,.043,.012,.19,.16,.013],
  walk:    [1.12,.52,.57,.066,.035,.33,.24,.021],
  march:   [ .98,.61,.54,.104,.021,.48,.29,.25],
  sway:    [1.22,.53,.59,.066,.012,.24,.26,.015],
  swagger: [1.27,.5,.61,.072,-.028,.38,.33,.034],
  jog:     [ .86,.77,.405,.102,.105,.37,.88,.054],
  run:     [ .73,.99,.36,.148,.16, .54,1.1,.083],
  sprint:  [ .61,1.24,.29,.19,.245,.76,1.22,.106]
};
// Fix march vertical compression constant verbatim to .025
styles.march[7]=.025;

// Additional game-engine poses & action clips (kept separate from the 9 core locomotion `motions`)
const extraStyles={
  tpose:      [1.0, 0],
  combatIdle: [2.2, 0],
  jump:       [1.15, 0],
  turnLeft:   [0.9, 0],
  turnRight:  [0.9, 0]
};

// Motion presets, not sex detection. All styles work on the same rig.
const profiles={
  dwarf:   {roll:.044,sway:.082,track:-.004,twist:.136,arm:.23},
  neutral: {roll:.053,sway:.037,track:.014,twist:.099,arm:.36},
  female:  {roll:.082,sway:.021,track:.028,twist:.087,arm:.39},
  male:    {roll:.035,sway:.062,track:.005,twist:.124,arm:.32}
};
export const motions=Object.keys(styles);
export const extraMotions=Object.keys(extraStyles);
export const allMotions=[...motions,...extraMotions];
export const builds=Object.keys(profiles);

export function defaults(mode){
  if(mode in styles){const [seconds,stride]=styles[mode];return {seconds,stride}}
  if(mode in extraStyles){const [seconds,stride]=extraStyles[mode];return {seconds,stride}}
  throw Error('Unknown motion: '+mode);
}
export function walkClip(rig,options={}){return motionClip(rig,'walk',options)}
/** @param {any} rig @param {string} [profile] @param {{includeExtra?: boolean}} [options] */
export function library(rig,profile='neutral',{includeExtra=false}={}){
  const list=includeExtra?allMotions:motions;
  return list.map(mode=>motionClip(rig,mode,{profile}));
}
const {sin,cos,atan2,PI,hypot}=Math;
const acos=x=>Math.acos(Math.max(-1,Math.min(1,x)));
const axis=(k,v)=>{const q=[0,0,0,cos(v/2)];q[k]=sin(v/2);return q};
const inv=([x,y,z,w])=>[-x,-y,-z,w];
const mul=([x,y,z,w],[a,b,c,d])=>[w*a+x*d+y*c-z*b,w*b+y*d+z*a-x*c,w*c+z*d+x*b-y*a,w*d-x*a-y*b-z*c];
const rot=(x,y=0,z=0)=>mul(axis(0,x),mul(axis(1,y),axis(2,z)));

function extraClip(rig,mode,{profile='neutral',seconds,hipSwing=1,bow=0}={}){
  const preset=defaults(mode);
  seconds??=preset.seconds;
  if(!builds.includes(profile))throw Error('Unknown motion profile: '+profile);
  if(!Number.isFinite(seconds)||seconds<.3||seconds>6)throw Error('Invalid seconds for '+mode);
  if(!Number.isFinite(hipSwing)||hipSwing<0||hipSwing>2||!Number.isFinite(bow)||bow<0||bow>1)
    throw Error('hipSwing 0-2, bow 0-1');
  const {names,points:p}=rig, N=48;
  const times=Float32Array.from({length:N+1},(_,i)=>seconds*i/N), tracks=new Map();
  let frame=0;
  function key(name,values){
    if(!tracks.has(name))tracks.set(name,new Float32Array(values.length*(N+1)));
    tracks.get(name).set(values,frame*values.length);
  }
  const restArmZ=Math.abs(atan2(p[7][1]-p[6][1],Math.abs(p[7][0]-p[6][0])));
  for(;frame<N;frame++){
    const t=frame/N, phase=2*PI*t;
    if(mode==='tpose'){
      key('Hips',[p[0][0],p[0][1],p[0][2]]);
      key('Hips.rotation',[0,0,0,1]);
      // Lift A-pose arms horizontally into clean game-engine T-pose
      key('LeftArm',axis(2,restArmZ));
      key('RightArm',axis(2,-restArmZ));
      key('LeftForeArm',[0,0,0,1]);
      key('RightForeArm',[0,0,0,1]);
    }else if(mode==='combatIdle'){
      const br=sin(phase);
      const drop=.055+br*.007;
      const pelvis=rot(.08,-.36,0);
      key('Hips',[p[0][0],p[0][1]-drop,p[0][2]]);
      key('Hips.rotation',pelvis);
      key('Spine',rot(.06,.16,0));
      key('Chest',rot(.05+br*.02,.18,0));
      key('Head',rot(-.10,.08,0));
      key('LeftUpLeg',rot(-.34,.12,.04));
      key('LeftLeg',axis(0,.54));
      key('LeftFoot',axis(0,-.20));
      key('RightUpLeg',rot(.18,-.14,-.06));
      key('RightLeg',axis(0,.34));
      key('RightFoot',axis(0,-.28));
      key('LeftArm',rot(-.72+br*.04,.24,-.32));
      key('LeftForeArm',rot(-1.12,.25,0));
      key('RightArm',rot(-.56-br*.04,-.26,.34));
      key('RightForeArm',rot(-1.26,-.30,0));
    }else if(mode==='jump'){
      // Anticipation crouch (0..0.24) -> launch & airtime (0.24..0.76) -> soft landing (0.76..1.0)
      let yOff=0, knee=.08, lean=.04, armUp=0;
      if(t<.24){
        const k=sin((t/.24)*PI*.5);
        yOff=-.095*k; knee=.68*k; lean=.18*k; armUp=-.35*k;
      }else if(t<.76){
        const k=sin(((t-.24)/.52)*PI);
        yOff=.22*k; knee=.38*k; lean=-.07*k; armUp=1.15*k;
      }else{
        const k=sin(((t-.76)/.24)*PI);
        yOff=-.065*k; knee=.48*k; lean=.12*k; armUp=-.20*k;
      }
      key('Hips',[p[0][0],p[0][1]+yOff,p[0][2]]);
      key('Hips.rotation',rot(lean*.4,0,0));
      key('Spine',rot(lean*.5,0,0));
      key('Chest',rot(lean*.3,0,0));
      key('Head',rot(-lean*.5,0,0));
      key('LeftUpLeg',rot(-knee*.62,0,.03));
      key('LeftLeg',axis(0,knee));
      key('LeftFoot',axis(0,-knee*.32));
      key('RightUpLeg',rot(-knee*.62,0,-.03));
      key('RightLeg',axis(0,knee));
      key('RightFoot',axis(0,-knee*.32));
      key('LeftArm',rot(-armUp,0,-.45+armUp*.22));
      key('LeftForeArm',axis(0,-.26-Math.max(0,armUp)*.3));
      key('RightArm',rot(-armUp,0,.45-armUp*.22));
      key('RightForeArm',axis(0,-.26-Math.max(0,armUp)*.3));
    }else{
      // turnLeft / turnRight: in-place pivot step loop
      const dir=mode==='turnLeft'?1:-1;
      const s=sin(phase), step=Math.max(0,sin(phase));
      const yaw=dir*(.38*sin(phase*.5));
      key('Hips',[p[0][0],p[0][1]-.018-.014*Math.abs(s),p[0][2]]);
      key('Hips.rotation',rot(.02,yaw,dir*.03*s));
      key('Spine',rot(.02,dir*.12*s,0));
      key('Head',rot(0,dir*.18*s,0));
      key('LeftUpLeg',rot(-step*.28,dir*.16*step,.03));
      key('LeftLeg',axis(0,.12+step*.42));
      key('LeftFoot',axis(0,-.10-step*.18));
      key('RightUpLeg',rot(-(1-step)*.18,-dir*.12*(1-step),-.03));
      key('RightLeg',axis(0,.12+(1-step)*.28));
      key('RightFoot',axis(0,-.10-(1-step)*.12));
      key('LeftArm',rot(.14*s,0,-.34));
      key('LeftForeArm',axis(0,-.24));
      key('RightArm',rot(-.14*s,0,.34));
      key('RightForeArm',axis(0,-.24));
    }
  }
  const channels=[];
  for(const [name,data] of tracks){
    const width=data.length/(N+1);
    data.set(data.subarray(0,width),N*width);
    channels.push({id:names.indexOf(name.split('.')[0]),path:width===3?'translation':'rotation',data,width});
  }
  return {hipSwing,bow,name:mode[0].toUpperCase()+mode.slice(1),profile,times,channels,period:times[N],distance:0};
}

/** @param {any} rig @param {string} mode @param {{profile?: string, stride?: number, seconds?: number, hipSwing?: number, bow?: number}} [options] */
export function motionClip(rig,mode,{profile='neutral',stride,seconds,hipSwing=1,bow}={}){
  if(mode in extraStyles)return extraClip(rig,mode,{profile,seconds,hipSwing,bow:bow??0});
  const preset=defaults(mode);
  stride??=preset.stride;seconds??=preset.seconds;
  const idle=mode==='idle',N=72;
  if(!builds.includes(profile))throw Error('Unknown motion profile: '+profile);
  const [,,contact,lift,lean,swing,bend,compress]=styles[mode], running=contact<.5;
  if(!Number.isFinite(stride)||!Number.isFinite(seconds)|| (idle ? stride!==0||seconds<1||seconds>6 :
    stride<.2||stride>(running?1.4:.8)||seconds<(running ? .5:.6)||seconds>2))
    throw Error('Invalid stride or seconds for '+mode);
  const strut=mode==='swagger', sway=mode==='sway', dwarf=profile==='dwarf';
  bow??=dwarf ? .78:strut ? .32:0;
  if(!Number.isFinite(hipSwing)||hipSwing<0||hipSwing>2||!Number.isFinite(bow)||bow<0||bow>1)
    throw Error('hipSwing 0-2, bow 0-1');
  const {names,points:p}=rig, style=profiles[profile];
  const breadth=Math.max(.78,Math.min(1.48,rig.width/.12));
  const amplitude=hipSwing*(.68+.32*breadth);
  const legs=['Left','Right'].map((tag,i)=>{
    const hip=names.indexOf(tag+'UpLeg'),knee=hip+1,foot=knee+1;
    const [,ay,az]=sub(p[knee],p[hip]),[,by,bz]=sub(p[foot],p[knee]);
    return {tag,hip,knee,foot,a:hypot(ay,az),b:hypot(by,bz),alpha:atan2(az,-ay),beta:atan2(bz,-by),side:i?-1:1};
  });
  const scale=Math.min(...legs.map(l=>l.a+l.b))/.445,distance=stride*scale;
  const times=Float32Array.from({length:N+1},(_,i)=>seconds*i/N),tracks=new Map();
  function key(name,values){
    if(!tracks.has(name))tracks.set(name,new Float32Array(values.length*(N+1)));
    tracks.get(name).set(values,frame*values.length);
  }
  let frame=0;
  for(;frame<N;frame++){
    const t=frame/N,phase=2*PI*t, shift=sin(phase+.18);
    const yaw=idle?0:-amplitude*(sway ? .165 : running ? .112 : .071)*cos(phase-.22);
    const roll=idle?0:amplitude*(sway ? .143 : style.roll)*shift*(running ? .65:1);
    const pelvis=rot(0,yaw,roll);
    const sideShift=scale*amplitude*(idle ? .004:sway ? .042:strut ? .032:running ? .008:.015)*shift;
    const pulse=cos(2*phase-2*PI*contact);
    let drop=scale*(idle ? .006+.002*sin(phase):running ? .032+compress*.5*pulse:.016-compress*.60*pulse);
    drop+=scale*bow*(strut ? .044 : .025);
    for(const leg of legs){
      const {hip,foot,a,b,side}=leg;
      const u=(t+(side<0 ? .5:0))%1, f=Math.max(0,(u-contact)/(idle?1:1-contact));
      const v=sin(PI*f),liftY=scale*lift*v*v*(1+(running ? .44:.1)*sin(2*PI*f));
      const travel=distance*(contact/2-u+f*f*(3-2*f)-(running ? .12:0)*v*v);
      const [hx,hy,hz]=sub(p[hip],p[0]);
      const h=mul(mul(pelvis,[hx,hy,hz,0]),inv(pelvis));
      const rest=Math.abs(p[foot][0]-p[0][0]);
      const track=idle?rest:sway?Math.max(.025,.038*breadth):
        Math.max(.036,rest-style.track*scale*(running?1.32:1)+(strut ? .024 : 0)+bow*.009);
      const dx=side*track-h[0]-sideShift;
      const dz=(idle?p[foot][2]-p[0][2]:travel)-h[2];
      const lateral=p[foot][0]-p[hip][0];
      const reach=Math.sqrt(Math.max(0,(a+b-.0006)**2+lateral*lateral-dx*dx-dz*dz));
      const dy=p[0][1]+h[1]-p[foot][1]-liftY+rig.soles[side>0?0:1];
      drop=Math.max(drop,dy-reach);
      leg.target={dx,dy,dz,lateral,f,v};
    }
    key('Hips',[p[0][0]+sideShift,p[0][1]-drop,p[0][2]]);
    key('Hips.rotation',pelvis);
    const twist=idle ? .018*sin(phase):(strut ? .198:style.twist)*cos(phase-.26)*(running?1.34:1);
    const bankTorso=(strut ? -.113 : sway ? .042 : style.sway)*sin(phase-.11)*(idle ? .24:1);
    const chest=rot(lean,-twist,bankTorso);
    key('Spine',mul(inv(pelvis),chest));
    key('Chest',rot(.016*sin(phase)*(idle?1:.3),-.16*twist));
    key('Head',rot(-lean*.8,twist*.87,-bankTorso*.7));
    for(const {hip,knee,foot,a,b,alpha,beta,tag,side,target} of legs){
      const {dx,dy,dz,lateral,f,v}=target;
      const down=dy-drop, plane=Math.sqrt(Math.max(0,down*down+dx*dx-lateral*lateral));
      const bank=atan2(dx,down)-atan2(lateral,plane),len=hypot(plane,dz);
      const thigh=atan2(dz,plane)+acos((a*a+len*len-b*b)/(2*a*len));
      const kneeFlex=acos((len*len-a*a-b*b)/(2*a*b));
      const upper=alpha-thigh,lower=beta-thigh+kneeFlex;
      const angle=-side*bow*(running ? .25:.54), k=sin(angle/2)/hypot(dx,down,dz);
      const swivel=[dx*k,-down*k,dz*k,cos(angle/2)];
      const world=mul(swivel,mul(axis(2,bank),axis(0,upper)));
      key(names[hip],mul(inv(pelvis),world));
      key(names[knee],axis(0,lower-upper));
      const pitch=(running ? .48:.25)*sin(2*PI*f)*v;
      key(names[foot],mul(inv(mul(world,axis(0,lower-upper))),rot(pitch,side*bow*.23)));
      const arm=side*cos(phase-(strut ? .47:.20));
      key(tag+'Arm',rot(swing*arm+(running ? .46:.048)-lean,0,-side*(style.arm+(running ? .095:strut ? -.09:0))));
      key(tag+'ForeArm',axis(0,-bend+arm*(idle ? .02:running ? .19:.10)));
      key(tag+'Hand',axis(0,.06*arm));
    }
  }
  const channels=[];
  for(const [name,data] of tracks){
    const width=data.length/(N+1);
    data.set(data.subarray(0,width),N*width);
    channels.push({id:names.indexOf(name.split('.')[0]),path:width===3?'translation':'rotation',data,width});
  }
  return {hipSwing,bow,name:mode[0].toUpperCase()+mode.slice(1),profile,times,channels,period:times[N],distance};
}
