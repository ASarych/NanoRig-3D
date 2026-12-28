#!/usr/bin/env python3
"""Curvature witnesses from already extracted numeric external sections.
Dimensionless radial-projected sagitta / chord-product; single reference
geometry, not a population skin stiffness or material modulus.
"""
import argparse,json,hashlib
from pathlib import Path
import numpy as np

def curve(row):
    a,b=row['abMm'];theta=2*np.pi*np.arange(len(row['radialFactor']))/len(row['radialFactor']);d=np.c_[np.cos(theta),np.sin(theta)]
    r=np.array(row['radialFactor'])/np.sqrt((d[:,0]/a)**2+(d[:,1]/b)**2);q=r[:,None]*d
    p=np.roll(q,1,axis=0);n=np.roll(q,-1,axis=0)
    k=((q-(p+n)/2)*d).sum(1)*np.sqrt(a*b)/(np.maximum(.01,np.linalg.norm(q-p,axis=1))*np.maximum(.01,np.linalg.norm(q-n,axis=1)))
    return k

def stats(x):
    x=np.ravel(x);return {'n':len(x),'positive99':float(np.quantile(x,.99)),'positiveMax':float(np.max(x)),
        'negative01':float(np.quantile(x,.01)),'negativeMin':float(np.min(x))}
def main():
    ap=argparse.ArgumentParser();ap.add_argument('female',type=Path);ap.add_argument('bp3d',type=Path);ap.add_argument('report',type=Path);ap.add_argument('runtime',type=Path);a=ap.parse_args()
    f=json.loads(a.female.read_text());b=json.loads(a.bp3d.read_text());F=[]
    for y,v in f['shape']:
        s=min(f['sections'],key=lambda q:abs(q['yMm']-y));F.append({'yMm':y,'abMm':[s['halfBreadthMm'],s['halfDepthMm']],'radialFactor':v,'centerXZMm':s['centerXZMm']})
    table={'femaleTorso':stats(np.concatenate([curve(q) for q in F])),
        'otherTorso':stats(np.concatenate([curve(q) for q in b['torso'].values()])),
        'arm':stats(np.concatenate([curve(q) for k in ['upperArm','forearm'] for q in b['limbs'][k]])),
        'leg':stats(np.concatenate([curve(q) for k in ['thigh','calf'] for q in b['limbs'][k]]))}
    # Dense female source axial contour: physical horizontal/world
    # coordinates, 5/10 mm measured source elevations.
    P=[];R=[];Y=[]
    for q in F:
        u,v=q['abMm'];theta=2*np.pi*np.arange(len(q['radialFactor']))/len(q['radialFactor']);d=np.c_[np.cos(theta),np.zeros(len(theta)),np.sin(theta)];r=np.array(q['radialFactor'])/np.sqrt((d[:,0]/u)**2+(d[:,2]/v)**2)
        cx,cz=q['centerXZMm'];P.append(r[:,None]*d+[cx,q['yMm'],cz]);R.append(np.sqrt(u*v));Y.append(q['yMm'])
    axial=[]
    for i in range(1,len(P)-1):
        h=Y[i]-Y[i-1];g=Y[i+1]-Y[i]
        if h<=0 or g<=0:continue
        linear=(P[i-1]*g+P[i+1]*h)/(h+g)
        axial.extend(((P[i]-linear)*d).sum(1)*R[i]/(h*g))
    data={'angular':table,'femaleAxial':stats(axial)}
    out={'source':'Existing CC BY 4.0 HRA female skin (one atlas) and BodyParts3D adult male external skin numeric cross sections; no source mesh. Source normalized curvature is a geometric prior.',
         'inputs':{q.name:hashlib.sha256(q.read_bytes()).hexdigest()for q in [a.female,a.bp3d]},
         'metric':'radial-projected sagitta times geometric mean ellipse radius divided by product of adjacent edge lengths (angular), or adjacent plane distances (axial). Positive outward and negative inward. Preserve baseline source curvature, use measured 99th/1st percentile as numerical projection bounds. Female axial transferred as dimensionless numerical prior elsewhere, not an independently measured limb axial distribution.',**data}
    a.report.write_text(json.dumps(out,indent=2)+'\n');a.runtime.write_text('// Numeric shape curvature priors from existing HRA and BP3D sections.\nexport const SKIN_CURVATURE='+json.dumps(data,separators=(',',':'))+' as const;\n')
    print(data)
if __name__=='__main__':main()
