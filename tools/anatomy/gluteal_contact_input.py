"""Extract actual emitted gluteal-contact geometry from preview JSON/gzip."""
import gzip,json,sys
for path in sys.argv[1:]:
 with gzip.open(path,'rt') as f:j=json.load(f)
 report={q['id']:q for q in j['diagnostics']['gluteal']};out=[]
 for o in j['objects']:
  if o['layer'] not in ['bone','muscle']:continue
  q=report.get(o['id']);o.update(kind='bone' if o['layer']=='bone' else 'gluteal' if q else 'neighbor',volumeMl=q['volumeMl'] if q else 0,reference=q['reference'] if q else {},boneIds=[q['origin']['bone'],q['insertion']['bone']] if q else [])
  out.append(o)
 print(json.dumps({'sexProfile':j['sexProfile'],'objects':out}),flush=True)
