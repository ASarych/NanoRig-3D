// Rebuild only generated internal anatomy, not the full skin mesh.
import {FEMALE_90_60_90_PARAMS,solveAnatomyRig} from '../../src/anatomy.ts';
import {buildBodySoftTissue} from '../../src/bodySoftTissue.ts';
const rig=solveAnatomyRig(FEMALE_90_60_90_PARAMS),soft=buildBodySoftTissue(rig);
const result=soft.muscles.filter(m=>m.reference?.tendonRoute||m.reference?.patellarTendonLengthMm).flatMap(m=>m.tendonMeshes.slice(m.reference?.patellarTendonLengthMm?-1:1).map((t,i)=>({id:m.id+'.route'+i,points:Array.from(t.positions)})));
console.log(JSON.stringify(result));
