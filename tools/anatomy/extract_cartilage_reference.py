#!/usr/bin/env python3
"""Compact independent numerical reference from BodyParts3D 4.0 and UM.
No source meshes are copied, deformed or redistributed by the runtime.
"""
import argparse,csv,hashlib,json,zipfile
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree,ConvexHull
from extract_um_profiles import mesh as um_mesh, points as um_points, center as um_center, frame as um_frame
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
ORD=('first','second','third','fourth','fifth','sixth','seventh')
def read_obj(z,member):
 v=[];f=[]
 for line in z.read(member).decode('ascii',errors='ignore').splitlines():
  if line.startswith('v '):v.append([float(x) for x in line.split()[1:4]])
  elif line.startswith('f '):
   ids=[int(x.split('/')[0])-1 for x in line.split()[1:]]
   for i in range(1,len(ids)-1):f.append([ids[0],ids[i],ids[i+1]])
 return np.array(v,float),np.array(f,int)
def unit(x):return x/np.linalg.norm(x)
def volume(v,f):
 t=v[f]-v[0]
 return abs(np.einsum('ij,ij->i',t[:,0],np.cross(t[:,1],t[:,2])).sum())/6000
def nearest_patch(v,b):
 d,ids=cKDTree(b).query(v)
 sel=d<=np.percentile(d,4)+.7
 return v[sel].mean(0),b[ids[sel]].mean(0),float(np.min(d))
def section(p,t,axis,up,ap,chord):
 q=(p-t)@np.stack([axis,up,ap]).T
 # chord-relative centers and independent cross-sectional extents.
 out=[]
 for x in np.linspace(.08,.92,9):
  sel=q[abs(q[:,0]-x*chord)<max(1.8,chord*.075),1:]
  if len(sel)<8:sel=q[np.argsort(abs(q[:,0]-x*chord))[:min(30,len(q))],1:]
  lo,hi=np.percentile(sel,[5,95],axis=0);c=(lo+hi)/2
  out.append([float(x),float(c[0]/chord),float(c[1]/chord),float(max(.8,(hi[0]-lo[0])/2)),float(max(.8,(hi[1]-lo[1])/2))])
 return out
