#!/usr/bin/env python3
"""Independent physical horizontal sections of actual emitted unified skin.
The shoulder breadth is a bideltoid proxy; pelvis breadth excludes hands.
The lower front contour is gross neutral midline only, no genital details.
"""
import argparse,gzip,json
from pathlib import Path
import numpy as np
from check_chest_measurement import section

def data(path):
 with gzip.open(path,'rt') as f:j=json.load(f)
 skin=next(q for q in j['objects'] if q['id']=='body.skin');v=np.array(skin['p']).reshape(-1,3);tri=v[np.array(skin['i']).reshape(-1,3)]
 f=np.array(skin['i']).reshape(-1,3)
 ty=tri[:,:,1];lo=ty.min(1);hi=ty.max(1)
 def cut(y):
  a=tri[(lo<y)&(hi>=y)];d=a[:,:,1]-y;out=[];num=[]
  for x,z in [(0,1),(1,2),(2,0)]:
   use=(d[:,x]<0)!=(d[:,z]<0)
   q=a[use,x]+(d[use,x]/(d[use,x]-d[use,z]))[:,None]*(a[use,z]-a[use,x])
   out.extend(q[:,[0,2]]);num.extend(np.where(use)[0])
  by={}
  for i,q in zip(num,out):by.setdefault(i,[]).append(q)
  return np.array([q for q in by.values() if len(q)==2]).reshape(-1,2,2)
 def xbounds(y,central=False):
  s=cut(y).reshape(-1,2)
  if central:
   q=next((q for q in reversed(section(v,f,y)) if q['boundsXZMm'][0][0]<0<q['boundsXZMm'][1][0]),None)
   return [q['boundsXZMm'][0][0],q['boundsXZMm'][1][0]] if q else None
  return [float(s[:,0].min()),float(s[:,0].max())] if len(s) else None
 shoulder=j['body']['left']['shoulder'][1]
 sr=[(y,xbounds(y)) for y in np.arange(shoulder-35,shoulder+41,5)]
 sb=[{'breadthMm':q[1]-q[0],'yMm':float(y)}for y,q in sr if q]
 hip=j['body']['left']['hip'][1];crotch=j['landmarks']['crotchY'];crest=j['superiorIliacCrestY']
 pb=[{'breadthMm':q[1]-q[0],'yMm':float(y)}for y in np.arange(crotch+6,crest+2,5) if (q:=xbounds(y,True))]
 mid=[]
 for off in range(8,89,10):
  y=crotch+off;s=cut(y);a=s[:,0];b=s[:,1];g=(a[:,0]*b[:,0]<0)&(abs(a[:,0])+abs(b[:,0])>1e-6)
  z=a[g,1]+(b[g,1]-a[g,1])*(-a[g,0])/(b[g,0]-a[g,0])
  mid.append({'aboveCrotchMm':off,'frontRelativeHipMm':float(z.max()-j['body']['left']['hip'][2])if len(z) else None})
 leg=j['body']['left'];regions={}
 for name,a,b in [('thigh',leg['knee'][1]+25,crotch-25),('calf',leg['ankle'][1]+30,leg['knee'][1]-25)]:
  rows=[]
  for y in np.linspace(a,b,28):
   jointA,jointB=(leg['knee'],leg['hip'])if y>=leg['knee'][1]else(leg['ankle'],leg['knee'])
   t=(y-jointA[1])/(jointB[1]-jointA[1]);boneX=jointA[0]*(1-t)+jointB[0]*t
   options=[q for q in section(v,f,y)if q['boundsXZMm'][0][0]>=-0.01 and q['boundsXZMm'][1][0]>0]
   if options:
    q=min(options,key=lambda q:abs((q['boundsXZMm'][0][0]+q['boundsXZMm'][1][0])/2-boneX));lo,hi=q['boundsXZMm'];rows.append([float(y),hi[0],lo[0],hi[1],lo[1]])
  if len(rows)<3:regions[name]={'samples':len(rows),'failure':'no isolated reliable leg loop'};continue
  q=np.array(rows);axial=(q[2:,1:]-2*q[1:-1,1:]+q[:-2,1:])/2
  regions[name]={'axialSagittaRmsMm':np.sqrt(np.mean(axial**2,axis=0)).tolist(),'maxSagittaMm':np.max(abs(axial),axis=0).tolist(),
    'maxBreadthMm':float(np.max(q[:,1]-q[:,2])),'maxDepthMm':float(np.max(q[:,3]-q[:,4])),'samples':len(q)}
 tape={};r=next(q for q in j['diagnostics']['rings'] if q['id']=='left.leg');targets=j['diagnostics'].get('legWitness',{}).get('sourceTargets',{})
 for ring in r['rings']:
  if ring.get('tag') not in targets:continue
  y=ring['p'][1];c=ring['p'][0];options=[q for q in section(v,f,y) if q['boundsXZMm'][0][0]>=-0.01 and q['boundsXZMm'][1][0]>0]
  if options:
   q=min(options,key=lambda q:abs((q['boundsXZMm'][0][0]+q['boundsXZMm'][1][0])/2-c));tape[ring['tag']]={'yMm':y,'targetMm':targets[ring['tag']],'actualMm':q['tapeProxyMm'],'boundsXZMm':q['boundsXZMm']}
 layers={}
 for part in j['diagnostics']['rings']:
  rings=part['rings'];N=len(rings[0]['radial']);theta=2*np.pi*np.arange(N)/N
  dirs=np.array([np.cos(theta)[:,None]*np.array(q['u'])+np.sin(theta)[:,None]*np.array(q['v'])for q in rings]);rad=np.array([q['radial']for q in rings]);P=np.array([q['p']for q in rings])[:,None,:]+dirs*rad[:,:,None]
  ip=np.maximum(0,np.arange(len(rings))-1);inn=np.minimum(len(rings)-1,np.arange(len(rings))+1);axial=P[inn]-P[ip];angular=np.roll(P,-1,axis=1)-np.roll(P,1,axis=1);normal=np.cross(axial,angular);length=np.linalg.norm(normal,axis=2)
  c=np.maximum(.45,np.divide(np.abs(np.sum(normal*dirs,axis=2)),length,out=np.ones_like(length),where=length>1e-8));support=np.array([q['support']for q in rings]);cutis=np.array([q['skinNormal']for q in rings]);sat=np.array([q.get('minimumSAT')or np.maximum(.12,np.array(q['nominalSAT'])*.3).tolist()for q in rings]);res=rad-support-.07-(cutis+sat)/c
  layers[part['id']]={'samples':int(res.size),'underMinimumByOverPoint1mm':int(np.sum(res<-.1)),'maxShortfallMm':float(max(0,-res.min())),'p01ClearanceMm':float(np.quantile(res,.01))}
 def enclosed_litres(obj):
  p=np.array(obj['p']).reshape(-1,3);t=p[np.array(obj['i']).reshape(-1,3)]-p[0];return float(abs(np.einsum('ij,ij->i',t[:,0],np.cross(t[:,1],t[:,2])).sum())/6e6)
 bodyVolume=enclosed_litres(skin);head=next((q for q in j['objects']if q['id']=='head.skin'),None);headVolume=enclosed_litres(head)if head else None;inv=j.get('bodyInverse')or{};mass=inv.get('predicted',{}).get('weightkg');pct=inv.get('bodyFatPercentPrior');expected=mass*(pct/100/.90+(1-pct/100)/1.10)if mass and pct else None
 volumeWitness={'bodyShellLitres':bodyVolume,'headShellSignedVolumeLitres':headVolume,'sumShellUpperProxyLitres':bodyVolume+(headVolume or 0),'massKg':mass,'fatPctPrior':pct,'twoComponentTissueVolumeLitres':expected,'interpretation':'two-component volume is a mass-based prior, excludes respiratory/gastrointestinal gas; separate head/body shells overlap at neck and may not be equivalent to whole living volume'}
 return {'bodyVolumeWitness':volumeWitness,'localMinimumTissueWitness':layers,'legTapeProxies':tape,'shoulderBideltProxy':max(sb,key=lambda q:q['breadthMm']),'largestPelvisBreadth':max(pb,key=lambda q:q['breadthMm']),
         'grossLowerFront':mid,'legSections':regions,'skinBending':j['diagnostics'].get('skinBending'),
         'statureMm':j['statureMm'],'boneShoulderWidth':j['diagnostics'].get('shoulderWidth')}

def main():
 p=argparse.ArgumentParser();p.add_argument('cases',type=Path,nargs='+');a=p.parse_args();print(json.dumps({str(q.name):data(q)for q in a.cases},indent=2))
if __name__=='__main__':main()
