#!/usr/bin/env python3
"""Extract only FAA anatomical coordinate means transcribed by UMTRI; not their meshes."""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile
import numpy as np

BASE_IDS=[177,180,183,189,192,195,198,201,204,207,210,213,216,234,240,243,246,249,252,255,
     261,267,276,285,288,291,294,297,300,303,306,309,312,315,318,321,327,330,333,336,
     339,342,345,348,351,354,357,360,363,366,369,372,375,378,381,384,390,393,396,
     399,402,405,408,411,414,417,420,423,426,429,432,435,438,441,444,450,453,456,
     459,462,465,468,471,474,477,480,483,486,489,492,498,501,504,507,510,513,516,
     519,522,525,528,531,534]
# Additional FAA Appendix A measured auricular margins for actual SI cartilage.
IDS=sorted(set(BASE_IDS+[264,270,273,279,282]))


def dimensions(points):
    q=np.array(list(points.values()))
    asis=(points[201]+points[198]*[-1,1,1])/2
    psis=(points[363]+points[192]*[-1,1,1])/2
    hip=(points[534]+points[189]*[-1,1,1])/2
    # Largest left-side lateral iliac reference; not the ASIS breadth.
    crest=max((points[i][0],i) for i in [195,330,333,339])
    return asis,psis,hip,2*crest[0],np.linalg.norm(asis-psis),float(q[:,1].max()-q[:,1].min()),crest[1]


def transform(points,bib,ibl):
    a,p,h,w,_,_,_=dimensions(points)
    sx=bib/w;dx=(a[0]-p[0])*sx;dy=a[1]-p[1]
    sz=np.sqrt(ibl*ibl-dx*dx-dy*dy)/abs(a[2]-p[2])
    return {i:v*np.array([sx,1,sz]) for i,v in points.items()}


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('archive',type=Path);ap.add_argument('report',type=Path);ap.add_argument('runtime',type=Path)
    a=ap.parse_args()
    with zipfile.ZipFile(a.archive) as z:
        raw=z.read('ReynoldsPelvisArchive/Reynolds Pelvis Data.txt')
    values={}
    for line in raw.decode('latin1').splitlines()[2:]:
        r=line.split('\t')
        try: values[int(r[0])]=[float(v) for v in r[2:5]]
        except (ValueError,IndexError): pass
    groups={}
    for i,name in enumerate(('smallFemale','mediumMale','largeMale')):
        # Source X anterior, Y lateral, Z upward -> NanoRig X left, Y up, Z anterior.
        points={n:np.array([values[n+1][i],values[n+2][i],values[n][i]]) for n in IDS}
        A,P,H,B,I,Y,C=dimensions(points)
        groups[name]={'points':{n:v.tolist() for n,v in points.items()},
                     'dimensionsMm':{'BIB':B,'IBL':float(I),'height':Y,'crestId':C},
                     'asis':A.tolist(),'psis':P.tolist(),'hip':H.tolist()}
    rows={n:{int(k):np.array(v) for k,v in g['points'].items()} for n,g in groups.items()}
    a0=rows['mediumMale'];a1=rows['largeMale'];b,i=groups['largeMale']['dimensionsMm']['BIB'],groups['largeMale']['dimensionsMm']['IBL']
    estim=transform(a0,b,i)
    # Evaluate all selected points, without re-registering or fitting the target group.
    errors=lambda p:float(np.sqrt(np.mean([np.linalg.norm(p[k]-a1[k])**2 for k in BASE_IDS])))
    w=groups['mediumMale']['dimensionsMm']['BIB']
    comparison={'fixedReferenceRmseMm':errors(a0),'uniformBIBRmseMm':errors({k:v*b/w for k,v in a0.items()}),
                'independentBIB_IBL_RmseMm':errors(estim)}
    result={'archiveSha256':hashlib.sha256(a.archive.read_bytes()).hexdigest(),
            'transcriptSha256':hashlib.sha256(raw).hexdigest(),'groups':groups,'largeMaleReferenceComparison':comparison,
            'additionalSacroiliacLandmarks':[264,270,273,279,282],
            'note':'Aggregate group means only; not subject-level fit or independent participant RMSE. Original held-out comparison preserves BASE_IDS.'}
    a.report.write_text(json.dumps(result,indent=2)+'\n')
    compact={n:groups[n] for n in ('smallFemale','mediumMale')}
    a.runtime.write_text('// Generated from FAA mean landmark values; see PELVIS.md.\n'
        +'export const PELVIC_REFERENCE = '+json.dumps(compact,separators=(',',':'))+' as const;\n')
    print(comparison)
    for n,g in groups.items():print(n,g['dimensionsMm'],g['hip'])


if __name__=='__main__':
    main()
