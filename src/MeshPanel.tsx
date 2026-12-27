import React, {useRef,useState} from 'react';
import {knobs,type Edit} from './mesh';

const labels={
  static:'Меш',rig:'Авториг',
  idle:'Стойка',relaxed:'Прогулка',walk:'Обычный шаг',march:'Марш',sway:'От бедра',swagger:'Вразвалку',jog:'Трусца',run:'Бег',sprint:'Спринт',
  tpose:'T-поза',combatIdle:'Боевая стойка',jump:'Прыжок',turnLeft:'Поворот влево',turnRight:'Поворот вправо',
};
const nonLocomotion=new Set<string>(['static','rig','idle','tpose','combatIdle','jump','turnLeft','turnRight']);
export type Mode=keyof typeof labels;
export type BoneStandard='nanorig'|'mixamo'|'ue'|'unity';
export type Gait={stride:number,seconds:number,profile:string,bow:number,hipSwing:number};
export type Equipment=boolean|Record<string,number>;
export type EquipmentPart={id:string,kind:string,vertices:number,stiffness:number};
export type RigidAttachRule={bone:string,patch?:string,box?:number[]};
export type RigConfig={jointOffsets?:Record<string,number[]>,rigidAttach?:RigidAttachRule[],bones?:BoneStandard};
export type AuditHotspot={bone:string,patch:string|null,count:number,maxStretch:number};
export type AuditReport={
  ok:boolean,
  maxEdgeStretch:number,
  p99EdgeStretch:number,
  footFloorPenetrationMm:number,
  limbTorsoCollision:number,
  jointSymmetryDelta:number,
  worstSymBone:string,
  worst:{clip:string,frame:number,bone:string,patch:string|null,at:number[],stretch:number},
  hotspots:AuditHotspot[],
  warnings:string[],
};
export type SheetOptions={
  overlay?:'none'|'stretch'|'skeleton'|'equipment',
  profile?:string,
  width?:number,
  height?:number,
};
export type MeshState=Gait & {
  mode:Mode,name:string,vertices:number,triangles:number,edit:Edit,warning:string,
  equipment:Equipment,equipmentParts?:EquipmentPart[],highlighted:string|null,
  bones:BoneStandard,hasTextures:boolean,
  jointOffsets?:Record<string,number[]>,rigidAttach?:RigidAttachRule[],
  audit?:AuditReport|null,heatmap:boolean,
};
export type MeshAPI={
  load:(buffer:ArrayBuffer,name?:string)=>MeshState;
  read:()=>MeshState|null;
  patch:(delta:Edit)=>MeshState;
  apply:(edit:Edit)=>MeshState;
  motion:(mode:Mode,settings?:Partial<Gait>)=>MeshState;
  equipment:(settings?:Equipment)=>MeshState;
  highlight:(id:string|null)=>MeshState;
  rigConfig:(config:RigConfig)=>MeshState;
  audit:(opts?:{modes?:string[],profile?:string})=>AuditReport;
  heatmap:(on?:boolean)=>MeshState;
  sheet:(mode?:Mode,opts?:SheetOptions)=>string;
  library:(profile?:string,opts?:{includeExtra?:boolean,bones?:BoneStandard})=>ArrayBuffer;
  exportGLB:(bones?:BoneStandard)=>ArrayBuffer;
  close:()=>void;
};

