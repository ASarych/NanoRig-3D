"""Fit external hand/foot dimensions vs observed adult stature, no raw data committed.
Usage: python tools/anatomy/fit_distal_anthropometry.py male.csv female.csv --out docs/anatomy/distal-anthropometry.json
Requires numpy and pandas. Holdout is entire collection installation.
"""
import argparse, hashlib, json
from pathlib import Path
import numpy as np
import pandas as pd

TARGETS = ('handlength','handbreadth','palmlength','handcircumference','wristcircumference','footlength','footbreadthhorizontal',
           'balloffootlength','heelbreadth','bimalleolarbreadth')
p=argparse.ArgumentParser()
p.add_argument('male',type=Path);p.add_argument('female',type=Path);p.add_argument('--out',type=Path,required=True);p.add_argument('--ts-out',type=Path)
a=p.parse_args()
out={'source':'2012 Anthropometric Survey of U.S. Army Personnel (ANSUR II)',
     'official_release':'https://www.army.mil/article/188601/for_good_measure_natick_releases_raw_data_from_army_wide_anthropometric_survey',
     'units':'mm; external anthropometric landmarks, not skeletal lengths',
     'fit':'sex-specific mean, proportional through origin, centered linear; whole installation holdout',
     'profiles':{}}
for sex,path in [('male',a.male),('female',a.female)]:
    d=pd.read_csv(path,encoding='latin-1')
    x=d.stature.to_numpy(float);xc=x.mean()
    q={'records':len(d),'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
       'sites':int(d.Installation.nunique()),'statureMeanMm':xc,'statureRangeMm':np.percentile(x,[1,99]).tolist(),'targets':{}}
    for col in TARGETS:
        y=d[col].to_numpy(float);pred=np.zeros((3,len(y)))
        for site in d.Installation.unique():
            t=d.Installation!=site;v=~t
            pred[0,v]=y[t].mean()
            pred[1,v]=x[v]*(x[t]@y[t])/(x[t]@x[t])
            pred[2,v]=np.c_[np.ones(v.sum()),x[v]-x[t].mean()]@np.linalg.lstsq(np.c_[np.ones(t.sum()),x[t]-x[t].mean()],y[t],rcond=None)[0]
        coef=np.linalg.lstsq(np.c_[np.ones(len(x)),x-xc],y,rcond=None)[0]
        rmse=np.sqrt(np.mean((pred-y)**2,axis=1))
        q['targets'][col]={'meanMm':coef[0],'slope':coef[1],'rangeMm':np.percentile(y,[1,99]).tolist(),
                           'holdoutRmseMm':dict(zip(('mean','proportional','linear'),rmse.tolist()))}
    out['profiles'][sex]=q
a.out.write_text(json.dumps(out,indent=2)+'\n')

if a.ts_out:
    values={s:{'heightMean':q['statureMeanMm'],'heightRange':q['statureRangeMm'],
               'values':{k:[v['meanMm'],v['slope'],*v['rangeMm']] for k,v in q['targets'].items()}}
            for s,q in out['profiles'].items()}
    a.ts_out.write_text('// Generated numeric fits; see docs/anatomy/distal-anthropometry.json.\nexport const DISTAL_FIT='+json.dumps(values,separators=(',',':'))+' as const;\n')
