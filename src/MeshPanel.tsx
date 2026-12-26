import React, {useRef,useState} from 'react';
import {knobs,type Edit} from './mesh';

export type MeshState={name:string,vertices:number,triangles:number,edit:Edit,warning:string};
export type MeshAPI={
  load:(buffer:ArrayBuffer,name?:string)=>MeshState;
  read:()=>MeshState|null;
  patch:(delta:Edit)=>MeshState;
  apply:(edit:Edit)=>MeshState;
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
      <p className="mb-2 text-slate-400">Статический меш. Зоны тела рассчитаны на фигуру в полный рост.</p>
      {knobs.map((k,i)=><label key={k} className="flex items-center gap-2 py-1">
        <span className="w-20">{['Рост','Ширина','Глубина','Голова','Плечи','Грудь','Талия','Бёдра','Ноги'][i]}</span>
        <input className="min-w-0 flex-1 accent-teal-400" type="range" min="-1" max="1" step=".01" value={state.edit[k]??0}
          onChange={e=>api().patch({[k]:Number(e.target.value)})}/>
        <span className="w-9 text-right">{(state.edit[k]??0).toFixed(2)}</span>
      </label>)}
      <div className="flex flex-wrap gap-3 pt-3 text-teal-200">
        <button onClick={()=>api().apply({})}>Сброс</button>
        <button onClick={()=>download('glb',api().exportGLB())}>Скачать GLB</button>
        <button onClick={()=>download('json',JSON.stringify(state.edit))}>JSON ↓</button>
        <label className="cursor-pointer">JSON ↑<input type="file" hidden accept=".json" onChange={e=>{
          const f=e.target.files?.[0];e.target.value='';
          if(f) void run(async()=>{const edit=JSON.parse(await f.text());api().apply(edit)});
        }}/></label>
        <button onClick={()=>api().close()}>Закрыть</button>
      </div>
    </>}
  </section>
}
