"""Independent sampled triangle distance, ray parity and topology checks."""
import json,sys,itertools
import numpy as np
from scipy.spatial import cKDTree
from check_hip_contacts import closest_triangle_distance
def topo(v,f):
 n=len(v);edges=np.sort(np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1)
 _,count=np.unique(edges[:,0]*n+edges[:,1],return_counts=True)
 pa=np.arange(n)
 def root(i):
  while pa[i]!=i:
   pa[i]=pa[pa[i]];i=pa[i]
  return i
 for a,b,c in f:pa[root(b)]=root(a);pa[root(c)]=root(a)
 return len(set(root(i) for i in range(n))),int((count!=2).sum()),float(np.linalg.norm(np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]),axis=1).min())
def penetration(a,b,bf,blo,bhi,lim=150):
 a=a[((a>blo)&(a<bhi)).all(1)]
 if not len(a):return 0,0,0
 if len(a)>lim:a=a[np.linspace(0,len(a)-1,lim,dtype=int)]
 tri=b[bf];p=tri[:,0];e=tri[:,1]-p;g=tri[:,2]-p
 d=np.array([1.,.019,.031]);h=np.cross(d,g);det=np.einsum('ij,ij->i',e,h)
 keep=abs(det)>1e-8;p,e,g,h,det=p[keep],e[keep],g[keep],h[keep],det[keep];inv=1/det
 hits=[];batch=max(3,min(80,350000//max(1,len(p))))
 for i in range(0,len(a),batch):
  s=a[i:i+batch,None,:]-p;u=np.einsum('ijk,jk->ij',s,h)*inv
  q=np.cross(s,e[None,:,:]);v=np.einsum('ijk,k->ij',q,d)*inv;t=np.einsum('ijk,jk->ij',q,g)*inv
  mask=(np.sum((u>=0)&(v>=0)&(u+v<=1)&(t>1e-6),axis=1)%2)==1
  hits.extend(a[i:i+batch][mask])
 # Report all credible penetrations >0.10 mm; coplanar intended
 # contact discretization is not a claim of negative clinical gap.
 dep=[closest_triangle_distance(x,b,bf) for x in hits];dep=[x for x in dep if x>.1]
 return len(dep),len(a),max(dep,default=0)
def gap(a,b,bf):
 d,_=cKDTree(b).query(a);ids=np.argpartition(d,min(5,len(a)-1))[:min(6,len(a))]
 return min(closest_triangle_distance(a[j],b,bf) for j in ids)
scope=set(sys.argv[1].split(',')) if len(sys.argv)>1 else None
for line in sys.stdin:
 x=json.loads(line);objs={}
 for o in x['objects']:
  p=np.array(o['p']).reshape(-1,3);f=np.array(o['i']).reshape(-1,3);objs[o['id']]=(o,p,f,p.min(0),p.max(0))
 invalid=[];out=[];count=0;hits=[];gaps=[]
 for name,(o,p,f,l,h) in objs.items():
  if o['kind']=='bone' or (scope and o['kind'] not in scope):continue
  t=topo(p,f)
  if t[0]!=1 or t[1] or t[2]<1e-8:invalid.append([name,t])
  out.append({'id':name,'kind':o['kind'],'vertices':len(p),'triangles':len(f),'volumeMl':o['volumeMl'],'reference':o['reference'],'topology':t})
  for qid in o['boneIds']:
   if qid in objs:
    _,q,qf,ql,qh=objs[qid];gaps.append({'a':name,'b':qid,'candidateGapMm':gap(p,q,qf)})
 for (na,(a,p,f,l,h)),(nb,(b,q,g,lo,hi)) in itertools.combinations(objs.items(),2):
  if a['kind']==b['kind']=='bone' or (scope and a['kind'] not in scope and b['kind'] not in scope) or np.any(h<lo) or np.any(hi<l):continue
  sa,ca,da=penetration(p,q,g,lo,hi);sb,cb,db=penetration(q,p,f,l,h)
  count+=ca+cb
  if sa+sb:hits.append({'a':na,'b':nb,'inside':[sa,sb],'depthMm':max(da,db),'named':na in b.get('boneIds',[]) or nb in a.get('boneIds',[])})
 print(json.dumps({'sexProfile':x['sexProfile'],'cartilageObjects':len(out),'totalVolumeMl':sum(q['volumeMl'] for q in out),'invalid':invalid,'samples':count,'hits':sorted(hits,key=lambda x:-x['depthMm']),'gaps':gaps,'solids':out}),flush=True)
