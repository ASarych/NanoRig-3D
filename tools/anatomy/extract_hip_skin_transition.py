"""Measure the connected pelvis/thigh exterior from CC BY 4.0 BP3D
numeric cross sections. Retain no donor coordinates or triangles."""
import argparse,json,zipfile,hashlib,csv
from pathlib import Path
import numpy as np
from extract_cartilage_reference import read_obj
from extract_skin_profiles import intersect

def loops(seg,tol=1e-4):
    vertices=[];ids={};edges=[];adj={}
    def key(p):
        k=tuple(np.round(p/tol).astype(int))
        if k not in ids:ids[k]=len(vertices);vertices.append(np.array(p))
        return ids[k]
    for a,b in seg:
        u,v=key(a),key(b)
        if u==v:continue
        e=len(edges);edges.append((u,v));adj.setdefault(u,[]).append(e);adj.setdefault(v,[]).append(e)
    seen=set();out=[]
    for i,(u,v) in enumerate(edges):
        if i in seen:continue
        row=[u,v];seen.add(i);prev=u;now=v
        while now!=u:
            opts=[j for j in adj[now] if j not in seen]
            if not opts:break
            z=opts[0];seen.add(z);a,b=edges[z];nxt=b if a==now else a
            row.append(nxt);prev,now=now,nxt
            if len(row)>len(edges)+1:break
        if now==u and len(row)>4:out.append(np.stack([vertices[j]for j in row[:-1]]))
    return out

def area(p):return abs(float(np.sum(p[:,0]*np.roll(p[:,1],-1)-p[:,1]*np.roll(p[:,0],-1))/2))
def inside(p,q):
    a,b=p,np.roll(p,-1,axis=0);yes=(a[:,1]>q[1])!=(b[:,1]>q[1])
    a,b=a[yes],b[yes];return int(np.sum(q[0]<a[:,0]+(b[:,0]-a[:,0])*(q[1]-a[:,1])/(b[:,1]-a[:,1])))%2==1
def lateral(p,z):
    a,b=p,np.roll(p,-1,axis=0);mask=(a[:,1]-z)*(b[:,1]-z)<=0
    a,b=a[mask],b[mask];ok=abs(b[:,1]-a[:,1])>1e-8;a,b=a[ok],b[ok]
    return a[:,0]+(b[:,0]-a[:,0])*(z-a[:,1])/(b[:,1]-a[:,1])
