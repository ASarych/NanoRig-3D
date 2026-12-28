#!/usr/bin/env python3
"""Numeric source skin and cortical ray sections. No source polygons are retained."""
import argparse,json,zipfile,hashlib
from pathlib import Path
import numpy as np
from extract_cartilage_reference import read_obj
from extract_skin_profiles import intersect,radial
N=64
BONES={
 'frontal':['FJ3200'],'occipital':['FJ3309'],'temporal':['FJ3386','FJ3281'],
 'parietal':['FJ3380','FJ3274'],'zygomatic':['FJ3392','FJ3287'],
 'nasal':['FJ3378','FJ3272'],'maxilla':['FJ3375','FJ3269'],'mandible':['FJ3289']}
def hits(seg,center,theta):
 a=seg[:,0]-center;b=seg[:,1]-center;v=b-a;q=np.array([np.cos(theta),np.sin(theta)])
 det=q[0]*v[:,1]-q[1]*v[:,0];use=abs(det)>1e-10;A=a[use];V=v[use];D=det[use]
 t=(A[:,0]*V[:,1]-A[:,1]*V[:,0])/D;k=(A[:,0]*q[1]-A[:,1]*q[0])/D
 return t[(t>0)&(k>=0)&(k<=1)]
def main():
 p=argparse.ArgumentParser();p.add_argument('bpdir',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
 z=zipfile.ZipFile(a.bpdir/'partof.zip');pre='partof_BP3D_4.0_obj_99/'
 def obj(i):return read_obj(z,pre+i+'.obj')
 src,f=obj('FJ2810');parts=[obj(i) for ids in BONES.values() for i in ids]
 v=np.concatenate([q[0] for q in parts]);fi=np.concatenate([q[1]+sum(len(x[0]) for x in parts[:i]) for i,q in enumerate(parts)])
 skull=np.concatenate([obj(i)[0] for k,ids in BONES.items() if k not in ['mandible','nasal','maxilla'] for i in ids])
 jaw=obj('FJ3289')[0];eye=obj('FJ1317')[0];eye=(eye.max(0)+eye.min(0))/2
 # Source bone maximum front (frontal), posterior (occipital), top and breadth
 # are atlas proxies, not exact osteometric glabella/opisthocranion landmarks.
 front=-obj('FJ3200')[0][:,1].min();back=-obj('FJ3309')[0][:,1].max();center=(front+back)/2
 top=skull[:,2].max();bottom=jaw[:,2].min();xmid=(skull[:,0].max()+skull[:,0].min())/2
 # Source nose-tip y determined by maximum sagittal skin point within the
 # facial nose interval below the globe, not an arbitrary external scan axis.
 cand=src[(abs(src[:,0]-xmid)<2)&(src[:,2]>1465)&(src[:,2]<1515)]; nose=cand[np.argmin(cand[:,1])]
 noseY=float(nose[2]);prosthionY=float(min(obj('FJ3375')[0][:,2].min(),obj('FJ3269')[0][:,2].min()))
 levels=sorted(set(np.arange(1406.,1640.,4.).tolist()+[float(bottom),prosthionY,noseY,float(eye[2]),float(top),1639.]))
 out=[]
 for y in levels:
  o=np.array([xmid,-80.,y]);s=intersect(src,f,o,np.array([0,0,1]),np.array([1,0,0]),np.array([0,-1,0]))
  if len(s)==0:raise ValueError(y)
  r=radial(s,np.zeros(2));cz=(r[10]-r[30])/2
  c=np.array([0.,cz]);bone=intersect(v,fi,o,np.array([0,0,1]),np.array([1,0,0]),np.array([0,-1,0])) if v[:,2].min()<y<v[:,2].max() else []
  R=[];B=[]
  for theta in 2*np.pi*np.arange(N)/N:
   h=hits(s,c,theta);q=hits(bone,c,theta) if len(bone) else []
   R.append(float(min(h)) if len(h) else None);B.append(float(max(q)) if len(q) else None)
  # retain positive source asymmetry separately as a registration receipt,
  # but synthesize the neutral symmetric prior with bilateral angle pairs.
  rad=[];br=[]
  for j in range(N):
   k=(N//2-j)%N;rr=[R[i] for i in [j,k] if R[i] is not None];rad.append(sum(rr)/len(rr) if rr else None)
   b=[B[i] for i in [j,k] if B[i] is not None];br.append(sum(b)/len(b) if b else None)
  unresolved=[i for i,q in enumerate(rad) if q is None]; valid=[i for i,q in enumerate(rad) if q is not None]
  for j in unresolved:
   a0=next((i for n in range(1,N) if (i:=(j-n)%N) in valid));b0=next((i for n in range(1,N) if (i:=(j+n)%N) in valid));u=((j-a0)%N)/((b0-a0)%N);rad[j]=rad[a0]*(1-u)+rad[b0]*u
  out.append({'sourceY':float(y),'centerZ':float(80+cz),'skinRadii':np.round(rad,5).tolist(),'corticalRadii':[round(b,5) if b is not None else None for b in br],
   'rawMissingSkinRays':[i for i,q in enumerate(R) if q is None],'interpolatedSymmetricSkinRays':unresolved,'maxBilateralSkinDifferenceMm':float(max((abs(R[j]-R[(N//2-j)%N]) for j in range(N) if R[j] is not None and R[(N//2-j)%N] is not None),default=0))})
 source={'source':'BodyParts3D v4 PART-OF 99%; The Database Center for Life Science CC BY 4.0; DOI 10.18908/lsdba.nbdc00837-000; single adult male atlas',
 'archiveSHA256':hashlib.sha256((a.bpdir/'partof.zip').read_bytes()).hexdigest(),'skin':'FJ2810','corticalSourceIDs':BONES,'eyeSource':'FJ1317','angles':N,
 'sourceAnchors':{'neck':1406.,'mentonProxy':float(bottom),'prosthionProxy':prosthionY,'noseTip':noseY,'globeCenterY':float(eye[2]),'corticalTop':float(top),
 'skinTop':float(src[:,2].max()),'vaultAPCenter':float(center),'vaultAPSpan':float(front-back),'vaultBreadth':float(np.ptp(skull[:,0])),
 'zygomaticBreadth':float(np.ptp(np.concatenate([obj(i)[0][:,0] for i in BONES['zygomatic']]))),'mandibleBreadth':float(np.ptp(jaw[:,0])),'sourceSymmetryX':float(xmid)},
 'limitations':'Cortical radii are outermost ray hits on source named bones, external skin first positive ray. Cross-sectional radial distances are not anatomical normal FSTT. Source nose proxy based on sagittal extrema and source alveolar proxy from inferior maxilla, not individually placed clinical landmarks. No source polygon is retained. Auricular, orbital and oral surfaces require separate runtime layers.',
 'rows':out}
 a.output.write_text(json.dumps(source,separators=(',',':'))+'\n')
if __name__=='__main__':main()
