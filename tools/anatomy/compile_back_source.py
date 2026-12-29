#!/usr/bin/env python3
"""Compact source-measured back cortical intervals for runtime."""
import argparse,json
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args()
j=json.loads(a.source.read_text())
multi={'multifidus','iliocostalis lumborum','longissimus thoracis'}
parts=[];indices={}
for p in j['parts']:
 k=p['part'];indices[k]=len(parts);rows=[x['parts'][k]for x in j['rows']if k in x['parts']]
 tot=sum(x['areaMm2']for x in rows);valid=[x for x in rows if x['relativeAreaError']<=.15 and x['activeRays']>=2]
 loss=1-sum(x['areaMm2']for x in valid)/tot;rad=sum(sum(sum(a[1]**2-a[0]**2 for a in v)for v in x['rays'].values())for x in valid)
 keep=sum(sum(max((a[1]**2-a[0]**2 for a in v),default=0)for v in x['rays'].values())for x in valid)
 parts.append({**p,'multi':k in multi,'sourceRows':len(rows),'acceptedRows':len(valid),'sourceRejectedAreaFraction':loss,'sourceSecondaryOmittedFraction':0 if k in multi else 1-keep/max(.001,rad)})
out={'anchors':j['sourceBodyAnchors'],'anglesRad':[round(x,7)for x in j['anglesRad']],'parts':parts,'rows':[]}
for r in j['rows']:
 row={'sourceY':r['sourceY'],'sourceZ':r['sourceSpinalBodyCenterZ'],'parts':[]}
 for k,x in r['parts'].items():
  if x['relativeAreaError']>.15 or x['activeRays']<2:continue
  v=[]
  for i,b in x['rays'].items():
   if k not in multi:b=[max(b,key=lambda a:a[1]**2-a[0]**2)]
   v.append([int(i),[[round(a[0],4),round(a[1],4),a[2],None if a[3]is None else round(a[3],4)]for a in b]])
  row['parts'].append({'part':indices[k],'rays':v})
 if row['parts']:out['rows'].append(row)
types="""export type BackSourceInterval=[number,number,string|null,number|null];
export interface BackSourceAnchor {bone:string;sourceID:string;yMm:number;zMm:number;lateralWidthMm:number;apDepthMm:number;method:string;}
export interface BackSourcePart {group:string;part:string;sourceID:string;sourceVolumeMl:number;loY:number;hiY:number;multi:boolean;sourceRows:number;acceptedRows:number;sourceRejectedAreaFraction:number;sourceSecondaryOmittedFraction:number;}
export interface BackSourceRow {sourceY:number;sourceZ:number;parts:{part:number;rays:[number,BackSourceInterval[]][]}[];}
interface BackSource {anchors:BackSourceAnchor[];anglesRad:number[];parts:BackSourcePart[];rows:BackSourceRow[];}
"""
a.runtime.write_text('// Actual measured spine/rib-registered posterior tissue bands; source receipt back-muscle-cortical-sections.json.\n'+types+'export const BACK_MUSCLE_SOURCE:BackSource='+json.dumps(out,separators=(',',':'))+';\n')
