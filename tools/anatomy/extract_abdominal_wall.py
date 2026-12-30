#!/usr/bin/env python3
"""Numerical abdominal wall strips from independent source layers.
Only radial intervals, attachment/body references and source receipts.
"""
import argparse,json
from pathlib import Path
import numpy as np
from extract_trunk_muscles import obj,body_center,strip

def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('registration',type=Path);p.add_argument('output',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args()
 def get(id):return obj(a.source/f'FMA{id}.obj')
 hip,hipf=get(16587);fem,_=get(24475);high=fem[fem[:,1]>np.percentile(fem[:,1],94)]
 # Match v4 longitudinal registration's source proxy, not a named
 # manual H-point: 98th percentile axial femoral extent minus 15 mm.
 hipY=float(np.percentile(fem[:,1],98)-15);hipZ=float(high[:,2].mean())
 names=[('fifth lumbar vertebra',13076),('third lumbar vertebra',13074),('twelfth thoracic vertebra',10081),('sixth thoracic vertebra',9945),('first thoracic vertebra',9165),('seventh cervical vertebra',12525)]
 anchors=[['hip',hipY,hipZ]]+[[name,*body_center(*get(id))]for name,id in names]
 # Superior iliac cortex and anterior medial pubic support are
 # independent actual source supports. Avoid conflating iliac crest
 # reference with L5 when their relative heights differ by sex.
 crest=hip[hip[:,1]>=np.percentile(hip[:,1],98)]
 pub=hip[(hip[:,0]<25)&(hip[:,2]>np.percentile(hip[:,2],85))]
 rib,_=get(8202);skin=json.loads(a.registration.read_text())['longitudinal']
 refs={'sourceBodyAnchors':anchors,'sourceIliacCrestY':float(np.median(crest[:,1])),'sourceSuperiorPubicY':float(pub[:,1].max()),'sourcePelvisHalfBreadthMm':float(hip[:,0].max()),'sourcePelvisAPSpanMm':float(np.ptp(hip[:,2])),'sourceRib6LateralExtentMm':float(rib[:,0].max()),'sourceRib6APExtentMm':float(np.ptp(rib[:,2]))}
 out={}
 for name,id in [('External oblique',13337),('Internal oblique',13893),('Transversus abdominis',22345)]:
  v,f=get(id);rows=strip(v,f,anchors,skin);tri=v[f];vol=abs(np.einsum('ij,ij->i',tri[:,0],np.cross(tri[:,1],tri[:,2])).sum()/6000)
  out[name]={'sourceId':f'FMA{id}','sourceBoundsMm':[v.min(0).tolist(),v.max(0).tolist()],'sourceSignedMeshVolumeMl':float(vol),'rows':rows}
  print(name,len(rows),'area retention min/mean',min(q['retainedAngularAreaFraction'] for q in rows),np.mean([q['retainedAngularAreaFraction'] for q in rows]),'volume',vol)
 source=json.loads((a.source/'receipt.json').read_text());needed={f'FMA{i}'for i in [16587,24475,8202,13337,13893,22345,*[x[1]for x in names]]};source['entries']={k:v for k,v in source['entries'].items()if k in needed}
 result={'source':'BodyParts3D v3, The Database Center for Life Science CC BY 4.0, single adult male atlas','archiveReceipt':source,'reference':refs,'layers':out,'limitations':'Single donor; radial outermost contiguous interval, partial multilayer branches omitted; source mesh volume is donor-specific, not a population volume; no source polygon retained.'}
 a.output.write_text(json.dumps(result,indent=2)+'\n')
 data={'reference':refs,'layers':{k:[[q['sourceY'],*q['angleRangeRad'],q['radialInnerAndThicknessMm']]for q in v['rows']]for k,v in out.items()}}
 def trim(v):
  if isinstance(v,float):return float(f'{v:.8g}')
  if isinstance(v,list):return [trim(x)for x in v]
  if isinstance(v,dict):return {k:trim(x)for k,x in v.items()}
  return v
 a.runtime.write_text('// Measured abdominal wall sections; see docs/anatomy/abdominal-wall-reference.json.\nexport const ABDOMINAL_WALL_FIT='+json.dumps(trim(data),separators=(',',':'))+' as const;\n')
if __name__=='__main__':main()
