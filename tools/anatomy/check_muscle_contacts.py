"""Independent sparse triangle ray-parity/depth witness for emitted muscle meshes.
Checks actual geometry, not section estimates. Samples are not an exact
Boolean intersection result or proof of fully non-overlapping volumes."""
import json,sys,itertools
import numpy as np
from check_hip_contacts import closest_triangle_distance

def sample(a,b,bf,lo,hi,lim=80):
 a=a[((a>lo)&(a<hi)).all(1)]
 if len(a)>lim:a=a[np.linspace(0,len(a)-1,lim,dtype=int)]
 if not len(a):return 0,0,0
 tri=b[bf];p=tri[:,0];e=tri[:,1]-p;g=tri[:,2]-p;d=np.array([1.,.019,.031])
 h=np.cross(d,g);det=np.einsum('ij,ij->i',e,h)
 keep=abs(det)>1e-8;p,e,g,h,det=p[keep],e[keep],g[keep],h[keep],det[keep];inv=1/det
 hits=[];batch=max(3,min(80,300000//max(1,len(p))))
 for i in range(0,len(a),batch):
  s=a[i:i+batch,None,:]-p;u=np.einsum('ijk,jk->ij',s,h)*inv;q=np.cross(s,e[None,:,:]);v=np.einsum('ijk,k->ij',q,d)*inv;t=np.einsum('ijk,jk->ij',q,g)*inv
  hit=(np.sum((u>=0)&(v>=0)&(u+v<=1)&(t>1e-6),axis=1)%2)==1;hits.extend(a[i:i+batch][hit])
 depths=[closest_triangle_distance(p,b,bf) for p in hits];depths=[q for q in depths if q>.1]
 return len(depths),len(a),max(depths,default=0)

if __name__=='__main__':
 for line in sys.stdin:
  j=json.loads(line);objs=[]
  for o in j['objects']:
   v=np.array(o['p']).reshape(-1,3);f=np.array(o['i']).reshape(-1,3);objs.append((o,v,f,v.min(0),v.max(0)))
  out={}
  for scope in ['muscle-bone','muscle-muscle']:
   probes=hits=0;worst=[];pairs=0
   for a,b in itertools.combinations(objs,2):
    o,p,f,l,h=a;q,v,g,m,n=b
    types=[o['kind'],q['kind']]
    if 'muscle' not in types:continue
    if scope=='muscle-bone' and 'bone' not in types:continue
    if scope=='muscle-muscle' and 'bone' in types:continue
    if np.any(h<m) or np.any(n<l):continue
    x,c,d=sample(p,v,g,m,n);y,k,e=sample(v,p,f,l,h);probes+=c+k;hits+=x+y;pairs+=1
    if x+y:worst.append({'a':o['id'],'b':q['id'],'penetratingProbes':x+y,'depthMm':max(d,e)})
   out[scope]={'overlappingAABBPairs':pairs,'testedProbes':probes,'penetratingProbesGT0.1mm':hits,'pairsWithHits':len(worst),'worst':sorted(worst,key=lambda x:-x['depthMm'])[:12]}
  print(json.dumps({'sexProfile':j['sexProfile'],'model':j['model'],'result':out}),flush=True)
