"""Standalone V3 anatomy experiment. Units: mm; +Y up, +Z forward."""
import numpy as np
from skimage.measure import marching_cubes
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection
from pathlib import Path
import argparse
parser=argparse.ArgumentParser()
parser.add_argument('--out',type=Path,default=Path('anatomy-output'))
out=parser.parse_args().out
out.mkdir(parents=True,exist_ok=True)
H=1755; shoulder=1439; hip=920; sw=415; step=5
axes=[np.arange(-470,471,step),np.arange(-20,1790,step),np.arange(-200,240,step)]
x,y,z=np.meshgrid(*axes,indexing='ij',sparse=True)
F=np.full(tuple(map(len,axes)),1e4,np.float32)
def blend(a,b,k):
 h=np.maximum(k-np.abs(a-b),0)/k;return np.minimum(a,b)-h*h*k*.25
def tube(a,b,ra,rb,k=12):
 global F
 a=np.array(a);b=np.array(b);d=b-a;L=np.linalg.norm(d);w=d/L;u=np.cross(w,[0,0,1]);u=u/np.linalg.norm(u) if np.linalg.norm(u)>1e-6 else np.array([1.,0,0]);v=np.cross(w,u)
 q=[x-a[0],y-a[1],z-a[2]];t=sum(q[i]*w[i] for i in range(3));s=np.clip(t/L,0,1);U=sum(q[i]*u[i] for i in range(3));V=sum(q[i]*v[i] for i in range(3));r=ra[0]+(rb[0]-ra[0])*s;r2=ra[1]+(rb[1]-ra[1])*s;ax=t-np.clip(t,0,L);f=(np.sqrt((U/r)**2+(V/r2)**2+(ax/np.minimum(r,r2))**2)-1)*np.minimum(r,r2);F=blend(F,f,k)
from spline_field import sweep
def chain(p,r,k=12):
 global F
 sl,f=sweep(p,r,axes)
 F[sl]=blend(F[sl],f,k)
def ell(c,r,k=8,cut=False):
 global F
 f=(np.sqrt(sum(((q-a)/b)**2 for q,a,b in zip((x,y,z),c,r)))-1)*min(r)
 F=-blend(-F,f,k) if cut else blend(F,f,k)
chain([(0,940,-12),(0,990,-18),(0,1100,8),(0,1240,-19),(0,1350,-25),(0,1400,-12),(0,1460,-8)],[(130,90),(165,105),(135,90),(165,108),(183,113),(145,85),(48,46)],20)
chain([(0,1430,-8),(0,1500,-8),(0,1540,-8)],[(54,51),(48,48),(47,48)],12)
ell((0,1657,-12),(77.5,98,97.5),10)
ell((0,1586,26),(59,54,63),12)
for s in [-1,1]:
 chain([(s*100,1390,-10),(s*sw/2,shoulder-40,0),(s*250,1320,0),(s*300,1130,8),(s*340,900,12)],[(55,55),(48,53),(49,53),(38,41),(25,23)],17)
 ell((s*91,1340,58),(91,60,28),18)
 ell((s*85,970,-56),(80,91,68),16)
 chain([(s*92,hip,-10),(s*100,825,-5),(s*105,680,0),(s*108,480,10),(s*112,350,-18),(s*115,100,-12)],[(73,84),(83,87),(69,75),(45,48),(53,61),(30,34)],18)
 chain([(s*115,47,-50),(s*115,39,30),(s*115,25,135),(s*115,22,180)],[(34,36),(43,31),(46,22),(22,14)],15)
 ell((s*350,850,14),(39,65,22),9)
 for i,L in enumerate([65,78,74,59]):
  xx=s*(326+i*17);tube((xx,820,15),(xx+s*5,820-L,18),(9,10),(7,8),4)
 tube((s*322,865,20),(s*299,810,30),(12,13),(9,10),6)
 ell((s*77,1635,-5),(12,31.5,16.5),5)
 ell((s*33,1640,82),(20,16.5,21),3,True)
 ell((s*33,1640,72),(12,12,12),2)
chain([(0,1640,75),(0,1612,96),(0,1595,103)],[(8,9),(10,10),(13,9)],5)
ell((0,1574,81),(25,7,9),4)
verts,faces,_,_=marching_cubes(F,0,spacing=(step,)*3);verts+=np.array([a[0] for a in axes]);np.savez_compressed(out/'anatomy_v4_mesh.npz',vertices=verts,faces=faces)
def render(angle,path,head=False):
 a=np.deg2rad(angle); X=verts[:,0]*np.cos(a)+verts[:,2]*np.sin(a); Z=-verts[:,0]*np.sin(a)+verts[:,2]*np.cos(a); V=np.column_stack([X,verts[:,1],Z]); T=V[faces]; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); n/=np.maximum(np.linalg.norm(n,axis=1)[:,None],1e-8); light=.35+.65*np.abs(n@np.array([-.35,.45,.82])); order=np.argsort(T[:,:,2].mean(1)); fig,ax=plt.subplots(figsize=(4,7),dpi=130); ax.add_collection(PolyCollection(T[order,:,:2],facecolors=np.column_stack([light*.8,light*.85,light*.9])[order],edgecolors='none')); ax.set_aspect('equal'); ax.set_xlim((-140,140) if head else (-440,440)); ax.set_ylim((1480,1770) if head else (-20,1790)); ax.axis('off'); fig.savefig(path,bbox_inches='tight',pad_inches=.05); plt.close(fig)
for a in [0,45,90,180]:render(a,out/f'anatomy_v4_{a}.png')
render(45,out/'anatomy_v4_head.png',True)
print(len(verts),len(faces),verts.min(0),verts.max(0))
