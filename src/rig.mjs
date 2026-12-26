// Normalized Y-up humanoids in A-pose, +Z forward. Shared by Node and the viewport.
const sub=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export function bindBody(mesh){
  const {index:idx,info}=mesh;
  const pos=mesh.neutral;
  const count=info.vertices;
  if(Math.abs(info.max[1]-1)>.04||Math.abs(info.min[1])>.04)throw Error('Need normalized Y-up mesh');
  const vector=i=>[pos[3*i],pos[3*i+1],pos[3*i+2]];
  const xyz=Array.from({length:count},(_,i)=>vector(i));
  const quant=(points,k,t=.5)=>points.map(a=>a[k]).sort((a,b)=>a-b)[Math.min(points.length-1,Math.floor(t*points.length))];
  const mid=(ps,def)=>ps.length>4?[0,1,2].map(k=>quant(ps,k)):def;
  const names=[],joints=[],parents=[],segments=[];
  function add(name,parent,p){names.push(name);parents.push(parent);return joints.push(p)-1}
  const boots=xyz.filter(([x,y])=>Math.abs(x)>.025&&y>.025&&y<.085);
  if(boots.length<8)throw Error('Expected boots on both sides');
  const heel=quant(boots,2,.035);
  const cape=xyz.some(([x,y,d])=>y>.10&&y<.29&&Math.abs(x)>.12&&d<heel-.035);
  const z=mid(xyz.filter(([x,y])=>Math.abs(x)<.08&&y>.88),[0,0,0])[2];
  const root=add('Hips',-1,[0,.505,z]), spine=add('Spine',root,[0,.58,z]), chest=add('Chest',spine,[0,.705,z]);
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
    const hip=add(tag+'UpLeg',root,[side*.059,.498,z]);
    const knee=add(tag+'Leg',hip,[foot[0]*.88,.276,foot[2]+.022]);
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
      if(arm && (y>.856||y<.38||Math.abs(x)<Math.min(.209,.084+(.74-y)*.44)&&y<.74||depth<z-.067&&y<.745&&Math.abs(x)<.235)) dist+=.16;
      if(leg && y>.57) dist+=.12;
      if(cape && depth<heel-.035 && y<.6 && id===root)dist=0;
      if(!arm && y>.44&&y<.72&&Math.abs(x)>Math.max(.18,Math.min(.209,.084+(.74-y)*.44))&&depth>z-.05)dist+=.1;
      if(dist<best){best=dist;owner=id}
    }
    w[owner]=1;
    if(cape && p[1]<.50){
      const f=Math.min(1,Math.max(0,(heel+.018-p[2])/.035));
      w[owner]*=1-f;w[root]+=f;
    }
    return w;
  });
  for(let pass=0;pass<12;pass++)weights=weights.map((w,i)=>{
    const r=w.slice();if(!links[i].size)return r;
    for(let j=0;j<N;j++)r[j]*=.43;
    for(const k of links[i])for(let j=0;j<N;j++)r[j]+=.57*weights[k][j]/links[i].size;
    return r;
  });
  const ji=new Uint8Array(count*4),ws=new Float32Array(count*4);
  for(let i=0;i<count;i++){
    const w=weights[seen.get(xyz[i].join(','))],ids=names.map((_,j)=>j).sort((a,b)=>w[b]-w[a]).slice(0,4);
    // Boots are rigid. Do not let the shin pull the sole off the floor.
    const [x,y]=xyz[i];
    if(y<.054 || (y<.09 && xyz[i][2]>heel-.007)){
      ji[i*4]=names.indexOf((x>0?'Left':'Right')+'Foot');
      ws[i*4]=1;continue;
    }
    const total=ids.reduce((s,j)=>s+w[j],0);
    ids.forEach((j,k)=>{ji[4*i+k]=j;ws[4*i+k]=w[j]/total});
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
    return {names,parents,ji,ws,points,local:points.map((p,i)=>i?sub(p,points[parents[i]]):p)};
  }
  return fit;
}

