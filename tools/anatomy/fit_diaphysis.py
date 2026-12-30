"""Fit observed periosteal shaft dimensions and ulna size from CC BY CSG dataset."""
import argparse
import csv
import hashlib
import json
import math
import re
import struct
from pathlib import Path

import numpy as np

class OctaveReader:
    """Reader of the three record types present in this particular Octave matrix.
    No execution of embedded content; fail on a different file/type/encoding."""
    def __init__(self,data):
        self.data=data;self.pos=11
        assert data[:11]==b'Octave-1-L\x00'
    def take(self,n):
        assert 0<=n<=len(self.data)-self.pos
        result=self.data[self.pos:self.pos+n];self.pos+=n
        return result
    def num(self):return struct.unpack('<i',self.take(4))[0]
    def string(self):return self.take(self.num()).decode()
    def dims(self):
        assert self.num()==-2
        return self.num(),self.num()
    def item(self):
        name=self.string();doc=self.string()
        assert self.take(2)==b'\x00\xff'
        typ=self.string()
        if typ=='cell':
            dims=self.dims()
            return dims,[self.item() for _ in range(math.prod(dims))]
        if typ=='sq_string':return self.take(math.prod(self.dims())).decode()
        if typ=='scalar':
            assert self.take(1)==b'\x07'
            return struct.unpack('<d',self.take(8))[0]
        raise ValueError(typ)

def parse(path):
    r=OctaveReader(path.read_bytes());shape,values=r.item()
    assert shape==(2,24) and r.pos==len(r.data)
    donors={};counts={};stations=[20,35,50,65,80]
    for label,group in zip(values[::2],values[1::2]):
        collection,bone,side=label.split()
        shape,v=group
        mat=np.array(v,dtype=object).reshape(shape,order='F')
        columns=mat[0].tolist();counts[label]=len(mat)-1
        for row in mat[1:]:
            item=dict(zip(columns,row))
            key=re.split(r'[-_]',str(item['Filename']))[0]
            person=donors.setdefault((collection,key),{'sex':int(item['Sex']),'age':item['Age'],'collection':collection})
            assert person['sex']==int(item['Sex']) and (person['age']==item['Age'] or (math.isnan(person['age']) and math.isnan(item['Age'])))
            assert bone+side not in person
            measures={'L':item['Max Distance']}
            for st in stations:
                # Equivalent ellipse of total periosteal area and principal moment ratio.
                area=item[f'Area {st}%'];q=item[f'Imax/Imin {st}%']
                if np.isfinite(area) and np.isfinite(q) and area>0 and q>=1-1e-7:
                    aspect=math.sqrt(max(1,q))
                    measures[f'major{st}']=2*math.sqrt(area*aspect/math.pi)
                    measures[f'minor{st}']=2*math.sqrt(area/(aspect*math.pi))
                # axis-specific equivalent diameters (moments about AP and ML axes)
                q=item[f'Ix/Iy {st}%']
                if np.isfinite(area) and np.isfinite(q) and area>0 and q>0:
                    measures[f'ml{st}']=2*math.sqrt(area*math.sqrt(q)/math.pi)
                    measures[f'ap{st}']=2*math.sqrt(area/math.sqrt(q)/math.pi)
            person[bone+side]=measures
    assert len(donors)==518 and sum(counts.values())==3618
    def get(p,bone,key):
        data=[p[bone+s].get(key,np.nan) for s in ('Left','Right') if bone+s in p]
        data=[x for x in data if np.isfinite(x)]
        return np.mean(data) if data else np.nan
    return list(donors.values()),counts,get

def fit(x,y,s,model):
    xc=np.array([x[s==k].mean(axis=0) for k in (1,2)])
    yc=np.array([y[s==k].mean() for k in (1,2)])
    w=np.linalg.lstsq(x-xc[s-1],y-yc[s-1],rcond=None)[0] if model=='linear' else np.zeros(x.shape[1])
    return xc,yc,w

def pred(x,s,model,params):
    xc,yc,w=params
    if model=='axis':return yc[s-1]*x[:,0]/xc[s-1,0]
    return yc[s-1]+(x-xc[s-1])@w

def assess(donors,get,inputs,target):
    x=np.array([[get(p,b,k) for b,k in inputs] for p in donors])
    y=np.array([get(p,*target) for p in donors])
    s=np.array([p['sex'] for p in donors]);g=np.array([p['collection'] for p in donors])
    valid=np.isfinite(x).all(axis=1)&np.isfinite(y)
    x,y,s,g=x[valid],y[valid],s[valid],g[valid]
    result={}
    for model in ('mean','axis','linear'):
        error=np.zeros(len(y))
        for group in set(g):
            test=g==group
            error[test]=y[test]-pred(x[test],s[test],model,fit(x[~test],y[~test],s[~test],model))
        result[model]={'rmseMm':float(np.sqrt(np.mean(error**2))),'maeMm':float(np.mean(abs(error)))}
    model=min(result,key=lambda m:result[m]['rmseMm'])
    xc,yc,w=fit(x,y,s,model)
    return {'n':len(y),'nBySex':[int(sum(s==k)) for k in (1,2)],'rangeMm':np.quantile(y,[.01,.99]).tolist(),'model':model,'xc':xc.tolist(),'yc':yc.tolist(),'w':w.tolist(),'CV':result}

