#!/usr/bin/env python3
"""Independent normalized external cross sections from CC BY 4.0 BodyParts3D.
The original polygonal body is never emitted. Only dimensionless radial shape
coefficients are retained, external dimensions are independently determined.
"""
import argparse,json,zipfile,hashlib,csv
from pathlib import Path
import numpy as np
from extract_cartilage_reference import read_obj,unit
N=40

def intersect(v,f,o,n,u,w):
 d=(v-o)@n;tri=f[(d[f].min(1)<=0)&(d[f].max(1)>=0)];p=v[tri];ds=d[tri];seg=[]
 for a,b in [(0,1),(1,2),(2,0)]:
  yes=(ds[:,a]<0)!=(ds[:,b]<0);q=p[yes,a]+((ds[yes,a]/(ds[yes,a]-ds[yes,b]))[:,None])*(p[yes,b]-p[yes,a]);ids=np.where(yes)[0]
  seg.extend(zip(ids,q))
 rows={}
 for i,q in seg:rows.setdefault(int(i),[]).append(q)
 E=np.array([q for q in rows.values() if len(q)==2])-o
 return E@np.stack([u,w]).T

def radial(seg,center):
 a=seg[:,0]-center;b=seg[:,1]-center;v=b-a;out=[]
 for theta in 2*np.pi*np.arange(N)/N:
  q=np.array([np.cos(theta),np.sin(theta)]);det=q[0]*v[:,1]-q[1]*v[:,0]
  use=abs(det)>1e-10;A=a[use];V=v[use];D=det[use]
  t=(A[:,0]*V[:,1]-A[:,1]*V[:,0])/D;k=(A[:,0]*q[1]-A[:,1]*q[0])/D
  hit=t[(t>0)&(k>=0)&(k<=1)]
  out.append(float(hit.min()) if len(hit) else np.nan)
 return np.array(out)

