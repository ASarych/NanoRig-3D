"""Compare one actual same-profile body exterior before/after pelvis/leg coupling.
Horizontal physical triangle cuts, not the analytical ring or screenshot.
No detailed groin anatomy; only gross covered external section geometry.
"""
import argparse,gzip,json
from pathlib import Path
import numpy as np

def read(path):
 with gzip.open(path,'rt')as f:j=json.load(f)
 o=next(x for x in j['objects']if x['id']=='body.skin');p=np.array(o['p']).reshape(-1,3);tri=p[np.array(o['i']).reshape(-1,3)]
 return j,tri
def measure(j,tri,ys):
 hip=j['body']['left']['hip'][0];ty=tri[:,:,1];lo=ty.min(1);hi=ty.max(1)
 def cut(y):
  a=tri[(lo<y)&(hi>=y)];d=a[:,:,1]-y;out=[];ids=[]
  for x,z in [(0,1),(1,2),(2,0)]:
   use=(d[:,x]<0)!=(d[:,z]<0);q=a[use,x]+(d[use,x]/(d[use,x]-d[use,z]))[:,None]*(a[use,z]-a[use,x]);out.extend(q[:,[0,2]]);ids.extend(np.where(use)[0])
  by={}
  for i,q in zip(ids,out):by.setdefault(i,[]).append(q)
  return np.array([q for q in by.values()if len(q)==2]).reshape(-1,2,2)
 rows=[]
 for y in ys:
  a=cut(y);geo={'yMm':float(y),'rightLateralMm':float(a[:,:,0].max())}
  for label,x in [('hipCenter',hip),('outerThigh',hip*1.5),('innerThigh',hip*.5)]:
   p,b=a[:,0,:],a[:,1,:];has=(p[:,0]<x)!=(b[:,0]<x);p,b=p[has],b[has]
   z=p[:,1]+(b[:,1]-p[:,1])*(x-p[:,0])/(b[:,0]-p[:,0]);geo[label+'FrontMm']=float(max(z))if len(z)else None;geo[label+'BackMm']=float(min(z))if len(z)else None
  rows.append(geo)
 fields=[k for k in rows[0]if k!='yMm'];stats={}
 for k in fields:
  q=np.array([x[k]if x[k]is not None else np.nan for x in rows]);y=np.asarray(ys);slope=np.diff(q)/np.diff(y);change=np.diff(slope)
  if np.isfinite(change).any():
   i=int(np.nanargmax(abs(change)));stats[k]={'maxAbsSlopeChange':float(abs(change[i])),'maxAbsSlopeChangeYmm':float(y[i+1]),'p90AbsSlopeChange':float(np.nanpercentile(abs(change),90)),'maxAbsSlope':float(np.nanmax(abs(slope)))}
 return {'rows':rows,'stats':stats}
def main():
 p=argparse.ArgumentParser();p.add_argument('previous',type=Path);p.add_argument('candidate',type=Path);a=p.parse_args()
 j,t=read(a.previous);k,u=read(a.candidate);assert j['body']['left']['hip']==k['body']['left']['hip'] and j['landmarks']['crotchY']==k['landmarks']['crotchY']
 crotch=j['landmarks']['crotchY'];ys=np.arange(crotch-40,crotch+80,5)
 supports={}
 for q in j['diagnostics']['rings']:
  v=next(x for x in k['diagnostics']['rings']if x['id']==q['id'])
  assert len(q['rings'])==len(v['rings'])
  a0=np.array([x['support']for x in q['rings']]);a1=np.array([x['support']for x in v['rings']]);p0=np.array([x['p']for x in q['rings']]);p1=np.array([x['p']for x in v['rings']])
  supports[q['id']]={'rays':int(a0.size),'maxAbsoluteSupportDifferenceMm':float(np.max(abs(a0-a1))),'maxFrameCenterDifferenceMm':float(np.max(abs(p0-p1)))}
 print(json.dumps({'actualPhysicalSupportEquivalence':supports,'profile':'same direct female generated body','crotchYmm':crotch,'measurementStepMm':5,'previous':measure(j,t,ys),'candidate':measure(k,u,ys),'interpretation':'Finite difference of physical cut contours at the same anatomical Cartesian rays; not clinical skin curvature or exact collision measure.'},indent=2))
if __name__=='__main__':main()
