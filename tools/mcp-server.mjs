// Zero-dependency Node 24+ stdio MCP server (JSON-RPC 2.0) for NanoRig 3D.
// Run with: node tools/mcp-server.mjs
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {allKnobs,cleanMesh} from '../src/mesh.ts';
import {auditRig,allMotions,bindBody,boneStandards,builds,library,motionClip,rigGLB} from '../src/rig.mjs';
import {anatomyTool} from '../src/anatomyRecipe.ts';
import {runAgent} from './anatomy/agent.mjs';

const PROTOCOL_VERSIONS=['2025-06-18','2025-03-26','2024-11-05'];

const TOOLS=[
  anatomyTool,
  {
    name:'inspect_glb',
    description:'Inspect a static GLB character mesh: vertex/triangle counts, bounds, topology quality, UV and embedded PBR texture flags.',
    inputSchema:{
      type:'object',
      properties:{
        inputPath:{type:'string',description:'Path to the static input .glb file.'}
      },
      required:['inputPath']
    }
  },
  {
    name:'detect_equipment',
    description:'Auto-fit the 19-bone NanoRig humanoid skeleton and detect rigid/semi-rigid equipment patches without writing a GLB.',
    inputSchema:{
      type:'object',
      properties:{
        inputPath:{type:'string',description:'Path to the static input .glb file.'},
        edit:{type:'object',description:'Optional body and face edits ('+allKnobs.join(', ')+', moves).'},
        jointOffsets:{type:'object',description:'Optional per-bone [dx,dy,dz] joint corrections in ±0.15.'},
        rigidAttach:{type:'array',description:'Optional rigid prop attachment rules: [{ bone, patch? | box? }].'}
      },
      required:['inputPath']
    }
  },
  {
    name:'audit_rig',
    description:'Run a headless rig and skinning deformation audit across posed animation frames (edge stretch, floor penetration, limb-torso clearance, joint symmetry, hotspots).',
    inputSchema:{
      type:'object',
      properties:{
        inputPath:{type:'string',description:'Path to the static input .glb file.'},
        edit:{type:'object',description:'Optional body and face edits ('+allKnobs.join(', ')+', moves).'},
        equipment:{description:'true (auto), false (off), or { [patchId]: stiffness 0..1 }.'},
        jointOffsets:{type:'object',description:'Optional per-bone [dx,dy,dz] joint corrections.'},
        rigidAttach:{type:'array',description:'Optional rigid prop attachment rules.'},
        profile:{type:'string',enum:builds,description:'Motion profile (default: neutral).'},
        modes:{type:'array',items:{type:'string',enum:allMotions},description:'Clips to audit (default: ["walk","swagger","sprint"]).'}
      },
      required:['inputPath']
    }
  },
  {
    name:'rig_and_edit',
    description:'Edit proportions, auto-rig, retarget bone names (nanorig/mixamo/ue/unity), export static, rig-only, single clip, 9-clip library, or 14-clip full library GLB, with optional deformation audit.',
    inputSchema:{
      type:'object',
      properties:{
        inputPath:{type:'string',description:'Path to the static input .glb file.'},
        outputPath:{type:'string',description:'Path to write the output .glb file (must differ from inputPath and must not exist yet).'},
        mode:{type:'string',enum:['static','rig','library','library-full',...allMotions],description:'Export mode (default: library).'},
        edit:{type:'object',description:'Optional body and face edits ('+allKnobs.join(', ')+', moves).'},
        profile:{type:'string',enum:builds,description:'Motion profile (default: neutral).'},
        bones:{type:'string',enum:boneStandards,description:'Bone naming standard (default: nanorig).'},
        equipment:{description:'true (auto), false (off), or { [patchId]: stiffness 0..1 }.'},
        jointOffsets:{type:'object',description:'Optional per-bone [dx,dy,dz] joint corrections.'},
        rigidAttach:{type:'array',description:'Optional rigid prop attachment rules.'},
        stride:{type:'number'},
        seconds:{type:'number'},
        hipSwing:{type:'number'},
        bow:{type:'number'},
        audit:{type:'boolean',description:'Include headless deformation audit in response (default: false).'}
      },
      required:['inputPath','outputPath']
    }
  },
  {
    name:'batch_rig',
    description:'Batch-process multiple static GLB characters with shared defaults and per-item overrides.',
    inputSchema:{
      type:'object',
      properties:{
        defaults:{type:'object',description:'Shared rig_and_edit options applied to every item.'},
        items:{
          type:'array',
          description:'Array of rig_and_edit job objects ({ inputPath, outputPath, ... }).',
          items:{type:'object',required:['inputPath','outputPath']}
        }
      },
      required:['items']
    }
  }
];

