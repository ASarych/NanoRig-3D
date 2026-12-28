"""Neutral-rest pair screening from actual triangle meshes, independent of fields.

Checks every AABB-overlapping pair, deterministic distributed sample of up to 160
vertices within the opposite mesh bounding box, in both directions.
Reports witnessed (not exhaustive) interior vertices and nearest surface depth.
No source-surface clinical validation. Input: JSON line per complete skeleton.
"""
import json,sys,itertools
import numpy as np
from check_hip_contacts import closest_triangle_distance

def interior_sample(a,b,f,limit=160):
    a=a[((a>b.min(0))&(a<b.max(0))).all(1)]
    if not len(a):return 0,0,0,0
    n=len(a)
    if n>limit:a=a[np.linspace(0,n-1,limit,dtype=int)]
    tri=b[f];p=tri[:,0];e=tri[:,1]-p;g=tri[:,2]-p
    d=np.array([1.,.019,.031]);h=np.cross(d,g);det=np.einsum('ij,ij->i',e,h)
    keep=np.abs(det)>1e-8;p,e,g,h,det=p[keep],e[keep],g[keep],h[keep],det[keep]
    inv=1/det;hits=[];batch=max(4,min(100,400000//max(1,len(p))))
    for i in range(0,len(a),batch):
        s=a[i:i+batch,None,:]-p
        u=np.einsum('ijk,jk->ij',s,h)*inv;q=np.cross(s,e[None,:,:])
        v=np.einsum('ijk,k->ij',q,d)*inv;t=np.einsum('ijk,jk->ij',q,g)*inv
        mask=(np.sum((u>=0)&(v>=0)&(u+v<=1)&(t>1e-6),axis=1)%2)==1
        hits.extend(a[i:i+batch][mask])
    depths=[closest_triangle_distance(x,b,f) for x in hits]
    credible=[x for x in depths if x>.05]
    return len(credible),len(a),n,max(credible,default=0)
for line in sys.stdin:
    case=json.loads(line);bs=[(b['id'],np.asarray(b['p']).reshape(-1,3),np.asarray(b['i']).reshape(-1,3)) for b in case['bones']]
    pairs=sampled=eligible=0;hits=[]
    for (na,a,af),(nb,b,bf) in itertools.combinations(bs,2):
        if np.any(a.max(0)<b.min(0)) or np.any(b.max(0)<a.min(0)):continue
        pairs+=1
        ha,sa,ea,da=interior_sample(a,b,bf);hb,sb,eb,db=interior_sample(b,a,af)
        sampled+=sa+sb;eligible+=ea+eb
        if ha+hb:hits.append(dict(a=na,b=nb,inside=[ha,hb],samples=[sa,sb],depthMm=round(max(da,db),3)))
    print(json.dumps(dict(case=case['case'],objects=len(bs),vertices=sum(len(a) for _,a,_ in bs),candidatePairs=pairs,sampled=sampled,eligible=eligible,hits=sorted(hits,key=lambda x:-x['depthMm']))),flush=True)