def main():
    ap=argparse.ArgumentParser();ap.add_argument('bpdir',type=Path);ap.add_argument('report',type=Path);ap.add_argument('runtime',type=Path);a=ap.parse_args()
    z=zipfile.ZipFile(a.bpdir/'partof.zip');prefix='partof_BP3D_4.0_obj_99/'
    skin='FJ2810';v,f=read_obj(z,prefix+skin+'.obj');meta=list(csv.DictReader((a.bpdir/'elements.txt').open(),delimiter='\t'))
    def bone(n):return np.concatenate([read_obj(z,prefix+r['element file id']+'.obj')[0]for r in meta if r['name']==n])
    fem=bone('left femur');hip=float(np.percentile(fem[:,2],98)-15);knee=float(np.percentile(fem[:,2],2)+15)
    crest=float(np.max(read_obj(z,prefix+'FJ3288.obj')[0][:,2]))
    # Source hip centre proxy is the same source P25 registration. The
    # isolated thigh skin widths are panel geometry, not bone dimensions.
    rows=[];rejected=[]
    for dy in np.arange(-250,161,5):
        y=hip+dy;o=np.array([0.,-100.,y]);s=intersect(v,f,o,np.array([0.,0,1]),np.array([1.,0,0]),np.array([0.,-1,0]))
        ll=loops(s);candidates=[p for p in ll if area(p)>800 and abs(p[:,0].mean())<170 and np.max(abs(p[:,0]))<255]
        # Skin layer may contain nested inner contours. Retain exterior
        # loops only; at each axial level select central trunk or one
        # largest exterior per femoral side, not detached hand sections.
        candidates=[p for p in candidates if not any(area(q)>area(p)*1.001 and inside(q,p[0]) for q in candidates)]
        central=[p for p in candidates if p[:,0].min()<0<p[:,0].max()]
        if central:selected=[max(central,key=area)]
        else:selected=[max(x,key=area)for sign in [-1,1] if (x:=[p for p in candidates if p[:,0].mean()*sign>0])]
        if not selected:rejected.append([float(dy),[area(p)for p in ll]]);continue
        p=np.concatenate(selected);xmin,xmax=p[:,0].min(),p[:,0].max();zmin,zmax=p[:,1].min(),p[:,1].max();center=(zmin+zmax)/2;half=(zmax-zmin)/2
        samples=[]
        for t in np.linspace(-.96,.96,49):
            zz=center+t*half;hits=np.concatenate([lateral(q,zz)for q in selected])
            samples.append(float((hits.max()-hits.min())/2)if len(hits)>1 else None)
        rows.append({'sourceRelativeHipY':float(dy),'sourceTopologicalLoops':len(selected),'sourceHalfBreadthMm':float((xmax-xmin)/2),'sourceCenterAnteriorMm':float(center),'sourceHalfDepthMm':float(half),'sourceAreaMm2':sum(area(p)for p in selected),'lateralMm':samples})
    reference=min(rows,key=lambda q:abs(q['sourceRelativeHipY']+22))
    width=reference['sourceHalfBreadthMm'];depth=reference['sourceHalfDepthMm']
    normalized=[[q['sourceRelativeHipY'],q['sourceHalfBreadthMm']/width,q['sourceHalfDepthMm']/depth,(q['sourceCenterAnteriorMm']-reference['sourceCenterAnteriorMm'])/depth,q['sourceTopologicalLoops'],[x/width if x is not None else None for x in q['lateralMm']]]for q in rows]
    result={'source':'BodyParts3D 4.0 PART-OF 99%, FJ2810 (CC BY 4.0)','archiveSHA256':hashlib.sha256((a.bpdir/'partof.zip').read_bytes()).hexdigest(),'skinEntryCRC32':f'{z.getinfo(prefix+skin+".obj").CRC:08x}','sourceHipY':hip,'sourceCrestY':crest,'sourceKneeYProxy':knee,'sourceReferenceHalfBreadthMm':width,'sourceReferenceHalfDepthMm':depth,'sourceReferenceRelativeY':reference['sourceRelativeHipY'],'rows':[{k:v for k,v in q.items() if k!='lateralMm'} for q in rows],'rejected':rejected,'normalizedRows':[[q[0],q[1],q[2],q[3],q[4]] for q in normalized],'note':'One male atlas. Numeric external half-breadth at physical horizontal source sections. Different topology above/below groin retained. No source polygons emitted. Source absolute femoral landmark proxies from existing P25 protocol.'}
    a.report.write_text(json.dumps(result,indent=2)+'\n')
    a.runtime.write_text('// Numeric independent external hip/thigh transition, see docs/anatomy/hip-skin-transition-reference.json.\nexport const HIP_SKIN_TRANSITION='+json.dumps({'hipY':hip,'crestY':crest,'kneeY':knee,'referenceHalfBreadthMm':width,'referenceHalfDepthMm':depth,'crotchRelativeY':-122.5,'rows':[[q[0],q[1]] for q in normalized]},separators=(',',':'))+' as const;\n')
    print('rows',len(rows),'rejected',len(rejected),'ref',width,depth,'hip/knee',hip,knee)
    print([(q['sourceRelativeHipY'],q['sourceTopologicalLoops'],round(q['sourceHalfBreadthMm'],1),round(q['sourceHalfDepthMm'],1))for q in rows])
if __name__=='__main__':main()
