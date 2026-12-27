"""Reproducible head-only QA; no generated assets committed."""
import json
import numpy as np
from skimage.measure import marching_cubes
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skull_morphology_v12 import Skull
from skeletal_head_v16 import head_field
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

def main():
    out=Path("anatomy-qa");out.mkdir(exist_ok=True)
    cases={"neutral":Skull(),"wide":Skull(breadth=1),"long":Skull(length=1),"paired":Skull(parietal=1,ridge=-1),"ridge":Skull(ridge=1,parietal=-1),"older":Skull(age=1),"jaw":Skull(jaw=1,midface=1),"narrow_jaw":Skull(jaw=-1),"wide_jaw":Skull(jaw=1)}
    axes=[np.arange(-120,121,2.),np.arange(1490,1791,2.),np.arange(-150,151,2.)]
    x,y,z=np.meshgrid(*axes,indexing="ij",sparse=True)
    report={}
    fig,axs=plt.subplots(len(cases),3,figsize=(9,3*len(cases)))
    for row,(name,skull) in enumerate(cases.items()):
        f=head_field(x,y,z,skull=skull)
        assert np.isfinite(f).all()
        v,t,_,_=marching_cubes(f,0,spacing=(2.,)*3,allow_degenerate=False)
        v+=np.array([a[0] for a in axes])
        edges=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),axis=1)
        e,count=np.unique(edges,axis=0,return_counts=True)
        graph=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(v),len(v)))
        n,labels=connected_components(graph,directed=False)
        report[name]={"vertices":len(v),"components":int(n),"component_sizes":np.bincount(labels).tolist(),"boundary_edges":int(np.sum(count==1)),"nonmanifold_edges":int(np.sum(count>2)),"bounds":[v.min(0).tolist(),v.max(0).tolist()]}
        for col,(a,b) in enumerate([(0,1),(2,1),(0,2)]):
            axs[row,col].scatter(v[:,a],v[:,b],s=.08)
            axs[row,col].set_aspect("equal");axs[row,col].set_title(name);axs[row,col].axis("off")
    fig.tight_layout();fig.savefig(out/"projections.png",dpi=140)
    (out/"report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
    assert all(r["components"]==1 and r["boundary_edges"]==0 and r["nonmanifold_edges"]==0 for r in report.values()), "Topology gate failed"
if __name__=="__main__":main()
