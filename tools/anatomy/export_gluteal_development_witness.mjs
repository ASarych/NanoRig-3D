// One actual female skeleton and one unchanged lower-neighbor set,
// independent gluteal coordinate differential. No skin or full body.
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS} from '../../src/anatomy.ts';
import {buildGlutealDevelopmentWitness} from '../../src/bodySoftTissue.ts';
import {regionalAdiposity} from '../../src/bodyComposition.ts';
import {glutealFatSite,surfaceLandmarks} from '../../src/skinSurfaceFit.ts';
const r=solveAnatomyRig({...FEMALE_90_60_90_PARAMS,glutealDevelopment:0}),b=buildGlutealDevelopmentWitness(r,'left');
const objects=[],add=(id,kind,m,level)=>objects.push({id,kind,level,p:Array.from(m.positions),i:Array.from(m.indices)});
for(const id of ['left.femur','left.osCoxae','sacrum'])add(id,'bone',b.boneMeshes.get(id));
for(const m of b.neighbors.filter(m=>/Tensor fasciae latae|Adductor|Gracilis|Biceps femoris|Semimembranosus|Semitendinosus|Piriformis|Obturator|Quadratus femoris|Iliacus|Psoas/.test(m.name)))add(m.id,'neighbor',m);
const witness=[];
for(const [level,ms] of [[0,b.baseline],[1,b.developed]])for(const m of ms){add(m.id,'glute',m,level);witness.push({level,id:m.id,targetMl:m.volumeTargetMl,actualMl:m.actualVolumeMl,origin:m.origin,insertion:m.insertion,reference:m.reference});}
const siteY=surfaceLandmarks(r,r.bodyInverse.predicted.hipbreadth).crotchY+30,siteX=(Math.abs(r.body.left.trochanter[0])+Math.abs(r.body.right.trochanter[0]))/4;
const fat=[-1,0,1].map(level=>{const rr={...r,params:{...r.params,glutealAdiposity:level}};return {level,site:glutealFatSite(rr,siteY,siteX,-Math.PI/2),backControl:regionalAdiposity(rr,'back'),buttockControl:regionalAdiposity(rr,'buttock'),armControl:regionalAdiposity(rr,'upperArmBack')};});
console.log(JSON.stringify({model:'P58 female gluteal differential',weightKg:r.bodyInverse.predicted.weightkg,body:r.body.left,external:b.external,objects,witness,fixedTargets:b.fixedTargets,regionalFat:fat}));
