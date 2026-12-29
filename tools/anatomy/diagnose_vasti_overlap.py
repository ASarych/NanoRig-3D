"""No new generation: locate actual P46 female VL/VI overlaps relative to
reconstructed P45 prior and P46 emitted stations. Fallback-like is
geometric evidence, not the original unsaved solver acceptance tag."""
import argparse,gzip,json,sys
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
from check_hip_contacts import closest_triangle_distance
from check_muscle_contacts import sample
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('prior_full_export',type=Path);parser.add_argument('actual_lower_witness',type=Path);args=parser.parse_args()
with gzip.open(args.prior_full_export,'rt')as f:prior=json.load(f)
with gzip.open(args.actual_lower_witness,'rt')as f:actual=json.load(f)
body=prior['body']['left'];hip=np.asarray(body['hip']);axis=np.asarray(body['knee'])-hip;length=np.linalg.norm(axis);axis/=length
u=np.array([1.,0.,0.])-axis*axis[0];u/=np.linalg.norm(u);v=np.cross(axis,u);v*=1 if v[2]>0 else -1
ang=2*np.pi*np.arange(32)/32;d=np.c_[np.cos(ang),np.sin(ang)];perp=np.c_[-d[:,1],d[:,0]]
ids=['left.muscle.vastus_lateralis','left.muscle.vastus_intermedius']
old={q['id']:q for q in prior['diagnostics']['muscleContactMeshes'] if q['id'] in ids};new={q['id']:q for q in actual['objects']if q['id'] in ids}
assert set(old)==set(new)==set(ids)
def rings(q):
 p=np.array(q['p']).reshape(-1,3);assert (len(p)-2)%32==0
 r=p[:-2].reshape(-1,32,3);xyz=r-hip;mlap=np.stack([xyz@u,xyz@v],axis=-1);t=(xyz@axis).mean(1)
 # Exact polar-center fit by perpendicular line constraints.
 center=np.einsum('rjk,jk,jl->rl',mlap,perp,perp)*2/32
 radial=np.einsum('rjk,jk->rj',mlap-center[:,None,:],d)
 error=np.max(abs(np.einsum('rjk,jk->rj',mlap-center[:,None,:],perp)),axis=1)
 order=np.argsort(t);return t[order],center[order],radial[order],error[order],p,np.array(q['i']).reshape(-1,3)
data={}
for id in ids:
 t,c,r,e,p,f=rings(old[id]);x,y,z,h,pp,ff=rings(new[id])
 c0=np.stack([np.interp(x,t,c[:,i])for i in range(2)],axis=1);r0=np.stack([np.interp(x,t,r[:,i])for i in range(32)],axis=1)
 shift=np.linalg.norm(y-c0,axis=1);ratio=np.sum(z*r0,axis=1)/np.sum(r0*r0,axis=1);fiterr=np.max(abs(z-r0*ratio[:,None]),axis=1)
 # Geometric fallback: emitting exactly the prior point set after one
 # uniform muscle radius factor should preserve center and shape.
 likely=(shift<.08)&(fiterr<.08)
 scale=float(np.median(ratio[likely]))if likely.any()else None
 if scale is not None:likely &= abs(ratio-scale)<.003
 rec=[{'station':i,'axialMm':float(t),'fraction':float(t/length),'centerShiftMm':float(sh),'radialFitResidualMm':float(er),'radiusScale':float(k),'fallbackLike':bool(l)}for i,(t,sh,er,k,l)in enumerate(zip(x,shift,fiterr,ratio,likely))]
 source=next(a for a in actual['muscleWitness']if a['id']==id)['reference']
 data[id]={'sourceAggregate':{k:source[k]for k in ['compartmentStations','compartmentAccepted','compartmentRejected']},'priorRayFitMaxMm':float(e.max()),'candidateRayFitMaxMm':float(h.max()),'inferredScale':scale,'fallbackLikeCount':int(likely.sum()),'stations':rec,'points':pp,'tri':ff}
def actual_hits(a,b,bf):
 lo=b.min(0);hi=b.max(0);a=a[((a>lo)&(a<hi)).all(1)];a=a[np.linspace(0,len(a)-1,min(80,len(a)),dtype=int)]if len(a)else a
 tri=b[bf];p=tri[:,0];e=tri[:,1]-p;g=tri[:,2]-p;d=np.array([1.,.019,.031]);h=np.cross(d,g);det=np.einsum('ij,ij->i',e,h);keep=abs(det)>1e-8;p,e,g,h,det=p[keep],e[keep],g[keep],h[keep],det[keep];inv=1/det
 s=a[:,None,:]-p;u=np.einsum('ijk,jk->ij',s,h)*inv;q=np.cross(s,e[None,:,:]);v=np.einsum('ijk,k->ij',q,d)*inv;t=np.einsum('ijk,jk->ij',q,g)*inv;hit=(np.sum((u>=0)&(v>=0)&(u+v<=1)&(t>1e-6),axis=1)%2)==1
 return [(x,closest_triangle_distance(x,b,bf))for x in a[hit]]
hits=[]
for a,b in [ids,ids[::-1]]:
 for q,depth in actual_hits(data[a]['points'],data[b]['points'],data[b]['tri']):
  if depth<=.1:continue
  t=float((q-hip)@axis);loc={}
  for id in ids:
   s=data[id]['stations'];inds=sorted(range(len(s)),key=lambda k:abs(s[k]['axialMm']-t))[:2]
   loc[id]=[{'station':i,'deltaMm':s[i]['axialMm']-t,'fallbackLike':s[i]['fallbackLike']}for i in inds]
  hits.append({'surface':a,'inside':b,'depthMm':float(depth),'axialMm':t,'fraction':t/length,'nearestStations':loc})
for q in data.values():q.pop('points');q.pop('tri')
out={'source':'P45 and P46 actual same direct female profile, no new geometry; inferred fallback-like, not saved exact acceptance tags','axisLengthMm':float(length),'groups':data,'hits':sorted(hits,key=lambda q:-q['depthMm'])}
print(json.dumps(out,indent=2))