// One in-place stride. Stance moves backward at constant speed. In swing,
// a cubic return matches the velocity of the ground at both ends.
export function walkClip(rig,{stride=.50,seconds=1.12}={}){
    if(!Number.isFinite(stride)||stride<.2||stride>.8||!Number.isFinite(seconds)||seconds<.6||seconds>2)
      throw Error('stride 0.2–0.8, seconds 0.6–2');
    const {names,points:p}=rig, N=48;
    const times=Float32Array.from({length:N+1},(_,i)=>seconds*i/N);
    const tracks=new Map(), period=times[N];
    const {sin,cos,atan2,PI,hypot}=Math;
    const acos=x=>Math.acos(Math.max(-1,Math.min(1,x)));
    const legs=['Left','Right'].map((tag,i)=>{
      const hip=names.indexOf(tag+'UpLeg'),knee=hip+1,foot=knee+1;
      const [,ay,az]=sub(p[knee],p[hip]),[,by,bz]=sub(p[foot],p[knee]);
      const a=hypot(ay,az),b=hypot(by,bz);
      return {tag,hip,knee,foot,a,b,alpha:atan2(az,-ay),beta:atan2(bz,-by),side:i?-1:1};
    });
    const distance=stride*Math.min(...legs.map(l=>l.a+l.b))/.445;
    function key(name,values){
      if(!tracks.has(name))tracks.set(name,new Float32Array(values.length*(N+1)));
      tracks.get(name).set(values,frame*values.length);
    }
    // X rotation after lateral arm lowering around Z.
    function turn(name,x=0,y=0,z=0){
      const a=sin(x/2),b=cos(x/2),c=sin(y/2),d=cos(y/2),e=sin(z/2),f=cos(z/2);
      key(name,[a*d*f+b*c*e,b*c*f-a*d*e,b*d*e+a*c*f,b*d*f-a*c*e]);
    }
    let frame=0;
    for(;frame<N;frame++){
      const t=frame/N, phase=t*2*PI;
      let drop=.012+.014*cos(2*phase-.55);
      for(const leg of legs){
        const {hip,foot,a,b,side}=leg;
        const u=(t+(side<0 ? .5 : 0))%1, swing=Math.max(0,(u-.56)/.44);
        const dz=distance*(.28-u+swing*swing*(3-2*swing));
        const lift=.063*sin(PI*swing)**2;
        const reach=Math.sqrt(Math.max(0,(a+b-.001)**2-dz*dz));
        drop=Math.max(drop,p[hip][1]-p[foot][1]-lift-reach);
        leg.target=[dz,lift,swing];
      }
      key('Hips',[p[0][0],p[0][1]-drop,p[0][2]]);
      turn('Spine',-.028,0,.044*sin(phase));
      turn('Chest',0,-.105*cos(phase-.25),-.026*sin(phase));
      turn('Head',.022,.076*cos(phase-.25));
      for(const {hip,knee,foot,a,b,alpha,beta,tag,side,target} of legs){
        const [dz,lift,swing]=target;
        const down=p[hip][1]-p[foot][1]-drop-lift;
        const len=hypot(down,dz);
        const thigh=atan2(dz,down)+acos((a*a+len*len-b*b)/(2*a*len));
        const bend=acos((len*len-a*a-b*b)/(2*a*b));
        const upper=alpha-thigh,lower=beta-thigh+bend;
        turn(names[hip],upper);
        turn(names[knee],lower-upper);
        turn(names[foot],-lower+.24*sin(2*PI*swing)*sin(PI*swing));
        const arm=side*cos(phase-.2);
        turn(tag+'Arm',.33*arm+.04,0,-side*.34);
        turn(tag+'ForeArm',-.22+.095*arm);
      }
    }
    const channels=[];
    for(const [name,data] of tracks){
      const width=data.length/(N+1);
      data.set(data.subarray(0,width),N*width);
      channels.push({id:names.indexOf(name),path:width===3?'translation':'rotation',data,width});
    }
    return {times,channels,period,distance};
}

export function rigGLB(mesh,rig,clip){
  const {names,parents,ji,ws,points:joints}=rig;
  const glb=mesh.exportGLB(),n=new DataView(glb).getUint32(12,true);
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(glb,20,n)));
  const chunks=[new Uint8Array(glb,28+n)];
  let size=chunks[0].length;
  function push(array,type,dim,componentType=5126,extra={}){
    const buf=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    const bufferView=json.bufferViews.push({buffer:0,byteOffset:size,byteLength:buf.length})-1;
    chunks.push(buf);size+=buf.length;
    return json.accessors.push({type,componentType,bufferView,count:array.length/dim,...extra})-1;
  }
  const attrs=json.meshes[0].primitives[0].attributes;
  attrs.JOINTS_0=push(ji,'VEC4',4,5121);attrs.WEIGHTS_0=push(ws,'VEC4',4);
  const inverse=new Float32Array(joints.flatMap(([x,y,z])=>[1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1]));
  const nodes=joints.map((p,i)=>json.nodes.push({name:names[i],translation:parents[i]<0?p:sub(p,joints[parents[i]])})-1);
  parents.forEach((parent,i)=>{if(parent>=0)(json.nodes[nodes[parent]].children??=[]).push(nodes[i])});
  json.skins=[{joints:nodes,skeleton:nodes[0],inverseBindMatrices:push(inverse,'MAT4',16)}];
  json.nodes[0].skin=0;json.scenes[json.scene??0].nodes.push(nodes[0]);

  if(clip){
    const input=push(clip.times,'SCALAR',1,5126,{min:[0],max:[clip.period]});
    const anim={name:'Walk',samplers:[],channels:[],extras:{stride:clip.distance}};
    for(const {id,path,data,width} of clip.channels){
      const output=push(data,width===3?'VEC3':'VEC4',width);
      const sampler=anim.samplers.push({input,output,interpolation:'LINEAR'})-1;
      anim.channels.push({sampler,target:{node:nodes[id],path}});
    }
    json.animations=[anim];
  }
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
