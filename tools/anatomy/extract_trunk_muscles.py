#!/usr/bin/env python3
"""BodyParts3D v3 numeric trunk cross sections in actual attachment frames.
Only cross-section statistics and anchor receipts are retained, no mesh."""
import argparse,json,hashlib
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from extract_muscle_sections import oriented_segments,fit_section
def obj(path):
 v=[];f=[]
 for l in path.open():
  if l.startswith('v '):
   a=list(map(float,l.split()[1:4]));v.append([a[0],a[2],-a[1]])
  elif l.startswith('f '):
   t=[int(x.split('/')[0])-1 for x in l.split()[1:]]
   for j in range(1,len(t)-1):f.append([t[0],t[j],t[j+1]])
 return np.asarray(v),np.asarray(f)
def near(a,b):
 # The exact closest surface vertex pair is a reproducible proxy,
 # not a reconstructed enthesis footprint.
 d,i=cKDTree(b).query(a);j=np.argmin(d);return b[i[j]],float(d[j])
def unit(x):return x/np.linalg.norm(x)
def profile(tri,p0,p1,ref):
 axis=unit(p1-p0);u=unit(ref-axis*np.dot(ref,axis));v=unit(np.cross(axis,u));length=np.linalg.norm(p1-p0)
 q=(tri-p0)@np.array([axis,u,v]).T;lo,hi=np.percentile(q[:,:,0],[.1,99.9]);rows=[]
 for t in np.linspace(.025,.975,15):
  x=lo+(hi-lo)*t;fit=fit_section(oriented_segments(q,x));rows.append({'fraction':float(x/length),**(fit if fit else {'rejected':'non-star/missing/area discrepancy'})})
 return {'sourceOriginMm':p0.tolist(),'sourceInsertionMm':p1.tolist(),'sourceLengthMm':float(length),'frameAxes':[axis.tolist(),u.tolist(),v.tolist()],'sections':rows}
def body_center(v,f):
 ap=v[:,2];span=np.ptp(ap);front=ap.max();outer=v[(ap>=front-span*.2)&(abs(v[:,0])<np.ptp(v[:,0])*.35)]
 lo,hi=np.quantile(outer[:,1],[.05,.95]);ymid=(lo+hi)/2;depth=[]
 for y in ymid+np.linspace(-.2,.2,5)*(hi-lo):
  seg=oriented_segments(v[f][:,:,[1,0,2]],y)
  for xx in [0,-3,3]:
   a,b=seg[:,0],seg[:,1];use=(a[:,0]<xx)!=(b[:,0]<xx);a=a[use];b=b[use];hit=a[:,1]+(b[:,1]-a[:,1])*(xx-a[:,0])/(b[:,0]-a[:,0]);hit=np.unique(np.round(hit,3));hit.sort()
   if len(hit)>=2 and hit[-1]>=front-.25*span and 10<=hit[-1]-hit[-2]<=60:depth.append((hit[-1]+hit[-2])/2)
 if len(depth)<5:raise RuntimeError('invalid source body registration')
 return float(ymid),float(np.median(depth))
def interp(x,xs,ys):
 if x<xs[0]:return ys[0]+(x-xs[0])*(ys[1]-ys[0])/(xs[1]-xs[0])
 if x>xs[-1]:return ys[-1]+(x-xs[-1])*(ys[-1]-ys[-2])/(xs[-1]-xs[-2])
 return float(np.interp(x,xs,ys))
def strip(v,f,anchors,skin):
 # Latissimus is a thin curved posterior sheet, not a star-shaped
 # ellipse. Extract the directly measured radial interval from each
 # horizontal section, in the actual source torso center coordinate.
 from math import sin,cos,pi
 old={r[0]:r for r in skin['anchors']}
 ys=[q[1] for q in anchors];zs=[q[2] for q in anchors];ys4=[old[q[0]][1] for q in anchors]
 skinY=[q[0] for q in skin['rows']];sd=[q[1] for q in skin['rows']];so=[q[2] for q in skin['rows']]
 angles=np.linspace(-pi/2,pi/2,97);tri=v[f][:,:,[1,0,2]];lo,hi=np.quantile(v[:,1],[.01,.99]);rows=[]
 for y in np.linspace(lo,hi,22):
  y4=interp(y,ys,ys4);bodyZ=interp(y,ys,zs);centerZ=bodyZ+float(np.interp(y4,skinY,sd))*float(np.interp(y4,skinY,so))
  seg=oriented_segments(tri,y);seg[:,:,1]-=centerZ;a,b=seg[:,0],seg[:,1];e=b-a;vals=[]
  for ang in angles:
   u=np.array([cos(ang),sin(ang)]);det=u[0]*e[:,1]-u[1]*e[:,0];good=abs(det)>1e-9
   E=e[good];A=a[good];den=det[good];t=(A[:,0]*E[:,1]-A[:,1]*E[:,0])/den;h=(A[:,0]*u[1]-A[:,1]*u[0])/den
   hit=np.unique(np.round(t[(t>=0)&(h>=0)&(h<=1)],4));hit.sort()
   vals.append((float(hit[-2]),float(hit[-1]),len(hit)) if len(hit)>=2 and hit[-1]-hit[-2]>.05 else None)
  runs=[];run=[]
  for i,val in enumerate(vals):
   if val is not None:run.append(i)
   elif run:runs.append(run);run=[]
  if run:runs.append(run)
  if not runs:continue
  weight=lambda run:sum(vals[i][1]**2-vals[i][0]**2 for i in run)
  good=max(runs,key=weight);allWeight=sum(map(weight,runs))
  if len(good)<3:continue
  uu=np.linspace(good[0],good[-1],17)
  radii=[[float(np.interp(q,good,[vals[i][0] for i in good])),float(np.interp(q,good,[vals[i][1]-vals[i][0] for i in good]))] for q in uu]
  rows.append({'sourceY':float(y),'sourceCenterZ':centerZ,'angleRangeRad':[float(angles[good[0]]),float(angles[good[-1]])],'radialInnerAndThicknessMm':radii,'retainedAngularAreaFraction':weight(good)/allWeight,'multiIntersectionRays':sum(vals[i][2]>2 for i in good)})
 return rows
