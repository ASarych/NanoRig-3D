#!/usr/bin/env python3
"""Fit only aggregate coefficients from paired CDC NHANES 2017–2018 public DXA.
Complete adults 20–59; leave an entire masked design stratum out of each fold.
No participant rows or identifiers emitted. See source codebooks in report.
"""
import argparse, hashlib, json
from pathlib import Path
import numpy as np
import pandas as pd

COLS=['BMI','hipToStature','ageYears','statureCm']
TARGETS=['bodyFatPercent','appendicularLeanMassIndex','armFatPercent','legFatPercent','trunkFatPercent','gynoidFatPercent','armLeanMassIndex','legLeanMassIndex']
QUANTILES=[.01,.05,.16,.50,.84,.95,.99]

def weighted_q(v,w,q):
    k=np.argsort(v); vv=v[k];ww=w[k];p=(np.cumsum(ww)-ww/2)/ww.sum()
    return np.interp(q,p,vv)

def model(x,y,w,quad):
    mu=np.average(x,axis=0,weights=w);sd=np.sqrt(np.average((x-mu)**2,axis=0,weights=w))
    def basis(x):
        z=(x-mu)/sd
        return np.c_[np.ones(len(z)),z,z[:,0]**2] if quad else np.c_[np.ones(len(z)),z]
    coeff=np.linalg.lstsq(basis(x)*np.sqrt(w)[:,None], y*np.sqrt(w)[:,None],rcond=None)[0]
    return mu,sd,coeff,lambda x:basis(x)@coeff

def main():
    p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args()
    files={n:a.source/(n+'_J.xpt') for n in ['DEMO','BMX','DXX','DXXAG']}
    frames={n:pd.read_sas(f,format='xport') for n,f in files.items()}
    x=frames['DEMO'].merge(frames['BMX'],on='SEQN').merge(frames['DXX'],on='SEQN').merge(frames['DXXAG'],on='SEQN')
    required=['DXDTOPF','DXDTRPF','DXDLAPF','DXDRAPF','DXDLLPF','DXDRLPF','DXXGPFAT','BMXHT','BMXWT','BMXHIP','DXDLALE','DXDRALE','DXDLLLE','DXDRLLE','WTMEC2YR','SDMVSTRA']
    x=x.query('20<=RIDAGEYR<=59 and DXAEXSTS==1 and DXXAGST==1').dropna(subset=required).copy()
    x=x[(x.WTMEC2YR>1)&(x.BMXHT>0)&(x.BMXWT>0)&(x.BMXHIP>0)]
    x['BMI']=x.BMXWT/(x.BMXHT/100)**2;x['hipToStature']=x.BMXHIP/x.BMXHT;x['ageYears']=x.RIDAGEYR;x['statureCm']=x.BMXHT
    x['bodyFatPercent']=x.DXDTOPF;x['appendicularLeanMassIndex']=(x.DXDLALE+x.DXDRALE+x.DXDLLLE+x.DXDRLLE)/1000/(x.BMXHT/100)**2
    x['armFatPercent']=(x.DXXLAFAT+x.DXXRAFAT)/(x.DXDLATOT+x.DXDRATOT)*100
    x['legFatPercent']=(x.DXXLLFAT+x.DXXRLFAT)/(x.DXDLLTOT+x.DXDRLTOT)*100
    x['trunkFatPercent']=x.DXDTRPF;x['gynoidFatPercent']=x.DXXGPFAT
    x['armLeanMassIndex']=(x.DXDLALE+x.DXDRALE)/1000/(x.BMXHT/100)**2
    x['legLeanMassIndex']=(x.DXDLLLE+x.DXDRLLE)/1000/(x.BMXHT/100)**2
    x=x.replace([np.inf,-np.inf],np.nan).dropna(subset=COLS+TARGETS)
    data={}
    for sex,g in x.groupby('RIAGENDR'):
        name='male' if sex==1 else 'female';X=g[COLS].to_numpy();Y=g[TARGETS].to_numpy();W=g.WTMEC2YR.to_numpy();G=g.SDMVSTRA.to_numpy()
        predictions=[np.zeros_like(Y) for _ in range(2)];baseline=np.zeros_like(Y)
        for group in sorted(set(G)):
            tr=G!=group;te=~tr;baseline[te]=np.average(Y[tr],axis=0,weights=W[tr])
            for i in range(2):predictions[i][te]=model(X[tr],Y[tr],W[tr],i==1)[3](X[te])
        error=lambda pred:np.sqrt(np.average((Y-pred)**2,axis=0,weights=W))
        e=[error(q) for q in predictions];baseError=error(baseline);fits=[model(X,Y,W,i==1) for i in range(2)]
        # Prefer a linear model unless BMI^2 improves the held-out RMSE by >2%.
        terms=[int(e[1][k]<e[0][k]*.98) for k in range(len(TARGETS))]
        rows=[]
        for k,which in enumerate(terms):
            coef=fits[which][2][:,k];rows.append({'quadraticBMI':bool(which),'coef':coef.tolist(),'heldOutRMSE':float(e[which][k]),'linearRMSE':float(e[0][k]),'quadraticRMSE':float(e[1][k]),'holdoutMeanRMSE':float(baseError[k])})
        norms=[]
        for lo,hi in [(20,39),(40,59)]:
            v=g[(g.BMI>=18.5)&(g.BMI<25)&(g.ageYears>=lo)&(g.ageYears<=hi)]
            ww=v.WTMEC2YR.to_numpy();norms.append({'ageMidpoint':(lo+hi)/2,'n':len(v),'q16_50_84':[weighted_q(v[k].to_numpy(),ww,[.16,.5,.84]).tolist()for k in TARGETS]})
        data[name]={'n':len(g),'strata':len(set(G)),'predictorMean':fits[0][0].tolist(),'predictorSD':fits[0][1].tolist(),
                    'predictorQuantiles':[weighted_q(X[:,k],W,QUANTILES).tolist()for k in range(len(COLS))],
                    'targetQuantiles':[weighted_q(Y[:,k],W,QUANTILES).tolist()for k in range(len(TARGETS))],
                    'models':rows,'normalBMIReference':norms}
        print(name,len(g),'strata',len(set(G)),'RMSE',[round(q['heldOutRMSE'],3)for q in rows])
    report={'source':'CDC/NCHS NHANES 2017-2018 publicly released US government data; 20–59 y complete DXA examinations; whole masked strata held out; MEC sample weighted complete case regression, not adjusted for DXA nonresponse and not nationally representative prevalence.',
            'codebooks':{n:'https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/'+n+'_J.htm' for n in files},
            'sha256':{k:hashlib.sha256(f.read_bytes()).hexdigest()for k,f in files.items()},
            'predictors':COLS,'targets':TARGETS,'boundsQuantiles':QUANTILES,
            'definitions':'BMI from measured kg/m^2; hip circumference/stature same-person. Exclude NHANES waist because it is iliac landmark, not historical natural or ANSUR omphalion. ALMI and regional arm/leg lean indices excluding BMC; arms and legs combined regional fat divided by total mass, trunk and gynoid DXA fractions. Regional fat is not exclusively subcutaneous; gynoid region is not buttock-only.',
            'sex':data}
    a.report.write_text(json.dumps(report,indent=2)+'\n')
    a.runtime.write_text('// CDC public NHANES 2017–2018 aggregate DXA fit; see body-composition-fit.json.\nexport const DXA_COMPOSITION='+json.dumps(data,separators=(',',':'))+' as const;\n')
if __name__=='__main__':main()
