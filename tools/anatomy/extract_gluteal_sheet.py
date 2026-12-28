#!/usr/bin/env python3
"""Independent measured posterior/lateral muscular sections, registered
to source pelvis and femur, not a stretched donor mesh."""
import argparse,json
from pathlib import Path
import numpy as np
from extract_trunk_muscles import obj,body_center,interp
from extract_muscle_sections import oriented_segments

def strip(v,f,center):
 angles=np.linspace(-np.pi/2,np.pi/2,129);tri=v[f][:,:,[1,0,2]];lo,hi=np.quantile(v[:,1],[.01,.99]);out=[]
 for y in np.linspace(lo,hi,26):
  cz=center(y);seg=oriented_segments(tri,y);seg[:,:,1]-=cz;a,b=seg[:,0],seg[:,1];e=b-a;vals=[]
  for ang in angles:
   u=np.array([np.cos(ang),np.sin(ang)]);det=u[0]*e[:,1]-u[1]*e[:,0];good=abs(det)>1e-9
   E=e[good];A=a[good];den=det[good];t=(A[:,0]*E[:,1]-A[:,1]*E[:,0])/den;h=(A[:,0]*u[1]-A[:,1]*u[0])/den
   hit=np.unique(np.round(t[(t>=0)&(h>=0)&(h<=1)],5));hit.sort()
   vals.append((float(hit[-2]),float(hit[-1]),len(hit))if len(hit)>=2 and hit[-1]-hit[-2]>.05 else None)
  runs=[];run=[]
  for i,val in enumerate(vals):
   if val is not None:run.append(i)
   elif run:runs.append(run);run=[]
  if run:runs.append(run)
  if not runs:continue
  weight=lambda run:sum(vals[i][1]**2-vals[i][0]**2 for i in run)
  good=max(runs,key=weight)
  if len(good)<3:continue
  uu=np.linspace(good[0],good[-1],25);radii=[[float(np.interp(q,good,[vals[i][0]for i in good])),float(np.interp(q,good,[vals[i][1]-vals[i][0]for i in good]))]for q in uu]
  out.append({'sourceY':float(y),'sourceCenterZ':float(cz),'angleRangeRad':[float(angles[good[0]]),float(angles[good[-1]])],'radialInnerAndThicknessMm':radii,'retainedAngularAreaFraction':weight(good)/sum(map(weight,runs)),'multiIntersectionRays':sum(vals[i][2]>2 for i in good)})
 return out
def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('receipt',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args()
 get=lambda id:obj(a.source/f'FMA{id}.obj')
 hip,_=get(16587);fem,ff=get(24475);l5=body_center(*get(13076))
 head=fem[fem[:,1]>=np.percentile(fem[:,1],94)];hipY=float(np.percentile(fem[:,1],98)-15);hipZ=float(head[:,2].mean());hipX=float(head[:,0].mean())
 crest=float(np.median(hip[hip[:,1]>=np.percentile(hip[:,1],98),1]));kneeY=float(np.percentile(fem[:,1],2)+20)
 # Use actual source femoral AP sections, not a fixed hip center for
 # the inferior gluteal insertion region.
 stations=[]
 for y in np.linspace(kneeY,hipY,33):
  seg=oriented_segments(fem[ff][:,:,[1,0,2]],y)
  if len(seg):stations.append([float(y),float((seg[:,:,1].max()+seg[:,:,1].min())/2)])
 stations.append([hipY,hipZ]);stations.sort()
 def center(y):
  if y<=hipY:return interp(y,[q[0]for q in stations],[q[1]for q in stations])
  return interp(y,[hipY,l5[0]],[hipZ,l5[1]])
 refs={'sourceHipY':hipY,'sourceHipZ':hipZ,'sourceHipX':hipX,'sourceIliacCrestY':crest,'sourceKneeYProxy':kneeY,'sourcePelvisHalfBreadthMm':float(hip[:,0].max()),'sourcePelvisAPSpanMm':float(np.ptp(hip[:,2])),'sourceFemoralAPStations':stations,'sourceL5BodyYZ':list(l5)}
 out={}
 for name,id in [('Gluteus medius',22331),('Gluteus maximus',22329)]:
  v,f=get(id);rows=strip(v,f,center);tri=v[f];vol=abs(np.einsum('ij,ij->i',tri[:,0],np.cross(tri[:,1],tri[:,2])).sum()/6000)
  out[name]={'sourceId':f'FMA{id}','sourceBoundsMm':[v.min(0).tolist(),v.max(0).tolist()],'sourceSignedMeshVolumeMl':float(vol),'rows':rows}
  print(name,len(rows),min(q['retainedAngularAreaFraction']for q in rows),np.mean([q['retainedAngularAreaFraction']for q in rows]),vol)
 source=json.loads((a.source/'receipt.json').read_text());wanted={f'FMA{i}'for i in [16587,24475,13076,22329,22331]};source['entries']={k:v for k,v in source['entries'].items()if k in wanted}
 a.receipt.write_text(json.dumps({'source':'BodyParts3D v3 CC BY 4.0 The Database Center for Life Science, single adult male atlas', 'archiveReceipt':source,'reference':refs,'muscles':out,'limitations':'Outermost contiguous angular interval; 1–99% axial range; donor volume not population target. The hip/femur source anchors are numerical proxies, not independently hand-marked entheses.'},indent=2)+'\n')
 runtime={'reference':refs,'muscles':{k:[[q['sourceY'],*q['angleRangeRad'],q['radialInnerAndThicknessMm']]for q in v['rows']]for k,v in out.items()}}
 def trim(v):
  if isinstance(v,float):return float(f'{v:.8g}')
  if isinstance(v,list):return [trim(x)for x in v]
  if isinstance(v,dict):return {k:trim(x)for k,x in v.items()}
  return v
 a.runtime.write_text('// Numeric source gluteal posterior/lateral sections; see docs/anatomy/gluteal-sheet-reference.json.\nexport const GLUTEAL_SHEET_FIT='+json.dumps(trim(runtime),separators=(',',':'))+' as const;\n')
if __name__=='__main__':main()
