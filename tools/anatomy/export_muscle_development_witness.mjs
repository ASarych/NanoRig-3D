// One generated adult male skeletal rig, two development coordinates,
// only the actual left quadriceps and local bone geometry.
import {solveAnatomyRig} from '../../src/anatomy.ts';
import {buildLowerMuscleDevelopmentWitness} from '../../src/bodySoftTissue.ts';
const r=solveAnatomyRig({sexProfile:'male',bodyStatureMm:1810,bodyWeightKg:80.9,bodyAgeYears:29});
const b=buildLowerMuscleDevelopmentWitness(r,'left',[0,1]),names=['Rectus femoris','Vastus lateralis','Vastus intermedius','Vastus medialis'];
for(const {level,muscles} of b.levels){
 const objects=[],add=(id,kind,m)=>objects.push({id,kind,p:Array.from(m.positions),i:Array.from(m.indices)});
 for(const id of ['left.femur','left.osCoxae'])add(id,'bone',b.boneMeshes.get(id));
 const selected=muscles.filter(m=>names.includes(m.name));
 for(const m of selected)add(m.id,'muscle',m);
 console.log(JSON.stringify({sexProfile:'male',model:level?'natural-development':'normal-development',level,objects,body:r.body.left,params:{adiposity:r.params.adiposity,muscleMass:r.params.muscleMass,statureMm:r.bodyInverse.predicted.stature,weightKg:r.bodyInverse.predicted.weightkg},witness:selected.map(m=>({id:m.id,targetMl:m.volumeTargetMl,actualMl:m.actualVolumeMl,origin:m.origin,insertion:m.insertion,reference:m.reference}))}));
}
