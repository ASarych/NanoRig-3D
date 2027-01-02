// Opt-in exterior-only generation. Detailed anatomy remains the
// unchanged buildBodySoftTissue/Envelope default, no mesh morph.
import {anatomyReceipt} from './anatomyAgent.ts';
import {solveAnatomyRig,buildAnatomyHeadSkin,type AnatomyInput} from './anatomy.ts';
import {buildBodySoftTissue} from './bodySoftTissue.ts';
import {buildBodyEnvelope,buildUnifiedBodyEnvelope} from './bodyEnvelope.ts';
import {bodyColorMask} from './bodyGarment.ts';
export function buildOuterAnatomy(params:AnatomyInput={},options:{step?:number;skinColor?:string}={}){
 const start=performance.now(),rig=solveAnatomyRig(params),rigMs=performance.now()-start;
 let t=performance.now();const soft=buildBodySoftTissue(rig,{mode:'implicit-outer'}),softMs=performance.now()-t;
 t=performance.now();const envelope=buildBodyEnvelope(rig,soft),envelopeMs=performance.now()-t;
 t=performance.now();const unified=buildUnifiedBodyEnvelope(rig,envelope,5,{outerOnly:true,fair:true}),unifiedMs=performance.now()-t;
 t=performance.now();const head=buildAnatomyHeadSkin(rig,options.step,options.skinColor),mask=bodyColorMask(rig,envelope,unified),headAndMaskMs=performance.now()-t;
 const implicit=soft.muscles.filter(m=>m.implicit).map(m=>({id:m.id,trianglesAvoided:m.implicit!.virtualTriangles,typedFieldBytes:m.implicit!.storedBytes,volumeMl:m.actualVolumeMl,queryCache:m.implicit!.queryCacheStats?.()}));
 return {anatomy:anatomyReceipt(rig,soft,envelope),rig,soft,envelope,unified,head,mask,receipt:{mode:'implicit-outer-stage19' as const,rigMs,softMs,envelopeMs,unifiedMs,headAndMaskMs,softPhasesMs:soft.timingsMs,envelopePhasesMs:envelope.timingsMs,totalMs:performance.now()-start,implicit,remainingMaterializedInternal:{boneMeshes:soft.boneMeshes.size,boneTriangles:[...soft.boneMeshes.values()].reduce((n,m)=>n+m.indices.length/3,0),muscles:soft.muscles.filter(m=>!m.implicit).length,muscleTriangles:soft.muscles.reduce((n,m)=>n+m.indices.length/3,0),cartilage:soft.cartilageMeshes.length,cartilageTriangles:soft.cartilageMeshes.reduce((n,m)=>n+m.indices.length/3,0)},outerTriangleCount:unified.skin.indices.length/3,headTriangleCount:head.skinMesh.indices.length/3}};
}