export function MeshPanel({state}:{state:MeshState|null}){
  const [error,setError]=useState('');
  const file=useRef<HTMLInputElement>(null);
  const api=()=>window.nanoRig!.mesh;
  const run=async(fn:()=>Promise<void>)=>{try{setError('');await fn()}catch(e){setError(String(e))}};
  function download(ext:string,data:ArrayBuffer|string,suffix='-edit'){
    const link=document.createElement('a');
    link.href=typeof data==='string'&&data.startsWith('data:')?data:URL.createObjectURL(new Blob([data]));
    link.download=state!.name.replace(/\.glb$/i,'')+suffix+'.'+ext;
    link.click();
    if(!link.href.startsWith('data:'))setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  }
  const change=(mode:Mode,settings?:Partial<Gait>)=>void run(async()=>{api().motion(mode,settings)});
  const activeMode=state&&!['static','rig'].includes(state.mode)?state.mode:'walk';

  return <section className="rounded-xl border border-teal-400/25 bg-teal-400/5 p-3 mb-3 text-xs text-slate-200">
    <input hidden type="file" accept=".glb" ref={file} onChange={e=>{
      const f=e.target.files?.[0];e.target.value='';
      if(f) void run(async()=>{const a=api();const b=await f.arrayBuffer();if(window.nanoRig?.mesh===a)a.load(b,f.name)});
    }}/>
    <button className="rounded-lg bg-teal-300 text-slate-950 py-2 px-3 font-semibold" onClick={()=>file.current?.click()}>TRELLIS.2 · Открыть GLB</button>
    {error&&<p role="alert" className="text-red-300 mt-1">{error}</p>}
    {state&&<>
      <p className="my-2 break-all">{state.name} · {state.vertices} вершин · {state.triangles} трис.{state.hasTextures?' · PBR':''}</p>
      {state.warning&&<p className="text-amber-300">{state.warning}</p>}
      <p className="mb-2 text-slate-400">Авториг для гуманоидов в А-позе. Ходьба на месте.</p>
      <div className="flex flex-wrap gap-2 mb-2">
        <select aria-label="Профиль движения" className="rounded bg-slate-800 px-2 py-1" value={state.profile}
          onChange={e=>change(state.mode,{profile:e.target.value})}>
          <option value="neutral">Нейтральный</option><option value="female">Женский</option>
          <option value="male">Мужской</option><option value="dwarf">Дворф</option>
        </select>
        <select aria-label="Анимация" className="rounded bg-slate-800 px-2 py-1" value={state.mode}
          onChange={e=>change(e.target.value as Mode)}>
          {Object.entries(labels).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
        <select aria-label="Стандарт костей" className="rounded bg-slate-800 px-2 py-1" value={state.bones}
          onChange={e=>void run(async()=>{api().rigConfig({bones:e.target.value as BoneStandard})})}>
          <option value="nanorig">Кости: NanoRig</option>
          <option value="mixamo">Кости: Mixamo</option>
          <option value="ue">Кости: Unreal</option>
          <option value="unity">Кости: Unity</option>
        </select>
      </div>
      <div className="flex flex-wrap gap-3 mb-2 text-teal-200">
        <button onClick={()=>void run(async()=>download('glb',api().library(undefined,{bones:state.bones}),'-lib9'))}>9 клипов ↓</button>
        <button onClick={()=>void run(async()=>download('glb',api().library(undefined,{includeExtra:true,bones:state.bones}),'-lib14'))}>Все 14 клипов ↓</button>
        <button onClick={()=>void run(async()=>{api().audit()})}>Аудит</button>
        <button className={state.heatmap?'text-amber-300 font-semibold':''} aria-pressed={state.heatmap}
          onClick={()=>void run(async()=>{api().heatmap(!state.heatmap)})}>Теплокарта</button>
        <button onClick={()=>void run(async()=>download('png',api().sheet(activeMode,{overlay:state.heatmap?'stretch':'none'}),'-sheet'))}>Контакт-лист PNG</button>
      </div>
      {state.audit&&<div className={`mb-2 rounded-lg border px-2 py-1.5 text-[11px] ${state.audit.ok?'border-teal-400/30 bg-teal-400/10 text-teal-100':'border-amber-400/35 bg-amber-400/10 text-amber-100'}`}>
        <div className="font-semibold">
          Аудит рига: {state.audit.ok?'OK':'есть замечания'} · растяж. {(state.audit.maxEdgeStretch*100).toFixed(1)}% (p99 {(state.audit.p99EdgeStretch*100).toFixed(1)}%)
        </div>
        <div className="text-slate-300">
          Пол: {state.audit.footFloorPenetrationMm} мм · симметрия: {(state.audit.jointSymmetryDelta*1000).toFixed(1)} мм ({state.audit.worstSymBone})
        </div>
        {state.audit.warnings.length>0&&<ul className="mt-1 list-disc pl-4 text-amber-200">
          {state.audit.warnings.map((w,i)=><li key={i}>{w}</li>)}
        </ul>}
      </div>}
      {!['static','rig'].includes(state.mode)&&<div className="border-b border-white/10 pb-1">
        {(['stride','seconds','hipSwing','bow'] as const).map((k,i)=>{
          const fast=['jog','run','sprint'].includes(state.mode),onlySeconds=nonLocomotion.has(state.mode);
          if(onlySeconds&&k!=='seconds')return null;
          return <label key={k} className="flex gap-2 items-center py-1">
            <span className="w-28">{['Размах','Цикл, с','Качание таза','Колени наружу'][i]}</span>
            <input className="flex-1 min-w-0 accent-teal-400" type="range" min={[.2,onlySeconds?.4:fast ? .5 : .6,0,0][i]}
              max={[fast?1.4:.8,onlySeconds?6:2,2,1][i]} step=".01" value={state[k]}
              onChange={e=>change(state.mode,{[k]:Number(e.target.value)})}/>
            <span className="w-9 text-right">{state[k].toFixed(2)}</span></label>
        })}
      </div>}
      <details className="py-2 border-b border-white/10">
        <summary className="cursor-pointer">Экипировка</summary>
        <div className="flex gap-3 my-2 text-teal-200">
          <button onClick={()=>void run(async()=>{api().equipment()})}>Обнаружить</button>
          <button onClick={()=>void run(async()=>{api().equipment(true)})}>Авто</button>
          <button onClick={()=>void run(async()=>{api().equipment(false)})}>Выкл.</button>
        </div>
        <div className="max-h-40 overflow-y-auto">
        {state.equipmentParts?.map(p=><div key={p.id} className="flex items-center gap-2 py-1">
          <button className={'flex-1 break-all text-left '+(state.highlighted===p.id?'text-amber-300':'')}
            aria-pressed={state.highlighted===p.id}
            onClick={()=>void run(async()=>{api().highlight(state.highlighted===p.id?null:p.id)})}>
            {p.id} ({p.kind}, {p.vertices})
          </button>
          <input key={p.stiffness} aria-label={p.id} className="w-16 bg-slate-800" type="number"
            min="0" max="1" step=".05" defaultValue={p.stiffness}
            onBlur={e=>{const v=e.currentTarget.valueAsNumber;
              if(Number.isFinite(v)&&v>=0&&v<=1&&v!==p.stiffness)
                void run(async()=>{api().equipment({...(typeof state.equipment==='object'?state.equipment:{}),[p.id]:v})});
              else e.currentTarget.value=String(p.stiffness);
            }}/>
        </div>)}
        </div>
      </details>
      {knobs.map((k,i)=><label key={k} className="flex items-center gap-2 py-1">
        <span className="w-20">{['Рост','Ширина','Глубина','Голова','Плечи','Грудь','Талия','Бёдра','Ноги'][i]}</span>
        <input className="min-w-0 flex-1 accent-teal-400" type="range" min="-1" max="1" step=".01" value={state.edit[k]??0}
          onChange={e=>api().patch({[k]:Number(e.target.value)})}/>
        <span className="w-9 text-right">{(state.edit[k]??0).toFixed(2)}</span>
      </label>)}
      <div className="flex flex-wrap gap-3 pt-3 text-teal-200">
        <button onClick={()=>api().apply({})}>Сброс</button>
        <button onClick={()=>download('glb',api().exportGLB(state.bones))}>Скачать GLB</button>
        <button onClick={()=>download('json',JSON.stringify({
          edit:state.edit,mode:state.mode,profile:state.profile,hipSwing:state.hipSwing,bow:state.bow,stride:state.stride,seconds:state.seconds,
          bones:state.bones==='nanorig'?undefined:state.bones,
          equipment:state.equipment===true?undefined:state.equipment,
          jointOffsets:state.jointOffsets,
          rigidAttach:state.rigidAttach,
        }))}>JSON ↓</button>
        <label className="cursor-pointer">JSON ↑<input type="file" hidden accept=".json" onChange={e=>{
          const f=e.target.files?.[0];e.target.value='';
          if(f) void run(async()=>{const a=api(),x=JSON.parse(await f.text());
            if(window.nanoRig?.mesh!==a)return;
            if(x?.edit&&x.mode){
              if(x.bones||x.jointOffsets||x.rigidAttach)a.rigConfig({bones:x.bones,jointOffsets:x.jointOffsets,rigidAttach:x.rigidAttach});
              if(x.equipment!==undefined||state.equipment!==true)a.equipment(x.equipment===undefined?true:x.equipment);
              a.motion(x.mode,x);a.apply(x.edit)
            }else a.apply(x)});
        }}/></label>
        <button onClick={()=>api().close()}>Закрыть</button>
      </div>
    </>}
  </section>
}
