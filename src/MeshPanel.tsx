import React, {useRef,useState} from 'react';
import {knobs,type Edit} from './mesh';

const labels={static:'Меш',rig:'Авториг',idle:'Стойка',relaxed:'Прогулка',walk:'Обычный шаг',march:'Марш',sway:'От бедра',swagger:'Вразвалку',jog:'Трусца',run:'Бег',sprint:'Спринт'};
export type Mode=keyof typeof labels;
export type Gait={stride:number,seconds:number,profile:string,bow:number,hipSwing:number};
export type Equipment=boolean|Record<string,number>;
export type EquipmentPart={id:string,kind:string,vertices:number,stiffness:number};
export type MeshState=Gait & {mode:Mode,name:string,vertices:number,triangles:number,edit:Edit,warning:string,
  equipment:Equipment,equipmentParts?:EquipmentPart[],highlighted:string|null};
export type MeshAPI={
  load:(buffer:ArrayBuffer,name?:string)=>MeshState;
  read:()=>MeshState|null;
  patch:(delta:Edit)=>MeshState;
  apply:(edit:Edit)=>MeshState;
  motion:(mode:Mode,settings?:Partial<Gait>)=>MeshState;
  equipment:(settings?:Equipment)=>MeshState;
  highlight:(id:string|null)=>MeshState;
  library:(profile?:string)=>ArrayBuffer;
  exportGLB:()=>ArrayBuffer;
  close:()=>void;
};

export function MeshPanel({state}:{state:MeshState|null}){
  const [error,setError]=useState('');
  const file=useRef<HTMLInputElement>(null);
  const api=()=>window.nanoRig!.mesh;
  const run=async(fn:()=>Promise<void>)=>{try{setError('');await fn()}catch(e){setError(String(e))}};
  function download(ext:string,data:ArrayBuffer|string){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([data]));
    link.download=state!.name.replace(/\.glb$/i,'')+'-edit.'+ext;
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  }
  const change=(mode:Mode,settings?:Partial<Gait>)=>void run(async()=>{api().motion(mode,settings)});
  return <section className="rounded-xl border border-teal-400/25 bg-teal-400/5 p-3 mb-3 text-xs text-slate-200">
    <input hidden type="file" accept=".glb" ref={file} onChange={e=>{
      const f=e.target.files?.[0];e.target.value='';
      if(f) void run(async()=>{const a=api();const b=await f.arrayBuffer();if(window.nanoRig?.mesh===a)a.load(b,f.name)});
    }}/>
    <button className="rounded-lg bg-teal-300 text-slate-950 py-2 px-3 font-semibold" onClick={()=>file.current?.click()}>TRELLIS.2 · Открыть GLB</button>
    {error&&<p role="alert" className="text-red-300">{error}</p>}
    {state&&<>
      <p className="my-2 break-all">{state.name} · {state.vertices} вершин · {state.triangles} трис.</p>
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
        <button className="text-teal-200" onClick={()=>void run(async()=>download('glb',api().library()))}>Все 9 клипов ↓</button>
      </div>
      {!['static','rig'].includes(state.mode)&&<div className="border-b border-white/10 pb-1">
        {(['stride','seconds','hipSwing','bow'] as const).map((k,i)=>{
          const fast=['jog','run','sprint'].includes(state.mode),idle=state.mode==='idle';
          if(idle&&k!=='seconds')return null;
          return <label key={k} className="flex gap-2 items-center py-1">
            <span className="w-28">{['Размах','Цикл, с','Качание таза','Колени наружу'][i]}</span>
            <input className="flex-1 min-w-0 accent-teal-400" type="range" min={[.2,idle?1:fast ? .5 : .6,0,0][i]}
              max={[fast?1.4:.8,idle?6:2,2,1][i]} step=".01" value={state[k]}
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
        <button onClick={()=>download('glb',api().exportGLB())}>Скачать GLB</button>
        <button onClick={()=>download('json',JSON.stringify({edit:state.edit,mode:state.mode,profile:state.profile,hipSwing:state.hipSwing,bow:state.bow,stride:state.stride,seconds:state.seconds,equipment:state.equipment===true?undefined:state.equipment}))}>JSON ↓</button>
        <label className="cursor-pointer">JSON ↑<input type="file" hidden accept=".json" onChange={e=>{
          const f=e.target.files?.[0];e.target.value='';
          if(f) void run(async()=>{const a=api(),x=JSON.parse(await f.text());
            if(window.nanoRig?.mesh!==a)return;
            if(x?.edit&&x.mode){
              if(x.equipment!==undefined||state.equipment!==true)a.equipment(x.equipment===undefined?true:x.equipment);
              a.motion(x.mode,x);a.apply(x.edit)
            }else a.apply(x)});
        }}/></label>
        <button onClick={()=>api().close()}>Закрыть</button>
      </div>
    </>}
  </section>
}
