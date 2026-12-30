#!/usr/bin/env python3
"""Measure spine-registered back muscle radial bands and actual cortical
support, one BodyParts3D v3 donor. All source interval choices retained.
No atlas vertices or triangles emitted.
"""
import argparse,json
from pathlib import Path
import numpy as np
from extract_trunk_muscles import obj,body_center,interp
from extract_muscle_sections import oriented_segments

def section_area(seg):
 if len(seg)<3:return 0.
 a,b=seg[:,0],seg[:,1];return float(abs((a[:,0]*b[:,1]-a[:,1]*b[:,0]).sum()*.5))
def volume(v,f):
 q=v[f];return float(abs(np.einsum('ij,ij->i',q[:,0],np.cross(q[:,1],q[:,2])).sum()/6000))
def intervals(seg,c,ang):
 if len(seg)<3:return []
 a=seg[:,0]-np.array([0,c]);e=seg[:,1]-seg[:,0];u=np.array([np.cos(ang),np.sin(ang)]);det=u[0]*e[:,1]-u[1]*e[:,0];ok=abs(det)>1e-9;a=a[ok];e=e[ok];det=det[ok]
 t=(a[:,0]*e[:,1]-a[:,1]*e[:,0])/det;h=(a[:,0]*u[1]-a[:,1]*u[0])/det
 hit=np.unique(np.round(t[(t>=0)&(h>=-1e-7)&(h<=1+1e-7)],4));hit.sort()
 # Verify parity using actual oriented loop winding. A thin remote
 # muscle tangent must not become a fictitious 0-to-hit solid.
 if not len(hit):return []
 v=seg[:,0]-np.array([0,c]);w=seg[:,1]-np.array([0,c])
 def inside(point):
  A=v-point;B=w-point
  return abs(np.arctan2(A[:,0]*B[:,1]-A[:,1]*B[:,0],(A*B).sum(1)).sum())>np.pi
 origin=inside(np.zeros(2))
 if bool(len(hit)%2)==origin:
  if origin:hit=np.r_[0.,hit]
  return [[float(x),float(y)]for x,y in zip(hit[::2],hit[1::2])if y-x>.025]
 bounds=np.r_[0.,hit]
 return [[float(x),float(y)]for x,y in zip(bounds[:-1],bounds[1:])if y-x>.025 and inside(u*(x+y)*.5)]
def bodyanchor(id,v,f):
 if id in ('sacrum','sacrumLower'):
  lo,hi=v[:,1].min(),v[:,1].max();fraction=.75 if id=='sacrum'else .25;y=lo+fraction*(hi-lo)
  q=v[(abs(v[:,1]-y)<6)&(abs(v[:,0])<np.ptp(v[:,0])*.2)]
  if len(q)<5:q=v[np.argsort(abs(v[:,1]-y))[:100]]
  z=(q[:,2].min()+q[:,2].max())*.5;return float(y),float(z),f'{fraction:.2f}-height central sacral section'
 if id=='C1':
  q=(v.min(0)+v.max(0))*.5;return float(q[1]),float(q[2]),'atlas bounds center (no vertebral body)'
 try:y,z=body_center(v,f);return y,z,'anterior vertebral body section center'
 except RuntimeError:
  q=(v.min(0)+v.max(0))*.5;return float(q[1]),float(q[2]),'explicit bounding-center fallback'
