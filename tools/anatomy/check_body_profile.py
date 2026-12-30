"""Actual clothing-girth witness from the generated exterior mesh.
Waist = narrowest horizontal central section within anatomical interval;
hip = maximum central section above crotch; bust excludes the arms.
The regional bust ring is reported separately from a joined arm loop."""
import argparse,gzip,json
from pathlib import Path
import numpy as np
from check_chest_measurement import section,measure,perim
def regional(rings,y):
    i=next((k for k,q in enumerate(rings)if q['p'][1]>=y),len(rings)-1)
    a,b=rings[max(0,i-1)],rings[i];t=(y-a['p'][1])/max(.001,b['p'][1]-a['p'][1]);t=max(0,min(1,t))
    radial=(1-t)*np.array(a['radial'])+t*np.array(b['radial']);z=(1-t)*a['p'][2]+t*b['p'][2];theta=2*np.pi*np.arange(len(radial))/len(radial)
    p=radial[:,None]*np.c_[np.cos(theta),np.sin(theta)]+[0,z]
    return {**measure(p),'rawLoopMm':perim(p),'yMm':y}
def main():
    p=argparse.ArgumentParser();p.add_argument('file',type=Path);a=p.parse_args()
    with gzip.open(a.file,'rt') as f:j=json.load(f)
    skin=next(o for o in j['objects']if o['id']=='body.skin');v=np.array(skin['p']).reshape(-1,3);f=np.array(skin['i']).reshape(-1,3);body=j['body'];d=j['diagnostics'];rings=next(q['rings']for q in d['rings']if q['id']=='torso')
    def central(y):
        loops=section(v,f,y);c=[q for q in loops if q['boundsXZMm'][0][0]<0<q['boundsXZMm'][1][0]]
        if not c:return None
        q=min(c,key=lambda q:q['tapeProxyMm']);ref=regional(rings,y);return {**q,'yMm':float(y),'sectionComponents':len(loops),'regionalBreadthMm':ref['breadthMm'],'possibleJoinedArms':q['breadthMm']>ref['breadthMm']+35}
    # Bounded physical search, not selection from arbitrary model parts.
    crest=j.get('superiorIliacCrestY',(body['left']['iliacCrest'][1]+body['right']['iliacCrest'][1])/2)
    waist=[q for y in np.arange(crest+5,body['thoraxLow'][1]-15,3)if(q:=central(y)) and not q['possibleJoinedArms']]
    hip=[q for y in np.arange(j['landmarks']['crotchY']+6,crest+5,3)if(q:=central(y)) and not q['possibleJoinedArms']]
    w=min(waist,key=lambda q:q['tapeProxyMm'])if waist else None
    registered=next((q['p'][1] for q in rings if q.get('tag')=='waistcircumference'),None)
    cv=d.get('surfaceProtocol',{}).get('cvRMSE',{}).get('naturalHeightAboveOmphalionMm') if d.get('surfaceProtocol') else None
    registeredSections=[q for q in waist if registered is not None and cv is not None and abs(q['yMm']-registered)<=cv]
    rw=min(registeredSections,key=lambda q:q['tapeProxyMm'])if registeredSections else None
    h=max(hip,key=lambda q:q['tapeProxyMm'])if hip else None
    chestY=j['mammary']['y']if j.get('mammary')else j['landmarks']['chestReferenceY']
    b=regional(rings,chestY);u=central(chestY)
    # If the united section is substantially wider than the actual
    # torso ring, it includes proximal arms and is not a valid bust tape.
    joined=bool(u and u['possibleJoinedArms'])
    result={'profile':j.get('directProfile'),'targetMm':{q['tag']:q['targetMm']for q in d.get('directGirthFit',[])},
      'actualBust':b if joined or not u else u,'bustRegional':b,'unifiedBustSection':u,'bustJoinedArms':joined,
      'actualNaturalWaist':w,'actualRegisteredNaturalWaist':rw,'registeredWaistProtocol':{'centerYmm':registered,'radiusMm':cv},'actualHipMaximum':h,'hipRegionalReference':regional(rings,next(q['p'][1] for q in rings if q.get('tag')=='buttockcircumference')),'sourceRingFit':d.get('directGirthFit'),
      'supportAtTarget':d.get('supportAtTarget'),'actualBoneCoverage':d.get('boneCoverage'),'actualSoftTissueCoverage':d.get('coverage'),'skin':d['skin'],'fat':d['fat'],
      'statureMm':j.get('statureMm'),'statureReferenceMm':j.get('statureReferenceMm'),'mammarySkinFailures':d.get('mammarySkinFailures')}
    print(json.dumps(result,indent=2))
if __name__=='__main__':main()
