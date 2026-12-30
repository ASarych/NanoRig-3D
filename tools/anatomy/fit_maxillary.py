#!/usr/bin/env python3
"""Howells maxillary extension, same train/external split as fit_cranial.py."""
import argparse
import json
from pathlib import Path
import numpy as np
import fit_cranial as base

def main():
    p=argparse.ArgumentParser()
    p.add_argument('train',type=Path);p.add_argument('external',type=Path)
    p.add_argument('output',type=Path);p.add_argument('--runtime',type=Path)
    args=p.parse_args()
    base.TARGETS={'MAB':0,'ZMB':0}
    a,s,g,_=base.read(args.train,'PopNum'); b,t,_,_=base.read(args.external,'Tribe')
    assert len(a)==2524 and len(b)==524 and len(set(g))==30
    report={'train':len(a),'groups':len(set(g)),'external':len(b),'unit':'mm','targets':{}}
    runtime={}
    for i,(name,axis) in enumerate(base.TARGETS.items(),3):
        models={}
        for model in ('mean','axis','linear'):
            error=np.zeros(len(a))
            for group in set(g):
                held=g==group; fitted=base.fit(a[~held],s[~held],axis,i,model)
                error[held]=a[held,i]-base.predict(a[held],s[held],axis,i,model,fitted)
            complete=base.fit(a,s,axis,i,model)
            models[model]={'groupCV':base.metrics(error),'external':base.metrics(b[:,i]-base.predict(b,t,axis,i,model,complete))}
        selected=min(models,key=lambda name:models[name]['groupCV']['rmseMm'])
        c,w=base.fit(a,s,axis,i,selected)
        report['targets'][name]={'selected':selected,'model':{'center':c[:,i].tolist(),'axesCenter':c[:,:3].tolist(),'weights':w.tolist()},'results':models}
        runtime[name]=[selected,c[:,i].tolist(),c[:,:3].tolist(),w.tolist()]
    args.output.write_text(json.dumps(report,indent=2)+'\n')
    if args.runtime:
        args.runtime.write_text('// Derived from Howells; see docs/anatomy/CRANIAL_CAVITIES.md.\nexport const MAXILLARY_FITS = '+json.dumps(runtime,separators=(',',':'))+' as const;\n')
if __name__=='__main__':main()