def main():
 p=argparse.ArgumentParser();p.add_argument('bpdir',type=Path);p.add_argument('um',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
 z=zipfile.ZipFile(a.bpdir/'partof.zip');rows=list(csv.DictReader((a.bpdir/'elements.txt').open(),delimiter='\t'))
 def get(n):
  ids=[r['element file id'] for r in rows if r['name']==n]
  vv=[];ff=[];off=0
  for id in ids:
   v,f=read_obj(z,'partof_BP3D_4.0_obj_99/'+id+'.obj');vv.append(v);ff.append(f+off);off+=len(v)
  return np.concatenate(vv),np.concatenate(ff),ids
 st=[get('manubrium')[0],get('body of sternum')[0]]
 out={'source':{'name':'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International','doi':'10.18908/lsdba.nbdc00837-000','release':'4.0 PART-OF 99%','archiveSHA256':hashlib.sha256((a.bpdir/'partof.zip').read_bytes()).hexdigest(),'elementMapSHA256':hashlib.sha256((a.bpdir/'elements.txt').read_bytes()).hexdigest(),'coordinate':'source X right negative, AP anterior negative Y, superior +Z; one male atlas, not cohort'},'bilateralCostal':{},'lowerCartilage':{}}
 for side,s in [('right',-1),('left',1)]:
  for i,o in enumerate(ORD,1):
   v,f,ids=get(side+' '+o+' costal cartilage');rb,_,rids=get(side+' '+o+' rib')
   # Seventh atlas object may include overlapping arch components: select
   # the same-side values and use only local rib-to-sternum path.
   vv=v[(v[:,0]*s>=-1.5)]
   if len(vv)<20:vv=v
   c0,b0,g0=nearest_patch(vv,rb)
   cand=[nearest_patch(vv,q) for q in st]
   j=0 if i==1 else 1 if i>=3 else int(cand[1][2]<cand[0][2])
   c1,b1,g1=cand[j]
   axis=unit(c1-c0);up=unit(np.array([0.,0,1])-axis*axis[2]);ap=unit(np.cross(axis,up))
   if ap[1]>0:ap=-ap
   chord=np.linalg.norm(c1-c0);q=section(vv,c0,axis,up,ap,chord)
   sp=st[j];fraction=float(np.clip((sp[:,2].max()-b1[2])/np.ptp(sp[:,2]),0,1))
   path=[c0]+[c0+axis*t*chord+up*u*chord+ap*w*chord for t,u,w,_,_ in q]+[c1]
   arc=sum(np.linalg.norm(y-x) for x,y in zip(path,path[1:]))
   out['bilateralCostal'][side+str(i)]={'meshIds':ids,'ribIds':rids,'sourceCartilageVolumeMl':volume(v,f),'boneContactMinMm':[g0,g1],'endpointChordMm':float(chord),'centroidArcMm':float(arc),'sternumPart':j,'sternumFractionSuperiorInferior':fraction,'section':q}
 # UM actual lower cartilage meshes and meniscus. Distances to same
 # segmented bone surface sample vertices are a protocol witness, not
 # exact cartilage thickness (includes inner/outer surface).
 uz=zipfile.ZipFile(a.um)
 for name,bone in [('Femur Head ','Femur'),('Femur Distal ','Femur'),('Tibia ','Tibia'),('Patella','Patella')]:
  c=um_mesh(uz,'Cartilage_'+name);b=um_mesh(uz,'Bone_'+bone)
  cv=c.reshape(-1,3);bv=b.reshape(-1,3);d=cKDTree(bv).query(cv)[0]
  v=abs(np.einsum('ij,ij->i',c[:,0],np.cross(c[:,1],c[:,2])).sum())/6000
  out['lowerCartilage'][name.strip()]={'sourceVolumeMl':float(v),'boundsMm':np.ptp(cv,axis=0).tolist(),'cartilageVertexToBoneVertexDistanceMm':np.percentile(d,[5,25,50,75,95]).tolist()}
 m=um_mesh(uz,'Meniscus_Knee');v=abs(np.einsum('ij,ij->i',m[:,0],np.cross(m[:,1],m[:,2])).sum())/6000
 out['lowerCartilage']['Meniscus']={'sourceVolumeMl':float(v),'boundsMm':np.ptp(m.reshape(-1,3),axis=0).tolist()}
 # Two anatomical connected solids (plus tiny fragment). Numerical
 # radial footprint and observed vertical extent, not template points.
 pp,inv=np.unique(np.round(m.reshape(-1,3),4),axis=0,return_inverse=True);ff=inv.reshape(-1,3)
 e=np.vstack([ff[:,[0,1]],ff[:,[1,2]],ff[:,[2,0]]]);k,labels=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(pp),len(pp))),directed=False)
 cb=um_points(uz,'Cartilage_Tibia ');knee=um_center(cb);talus=um_points(uz,'Bone_Talus');ank=um_center(talus[talus[:,2]>np.percentile(talus[:,2],72)])
 _,axis,lat,ap,_=um_frame(knee,ank);basis=np.array([-lat,ap,-axis]);cc=(cb-knee)@basis.T
 men=out['lowerCartilage']['Meniscus'];men['plateauReferenceWidthAPMm']=np.ptp(cc,axis=0)[:2].tolist();men['domains']={}
 for j in range(k):
  q=(pp[labels==j]-knee)@basis.T;tri=m[labels[ff[:,0]]==j];vv=abs(np.einsum('ij,ij->i',tri[:,0],np.cross(tri[:,1],tri[:,2])).sum())/6000
  if vv<.01:continue
  cx,cz=((q.min(0)+q.max(0))/2)[:2];theta=np.arctan2(q[:,1]-cz,(q[:,0]-cx)*np.sign(cx));rr=np.hypot(q[:,1]-cz,q[:,0]-cx);rows=[]
  for t in np.linspace(-np.pi,np.pi,17)[:-1]:
   sel=np.abs(np.arctan2(np.sin(theta-t),np.cos(theta-t)))<np.pi/16
   if not sel.any():continue
   lo,hi=np.percentile(rr[sel],[5,95]);hh=np.ptp(np.percentile(q[sel,2],[5,95]));rows.append([float(t),float(lo),float(hi),float(hh)])
  men['domains']['medial' if cx>0 else 'lateral']={'centerMm':[float(cx),float(cz)],'volumeMl':float(vv),'angularRows':rows}

 out['lowerCartilageSource']='doi:10.22452/RD/5T6TZ7, CC BY 4.0, one adult male; source file MD5 '+hashlib.md5(a.um.read_bytes()).hexdigest()
 a.output.write_text(json.dumps(out,indent=2)+'\n')
if __name__=='__main__':main()
