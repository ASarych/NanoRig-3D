#!/usr/bin/env python3
"""Numeric shape sections from official HuBMAP female skin, pelvis and femur.
No source mesh/texture is written to outputs. All units converted from m to mm.
"""
import argparse,json,hashlib,struct
from pathlib import Path
import numpy as np
from scipy.spatial import ConvexHull
from scipy.optimize import least_squares
from extract_skin_profiles import intersect
from extract_hip_skin_transition import loops,area,inside

def doc(path):
 b=path.read_bytes();magic,ver,size=struct.unpack_from('<4sII',b);assert magic==b'glTF' and ver==2 and size==len(b);n,t=struct.unpack_from('<I4s',b,12);assert t==b'JSON';j=json.loads(b[20:20+n]);z=28+n
 assert all(not any(k in a for k in ('matrix','translation','rotation','scale')) for a in j['nodes']), 'Unexpected transform';return b,j,z

def mesh(path,name):
 b,j,z=doc(path);m=next(m for m in j['meshes']if m['name']==name);p=m['primitives'][0]
 def get(i):
  a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];dt=np.dtype({5125:'<u4',5123:'<u2',5126:'<f4'}[a['componentType']]);n={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']];off=z+v.get('byteOffset',0)+a.get('byteOffset',0);return np.ndarray((a['count'],n),dtype=dt,buffer=b,offset=off,strides=(v.get('byteStride',n*dt.itemsize),dt.itemsize)).copy()
 return get(p['attributes']['POSITION']).astype(float)*1000,get(p['indices']).reshape(-1,3).astype(int)
def tape(q):
 p=q[ConvexHull(q).vertices];return float(np.linalg.norm(p-np.roll(p,-1,axis=0),axis=1).sum())
def radial(q,center,a):
 v=q-center;p=np.roll(v,-1,axis=0);e=p-v;dx,dz=np.cos(a),np.sin(a);det=dx*e[:,1]-dz*e[:,0];ok=abs(det)>1e-8;u=v[ok];e=e[ok];det=det[ok];t=(u[:,0]*e[:,1]-u[:,1]*e[:,0])/det;h=(u[:,0]*dz-u[:,1]*dx)/det;hits=t[(t>=0)&(h>=-1e-6)&(h<=1+1e-6)];return float(hits.max())if len(hits)else 0

def main():
 p=argparse.ArgumentParser();p.add_argument('dir',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args();d=a.dir;skin=d/'3d-vh-f-skin.glb';pelvis=d/'VH_F_Pelvis.glb';knee=d/'VH_F_Knee_L.glb';v,f=mesh(skin,'VH_F_skin');il=[mesh(pelvis,'VH_F_ilium_compact_bone_'+s)[0]for s in ['L','R']];isch=[mesh(pelvis,'VH_F_ischium_compact_bone_'+s)[0]for s in ['L','R']];crest=float(max(x[:,1].max()for x in il));pelvicHeight=crest-min(x[:,1].min()for x in isch);bib=max(x[:,0].max()for x in il)-min(x[:,0].min()for x in il)
 fem,_=mesh(knee,'VH_F_femur_L');# proximal medial femoral head: select actual near-spherical source points
 q=fem[(fem[:,1]>-3)&(fem[:,0]<117)];c=np.array([95.,14.,-77.]);r=23.;fit=least_squares(lambda x:np.linalg.norm(q-x[:3],axis=1)-x[3],np.r_[c,r],loss='soft_l1',f_scale=1.5);c=fit.x[:3];r=fit.x[3];err=np.linalg.norm(q-c,axis=1)-r;hipSamples=len(q)
 epi,_=mesh(knee,'VH_F_lateral_epicondylar_enthesis_L');ky=float(np.mean(epi[:,1]));mid=float((il[0][:,0].max()+il[1][:,0].min())/2)
 rows=[];n=64
 for y in np.arange(ky-35,455,5):
  ll=loops(intersect(v,f,np.array([0.,y,0.]),np.array([0.,1.,0.]),np.array([1.,0,0]),np.array([0.,0,1.])),tol=.004);ll=[q for q in ll if area(q)>700];ll=[q for q in ll if not any(area(w)>area(q)*1.001 and inside(w,q[0])for w in ll)]
  central=[q for q in ll if q[:,0].min()<mid<q[:,0].max()];
  if central:selected=[max(central,key=area)]
  else:selected=[max(x,key=area)for sign in [-1,1] if (x:=[q for q in ll if (q[:,0].mean()-mid)*sign>0 and abs(q[:,0].mean()-mid)<225])]
  if not selected:continue
  q=np.concatenate(selected);lo=q.min(0);hi=q.max(0);center=(lo+hi)/2;A,B=(hi-lo)/2
  out={'yMm':float(y),'loopCount':len(selected),'halfBreadthMm':float(A),'halfDepthMm':float(B),'centerXZMm':center.tolist(),'tapeProxyMm':tape(q),'rawAreaMm2':sum(area(w)for w in selected),'armJoined':bool(central and A>230)}
  if len(selected)==1 and not out['armJoined']:
   ratios=[]
   for i in range(n):
    t=2*np.pi*i/n;ell=1/np.sqrt((np.cos(t)/A)**2+(np.sin(t)/B)**2);ratios.append(radial(q,center,t)/ell)
   ratios=[(ratios[i]+ratios[(n//2-i)%n])/2 for i in range(n)];out['radialRatios']=ratios
  rows.append(out)
 crotch=min(q['yMm']for q in rows if q['loopCount']==1);axilla=min(q['yMm']for q in rows if q['armJoined']);hip=max([q for q in rows if crotch+5<=q['yMm']<=crest],key=lambda q:q['tapeProxyMm']);waist=min([q for q in rows if crest+5<=q['yMm']<=axilla-10],key=lambda q:q['tapeProxyMm']);ref=hip['halfBreadthMm'];lateral=[[q['yMm'],q['halfBreadthMm']/ref]for q in rows if ky-5<=q['yMm']<=crest+25];shape=[[q['yMm'],[round(x,7)for x in q['radialRatios']]]for i,q in enumerate(rows) if 'radialRatios'in q and crotch+5<=q['yMm']<=axilla-5 and (i%2==0 or q['yMm'] in [hip['yMm'],waist['yMm']])]
 output={'source':'HuBMAP HRA female skin v1.3, pelvis v1.2, left knee v1.1; Visible Human Female-derived/adapted reference; CC BY 4.0; one reference, not paired living cohort','license':'https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html#license','files':{x.name:hashlib.sha256(x.read_bytes()).hexdigest()for x in [skin,pelvis,knee]},'skinVertices':len(v),'skinTriangles':len(f),'sourceHipCenterApproxMm':c.tolist(),'sourceHipRadiusApproxMm':float(r),'sourceHipSphereSamples':hipSamples,'sourceHipSphereRMSEMm':float(np.sqrt(np.mean(err**2))),'sourceSuperiorCrestY':crest,'sourcePelvicHeightMm':pelvicHeight,'sourceBIBMm':bib,'sourceKneeEpicondyleY':ky,'sourceCrotchY':crotch,'sourceWaistY':waist['yMm'],'sourceHipReferenceY':hip['yMm'],'sourceAxillaY':axilla,'sections':[{k:v for k,v in q.items() if k!='radialRatios'}for q in rows],'shape':shape}
 a.report.write_text(json.dumps(output,indent=2)+'\n');runtime={'crestY':crest,'hipY':float(c[1]),'kneeY':ky,'crotchY':crotch,'waistY':waist['yMm'],'hipReferenceY':hip['yMm'],'axillaY':axilla,'pelvicHeightMm':pelvicHeight,'lateral':lateral,'shape':shape}
 a.runtime.write_text('// Official CC BY 4.0 HRA numeric female surface section priors, see female-skin-reference.json.\nexport const FEMALE_SKIN_REFERENCE='+json.dumps(runtime,separators=(',',':'))+' as const;\n');print('source',crest,pelvicHeight,bib,'hip sphere',c,r,'RMS',np.sqrt(np.mean(err**2)),'knee',ky,'crotch',crotch,'hip ref',hip['yMm'],'waist',waist['yMm'],'axilla',axilla,'rows',len(rows),'shape',len(shape))
if __name__=='__main__':main()
