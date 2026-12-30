#!/usr/bin/env python3
"""BodyParts3D numeric upper torso sheets and deltoid sectors."""
import argparse,json
from pathlib import Path
import numpy as np
from extract_trunk_muscles import obj,near,body_center,strip,unit
from extract_muscle_sections import oriented_segments

def volume(v,f):
 q=v[f];return float(abs(np.einsum('ij,ij->i',q[:,0],np.cross(q[:,1],q[:,2])).sum()/6)/1000)
def intervals(seg,ang):
 if not len(seg):return []
 a,b=seg[:,0],seg[:,1];e=b-a;u=np.array([np.cos(ang),np.sin(ang)]);det=u[0]*e[:,1]-u[1]*e[:,0];ok=abs(det)>1e-9;a=a[ok];e=e[ok];det=det[ok]
 t=(a[:,0]*e[:,1]-a[:,1]*e[:,0])/det;h=(a[:,0]*u[1]-a[:,1]*u[0])/det
 hits=np.unique(np.round(t[(t>=0)&(h>=0)&(h<=1)],4));hits.sort()
 if len(hits)%2:hits=np.r_[0.,hits]
 return [(float(hits[j]),float(hits[j+1]))for j in range(0,len(hits)-1,2)if hits[j+1]-hits[j]>.05]
def union(q):
 out=[]
 for x,y in sorted(q):
  if out and x<=out[-1][1]+.001:out[-1][1]=max(out[-1][1],y)
  else:out.append([x,y])
 return out

def combined_strip(meshes,anchors,skin):
 # Actual union of source atomic part radial intervals: do not add
 # overlapping thicknesses or fill physically empty radial gaps.
 old={r[0]:r for r in skin['anchors']};ys=[q[1]for q in anchors];zs=[q[2]for q in anchors];ys4=[old[q[0]][1]for q in anchors]
 from extract_trunk_muscles import interp
 skinY=[q[0]for q in skin['rows']];sd=[q[1]for q in skin['rows']];so=[q[2]for q in skin['rows']]
 angles=np.linspace(-np.pi/2,np.pi/2,97);tr=[v[f][:,:,[1,0,2]]for v,f in meshes];allY=np.concatenate([v[:,1]for v,f in meshes]);lo,hi=np.quantile(allY,[.008,.992]);rows=[]
 for y in np.linspace(lo,hi,max(24,int((hi-lo)/12)+1)):
  y4=interp(y,ys,ys4);cz=interp(y,ys,zs)+float(np.interp(y4,skinY,sd))*float(np.interp(y4,skinY,so));segs=[oriented_segments(t,y)for t in tr]
  for seg in segs:
   if len(seg):seg[:,:,1]-=cz
  vals=[];total=0.
  for ang in angles:
   ii=union([z for seg in segs for z in intervals(seg,ang)]);total+=sum(b*b-a*a for a,b in ii)
   vals.append((ii[-1][0],ii[-1][1])if ii else None)
  runs=[];run=[]
  for i,val in enumerate(vals):
   if val:run.append(i)
   elif run:runs.append(run);run=[]
  if run:runs.append(run)
  if not runs:continue
  weight=lambda q:sum(vals[i][1]**2-vals[i][0]**2 for i in q);good=max(runs,key=weight)
  if len(good)<3:continue
  coverage=weight(good)/max(.001,total);u=np.linspace(good[0],good[-1],25)
  radial=[[float(np.interp(j,good,[vals[k][0]for k in good])),float(np.interp(j,good,[vals[k][1]-vals[k][0]for k in good]))]for j in u]
  rows.append({'sourceY':float(y),'sourceCenterZ':cz,'angleRangeRad':[float(angles[good[0]]),float(angles[good[-1]])],'radialInnerAndThicknessMm':radial,'retainedAngularAreaFraction':float(coverage),'accepted':bool(coverage>=.85)})
 return rows

