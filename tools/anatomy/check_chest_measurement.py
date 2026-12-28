"""Independent ANSUR chest tape proxy from actual generated horizontal skin.
No clothing/pressure/breathing simulation. Regional piece uses exact
horizontal interpolation through the emitted torso rings, excluding arms;
unified mesh-plane components are reported separately."""
import argparse,gzip,json
from pathlib import Path
import numpy as np
from scipy.spatial import ConvexHull
def perim(q):return float(np.linalg.norm(q-np.roll(q,-1,axis=0),axis=1).sum())
def measure(q):
 h=ConvexHull(q)
 return {'tapeProxyMm':perim(q[h.vertices]),'breadthMm':float(np.ptp(q[:,0])),'depthMm':float(np.ptp(q[:,1])),'points':len(q)}
def section(v,f,y):
 d=v[:,1]-y;tri=f[(d[f].min(1)<0)&(d[f].max(1)>=0)];p=v[tri];ds=d[tri];by={}
 for a,b in [(0,1),(1,2),(2,0)]:
  use=(ds[:,a]<0)!=(ds[:,b]<0);q=p[use,a]+(ds[use,a]/(ds[use,a]-ds[use,b]))[:,None]*(p[use,b]-p[use,a])
  for i,pt in zip(np.where(use)[0],q[:,[0,2]]):by.setdefault(int(i),[]).append(pt)
 seg=np.array([q for q in by.values() if len(q)==2]);ids={};parent=[];point=[];edges=[]
 def vid(q):
  k=tuple(np.round(q,4))
  if k not in ids:ids[k]=len(parent);parent.append(len(parent));point.append(q)
  return ids[k]
 def root(i):
  while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
  return i
 for a,b in seg:
  i,j=vid(a),vid(b);parent[root(j)]=root(i);edges.append((i,j,float(np.linalg.norm(a-b))))
 groups={}
 for i,q in enumerate(point):groups.setdefault(root(i),{'p':[],'length':0})['p'].append(q)
 for i,j,length in edges:groups[root(i)]['length']+=length
 out=[]
 for k,q in groups.items():
  if len(q['p'])<5:continue
  p=np.array(q['p'])
  try:out.append({**measure(p),'rawSegmentLengthMm':q['length'],'boundsXZMm':[p.min(0).tolist(),p.max(0).tolist()]})
  except Exception:pass
 return sorted(out,key=lambda x:-x['tapeProxyMm'])
def main():
 a=argparse.ArgumentParser();a.add_argument('input',type=Path);a.add_argument('--reference',type=float);a.add_argument('--landmark',choices=['chest','waist'],default='chest');p=a.parse_args()
 with (gzip.open(p.input,'rt') if p.input.suffix=='.gz' else p.input.open()) as f:j=json.load(f)
 landmark=p.landmark;key='chestReferenceY' if landmark=='chest' else 'navelReferenceY';y=j['landmarks'][key];rings=next(x['rings']for x in j['diagnostics']['rings']if x['id']=='torso')
 k=next(i for i,q in enumerate(rings) if q['p'][1]>=y);a,b=rings[k-1],rings[k];t=(y-a['p'][1])/(b['p'][1]-a['p'][1]);r=(1-t)*np.array(a['radial'])+t*np.array(b['radial']);z=(1-t)*a['p'][2]+t*b['p'][2];angles=2*np.pi*np.arange(len(r))/len(r);q=r[:,None]*np.c_[np.cos(angles),np.sin(angles)]+[0,z]
 regional={**measure(q),'rawLoopPerimeterMm':perim(q)}
 m=next(o for o in j['objects']if o['id']=='body.skin');loops=section(np.array(m['p']).reshape(-1,3),np.array(m['i']).reshape(-1,3),y)
 center=next((v for v in loops if v['boundsXZMm'][0][0]<0<v['boundsXZMm'][1][0]),None)
 print(json.dumps({'sexProfile':j['sexProfile'],'sourceChestPointY' if landmark=='chest' else 'sourceWaistPointY':y,'previousTaggedRawLoopMm':j['girths'][landmark+'circumference'],'independentANSURReferenceMm':p.reference,
  'regionalTorsoAtChestPoint' if landmark=='chest' else 'regionalTorsoAtWaistPoint':regional,'actualUnifiedCentralComponent':center,'allUnifiedSectionComponents':loops,
  'interpretation':'tape proxy is convex hull perimeter of horizontal torso section, not skin support hull; unified central component may include arms if cross-section components are merged; no source bra, pressure, posture or breathing equivalence'}))
if __name__=='__main__':main()
