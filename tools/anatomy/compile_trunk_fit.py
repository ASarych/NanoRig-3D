#!/usr/bin/env python3
"""Compile numeric runtime sections without copying atlas polygons."""
from pathlib import Path
import json,argparse
p=argparse.ArgumentParser();p.add_argument('receipt',type=Path);p.add_argument('output',type=Path);args=p.parse_args()
j=json.loads(args.receipt.read_text());data={}
for key in ['Rectus abdominis','Supraspinatus','Infraspinatus','Teres minor']:
 q=j['targets'][key];rows=q['sections'];valid=[i for i,x in enumerate(rows) if 'areaMm2'in x]
 out=[]
 for i,r in enumerate(rows):
  if 'areaMm2'not in r:
   lo=max([k for k in valid if k<i],default=valid[0]);hi=min([k for k in valid if k>i],default=valid[-1]);a=rows[lo];b=rows[hi];t=0 if hi==lo else (r['fraction']-a['fraction'])/(b['fraction']-a['fraction'])
   mix=lambda x,y:x+(y-x)*t
   r={'fraction':r['fraction'],'centerMm':[mix(a['centerMm'][k],b['centerMm'][k]) for k in range(2)],'areaMm2':mix(a['areaMm2'],b['areaMm2']),'aspect':mix(a['aspect'],b['aspect']),'outlineFactor':[mix(x,y) for x,y in zip(a['outlineFactor'],b['outlineFactor'])]}
  out.append([r['fraction'],*r['centerMm'],r['aspect'],r['areaMm2'],r['outlineFactor']])
 data[key]=[q['sourceLengthMm'],q['referenceAxis'],out]
sheets={}
for key in ['Latissimus dorsi','Serratus anterior']:
 m=j['targets'][key];ss=m['sheet'];sheets[key]={'sourceBodyAnchors':ss['sourceBodyAnchors'],'sourceOriginY':m['sourceOriginMm'][1],'sourceInsertionY':m['sourceInsertionMm'][1],
   'sourceRib6LateralExtentMm':ss['sourceRib6LateralExtentMm'],'sourceRib6APExtentMm':ss['sourceRib6APExtentMm'],'rows':[[r['sourceY'],*r['angleRangeRad'],r['radialInnerAndThicknessMm']]for r in ss['rows']]}
source_cuff=[j['targets'][k]['sourceSignedMeshVolumeMl']for k in ['Infraspinatus','Teres minor']];cuff=[x/sum(source_cuff)for x in source_cuff]
def trim(v):
 if isinstance(v,float):return float(f'{v:.9g}')
 if isinstance(v,list):return [trim(x)for x in v]
 if isinstance(v,dict):return {k:trim(x)for k,x in v.items()}
 return v
args.output.write_text('// Numeric BodyParts3D v3 attachment/section source; see docs/anatomy/trunk-muscle-sections.json.\nexport const TRUNK_MUSCLE_FIT='+json.dumps(trim(data),separators=(',',':'))+' as const;\nexport const TRUNK_SHEET_FIT='+json.dumps(trim(sheets),separators=(',',':'))+' as const;\nexport const CUFF_SOURCE_VOLUME_SPLIT='+json.dumps(trim(cuff),separators=(',',':'))+' as const;\n')
