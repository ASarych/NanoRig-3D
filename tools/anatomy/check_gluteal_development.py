"""Actual mesh differential; no generation. Surface contact is sparse and
not an exact continuous intersection certificate."""
import gzip,json,sys,itertools
import numpy as np
from check_back_witness import Mesh

def section(m,y):
 t=m.v[m.f];lo=t[:,:,1].min(1);hi=t[:,:,1].max(1)
 t=t[(lo<y)&(hi>=y)];pts=[]
 for i,j in ((0,1),(1,2),(2,0)):
  a,b=t[:,i],t[:,j];ok=(a[:,1]<y)!=(b[:,1]<y)
  a,b=a[ok],b[ok]
  if len(a):
   p=a+(b-a)*((y-a[:,1])/(b[:,1]-a[:,1]))[:,None];pts.append(p[:,[0,2]])
 if not pts:return None
 p=np.concatenate(pts);return {'posteriorZmm':float(p[:,1].min()),'lateralXmm':float(p[:,0].max()),'APSpanMm':float(np.ptp(p[:,1])),'transverseSpanMm':float(np.ptp(p[:,0]))}

def main():
 j=json.load(gzip.open(sys.argv[1],'rt'));levels={level:[Mesh(o) for o in j['objects'] if o['kind']=='glute' and o['level']==level] for level in (0,1)}
 fixed=[Mesh(o) for o in j['objects'] if o['kind']!='glute'];witness=j['witness'];r={'model':j['model'],'weightKg':j['weightKg'],'volumes':witness,'fixedTargetMaxChangeMl':max(abs(q['neutralMl']-q['developedMl']) for q in j['fixedTargets']),'fixedTargetsCount':len(j['fixedTargets']),'regionalFat':j['regionalFat'],'topology':{},'contacts':{},'sections':[]}
 for level,muscles in levels.items():
  r['topology'][level]={m.id:m.topology() for m in muscles}
  bad=[];total=hits=0
  for a,b in itertools.chain(itertools.combinations(muscles,2),itertools.product(muscles,fixed)):
   if np.any(a.hi<b.lo) or np.any(b.hi<a.lo):continue
   n,k,d=b.test(a.v,80);m,l,e=a.test(b.v,80);total+=k+l;hits+=n+m
   if n+m:bad.append({'a':a.id,'b':b.id,'hits':n+m,'samples':k+l,'worstDepthMm':max(d,e)})
  r['contacts'][level]={'samples':total,'hitsGT0.1mm':hits,'pairsWithHits':sorted(bad,key=lambda q:-q['worstDepthMm'])}
 gm=lambda lvl:next(m for m in levels[lvl] if m.id.endswith('gluteus_maximus'))
 a,b=gm(0),gm(1);lo=max(a.lo[1],b.lo[1]);hi=min(a.hi[1],b.hi[1])
 for y in np.arange(lo+5,hi-4,10):
  p,q=section(a,y),section(b,y)
  if p and q:r['sections'].append({'yMm':y,'neutral':p,'developed':q,'addedPosteriorProjectionMm':p['posteriorZmm']-q['posteriorZmm'],'addedLateralExtentMm':q['lateralXmm']-p['lateralXmm']})
 r['actualAddedVolumeMlPerSide']=sum(q['actualMl']*(1 if q['level'] else -1) for q in witness)
 r['actualAddedMassKgBilateralSymmetryEstimate']=r['actualAddedVolumeMlPerSide']*2*1.06/1000
 print(json.dumps(r,indent=2))
if __name__=='__main__':main()
