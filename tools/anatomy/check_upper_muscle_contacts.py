#!/usr/bin/env python3
"""Targeted upper-sheet contacts and actual surface topology; candidate full export only.

Selected triangular samples, not an exact surface/volume Boolean.
Only pairs involving Pectoralis major and Trapezius are considered.
"""
import argparse,gzip,itertools,json
from pathlib import Path
import numpy as np
from check_muscle_contacts import sample

def main():
 p=argparse.ArgumentParser();p.add_argument('input',type=Path);a=p.parse_args()
 with gzip.open(a.input,'rt')as f:j=json.load(f)
 focus={'left.muscle.pectoralis_major','left.muscle.trapezius'}
 deep={'Pectoralis_minor','Serratus_anterior','Rhomboid','Levator_scapulae','Erector_spinae','Multifidus','Latissimus_dorsi','Supraspinatus','Infraspinatus','Deltoid','Teres_minor','Teres_major','Subscapularis'}
 muscle=focus|{'left.muscle.'+q.lower()for q in deep}
 objs={}
 for o in j['objects']:
  id=o['id'];layer=o['layer']
  if layer=='muscle'and id in muscle or layer=='bone'and(id.startswith('left.rib')or id.startswith('sternum')or id in {'left.scapula','left.clavicle','left.humerus'}or id[:1] in 'CT'and id[1:].isdigit())or layer=='cartilage'and(id.startswith('left.')and ('costal' in id or 'shoulder' in id)or 'laryn' in id):
   v=np.asarray(o['p']).reshape(-1,3);f=np.asarray(o['i']).reshape(-1,3)
   objs[id]=(layer,v,f,v.min(0),v.max(0))
 assert focus<=objs.keys(),(focus,objs.keys())
 result={}
 for id in focus:
  layer,v,f,lo,hi=objs[id];other={}
  edges=np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1)
  _,counts=np.unique(edges,axis=0,return_counts=True)
  tri=v[f];vol=abs(float(np.einsum('ij,ij->i',tri[:,0],np.cross(tri[:,1],tri[:,2])).sum()/6000))
  for q,(kind,w,g,low,high)in objs.items():
   if q==id or np.any(hi<low)or np.any(high<lo):continue
   x,c,d=sample(v,w,g,low,high);y,k,e=sample(w,v,f,lo,hi)
   other[q]={'kind':kind,'tested':c+k,'penetratingGT0.1mm':x+y,'maxDepthMm':max(d,e)}
  aggregate={}
  for kind in ['bone','cartilage','muscle']:
   rows=[o for o in other.values()if o['kind']==kind];aggregate[kind]={'tested':sum(o['tested']for o in rows),'penetratingGT0.1mm':sum(o['penetratingGT0.1mm']for o in rows),'worstDepthMm':max((o['maxDepthMm']for o in rows),default=0)}
  result[id]={'actualVolumeMl':vol,'boundsMm':[lo.tolist(),hi.tolist()],'vertices':len(v),'triangles':len(f),'nonmanifoldEdges':int((counts!=2).sum()),'aggregate':aggregate,'pairs':other}
 print(json.dumps({'model':'actual direct female profile','targetSheets':result},indent=2))
if __name__=='__main__':main()