def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('output',type=Path);p.add_argument('--skin-registration',type=Path,required=True);a=p.parse_args()
 def get(n):return obj(a.source/('FMA'+str(n)+'.obj'))
 bones={n:get(n)[0] for n in [13076,13396,23131,16587,8093,8202]}
 specs=[('Latissimus dorsi',13359,13076,23131,1,0,[0.,1.,0.]),('Rectus abdominis',13378,16587,None,1,1,[1.,0.,0.]),('Supraspinatus',32545,13396,23131,0,0,[0.,1.,0.]),('Infraspinatus',32548,13396,23131,0,0,[0.,1.,0.]),('Teres minor',32554,13396,23131,0,0,[0.,1.,0.])]
 out={}
 for name,mid,ob,ib,oa,ia,ref in specs:
  mv,mf=get(mid);lo=mv[mv[:,oa]<=np.percentile(mv[:,oa],12)];hi=mv[mv[:,ia]>=np.percentile(mv[:,ia],88)]
  # Origin lies nearest low/medial end; insertion nearest superior/lateral.
  p0,d0=near(lo,bones[ob]);p1,d1=near(hi,bones[ib]) if ib else (hi.mean(0),None)
  q=profile(mv[mf],p0,p1,np.array(ref));tri=mv[mf];source_volume=abs(np.einsum('ij,ij->i',tri[:,0],np.cross(tri[:,1],tri[:,2])).sum()/6)/1000;q['sourceSignedMeshVolumeMl']=float(source_volume);q.update({'sourceId':'FMA'+str(mid),'originBoneId':'FMA'+str(ob),'insertionBoneId':'FMA'+str(ib) if ib else 'terminal source vertices (xiphoid/costal insertion proxy)','originSurfaceDistanceMm':d0,'insertionSurfaceDistanceMm':d1,'referenceAxis':ref});out[name]=q
  print(name, sum('areaMm2'in v for v in q['sections']),len(q['sections']),p0.round(2),p1.round(2),d0,d1)
 # The latissimus has only 2/15 valid star sections because its
 # true anatomy is a thin curved sheet. Preserve measured radial
 # intervals instead of fabricating filled circular cross sections.
 names=[('fifth lumbar vertebra',13076),('third lumbar vertebra',13074),('twelfth thoracic vertebra',10081),('sixth thoracic vertebra',9945),('first thoracic vertebra',9165),('seventh cervical vertebra',12525)]
 anchors=[[name,*body_center(*get(n))] for name,n in names]
 skin=json.loads(a.skin_registration.read_text())['longitudinal'];lv,lf=get(13359)
 strips=strip(lv,lf,anchors,skin);rib=get(8202)[0]
 out['Latissimus dorsi']['sheet']={'sourceBodyAnchors':anchors,'sourceRib6LateralExtentMm':float(rib[:,0].max()),'sourceRib6APExtentMm':float(np.ptp(rib[:,2])),'rows':strips}
 print('Latissimus radial sheet',len(strips),'sections',min(q['retainedAngularAreaFraction'] for q in strips))
 sv,sf=get(13399);strips=strip(sv,sf,anchors,skin);high=sv[sv[:,1]>=np.percentile(sv[:,1],88)];ins,dins=near(high,bones[13396])
 out['Serratus anterior']={'sourceId':'FMA13399','sourceOriginMm':sv[sv[:,1]<=np.percentile(sv[:,1],12)].mean(0).tolist(),'sourceInsertionMm':ins.tolist(),'insertionSurfaceDistanceMm':dins,'sheet':{'sourceBodyAnchors':anchors,'sourceRib6LateralExtentMm':float(rib[:,0].max()),'sourceRib6APExtentMm':float(np.ptp(rib[:,2])),'rows':strips}}
 print('Serratus radial sheet',len(strips),'sections',min(q['retainedAngularAreaFraction'] for q in strips))

 # Keep complete selected-source hash/CRC receipts for reproducibility.
 source=json.loads((a.source/'receipt.json').read_text())
 a.output.write_text(json.dumps({'source':'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International; Release 3.0 single donor; https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html','archiveReceipt':source,'targets':out},indent=2)+'\n')
if __name__=='__main__':main()
