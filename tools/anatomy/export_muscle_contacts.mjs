// Compact independent generated meshes for muscle contact witnesses.
import {solveAnatomyRig} from '../../src/anatomy.ts';
import {buildBodySoftTissue} from '../../src/bodySoftTissue.ts';
const sexProfile=process.argv.includes('female')?'female':'male',r=solveAnatomyRig({sexProfile});
const args=process.argv,base=args.indexOf('--baseline');
const models=base>0?[['baseline',(await import(new URL(args[base+1],import.meta.url))).buildBodySoftTissue],['candidate',buildBodySoftTissue]]:[['candidate',buildBodySoftTissue]];
for(const [model,generate] of models){
 const s=generate(r),objects=[];
 const add=(id,kind,m,region)=>objects.push({id,kind,region,p:Array.from(m.positions),i:Array.from(m.indices)});
 for(const id of ['left.femur','left.tibia','left.fibula','left.osCoxae'])add(id,'bone',s.boneMeshes.get(id));
 for(const m of s.muscles.filter(m=>m.side==='left'&&['thigh','calf','hip'].includes(m.region)))add(m.id,'muscle',m,m.region);
 console.log(JSON.stringify({sexProfile,model,objects}));
}
