"""Independent actual posterior fascial roof vs unchanged saved deep tissue.
Does not regenerate or claim the external skin."""
import gzip,json,sys
import numpy as np
from check_back_support import SectionMesh,posterior,measure
from check_back_witness import Mesh

def main():
 prior=json.load(gzip.open(sys.argv[1],'rt'));new=json.load(open(sys.argv[2]));p={o['id']:o for o in prior['objects']};o=new['objects'][0];name=o['id'];old=Mesh(p[name]);after=Mesh(o);deep=[p['left.muscle.multifidus'],p['left.muscle.erector_spinae']]
 xs=[1.,15.,30.,45.,59.,75.];ys=np.arange(875.27,1061.,3.);a,b=SectionMesh(p[name]),SectionMesh(o);ds=[SectionMesh(q)for q in deep]
 old_z=np.asarray([posterior([a],y,xs)for y in ys]);new_z=np.asarray([posterior([b],y,xs)for y in ys]);deep_z=np.asarray([posterior(ds,y,xs)for y in ys]);
 def coverage(q):
  sep=q-deep_z;valid=np.isfinite(sep);return {'matched':valid.sum(0).tolist(),'exposedPosteriorDeepSamplesGT0.1Mm':((sep>.1)&valid).sum(0).tolist(),'maxDeepOutsideMm':[float(max(0,sep[valid[:,i],i].max()))if valid[:,i].any()else None for i in range(len(xs))],'medianFascialBridgeMm':[float(np.median(-sep[valid[:,i],i]))if valid[:,i].any()else None for i in range(len(xs))]}
 ids=['left.muscle.multifidus','left.muscle.erector_spinae','left.muscle.quadratus_lumborum','sacrum','left.osCoxae','left.rib12','L5','L4','L3','L2','L1','T12'];contacts={}
 for k in ids:
  if k not in p:continue
  m=Mesh(p[k]);result={}
  for f in [old,after]:
   a,n,d=m.test(f.v,lim=140);b,q,e=f.test(m.v,lim=140);result['before' if f is old else 'after']={'samples':n+q,'hitsGT0.1mm':a+b,'maxDepthMm':max(d,e)}
  contacts[k]=result
 print(json.dumps({'scope':'actual fascia-only overlay; unchanged local deep tissue, no skin','xMm':xs,'stepYmm':3,'fascia':measure(old_z,new_z,xs,ys),'coverage':{'before':coverage(old_z),'after':coverage(new_z)},'contacts':contacts,'topology':{'before':old.topology(),'after':after.topology()}},indent=2,allow_nan=False))
if __name__=='__main__':main()
