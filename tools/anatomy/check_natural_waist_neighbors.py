#!/usr/bin/env python3
"""Independent same-person historical natural-waist feasibility context."""
import argparse,hashlib,io,json,zipfile
from pathlib import Path
import numpy as np,pandas as pd
INPUT=['CHEST_CIRC','WAIST_CIRC_NATURAL','BUTTOCK_CIRC']
OUTPUT=['STATURE','WEIGHT','WAIST_CIRC-OMPHALION','WAIST_BRTH_OMPHALION','WAIST_DEPTH-OMPHALION','CHEST_CIRC-BELOW_BUST_','HIP_BRTH','BUTT_DEPTH']
def fit(X,Y,t):
 m=X.mean(0);s=X.std(0,ddof=1);mu=Y.mean(0);beta=np.linalg.lstsq((X-m)/s,Y-mu,rcond=None)[0];return mu+(t-m)/s@beta
def main():
 p=argparse.ArgumentParser();p.add_argument('women',type=Path);p.add_argument('--target',type=float,nargs=3,default=[900,600,900]);a=p.parse_args()
 source=Path(__file__).resolve().parents[2]/'docs/anatomy/surface-protocol-fit.json'
 expected=json.loads(source.read_text())['profiles']['female']['sourceSHA256'];actual=hashlib.sha256(a.women.read_bytes()).hexdigest();assert actual==expected
 with zipfile.ZipFile(a.women) as z:d=pd.read_csv(io.BytesIO(z.read('ansur_women.txt')),sep='\t')
 d=d[d['AGE-ANSUR88']>=18];X=d[INPUT].to_numpy(float);Y=d[OUTPUT].to_numpy(float);Y[:,1]/=10
 good=np.isfinite(X).all(1)&np.isfinite(Y).all(1)&(X>0).all(1)&(Y>0).all(1);X=X[good];Y=Y[good];month=d['MONTH_MEASURED-ANSUR88'].to_numpy()[good];target=np.array(a.target)
 predictions=np.empty_like(Y)
 for g in np.unique(month):predictions[month==g]=fit(X[month!=g],Y[month!=g],X[month==g])
 error=np.sqrt(np.mean((Y-predictions)**2,axis=0));distance=np.linalg.norm(X-target,axis=1);idx=np.argsort(distance)[:10]
 result={'sourceSHA256':actual,'n':len(X),'heldOutMonthGroups':int(len(np.unique(month))),'inputs':INPUT,'outputs':OUTPUT,'outputUnits':['mm','kg','mm','mm','mm','mm','mm','mm'],'targetMm':target.tolist(),'withinAllThreeMm':{str(t):int(np.sum(np.max(abs(X-target),axis=1)<=t))for t in [10,20,30,40,50,60]},'nearest10InputMean':X[idx].mean(0).tolist(),'nearest10OutputMean':Y[idx].mean(0).tolist(),'closestEuclideanDistanceMm':float(distance[idx[0]]),'tenthDistanceMm':float(distance[idx[-1]]),'directOLSOutput':fit(X,Y,target).tolist(),'heldOutRMSE':error.tolist(),'limitation':'1988 military cohort; no natural-waist breadth or AP depth directly measured (omphalion only). Rare in source is not biologically impossible. Do not reduce mass arbitrarily.'}
 print(json.dumps(result,indent=2))
if __name__=='__main__':main()
