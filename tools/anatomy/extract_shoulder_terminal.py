"""Measured BP3D v3 donor terminal latissimus route and teres major sections.
Only numbers/receipt, no donor triangles in runtime."""
import json,sys,hashlib,math
from pathlib import Path
import numpy as np
from extract_trunk_muscles import obj,near,profile,unit
from extract_muscle_sections import oriented_segments

def centroid(seg):
 if len(seg)<3:return None
 a,b=seg[:,0],seg[:,1];c=a[:,0]*b[:,1]-a[:,1]*b[:,0];A=c.sum()/2
 if abs(A)<.05:return None
 return abs(A),((a+b)*c[:,None]).sum(0)/(6*A)

def axial_frame(v,f):
 lo,hi=np.quantile(v[:,1],[.02,.98]);stations=np.linspace(lo+.28*(hi-lo),lo+.72*(hi-lo),9);cent=[]
 tri=v[f][:,:,[1,0,2]]
 for y in stations:
  q=centroid(oriented_segments(tri,y))
  if q:cent.append([y,*q[1]])
 c=np.array(cent);assert len(c)>=6
 sx,bx=np.polyfit(c[:,0],c[:,1],1);sz,bz=np.polyfit(c[:,0],c[:,2],1);ym=np.mean(c[:,0]);origin=np.array([sx*ym+bx,ym,sz*ym+bz]);axis=unit([-sx,-1,-sz]);ml=unit(np.array([1.,0,0])-axis*axis[0]);ap=unit(np.cross(axis,ml))
 return origin,np.array([axis,ml,ap]),c

def ray_desc(v,f,origin,axes,p):
 q=(p-origin)@axes.T;tri=(v[f]-origin)@axes.T
 seg=oriented_segments(tri,q[0]);c=centroid(seg)
 if c is None:return None
 _,mid=c;d=q[1:]-mid;r=np.linalg.norm(d);u=d/max(.001,r);a,b=seg[:,0]-mid,seg[:,1]-mid;e=b-a;det=u[0]*e[:,1]-u[1]*e[:,0];ok=abs(det)>1e-10
 a,e,det=a[ok],e[ok],det[ok];rr=(a[:,0]*e[:,1]-a[:,1]*e[:,0])/det;t=(a[:,0]*u[1]-a[:,1]*u[0])/det
 hits=rr[(rr>=0)&(t>=0)&(t<=1)]
 if not len(hits):return None
 br=hits.max()
 return {'s':float(q[0]),'theta':float(math.atan2(u[1],u[0])),'radius':float(r),'boneRadius':float(br),'offset':float(r-br),'sourceBoneCenter':mid.tolist()}

def components(seg):
 # Connected contour components, source triangle intersection vertices
 # are coincident to far below the 0.01 mm extraction tolerance.
 idx={};parent=[];edge=[]
 def get(p):
  k=tuple(np.round(p,2))
  if k not in idx:idx[k]=len(parent);parent.append(len(parent))
  return idx[k]
 def root(i):
  while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
  return i
 for a,b in seg:
  i,j=get(a),get(b);parent[root(j)]=root(i);edge.append((i,j))
 out={}
 for k,(i,j) in enumerate(edge):out.setdefault(root(i),[]).append(k)
 for ids in out.values():
  ss=seg[ids];q=centroid(ss)
  if q is None:continue
  degree={}
  for k in ids:
   for u in edge[k]:degree[u]=degree.get(u,0)+1
  if any(n!=2 for n in degree.values()):continue
  yield ss,q

def normal_section(v,f,p,tangent,reference):
 axis=unit(tangent);u=unit(reference-axis*np.dot(reference,axis));w=unit(np.cross(axis,u))
 A=np.array([axis,u,w]);seg=oriented_segments((v[f]-p)@A.T,0)
 C=[]
 for q,(area,c)in components(seg):C.append((np.linalg.norm(c),q,area,c))
 if not C:return None
 _,q,area,c=min(C,key=lambda x:x[0]);pts=q.reshape(-1,2)-c
 cov=pts.T@pts/max(1,len(pts));eig,V=np.linalg.eigh(cov);major=V[:,-1];minor=V[:,0]
 if major[0]<0:major=-major
 width=np.ptp(pts@major);th=np.ptp(pts@minor);p2=p+c[0]*u+c[1]*w;direction=major[0]*u+major[1]*w
 return {'centerWorld':p2.tolist(),'widthMm':float(width),'thicknessMm':float(th),'areaMm2':float(area),'widthDirectionWorld':direction.tolist(),'centroidCorrectionMm':float(np.linalg.norm(c)),'sectionComponents':len(C)}