def record(seg,center,tag):
 r=radial(seg,center)
 if not np.all(np.isfinite(r)):raise ValueError(tag)
 # opposite axis supports define a reference ellipse. Front/back
 # asymmetry retained via re-centering from observed four-axis hits.
 ang=2*np.pi*np.arange(N)/N;a=(r[0]+r[N//2])/2;b=(r[N//4]+r[3*N//4])/2
 c=center+[(r[0]-r[N//2])/2,(r[N//4]-r[3*N//4])/2];rr=radial(seg,c)
 model=1/np.sqrt((np.cos(ang)/a)**2+(np.sin(ang)/b)**2)
 if not np.all(np.isfinite(rr)):raise ValueError(tag)
 return {'abMm':[float(a),float(b)],'centerShiftMm':(c-center).tolist(),'radialFactor':np.round(rr/model,6).tolist(),'sourceGirthMm':float(np.linalg.norm(np.roll(rr[:,None]*np.c_[np.cos(ang),np.sin(ang)],-1,axis=0)-rr[:,None]*np.c_[np.cos(ang),np.sin(ang)],axis=1).sum())}

def main():
 p=argparse.ArgumentParser();p.add_argument('bpdir',type=Path);p.add_argument('output',type=Path);args=p.parse_args();z=zipfile.ZipFile(args.bpdir/'partof.zip')
 prefix='partof_BP3D_4.0_obj_99/'
 def obj(i):return read_obj(z,prefix+i+'.obj')
 v,f=obj('FJ2810');rows=list(csv.DictReader((args.bpdir/'elements.txt').open(),delimiter='\t'))
 def bone(n):
  ids=[r['element file id'] for r in rows if r['name']==n];return np.concatenate([obj(i)[0] for i in ids])
 def bbox(n):
  b=bone(n);return (b.min(0)+b.max(0))/2
 # Superior/inferior axis is unchanged; anterior is source -Y.
 t={};h=bbox('left femur');p0=bone('left femur');hip=float(np.percentile(p0[:,2],98)-15)
 levels=[('hipLow',hip-78),('buttock',hip-22),('hipHigh',hip+42),('waist',float(bbox('third lumbar vertebra')[2]+15)),('thoraxLow',float(bbox('twelfth thoracic vertebra')[2])),('chest',float(bbox('sixth thoracic vertebra')[2]+5)),('shoulderLow',float(bbox('first thoracic vertebra')[2]-22)),('shoulderHigh',float(bbox('first thoracic vertebra')[2]+26)),('neckBase',float(bbox('seventh cervical vertebra')[2]+10)),('neck',1410.)]
 for tag,y in levels:
  # Central ray starts between posterior/anterior cortex plus a small
  # visceral-space prior; actual intersection determines all radii.
  o=np.array([0.,-100.,y]);s=intersect(v,f,o,np.array([0.,0,1]),np.array([1.,0,0]),np.array([0.,-1,0]))
  # In pelvis the two thighs may be disconnected. Select the central
  # exterior contour only when the source center lies inside it.
  q=record(s,np.array([0.,0]),tag);q['sourceYMm']=y;t[tag]=q
 # Source limb frames derive from actual proximal/distal bone extremities.
 # The source left limb is +X, whereas a downward model axis yields
 # cross(+Z,axis) toward +X. Both are exterior/lateral axes.
 limbs={}
 for name,a,b,stations in [('upperArm','left humerus','left radius',[.15,.35,.55,.72,.95]),('forearm','left radius','left radius',[.08,.27,.45,.68,.9]),('thigh','left femur','left tibia',[.15,.27,.46,.60,.72,.9]),('calf','left tibia','left tibia',[.12,.23,.36,.52,.73,.9])]:
  aa=bone(a);bb=bone(b)
  high=aa[aa[:,2]>np.percentile(aa[:,2],95)].mean(0)
  low=aa[aa[:,2]<np.percentile(aa[:,2],5)].mean(0)
  ax=unit(low-high);u=unit(np.array([1.,0,0])-ax*ax[0]);w=unit(np.cross(ax,u));
  if w[1]>0:w=-w
  q=[]
  for frac in stations:
   o=high+(low-high)*frac;seg=intersect(v,f,o,ax,u,w)
   x=record(seg,np.array([0.,0.]),name+str(frac));x['fraction']=frac;q.append(x)
  limbs[name]=q
 # Dense sagittal center/depth profile is measured independently from
 # the source midline, so attached arms cannot contaminate this quantity.
 spineNames=['fifth lumbar vertebra','fourth lumbar vertebra','third lumbar vertebra','second lumbar vertebra','first lumbar vertebra','twelfth thoracic vertebra','eleventh thoracic vertebra','tenth thoracic vertebra','ninth thoracic vertebra','eighth thoracic vertebra','seventh thoracic vertebra','sixth thoracic vertebra','fifth thoracic vertebra','fourth thoracic vertebra','third thoracic vertebra','second thoracic vertebra','first thoracic vertebra','seventh cervical vertebra','sixth cervical vertebra','fifth cervical vertebra','fourth cervical vertebra','third cervical vertebra']
 anchors=[['hip',hip,float(-p0[p0[:,2]>np.percentile(p0[:,2],94),1].mean())]]+[[n,float(bbox(n)[2]),float(-bbox(n)[1])] for n in spineNames]
 anchors.sort(key=lambda v:v[1]);long=[]
 for y in np.linspace(hip-20,1410,62):
  o=np.array([0.,-100.,y]);sg=intersect(v,f,o,np.array([0.,0,1]),np.array([1.,0,0]),np.array([0.,-1,0]));q=radial(sg,np.array([0.,0.]));front=100+q[N//4];back=100-q[3*N//4];depth=front-back
  skel=float(np.interp(y,[a[1] for a in anchors],[a[2] for a in anchors]));long.append([float(y),float(depth),float(((front+back)/2-skel)/depth)])
 out={'source':'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International; 4.0 PART-OF 99%; doi:10.18908/lsdba.nbdc00837-000; single adult male atlas','archiveSHA256':hashlib.sha256((args.bpdir/'partof.zip').read_bytes()).hexdigest(),'skinId':'FJ2810','sampleAngles':N,'torso':t,'limbs':limbs,'longitudinal':{'anchors':anchors,'rows':long},'limitations':'Single atlas, external normalized sections only, no source polygon retained; torso and limb axes based on associated skeleton, pose differs from runtime.'}
 out['rejectedProfiles']={'hipLow':'source midline at split lower pelvis; non-star-shaped','chest':'source upper-arm/torso continuity makes central slice too broad','upperArmBefore0.72':'source arm overlaps torso in local plane','thighBefore0.46':'source thigh overlaps pelvis/contralateral thigh in local plane','shoulderHigh/neckBase':'source local torso-to-neck transition not isolated from shoulder'}
 for k in ['hipLow','chest','shoulderHigh','neckBase']:t.pop(k,None)
 limbs['upperArm']=[q for q in limbs['upperArm'] if q['fraction']>=.72];limbs['thigh']=[q for q in limbs['thigh'] if q['fraction']>=.46]
 for q in t.values():
  a=q['radialFactor'];q['radialFactor']=[(a[i]+a[(20-i)%N])/2 for i in range(N)]
 args.output.write_text(json.dumps(out,indent=2)+'\n')
if __name__=='__main__':main()
