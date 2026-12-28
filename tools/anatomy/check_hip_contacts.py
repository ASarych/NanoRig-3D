"""Independent triangle-distance and sampled interpenetration witness.
Run: node tools/anatomy/export_hip_witness.mjs | python tools/anatomy/check_hip_contacts.py
Requires NumPy. No medical accuracy or all-triangle collision claim.
"""
import json,sys
import numpy as np
from check_foot_contacts import inside_vertices

def closest_triangle_distance(origin,vertices,faces):
    a,b,c=(vertices[faces]-origin).transpose(1,0,2)
    e,g=b-a,c-a
    n=np.cross(e,g);nn=np.einsum('ij,ij->i',n,n)
    q=n*(np.einsum('ij,ij->i',a,n)/np.maximum(nn,1e-15))[:,None]
    v=q-a
    ee=np.einsum('ij,ij->i',e,e);gg=np.einsum('ij,ij->i',g,g);eg=np.einsum('ij,ij->i',e,g)
    ve=np.einsum('ij,ij->i',v,e);vg=np.einsum('ij,ij->i',v,g);det=ee*gg-eg*eg
    u=(ve*gg-vg*eg)/np.maximum(det,1e-15);w=(vg*ee-ve*eg)/np.maximum(det,1e-15)
    dist=np.where((u>=0)&(w>=0)&(u+w<=1),np.linalg.norm(q,axis=1),1e6)
    for x,y in [(a,b),(b,c),(c,a)]:
        v=y-x;t=np.clip(-np.einsum('ij,ij->i',x,v)/np.maximum(np.einsum('ij,ij->i',v,v),1e-15),0,1)
        dist=np.minimum(dist,np.linalg.norm(x+t[:,None]*v,axis=1))
    return float(dist.min())

if __name__=="__main__":
    total=0;failed=[]
    for case in json.load(sys.stdin):
        f,p=[(np.array(b['p']).reshape(-1,3),np.array(b['i']).reshape(-1,3)) for b in case['bones']]
        a,x=f;b,y=p;count=len(a)+len(b);total+=count
        gap=closest_triangle_distance(np.array(case['hip']),b,y)-case['headRadius']
        hits=inside_vertices(a,b,y)+inside_vertices(b,a,x)
        # The new measured oriented opening has an independently
        # predicted AP/SI rim radius. The cited Lequesne 2–7 mm range
        # is an apical radiographic measurement, not a global rim
        # minimum. Retain the old legacy check for its old geometry.
        if 'rimExpectedMinGapMm' in case:
            expected=case['rimExpectedMinGapMm']
            actual_dome=float(np.linalg.norm(np.array(case['domePoint'])-case['hip'])-case['headRadius'])
            actual_rim=float(np.min(np.linalg.norm(np.array(case['rimPoints'])-case['hip'],axis=1))-case['headRadius'])
            # The generated cortical triangle chord discretization
            # can be slightly closer than the analytic rim vertices.
            # This 0.30 mm geometric allowance is not clinical data.
            limit=max(.5,expected-.30)
            ok=hits==0 and gap>limit and abs(actual_dome-case['domeExpectedGapMm'])<1e-4 and abs(actual_rim-expected)<1e-4
            print(case['case'],count,'vertices; actual min gap',round(gap,4),'mm; expected/actual rim',round(expected,4),round(actual_rim,4),'mm; actual dome gap',round(actual_dome,4),'mm; penetrations',hits,flush=True)
        else:
            ok=hits==0 and gap>2.0
            print(case['case'],count,'vertices; closest pelvic triangle minus sphere radius',round(gap,4),'mm; penetrations',hits,flush=True)
        if not ok:failed.append(case['case'])
    print('Total sampled vertices:',total,'failed:',failed)
    assert not failed
