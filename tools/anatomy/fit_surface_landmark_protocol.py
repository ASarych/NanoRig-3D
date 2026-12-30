#!/usr/bin/env python3
"""Same-person ANSUR-1988 protocol bridge, not a modern body-shape model."""
import argparse,hashlib,io,json,zipfile
from pathlib import Path
import numpy as np,pandas as pd
INPUT=['CHEST_CIRC','WAIST_CIRC_NATURAL','BUTTOCK_CIRC','STATURE','WEIGHT','AGE-ANSUR88']
TARGET=['omphalionMinusNaturalMm','naturalHeightAboveOmphalionMm','underbustCircumferenceMm','bustpointBreadthMm','neckBustpointLengthMm','buttockPointBelowTrochanterMm']
def fit(X,Y,tx):
 m=X.mean(0);s=X.std(0,ddof=1);mu=Y.mean(0);a=(X-m)/s;beta=np.linalg.lstsq(a,Y-mu,rcond=None)[0];return mu+(tx-m)/s@beta,m,s,mu,beta
def main():
 p=argparse.ArgumentParser();p.add_argument('directory',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args();profiles={}
 for sex,file in [('male','men'),('female','women')]:
  source=a.directory/(file+'.zip');z=zipfile.ZipFile(source);d=pd.read_csv(io.BytesIO(z.read('ansur_'+file+'.txt')),sep='\t');d=d[d['AGE-ANSUR88']>=18]
  X=d[INPUT].to_numpy(float);X[:,4]/=10
  Y=np.c_[d['WAIST_CIRC-OMPHALION']-d['WAIST_CIRC_NATURAL'],d['WAIST_HT_NATURAL']-d['WAIST_HT-OMPHALION'],d['CHEST_CIRC-BELOW_BUST_'],d['BUSTPOINT_TO_BUSTPOINT_BRTH'],d['NECK_TO_BUSTPOINT_LNTH'],d['TROCHANTERION_HT']-d['BUTT_HT']].astype(float)
  good=np.isfinite(X).all(1)&np.isfinite(Y).all(1)&(X>0).all(1)&(Y[:,2:5]>0).all(1);X=X[good];Y=Y[good];months=d['MONTH_MEASURED-ANSUR88'].to_numpy()[good];models={}
  for mask in range(1,64):
   cols=[i for i in range(6)if mask&(1<<i)];x=X[:,cols];rows=np.zeros((len(X),2,len(TARGET)))
   for g in np.unique(months):
    train=months!=g;test=~train;rows[test,0,:]=Y[train].mean(0);rows[test,1,:]=fit(x[train],Y[train],x[test])[0]
   rms=np.sqrt(np.mean((rows-Y[:,None,:])**2,axis=0));_,m,s,mu,beta=fit(x,Y,x)
   use=rms[1]<rms[0]
   actual=np.where(use,rms[1],rms[0]);linear=beta.copy();linear[:,~use]=0
   models[str(mask)]={'cols':cols,'mean':m.tolist(),'sd':s.tolist(),'targetMean':mu.tolist(),'weights':linear.T.tolist(),'cvRMSE':actual.tolist(),'meanRMSE':rms[0].tolist(),'linearRMSE':rms[1].tolist(),'linearSelected':use.tolist()}
  q={'n':len(X),'sourceSHA256':hashlib.sha256(source.read_bytes()).hexdigest(),'months':int(len(np.unique(months))),'inputQuantiles':np.quantile(X,[0,.01,.05,.5,.95,.99,1],axis=0).T.tolist(),'targetQuantiles':np.quantile(Y,[0,.01,.05,.5,.95,.99,1],axis=0).T.tolist(),'models':models};profiles[sex]=q
  m=q['models']['7'];v=np.array([900,600,900]);pred=np.array(m['targetMean'])+np.array(m['weights'])@((v-np.array(m['mean']))/np.array(m['sd']));print(sex,'n',len(X),'target med',np.quantile(Y,.5,axis=0),'90/60/90',pred,'CV',m['cvRMSE'])
 obj={'source':'Gordon et al. 1989, 1988 Anthropometric Survey of U.S. Army Personnel, public DTIC source data converted by Matthew Reed UMTRI, https://mreed.umtri.umich.edu/mreed/downloads.html#legacy; mm, kg, years; all rows age>=18; no person rows exported. Source historical cohort; protocol differences transferred, not overall 1988 body size.','inputs':INPUT,'targets':TARGET,'profiles':profiles}
 a.report.write_text(json.dumps(obj,separators=(',',':'))+'\n')
 runtime={sex:{**{k:q[k]for k in ('n','inputQuantiles','targetQuantiles')},'models':{mask:{k:m[k]for k in ('cols','mean','sd','targetMean','weights','cvRMSE')}for mask,m in q['models'].items()}}for sex,q in profiles.items()}
 a.runtime.write_text('// Same-person ANSUR-1988 public source protocol bridge, not overall body morph regression.\nexport const SURFACE_PROTOCOL_FIT='+json.dumps(runtime,separators=(',',':'))+' as const;\n')
if __name__=='__main__':main()
