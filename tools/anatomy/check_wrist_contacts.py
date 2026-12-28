"""Independent actual wrist/elbow sampled geometry witness, no generator fields.
Six crossed adult limb extremes, all eight carpals and complete arm bones.
Only named relevant pairs get expensive exact point-to-triangle candidates.
"""
import json,sys,itertools
import numpy as np
from scipy.spatial import cKDTree
from check_foot_contacts import inside_vertices
from check_hip_contacts import closest_triangle_distance
pairs={frozenset(p) for p in [('radius','ulna'),('radius','scaphoid'),('radius','lunate'),('ulna','lunate'),('ulna','triquetrum'),('humerus','radius'),('humerus','ulna')]}
def candidate_gap(p,q,f):
    d,_=cKDTree(q).query(p)
    ids=np.argpartition(d,min(16,len(p)-1))[:16]
    return min(closest_triangle_distance(p[i],q,f) for i in ids)
total=0
for case in json.load(sys.stdin):
    bs=[(b['id'].split('.')[-1],np.array(b['p']).reshape(-1,3),np.array(b['i']).reshape(-1,3)) for b in case['bones']]
    total+=sum(len(v) for _,v,_ in bs)
    gaps=[];hits=[]
    for (na,a,af),(nb,b,bf) in itertools.combinations(bs,2):
        ca,cb=inside_vertices(a,b,bf),inside_vertices(b,a,af)
        if ca+cb:hits.append((na,nb,ca,cb))
        if frozenset([na,nb]) in pairs:
            if {na,nb}=={'radius','ulna'}:
                for label,origin in [('DRUJ',case['wrist']),('PRUJ',case['elbow'])]:
                    aa=a[np.linalg.norm(a-origin,axis=1)<55]
                    bb=b[np.linalg.norm(b-origin,axis=1)<55]
                    gaps.append((label,round(min(candidate_gap(aa,b,bf),candidate_gap(bb,a,af)),3)))
            else:gaps.append((na+'–'+nb,round(min(candidate_gap(a,b,bf),candidate_gap(b,a,af)),3)))
    print(case['case'],sum(len(v) for _,v,_ in bs),'sampled vertices; candidate gaps mm:',gaps,'penetrations',hits,flush=True)
    assert not hits,(case['case'],hits)
print('Total sampled vertices:',total)
