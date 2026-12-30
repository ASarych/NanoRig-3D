import {solveAnatomyRig} from '../../src/anatomy.ts';
import {skeletonMeshes} from '../../src/bodySoftTissue.ts';
import {buildArticularCartilage} from '../../src/articularCartilage.ts';
import {buildPubicCartilage} from '../../src/pubicCartilage.ts';
for(const sexProfile of ['male','female']){
 const r=solveAnatomyRig({sexProfile}),bones=skeletonMeshes(r),
  cartilage=[...buildArticularCartilage(r,bones,id=>/\.(SI|MCP|PIP|CMC|toe3)\./.test(id)),...buildPubicCartilage(r,bones)],objects=[];
 const selected=new Set(cartilage.flatMap(q=>q.boneIds));
 for(const id of bones.keys())if(id.includes('.hand.')||id.includes('.foot.'))selected.add(id);
 const add=(id,m,kind,extra={})=>objects.push({id,kind,p:Array.from(m.positions),i:Array.from(m.indices),...extra});
 for(const id of selected){const m=bones.get(id);if(m)add(id,m,'bone');}
 for(const q of cartilage)add(q.id,q,q.kind,{boneIds:q.boneIds,volumeMl:q.volumeMl,reference:q.reference});
 console.log(JSON.stringify({sexProfile,objects}));
}
