#!/usr/bin/env python3
"""Conditional adult body anthropometry from paired measurements per ANSUR II person.
All source rows remain outside repository. Complete installations held out.
"""
import argparse,csv,hashlib,json,itertools
from pathlib import Path
import numpy as np
INPUTS=['chestcircumference','waistcircumference','buttockcircumference','stature','weightkg','ageYears']
TARGETS=['femurLandmarkLength','humerusLandmarkLength','bicristalbreadth','biacromialbreadth','tibialLandmarkLength','radialestylionlength','torsoLandmarkLength','headbreadth','headlength','chestbreadth','chestdepth','waistbreadth','waistdepth','hipbreadth','buttockdepth','bicepscircumferenceflexed','forearmcircumferenceflexed','thighcircumference','lowerthighcircumference','calfcircumference','anklecircumference','wristcircumference','neckcircumference','trochanterionheight','crotchheight','waistheightomphalion','chestheight','acromialheight','axillaheight','crotchlengthomphalion','crotchlengthposterioromphalion','iliocristaleheight','cervicaleheight','lateralfemoralepicondyleheight','lateralmalleolusheight','bmi']
KEYS=INPUTS+TARGETS
SHAPE_INPUTS=INPUTS+['biacromialbreadth','hipbreadth']

def values(r):
 def f(k):return float(r[k])
 d={k:f(k)for k in KEYS if k not in ['ageYears','femurLandmarkLength','humerusLandmarkLength','tibialLandmarkLength','torsoLandmarkLength','bmi']}
 d['weightkg']/=10 # published CSV convention: 668 means 66.8 kg; compare Weightlbs and actual range
 d.update(ageYears=f('Age'),femurLandmarkLength=f('trochanterionheight')-f('lateralfemoralepicondyleheight'),humerusLandmarkLength=f('acromionradialelength'),tibialLandmarkLength=f('lateralfemoralepicondyleheight')-f('lateralmalleolusheight'),torsoLandmarkLength=f('cervicaleheight')-f('iliocristaleheight'),bmi=d['weightkg']/(d['stature']/1000)**2)
 return [d[k]for k in KEYS]

def model(x):
 m=x.mean(0);s=x.std(0,ddof=1);a=(x-m)/s;return m,s,np.corrcoef(a,rowvar=False)
def conditional(m,s,c,data,ix):
 w=np.linalg.solve(c[np.ix_(ix,ix)],c[ix,:]);return m+((data[:,ix]-m[ix])/s[ix])@w*s

def main():
 p=argparse.ArgumentParser();p.add_argument('male',type=Path);p.add_argument('female',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args();report={'source':'ANSUR II (US Army public data, 2012; official DCPH download)','keys':KEYS,'inputs':INPUTS,'shapeConditionedInputs':SHAPE_INPUTS,'profiles':{}};runtime={}
 for sex,path in [('male',a.male),('female',a.female)]:
  rows=list(csv.DictReader(path.open(encoding='latin1',newline='')));x=np.asarray([values(r)for r in rows]);g=np.array([r['Installation']for r in rows]);good=np.isfinite(x).all(1)&(x>0).all(1)&(x[:,5]>=18);x=x[good];g=g[good];m,s,c=model(x);quant=np.quantile(x,[0,.01,.05,.5,.95,.99,1],axis=0).T
  folds=[(g!=q,g==q,model(x[g!=q]))for q in sorted(set(g))];cv={};use={};md95={}
  for mask in range(1,1<<len(SHAPE_INPUTS)):
   ix=[KEYS.index(k) for j,k in enumerate(SHAPE_INPUTS) if(mask>>j)&1];e=np.zeros_like(x);base=np.zeros_like(x)
   for tr,te,(mu,sd,co)in folds:
    e[te]=x[te]-conditional(mu,sd,co,x[te],ix);base[te]=x[te]-mu
   rmse=np.sqrt(np.mean(e*e,0));baseline=np.sqrt(np.mean(base*base,0));selected=(rmse<=baseline+1e-8)
   z=(x[:,ix]-m[ix])/s[ix];d=np.sqrt(np.sum(np.linalg.solve(c[np.ix_(ix,ix)],z.T).T*z,axis=1));md95[str(mask)]=float(np.quantile(d,.95));use[str(mask)]=''.join('1' if z else '0'for z in selected)
   cv[str(mask)]={'inputKeys':[KEYS[i]for i in ix],'rmse':[round(float(z),5)for z in rmse],'meanRmse':[round(float(z),5)for z in baseline],'residual05_95':np.quantile(e,[.05,.95],axis=0).T.round(5).tolist() if mask&7==7 else None,'mahalanobis95':md95[str(mask)]}
  r={'n':len(x),'sourceRows':len(rows),'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'installations':len(set(g)),'mean':m.round(9).tolist(),'sd':s.round(9).tolist(),'correlation':c.round(10).tolist(),'quantiles':quant.round(7).tolist(),'use':use,'distance95':md95}
  w=np.array([[float(z['weightkg'])/10,float(z['Weightlbs'])*.45359237]for z in rows]);report['profiles'][sex]={**r,'cv':cv,'weightUnitWitness':{'measuredVsReportedCorrelation':float(np.corrcoef(w.T)[0,1]),'medianMeasuredMinusReportedKg':float(np.median(w[:,0]-w[:,1]))}};runtime[sex]=r
  print(sex,len(x),'N installations',len(set(g)));ix=[KEYS.index(k)for k in ['chestcircumference','waistcircumference','buttockcircumference']];temp=np.tile(m,(1,1));temp[0,ix]=[900,600,900] if sex=='female' else [1050,850,1000];y=conditional(m,s,c,temp,ix)[0];print({k:round(float(y[KEYS.index(k)]),2)for k in ['stature','weightkg','femurLandmarkLength','humerusLandmarkLength','bicristalbreadth','torsoLandmarkLength','chestbreadth','chestdepth','waistbreadth','waistdepth','hipbreadth','buttockdepth','bmi']});print('CV', {k:round(cv['7']['rmse'][KEYS.index(k)],2)for k in ['stature','weightkg','femurLandmarkLength','humerusLandmarkLength','bicristalbreadth','waistbreadth','waistdepth','hipbreadth']})
 a.report.write_text(json.dumps(report,separators=(',',':'))+'\n');a.runtime.write_text('// Generated by fit_body_inverse.py; numeric aggregates, not person rows.\nexport const INVERSE_KEYS='+json.dumps(KEYS,separators=(',',':'))+' as const;\nexport const INVERSE_FIT='+json.dumps(runtime,separators=(',',':'))+' as const;\n')
if __name__=='__main__':main()
