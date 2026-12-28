#!/usr/bin/env python3
"""Extract only gross anterior lower-pelvic exterior numeric contours
from the already licensed HRA adult female skin; no genital detail,
surface texture or mesh is emitted. Source pubic anterior cortex and
hip/crotch landmarks retained independently.
"""
import argparse,json,hashlib
from pathlib import Path
import numpy as np
from extract_female_skin_reference import mesh
from extract_skin_profiles import intersect

def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('female',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args()
 r=json.loads(a.female.read_text());d=a.source;skin=d/'3d-vh-f-skin.glb';pelvis=d/'VH_F_Pelvis.glb';v,f=mesh(skin,'VH_F_skin');left,lf=mesh(pelvis,'VH_F_pubis_compact_bone_L');right,rf=mesh(pelvis,'VH_F_pubis_compact_bone_R')
 center=(left[:,0].min()+right[:,0].max())/2;bone=np.r_[left,right]
 # Use the actual bilateral central anterior pubic cortex band.
 central=bone[abs(bone[:,0]-center)<18];anterior=float(np.quantile(central[:,2],.98));band=central[central[:,2]>=anterior-1.5]
 pubicY=float(np.median(band[:,1]));xs=list(range(0,61,10));rows=[]
 for y in range(-55,96,5):
  S=intersect(v,f,np.array([0.,y,0.]),np.array([0.,1.,0.]),np.array([1.,0,0]),np.array([0.,0,1.]));A=S[:,0];B=S[:,1]
  def front(x):
   g=(A[:,0]-x)*(B[:,0]-x)<0;z=A[g,1]+(B[g,1]-A[g,1])*(x-A[g,0])/(B[g,0]-A[g,0]);return float(z.max())if len(z)else None
  values=[]
  for x in xs:
   u,vv=front(center-x),front(center+x);values.append((u+vv)/2 if u is not None and vv is not None else None)
  if all(q is not None for q in values):rows.append([float(y),[round(q,4)for q in values]])
 out={'source':'HuBMAP HRA female skin v1.3 and pelvis v1.2, CC BY 4.0; single female reference. Bilateral averaged gross anterior profile, 10 mm transverse and 5 mm axial samples. No external genital-specific geometry.',
      'files':{q.name:hashlib.sha256(q.read_bytes()).hexdigest()for q in [skin,pelvis]},
      'sourceHipY':r['sourceHipCenterApproxMm'][1],'sourceHipZ':r['sourceHipCenterApproxMm'][2],'sourceCrotchY':r['sourceCrotchY'],'sourcePubicAnteriorY':pubicY,'sourcePubicAnteriorZ':anterior,
      'sourceMidlineX':float(center),'xMm':xs,'rows':rows}
 a.report.write_text(json.dumps(out,indent=2)+'\n');a.runtime.write_text('// Numeric gross lower-pelvis front reference, CC BY 4.0 HRA.\nexport const PELVIC_FRONT='+json.dumps(out,separators=(',',':'))+' as const;\n')
 print('source landmarks',pubicY,anterior,'hip',r['sourceHipCenterApproxMm'],'rows',len(rows))
if __name__=='__main__':main()
