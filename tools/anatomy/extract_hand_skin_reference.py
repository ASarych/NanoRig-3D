#!/usr/bin/env python3
"""Registered hand sections of CC BY 4.0 BP3D. Numeric source shape only."""
import argparse,hashlib,json,zipfile
from pathlib import Path
import numpy as np
from extract_cartilage_reference import read_obj
from extract_skin_profiles import intersect
from extract_hip_skin_transition import loops,area,inside

def unit(v):return v/np.linalg.norm(v)
def cut(v,f,o,a,u,w):return loops(intersect(v,f,o,a,u,w),tol=.004)
def outer(ll):return [p for p in ll if not any(area(q)>area(p)*1.001 and inside(q,p[0])for q in ll)]
def radial(p,c,a):
 v=p-c;e=np.roll(v,-1,axis=0)-v;d=np.array([np.cos(a),np.sin(a)]);det=d[0]*e[:,1]-d[1]*e[:,0];good=abs(det)>1e-8;v=v[good];e=e[good];det=det[good];t=(v[:,0]*e[:,1]-v[:,1]*e[:,0])/det;h=(v[:,0]*d[1]-v[:,1]*d[0])/det;hit=t[(t>=0)&(h>=-1e-5)&(h<=1.00001)];return float(max(hit,default=0))
def main():
 p=argparse.ArgumentParser();p.add_argument('archive',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args();z=zipfile.ZipFile(a.archive);pre='partof_BP3D_4.0_obj_99/'
 def mesh(k):return read_obj(z,pre+k+'.obj')
 def center(k):return mesh(k)[0].mean(0)
 ids=[['FJ3240','FJ3318','FJ3188'],['FJ3243','FJ3313','FJ3296','FJ3183'],['FJ3246','FJ3316','FJ3299','FJ3186'],['FJ3249','FJ3317','FJ3291','FJ3187'],['FJ3252','FJ3314','FJ3297','FJ3184']]
 o=center('FJ3257');mc2,mc3,mc5=[center(k)for k in ('FJ3243','FJ3246','FJ3252')];axis=unit(mc3-o);u=unit(mc5-mc2-axis*np.dot(mc5-mc2,axis));w=unit(np.cross(u,axis))
 if w[1]<0:w=-w
 v,f=mesh('FJ2810');local=(v-o)@np.stack([u,axis,w],axis=1);sel=np.all((local>[-110,-90,-110])&(local<[110,220,100]),axis=1);f=f[np.all(sel[f],axis=1)]
 mcp=np.mean([np.percentile((mesh(k[0])[0]-o)@axis,98)for k in ids[1:]],axis=0);capLength=float(np.ptp(mesh('FJ3257')[0]@axis));rows=[]
 for t in range(-30,86,5):
  ll=outer([q for q in cut(v,f,o+t*axis,axis,u,w)if area(q)>80 and np.max(abs(q[:,0]))<100 and np.max(abs(q[:,1]))<65])
  if not ll:continue
  q=max(ll,key=area);lo=q.min(0);hi=q.max(0);c=(lo+hi)/2;A,B=(hi-lo)/2;rr=[]
  for j in range(64):
   phi=2*np.pi*j/64;ell=1/np.sqrt((np.cos(phi)/A)**2+(np.sin(phi)/B)**2);rr.append(radial(q,c,phi)/ell)
  rows.append([float(t),float(c[0]),float(c[1]),float(A),float(B),len(ll),[round(x,6)for x in rr]])
 hb=2*min(rows,key=lambda q:abs(q[0]-70))[3];fingers=[]
 for d,row in enumerate(ids):
  digits=[]
  for j,k in enumerate(row[1:]):
   b,bf=mesh(k);bc=b.mean(0);up=np.linalg.svd(b-bc,full_matrices=False)[2][0];direction=center(row[j+1])-center(row[j])
   if np.dot(up,direction)<0:up=-up
   uu=unit(u-up*np.dot(u,up));ww=unit(np.cross(uu,up))
   if np.dot(ww,w)<0:ww=-ww
   localB=(b-bc)@up;lo,hi=np.quantile(localB,[.03,.97]);stats=[]
   for t in [.25,.5,.75]:
    origin=bc+up*(lo+(hi-lo)*t);ls=outer([q for q in cut(v,f,origin,up,uu,ww)if area(q)>30 and area(q)<1000 and np.max(abs(q))<50]);ss=[q for q in ls if inside(q,[0,0])]
    bb=cut(b,bf,origin,up,uu,ww)
    if not ss or not bb:stats.append(None);continue
    q=min(ss,key=area);x=max(bb,key=area);bound=np.r_[q.min(0),q.max(0)];bone=np.r_[x.min(0),x.max(0)];padding=[bone[0]-bound[0],bone[1]-bound[1],bound[2]-bone[2],bound[3]-bone[3]]
    if any(k<0 or k>16 for k in padding):stats.append(None);continue
    stats.append([round(float(k),5)for k in padding])
   digits.append(stats)
  fingers.append(digits)
 records={'source':'NBDC BodyParts3D v4.0 PART-OF 99% skin FJ2810 and registered left hand bone ids. CC BY 4.0; single male atlas. Numeric measurements only. Local coordinate ulnar/distal/dorsal, source capitate centroid origin. Palm breadth proxy measured y=70mm, not ANSUR protocol; digits are direct directional skin-minus-bone distances in individual bone planes. Missing shared-web sections not fabricated.','archiveSHA256':hashlib.sha256(a.archive.read_bytes()).hexdigest(),'skinCRC32':f'{z.getinfo(pre+"FJ2810.obj").CRC:08x}','sourceCapitateLengthMm':capLength,'sourceMcpPlaneMm':float(mcp),'sourcePalmBreadthMm':hb,'rows':rows,'digitPaddingMm':fingers,'mri':{'source':'Sgardelis & Giddins 2025 DOI 10.1177/17531934241286388 Table 1; clinical MRI 51M/27F','male':[24.2,.44,.49,.66],'female':[21.7,.37,.43,.58],'fields':['capitate mm','trapezium-muscle / capitate','trapezium-skin / capitate','hamate hook-skin / capitate']},'muscleVolumesMl':{'source':'Kerkhof et al. 2018 DOI 10.1111/joa.12877 Table 3, 60-year-old male single specimen MRI','thenarAPB_FPB':13.484,'opponensPollicis':4.292,'abductorDigitiMinimi':8.979,'firstDorsalInterosseous':7.854,'adductorPollicis':15.745,'lumbricals':4.1}}
 a.report.write_text(json.dumps(records,separators=(',',':'))+'\n');a.runtime.write_text('// Numeric registered BP3D CC BY 4.0 hand sections; source MRI measurement ratios.\nexport const HAND_SKIN_REFERENCE='+json.dumps({'capitateLengthMm':capLength,'mcpPlaneMm':float(mcp),'breadthMm':hb,'rows':rows,'digitPaddingMm':fingers,'mri':{'male':[24.2,.44,.49,.66],'female':[21.7,.37,.43,.58]},'muscleVolumesMl':[13.484,4.292,8.979,7.854,15.745,4.1]},separators=(',',':'))+' as const;\n')
 print('source MCP',mcp,'capitate',capLength,'palm width',hb,'sections',len(rows),'finger witnesses',fingers)
if __name__=='__main__':main()
