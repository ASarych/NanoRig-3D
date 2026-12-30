#!/usr/bin/env python3
"""Registered gross interdigital web depths; BC BY 4.0 BP3D source only.
Numeric section separation relative to each actual pair of MCP and
proximal phalangeal lengths, not an adult population joint pose.
"""
import argparse,json,hashlib,zipfile
from pathlib import Path
import numpy as np
from extract_cartilage_reference import read_obj
from extract_hand_skin_reference import unit,cut,outer
from extract_hip_skin_transition import area,inside

def main():
 p=argparse.ArgumentParser();p.add_argument('archive',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args();z=zipfile.ZipFile(a.archive);pre='partof_BP3D_4.0_obj_99/'
 def mesh(k):return read_obj(z,pre+k+'.obj')
 def center(k):return mesh(k)[0].mean(0)
 ids=[['FJ3243','FJ3313'],['FJ3246','FJ3316'],['FJ3249','FJ3317'],['FJ3252','FJ3314']]
 o=center('FJ3257');mc2,mc3,mc5=[center(k)for k in ('FJ3243','FJ3246','FJ3252')];axis=unit(mc3-o);u=unit(mc5-mc2-axis*np.dot(mc5-mc2,axis));w=unit(np.cross(u,axis))
 if w[1]<0:w=-w
 v,f=mesh('FJ2810');local=(v-o)@np.stack([u,axis,w],axis=1);sel=np.all((local>[-110,-90,-110])&(local<[110,220,100]),axis=1);f=f[np.all(sel[f],axis=1)]
 mcp=np.array([np.percentile((mesh(k[0])[0]-o)@axis,98)for k in ids]);prox=np.array([np.ptp((mesh(k[1])[0]-o)@axis)for k in ids])
 # Visible loop counts from exact source sections determine successive
 # splits: little/ring, ring/middle, middle/index. Thumb is already free
 # in this axial band; no inferred population angle.
 levels=[]
 for t in range(65,103):
  ll=outer([q for q in cut(v,f,o+t*axis,axis,u,w)if area(q)>20 and np.max(abs(q[:,0]))<100 and np.max(abs(q[:,1]))<65])
  # Thumb center is the most radial distinct component. For t<=97 it
  # remains a separate bounded component, hence subtract exactly one.
  if t<=96:levels.append([t,max(0,len(ll)-1)])
 splits=[]
 for pair,num in [(2,2),(1,3),(0,4)]:
  ys=[t for t,n in levels if n>=num];y=min(ys);m=(mcp[pair]+mcp[pair+1])/2;L=(prox[pair]+prox[pair+1])/2
  splits.append({'pair':pair+1,'sourceSplitPlaneMm':y,'sourceMeanMCPMm':float(m),'sourceMeanProximalProjectedLengthMm':float(L),'ratio':float((y-m)/L)})
 out={'source':'NBDC BodyParts3D v4.0 PART-OF 99%, skin FJ2810 and 4 named metacarpal/proximal phalangeal pairs; CC BY 4.0 single male hand in donor pose; first separated section precision ±1 mm, not directly measured clinical web index.',
      'archiveSHA256':hashlib.sha256(a.archive.read_bytes()).hexdigest(),'mcpPlanesMm':mcp.tolist(),'proximalProjectedLengthsMm':prox.tolist(),'sectionComponents':levels,'webSplits':sorted(splits,key=lambda q:q['pair'])}
 a.report.write_text(json.dumps(out,indent=2)+'\n');a.runtime.write_text('// Numeric measured gross BP3D interdigital sections.\nexport const HAND_WEB='+json.dumps(out,separators=(',',':'))+' as const;\n')
 print(out['webSplits'])
if __name__=='__main__':main()
