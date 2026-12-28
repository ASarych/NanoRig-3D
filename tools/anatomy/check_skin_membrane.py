"""Measure actual Cartesian emitted ring longitudinal roughness, not
a radial-coordinate proxy. Retain localized navel and joined chest caveats."""
import argparse,gzip,json
from pathlib import Path
import numpy as np
from check_chest_measurement import measure,section,perim
def points(r):
 p=np.array([q['p']for q in r]);a=np.array([q['radial']for q in r]);n=a.shape[1]
 u=np.array([q.get('u',[1,0,0])for q in r]);v=np.array([q.get('v',[0,0,1])for q in r]);theta=np.arange(n)*2*np.pi/n
 d=u[:,None,:]*np.cos(theta)[None,:,None]+v[:,None,:]*np.sin(theta)[None,:,None]
 return p[:,None,:]+a[:,:,None]*d
def roughness(rows,navel,lo,hi):
 p=points(rows);v0=p[1:-1]-p[:-2];v1=p[2:]-p[1:-1];l0=np.linalg.norm(v0,axis=-1);l1=np.linalg.norm(v1,axis=-1)
 angle=np.degrees(np.arccos(np.clip(np.sum(v0*v1,axis=-1)/np.maximum(1e-9,l0*l1),-1,1)));w=(l0+l1)/2
 center=p[1:-1];y=center[:,:,1];x=center[:,:,0];theta=np.arange(p.shape[1])*2*np.pi/p.shape[1]
 main=(y>=lo)&(y<=hi);localFeature=(abs(y-navel)<16)&(abs(x)<13)&(np.sin(theta)[None,:]>0)
 group={'centralTorso':main&~localFeature,'frontWaistBand':main&~localFeature&(abs(y-navel)<36)&(np.sin(theta)[None,:]>.28)}
 out={}
 for name,mask in group.items():
  a=angle[mask];s=w[mask]
  if len(a):
   # Angular tangent jumps at consecutive world-coordinate stations.
   # Also normalize each total turn by actual contour segment length.
   out[name]={'samples':len(a),'p95TurnDeg':float(np.quantile(a,.95)),'maxTurnDeg':float(a.max()),'weightedRmsTurnDeg':float(np.sqrt(np.sum(a*a*s)/np.sum(s))),
   'weightedRmsCurvatureDegPerMm':float(np.sqrt(np.sum((a/np.maximum(.5,s))**2*s)/np.sum(s)))}
 return out
def skin_section(j,target,name,reference):
 key='chestReferenceY'if name=='chest' else 'navelReferenceY';y=j['landmarks'][key];r=next(q['rings']for q in j['diagnostics']['rings']if q['id']=='torso')
 i=next(k for k,q in enumerate(r)if q['p'][1]>=y);a,b=r[i-1],r[i];t=(y-a['p'][1])/(b['p'][1]-a['p'][1]);rad=(1-t)*np.array(a['radial'])+t*np.array(b['radial']);z=(1-t)*a['p'][2]+t*b['p'][2];ang=2*np.pi*np.arange(len(rad))/len(rad);q=rad[:,None]*np.c_[np.cos(ang),np.sin(ang)]+[0,z]
 obj=next(o for o in j['objects']if o['id']=='body.skin');loops=section(np.array(obj['p']).reshape(-1,3),np.array(obj['i']).reshape(-1,3),y);center=next((x for x in loops if x['boundsXZMm'][0][0]<0<x['boundsXZMm'][1][0]),None)
 return {'sourceLandmarkY':y,'sourceTargetMm':reference,'regional':{**measure(q),'rawLoopMm':perim(q)},'unifiedCentral':center,'sectionComponents':len(loops)}
def main():
 p=argparse.ArgumentParser();p.add_argument('before',type=Path);p.add_argument('after',nargs='+',type=Path);a=p.parse_args()
 baseline={}
 for line in gzip.open(a.before,'rt'):
  q=json.loads(line);baseline[q['sexProfile']]={'rings':q['diagnostics']['rings'][0]['rings'],'sourceTargets':q['sourceTargets'],'girths':q['girths']}
 result={}
 for path in a.after:
  with gzip.open(path,'rt')as f:j=json.load(f)
  sex=j['sexProfile'];base=baseline[sex];rings=next(q['rings']for q in j['diagnostics']['rings']if q['id']=='torso');navel=j['diagnostics']['navel']['y'];lo=j['body']['pelvis'][1]+35;hi=j['body']['thoraxTop'][1]-35
  result[sex]={'beforeRoughness':roughness(base['rings'],navel,lo,hi),'afterRoughness':roughness(rings,navel,lo,hi),'beforeTaggedRaw':base['girths'],'afterTaggedRaw':j['girths'],'sections':{name:skin_section(j,None,name,base['sourceTargets'][name+'circumference'])for name in ['waist','chest']},
   'gluteal':j['diagnostics'].get('gluteal'),'coverage':j['diagnostics']['coverage'],'skin':j['diagnostics']['skin'],'fat':j['diagnostics']['fat'],'axilla':j['diagnostics']['axilla'],'midline':j['diagnostics']['midline'],'navel':j['diagnostics']['navel'],'mammary':j['diagnostics'].get('mammary'),'garments':j['diagnostics']['garments'],'maxNormalSupportResidualMm':max(q['maxSupportResidualMm']for p in j['diagnostics']['rings']for q in p['rings'])}
 print(json.dumps(result,indent=2))
if __name__=='__main__':main()
