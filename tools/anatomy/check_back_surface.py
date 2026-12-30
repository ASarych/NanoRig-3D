"""Compare actual posterior skin silhouettes in matched physical coordinates.
No clinical target claimed: metric of groove/surface smoothness, not anatomy GT.
z is anterior-positive; posterior ray selects the minimum intersection.
"""
import gzip,json,sys
import numpy as np
def load(path):
 j=json.load(gzip.open(path,'rt'));o=next(x for x in j['objects'] if x['id']=='body.skin')
 p=np.asarray(o['p']).reshape(-1,3);f=np.asarray(o['i']).reshape(-1,3);t=p[f];yl=t[:,:,1].min(1);yh=t[:,:,1].max(1)
 def cut(y):
  a=t[(yl<y)&(yh>=y)];d=a[:,:,1]-y;s=np.empty((len(a),2,2));n=np.zeros(len(a),dtype=int)
  for u,v in ((0,1),(1,2),(2,0)):
   ids=np.where((d[:,u]<0)!=(d[:,v]<0))[0]
   q=a[ids,u]+(d[ids,u]/(d[ids,u]-d[ids,v]))[:,None]*(a[ids,v]-a[ids,u])
   s[ids,n[ids]]=q[:,[0,2]];n[ids]+=1
  return s[n==2]
 def posterior(y,xs):
  a,b=cut(y).transpose(1,0,2);out=[]
  for x in xs:
   use=(a[:,0]<x)!=(b[:,0]<x)
   z=a[use,1]+(b[use,1]-a[use,1])*(x-a[use,0])/(b[use,0]-a[use,0])
   out.append(float(z.min()) if len(z) else float('nan'))
  return out
 return j,posterior
def measure(j,post,lo,hi,xs=None,groove=False):
 xs=xs if xs is not None else [-60.,-30.,-15.,0.,15.,30.,60.]
 ys=np.arange(lo+.27,hi,3);z=np.asarray([post(y,xs) for y in ys]);valid=np.isfinite(z)
 # Keep the original regular 3 mm triplets. Never collapse invalid
 # rays/planes and compute a falsely adjacent axial sagitta.
 triple=valid[2:]&valid[1:-1]&valid[:-2];sag=np.abs((z[2:]-2*z[1:-1]+z[:-2])*.5)
 def colmetric(fn,i):
  q=sag[triple[:,i],i];return float(fn(q)) if len(q) else None
 out={'samples':len(z),'validSamplesByRay':valid.sum(0).tolist(),'valid3mmTriplesByRay':triple.sum(0).tolist(),'xMm':xs,
   'axialSagitta3mm':{'p95':[colmetric(lambda v:np.quantile(v,.95),i) for i in range(len(xs))],'max':[colmetric(np.max,i)for i in range(len(xs))]},
   'posteriorZLandmarksMm':[{ 'y':float(ys[i]),'z':[float(v) if np.isfinite(v)else None for v in z[i]]} for i in np.linspace(0,len(z)-1,9,dtype=int)]}
 if groove:
  a=z[:,3]-(z[:,1]+z[:,5])*.5;a=a[np.isfinite(a)]
  if len(a):out['midlineRelative30Mm']={'median':float(np.median(a)),'p10':float(np.quantile(a,.1)),'p90':float(np.quantile(a,.9))}
 if len(xs)==3:
  a=z[:,1]-(z[:,0]+z[:,2])*.5;a=a[np.isfinite(a)]
  if len(a):out['centralRayRelativeNeighborsMm']={'median':float(np.median(a)),'p10':float(np.quantile(a,.1)),'p90':float(np.quantile(a,.9))}
 return out
def main():
 prior,pp=load(sys.argv[1]);new,np_=load(sys.argv[2]);crest=prior['superiorIliacCrestY'];shoulder=prior['body']['left']['shoulder'][1];chest=prior['landmarks']['chestReferenceY']
 levels={'pelvis-lumbar':(crest-35,crest+160),'middle-thoracic':(crest+160,chest+35),'scapular-shoulder':(chest+35,shoulder+28)}
 report={'sameStatureMm':[prior['statureMm'],new['statureMm']],'regions':{k:{'before':measure(prior,pp,*v,groove=True),'after':measure(new,np_,*v,groove=True)} for k,v in levels.items()}}
 if len(sys.argv)>3:
  landmark=json.load(open(sys.argv[3]));assert all(np.allclose(landmark[s]['shoulder'],prior['body'][s]['shoulder'],atol=1e-5) and np.allclose(landmark[s]['shoulder'],new['body'][s]['shoulder'],atol=1e-5) for s in ('left','right'))
  report['actualRegisteredLandmarks']=landmark;report['lateralBack']={}
  for s in ('left','right'):
   x,y,_=landmark[s]['inferiorScapula'];rays=[x-12,x,x+12]
   report['lateralBack'][s+'-inferior-scapula']={'before':measure(prior,pp,y-36,y+36,rays),'after':measure(new,np_,y-36,y+36,rays)}
   cx,cy,_=landmark[s]['iliacCrest'];rays=sorted([cx*.45,cx*.65,cx*.85])
   report['lateralBack'][s+'-lumbar-pelvic-transition']={'before':measure(prior,pp,cy-42,cy+42,rays),'after':measure(new,np_,cy-42,cy+42,rays)}
 print(json.dumps(report,indent=2,allow_nan=False))
if __name__=='__main__':main()
