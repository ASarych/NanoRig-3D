#!/usr/bin/env python3
"""Exact donor triangle-plane muscle sections, compact numeric contour factors.
No source triangles are exported. Invalid/non-star sections remain explicit."""
import argparse,json,zipfile,re
from pathlib import Path
import numpy as np
from extract_um_profiles import mesh,points,sphere,center,frame
N=32

def oriented_segments(tri,x):
 q=tri.copy();d=q[:,:,0]-x
 keep=(d.min(1)<0)&(d.max(1)>=0);q=q[keep];d=d[keep]
 a=[];b=[];faces=[]
 for i,j,k in [(0,1,2),(1,2,0),(2,0,1)]:
  use=(d[:,i]<0)!=(d[:,j]<0)
  ps=q[use,i]+(q[use,j]-q[use,i])*(d[use,i]/(d[use,i]-d[use,j]))[:,None]
  a.extend(zip(np.where(use)[0],ps[:,1:]))
 by={}
 for i,p in a:by.setdefault(int(i),[]).append(p)
 for i,p in by.items():
  if len(p)!=2:continue
  v=np.asarray(p)
  n=np.cross(q[i,1]-q[i,0],q[i,2]-q[i,0]);direction=np.array([-n[2],n[1]])
  if (v[1]-v[0])@direction<0:v=v[::-1]
  b.append(v)
 return np.array(b)

def fit_section(seg):
 if len(seg)<6:return None
 a,b=seg[:,0],seg[:,1];c=a[:,0]*b[:,1]-a[:,1]*b[:,0];area=c.sum()/2
 if abs(area)<.1:return None
 o=((a+b)*c[:,None]).sum(0)/(6*area)
 a=a-o;b=b-o;e=b-a
 th=np.arange(N)*2*np.pi/N;d=np.c_[np.cos(th),np.sin(th)]
 rr=[];multi=0
 for u in d:
  det=u[0]*e[:,1]-u[1]*e[:,0];valid=abs(det)>1e-10;z=det[valid];A=a[valid];E=e[valid]
  t=(A[:,0]*E[:,1]-A[:,1]*E[:,0])/z;h=(A[:,0]*u[1]-A[:,1]*u[0])/z
  hits=t[(t>1e-5)&(h>=-1e-8)&(h<=1+1e-8)]
  if not len(hits):return None
  hits=np.unique(np.around(hits,3));rr.append(float(hits.max()));multi+=len(hits)>1
 rr=np.array(rr);q=rr[:,None]*d;nxt=np.roll(q,-1,axis=0);outer=abs((q[:,0]*nxt[:,1]-q[:,1]*nxt[:,0]).sum()/2)
 if outer<=.1:return None
 # A non-star section can overestimate actual tissue. Do not substitute
 # it as a measured radial contour when discrepancy exceeds 15%.
 ratio=outer/abs(area)
 if not .85<=ratio<=1.15 or multi>N*.25:return None
 sx=(rr[0]+rr[N//2])/2;sz=(rr[N//4]+rr[3*N//4])/2
 aspect=sx/sz;radius=1/np.sqrt((d[:,0]/sx)**2+(d[:,1]/sz)**2)
 return {'centerMm':o.tolist(),'areaMm2':float(abs(area)),'aspect':float(aspect),'outlineFactor':(rr/radius).round(6).tolist(),'outerAreaRatio':float(ratio),'multiHitAngles':int(multi)}

def main():
 p=argparse.ArgumentParser();p.add_argument('zip',type=Path);p.add_argument('prior',type=Path);p.add_argument('output',type=Path);p.add_argument('--used-muscles',type=Path);p.add_argument('--runtime',type=Path);a=p.parse_args()
 z=zipfile.ZipFile(a.zip);hip,_,_=sphere(points(z,'Cartilage_Femur Head '));knee=center(points(z,'Cartilage_Tibia '));talus=points(z,'Bone_Talus');ank=center(talus[talus[:,2]>np.percentile(talus[:,2],72)])
 frames={'thigh':frame(hip,knee),'calf':frame(knee,ank)};prior=json.loads(a.prior.read_text());out={}
 names={p.split('Segmentation_Muscle_')[1][:-4].strip():p.split('Segmentation_Muscle_')[1][:-4] for p in z.namelist() if '/Segmentation_Muscle_' in p}
 used=set(re.findall(r"shape:'([^']+)'",a.used_muscles.read_text())) if a.used_muscles else set(prior['targets'])
 for name,q in prior['targets'].items():
  if name not in used:continue
  o,u,lat,ap,length=frames[q['frame']];tri=(mesh(z,'Muscle_'+names[name])-o)@np.array([u,lat,ap]).T
  rows=[]
  for t,*_ in q['stations']:
   seg=oriented_segments(tri,t*length)
   fit=fit_section(seg)
   rows.append({'fraction':t,**(fit if fit else {'rejected':'non-star, missing or area discrepancy'})})
  out[name]=rows
 receipt={'source':prior['source'],'archiveMD5':prior['archiveMD5'],'angles':N,'method':'actual triangle-plane intersections; oriented area centroid; outer ray outline rejected if radial area differs >15% or >25% multi-hit angles; no source mesh polygons','targets':out}
 with a.output.open('w') as f:
  f.write('{\n')
  for k,v in receipt.items():
   if k!='targets':f.write(json.dumps(k)+':'+json.dumps(v)+',\n')
  f.write('"targets":{\n'+',\n'.join(json.dumps(k)+':'+json.dumps(v,separators=(',',':')) for k,v in out.items())+'\n}}\n')
 if a.runtime:
  data={k:[[q['fraction'],*[round(v,5) for v in q['centerMm']],round(q['aspect'],6),round(q['areaMm2'],5),q['outlineFactor']] if 'areaMm2' in q else None for q in rows] for k,rows in out.items()}
  a.runtime.write_text('// Generated from exact local triangle-plane sections; provenance docs/anatomy/um-exact-sections.json.\nexport const LOWER_EXACT_SHAPES='+json.dumps(data,separators=(',',':'))+' as const;\n')
if __name__=='__main__':main()
