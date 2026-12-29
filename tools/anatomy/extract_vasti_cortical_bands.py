#!/usr/bin/env python3
"""Exact donor transverse VI/VL tissue intervals around actual donor
cortical slice, preserving multiple intervals. Numeric source only."""
import argparse,json
from pathlib import Path
import numpy as np
from extract_um_profiles import DT,center,sphere,frame
from extract_muscle_sections import oriented_segments

def read(path):return np.frombuffer(path.read_bytes(),dtype=DT,offset=84)['vertices'].astype(float)
def signed_area_center(seg):
 if len(seg)<3:return 0.,np.zeros(2)
 a,b=seg[:,0],seg[:,1];cross=a[:,0]*b[:,1]-a[:,1]*b[:,0];area=cross.sum()/2
 if abs(area)<1e-8:return 0.,np.zeros(2)
 return abs(float(area)),((a+b)*cross[:,None]).sum(0)/(6*area)
def intervals(seg,origin,theta):
 if len(seg)<3:return []
 a=seg[:,0]-origin;b=seg[:,1]-origin;e=b-a;u=np.array([np.cos(theta),np.sin(theta)]);det=u[0]*e[:,1]-u[1]*e[:,0];ok=abs(det)>1e-10;a=a[ok];e=e[ok];det=det[ok]
 r=(a[:,0]*e[:,1]-a[:,1]*e[:,0])/det;h=(a[:,0]*u[1]-a[:,1]*u[0])/det
 hits=np.unique(np.round(r[(r>=0)&(h>=-1e-7)&(h<=1+1e-7)],4));hits.sort()
 if len(hits)%2:hits=np.r_[0.,hits]
 return [[float(x),float(y)]for x,y in zip(hits[::2],hits[1::2])if y-x>.01]
def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('prior',type=Path);p.add_argument('output',type=Path);p.add_argument('--runtime',type=Path);a=p.parse_args();d=a.source
 hip,rad,sd=sphere(read(d/'Segmentation_Cartilage_Femur Head .stl').reshape(-1,3));knee=center(read(d/'Segmentation_Cartilage_Tibia .stl').reshape(-1,3));o,u,lat,ap,L=frame(hip,knee)
 basis=np.array([u,lat,ap]).T;bone=(read(d/'Segmentation_Bone_Femur.stl')-o)@basis
 names=['Vastus Intermedius','Vastus Lateralis'];muscles={k:(read(d/('Segmentation_Muscle_'+k+'.stl'))-o)@basis for k in names};prior=json.loads(a.prior.read_text())
 # Common anatomical plane series, plus previously failed source rows
 # and the physical generated P46 worst station fraction for comparison.
 fs=sorted(set(np.arange(.08,.96,.025).round(6).tolist()+[q[0]for k in names for q in prior['targets'][k]['stations']]+[.45753091101910975]))
 N=96;angles=np.arange(N)*2*np.pi/N-np.pi
 out=[]
 for f in fs:
  b=oriented_segments(bone,f*L);ba,bc=signed_area_center(b)
  if ba<.5:continue
  bi=[intervals(b,bc,t)for t in angles];br=np.array([max((q[1]for q in v),default=0)for v in bi])
  rec={'fraction':f,'sourceBoneCenterMm':bc.tolist(),'sourceCorticalAreaMm2':ba,'sourceCorticalOuterRadiiMm':br.round(4).tolist(),'muscles':{}}
  for name,m in muscles.items():
   s=oriented_segments(m,f*L);ma,mc=signed_area_center(s)
   if ma<.5:continue
   it=[intervals(s,bc,t)for t in angles];ra=np.pi/N*sum(sum(y*y-x*x for x,y in v)for v in it)
   overlap=np.pi/N*sum(sum(max(0,min(y,b)**2-x*x)for x,y in v if x<b)for b,v in zip(br,it))
   # Record all exact intervals rather than collapsing missing bands.
   rec['muscles'][name]={'sourceAreaMm2':ma,'sourceCentroidMm':mc.tolist(),'radialAreaMm2':ra,'relativeAreaError':abs(ra/ma-1),'multiBandAngles':sum(len(v)>1 for v in it),'activeAngles':sum(bool(v)for v in it),'corticalOverlapApproxMm2':overlap,'intervalsMm':it}
  if rec['muscles']:out.append(rec)
 result={'source':'UM primary CC BY 4.0 DOI 10.22452/RD/5T6TZ7; one male donor; partial archive range source receipt','archiveReceipt':json.loads((d/'receipt.json').read_text()),'femurFrameLengthMm':float(L),'hipHeadCenterMm':hip.tolist(),'kneeReferenceMm':knee.tolist(),'anglesRad':angles.tolist(),'rows':out}
 a.output.write_text(json.dumps(result,separators=(',',':'))+'\n')
 if a.runtime:
  runtime={'sourceLengthMm':result['femurFrameLengthMm'],'anglesRad':[round(v,7)for v in result['anglesRad']],'rows':[]}
  for q in out:
   row=[round(q['fraction'],9),round(q['sourceCorticalAreaMm2'],5)]
   for name in names:
    m=q['muscles'].get(name)
    if not m:row.append(None);continue
    sample=[]
    for b,intervals0 in zip(q['sourceCorticalOuterRadiiMm'],m['intervalsMm']):
     if not intervals0:sample.append(None);continue
     x,y=max(intervals0,key=lambda r:r[1]**2-r[0]**2)
     sample.append([round(x-b,4),round(y-x,4)])
    row.append(sample)
   runtime['rows'].append(row)
  a.runtime.write_text('// Actual measured VI/VL radial intervals about donor femur cortex. Source receipt docs/anatomy/um-vasti-cortical-bands.json.\nexport const VASTI_CORTICAL_BANDS='+json.dumps(runtime,separators=(',',':'))+' as const;\n')
 for name in names:
  rows=[q['muscles'][name]for q in out if name in q['muscles']];print(name,len(rows),'mean rel err',np.mean([q['relativeAreaError']for q in rows]),'median active',np.median([q['activeAngles']for q in rows]),'multi max',max(q['multiBandAngles']for q in rows),'worst source cortical overlap',max(q['corticalOverlapApproxMm2']for q in rows),flush=True)
 for q in out:
  if abs(q['fraction']-.45753091101910975)<1e-6:print('source corresponding axial fraction',q['fraction'],'bone center',q['sourceBoneCenterMm'],{n:{k:v for k,v in m.items()if k!='intervalsMm'}for n,m in q['muscles'].items()},flush=True)
if __name__=='__main__':main()
