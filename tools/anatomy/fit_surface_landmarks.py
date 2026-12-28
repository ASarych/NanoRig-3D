#!/usr/bin/env python3
"""ANSUR II external anatomical landmark differences, hold out whole installations."""
import argparse,csv,json,hashlib
from pathlib import Path
import numpy as np

def fit(path):
 with path.open(encoding='latin1',newline='') as f:d=list(csv.DictReader(f))
 x=np.array([[float(r[k]) for k in ('stature','hipbreadth')] for r in d]);site=np.array([r['Installation'] for r in d]);xc=x.mean(0)
 data={
  'crotchBelowTrochanter':np.array([float(r['trochanterionheight'])-float(r['crotchheight']) for r in d]),
  'waistAboveTrochanter':np.array([float(r['waistheightomphalion'])-float(r['trochanterionheight']) for r in d]),
  'chestAboveTrochanter':np.array([float(r['chestheight'])-float(r['trochanterionheight']) for r in d]),
  'frontCrotchArc':np.array([float(r['crotchlengthomphalion'])-float(r['crotchlengthposterioromphalion']) for r in d]),
  'backCrotchArc':np.array([float(r['crotchlengthposterioromphalion']) for r in d]),
 }
 out={};cols=[[],[0],[1],[0,1]];names=['mean','stature','hipbreadth','both']
 def solve(x,y,which):
  return np.linalg.lstsq(np.c_[np.ones(len(x)),x[:,which]],y,rcond=None)[0]
 for key,y in data.items():
  pred=np.zeros((4,len(y)))
  for g in set(site):
   va=site==g;tr=~va;center=x[tr].mean(0)
   for j,c in enumerate(cols):pred[j,va]=np.c_[np.ones(va.sum()),(x[va]-center)[:,c]]@solve(x[tr]-center,y[tr],c)
  errors=np.sqrt(np.mean((pred-y)**2,axis=1));j=int(np.argmin(errors));c=cols[j];b=solve(x-xc,y,c);co=[0.,0.]
  for i,k in enumerate(c):co[k]=float(b[i+1])
  out[key]={'mean':float(b[0]),'coefficients':co,'model':names[j],'wholeInstallationRMSE':dict(zip(names,errors.tolist())), 'residual05_95':np.quantile(y-pred[j],[.05,.95]).tolist(),'observed01_99':np.quantile(y,[.01,.99]).tolist()}
 return {'subjects':len(d),'installations':len(set(site)),'sourceSHA256':hashlib.sha256(path.read_bytes()).hexdigest(),'predictorMean':xc.tolist(),'predictorRange01_99':np.quantile(x,[.01,.99],axis=0).T.tolist(),'targets':out}

def main():
 p=argparse.ArgumentParser();p.add_argument('male',type=Path);p.add_argument('female',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
 a.output.write_text(json.dumps({'source':'ANSUR II 2012 adult military anthropometry; physical measurement protocol', 'male':fit(a.male),'female':fit(a.female)},indent=2)+'\n')
if __name__=='__main__':main()
