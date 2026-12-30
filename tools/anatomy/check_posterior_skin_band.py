"""Independent physical source-sheet multiscale curvature witness.
The baseline full exterior is saved P56; the new panel is not a new
whole-body mesh and does not prove final unified skin appearance."""
import gzip,json,sys
import numpy as np
from check_back_support import SectionMesh,posterior

def summary(z,valid):
 s=abs((z[2:]-2*z[1:-1]+z[:-2])*.5);q=valid[2:]&valid[1:-1]&valid[:-2]
 return {'matchedTriples':q.sum(0).tolist(),'p95SagittaMm':[float(np.quantile(s[q[:,i],i],.95))if q[:,i].any()else None for i in range(z.shape[1])],'maxSagittaMm':[float(np.max(s[q[:,i],i]))if q[:,i].any()else None for i in range(z.shape[1])]}
def main():
 full=json.load(gzip.open(sys.argv[1],'rt'));p=json.load(open(sys.argv[2]));old=SectionMesh(p['objects'][0]);new=SectionMesh(p['objects'][1]);actual=SectionMesh(next(q for q in full['objects']if q['id']=='body.skin'));xr=[-59.,-45.,-30.,-15.,0.,15.,30.,45.,59.];out={}
 for region,lo,hi,xs in [('lumbar-lower-thoracic',875.27,1130,xr),('middle-upper-back',1130.27,1330,xr)]:
  sections={}
  for step in [3,9,15,24,30]:
   ys=np.arange(lo,hi,step);a=np.asarray([posterior([old],y,xs)for y in ys]);b=np.asarray([posterior([new],y,xs)for y in ys]);c=np.asarray([posterior([actual],y,xs)for y in ys]);valid=np.isfinite(a)&np.isfinite(b)&np.isfinite(c)
   sections[str(step)]={'oldLocalSource':summary(a,valid),'newLocalSource':summary(b,valid),'savedActualFull':summary(c,valid),'oldSourceToSavedFullMedianAbsMm':[float(np.median(abs(a[valid[:,i],i]-c[valid[:,i],i])))if valid[:,i].any()else None for i in range(len(xs))]}
  out[region]={'xMm':xs,'scalesMm':sections}
 print(json.dumps({'scope':'one new local source posterior panel; old source reconstructed only for measurement; actual P56 full exterior historical','regions':out,'sourceReceipt':p['receipt'],'waistSourceTape':p['waist'],'posteriorLayerQuadratureMl':p['posteriorLayerQuadratureMl'],'sampledFinalPhysicalFloorResidualMm':p['sampledFinalPhysicalFloorResidualMm']},indent=2,allow_nan=False))
if __name__=='__main__':main()