def main():
    p=argparse.ArgumentParser();p.add_argument('matrix',type=Path);p.add_argument('dionLeft',type=Path);p.add_argument('dionRight',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path)
    a=p.parse_args()
    people,counts,get=parse(a.matrix)
    results={'source':'https://doi.org/10.5281/zenodo.15460970','sourceSha256':hashlib.sha256(a.matrix.read_bytes()).hexdigest(),'sourceCommit':'183dc5e85fd7f1751e931d800fe45e53386ec98c','nDonors':len(people),'nBones':sum(counts.values()),'groups':counts}
    ulnaLength=assess(people,get,[('Humerus','L'),('Femur','L'),('Tibia','L')],('Ulna','L'))
    results['ulnaLengthAlternative']=ulnaLength
    print('UL alternative',ulnaLength['n'],ulnaLength['model'],ulnaLength['CV'])
    # Directly use radius-to-ulna historical formula, externally checked on Dion.
    # Tibial-to-fibula OLS derived from published joint moments (not inverse regression).
    def external(path):
        rows=list(csv.DictReader(path.open()))
        ret={}
        for name,xcol,ycol,formula in [
            ('ulna','Radius maximum length','Ulna maximum length',lambda x:23.7922+.981*x),
            ('fibula','Tibia length','Fibula maximum length',lambda x:393+.95*29/26*(x-400)),
            ('fibulaRatio','Tibia length','Fibula maximum length',lambda x:393/400*x),
        ]:
            vals=[(float(r[xcol]),float(r[ycol])) for r in rows if r[xcol] and r[ycol]]
            error=np.array([y-formula(x) for x,y in vals])
            ret[name]={'n':len(vals),'rmseMm':float(np.sqrt(np.mean(error**2))),'biasMm':float(error.mean())}
        return {'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'scores':ret}
    results['externalDion']={'source':'https://doi.org/10.1002/oa.70014','commit':'982c394eb7a9bf69742837c74ce02bb2d1fd65a2','left':external(a.dionLeft),'right':external(a.dionRight)}
    print('Dion',results['externalDion'])
    def fibula_sections(path):
        rows=list(csv.DictReader(path.open()))
        return np.array([(float(r['Fibula maximum length']),float(r['Fibula maximum diameter at midshaft']))
            for r in rows if r['Fibula maximum length'] and r['Fibula maximum diameter at midshaft']])
    left,right=fibula_sections(a.dionLeft),fibula_sections(a.dionRight)
    def ffit(x,y,model):
        if model=='mean':return np.array([0,y.mean()])
        if model=='axis':return np.array([y.mean()/x.mean(),0])
        return np.polyfit(x,y,1)
    models={}
    for model in ('mean','axis','linear'):
        es=[]
        for i in range(len(left)):
            tr=np.arange(len(left))!=i
            coeff=ffit(left[tr,0],left[tr,1],model)
            es.append(left[i,1]-np.polyval(coeff,left[i,0]))
        coeff=ffit(left[:,0],left[:,1],model)
        er=right[:,1]-np.polyval(coeff,right[:,0])
        models[model]={'leftLooRmseMm':float(np.sqrt(np.mean(np.square(es)))),
            'rightSideRmseMm':float(np.sqrt(np.mean(er**2))),'coefficients':coeff.tolist()}
    selected=min(models,key=lambda m:models[m]['leftLooRmseMm'])
    results['fibulaMidshaft']={'source':'Dion left (right side may contain same persons)',
        'nLeft':len(left),'nRight':len(right),'selected':selected,'models':models}
    assert selected=='mean'
    fibulaDmax=float(left[:,1].mean())
    print('Fibula diameter',results['fibulaMidshaft'])

    profiles={}
    for bone in ('Femur','Humerus','Tibia'):
        # Personalized centering diameter stays Goldman; empirical normalized taper.
        out={}
        for k in (1,2):
            profile=[]
            for st in (20,35,50,65,80):
                vals=[]
                for person in people:
                    if person['sex']!=k:continue
                    ml,ap,ml0,ap0=(get(person,bone,t) for t in (f'ml{st}',f'ap{st}','ml50','ap50'))
                    if np.isfinite([ml,ap,ml0,ap0]).all():vals.append([ml/ml0,ap/ap0])
                profile.append({'n':len(vals),'median':np.median(vals,axis=0).tolist(),'q05_q95':np.quantile(vals,[.05,.95],axis=0).tolist()})
            out['male' if k==1 else 'female']=profile
        profiles[bone.lower()]=out
    results['relativeProfiles']=profiles
    ulna={}
    for station in (20,35,50,65,80):
        for axis in ('ml','ap'):
            name=f'{axis}{station}';m=assess(people,get,[('Ulna','L')],('Ulna',name))
            ulna[name]=m
            print(name,m['n'],m['model'],[round(x['rmseMm'],3) for x in m['CV'].values()])
    results['ulnaSections']=ulna
    a.report.write_text(json.dumps(results,indent=2)+'\n')
    runtimeProfiles={b:{sex:[v['median'] for v in vals] for sex,vals in data.items()} for b,data in profiles.items()}
    runtimeUlna={k:[v['model'],v['xc'],v['yc'],v['w']] for k,v in ulna.items()}
    a.runtime.write_text('// Generated by tools/anatomy/fit_diaphysis.py; CSG data CC BY 4.0.\n'
                         +'export const SHAFT_PROFILES='+json.dumps(runtimeProfiles,separators=(',',':'))+' as const;\n'
                         +'export const ULNA_SECTIONS='+json.dumps(runtimeUlna,separators=(',',':'))+' as const;\n'
                         +'export const FIBULA_MIDSHAFT_DMAX='+str(fibulaDmax)+';\n')
if __name__=='__main__':main()
