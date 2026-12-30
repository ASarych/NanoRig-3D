"""Independent actual local LD/TM/PM cortical insertions and tendon contact.
Uses only one emitted posterior witness; no geometry generation."""
import gzip,json,sys,itertools
import numpy as np
from check_back_witness import Mesh
def main():
 j=json.load(gzip.open(sys.argv[1],'rt'))
 if len(sys.argv)>2:
  overlay=json.load(open(sys.argv[2]));changes={o['id']:o for o in overlay['objects']};assert set(changes)<={o['id']for o in j['objects']};j['objects']=[changes.get(o['id'],o)for o in j['objects']]
  for q in j['muscleWitness']:
   if q['id']=='left.muscle.latissimus_dorsi':q['reference']={**q.get('reference',{}),**overlay['reference']}
 m={o['id']:Mesh(o)for o in j['objects'] if o['id'] in ['left.humerus','left.scapula','left.clavicle']or any(w in o['id']for w in ['latissimus_dorsi','teres_major','teres_minor','pectoralis_major','deltoid','infraspinatus','supraspinatus','subscapularis','serratus_anterior'])}
 names=['latissimus_dorsi','teres_major','pectoralis_major'];h=m['left.humerus'];actual={}
 for name in names:
  id='left.muscle.'+name
  q=next(o for o in j['muscleWitness']if o['id']==id);p=np.asarray(q['insertion']['point']);d=np.linalg.norm(h.v-p,axis=1);actual[name]={'pointMm':p.tolist(),'exactCortexVertex':bool(np.any(d==0)),'nearestVertexMm':float(d.min()),'targetMl':q['targetMl'],'actualMl':q['actualMl'],'reference':q.get('reference')}
 points={k:np.asarray(q['pointMm'])for k,q in actual.items()};pairs={a+'/'+b:float(np.linalg.norm(points[a]-points[b]))for a,b in itertools.combinations(names,2)}
 keys=set(m);focus=[k for k in m if k.startswith('left.muscle.latissimus_dorsi')or k.startswith('left.muscle.teres_major')or k.startswith('left.muscle.pectoralis_major')and '.tendon' in k]
 contacts=[]
 for a,b in itertools.combinations(m,2):
  if not(a in focus or b in focus):continue
  if (a.split('.tendon')[0]==b.split('.tendon')[0]):continue # intended muscle–own tendon continuation
  A,B=m[a],m[b]
  if np.any(A.hi<B.lo)or np.any(B.hi<A.lo):continue
  x,n,d=B.test(A.v,lim=120);y,k,e=A.test(B.v,lim=120)
  contacts.append({'a':a,'b':b,'samples':n+k,'hitsGT0.1mm':x+y,'maxDepthMm':max(d,e)})
 print(json.dumps({'attachments':actual,'centerDistancesMm':pairs,'humerusTopology':h.topology(),'tendonTopology':{k:v.topology()for k,v in m.items()if v.kind=='tendon'},'contacts':sorted(contacts,key=lambda q:-q['maxDepthMm'])},indent=2))
if __name__=='__main__':main()
