#!/usr/bin/env python3
"""Numeric open HRA left-leg sections, registered to independent bone geometry."""
import argparse,hashlib,json
from pathlib import Path
import numpy as np
from extract_female_skin_reference import mesh,tape,radial
from extract_skin_profiles import intersect
from extract_hip_skin_transition import loops,area,inside

def main():
 p=argparse.ArgumentParser();p.add_argument('dir',type=Path);p.add_argument('female',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args()
 u=json.loads(a.female.read_text());d=a.dir;skin=d/'3d-vh-f-skin.glb';knee=d/'VH_F_Knee_L.glb';v,f=mesh(skin,'VH_F_skin');F,_=mesh(knee,'VH_F_femur_L');T,_=mesh(knee,'VH_F_tibia_L');P,_=mesh(knee,'VH_F_patella_L')
 hip=np.array(u['sourceHipCenterApproxMm']);ky=(F[:,1].min()+T[:,1].max())/2
 kf=F[F[:,1]<F[:,1].min()+12];kt=T[T[:,1]>T[:,1].max()-12];kc=(np.mean(kf,0)+np.mean(kt,0))/2;kc[1]=ky
 distal=T[T[:,1]<T[:,1].min()+15];ac=distal.mean(0);ac[1]=T[:,1].min()+6
 rows=[];n=64
 for y in np.arange(ac[1]-24,u['sourceCrotchY']-2,5):
  axis=(kc if y>=kc[1] else ac);high=(hip if y>=kc[1] else kc);t=(y-axis[1])/(high[1]-axis[1]);centerBone=axis+(high-axis)*t
  seg=intersect(v,f,np.array([0.,y,0.]),np.array([0.,1.,0.]),np.array([1.,0,0]),np.array([0.,0,1.]));ll=loops(seg,tol=.004)
  ll=[q for q in ll if area(q)>500 and q[:,0].mean()>10 and abs(q[:,0].mean()-centerBone[0])<110]
  ll=[q for q in ll if not any(area(w)>area(q)*1.001 and inside(w,q[0])for w in ll)]
  if not ll:continue
  q=max(ll,key=area);lo=q.min(0);hi=q.max(0);center=(lo+hi)/2;A,B=(hi-lo)/2
  rr=[]
  for i in range(n):
   theta=2*np.pi*i/n;ell=1/np.sqrt((np.cos(theta)/A)**2+(np.sin(theta)/B)**2);rr.append(radial(q,center,theta)/ell)
  rows.append({'yMm':float(y),'segment':'thigh'if y>=kc[1]else'calf','fraction':float(1-t),'halfBreadthMm':float(A),'halfDepthMm':float(B),'centerXZMm':center.tolist(),'skeletalAxisXZMm':centerBone[[0,2]].tolist(),'offsetNormalized':((center-centerBone[[0,2]])/[A,B]).tolist(),'tapeProxyMm':tape(q),'areaMm2':float(area(q)),'radialFactors':[round(x,6)for x in rr]})
 def stat(x):return {'n':len(x),'positive99':float(np.quantile(x,.99)),'positiveMax':float(np.max(x)),'negative01':float(np.quantile(x,.01)),'negativeMin':float(np.min(x))}
 angular=[];axial=[];dirs=np.c_[np.cos(2*np.pi*np.arange(n)/n),np.sin(2*np.pi*np.arange(n)/n)];world=[];R=[];Y=[]
 for q in rows:
  A,B=q['halfBreadthMm'],q['halfDepthMm'];r=np.array(q['radialFactors'])/np.sqrt((dirs[:,0]/A)**2+(dirs[:,1]/B)**2);p=dirs*r[:,None];l=np.roll(p,1,axis=0);h=np.roll(p,-1,axis=0);angular.extend(((p-(l+h)/2)*dirs).sum(1)*np.sqrt(A*B)/(np.maximum(.01,np.linalg.norm(p-l,axis=1))*np.maximum(.01,np.linalg.norm(p-h,axis=1))));world.append(p+q['centerXZMm']);R.append(np.sqrt(A*B));Y.append(q['yMm'])
 for i in range(1,len(rows)-1):
  h=Y[i]-Y[i-1];g=Y[i+1]-Y[i];chord=(world[i-1]*g+world[i+1]*h)/(h+g);axial.extend(((world[i]-chord)*dirs).sum(1)*R[i]/(h*g))
 out={'source':'HRA female skin v1.3, left knee v1.1; CC BY 4.0; single reference, left leg; source posture and body composition not a population prior.', 'files':{q.name:hashlib.sha256(q.read_bytes()).hexdigest()for q in[skin,knee]},'hipProxyMm':hip.tolist(),'kneeJointProxyMm':kc.tolist(),'ankleJointProxyMm':ac.tolist(),'sourcePatellaSuperiorY':float(P[:,1].max()),'curvature':{'angular':stat(angular),'axial':stat(axial)},'rows':rows}
 a.report.write_text(json.dumps(out,indent=2)+'\n');runtime={'hipY':float(hip[1]),'kneeY':float(kc[1]),'ankleY':float(ac[1]),'patellaSuperiorY':float(P[:,1].max()),'curvature':out['curvature'],'rows':[[q['fraction'],q['halfBreadthMm'],q['halfDepthMm'],*q['offsetNormalized'],q['tapeProxyMm'],q['radialFactors']]for q in rows],'segments':[q['segment']for q in rows]}
 a.runtime.write_text('// Numeric HRA female source leg profile, see docs/anatomy/female-leg-reference.json.\nexport const FEMALE_LEG_REFERENCE='+json.dumps(runtime,separators=(',',':'))+' as const;\n')
 print('source',hip,kc,ac,'rows',len(rows),'curvature',out['curvature'])
if __name__=='__main__':main()
