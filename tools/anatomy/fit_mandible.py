#!/usr/bin/env python3
"""Calibrate a rigid anatomical coordinate frame from published adult CT landmarks."""
import argparse
import csv
import hashlib
import json
from pathlib import Path

import numpy as np

PAIRS = {'coronion': ('Cod', 'Cog'), 'gonion': ('God', 'Gog'),
         'mentale': ('Mld', 'Mlg'), 'notch': ('Mnd', 'Mng')}
MID = {'gnathion': 'Gn', 'infradentale': 'Id', 'pogonion': 'Pg', 'symphysis': 'Mns'}
LANDMARKS = tuple(PAIRS) + tuple(MID)
SEXES = ('M', 'F')
MODELS = ('mean', 'proportional', 'linear_dims', 'linear_dims_age')


def unit(v):
    return v / np.linalg.norm(v)


def read(path):
    with path.open(encoding='latin1', newline='') as f:
        rows = list(csv.DictReader(f, delimiter=';'))
    ids = set()
    inputs, outputs, asymmetry = [], [], []
    for row in rows:
        assert row['X43'] not in ids
        ids.add(row['X43'])
        age, sex = int(row['age']), SEXES.index(row['labels'])
        assert 40 <= age <= 79
        raw = {n: np.array([float(row[f'{k}_{n}'].replace(',', '.')) for k in 'XYZ'])
               for n in ('Csd', 'Csg', *[n for pair in PAIRS.values() for n in pair], *MID.values())}
        o = (raw['Csd'] + raw['Csg']) / 2
        dx = raw['Csg'] - raw['Csd']
        ex = unit(dx)
        direction = o - (raw['God'] + raw['Gog']) / 2
        ey = unit(direction - ex * (direction @ ex))
        ez = np.cross(ex, ey)
        assert (raw['Pg'] - o) @ ez > 0  # no mirrored specimens in this edition
        frame = np.array([ex, ey, ez])
        pos = {n: frame @ (v-o) for n, v in raw.items()}
        out = []
        asym = []
        for d, g in PAIRS.values():
            a, b = pos[d]*[-1,1,1], pos[g]
            out.append((a+b)/2)
            asym.append(np.linalg.norm(a-b))
        for n in MID.values():
            out.append(pos[n]*[0,1,1])
            asym.append(abs(pos[n][0]))
        inputs.append([sex, np.linalg.norm(dx), 2*out[1][0], -out[1][1], out[5][2], age])
        outputs.append(np.array(out).flatten())
        asymmetry.append(asym)
    return np.array(inputs), np.array(outputs), np.array(asymmetry)


def fit(x,y,model):
    sex=x[:,0].astype(int)
    xc=np.array([x[sex==s,1:].mean(axis=0) for s in (0,1)])
    yc=np.array([y[sex==s].mean(axis=0) for s in (0,1)])
    centeredX=x[:,1:]-xc[sex]
    centeredY=y-yc[sex]
    slope=np.zeros((5,y.shape[1]))
    if model=='linear_dims':
        slope[:4]=np.linalg.lstsq(centeredX[:,:4],centeredY,rcond=None)[0]
    if model=='linear_dims_age':
        slope=np.linalg.lstsq(centeredX,centeredY,rcond=None)[0]
    return xc,yc,slope


def predict(x,model,params):
    xc,yc,slope=params
    sex=x[:,0].astype(int)
    if model=='proportional':
        out=yc[sex]*(x[:,1]/xc[sex,0])[:,None]
    else:
        out=yc[sex]+(x[:,1:]-xc[sex])@slope
    out[:,3]=x[:,2]/2 # directly controlled projected gonion half-span
    out[:,4]=-x[:,3] # ramus height in the jaw-local frame
    out[:,5]=0 # the Go midplane fixes the orientation
    out[:,17]=x[:,4] # projected infradentale depth
    return out


def main():
    p=argparse.ArgumentParser()
    p.add_argument('csv',type=Path)
    p.add_argument('report',type=Path)
    p.add_argument('runtime',type=Path)
    a=p.parse_args()
    x,y,asymmetry=read(a.csv)
    assert len(x)==160 and np.sum(x[:,0]==0)==80 and np.sum(x[:,0]==1)==80
    folds=np.zeros(len(x),dtype=int)
    # Interleave ages by sex. Unique CT subjects, no record duplicated across folds.
    for s in (0,1):
        subset=np.flatnonzero(x[:,0]==s)
        folds[subset[np.argsort(x[subset,5],kind='stable')]]=np.arange(len(subset))%10
    results={}
    for model in MODELS:
        pred=np.zeros_like(y)
        for k in range(10):
            mask=folds==k
            pred[mask]=predict(x[mask],model,fit(x[~mask],y[~mask],model))
        err=(y-pred).reshape(-1,len(LANDMARKS),3)
        e=np.linalg.norm(err,axis=2)
        results[model]={'euclideanRmseMm':float(np.sqrt(np.mean(e**2))),
                        'byLandmarkRmseMm':dict(zip(LANDMARKS,np.sqrt(np.mean(e**2,axis=0)).tolist()))}
    raw_best=min(MODELS,key=lambda m:results[m]['euclideanRmseMm'])
    # A tiny age improvement below the original CT slice thickness (0.6 mm) is
    # not evidence for coupling age to identity. Keep widths-only unless the gain
    # in held-out landmark RMSE exceeds that conservative resolution gate.
    if raw_best=='linear_dims_age' and results['linear_dims']['euclideanRmseMm']-results[raw_best]['euclideanRmseMm'] < .6:
        model=min(MODELS[:-1],key=lambda m:results[m]['euclideanRmseMm'])
    else:
        model=raw_best
    xc,yc,slope=fit(x,y,model)
    ranges={name:np.quantile(x[x[:,0]==s,1:5],[.05,.5,.95],axis=0).tolist()
            for s,name in enumerate(('male','female'))}
    result={'sourceSha256':hashlib.sha256(a.csv.read_bytes()).hexdigest(),'rows':len(x),
            'ageYears':[int(x[:,5].min()),int(x[:,5].max())],'landmarks':LANDMARKS,
            'widthPercentilesMm':ranges,'model':model,'rawCvWinner':raw_best,'inputCenters':xc.tolist(),
            'outputCenters':yc.tolist(),'slopes':slope.tolist(),'CV':results,
            'sideDifferenceRmseMm':dict(zip(LANDMARKS,np.sqrt(np.mean(asymmetry**2,axis=0)).tolist()))}
    a.report.write_text(json.dumps(result,indent=2)+'\n')
    compact={k:result[k] for k in ['ageYears','landmarks','widthPercentilesMm','model','inputCenters','outputCenters','slopes']}
    a.runtime.write_text('// Generated by tools/anatomy/fit_mandible.py; see MANDIBLE.md.\n'
                         +'export const MANDIBLE_FIT = '+json.dumps(compact,separators=(',',':'))+' as const;\n')
    print(model,results)


if __name__=='__main__':
    main()
