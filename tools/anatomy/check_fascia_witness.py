"""Independent actual posterior fascial roof vs unchanged saved deep tissue.
Does not regenerate or claim the external skin."""
import gzip,json,sys
import numpy as np
from check_back_support import SectionMesh,posterior,measure
from check_back_witness import Mesh

def main():
 prior=json.load(gzip.open(sys.argv[1],'rt'));new=json.load(open(sys.argv[2]));p={o['id']:o for o in prior['objects']};o=new['objects'][0];name=o['id'];baseline=json.load(open(sys.argv[3]))['objects'][0]if len(sys.argv)>3 else p[name];assert baseline['id']==name;old=Mesh(baseline);after=Mesh(o);deep=[p['left.muscle.multifidus'],p['left.muscle.erector_spinae']]
 xs=[1.,15.,30.,45.,59.,75.];ys=np.arange(875.27,1061.,3.);a,b=SectionMesh(baseline),SectionMesh(o);ds=[SectionMesh(q)for q in deep]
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
 # Same 3x3 mm physical posterior gap quadrature as P55; this includes
 # fascia thickness and is not a measured physiological adipose volume.
 gx=np.arange(1.,82.,3.);ga=np.asarray([posterior(ds,y,gx)for y in ys])
 before_section,after_section=SectionMesh(baseline),SectionMesh(o);gb=np.asarray([posterior([before_section],y,gx)for y in ys]);gc=np.asarray([posterior([after_section],y,gx)for y in ys]);
 def gap(z):
  q=ga-z;return {'matchedRays':int(np.isfinite(q).sum()),'medianMm':float(np.nanmedian(q)),'p95Mm':float(np.nanquantile(q,.95)),'maxMm':float(np.nanmax(q)),'positiveOuterBridgeVolumeMl':float(np.nansum(np.maximum(0,q))*9/1000)}
 physical={'before':gap(gb),'after':gap(gc),'stepMm':3,'includesFasciaThickness':True}
 if len(sys.argv)>4:
  historic=json.load(gzip.open(sys.argv[4],'rt'));h=SectionMesh(next(o for o in historic['objects']if o['id']=='body.skin'));z=np.asarray([posterior([h],y,gx)for y in ys]);margin=gc-z;valid=np.isfinite(margin);physical['historicalSkinOnly']={'matchedRays':int(valid.sum()),'outsideRays':int(((margin<-.1)&valid).sum()),'maxOutsideMm':float(max(0,-np.nanmin(margin)))}
 print(json.dumps({'scope':'actual fascia-only overlay; unchanged local deep tissue, no skin','xMm':xs,'stepYmm':3,'fascia':measure(old_z,new_z,xs,ys),'coverage':{'before':coverage(old_z),'after':coverage(new_z)},'contacts':contacts,'posteriorGapAssessment':physical,'topology':{'before':old.topology(),'after':after.topology()}},indent=2,allow_nan=False))
if __name__=='__main__':main()
