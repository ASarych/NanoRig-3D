#!/usr/bin/env python3
"""Register source skin sagittal centers to the actual vertebral body,
not full process-containing bone bounding boxes. Only numeric rows."""
import argparse,csv,json,zipfile,hashlib
from pathlib import Path
import numpy as np
from extract_cartilage_reference import read_obj
from extract_skin_profiles import intersect,radial,N
def main():
 p=argparse.ArgumentParser();p.add_argument('bpdir',type=Path);p.add_argument('prior',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
 p=a.bpdir;z=zipfile.ZipFile(p/'partof.zip');rows=list(csv.DictReader((p/'elements.txt').open(),delimiter='\t'));prior=json.loads(a.prior.read_text());old=prior['longitudinal']['anchors'];prefix='partof_BP3D_4.0_obj_99/'
 anchors=[old[0]];receipts=[]
 for name,previousY,previousZ in old[1:]:
  ids=sorted({r['element file id'] for r in rows if r['name']==name});parts=[read_obj(z,prefix+i+'.obj') for i in ids]
  v=np.concatenate([q[0] for q in parts]);f=np.concatenate([q[1]+sum(len(x[0]) for x in parts[:i]) for i,q in enumerate(parts)])
  ap=-v[:,1];span=np.ptp(ap);front=ap.max()
  # Actual anterior cortical surface establishes body height, excluding
  # posterior and inferior spinous processes. Then independently cast
  # sagittal AP rays at five near-midbody planes × three lateral offsets.
  outer=v[(ap>=front-span*.2)&(abs(v[:,0])<np.ptp(v[:,0])*.35)]
  low,high=np.quantile(outer[:,2],[.05,.95]);ymid=(low+high)/2
  samples=[]
  for y in ymid+np.linspace(-.2,.2,5)*(high-low):
   for x in [0,-3,3]:
    o=np.array([x,0,y]);seg=intersect(v,f,o,np.array([0,0,1]),np.array([1,0,0]),np.array([0,-1,0]))
    A,B=seg[:,0],seg[:,1];use=(A[:,0]<0)!=(B[:,0]<0);A=A[use];B=B[use]
    hit=A[:,1]+(B[:,1]-A[:,1])*(-A[:,0])/(B[:,0]-A[:,0]);hit=np.unique(np.round(hit,3));hit.sort()
    if len(hit)>=2 and hit[-1]>=front-.25*span and 10<=hit[-1]-hit[-2]<=60:
     samples.append([float(x),float(y),float(hit[-2]),float(hit[-1])])
  if len(samples)<8:raise RuntimeError(name)
  A=np.array(samples);centerAP=float(np.median(A[:,2:].mean(1)));anchors.append([name,float(ymid),centerAP])
  receipts.append({'name':name,'sourceIds':ids,'oldWholeBoneCenterYZ':[previousY,previousZ],'newBodyCenterYZ':[float(ymid),centerAP],
   'anteriorBodyYRangeMm':[float(low),float(high)],'raySamplesMm':samples,'medianBodyDepthMm':float(np.median(A[:,3]-A[:,2])),
   'centerAPSpreadMm':float(np.ptp(A[:,2:].mean(1)))})
 if not all(anchors[i][1]>anchors[i-1][1] for i in range(1,len(anchors))):raise RuntimeError('nonmonotone skeletal landmarks')
 v,f=read_obj(z,prefix+'FJ2810.obj');long=[]
 for y in np.linspace(anchors[0][1]-20,1410,62):
  o=np.array([0.,-100.,y]);sg=intersect(v,f,o,np.array([0.,0,1]),np.array([1.,0,0]),np.array([0.,-1,0]));q=radial(sg,np.array([0.,0.]));front=100+q[N//4];back=100-q[3*N//4];depth=front-back
  skel=float(np.interp(y,[a[1] for a in anchors],[a[2] for a in anchors]));long.append([float(y),float(depth),float(((front+back)/2-skel)/depth)])
 result={'source':prior['source'],'archiveSHA256':hashlib.sha256((p/'partof.zip').read_bytes()).hexdigest(),'skinId':'FJ2810',
  'definition':'actual anterior cortical body surface Y support + frontmost AP ray interval; no whole-bone bounding box; sampled single atlas body center proxy',
  'longitudinal':{'anchors':anchors,'rows':long},'vertebralBodyRegistration':receipts}
 a.output.write_text(json.dumps(result,indent=2)+'\n')
if __name__=='__main__':main()
