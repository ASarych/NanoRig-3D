#!/usr/bin/env python3
"""ANSUR II standing axillary fold relation; installation-held-out fit."""
import argparse,csv,hashlib,json
from pathlib import Path
import numpy as np
def fit(path):
 rows=list(csv.DictReader(path.open(encoding='latin1'),delimiter=','));x=np.array([[float(r['stature']),float(r['chestbreadth'])]for r in rows]);group=np.array([r['Installation']for r in rows]);out={}
 for key,delta in [('acromionAboveAxilla',[float(r['acromialheight'])-float(r['axillaheight'])for r in rows]),('axillaAboveChest',[float(r['axillaheight'])-float(r['chestheight'])for r in rows])]:
  y=np.array(delta);models={'mean':[],'stature':[0],'chestbreadth':[1],'both':[0,1]};errors={}
  for model,idx in models.items():
   residual=[]
   for g in set(group):
    t=group!=g;v=~t;xc=x[t][:,idx].mean(0);a=np.c_[np.ones(t.sum()),x[t][:,idx]-xc];b=np.linalg.lstsq(a,y[t],rcond=None)[0];pred=np.c_[np.ones(v.sum()),x[v][:,idx]-xc]@b;residual.extend(y[v]-pred)
   errors[model]=float(np.sqrt(np.mean(np.square(residual))))
  chosen=min(errors,key=errors.get);idx=models[chosen];xc=x[:,idx].mean(0);b=np.linalg.lstsq(np.c_[np.ones(len(y)),x[:,idx]-xc],y,rcond=None)[0];co=[0.,0.]
  for k,i in enumerate(idx):co[i]=float(b[k+1])
  out[key]={'model':chosen,'mean':float(b[0]),'coefficients':co,'observedRangeMm':np.quantile(y,[.01,.99]).tolist(),'installationHoldoutRMSE':errors}
 return {'subjects':len(rows),'sourceHash':hashlib.sha256(path.read_bytes()).hexdigest(),'predictorMean':x.mean(0).tolist(),'predictorRange':np.quantile(x,[.01,.99],axis=0).T.tolist(),'targets':out}
def main():
 p=argparse.ArgumentParser();p.add_argument('male',type=Path);p.add_argument('female',type=Path);p.add_argument('receipt',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args();d={s:fit(getattr(a,s))for s in ['male','female']}
 a.receipt.write_text(json.dumps({'source':'ANSUR II military adults; MHNBK sections 6.4.2,6.4.6,6.4.27; palpated standing landmarks, no shoulder motion fit','sex':d},indent=2)+'\n')
 runtime={s:{'predictorMean':q['predictorMean'],'predictorRange':q['predictorRange'],'targets':{k:[v['mean'],v['coefficients'],v['observedRangeMm']]for k,v in q['targets'].items()}}for s,q in d.items()}
 a.runtime.write_text('// ANSUR II independent standing axillary fold; source receipts docs/anatomy/axilla-landmark-fit.json.\nexport const AXILLA_FIT='+json.dumps(runtime,separators=(',',':'))+' as const;\n')
if __name__=='__main__':main()
