// Infer surface patches, not materials: never weld across nearby but disconnected layers.
export function equipmentPatches(xyz,idx,weld,joints,heel,options) {
  const tags=['','chest-panel','shoulder-shell','bracer','hanging-cloth','leg-panel'];
  const prior=[0,.70,.84,.70,.24,.58], faces=[],edges=new Map();
  if(options!==true && options!==false &&
    (!options||Object.getPrototypeOf(options)!==Object.prototype))
    throw Error('equipment: expected boolean or patch stiffness map');
  const labels=new Uint16Array(xyz.length),parts=[],count=xyz.length;
  if(options===false)return {parts,labels};
  const find=i=>{while(faces[i].root!==i){faces[i].root=faces[faces[i].root].root;i=faces[i].root}return i};
  for(let n=0;n<idx.length;n+=3){
    const v=[weld[idx[n]],weld[idx[n+1]],weld[idx[n+2]]], [a,b,c]=v.map(i=>xyz[i]);
    const u=b.map((x,k)=>x-a[k]),t=c.map((x,k)=>x-a[k]);
    const normal=[u[1]*t[2]-u[2]*t[1],u[2]*t[0]-u[0]*t[2],u[0]*t[1]-u[1]*t[0]];
    const area=Math.hypot(...normal);
    if(area<1e-11)continue;
    const [x,y,z]=a.map((p,k)=>(p+b[k]+c[k])/3),s=x<0?7:0,ax=Math.abs(x);
    // Fitted landmarks gate plausible locations, but do not constitute a patch boundary by themselves.
    const wrist=joints[8+s],elbow=joints[7+s],arm=joints[6+s];
    const fore=elbow.map((v,k)=>v-wrist[k]);
    const foreT=fore.reduce((s,v,k)=>s+v*([x,y,z][k]-wrist[k]),0)/Math.max(1e-9,fore.reduce((s,v)=>s+v*v,0));
    const armX=Math.abs(arm[0])+Math.max(0,.78-y)*.40;
    const legReach=(Math.abs(joints[9+s][0])+Math.abs(wrist[0]))*.5;
    const cloth=ax<legReach&&y>.12&&y<joints[0][1]+.04&&(ax<.065||z<heel-.008);
    const kind=y>.83?0: y>arm[1]-.09&&y<arm[1]+.04&&ax>Math.abs(arm[0])*.82?2:
      y<elbow[1]+.03&&y>wrist[1]+.012&&foreT>.17&&ax>armX-.01?3:
      y>.54&&y<.82&&ax<armX+.012?1:cloth?4:
      y>.085&&y<joints[9+s][1]-.025&&ax>.035&&ax<legReach?5:0;
    const zone=kind*4+(kind===1?(z>=joints[2][2]?1:2):kind&&kind!==4?(s?2:1):0);
    const i=faces.length;
    faces.push({root:i,zone,v,normal:normal.map(x=>x/area),area,rim:0,border:0});
    for(let j=0;j<3;j++){
      // Exact for any vertex count up to 2^26 (meshes are capped at 250k).
      const a=v[j],b=v[(j+1)%3],key=Math.min(a,b)*count+Math.max(a,b);
      if(!edges.has(key))edges.set(key,[]);
      edges.get(key).push(i);
    }
  }
  for(const [key,ids] of edges){
    const [i,j]=ids, f=faces[i],g=faces[j];
    const smooth=ids.length===2 && f.normal.reduce((s,v,k)=>s+v*g.normal[k],0)>.57;
    if(smooth&&f.zone===g.zone){if(f.zone)faces[find(j)].root=find(i);continue}
    const a=xyz[Math.floor(key/count)],b=xyz[key%count],len=Math.hypot(...a.map((v,k)=>v-b[k]));
    for(const id of ids){faces[id].border+=len;if(!smooth)faces[id].rim+=len}
  }
  const groups=new Map();
  for(let i=0;i<faces.length;i++){
    const f=faces[i];if(!f.zone)continue;
    const r=find(i);
    if(!groups.has(r))groups.set(r,{tri:[],area:0,rim:0,border:0,n:[0,0,0]});
    const g=groups.get(r);g.tri.push(i);g.area+=f.area;g.rim+=f.rim;g.border+=f.border;
    f.normal.forEach((v,k)=>g.n[k]+=v*f.area);
  }
  const votes=new Float32Array(xyz.length);
  for(const g of groups.values()){
    // Require an actual crease/open rim; arbitrary anatomical cuts do not count.
    const evidence=g.rim/(g.border||1);
    if(g.tri.length<16||g.area<.0018||g.area>((faces[g.tri[0]].zone>>2)===1 ? .38 : .22)||evidence<.22)continue;
    const first=g.tri[0],zone=faces[first].zone,k=zone>>2;
    const id=tags[k]+(k===1?['','-front','-back']:['','-L','-R'])[zone%4]+':'+first;
    const stiffness=+(prior[k]*(.53+.27*Math.min(1,evidence)+.20*Math.min(1,Math.hypot(...g.n)/g.area))).toFixed(3);
    parts.push({id,kind:tags[k],vertices:0,stiffness});
    for(const i of g.tri)for(const v of faces[i].v)if(faces[i].area>votes[v]){
      votes[v]=faces[i].area;labels[v]=parts.length;
    }
  }
  for(let i=0;i<labels.length;i++)if(weld[i]===i&&labels[i])parts[labels[i]-1].vertices++;
  const used=parts.filter(p=>p.vertices>=14),remap=[0,...parts.map(p=>used.indexOf(p)+1)];
  // Label all split shading vertices from their welded representative.
  const out=Uint16Array.from(weld,i=>remap[labels[i]]);
  for(const [id,value] of Object.entries(options)){
    const p=used.find(p=>p.id===id);
    if(!p||!Number.isFinite(value)||value<0||value>1)throw Error('Invalid equipment override: '+id);
    p.stiffness=value;
  }
  return {parts:used,labels:out};
}