def main():
 root=Path(sys.argv[1]);upper=root/'bp3d-upper';d=root/'bp3d-shoulder-terminal';prior=json.load(open('docs/anatomy/trunk-muscle-sections.json'))['targets']['Latissimus dorsi']
 hv,hf=obj(upper/'FMA23131.obj');lv,lf=obj(d/'FMA13359.obj');tv,tf=obj(d/'FMA32552.obj');sv,sf=obj(upper/'FMA13396.obj')
 origin,axes,stations=axial_frame(hv,hf)
 # The old source insertion point is an exact measured nearest
 # donor humeral vertex. It is not claimed a footprint centroid.
 ld=np.array(prior['sourceInsertionMm']);mt0,md0=near(tv[tv[:,0]<=np.percentile(tv[:,0],18)],sv);mt1,md1=near(tv[tv[:,0]>=np.percentile(tv[:,0],82)],hv)
 tm=profile(tv[tf],mt0,mt1,np.array([0.,1.,0.]));tm['sourceOriginSurfaceDistanceMm']=md0;tm['sourceInsertionSurfaceDistanceMm']=md1
 source_rows=prior['sheet']['rows'];p=[]
 for row in source_rows:
  a=np.linspace(*row['angleRangeRad'],len(row['radialInnerAndThicknessMm']));q=np.array(row['radialInnerAndThicknessMm']);r=q[:,0]+.5*q[:,1];p.append([np.mean(r*np.cos(a)),row['sourceY'],row['sourceCenterZ']+np.mean(r*np.sin(a))])
 p=np.vstack([p,ld]);arc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))];total=arc[-1];lddesc=ray_desc(hv,hf,origin,axes,ld)
 assert lddesc
 samples=[]
 # Goldberg et al. 12 cadavers, tendon length mean 73 mm.
 # The section plane follows the source measured centerline, not the
 # earlier horizontal atlas bands' width.
 for remain in [73.,60.,45.,30.,15.,8.,3.]:
  x=total-remain;i=min(len(p)-2,np.searchsorted(arc,x,side='right')-1);t=(x-arc[i])/(arc[i+1]-arc[i]);c=p[i]*(1-t)+p[i+1]*t
  direction=unit(p[min(i+2,len(p)-1)]-p[max(i-1,0)]);section=normal_section(lv,lf,c,direction,axes[0])
  if not section:samples.append({'remainingMm':remain,'valid':False,'reason':'no closed source tendon-normal contour'});continue
  center=np.array(section['centerWorld']);desc=ray_desc(hv,hf,origin,axes,center)
  if not desc:samples.append({'remainingMm':remain,'valid':False,'reason':'no actual source humeral section','section':section});continue
  theta=math.atan2(math.sin(desc['theta']-lddesc['theta']),math.cos(desc['theta']-lddesc['theta']))
  samples.append({'remainingMm':remain,'valid':True,'sourceRelativeAxialMm':desc['s']-lddesc['s'],'sourceThetaOffsetRad':theta,'sourceBoneRadiusMm':desc['boneRadius'],'sourceRadialOffsetMm':desc['offset'],'sourceRadialOffsetRatio':desc['offset']/desc['boneRadius'],'widthAxisHumeralFrame':(np.array(section['widthDirectionWorld'])@axes.T).tolist(),'section':section})
 splitX=total-73;i=min(len(source_rows)-2,np.searchsorted(arc,splitX,side='right')-1);cut=(source_rows[i]['sourceY']+(source_rows[i+1]['sourceY']-source_rows[i]['sourceY'])*(splitX-arc[i])/(arc[i+1]-arc[i]))
 receipt={'source':'BodyParts3D v3, Database Center for Life Science, CC BY 4.0; official source files and older P27 exact radial sheet','archive':json.load(open(d/'receipt.json')),'existingHumerusAndScapula':{k:json.load(open(upper/'receipt.json'))['entries'][k]for k in ['FMA23131','FMA13396']},'sourceTerminalLengthPriorMm':73,'sourceTerminalLengthReference':'Goldberg et al. 2009 PMID19377654, n12 cadaver, mean tendon length 73mm','sourceHumeralShaftFrame':{'originWorldMm':origin.tolist(),'axesDistalMedialLateralAnterior':axes.tolist(),'actualShaftCentroidStations':stations.tolist()},'latissimus':{'sourceInsertionWorldMm':ld.tolist(),'sourceInsertionRelative':lddesc,'sourceCutYmm':cut,'sourcePathLengthMm':float(total),'terminalSamples':samples},'teresMajor':tm}
 Path('docs/anatomy/shoulder-terminal-source.json').write_text(json.dumps(receipt,indent=2)+'\n')
 valid=[q for q in samples if q['valid']]
 runtime={'latissimus':{'sourceCutYmm':cut,'sourceInsertionRelative':lddesc,'sourcePathLengthMm':float(total),'rows':[{'remainingMm':q['remainingMm'],'axialMm':q['sourceRelativeAxialMm'],'thetaRad':q['sourceThetaOffsetRad'],'boneRadiusMm':q['sourceBoneRadiusMm'],'offsetMm':q['sourceRadialOffsetMm'],'offsetRatio':q['sourceRadialOffsetRatio'],'widthAxisHumeralFrame':q['widthAxisHumeralFrame'],'widthMm':q['section']['widthMm'],'thicknessMm':q['section']['thicknessMm'],'areaMm2':q['section']['areaMm2']}for q in valid]},'teresMajor':{'lengthMm':tm['sourceLengthMm'],'ref':[0,1,0],'rows':[[q['fraction'],*q['centerMm'],q['aspect'],q['areaMm2'],q['outlineFactor']]for q in tm['sections']if 'areaMm2'in q]}}
 Path('src/shoulderTerminalSource.ts').write_text('// Numeric measured BP3D v3 shoulder source; docs/anatomy/shoulder-terminal-source.json.\nexport const SHOULDER_TERMINAL_SOURCE='+json.dumps(runtime,separators=(',',':'))+' as const;\n')
 print('source cut',cut,'TM stations',len(runtime['teresMajor']['rows']),'LD valid',len(valid),'of',len(samples));print('LD insertion',lddesc)
 for q in valid:print(q['remainingMm'],round(q['sourceRelativeAxialMm'],1),round(q['sourceThetaOffsetRad'],3),round(q['sourceRadialOffsetMm'],1),round(q['section']['widthMm'],1),round(q['section']['thicknessMm'],1),round(q['section']['centroidCorrectionMm'],1))
if __name__=='__main__':main()
