#!/usr/bin/env python3
"""Verify Riem 2025 published Table 5 against Table 3 before using equations.
Individual records are not available. This is aggregate coherence, not refitting.
Input pdftotext -layout from publisher PDF, not OCR or raw subject data.
"""
import argparse,hashlib,json,re
from pathlib import Path
import numpy as np
def main():
 p=argparse.ArgumentParser();p.add_argument('text',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
 txt=a.text.read_text().replace('\x08','-').replace('\x01','*')
 mean=[];reg=[]
 for l in txt.splitlines():
  l=l.strip()
  m=re.match(r'([A-Za-z][A-Za-z :ﬁ\-]+?)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(?:\*+|ns)',l)
  if m and len(mean)<70:mean.append((m.group(1).strip(),*[float(m.group(i)) for i in range(2,8)]))
  m=re.match(r'(.+?)\s+(Shoulder|Elbow|Wrist|Trunk|Hip|Knee|Ankle)\s+(\d{3})\s+(Humerus|Ulna|Ribs|Pelvis|Femur|Tibia)\s+([\d.]+)\s+([\d.]+)\s+\S+\s+([-\d.]+)\s+([-\d.]+)\s+\S+\s+([-\d.]+)\s+([-\d.]+)',l)
  if m:reg.append((m.group(1).strip(),m.group(4),m.group(2),int(m.group(3)),*[float(m.group(i)) for i in range(5,11)]))
 assert len(mean)==len(reg)==70
 names=[r[0] for r in reg]
 # These source rows wrap in the PDF; preserve complete published names.
 for i,name in {8:'Infraspinatus and teres minor',21:'Deep forearm extensors',24:'Flexor carpi radialis and palmaris longus',25:'Flexor digitorum superficialis',27:'Flexor digitorum profundus',31:'Multifidus',58:'Biceps femoris long head',59:'Biceps femoris short head',61:'Gastrocnemius medial head',62:'Gastrocnemius lateral head',66:'Fibularis'}.items():names[i]=name
 rr=[]
 for i,(m,r) in enumerate(zip(mean,reg)):
  _,bone,group,n,r2,r2body,af,am,bf,bm=r
  _,avg,sd,f,fs,mv,ms=m
  # Table 3 gives per-side volume. Table 5 has up to 204 side observations.
  implied=[(mv-bm)/am,(f-bf)/af]
  rr.append({'name':names[i],'bone':bone,'group':group,'sideObservations':n,'pooledMean':avg,'pooledSD':sd,
   'sexMean':[mv,f],'sexSD':[ms,fs],'slope':[am,af],'intercept':[bm,bf],'r2Bone':r2,'r2HeightMass':r2body,
   'impliedBoneMean':implied})
 references={}
 for bone in sorted(set(r['bone'] for r in rr)):
  group=[r for r in rr if r['bone']==bone and min(r['impliedBoneMean'])>0]
  q=np.array([r['impliedBoneMean'] for r in group])
  delta=np.max(np.abs(np.log(q[:,None,:]/q[None,:,:])),axis=2)
  central=np.argmax(np.sum(delta<.12,axis=1));mask=delta[central]<.12
  ref=np.median(q[mask],axis=0)
  references[bone]={'inferredBoneMeanMl':ref.tolist(),'consistentCluster':int(mask.sum()),'positiveRows':len(q)}
 for r in rr:
  ref=np.array(references[r['bone']]['inferredBoneMeanMl'])
  pred=np.array(r['slope'])*ref+np.array(r['intercept'])
  error=pred-np.array(r['sexMean'])
  r['groupMeanPredictionMl']=pred.tolist();r['groupMeanErrorMl']=error.tolist()
  # A rounded slope and incomplete side sample can shift the inferred
  # mean. Require actual reconstructed muscle volume within both 15%
  # and one reported sex SD. Rejected rows are NEVER silently relabelled.
  r['equationAccepted']=bool(np.all(np.abs(error)/np.array(r['sexMean'])<=.15) and np.all(np.abs(error)<=np.array(r['sexSD'])))
  r['fallback']='None' if r['equationAccepted'] else 'Table 3 sex mean; local bone-relative volume factor (prior); DTI independent sensitivity check where available'
 out={'study':'Riem et al., DOI 10.1152/japplphysiol.00772.2025, Tables 3 and 5','subjectCount':102,'sexOrder':['male','female'],
  'inputTextSHA256':hashlib.sha256(a.text.read_bytes()).hexdigest(),'protocol':'infer source reference from densest positive implied bone-mean cluster in paired sex space; then verify own Table 3 group means',
  'threshold':'both sex reconstructed means within 15% and 1 sex SD; no reassignment of suspect source labels',
  'boneReferences':references,'muscles':rr}
 a.output.write_text(json.dumps(out,indent=2)+'\n')
 print('accepted',sum(r['equationAccepted'] for r in rr),'rejected',[r['name'] for r in rr if not r['equationAccepted']])
 print(references)
if __name__=='__main__':main()
