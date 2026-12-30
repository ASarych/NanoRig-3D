#!/usr/bin/env python3
"""Independent actual RF cross-section and taper differential, same bones."""
import hashlib,json,sys
import numpy as np
from extract_skin_profiles import intersect
from extract_hip_skin_transition import loops,area
def unit(v):return v/np.linalg.norm(v)
def model(j,common=None):
 b=j['body'];origin=np.array(b['hip']);end=np.array(b['knee']);axis=unit(end-origin);lat=unit(np.array([1.,0.,0.])-axis*axis[0]);ap=unit(np.cross(axis,lat));length=np.linalg.norm(end-origin)
 if ap[2]<0:ap=-ap
 obj=next(x for x in j['objects']if x['id']=='left.muscle.rectus_femoris');v=np.array(obj['p']).reshape(-1,3);f=np.array(obj['i']).reshape(-1,3);t=(v-origin)@axis
 axial=[float(t.min()),float(t.max())];bounds=axial if common is None else common
 def section(distance):
  plane=origin+axis*distance;d=t-distance
  ll=[q for q in loops(intersect(v,f,plane,axis,lat,ap),tol=.015)if area(q)>.1] if d.min()<0<d.max() else []
  return {'boneFraction':float(distance/length),'areaMm2':float(sum(area(q)for q in ll)),'components':len(ll)}
 rows=[]
 for q in np.arange(.05,1,.05):
  rows.append({'bellyFraction':round(float(q),2),**section(bounds[0]+q*(bounds[1]-bounds[0]))})
 peak=max(rows,key=lambda q:q['areaMm2']);near=lambda x:min(rows,key=lambda q:abs(q['bellyFraction']-x))['areaMm2']
 bones={q['id']:hashlib.sha256(np.asarray(q['p'],dtype='<f4').tobytes()+np.asarray(q['i'],dtype='<u4').tobytes()).hexdigest()for q in j['objects']if q['kind']=='bone'}
 return {'model':j['model'],'params':j['params'],'bones':bones,'rectusFemoralAxisMm':float(length),'actualBellyAxialRangeMm':axial,'commonBaselineBellyAxialRangeMm':bounds,'rectusFemoralWitness':next(x for x in j['witness']if x['id']==obj['id']),'quadWitness':j['witness'],'sections':rows,'peak':peak,'proximalMidDistalMm2':[near(.2),near(.5),near(.8)],'taperRelativeToPeak':[near(.1)/peak['areaMm2'],near(.9)/peak['areaMm2']],'fixedBoneSections':[section(q*length)for q in [.2,.5,.8]]}
j=[json.loads(s)for s in sys.stdin if s.strip()];assert len(j)==2
a=model(j[0]);b=model(j[1],a['actualBellyAxialRangeMm']);assert a['bones']==b['bones'] and a['params']==b['params']
result={'sameBonesAndComposition':True,'profiles':[a,b],'commonBaselineBellyProximalMidDistalAreaRatios':[y/x if x else None for x,y in zip(a['proximalMidDistalMm2'],b['proximalMidDistalMm2'])],'rectusVolumeRatio':b['rectusFemoralWitness']['actualMl']/a['rectusFemoralWitness']['actualMl']}
print(json.dumps(result,indent=2))
