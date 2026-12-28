"""Independent sampled surface interpenetration witness for procedural feet.
Run: node tools/anatomy/export_foot_witness.mjs | python tools/anatomy/check_foot_contacts.py
Requires NumPy. This is a sampled vertex-in-closed-triangle-mesh test, not
an exact all-triangle collision detector or clinical contact simulation.
"""
import json,sys
import numpy as np

def inside_vertices(a,b,f):
    lo,hi=b.min(0),b.max(0)
    a=a[np.logical_and(a>lo,a<hi).all(1)]
    if not len(a):return 0
    tri=b[f];v0=tri[:,0];e1=tri[:,1]-v0;e2=tri[:,2]-v0
    d=np.array([1.,.019,.031])
    h=np.cross(d,e2);det=np.einsum('ij,ij->i',e1,h)
    keep=np.abs(det)>1e-8
    v0,e1,e2,h,det=v0[keep],e1[keep],e2[keep],h[keep],det[keep]
    inv=1/det;count=0
    # Bound matrix allocation for high resolution anatomy surfaces.
    batch=max(8,min(512,500_000//max(1,len(v0))))
    for i in range(0,len(a),batch):
        s=a[i:i+batch,None,:]-v0[None,:,:]
        u=np.einsum('ijk,jk->ij',s,h)*inv;q=np.cross(s,e1[None,:,:])
        v=np.einsum('ijk,k->ij',q,d)*inv;t=np.einsum('ijk,jk->ij',q,e2)*inv
        count+=int(((np.sum((u>=0)&(v>=0)&(u+v<=1)&(t>1e-6),axis=1)%2)==1).sum())
    return count

if __name__=="__main__":
    for case in json.load(sys.stdin):
        bs=[(b['id'],np.array(b['p']).reshape(-1,3),np.array(b['i']).reshape(-1,3)) for b in case['bones']]
        hits=[]
        for i,(na,a,af) in enumerate(bs):
            for nb,b,bf in bs[i+1:]:
                ca=inside_vertices(a,b,bf);cb=inside_vertices(b,a,af)
                if ca+cb>0:hits.append([na,nb,ca,cb])
        print(case['case'],len(bs),'solids,',sum(len(a) for _,a,_ in bs),'vertices,',len(hits),'pairs with vertex penetration',hits)