def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('trunk',type=Path);p.add_argument('skin',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args()
 def get(id):return obj(a.source/(id+'.obj'))
 r=json.loads(a.trunk.read_text());anchor=r['targets']['Latissimus dorsi']['sheet']['sourceBodyAnchors'];anchor+=[['sixth cervical vertebra',*body_center(*get('FMA12524'))],['third cervical vertebra',*body_center(*get('FMA12521'))]];skin=json.loads(a.skin.read_text())['longitudinal']
 rib=get('FMA8202')[0];scap=get('FMA13396')[0];clav=get('FMA13323')[0];humerus,hf=get('FMA23131')
 targets={};combined={}
 groups={'Trapezius':[('ascending','FMA33583',scap),('transverse','FMA33585',scap),('descending','FMA33587',np.concatenate([scap,clav]))],
         'Pectoralis major':[('clavicular','FMA34691',humerus),('sternocostal','FMA79980',humerus),('abdominal','FMA45875',humerus)]}
 for name,items in groups.items():
  parts=[]
  for label,id,bone in items:
   v,f=get(id);outer=v[v[:,0]>=np.percentile(v[:,0],85)];ins,d=near(outer,bone);rows=strip(v,f,anchor,skin)
   parts.append({'part':label,'id':id,'sourceVolumeMl':volume(v,f),'sourceInsertionMm':ins.tolist(),'sourceInsertionDistanceMm':d,'rows':rows})
   print(name,label,len(rows),'min retained',round(min(q['retainedAngularAreaFraction']for q in rows),3)if rows else None,'ml',round(volume(v,f),2),'insert',ins.round(1))
  targets[name]=parts;combined[name]=combined_strip([get(id)for _,id,_ in items],anchor,skin);print(name,'combined',len(combined[name]),'accepted',sum(q['accepted']for q in combined[name]),'min',round(min(q['retainedAngularAreaFraction']for q in combined[name]),3))
 # Approximate actual source humerus longitudinal axis from its own
 # vertices; the runtime anatomical bone frame supplies true current
 # shoulder/elbow pose. No source deltoid surface is copied.
 m=humerus.mean(0);_,_,vh=np.linalg.svd(humerus-m,full_matrices=False);ax=vh[0]
 if ax[1]>0:ax=-ax
 t=(humerus-m)@ax;prox=humerus[t<=np.quantile(t,.08)].mean(0);distal=humerus[t>=np.quantile(t,.92)].mean(0);ax=unit(distal-prox);L=np.linalg.norm(distal-prox);lat=unit(np.array([1.,0.,0.])-ax*ax[0]);ap=unit(np.cross(ax,lat))
 if ap[2]<0:ap=-ap
 basis=np.array([ax,lat,ap]).T;ht=(humerus-prox)@basis;htri=ht[hf];partDefs=[('clavicular','FMA34681'),('acromial','FMA34683'),('spinal','FMA34685')]
 parts=[];tri=[]
 for label,id in partDefs:
  v,f=get(id);q=(v-prox)@basis;tri.append(q[f]);parts.append({'part':label,'id':id,'sourceVolumeMl':volume(v,f)})
 lo,hi=np.quantile(np.concatenate([x.reshape(-1,3)[:,0]for x in tri]),[.015,.985]);angles=np.linspace(-np.pi,np.pi,145);rows=[]
 for y in np.linspace(lo,hi,24):
  b=oriented_segments(htri,y);segs=[oriented_segments(q,y)for q in tri];vals=[]
  for ang in angles:
   ii=union([a for seg in segs for a in intervals(seg,ang)]);bone=intervals(b,ang);outer=bone[-1][1]if bone else 0.
   vals.append((ii[-1][0],ii[-1][1],outer,len(ii))if ii else None)
  runs=[];run=[]
  for i,val in enumerate(vals):
   if val:run.append(i)
   elif run:runs.append(run);run=[]
  if run:runs.append(run)
  if not runs:continue
  weight=lambda r:sum(vals[i][1]**2-vals[i][0]**2 for i in r);good=max(runs,key=weight)
  if len(good)<3:continue
  u=np.linspace(good[0],good[-1],25);out=[[float(np.interp(j,good,[vals[k][0]for k in good])),float(np.interp(j,good,[vals[k][1]-vals[k][0]for k in good])),float(np.interp(j,good,[vals[k][2]for k in good]))]for j in u]
  rows.append({'fraction':float(y/L),'angleRangeRad':[float(angles[good[0]]),float(angles[good[-1]])],'innerThicknessBoneMm':out,'retainedAngularAreaFraction':float(weight(good)/sum(map(weight,runs)))})
 print('deltoid rows',len(rows),'min retained',min(q['retainedAngularAreaFraction']for q in rows),'source length',L,'part ml',[q['sourceVolumeMl']for q in parts])
 report={'source':'BodyParts3D v3, The Database Center for Life Science, CC BY 4.0; numerical measured source upper muscle sheets; one adult male donor.','archiveReceipt':json.loads((a.source/'receipt.json').read_text()),'sourceBodyAnchors':anchor,'sourceRib6LateralExtentMm':float(rib[:,0].max()),'sourceRib6APExtentMm':float(np.ptp(rib[:,2])),'sourceShoulderLateralExtentMm':float(max(scap[:,0].max(),clav[:,0].max())),'torso':targets,'combinedTorso':combined,'deltoid':{'sourceAxisProximalMm':prox.tolist(),'sourceAxisDistalMm':distal.tolist(),'sourceAxisLengthMm':float(L),'parts':parts,'rows':rows}}
 a.report.write_text(json.dumps(report,separators=(',',':'))+'\n')
 # Reduced runtime rows; provenance/validation stay in the report.
 rt={k:v for k,v in report.items()if k not in ['source','archiveReceipt','torso','combinedTorso','deltoid']}
 rt['torso']={name:{'parts':[{'part':q['part'],'sourceVolumeMl':q['sourceVolumeMl'],'sourceInsertionY':q['sourceInsertionMm'][1]}for q in parts],'rows':[[x['sourceY'],*x['angleRangeRad'],x['radialInnerAndThicknessMm']]for x in combined[name]if x['accepted']]}for name,parts in targets.items()};rt['sourceNeckGirthMm']=json.loads(a.skin.read_text())['torso']['neck']['sourceGirthMm']
 for t in rt['torso'].values():
  for row in t['rows']:
   row[:3]=[round(q,6)for q in row[:3]]
   row[3]=[[round(x,4)for x in q]for q in row[3]]
 a.runtime.write_text('// Measured source sections; see docs/anatomy/upper-muscle-profiles.json.\nexport const UPPER_MUSCLE_PROFILES='+json.dumps(rt,separators=(',',':'))+' as const;\n')
if __name__=='__main__':main()
