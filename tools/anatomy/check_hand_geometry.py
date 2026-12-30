#!/usr/bin/env python3
"""Independent physical sections from the emitted unified hand mesh."""
import argparse,gzip,json
from pathlib import Path
import numpy as np
from extract_skin_profiles import intersect
from extract_hip_skin_transition import loops,area,inside
from extract_female_skin_reference import tape

def unit(v):return v/np.linalg.norm(v)
def sections(v,f,o,a,u,w):
 ll=[q for q in loops(intersect(v,f,o,a,u,w),tol=.015)if area(q)>5]
 return [q for q in ll if not any(area(p)>area(q)*1.001 and inside(p,q[0])for p in ll)]
def props(p):
 lo=p.min(0);hi=p.max(0);return {'breadthMm':float(hi[0]-lo[0]),'depthMm':float(hi[1]-lo[1]),'tapeMm':tape(p),'areaMm2':area(p)}
def ray(v,f,o,d):
 a=v[f[:,0]];e=v[f[:,1]]-a;g=v[f[:,2]]-a;h=np.cross(d,g);det=np.einsum('ij,ij->i',e,h);ok=abs(det)>1e-8;a=a[ok];e=e[ok];g=g[ok];h=h[ok];det=det[ok];s=o-a;u=np.einsum('ij,ij->i',s,h)/det;q=np.cross(s,e);w=q@d/det;t=np.einsum('ij,ij->i',g,q)/det;hits=t[(u>=-1e-6)&(w>=-1e-6)&(u+w<=1.000001)&(t>=-1e-6)];return float(min(hits))if len(hits)else None

def main():
 p=argparse.ArgumentParser();p.add_argument('file',type=Path);p.add_argument('--anchors',type=Path);a=p.parse_args();j=json.load(gzip.open(a.file,'rt'));m=next(q for q in j['objects']if q['id']=='body.skin');v=np.array(m['p']).reshape(-1,3);f=np.array(m['i']).reshape(-1,3);w=j['diagnostics']['handWitness'];anchors=json.load(a.anchors.open())if a.anchors else {};res={}
 for side,h in w['frames'].items():
  o=np.array(h['origin']);u,axis,dor=np.asarray(h['frame']);coords=(v-o)@np.stack([u,axis,dor],axis=1);eligible=(coords[:,0]>-115)&(coords[:,0]<115)&(coords[:,1]>-55)&(coords[:,1]<250)&(abs(coords[:,2])<90);ff=f[np.all(eligible[f],axis=1)];mcp=np.array(h['registration']['mcp']);mid=mcp[1:].mean(0);my=(mid-o)@axis;wy=(np.array(j['body'][side]['wrist'])-o)@axis
  row={}
  for label,y in [('wrist',wy),('palmMcp',my),('palmMid',my*.45)]:
   ll=sections(v,ff,o+y*axis,axis,u,dor);q=max(ll,key=area)if ll else None;row[label]={'localAxialMm':float(y),'loops':len(ll),**(props(q)if q is not None else {})}
  rows=[]
  for y in np.arange(my+10,min(205,my+100),5):
   ll=sections(v,ff,o+y*axis,axis,u,dor);rows.append({'localAxialMm':float(y),'loops':len(ll),'sections':sorted([props(q)for q in ll],key=lambda q:q['breadthMm'])})
  row['distalSections']=rows;fingers=[]
  for b in h['bones']:
   if b['kind'] not in ('proximal','middle','distal'):continue
   o2=(np.array(b['start'])+b['end'])/2;ax=np.array(b['axis']);uu=np.array(b['ml']);ww=np.array(b['ap']);ll=sections(v,ff,o2,ax,uu,ww);q=[p for p in ll if inside(p,[0,0])]
   fingers.append({'id':b['id'],'sectionFound':bool(q),**(props(min(q,key=area))if q else {})})
  row['fingerMidsections']=fingers
  if side in anchors:
   row['cortexToSkin']={q['id']:{'actualMm':ray(v,ff,np.array(q['bonePoint']),-dor),'targetMm':q['targetMm']}for q in anchors[side]}
  row['source']=w['source'][side];row['patches']=w['patches'][side];res[side]=row
 print(json.dumps(res,indent=2))
if __name__=='__main__':main()
