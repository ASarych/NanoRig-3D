#!/usr/bin/env python3
"""Compile only numeric anatomy source profiles for browser/Node runtime."""
import argparse,json
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('skin',type=Path);p.add_argument('cartilage',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
s=json.loads(a.skin.read_text());c=json.loads(a.cartilage.read_text())
def trim(v):
 if isinstance(v,float):return float(f'{v:.8g}')
 if isinstance(v,list):return [trim(x)for x in v]
 if isinstance(v,dict):return {k:trim(x)for k,x in v.items()}
 return v
skin={'anchors':s['sourceAnchors'],'rows':[[r['sourceY'],r['centerZ'],r['skinRadii'],r['corticalRadii']] for r in s['rows']]}
cart={k:{'y':v['sourceYRange'],'z':v['sourceZRange'],'rows':[[r['sourceY'],*r['sourceZRange'],r['centerX']]for r in v['rows']]}for k,v in c['targets'].items()}
a.output.write_text('// Numeric BodyParts3D v4 CC BY 4.0 source profiles: docs/anatomy/head-{skin,cartilage}-source.json.\nexport const HEAD_SKIN_SOURCE='+json.dumps(trim(skin),separators=(',',':'))+' as const;\nexport const HEAD_CARTILAGE_SOURCE='+json.dumps(trim(cart),separators=(',',':'))+' as const;\n')
