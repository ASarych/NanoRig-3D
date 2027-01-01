import React, {useState} from 'react';
import {StudioSlider} from './StudioSlider';
import type {AnatomyCommand, AnatomyRecipe} from './anatomyRecipe';
import {describeFace, faceMin, type BoneFit, type BoneMotion} from './facePose';

const schema=describeFace();
const labels:Record<string,string>={
  jawOpen:'Открытие челюсти',jawSide:'Сдвиг челюсти',jawForward:'Выдвижение челюсти',
  browInnerUp:'Обе брови у переносицы',pucker:'Губы трубочкой',mouthSide:'Сдвиг рта',
  upperLipRoll:'Подворот верхней губы',lowerLipRoll:'Подворот нижней губы',chinRaise:'Подбородок',
  tongueOut:'Выдвижение языка',tongueUp:'Высота языка',tongueSide:'Сдвиг языка',tongueCurl:'Изгиб языка',
  noseRaise:'Подъём носа',upperLipCenter:'Центр верхней губы',lowerLipCenter:'Центр нижней губы',
  lipPressCenter:'Сжатие губ в центре',lipFunnelCenter:'Вытянуть губы в центре',
  gazeX:'Взгляд по горизонтали',gazeY:'Взгляд по вертикали',blink:'Закрытие глаза',wide:'Раскрытие глаза',
  squint:'Прищур',upperLid:'Верхнее веко',lowerLid:'Нижнее веко',browInner:'Начало брови',
  browMid:'Середина брови',browOuter:'Хвост брови',browKnit:'Сведение брови',noseSneer:'Крыло носа',
  nostrilFlare:'Расширение ноздри',cheekRaise:'Подъём щеки',cheekPuff:'Надуть щёку',cheekHollow:'Втянуть щёку',
  smile:'Улыбка',frown:'Опустить уголок рта',dimple:'Ямочка',stretch:'Растяжение губ',
  upperLipRaise:'Верхняя губа',lowerLipDrop:'Нижняя губа',lipPress:'Сжатие губ',lipFunnel:'Вытянуть губы',
  dxMm:'X, мм',dyMm:'Y, мм',dzMm:'Z, мм',rxDeg:'X, °',ryDeg:'Y, °',rzDeg:'Z, °',
  radius:'Радиус ×',strength:'Влияние ×',
};
const side= (key:string) => key.endsWith('Left')?'Левая сторона':key.endsWith('Right')?'Правая сторона':'Общие движения';

export function FaceControls({recipe,onCommand}:{recipe:AnatomyRecipe;onCommand:(c:AnatomyCommand)=>void}) {
  const [name,select]=useState('cornerLeft');
  const f=recipe.face, locks=f?.locks??[], linked=f?.linked??recipe.linked;
  return <section className="space-y-2 border-t border-white/10 pt-3 text-xs text-slate-200">
    <div className="flex items-center justify-between">
      <strong>Мимика</strong>
      <button type="button" className="text-amber-200" onClick={()=>onCommand({
        facePose:Object.fromEntries(schema.channels.filter(k=>!locks.includes(k)).map(k=>[k,0])),
      })}>Сброс движений</button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label><input type="checkbox" checked={linked} onChange={e=>onCommand({faceLinked:e.currentTarget.checked})}/> Связи лица</label>
      <button type="button" onClick={()=>onCommand({faceLinked:null})} className="text-slate-400">
        {f?.linked===undefined?'Общий режим':'Как у тела'}
      </button>
    </div>
    {['Общие движения','Левая сторона','Правая сторона'].map(group=>
      <details className="space-y-1" key={group}>
        <summary className="cursor-pointer py-1">{group}</summary>
        {schema.channels.filter(k=>side(k)===group).map(k=>
          <fieldset key={k} disabled={locks.includes(k)} className="disabled:opacity-50" title={k}>
            <StudioSlider label={labels[k.replace(/(Left|Right)$/,'')]??k} min={faceMin(k)} max={1}
              value={f?.pose?.[k]??0} defaultValue={0} step={.01} onChange={value=>onCommand({facePose:{[k]:value}})}/>
          </fieldset>)}
      </details>)}
    <details className="space-y-2">
      <summary className="cursor-pointer py-1">Отдельная кость</summary>
      {f?.weights && <button type="button" className="text-amber-200"
        onClick={()=>onCommand({faceWeights:null})}>Вернуть автоматические веса ({Object.keys(f.weights.vertices).length})</button>}
      <select aria-label="Кость лица" value={name} onChange={e=>select(e.currentTarget.value)}
        className="w-full rounded bg-slate-800 px-2 py-1.5">
        {schema.bones.map(k=><option key={k}>{k}</option>)}
      </select>
      <div className="flex justify-between text-slate-400">Поправка движения
        <button type="button" onClick={()=>onCommand({faceBones:{[name]:null}})}>Сбросить</button>
      </div>
      {Object.entries(schema.motionLimits).map(([k,max])=>
        <StudioSlider key={name+k} label={labels[k]} min={-max} max={max} step={.1} defaultValue={0}
          value={f?.bones?.[name]?.[k as keyof BoneMotion]??0}
          onChange={value=>onCommand({faceBones:{[name]:{[k]:value}}})}/>)}
      <div className="flex justify-between text-slate-400">Покой и веса кожи
        <button type="button" onClick={()=>onCommand({faceFit:{[name]:null}})}>Сбросить</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(schema.fitLimits).map(([k,max])=>{
          const scale=k==='radius'||k==='strength';
          if (scale && /^(eye|tongue)/.test(name)) return null;
          const value=f?.fit?.[name]?.[k as keyof BoneFit]??(scale?1:0);
          return <label key={name+k+value}>{labels[k]}
            <input type="number" className="mt-1 w-full rounded bg-slate-800 px-2 py-1"
              min={k==='radius'?schema.minRadius:scale?0:-max} max={max} step="any" defaultValue={value}
              onKeyDown={e=>{if(e.key==='Enter') e.currentTarget.blur();}}
              onBlur={e=>{
                const el=e.currentTarget;
                if (!el.checkValidity() || !Number.isFinite(el.valueAsNumber)) el.value=String(value);
                else if (el.valueAsNumber!==value) onCommand({faceFit:{[name]:{[k]:el.valueAsNumber}}});
              }}/>
          </label>;
        })}
      </div>
    </details>
  </section>;
}
