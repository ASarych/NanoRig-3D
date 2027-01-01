"""Read-only A/B against the already saved P61 actual specimen.
No geometry generation and no new outputs except JSON on stdout."""
import argparse,gzip,json,hashlib
import numpy as np
from scipy.spatial import cKDTree

def load(p):
    with gzip.open(p,'rt') as f:return json.load(f)
def digest(a):return hashlib.sha256(a.tobytes()).hexdigest()
def stats(a):return {'maxMm':float(np.max(a,initial=0)),'meanMm':float(np.mean(a)) if len(a)else 0.,'p95Mm':float(np.quantile(a,.95)) if len(a)else 0.}
def segment_d2(p,a,b):
    edge=b-a;d=p-a
    t=np.clip(np.einsum('ij,ij->i',d,edge)/np.maximum(np.einsum('ij,ij->i',edge,edge),1e-30),0,1)
    q=d-t[:,None]*edge
    return np.einsum('ij,ij->i',q,q)
def triangle_d2(p,t):
    a,b,c=t[:,0],t[:,1],t[:,2];u=b-a;v=c-a;w=p-a
    uu=np.einsum('ij,ij->i',u,u);uv=np.einsum('ij,ij->i',u,v);vv=np.einsum('ij,ij->i',v,v)
    wu=np.einsum('ij,ij->i',w,u);wv=np.einsum('ij,ij->i',w,v);den=uu*vv-uv*uv
    x=(vv*wu-uv*wv)/np.maximum(den,1e-30);y=(uu*wv-uv*wu)/np.maximum(den,1e-30)
    q=w-x[:,None]*u-y[:,None]*v
    plane=np.einsum('ij,ij->i',q,q)
    edge=np.minimum.reduce([segment_d2(p,a,b),segment_d2(p,b,c),segment_d2(p,c,a)])
    return np.where((den>1e-20)&(x>=0)&(y>=0)&(x+y<=1),plane,edge)
def sample_triangles(v,f,count,seed,region=None):
    t=v[f];center=t.mean(axis=1)
    ix=np.flatnonzero(region(center)) if region else np.arange(len(t))
    if not len(ix):return np.empty((0,3))
    s=t[ix];area=np.linalg.norm(np.cross(s[:,1]-s[:,0],s[:,2]-s[:,0]),axis=1)
    if not area.sum():return np.empty((0,3))
    rng=np.random.default_rng(seed);selected=s[rng.choice(len(s),count,p=area/area.sum())]
    a=rng.random(count);b=rng.random(count);flip=a+b>1;a[flip]=1-a[flip];b[flip]=1-b[flip]
    return selected[:,0]+a[:,None]*(selected[:,1]-selected[:,0])+b[:,None]*(selected[:,2]-selected[:,0])
def surface_distance(samples,v,f):
    if not len(samples):return np.empty(0)
    tri=v[f];centers=tri.mean(axis=1);r=np.linalg.norm(tri-centers[:,None,:],axis=2).max(axis=1)
    # A nearest actual vertex is a valid upper bound on the nearest
    # triangle. Any triangle that could improve that bound must have
    # centroid distance <= bound + its radius. Radius-class partition
    # keeps the exact conservative candidate search economical.
    best=cKDTree(v[np.unique(f)]).query(samples,workers=1)[0]**2
    groups=np.maximum(-10,np.ceil(np.log2(np.maximum(r,1e-10))).astype(int))
    for g in np.unique(groups):
        ids=np.flatnonzero(groups==g);t=tri[ids];tree=cKDTree(centers[ids]);radius=float(r[ids].max())
        for j in range(0,len(samples),256):
            p=samples[j:j+256];upper=np.sqrt(best[j:j+len(p)])
            candidates=tree.query_ball_point(p,upper+radius+1e-8,workers=1)
            counts=np.array([len(c) for c in candidates])
            if not counts.sum():continue
            src=np.repeat(np.arange(len(p)),counts);dst=np.concatenate([np.asarray(c,dtype=np.intp) for c in candidates if len(c)])
            ds=triangle_d2(p[src],t[dst]);np.minimum.at(best,j+src,ds)
    return np.sqrt(best)