def main():
 p=argparse.ArgumentParser();p.add_argument('source_root',type=Path);p.add_argument('output',type=Path);a=p.parse_args();root=a.source_root
 dirs=[root/x for x in ['bp3d-upper','bp3d-deep','bp3d-deep-bones','bp3d-deep-ribs','bp3d-deep-c1c2']]
 def get(id):
  for d in dirs:
   f=d/(id+'.obj')
   if f.exists():return obj(f)
  raise FileNotFoundError(id)
 names=['sacrum','L5','L4','L3','L2','L1','T12','T11','T10','T9','T8','T7','T6','T5','T4','T3','T2','T1','C7','C6','C5','C4','C3','C2','C1']
 ids=[16202,13076,13075,13074,13073,13072,10081,10059,10037,10014,9991,9968,9945,9922,9248,9209,9187,9165,12525,12524,12523,12522,12521,12520,12519]
 cortex={};anchors=[]
 for n,id in zip(names,ids):
  v,f=get('FMA'+str(id));y,z,method=bodyanchor(n,v,f)
  anchors.append({'bone':n,'sourceID':'FMA'+str(id),'yMm':y,'zMm':z,'lateralWidthMm':float(np.ptp(v[:,0])),'apDepthMm':float(np.ptp(v[:,2])),'method':method})
  cortex[n]=(v[f][:,:,[1,0,2]],float(v[:,1].min()),float(v[:,1].max()))
  if n=='sacrum':
   sy,sz,smethod=bodyanchor('sacrumLower',v,f);anchors.append({'bone':'sacrumLower','sourceID':'FMA16202','yMm':sy,'zMm':sz,'lateralWidthMm':float(np.ptp(v[:,0])),'apDepthMm':float(np.ptp(v[:,2])),'method':smethod})
 for n,id in zip([f'left.rib{i}'for i in range(1,13)]+['left.scapula','left.clavicle'],[7987,8012,8039,8148,8093,8202,8256,8310,8391,8472,8532,8534,13396,13323]):
  v,f=get('FMA'+str(id));cortex[n]=(v[f][:,:,[1,0,2]],float(v[:,1].min()),float(v[:,1].max()))
 anchors.sort(key=lambda q:q['yMm']);ays=[q['yMm']for q in anchors];azs=[q['zMm']for q in anchors]
 defs=[('Multifidus','multifidus',22879),('Erector spinae','iliocostalis lumborum',22741),('Erector spinae','iliocostalis thoracis',22743),('Erector spinae','longissimus thoracis',22753),('Erector spinae','spinalis thoracis',22780),('Rhomboid','major',13382),('Rhomboid','minor',13384),('Levator scapulae','levator',32541)]
 parts=[];muscle={}
 for group,part,id in defs:
  v,f=get('FMA'+str(id));lo,hi=np.quantile(v[:,1],[.004,.996]);parts.append({'group':group,'part':part,'sourceID':'FMA'+str(id),'sourceVolumeMl':volume(v,f),'loY':float(lo),'hiY':float(hi)})
  muscle[part]=(v[f][:,:,[1,0,2]],float(v[:,1].min()),float(v[:,1].max()))
 lo=min(q['loY']for q in parts);hi=max(q['hiY']for q in parts);special=sorted(set([q['loY']for q in parts]+[q['hiY']for q in parts]+[v for v in ays if lo<v<hi]))
 ys=sorted(special+[float(y)for y in np.arange(lo,hi,8)if all(abs(y-v)>2.0 for v in special)])
 angles=np.linspace(-np.pi/2,np.pi/2,193);dy=angles[1]-angles[0];rows=[];stats={q['part']:[]for q in parts}
 for y in ys:
  cz=interp(y,ays,azs);boneRays=[[]for t in angles]
  for name,(tri,u,v)in cortex.items():
   if not u<y<v:continue
   seg=oriented_segments(tri,y)
   for k,t in enumerate(angles):
    for x,z in intervals(seg,cz,t):boneRays[k].append([x,z,name])
  for v in boneRays:v.sort(key=lambda x:x[0])
  row={'sourceY':float(y),'sourceSpinalBodyCenterZ':float(cz),'parts':{}}
  for part,(tri,u,v)in muscle.items():
   if not u<y<v:continue
   seg=oriented_segments(tri,y);area=section_area(seg)
   if area<.25:continue
   rays={};raw=0.;dominant=0.;cross=0.;anchored=0
   for k,t in enumerate(angles):
    it=intervals(seg,cz,t)
    if not it:continue
    weight=.5 if k in (0,len(angles)-1)else 1.;raw+=weight*sum(z*z-x*x for x,z in it);dominant+=weight*max(z*z-x*x for x,z in it)
    each=[]
    for x,z in it:
     refs=[(b,name)for a,b,name in boneRays[k]if b<=x+.5];ref=max(refs,default=None)
     if ref:anchored+=1
     cross+=weight*sum(max(0,min(z,b)**2-max(x,a)**2)for a,b,name in boneRays[k]if min(z,b)>max(x,a))
     each.append([x,z,ref[1]if ref else None,ref[0]if ref else None])
    rays[str(k)]=each
   areaR=.5*dy*raw;rec={'areaMm2':area,'radialAreaMm2':areaR,'relativeAreaError':abs(areaR/area-1),'dominantRetainedFraction':dominant/max(.001,raw),'activeRays':len(rays),'multiBandRays':sum(len(v)>1 for v in rays.values()),'sourceCortexOverlapsApproxMm2':.5*dy*cross,'anchoredIntervals':anchored,'rays':rays}
   row['parts'][part]=rec;stats[part].append(rec)
  if row['parts']:rows.append(row)
 source={'source':'BodyParts3D v3, DBCLS CC BY 4.0, one donor; actual spine/rib/scapular cortical interval registrations','sourceArchiveReceipts':[json.loads((d/'receipt.json').read_text())for d in dirs],'sourceBodyAnchors':anchors,'parts':parts,'anglesRad':angles.tolist(),'rows':rows}
 a.output.write_text(json.dumps(source,separators=(',',':'))+'\n')
 for part,q in stats.items():
  print(part,'rows',len(q),'mean err',round(np.mean([x['relativeAreaError']for x in q]),4),'max err',round(max(x['relativeAreaError']for x in q),4),'min dominant',round(min(x['dominantRetainedFraction']for x in q),4),'max multi',max(x['multiBandRays']for x in q),'volume source',next(x['sourceVolumeMl']for x in parts if x['part']==part),flush=True)
 print('rows',len(rows),'source anchors',[(x['bone'],round(x['yMm'],1),round(x['zMm'],1),x['method'])for x in anchors],flush=True)
if __name__=='__main__':main()
