"""Neutral-rest pair screening from actual triangle meshes, independent of fields.

Checks every AABB-overlapping pair, deterministic distributed sample of up to 160
vertices within the opposite mesh bounding box, in both directions.
Reports witnessed (not exhaustive) interior vertices and nearest surface depth.
No source-surface clinical validation. Input: JSON line per complete skeleton.
"""
import json,sys,itertools
import numpy as np
from check_hip_contacts import closest_triangle_distance
from scipy.spatial import cKDTree

def interior_sample(a,b,f,blo,bhi,limit=160):
    a=a[((a>blo)&(a<bhi)).all(1)]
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
def named_joint(a,b):
    n={a,b}
    if 'sacrum' in n and n&{'L5','left.osCoxae','right.osCoxae','coccyx.Co1'}:return True
    if n=={'coccyx.Co1','coccyx.Co2-Co4'} or n=={'sternum.manubrium','sternum.body'}:return True
    if 'sternum.manubrium' in n and n&{'left.clavicle','right.clavicle'}:return True
    for side in ('left','right'):
        if n=={side+'.hand.index.metacarpal',side+'.hand.trapezium'}:return True
        for level in range(1,13):
            if n=={side+'.rib'+str(level),'T'+str(level)}:return True
    return bool(a[:1] in 'TL' and b[:1] in 'TL' and a[1:].isdigit() and b[1:].isdigit() and
                ((a[0]==b[0] and abs(int(a[1:])-int(b[1:]))==1) or n=={'T12','L1'}))
def candidate_gap(a,b,bf,lo,hi,limit=6):
    # Select the closest vertex candidates, then compute exact distance
    # to every target triangle for those points. This is a candidate
    # upper bound of the all-surface minimum, not an exact mesh distance.
    p=a[((a>=lo-20)&(a<=hi+20)).all(1)]
    if not len(p):p=a
    d,_=cKDTree(b).query(p)
    m=min(limit,len(p));ids=np.argpartition(d,m-1)[:m]
    return min(closest_triangle_distance(p[j],b,bf) for j in ids)
for line in sys.stdin:
    case=json.loads(line);bs=[]
    for b in case['bones']:
        p=np.asarray(b['p']).reshape(-1,3);f=np.asarray(b['i']).reshape(-1,3)
        bs.append((b['id'],p,f,p.min(0),p.max(0)))
    pairs=sampled=eligible=0;hits=[];gaps=[]
    for (na,a,af,alo,ahi),(nb,b,bf,blo,bhi) in itertools.combinations(bs,2):
        if '--gaps' in sys.argv and named_joint(na,nb):
            v=min(candidate_gap(a,b,bf,blo,bhi),candidate_gap(b,a,af,alo,ahi))
            item=dict(a=na,b=nb,distanceMm=round(v,3))
            if '.rib' in na and nb.startswith('T'):
                points=np.vstack([a[:12],a[-2]])
                item['headDistanceMm']=round(min(closest_triangle_distance(x,b,bf) for x in points),3)
            if '.rib' in nb and na.startswith('T'):
                points=np.vstack([b[:12],b[-2]])
                item['headDistanceMm']=round(min(closest_triangle_distance(x,a,af) for x in points),3)
            gaps.append(item)
        if np.any(ahi<blo) or np.any(bhi<alo):continue
        pairs+=1
        ha,sa,ea,da=interior_sample(a,b,bf,blo,bhi);hb,sb,eb,db=interior_sample(b,a,af,alo,ahi)
        sampled+=sa+sb;eligible+=ea+eb
        if ha+hb:hits.append(dict(a=na,b=nb,inside=[ha,hb],samples=[sa,sb],depthMm=round(max(da,db),3)))
    out=dict(case=case['case'],objects=len(bs),vertices=sum(len(b[1]) for b in bs),candidatePairs=pairs,sampled=sampled,eligible=eligible,hits=sorted(hits,key=lambda x:-x['depthMm']))
    if '--gaps' in sys.argv:out['candidateGaps']=gaps
    print(json.dumps(out),flush=True)
