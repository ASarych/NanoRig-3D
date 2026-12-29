"""Actual posterior muscle slab volume and CSA, independent of generator quadrature.
Closed triangle divergence integral uses F=(x,0,0); clipping caps
are perpendicular to y, so their flux is exactly zero. No mesh regeneration.
"""
import gzip,json,sys,math
import numpy as np

def clip(poly,y,above):
 out=[]
 for a,b in zip(poly,np.roll(poly,-1,axis=0)):
  ua=a[1]>=y if above else a[1]<=y;ub=b[1]>=y if above else b[1]<=y
  if ua:out.append(a)
  if ua!=ub:out.append(a+(b-a)*((y-a[1])/(b[1]-a[1])))
 return np.asarray(out)

def flux(tri):
 return np.sum(tri[:,:,0].sum(1)*np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])[:,0])/6

class Slab:
 def __init__(self,o):
  self.tri=np.asarray(o['p']).reshape(-1,3)[np.asarray(o['i']).reshape(-1,3)]
  self.a=self.tri[:,:,1].min(1);self.b=self.tri[:,:,1].max(1)
 def volume(self,lo,hi):
  t=self.tri;use=(self.a>=lo)&(self.b<=hi);v=flux(t[use])
  crossing=np.where((self.a<hi)&(self.b>lo)&~use)[0]
  for tri in t[crossing]:
   p=clip(tri,lo,True)
   if len(p)<3:continue
   p=clip(p,hi,False)
   if len(p)<3:continue
   v+=flux(np.asarray([[p[0],p[k],p[k+1]]for k in range(1,len(p)-1)]))
  return abs(float(v))/1000
 def section(self,y):
  t=self.tri[(self.a<y)&(self.b>=y)]
  if not len(t):return {'areaMm2':0,'centroidXZMm':None}
  d=t[:,:,1]-y;p=np.empty((len(t),2,3));n=np.zeros(len(t),dtype=int)
  for a,b in ((0,1),(1,2),(2,0)):
   use=np.where((d[:,a]<0)!=(d[:,b]<0))[0];p[use,n[use]]=t[use,a]+(d[use,a]/(d[use,a]-d[use,b]))[:,None]*(t[use,b]-t[use,a]);n[use]+=1
  keep=n==2;t=t[keep];p=p[keep];norm=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);orient=np.cross([0.,1.,0.],norm)
  swap=np.sum((p[:,1]-p[:,0])*orient,axis=1)<0;p[swap]=p[swap,::-1];q=p[:,:,[0,2]]
  cross=q[:,0,0]*q[:,1,1]-q[:,1,0]*q[:,0,1];twice=cross.sum();c=np.sum((q[:,0]+q[:,1])*cross[:,None],axis=0)/(3*twice) if abs(twice)>1e-8 else None
  return {'areaMm2':abs(float(twice))/2,'centroidXZMm':c.tolist() if c is not None else None,'boundsXZMm':[q.min((0,1)).tolist(),q.max((0,1)).tolist()]}

def main():
 j=json.load(gzip.open(sys.argv[1],'rt'));r=json.load(open(sys.argv[2]));age=r['ageYears'];kg=r['weightKg'];female=r['sex']=='female'
 # Actual MRI slice positions are not known for this synthetic standing
 # rig: explicitly use midpoint of possible first-above (0–5 mm)
 # and second-below (5–10 mm) horizontal slice offsets.
 lo=r['levels']['L5']['lower'][1]-7.5;hi=r['levels']['L1']['upper'][1]+2.5
 coef={'erector_spinae':[5.697,-.001,.010,-.240,.768],'multifidus':[4.757,.001,.008,-.075,.374]}
 report={'protocol':'Krkoska et al. 2024 qims-23-1796 Table 9, bilateral total lumbar muscle volume, L1 superior first slice above to L5 inferior second slice below, 5mm axial; standing synthetic horizontal center proxy and slice-offset sensitivity; MRI source not whole-muscle volume','actualHorizontalSlabMm':[lo,hi],'ageYears':age,'weightKg':kg,'female':female,'groups':{}}
 for k,co in coef.items():
  o=next(o for o in j['objects'] if o['id']=='left.muscle.'+k);m=Slab(o);pred=math.exp(co[0]+age*co[1]+kg*co[2]+female*co[3])/2
  a=m.volume(lo,hi)
  report['groups'][k]={'actualSideVolumeMl':a,'sourceSidePredictionMl':pred,'relativeError':a/pred-1,'actualSliceOffsetSensitivityMl':[m.volume(lo+2.5,hi-2.5),m.volume(lo-2.5,hi+2.5)],'sourceR2':co[4],
      'actualCrossSections':{id:{'yMm':lev['center'][1],**m.section(lev['center'][1])}for id,lev in r['levels'].items()},
      'localWorstRegion':[{ 'yMm':y,**m.section(y)} for y in np.arange(902.5,952.6,5)]}
 print(json.dumps(report,indent=2))
if __name__=='__main__':main()