function loadMesh(inputPath,edit){
  if(typeof inputPath!=='string'||!inputPath.trim())throw Error('Expected non-empty inputPath');
  const raw=readFileSync(inputPath);
  const mesh=cleanMesh(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
  if(edit&&Object.keys(edit).length)mesh.apply(edit);
  return mesh;
}

function runRigAndEdit(args){
  const {
    inputPath,outputPath,mode='library',edit,profile='neutral',bones='nanorig',
    equipment=true,jointOffsets,rigidAttach,stride,seconds,hipSwing,bow,audit=false
  }=args;
  if(typeof outputPath!=='string'||!outputPath.trim())throw Error('Expected non-empty outputPath');
  if(resolve(inputPath)===resolve(outputPath))throw Error('outputPath must differ from inputPath');
  if(!boneStandards.includes(bones))throw Error('Unknown bones standard: '+bones);
  if(!builds.includes(profile))throw Error('Unknown profile: '+profile);

  const mesh=loadMesh(inputPath,edit);
  let bytes, rig=null, clips=[];
  if(mode==='static'){
    bytes=mesh.exportGLB();
  }else{
    rig=bindBody(mesh,{equipment,jointOffsets,rigidAttach})();
    if(mode==='rig'){
      bytes=rigGLB(mesh,rig,undefined,{bones});
    }else if(mode==='library'||mode==='library-full'){
      const lib=library(rig,profile,{includeExtra:mode==='library-full'});
      clips=lib.map(c=>c.name);
      bytes=rigGLB(mesh,rig,lib,{bones});
    }else if(allMotions.includes(mode)){
      const gait={profile};
      if(stride!==undefined)gait.stride=stride;
      if(seconds!==undefined)gait.seconds=seconds;
      if(hipSwing!==undefined)gait.hipSwing=hipSwing;
      if(bow!==undefined)gait.bow=bow;
      const clip=motionClip(rig,mode,gait);
      clips=[clip.name];
      bytes=rigGLB(mesh,rig,clip,{bones});
    }else{
      throw Error('Unknown mode: '+mode);
    }
  }
  // Never replace an existing file, same as the CLI; agents must pick a new output path.
  writeFileSync(outputPath,Buffer.from(bytes),{flag:'wx'});
  return {
    outputPath,
    bytes:bytes.byteLength,
    mode,
    bones:rig?bones:undefined,
    clips,
    info:mesh.info,
    equipment:rig?rig.equipment.parts:undefined,
    audit:audit&&rig?auditRig(mesh,rig,{profile,...(allMotions.includes(mode)?{modes:[mode]}:{})}):undefined
  };
}

function callTool(name,args={}){
  if(name===anatomyTool.name) return runAgent(args);
  if(name==='inspect_glb'){
    const mesh=loadMesh(args.inputPath);
    return {inputPath:args.inputPath,info:mesh.info};
  }
  if(name==='detect_equipment'){
    const mesh=loadMesh(args.inputPath,args.edit);
    const rig=bindBody(mesh,{equipment:true,jointOffsets:args.jointOffsets,rigidAttach:args.rigidAttach})();
    const joints=Object.fromEntries(rig.names.map((n,i)=>[n,rig.points[i].map(x=>+x.toFixed(4))]));
    return {inputPath:args.inputPath,info:mesh.info,equipment:rig.equipment.parts,joints};
  }
  if(name==='audit_rig'){
    const mesh=loadMesh(args.inputPath,args.edit);
    const rig=bindBody(mesh,{
      equipment:args.equipment===undefined?true:args.equipment,
      jointOffsets:args.jointOffsets,
      rigidAttach:args.rigidAttach
    })();
    const report=auditRig(mesh,rig,{profile:args.profile??'neutral',modes:args.modes});
    return {inputPath:args.inputPath,equipment:rig.equipment.parts,audit:report};
  }
  if(name==='rig_and_edit'){
    return runRigAndEdit(args);
  }
  if(name==='batch_rig'){
    if(!Array.isArray(args.items)||!args.items.length)throw Error('Expected non-empty items array');
    const shared=args.defaults&&typeof args.defaults==='object'?args.defaults:{};
    const results=args.items.map(item=>{
      try{
        const res=runRigAndEdit({...shared,...item});
        return {ok:true,inputPath:item.inputPath,...res};
      }catch(e){
        return {ok:false,inputPath:item?.inputPath,outputPath:item?.outputPath,error:String(e?.message??e)};
      }
    });
    return {
      total:results.length,
      succeeded:results.filter(r=>r.ok).length,
      failed:results.filter(r=>!r.ok).length,
      results
    };
  }
  throw Error('Unknown tool: '+name);
}

// Stdio JSON-RPC 2.0 transport supporting both newline-delimited JSON and Content-Length framing.
let useContentLength=false;
let buf=Buffer.alloc(0);

function send(msg){
  const json=JSON.stringify(msg);
  if(useContentLength){
    const body=Buffer.from(json,'utf8');
    process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
    process.stdout.write(body);
  }else{
    process.stdout.write(json+'\n');
  }
}

function handleMessage(req){
  if(!req||typeof req!=='object')return;
  const {id,method,params}=req;
  if(method==='notifications/initialized'||method==='notifications/cancelled')return;
  const reply=(result)=>{if(id!==undefined)send({jsonrpc:'2.0',id,result})};
  const fail=(code,message)=>{if(id!==undefined)send({jsonrpc:'2.0',id,error:{code,message}})};
  try{
    if(method==='initialize'){
      return reply({
        // Answer with a version this server implements instead of echoing whatever the client asked for.
        protocolVersion:PROTOCOL_VERSIONS.includes(params?.protocolVersion)?params.protocolVersion:PROTOCOL_VERSIONS[0],
        capabilities:{tools:{}},
        serverInfo:{name:'nanorig-3d',version:'1.0.0'}
      });
    }
    if(method==='ping')return reply({});
    if(method==='tools/list')return reply({tools:TOOLS});
    if(method==='tools/call'){
      const toolName=params?.name;
      const toolArgs=params?.arguments===undefined?{}:params.arguments;
      try{
        const result=callTool(toolName,toolArgs);
        return reply({
          content:[{type:'text',text:JSON.stringify(result,null,2)}],
          structuredContent:result
        });
      }catch(err){
        return reply({
          content:[{type:'text',text:String(err?.message??err)}],
          isError:true
        });
      }
    }
    return fail(-32601,'Method not found: '+method);
  }catch(err){
    return fail(-32603,String(err?.message??err));
  }
}

function drain(){
  while(buf.length>0){
    // Trim leading whitespace/newlines
    let start=0;
    while(start<buf.length&&(buf[start]===0x0a||buf[start]===0x0d||buf[start]===0x20||buf[start]===0x09))start++;
    if(start>0)buf=buf.subarray(start);
    if(!buf.length)return;

    if(buf.subarray(0,15).toString('ascii').toLowerCase().startsWith('content-length:')){
      useContentLength=true;
      const headerEnd=buf.indexOf('\r\n\r\n');
      if(headerEnd<0)return;
      const header=buf.subarray(0,headerEnd).toString('ascii');
      const m=/content-length:\s*(\d+)/i.exec(header);
      if(!m){buf=buf.subarray(headerEnd+4);continue}
      const len=Number(m[1]);
      if(buf.length<headerEnd+4+len)return;
      const body=buf.subarray(headerEnd+4,headerEnd+4+len).toString('utf8');
      buf=buf.subarray(headerEnd+4+len);
      try{handleMessage(JSON.parse(body))}catch(e){send({jsonrpc:'2.0',id:null,error:{code:-32700,message:String(e)}})}
    }else{
      const nl=buf.indexOf(0x0a);
      if(nl<0)return;
      const line=buf.subarray(0,nl).toString('utf8').trim();
      buf=buf.subarray(nl+1);
      if(!line)continue;
      try{handleMessage(JSON.parse(line))}catch(e){send({jsonrpc:'2.0',id:null,error:{code:-32700,message:String(e)}})}
    }
  }
}

process.stdin.on('data',chunk=>{buf=Buffer.concat([buf,chunk]);drain()});
process.stdin.on('end',()=>{
  const rest=buf.toString('utf8').trim();
  if(rest&&!rest.toLowerCase().startsWith('content-length:')){
    try{handleMessage(JSON.parse(rest))}catch{}
  }
});
