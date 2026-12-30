#!/usr/bin/env python3
"""Compile compact aggregate numeric inputs for runtime body anatomy."""
import argparse,json
from pathlib import Path
def main():
 p=argparse.ArgumentParser();p.add_argument('receiptDir',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
 d=a.receiptDir
 r=json.loads((d/'riem-fit.json').read_text());u=json.loads((d/'um-profiles.json').read_text());f=json.loads((d/'muscle-source-fit.json').read_text())
 def rnd(x):
  if isinstance(x,float):return round(x,6)
  if isinstance(x,list):return [rnd(y) for y in x]
  if isinstance(x,dict):return {k:rnd(v) for k,v in x.items()}
  return x
 data={
  'MUSCLE_BONE_REFERENCE':{k:v['inferredBoneMeanMl'] for k,v in r['boneReferences'].items()},
  'MUSCLE_VOLUME_FIT':{m['name']:[m['bone'],m['sexMean'],m['sexSD'],m['slope'],m['intercept'],m['r2Bone'],m['equationAccepted']] for m in r['muscles']},
  'LOWER_SHAPE_FIT':{'femurMm':u['femurFrameLengthMm'],'tibiaMm':u['tibiaFrameLengthMm'],
     'muscles':{k:[v['frame'],v['sourceVolumeCm3'],v['sourceAxialLengthMm'],v['stations']] for k,v in u['targets'].items()}},
  'LOWER_DTI_FIT':{'limbRange':f['dti']['limbLengthRangeMm'],'limbSexMean':f['dti']['limbLengthSexMeanMm'],'muscles':
     {k:[v['volumeCm3']['model'],v['volumeCm3']['mean'],v['volumeCm3']['sexMeans'],v['volumeCm3']['sexAllometric'],
          v['bellyLengthMm']['model'],v['bellyLengthMm']['mean'],v['bellyLengthMm']['sexMeans'],v['bellyLengthMm']['sexAllometric']] for k,v in f['dti']['targets'].items()}},
  'BODY_EXTERNAL_FIT':{s:{'heightMean':v['heightMean'],'heightRange':v['heightRange'],'targets':
     {k:[x['model'],x['center'],x['slope'],x['proportional'],x['residual'],x['range']] for k,x in v['targets'].items()}} for s,v in f['external'].items()}}
 # Preserve tiny allometric coefficients (mm^3 denominator); use 12
 # decimal digits instead of rounding them to zero.
 def precision(x):
  if isinstance(x,float):return float(f'{x:.12g}')
  if isinstance(x,list):return [precision(y) for y in x]
  if isinstance(x,dict):return {k:precision(v) for k,v in x.items()}
  return x
 a.output.write_text('// Generated from numerical source receipts; see docs/anatomy/SOFT_TISSUE.md.\n'+
  ''.join('export const '+k+'='+json.dumps(precision(v),separators=(',',':'))+' as const;\n' for k,v in data.items()))
if __name__=='__main__':main()
