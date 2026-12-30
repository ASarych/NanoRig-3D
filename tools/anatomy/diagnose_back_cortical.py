"""Localize actual existing P52 bone interpenetration relative to original
source axial stations. Sparse ray parity + exact triangle depth; no mesh generation.
"""
import gzip,json,sys
import numpy as np
from check_back_witness import Mesh,D,project,closest_triangle_distance

def hits(a,b,levels,lim=180):
 p=a.v[((a.v>b.lo)&(a.v<b.hi)).all(1)]
 if len(p)>lim:p=p[np.linspace(0,len(p)-1,lim,dtype=int)]
 if not len(p):return {'samples':0,'hits':[]}
 b.prepare();pt,pr,ct,cr,vt=b.trees;out=[]
 for q,ids in zip(p,pt.query_ball_point(project(p),pr+1e-6)):
  if not ids:continue
  tri=b.v[b.f[ids]];v=tri[:,0];e=tri[:,1]-v;g=tri[:,2]-v;h=np.cross(D,g);det=np.einsum('ij,ij->i',e,h)
  use=abs(det)>1e-8;v,e,g,h,det=v[use],e[use],g[use],h[use],det[use]
  s=q-v;u=np.einsum('ij,ij->i',s,h)/det;cross=np.cross(s,e);w=(cross@D)/det;t=np.einsum('ij,ij->i',cross,g)/det
  if np.count_nonzero((u>=0)&(w>=0)&(u+w<=1)&(t>1e-6))%2:
   upper=vt.query(q)[0];near=ct.query_ball_point(q,upper+cr+1e-6);dep=closest_triangle_distance(q,b.v,b.f[near])
   if dep>.1:
    y=levels[np.argmin(abs(levels-q[1]))];out.append({'pointMm':q.tolist(),'depthMm':dep,'nearestOriginalStationYmm':float(y),'stationDistanceMm':float(abs(y-q[1]))})
 return {'samples':len(p),'hits':sorted(out,key=lambda q:-q['depthMm'])}
def main():
 j=json.load(gzip.open(sys.argv[1],'rt'));r=json.load(open(sys.argv[2]));src=json.load(open(sys.argv[3]));m={o['id']:Mesh(o)for o in j['objects'] if o['id'] in ['L4','L5','sacrum','left.muscle.multifidus','left.muscle.erector_spinae']}
 sac=m['sacrum'];a=[(q['yMm'],sac.lo[1]+(.25 if q['bone']=='sacrumLower' else .75)*(sac.hi[1]-sac.lo[1]) if q['bone'].startswith('sacrum')else r['levels'][q['bone']]['center'][1]) for q in src['sourceBodyAnchors']if q['bone'].startswith('sacrum')or q['bone'].startswith('L')]
 ax,ay=np.array(a).T;sy=[q['sourceY']for q in src['rows'] if ax.min()<=q['sourceY']<=ax.max()];levels=np.interp(sy,ax,ay)
 report={'sourceStationYmm':levels.tolist(),'pairs':{}}
 for bone,soft in [('L5','multifidus'),('L4','multifidus'),('sacrum','multifidus'),('sacrum','erector_spinae')]:
  b=m[bone];s=m['left.muscle.'+soft];one=hits(s,b,levels);two=hits(b,s,levels)
  report['pairs'][bone+'/'+soft]={'muscleVerticesInsideBone':one,'boneVerticesInsideMuscle':two}
 print(json.dumps(report,indent=2))
if __name__=='__main__':main()
