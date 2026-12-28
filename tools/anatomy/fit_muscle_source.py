#!/usr/bin/env python3
"""Derive compact morphology coefficients from source tables and ANSUR II.
Input records are never copied into the runtime. Ten DTI subjects held out whole.
"""
import argparse,csv,hashlib,json,zipfile,xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
NS={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
SEX=np.array([0,0,0,1,1,1,1,1,0,0])
LIMB=np.array([856,803,847,784,800,780,768,726,890,884],float)
REGIONS=('chestbreadth','chestdepth','chestcircumference','waistbreadth','waistdepth','waistcircumference',
'hipbreadth','buttockdepth','buttockcircumference','bicepscircumferenceflexed','forearmcircumferenceflexed',
'thighcircumference','lowerthighcircumference','calfcircumference','anklecircumference','wristcircumference','neckcircumference')
def rows(path):
 t=ET.fromstring(zipfile.ZipFile(path).read('word/document.xml')).find('.//w:tbl',NS)
 return [[''.join(p.text or '' for p in c.findall('.//w:t',NS)) for c in row.findall('w:tc',NS)] for row in t.findall('w:tr',NS)]
def fit_dti(paths):
 records=[]
 for f in paths:
  d=rows(f);v=d[0].index('Muscle Volume (cm3)');l=d[0].index('Belly Length (mm)')
  records.append([[r[0],float(r[v]),float(r[l])] for r in d[1:21]])
 assert len(records)==10 and all([r[0] for r in d]==[r[0] for r in records[0]] for d in records)
 a=np.array([[[r[1],r[2]] for r in d] for d in records]);names=[r[0] for r in records[0]]
 out={}
 for i,name in enumerate(names):
  q={}
  for k,metric in enumerate(('volumeCm3','bellyLengthMm')):
   y=a[:,i,k];power=3 if k==0 else 1
   errors={}
   for model in ('mean','sexmean','sexallometric'):
    residual=[]
    for j in range(10):
     t=np.arange(10)!=j;u=t&(SEX==SEX[j])
     if model=='mean':p=y[t].mean()
     elif model=='sexmean':p=y[u].mean()
     else:p=(y[u]/LIMB[u]**power).mean()*LIMB[j]**power
     residual.append(y[j]-p)
    errors[model]=float(np.sqrt(np.mean(np.square(residual))))
   model=min(errors,key=errors.get)
   q[metric]={'model':model,'mean':float(y.mean()),'sexMeans':[float(y[SEX==s].mean()) for s in (0,1)],
    'sexAllometric':[float(np.mean(y[SEX==s]/LIMB[SEX==s]**power)) for s in (0,1)],'power':power,
    'observedRange':np.quantile(y,[.05,.95]).tolist(),'LOSO_RMSE':errors}
  out[name]=q
 totals=a[:,:,0].sum(axis=1)
 return {'subjectCount':10,'sexCounts':[5,5],'inputSha256':[hashlib.sha256(f.read_bytes()).hexdigest() for f in paths],
  'limbLengthRangeMm':[float(LIMB.min()),float(LIMB.max())],'limbLengthSexMeanMm':[float(LIMB[SEX==s].mean()) for s in (0,1)],
  'totalMuscleVolumeSexRangeCm3':[np.quantile(totals[SEX==s],[.1,.5,.9]).tolist() for s in (0,1)],'targets':out}
def fit_ansur(path):
 with path.open(encoding='latin1',newline='') as f:d=list(csv.DictReader(f))
 x=np.array([float(r['stature']) for r in d]);site=np.array([r['Installation'] for r in d]);xc=x.mean()
 out={}
 for col in REGIONS:
  y=np.array([float(r[col]) for r in d]);pred=np.zeros((3,len(y)))
  for g in set(site):
   v=site==g;t=~v
   pred[0,v]=y[t].mean();pred[1,v]=x[v]*(x[t]@y[t])/(x[t]@x[t])
   xm=x[t].mean();c=np.linalg.lstsq(np.c_[np.ones(t.sum()),x[t]-xm],y[t],rcond=None)[0]
   pred[2,v]=c[0]+(x[v]-xm)*c[1]
  rmse=np.sqrt(np.mean((pred-y)**2,axis=1));best=['mean','proportional','linear'][int(np.argmin(rmse))]
  c=np.linalg.lstsq(np.c_[np.ones(len(x)),x-xc],y,rcond=None)[0]
  ex=y-pred[int(np.argmin(rmse))]
  out[col]={'model':best,'center':float(y.mean()),'slope':float(c[1]),'proportional':float(x@y/(x@x)),
   'range':np.quantile(y,[.01,.99]).tolist(),'residual':np.quantile(ex,[.05,.95]).tolist(),'groupRmse':dict(zip(('mean','proportional','linear'),rmse.tolist()))}
 return {'subjects':len(d),'sites':len(set(site)),'heightMean':float(xc),'heightRange':np.quantile(x,[.01,.99]).tolist(),
  'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'targets':out}
def main():
 p=argparse.ArgumentParser();p.add_argument('input',type=Path);p.add_argument('male',type=Path);p.add_argument('female',type=Path);p.add_argument('output',type=Path)
 args=p.parse_args();out={'dti':fit_dti(sorted(args.input.glob('charles-*.docx'))),
  'external':{'male':fit_ansur(args.male),'female':fit_ansur(args.female)}}
 args.output.write_text(json.dumps(out,indent=2)+'\n')
if __name__=='__main__':main()
