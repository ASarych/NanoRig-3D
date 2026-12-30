"""Blender background: verify routed tissue vertices against actual exported skin.
Usage: blender -b -P this.py -- profile.json.gz tendon-points.json output.json
Nearest surface >3 mm exterior is counted, matching the preview witness tolerance.
"""
import json,gzip,sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree
profile,tendons,out=sys.argv[sys.argv.index('--')+1:]
with gzip.open(profile,'rt')as f:j=json.load(f)
s=next(x for x in j['objects']if x['id']=='body.skin');p=s['p'];i=s['i'];vertices=[Vector(p[k:k+3])for k in range(0,len(p),3)];faces=[i[k:k+3]for k in range(0,len(i),3)];tree=BVHTree.FromPolygons(vertices,faces,all_triangles=True)
result=[]
data=json.load(open(tendons))
for m in data['routes']:
 points=m['points'];outside=0;worst=0
 for k in range(0,len(points),3):
  q=Vector(points[k:k+3]);loc,normal,index,distance=tree.find_nearest(q)
  if loc is not None and (q-loc).dot(normal)>0 and distance>3:outside+=1;worst=max(worst,distance)
 result.append({'id':m['id'],'samples':len(points)//3,'outsideOver3mm':outside,'worstMm':worst})
with open(out,'w')as f:json.dump({'method':'Signed nearest outward triangle distance; independent actual generated body skin, 3 mm threshold; no tendon-to-bone collision claim', 'routes':result,'samples':sum(q['samples']for q in result),'outside':sum(q['outsideOver3mm']for q in result),'maxOutsideMm':max(q['worstMm']for q in result)},f,indent=2)
