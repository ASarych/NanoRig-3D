"""Independent sparse actual posterior mesh parity, distance and topology.
The projected KD-tree rejects triangles by a conservative enclosing radius;
neither a nearest-vertex shortcut nor a sampled claim of exact disjointness.
"""
import gzip,json,sys,itertools
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from check_hip_contacts import closest_triangle_distance
D=np.array([1.,.019,.031])
def project(p): return p[...,1:]-p[...,:1]*D[1:]
class Mesh:
 def __init__(self,o):
  self.id=o['id'];self.kind=o['kind'];self.v=np.asarray(o['p']).reshape(-1,3);self.f=np.asarray(o['i']).reshape(-1,3)
  self.lo=self.v.min(0);self.hi=self.v.max(0);self.trees=None
 def prepare(self):
  if self.trees is not None:return
  t=self.v[self.f];c=t.mean(1);p=project(t);pc=p.mean(1)
  self.trees=(cKDTree(pc),float(np.max(np.linalg.norm(p-pc[:,None],axis=2))),cKDTree(c),float(np.max(np.linalg.norm(t-c[:,None],axis=2))),cKDTree(self.v))
 def test(self,p,lim=40):
  p=p[((p>self.lo)&(p<self.hi)).all(1)]
  if len(p)>lim:p=p[np.linspace(0,len(p)-1,lim,dtype=int)]
  if not len(p):return 0,0,0
  self.prepare();pt,pr,ct,cr,vt=self.trees;hits=[]
  for q,ids in zip(p,pt.query_ball_point(project(p),pr+1e-6)):
   if not ids:continue
   tri=self.v[self.f[ids]];a=tri[:,0];e=tri[:,1]-a;g=tri[:,2]-a;h=np.cross(D,g);det=np.einsum('ij,ij->i',e,h)
   use=abs(det)>1e-8;a,e,g,h,det=a[use],e[use],g[use],h[use],det[use]
   s=q-a;u=np.einsum('ij,ij->i',s,h)/det;cross=np.cross(s,e);v=(cross@D)/det;t=np.einsum('ij,ij->i',cross,g)/det
   if np.count_nonzero((u>=0)&(v>=0)&(u+v<=1)&(t>1e-6))%2:
    upper=vt.query(q)[0];near=ct.query_ball_point(q,upper+cr+1e-6)
    dep=closest_triangle_distance(q,self.v,self.f[near])
    if dep>.1:hits.append(dep)
  return len(hits),len(p),max(hits,default=0)
 def topology(self):
  f=self.f;edges=np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1)
  unique,n=np.unique(edges,axis=0,return_counts=True)
  graph=coo_matrix((np.ones(len(unique),dtype=np.int8),(unique[:,0],unique[:,1])),shape=(len(self.v),len(self.v))).tocsr()
  ncomp,lab=connected_components(graph,directed=False);sizes=np.bincount(lab)
  return {'vertices':len(self.v),'triangles':len(f),'nonTwoIncidentEdges':int(np.sum(n!=2)),'components':ncomp,'componentsGE100Vertices':int(np.sum(sizes>=100)),'largestComponents':sorted(sizes.tolist(),reverse=True)[:8]}
def main():
 j=json.load(gzip.open(sys.argv[1],'rt'));meshes=[Mesh(o) for o in j['objects']]
 names={'multifidus','erector_spinae','rhomboid','levator_scapulae','latissimus_dorsi','trapezius','posterior'}
 focus=lambda a:a.id.split('.')[-1] in names
 report={'topology':{m.id:m.topology() for m in meshes if focus(m)},'contacts':{}}
 for scope in ('layer-bone','layer-muscle','fascia-soft'):
  n=h=0;bad=[];pairs=0
  for a,b in itertools.combinations(meshes,2):
   if not (focus(a) or focus(b)) or np.any(a.hi<b.lo) or np.any(b.hi<a.lo):continue
   ks={a.kind,b.kind}
   if scope=='layer-bone' and 'bone' not in ks:continue
   if scope=='layer-muscle' and ks!={'muscle'}:continue
   if scope=='fascia-soft' and ks!={'fascia','muscle'}:continue
   x,c,d=b.test(a.v);y,k,e=a.test(b.v);n+=c+k;h+=x+y;pairs+=1
   if x+y:bad.append({'a':a.id,'b':b.id,'hits':x+y,'depthMm':max(d,e)})
  report['contacts'][scope]={'AABBPairs':pairs,'samples':n,'hitsGT0.1mm':h,'worst':sorted(bad,key=lambda q:-q['depthMm'])[:10]}
 print(json.dumps(report,indent=2))
if __name__=='__main__':main()
