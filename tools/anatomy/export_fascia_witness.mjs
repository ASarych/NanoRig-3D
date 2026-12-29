// One new actual fascial surface on unchanged saved posterior geometry.
// No bone, muscle, cartilage, whole-body or skin geometry is regenerated.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS} from '../../src/anatomy.ts';
import {buildPosteriorLumbarFascia} from '../../src/backFascia.ts';
const prior=JSON.parse(gunzipSync(readFileSync(process.argv[2]))),side='left';
if(prior.sexProfile!=='female'||prior.model!=='actual-back-local')throw Error('Expected the saved actual female left posterior witness');
const mesh=o=>({positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i)}),bones=new Map(),cartilage=[],deep=[];
const names={'multifidus':'Multifidus','erector_spinae':'Erector spinae','quadratus_lumborum':'Quadratus lumborum'};
for(const o of prior.objects){
 if(o.kind==='bone'&&/^[CTL]\d+\.disc/.test(o.id))cartilage.push({id:o.id,kind:'disc',...mesh(o)});
 else if(o.kind==='bone'&&(/^[CTL]\d+$/.test(o.id)||o.id==='sacrum'||o.id===side+'.osCoxae'||o.id===side+'.rib12'))bones.set(o.id,mesh(o));
 else if(o.kind==='muscle'&&names[o.id.split('.').at(-1)])deep.push({id:o.id,name:names[o.id.split('.').at(-1)],...mesh(o)});
}
if(deep.length!==3||!bones.has('sacrum')||!bones.has('T12')||!cartilage.length)throw Error('Saved witness lacks required anatomical support');
const r=solveAnatomyRig({...FEMALE_90_60_90_PARAMS,sexProfile:'female',femurLength:0,adiposity:0,breastVolumeMl:0}),f=buildPosteriorLumbarFascia(r,side,bones,deep,cartilage);
console.log(JSON.stringify({sexProfile:'female',model:'actual-fascia-on-saved-posterior',objects:[{id:f.id,kind:'fascia',p:Array.from(f.positions),i:Array.from(f.indices)}],fascia:{id:f.id,volumeMl:f.volumeMl,reference:f.reference},unchangedInput:{bones:bones.size,discMeshes:cartilage.length,deepMuscles:deep.map(m=>m.id)}}));
