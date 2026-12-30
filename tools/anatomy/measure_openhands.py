"""Measure OpenHands mean (not normalized) meshes as independent numerical witnesses.
Do not redistribute the meshes. Download the 2024-07 mean STLs under CC BY-SA 4.0
from https://github.com/abel-research/OpenHands/tree/576d5908a453a51f26999f6ec6ecbfb3fba97ee6/version-2024-07.
Usage: python tools/anatomy/measure_openhands.py path/to/mean_Index.stl ...
Requires numpy.
"""
import sys,struct
from pathlib import Path
import numpy as np

for file in sys.argv[1:]:
    f=Path(file);raw=f.read_bytes()
    dt=np.dtype([('n','<f4',3),('v','<f4',(3,3)),('a','<u2')])
    assert (len(raw)-84)//50==struct.unpack('<I',raw[80:84])[0]
    tri=np.frombuffer(raw,dt,offset=84)['v']
    vs,inv=np.unique(tri.reshape(-1,3),axis=0,return_inverse=True)
    par=np.arange(len(vs))
    def get(i):
        while par[i]!=i:
            par[i]=par[par[i]];i=par[i]
        return i
    for tr in inv.reshape(-1,3):
        a=get(tr[0]);par[get(tr[1])]=a;par[get(tr[2])]=a
    roots=np.array([get(i) for i in range(len(vs))]);trroots=roots[inv.reshape(-1,3)[:,0]]
    print(f.name)
    for r in sorted(set(roots),key=lambda r:vs[roots==r,2].mean()):
        v=vs[roots==r];t=tri[trroots==r];lo,hi=v[:,2].min(),v[:,2].max()
        sections=[]
        for z in lo+(hi-lo)*np.array([.15,.5,.85]):
            q=[]
            for i,j in [(0,1),(1,2),(2,0)]:
                a=t[:,i];b=t[:,j];k=(a[:,2]-z)*(b[:,2]-z)<0;a=a[k];b=b[k]
                q.extend(a+(b-a)*((z-a[:,2])/(b[:,2]-a[:,2]))[:,None])
            sections.append(np.ptp(np.array(q),axis=0)[:2])
        print(round(float(hi-lo),3),np.round(sections,3).tolist())
