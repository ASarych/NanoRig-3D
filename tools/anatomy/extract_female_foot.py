#!/usr/bin/env python3
"""Cross-sections of the open HRA reference foot, numeric only."""
import argparse,hashlib,json
from pathlib import Path
import numpy as np
from extract_female_skin_reference import mesh,radial
from extract_skin_profiles import intersect
from extract_hip_skin_transition import loops,area

def clip(q,k,t,above):
 out=[]
 for i,b in enumerate(q):
  a=q[i-1];inside=lambda p:p[k]>=t if above else p[k]<=t
  if inside(a)!=inside(b):out.append(a+(b-a)*(t-a[k])/(b[k]-a[k]))
  if inside(b):out.append(b)
 return np.array(out)

def main():
 p=argparse.ArgumentParser();p.add_argument('skin',type=Path);p.add_argument('leg',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args()
 v,f=mesh(a.skin,'VH_F_skin');ankle=np.array(json.loads(a.leg.read_text())['ankleJointProxyMm']);cut=ankle[1]+6
 selected=v[(v[:,0]>0)&(v[:,1]<=cut)];rear,tip=selected[:,2].min(),selected[:,2].max();ground=selected[:,1].min()
 rows=[]
 for z in np.arange(rear+3,tip-35,5):
  ll=loops(intersect(v,f,np.array([0.,0.,z]),np.array([0.,0.,1.]),np.array([1.,0.,0.]),np.array([0.,1.,0.])),tol=.004)
  cs=[]
  for q in ll:
   q=clip(q,0,0,True)
   if len(q):q=clip(q,1,cut,False)
   if len(q)>2 and area(q)>100:cs.append(q)
  if not cs:continue
  q=max(cs,key=area);lo=q.min(0);hi=q.max(0);c=(lo+hi)/2;A,B=(hi-lo)/2
  rr=[]
  for j in range(64):
   t=2*np.pi*j/64;ell=1/np.sqrt((np.cos(t)/A)**2+(np.sin(t)/B)**2);rr.append(round(radial(q,c,t)/ell,6))
  if min(rr)<=0:continue
  rows.append({'zMm':float(z),'centerXYMm':c.tolist(),'halfBreadthMm':float(A),'halfHeightMm':float(B),'lowestYMm':float(lo[1]),'highestYMm':float(hi[1]),'cutAtAnkle':bool(hi[1]>cut-.05),'areaMm2':float(area(q)),'radialFactors':rr})
 heel=max((q for q in rows if rear+20<=q['zMm']<=ankle[2]-15),key=lambda q:q['halfBreadthMm'])
 ball=max((q for q in rows if ankle[2]+55<=q['zMm']<=tip-35),key=lambda q:q['halfBreadthMm'])
 rows=[q for q in rows if q['zMm']<=ball['zMm']]
 # Observed floor extrema in loaded heel and forefoot intervals. Pose
 # registration removes the overall source sole tilt, not the arch.
 hl=min(q['lowestYMm'] for q in rows if rear+20<q['zMm']<ankle[2])
 bl=min(q['lowestYMm'] for q in rows if ball['zMm']-45<q['zMm']<=ball['zMm'])
 report={'source':'HRA VH_F_skin, CC BY 4.0, single female atlas; exact axial cross sections clipped at left midline and ankle proxy +6 mm. No toes/mesh copied.','skinSHA256':hashlib.sha256(a.skin.read_bytes()).hexdigest(),'ankleProxyMm':ankle.tolist(),'ankleCutY':float(cut),'sourceRearZ':float(rear),'sourceTipZ':float(tip),'heelWidthRefZ':heel['zMm'],'heelWidthMm':2*heel['halfBreadthMm'],'heelFloorY':float(hl),'ballWidthRefZ':ball['zMm'],'ballWidthMm':2*ball['halfBreadthMm'],'ballFloorY':float(bl),'sourceGroundY':float(ground),'rows':rows}
 a.report.write_text(json.dumps(report,indent=2)+'\n');rt={k:v for k,v in report.items()if k not in ['source','skinSHA256','rows']};rt['rows']=[[q['zMm'],*q['centerXYMm'],q['halfBreadthMm'],q['halfHeightMm'],q['radialFactors']]for q in rows]
 a.runtime.write_text('// Numerical HRA female foot profile, see docs/anatomy/female-foot-reference.json.\nexport const FEMALE_FOOT_REFERENCE='+json.dumps(rt,separators=(',',':'))+' as const;\n')
 print('source stations',len(rows),'heel',heel['zMm'],2*heel['halfBreadthMm'],'ball',ball['zMm'],2*ball['halfBreadthMm'],'sole',hl,bl)
if __name__=='__main__':main()
