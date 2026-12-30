"""Independent sampled vertex-in-solid and candidate vertex-to-triangle distances.
Run: node tools/anatomy/export_elbow_witness.mjs | python tools/anatomy/check_elbow_contacts.py
Requires NumPy and SciPy, no runtime engine dependencies. Neutral geometry only.
"""
import json,sys,itertools
import numpy as np
from scipy.spatial import cKDTree
from check_foot_contacts import inside_vertices
from check_hip_contacts import closest_triangle_distance
total=0
for case in json.load(sys.stdin):
    bs=[(b['id'].split('.')[-1],np.array(b['p']).reshape(-1,3),np.array(b['i']).reshape(-1,3)) for b in case['bones']]
    total+=sum(len(v) for _,v,_ in bs)
    gaps=[]
    for (na,a,af),(nb,b,bf) in itertools.combinations(bs,2):
        ca,cb=inside_vertices(a,b,bf),inside_vertices(b,a,af)
        assert ca+cb==0,(case['case'],na,nb,ca,cb)
        # Select closest vertex neighborhoods; evaluate exact point vs every
        # opposite triangle for these candidates. Not all-triangle minimum.
        def candidate_gap(p,q,f):
            d,_=cKDTree(q).query(p)
            sel=np.argpartition(d,min(16,len(p)-1))[:16]
            return min(closest_triangle_distance(p[i],q,f) for i in sel)
        gap=min(candidate_gap(a,b,bf),candidate_gap(b,a,af))
        gaps.append((na+'–'+nb,round(gap,3)))
    print(case['case'],sum(len(v) for _,v,_ in bs),'sampled vertices; candidate gaps mm:',gaps,'penetrations 0',flush=True)
print('Total sampled vertices:',total)