def directed(v,f,w,g,region=None,count=5000):
    p=sample_triangles(v,f,count,12345,region)
    dist=surface_distance(p,w,g)
    return {'samples':len(dist),**stats(dist)}
def compare(a,b,body=None):
    av,bv=(np.asarray(q['p'],dtype='<f4').reshape(-1,3)for q in(a,b))
    ai,bi=(np.asarray(q['i'],dtype='<u4')for q in(a,b))
    topo=np.array_equal(ai,bi);same=np.array_equal(av,bv)
    out={'vertices':[len(av),len(bv)],'triangles':[len(ai)//3,len(bi)//3],'positionSha256':[digest(av),digest(bv)],'indexSha256':[digest(ai),digest(bi)],'exactPositionFloat32':same,'exactIndices':topo}
    if topo and len(av)==len(bv):out['matchedVertexDelta']=stats(np.linalg.norm(av.astype(float)-bv,axis=1))
    elif len(av)and len(bv):
        out['nearestVertexDelta']={'baselineToFast':stats(cKDTree(bv).query(av,workers=1)[0]),'fastToBaseline':stats(cKDTree(av).query(bv,workers=1)[0])}
    if not(same and topo):
        v,w=av.astype(float),bv.astype(float);f,g=ai.reshape(-1,3),bi.reshape(-1,3)
        out['sampledPointToTriangle']={'baselineToFast':directed(v,f,w,g),'fastToBaseline':directed(w,g,v,f)}
        if body and a['id']=='body.skin':
            crotch=body['landmarks']['crotchY'];crest=body['superiorIliacCrestY'];rib=body['body']['thoraxLow'][1]
            rings=next(q['rings'] for q in body['diagnostics']['rings'] if q['id']=='torso')
            y=np.array([q['p'][1]for q in rings]);z=np.array([q['p'][2]for q in rings]);order=np.argsort(y)
            def zone(lo,hi):return lambda p:(p[:,1]>=lo)&(p[:,1]<=hi)&(p[:,2]<np.interp(p[:,1],y[order],z[order]))
            for name,region in [('posteriorLumbar',zone(crest,rib)),('posteriorGluteal',zone(crotch,crest))]:
                out[name]={'baselineToFast':directed(v,f,w,g,region,2000),'fastToBaseline':directed(w,g,v,f,region,2000)}
    if 'colorMask'in a and 'colorMask'in b:out['colorMaskEqual']=a['colorMask']==b['colorMask']
    return out
def main():
    p=argparse.ArgumentParser();p.add_argument('baseline');p.add_argument('fast');args=p.parse_args();a,b=load(args.baseline),load(args.fast)
    aa={q['id']:q for q in a['objects']};bb={q['id']:q for q in b['objects']}
    groups={k:compare(aa[k],v,a) for k,v in bb.items()if k in aa};rings={}
    ar={q['id']:q['rings']for q in a['diagnostics']['rings']}
    for q in b['diagnostics']['rings']:
        k,br=q['id'],q['rings']
        if k not in ar:continue
        old=ar[k]
        if len(old)!=len(br):rings[k]={'rows':[len(old),len(br)]};continue
        rings[k]={'rows':len(old),'centerDelta':stats(np.linalg.norm(np.array([v['p']for v in old])-np.array([v['p']for v in br]),axis=1)),
            **{key:stats(np.abs(np.array([v[key]for v in old])-np.array([v[key]for v in br])).ravel()) for key in ('radial','support')}}
    print(json.dumps({'sameParams':a['params']==b['params'],'missingVisibleObjects':[k for k,v in aa.items()if v.get('layer')in ('skin','eye','iris')and k not in bb],
        'visible':groups,'rings':rings,'timing':b['receipt'],'note':'If buffers differ, sampled distances use true nearest triangle from a conservatively bounded centroid search, not nearest vertices. Exact Float32 positions and indices establish identical geometry in the exported format.'},indent=2))
if __name__=='__main__':main()
