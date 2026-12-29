"""Compare actual posterior tissue surfaces on identical physical rays.
Does not regenerate skin; the P51 exterior is historical reference only.
"""
import gzip,json,sys
import numpy as np
class SectionMesh:
 def __init__(self,o):
  self.tri=np.asarray(o['p']).reshape(-1,3)[np.asarray(o['i']).reshape(-1,3)]
  self.lo=self.tri[:,:,1].min(1);self.hi=self.tri[:,:,1].max(1)
 def cut(self,y):
  t=self.tri[(self.lo<y)&(self.hi>=y)];d=t[:,:,1]-y;out=np.empty((len(t),2,2));n=np.zeros(len(t),dtype=int)
  for a,b in ((0,1),(1,2),(2,0)):
   ids=np.where((d[:,a]<0)!=(d[:,b]<0))[0]
   p=t[ids,a]+(d[ids,a]/(d[ids,a]-d[ids,b]))[:,None]*(t[ids,b]-t[ids,a])
   out[ids,n[ids]]=p[:,[0,2]];n[ids]+=1
  return out[n==2]
def posterior(meshes,y,xs):
 seg=np.concatenate([m.cut(y)for m in meshes],axis=0);a,b=seg.transpose(1,0,2);q=[]
 for x in xs:
  use=(a[:,0]<x)!=(b[:,0]<x);z=a[use,1]+(b[use,1]-a[use,1])*(x-a[use,0])/(b[use,0]-a[use,0]);q.append(z.min() if len(z) else np.nan)
 return q
def measure(a,b,xs,ys):
 out={}
 for name,q in [('before',a),('after',b)]:
  valid=np.isfinite(q);tr=valid[2:]&valid[1:-1]&valid[:-2];sag=abs((q[2:]-2*q[1:-1]+q[:-2])*.5);slope=abs(q[1:]-q[:-1])/3;adj=valid[1:]&valid[:-1]
  def agg(x,ok,fn):return [float(fn(x[ok[:,i],i])) if np.any(ok[:,i])else None for i in range(len(xs))]
  out[name]={'valid3mmTriples':tr.sum(0).tolist(),'p95SagittaMm':agg(sag,tr,lambda v:np.quantile(v,.95)),'maxSagittaMm':agg(sag,tr,np.max),'p95AdjacentSlope':agg(slope,adj,lambda v:np.quantile(v,.95))}
 common=np.isfinite(a)&np.isfinite(b);common3=common[2:]&common[1:-1]&common[:-2]
 ar=abs((a[2:]-2*a[1:-1]+a[:-2])*.5);br=abs((b[2:]-2*b[1:-1]+b[:-2])*.5)
 out['matched3mmTriplets']={'count':common3.sum(0).tolist(),'beforeP95Mm':[float(np.quantile(ar[common3[:,i],i],.95)) if np.any(common3[:,i])else None for i in range(len(xs))],'afterP95Mm':[float(np.quantile(br[common3[:,i],i],.95)) if np.any(common3[:,i])else None for i in range(len(xs))]}
 q=abs(a-b);out['maxMatchedPosteriorChangeMm']=[]
 for i in range(len(xs)):
  v=q[np.isfinite(q[:,i]),i];out['maxMatchedPosteriorChangeMm'].append(float(v.max()) if len(v)else None)
 out['selectedWorstRegion']=[{'yMm':float(y),'beforeZMm':[float(v)if np.isfinite(v)else None for v in a[i]],'afterZMm':[float(v)if np.isfinite(v)else None for v in b[i]]} for i,y in enumerate(ys)if 920<y<942]
 return out
def main():
 prior=json.load(gzip.open(sys.argv[1],'rt'));new=json.load(gzip.open(sys.argv[2],'rt'));surface=json.load(gzip.open(sys.argv[3],'rt'))
 names=['left.muscle.multifidus','left.muscle.erector_spinae','left.fascia.thoracolumbar.posterior']
 def get(j,name):return next(o for o in j['objects']if o['id']==name)
 prior_local_fascia='--prior-local-fascia' in sys.argv
 before=[SectionMesh(get(prior,k)if prior_local_fascia or not k.endswith('.posterior')else get(surface,k))for k in names]
 after=[SectionMesh(get(new,k))for k in names];old_skin=SectionMesh(get(surface,'body.skin'))
 xs=[15.,30.,45.,59.,75.];ys=np.arange(875.27,1061,3)
 report={'leftXRaysMm':xs,'stepYmm':3,'source':'Actual saved prior/new deep muscle meshes. Prior fascia from prior local geometry.' if prior_local_fascia else 'Actual P51/P52 saved deep muscle meshes; P51 fascia from actual final integrated output.','historicalSkin':'Previously generated exterior only; no current new skin generated.'}
 for name,aa,bb in [('erector',[before[1]],[after[1]]),('multifidus',[before[0]],[after[0]]),('deepUnion',before[:2],after[:2]),('fascia',[before[2]],[after[2]])]:
  a=np.asarray([posterior(aa,y,xs)for y in ys]);b=np.asarray([posterior(bb,y,xs)for y in ys]);report[name]=measure(a,b,xs,ys)
 a=np.asarray([posterior([old_skin],y,xs)for y in ys]);b=np.asarray([posterior(after,y,xs)for y in ys]);m=a-b;report['historicalSkinRelativeToNewSupport']={'maxPosteriorOutsideMm':[float(np.nanmax(m[:,i])) if np.any(np.isfinite(m[:,i]))else None for i in range(len(xs))],'matchedSamples':np.isfinite(m).sum(0).tolist()}
 print(json.dumps(report,indent=2,allow_nan=False))
if __name__=='__main__':main()
