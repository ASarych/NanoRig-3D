"""Extract numeric native sections from Belzunce female voting-label atlas.
CC BY 4.0, DOI 10.5281/zenodo.4063698. No donor images/meshes in runtime.
GMax/TFL are clipped at lesser trochanter; no distal attachment inference.
"""
import json,sys,zlib
from pathlib import Path
import numpy as np
NAMES=['Gluteus maximus','Gluteus medius','Gluteus minimus','Tensor fasciae latae']

def run():
 root=Path(sys.argv[1]);h={k.strip():v.strip()for k,v in (line.split('=',1)for line in (root/'WomenAtlas_labels.mhd').read_text().splitlines()if '='in line)}
 dims=list(map(int,h['DimSize'].split()));sx,sy,sz=map(float,h['ElementSpacing'].split());assert h['ElementType']=='MET_UCHAR' and h['CompressedData']=='True'
 a=np.frombuffer(zlib.decompress((root/'WomenAtlas_labels.zraw').read_bytes()),np.uint8).reshape(dims[::-1]);labels={'left':dict(zip(NAMES,range(1,5))),'right':dict(zip(NAMES,range(5,9)))}
 # Labels naturally group into paired side-specific volumes and anatomical
 # positions: GMax largest posterior, GMed superior-lateral, GMin deep
 # anterior/lateral, TFL smallest anterolateral. Native RAI/LPS x is left+
 # and native MRI y increases posteriorly; retain actual oblique planes.
 stats={};mid=[];distal=[];upper=[]
 for side,ns in labels.items():
  stats[side]={}
  for name,k in ns.items():
   m=a==k;z,y,x=np.where(m);area=m.sum((1,2))*sx*sy;valid=np.flatnonzero(area>0);peak=int(np.argmax(area));
   d={'label':k,'sourceMl':float(m.sum()*sx*sy*sz/1000),'bboxNativeIndex':[int(x.min()),int(x.max()),int(y.min()),int(y.max()),int(z.min()),int(z.max())],'centroidNativeIndex':[float(x.mean()),float(y.mean()),float(z.mean())],'peakCSAmm2':float(area[peak]),'peakSlice':peak,'sliceAreaMm2':area.tolist(),'lowerBoundaryCSAmm2':float(area[0]),'upperBoundaryCSAmm2':float(area[-1])}
   stats[side][name]=d
   if name=='Gluteus medius':
    first=int(np.flatnonzero(area>=.10*area[peak])[0]);last=int(np.flatnonzero(area>=.10*area[peak])[-1]);yy,xx=np.where(a[first]==k);distal.append((first,float(xx.mean()),float(yy.mean())));upper.append(last)
 for name in NAMES:mid.append((stats['left'][name]['centroidNativeIndex'][0]+stats['right'][name]['centroidNativeIndex'][0])/2)
 x0=float(np.mean(mid));gtZ=float(np.mean([p[0] for p in distal])*sz);gtX=float(np.mean([abs(p[1]-x0)*sx for p in distal]));y0=float(np.mean([p[2]for p in distal]));crestZ=float(np.mean(upper)*sz)
 # Common axial registration proxies are geometric, not directly
 # segmented bone landmarks: lower FOV = lesser trochanter level per
 # paper, distal 10%-peak GMed = greater-trochanter region proxy,
 # superior 10%-peak GMed = iliac-crest region proxy.
 angles=np.linspace(-np.pi/2,np.pi/2,145);r=np.arange(0,245,.35);da=angles[1]-angles[0];rows={};retention={}
 stations=list(range(0,dims[2],2));stations+=[]if stations[-1]==dims[2]-1 else [dims[2]-1]
 for side,ns in labels.items():
  sign=1 if side=='left' else -1;X=np.rint(x0+sign*np.cos(angles)[:,None]*r[None,:]/sx).astype(int);Y=np.rint(y0-np.sin(angles)[:,None]*r[None,:]/sy).astype(int);ok=(X>=0)&(X<dims[0])&(Y>=0)&(Y<dims[1]);X=np.clip(X,0,dims[0]-1);Y=np.clip(Y,0,dims[1]-1);rows[side]={};retention[side]={}
  for name,k in ns.items():
   data=[];uniquearea=[];allarea=[];multi=0;observed=0
   for z in stations:
    u=(a[z,Y,X]==k)&ok;out=[];area=0;allrad=0
    for line in u:
     d=np.diff(np.r_[False,line,False].astype(np.int8));starts=np.where(d==1)[0];ends=np.where(d==-1)[0]
     if not len(starts):out.append(None);continue
     observed+=1;multi+=len(starts)>1
     bands=[(max(.05,r[i]-.175),r[j-1]+.175)for i,j in zip(starts,ends)];allrad+=sum(.5*(b*b-a*a)*da for a,b in bands)
     lo,hi=max(bands,key=lambda p:p[1]-p[0]);area+=.5*(hi*hi-lo*lo)*da;out.append([round(float(lo),3),round(float(hi-lo),3)])
    data.append([round(z*sz,4),out]);uniquearea.append(area);allarea.append(allrad)
   rows[side][name]=data;retention[side][name]={'dominantIntervalAreaFraction':float(sum(uniquearea)/max(.001,sum(allarea))),'multiIntervalRays':multi,'observedRays':observed,'radialIntegratedAreaRelativeToNative':float(sum(uniquearea)/max(.001,sum(stats[side][name]['sliceAreaMm2'][z]for z in stations)))}
 reference={'statureMm':1670,'BMI':22.2,'sourceMidlineXIndex':x0,'sourceAPReferenceYIndex':y0,'sourceGtAxialProxyMm':gtZ,'sourceGtTransverseProxyMm':gtX,'sourceCrestAxialProxyMm':crestZ,'sourceLowerFovMm':0,'sourceAxialTopMm':(dims[2]-1)*sz,'axisDescription':'native oblique MRI grid, x side mirrored via actual paired label midpoint; posterior negative from native y increasing posterior; lower FOV documented LT; GT/crest are GMed 10%-peak distal/superior section proxies, not direct bone segmentation'}
 receipt={'source':'Belzunce et al. 2021/2022, 20 healthy women majority-vote native MRI atlas; DOI 10.5281/zenodo.4063698; CC BY4.0; paper DOI10.1002/nbm.4636','archive':json.load(open(root/'receipt.json')),'header':h,'reference':reference,'labelStats':stats,'radialRetention':retention,'sourceAngularSamples':len(angles),'sourceStations':len(stations),'limits':'GMax and TFL cropped at lesser trochanter, other distal insertions not inferred from labels. No skeletal tissue class treated as named bone. Source volume of voted atlas is not population target.'}
 Path('docs/anatomy/female-gluteal-atlas-source.json').write_text(json.dumps(receipt,indent=2)+'\n');runtime={'reference':reference,'angleCount':len(angles),'rows':rows}
 Path('src/femaleGlutealAtlasFit.ts').write_text('// Numeric CC BY 4.0 female MRI section descriptors; docs/anatomy/female-gluteal-atlas-source.json.\nexport const FEMALE_GLUTEAL_ATLAS='+json.dumps(runtime,separators=(',',':'))+' as const;\n')
 print('registration',reference);print('retention',retention)
if __name__=='__main__':run()
