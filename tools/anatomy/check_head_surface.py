#!/usr/bin/env python3
"""Independent actual exported head mesh topology and sphere-triangle clearance.
No textured/material assumptions. All units millimetres or millilitres.
"""
import argparse,json,gzip
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
def objects(j):
 for q in j['objects']:
  if q['layer'] in ('skin','cartilage'):
   yield q,np.array(q['p']).reshape(-1,3),np.array(q['i']).reshape(-1,3)
def topology(p,f):
 a=f.ravel();b=f[:,[1,2,0]].ravel();n,_=connected_components(coo_matrix((np.ones(len(a)),(a,b)),shape=(len(p),len(p))))
 edges=np.sort(np.c_[a,b],axis=1);_,ct=np.unique(edges,axis=0,return_counts=True)
 t=p[f];vol=float(np.einsum('ij,ij->i',t[:,0],np.cross(t[:,1],t[:,2])).sum()/6000)
 return {'vertices':len(p),'triangles':len(f),'components':int(n),'boundaryEdges':int((ct==1).sum()),'nonManifoldEdges':int((ct>2).sum()),'signedVolumeMl':vol}
def distance_to_triangles(tri,c):
 a,b,d=tri[:,0],tri[:,1],tri[:,2];e=b-a;f=d-a;v=c-a
 n=np.cross(e,f);nn=np.einsum('ij,ij->i',n,n);valid=nn>1e-14
 t=np.einsum('ij,ij->i',v,n)/np.maximum(nn,1e-14);q=v-n*t[:,None]
 ee=np.einsum('ij,ij->i',e,e);ff=np.einsum('ij,ij->i',f,f);ef=np.einsum('ij,ij->i',e,f)
 qe=np.einsum('ij,ij->i',q,e);qf=np.einsum('ij,ij->i',q,f);den=ee*ff-ef*ef
 u=(qe*ff-qf*ef)/np.maximum(den,1e-14);w=(qf*ee-qe*ef)/np.maximum(den,1e-14)
 inside=valid&(u>=0)&(w>=0)&(u+w<=1)
 dist=np.where(inside,np.abs(t)*np.sqrt(nn),np.inf)
 for A,B in [(a,b),(b,d),(d,a)]:
  e=B-A;v=c-A;h=np.clip(np.einsum('ij,ij->i',e,v)/np.maximum(np.einsum('ij,ij->i',e,e),1e-14),0,1)
  dist=np.minimum(dist,np.linalg.norm(v-e*h[:,None],axis=1))
 return float(dist.min())

def main():
 a=argparse.ArgumentParser();a.add_argument('input',type=Path);p=a.parse_args()
 with (gzip.open(p.input,'rt') if p.input.suffix=='.gz' else p.input.open()) as f:j=json.load(f)
 out={}
 for q,v,f in objects(j):
  t=topology(v,f)
  if q['layer']=='skin':
   o=j['orbit'];tri=v[f];clear=[]
   for side in [-1,1]:
    c=np.array([side*o['separation']/2,o['y'],o['z']])
    # Exact closest point on each actual triangle (batch to cap RAM).
    nearest=float('inf')
    for k in range(0,len(tri),16000):
     a=tri[k:k+16000];nearest=min(nearest,distance_to_triangles(a,c))
    clear.append(nearest-o['radius'])
   t['minSphereTriangleClearanceMm']=clear
  out[q['id']]=t
 print(json.dumps({'sexProfile':j['sexProfile'],'geometry':out}))
if __name__=='__main__':main()
