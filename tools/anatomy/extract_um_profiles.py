#!/usr/bin/env python3
"""UM CC BY 4.0 shape reference: derive compact transverse cross-section profiles,
never vendoring or transforming the actual mesh. One source male only.
"""
import argparse,hashlib,json,zipfile
from pathlib import Path
import numpy as np
from scipy.spatial import ConvexHull
DT=np.dtype([('normal','<f4',(3,)),('vertices','<f4',(3,3)),('attr','<u2')])
def mesh(z,name):
 b=z.read('Final Model STL files/Segmentation_'+name+'.stl')
 a=np.frombuffer(b,dtype=DT,offset=84)['vertices'].astype(float)
 return a
def points(z,name):return mesh(z,name).reshape(-1,3)
def center(p):return (p.min(axis=0)+p.max(axis=0))/2
def sphere(p):
 # Algebraic least-squares center; actual source articular cartilage, not femoral bbox.
 A=np.c_[2*p,np.ones(len(p))];y=np.sum(p*p,axis=1);c=np.linalg.lstsq(A,y,rcond=None)[0][:3]
 return c,float(np.mean(np.linalg.norm(p-c,axis=1))),float(np.std(np.linalg.norm(p-c,axis=1)))
def frame(a,b):
 u=(b-a)/np.linalg.norm(b-a);lat=np.array([-1.,0,0]);lat-=u*np.dot(lat,u);lat/=np.linalg.norm(lat)
 ap=np.cross(u,lat)
 if ap[1]>0:ap=-ap
 return a,u,lat,ap,np.linalg.norm(b-a)
def profile(tri,f):
 p=tri.reshape(-1,3);a,u,lat,ap,length=f
 q=(p-a)@np.array([u,lat,ap]).T
 lo,hi=np.percentile(q[:,0],[.1,99.9]);stations=[]
 for frac in np.linspace(.015,.985,13):
  x=lo+(hi-lo)*frac;half=max(1.4,(hi-lo)/100)
  sel=q[np.abs(q[:,0]-x)<=half,1:]
  if len(sel)<12:sel=q[np.argsort(abs(q[:,0]-x))[:40],1:]
  try:h=ConvexHull(sel);rim=sel[h.vertices];area=h.volume
  except Exception:rim=sel;area=max(.1,np.ptp(sel[:,0])*np.ptp(sel[:,1])*.5)
  c=(rim.min(axis=0)+rim.max(axis=0))/2;ab=np.maximum(.25,np.ptp(rim,axis=0)/2)
  stations.append([float(x/length),float(c[0]),float(c[1]),float(ab[0]/ab[1]),float(area)])
 vol=abs(np.einsum('ij,ij->i',tri[:,0],np.cross(tri[:,1],tri[:,2])).sum()/6)/1000
 return {'sourceVolumeCm3':float(vol),'sourceAxialLengthMm':float(hi-lo),'stations':stations}
def main():
 p=argparse.ArgumentParser();p.add_argument('zip',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
 z=zipfile.ZipFile(a.zip);hip,r,sd=sphere(points(z,'Cartilage_Femur Head '))
 knee=center(points(z,'Cartilage_Tibia '));talus=points(z,'Bone_Talus');ank=center(talus[talus[:,2]>np.percentile(talus[:,2],72)])
 thigh=frame(hip,knee);calf=frame(knee,ank)
 out={'source':'Jeevaraaj N Vivekanandan and Juliana Binti Usman 2026, doi:10.22452/RD/5T6TZ7, CC BY 4.0','archiveMD5':hashlib.md5(a.zip.read_bytes()).hexdigest(),
  'coordinateProtocol':'source lateral -X, anterior -Y, superior +Z; projected onto proximal-distal frame',
  'hipHeadSphere':{'center':hip.tolist(),'radius':r,'radialStd':sd},'kneeReference':knee.tolist(),'ankleReference':ank.tolist(),
  'femurFrameLengthMm':float(thigh[-1]),'tibiaFrameLengthMm':float(calf[-1]),'targets':{}}
 distal=('Gastrocnemius','Soleus','Tibialis','Peroneus','Popliteus','Extensor Digitorum Longus','Extensor Hallucis Longus','Flexor Digitorum Longus','Flexor Hallucis Longus')
 skip=('Abductor Digiti','Abductor Hallucis','Extensor Digitorum Brevis','Flexor Digitorum Brevis','Quadratus Plantae')
 for path in z.namelist():
  if '/Segmentation_Muscle_' not in path:continue
  name=path.split('Segmentation_Muscle_')[1][:-4].strip()
  if name.startswith(skip):continue
  isdistal=name.startswith(distal);m=mesh(z,'Muscle_'+path.split('Segmentation_Muscle_')[1][:-4])
  q=profile(m,calf if isdistal else thigh);q['frame']='calf' if isdistal else 'thigh';out['targets'][name]=q
 a.output.write_text(json.dumps(out,indent=2)+'\n')
if __name__=='__main__':main()
