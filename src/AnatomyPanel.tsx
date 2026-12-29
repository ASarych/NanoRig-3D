import React, { useState } from 'react';
import { ArrowUpRight, Download, RotateCcw, RotateCw } from 'lucide-react';
import {
  DEFAULT_ANATOMY_PARAMS,
  FEMALE_90_60_90_PARAMS,
  SEX_PROFILES,
  solveAnatomyRig,
  type AnatomyMorphKey,
  type AnatomyParams,
  type AnatomyQAReport,
  type SexProfile,
} from './anatomy';
import { cranialTargets } from './cranial';
import { mammaryTargets } from './skinSurfaceFit';
import { type HumanAppearance } from './anatomyScene';
import { StudioSlider } from './StudioSlider';

type HumanTab = 'body' | 'skull' | 'face' | 'scene';

const SKIN_SWATCHES = ['#f2d2be', '#dfb89d', '#cc9e7f', '#b27f5e', '#8c5c3e', '#5d3b27'];
const EYE_SWATCHES = ['#4c6d63', '#496e94', '#6d5039', '#382a20', '#5a6e47', '#6c7682'];

const SKULL_CONTROLS: { key: AnatomyMorphKey; label: string }[] = [
  { key: 'breadth', label: 'Ширина черепа' },
  { key: 'length', label: 'Длина черепа' },
  { key: 'vault', label: 'Высота свода' },
  { key: 'parietal', label: 'Теменные бугры' },
  { key: 'ridge', label: 'Срединный гребень' },
  { key: 'occiput', label: 'Затылок' },
  { key: 'temple', label: 'Виски' },
  { key: 'asymmetry', label: 'Асимметрия' },
];

const FACE_CONTROLS: { key: AnatomyMorphKey; label: string }[] = [
  { key: 'jaw', label: 'Ширина углов челюсти' },
  { key: 'jawSpan', label: 'Расстояние между мыщелками' },
  { key: 'ramus', label: 'Высота ветви челюсти' },
  { key: 'jawDepth', label: 'Глубина нижнего зубного ряда' },
  { key: 'brow', label: 'Надбровная дуга' },
  { key: 'midface', label: 'Средняя зона лица' },
  { key: 'nose', label: 'Нос' },
  { key: 'cheek', label: 'Скулы' },
];

const HUMAN_ANIMS = [
  { id: 'idle', label: 'Стойка' },
  { id: 'walk', label: 'Шаг' },
  { id: 'run', label: 'Бег' },
  { id: 'combat', label: 'Боевая стойка' },
] as const;

export interface AnatomyPanelProps {
  params: AnatomyParams;
  appearance: HumanAppearance;
  animId: string;
  speed: number;
  autoRotate: boolean;
  mood: 'forge' | 'studio' | 'sunset' | 'moon';
  qa: AnatomyQAReport | null;
  onPatch: (patch: Partial<AnatomyParams>) => void;
  onAppearanceChange: (patch: Partial<HumanAppearance>) => void;
  onReset: () => void;
  onAnimChange: (id: string) => void;
  onSpeedChange: (v: number) => void;
  onAutoRotateChange: (v: boolean) => void;
  onMoodChange: (m: 'forge' | 'studio' | 'sunset' | 'moon') => void;
  onFocusFace: (focus: boolean) => void;
  onExportGLB: () => void;
  onOpenInMeshEditor: () => void;
}

export function AnatomyPanel({
  params,
  appearance,
  animId,
  speed,
  autoRotate,
  mood,
  qa,
  onPatch,
  onAppearanceChange,
  onReset,
  onAnimChange,
  onSpeedChange,
  onAutoRotateChange,
  onMoodChange,
  onFocusFace,
  onExportGLB,
  onOpenInMeshEditor,
}: AnatomyPanelProps) {
  const [tab, setTab] = useState<HumanTab>('body');
  const profile = SEX_PROFILES[params.sexProfile];
  const cranial = cranialTargets(params.sexProfile, params);
  const bodyRig=solveAnatomyRig(params);
  const m=bodyRig.postcranial,mammary=mammaryTargets(bodyRig),female=params.sexProfile==='female';
  const areola=params.areolaDiameterMm||(female?40:24.7),nipple=params.nippleDiameterMm||(female?13:5),projection=params.nippleProjectionMm||(female?9:1.8);
  const hip=bodyRig.body.left.hip,knee=bodyRig.body.left.knee;
  const humerus=bodyRig.longBones.find(b=>b.id==='left.humerus')!,elbow=humerus.elbowHumerus!,head=humerus.humeralHead!;
  const wrist=bodyRig.longBones.find(b=>b.id==='left.radius')!.wrist!.t;
  const inclination=Math.atan2(Math.abs(hip[0]-knee[0]),hip[1]-knee[1])*180/Math.PI;

  const selectTab = (next: HumanTab) => {
    setTab(next);
    const wasFace = tab === 'skull' || tab === 'face';
    const isFace = next === 'skull' || next === 'face';
    if (isFace && !wasFace) onFocusFace(true);
    else if (!isFace && wasFace) onFocusFace(false);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header: Male / Female Skeleton Archetype */}
      <div className="px-4 py-3 border-b border-white/8 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-white">Тип скелета (в коже)</div>
          <button
            type="button"
            onClick={onReset}
            className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Сбросить</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-white/5 p-1">
          {(['male', 'female'] as SexProfile[]).map((sex) => (
            <button
              key={sex}
              type="button"
              onClick={() => onPatch(params.chestCircumferenceMm||params.waistCircumferenceMm||params.hipCircumferenceMm||params.bodyStatureMm||params.bodyWeightKg||params.bodyAgeYears?{...DEFAULT_ANATOMY_PARAMS,sexProfile:sex}:{sexProfile:sex})}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                params.sexProfile === sex
                  ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-white/6'
              }`}
            >
              {sex === 'male' ? 'Мужской' : 'Женский'}
            </button>
          ))}
        </div>

        <button type="button" className="w-full px-2 py-1.5 rounded-md text-xs border border-amber-400/40 text-amber-200"
          onClick={()=>onPatch({...DEFAULT_ANATOMY_PARAMS,...FEMALE_90_60_90_PARAMS})}>Женский профиль · 90 / 60 / 90 см</button>
        <div className="text-[10px] text-slate-400">Связанные параметры: наружные обхваты и выбранные исходные характеристики автоматически определяют допустимые положения, кости и ткани. 0 означает автоматическую оценку.</div>
        <div className="grid grid-cols-3 gap-1.5 mt-1">
          {([['chestCircumferenceMm','Грудь, мм',500,1500],['waistCircumferenceMm','Талия, мм',500,1500],['hipCircumferenceMm','Бёдра, мм',500,1500],['bodyStatureMm','Рост, мм',1350,2000],['bodyWeightKg','Масса, кг',35,180],['bodyAgeYears','Возраст, лет',18,83]] as const).map(([key,label,min,max])=><label key={key} className="text-[10px] text-slate-400">
            {label}<input key={params[key]} type="number" defaultValue={params[key]} className="block w-full rounded bg-white/5 border border-white/10 px-1 py-1 text-slate-100" onBlur={e=>{const v=Number(e.currentTarget.value);if(Number.isFinite(v)&&(v===0||v>=min&&v<=max))onPatch({[key]:v});else e.currentTarget.value=String(params[key]);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>
          </label>)}
        </div>
        {bodyRig.bodyInverse&&<div className="text-[10px] text-slate-400 space-y-1">
          <div>Оценка источника: {bodyRig.bodyInverse.predicted.stature.toFixed(0)} мм / {bodyRig.bodyInverse.predicted.weightkg.toFixed(1)} кг; рост собранной модели: {bodyRig.statureProxyMm.toFixed(0)} мм.</div>
          {bodyRig.bodyInverse.extrapolated&&<div className="text-amber-300">Комбинация вне надёжного диапазона ANSUR; анатомическая оценка и фактические обхваты могут отличаться от цели.</div>}
          {bodyRig.bodyInverse.skeletalCalibration?.bounded.length? <div>Сработали измеренные границы пропорций костей. Цели не гарантируются автоматически.</div>:null}
        </div>}

        {/* Driving Skeletal Proportions Summary */}
        <div className="grid grid-cols-4 gap-1 text-center rounded-lg bg-white/4 px-2 py-1.5">
          <div>
            <div className="text-[10px] text-slate-400">Рост (модель)</div>
            <div className="text-[11px] font-mono-num text-slate-100">{bodyRig.statureProxyMm.toFixed(0)}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Плечи (AC*)</div>
            <div className="text-[11px] font-mono-num text-slate-100">{(bodyRig.body.left.clavicleEnd[0]-bodyRig.body.right.clavicleEnd[0]).toFixed(0)}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Таз</div>
            <div className="text-[11px] font-mono-num text-slate-100">{m.BIB.toFixed(0)}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Наклон бедра*</div>
            <div className="text-[11px] font-mono-num text-slate-100">{inclination.toFixed(1)}°</div>
          </div>
        </div>
        <div className="text-[10px] text-slate-400 text-center">Рост по FML (референс) · {bodyRig.statureReferenceMm.toFixed(0)} мм</div>
        <div className="text-[10px] text-slate-400 text-center">Кисть (наружный референс) · {bodyRig.hands.left.targets.handlength.toFixed(0)} × {bodyRig.hands.left.targets.handbreadth.toFixed(0)} мм</div>
        <div className="text-[10px] text-slate-400 text-center">Стопа (наружный референс) · {bodyRig.feet.left.targets.external.footlength.toFixed(0)} × {bodyRig.feet.left.targets.external.footbreadthhorizontal.toFixed(0)} мм</div>
        <div className="text-[10px] text-slate-400 text-center">Таранная кость · радиусы блока {bodyRig.feet.left.bones.find(b=>b.id.endsWith(".talus"))!.trochlea!.t.rm.toFixed(1)} / {bodyRig.feet.left.bones.find(b=>b.id.endsWith(".talus"))!.trochlea!.t.rl.toFixed(1)} мм*</div>
        <div className="text-[10px] text-slate-400 text-center">Надколенник · {bodyRig.patellae.left.width.toFixed(1)} × {bodyRig.patellae.left.height.toFixed(1)} мм · просвет {bodyRig.patellae.left.gap.toFixed(2)} мм*</div>
        <div className="text-[10px] text-slate-400 text-center">Головка плеча · {head.siDiameter.toFixed(1)} × {head.apDiameter.toFixed(1)} мм · толщина {head.thickness.toFixed(1)} мм*</div>
        <div className="text-[10px] text-slate-400 text-center">Запястье · лучевой/ладонный наклон {wrist.radialInclination.toFixed(1)} / {wrist.palmarTilt.toFixed(1)}° · UV референс {wrist.uvReference.toFixed(1)} мм*</div>
        <div className="text-[10px] text-slate-400 text-center">Локоть · суставная ширина {elbow.articularWidth.toFixed(1)} мм · головка лучевой {elbow.radialMajor.toFixed(1)} × {elbow.radialMinor.toFixed(1)} мм*</div>
        <div className="text-[10px] text-slate-400 text-center">Шейка бедра · угол {bodyRig.hips.left.targets.neckShaftAngle.toFixed(1)}° · антеверсия {bodyRig.hips.left.targets.anteversion.toFixed(1)}° · offset {bodyRig.hips.left.targets.offset.toFixed(1)} мм*</div>
        <div className="grid grid-cols-2 gap-1 text-center rounded-lg bg-white/4 px-2 py-1.5">
          {(['ulna','fibula'] as const).map(name=>(
            <div key={name}>
              <div className="text-[10px] text-slate-400">{name==='ulna'?'Локтевая':'Малоберцовая'}, мм</div>
              <div className="text-[11px] font-mono-num text-slate-100">
                {bodyRig.pairedBones.find(b=>b.name===name)?.lengthMm.toFixed(1)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="px-4 py-2 border-b border-white/8 grid grid-cols-4 gap-1">
        {(
          [
            { id: 'body', label: 'Тело' },
            { id: 'skull', label: 'Череп' },
            { id: 'face', label: 'Лицо' },
            { id: 'scene', label: 'Сцена' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => selectTab(t.id)}
            className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/6'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto studio-scroll px-4 py-4 space-y-4">
        {tab === 'body' && (
          <>
            {/* Skin Tone */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">Тон кожи</span>
                <input
                  type="color"
                  aria-label="Цвет кожи"
                  value={appearance.skinColor}
                  onChange={(e) => onAppearanceChange({ skinColor: e.target.value })}
                  className="w-6 h-5 rounded border border-white/15 bg-transparent cursor-pointer"
                />
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {SKIN_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={hex}
                    onClick={() => onAppearanceChange({ skinColor: hex })}
                    style={{ backgroundColor: hex }}
                    className={`h-6 rounded-md border transition-transform cursor-pointer ${
                      appearance.skinColor.toLowerCase() === hex
                        ? 'border-amber-400 scale-105 ring-1 ring-amber-400'
                        : 'border-white/15 hover:scale-105'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Eye Color */}
            <div className="space-y-2 pt-3 border-t border-white/8">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">Цвет глаз</span>
                <input
                  type="color"
                  aria-label="Цвет глаз"
                  value={appearance.eyeColor}
                  onChange={(e) => onAppearanceChange({ eyeColor: e.target.value })}
                  className="w-6 h-5 rounded border border-white/15 bg-transparent cursor-pointer"
                />
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {EYE_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={hex}
                    onClick={() => onAppearanceChange({ eyeColor: hex })}
                    style={{ backgroundColor: hex }}
                    className={`h-6 rounded-md border transition-transform cursor-pointer ${
                      appearance.eyeColor.toLowerCase() === hex
                        ? 'border-amber-400 scale-105 ring-1 ring-amber-400'
                        : 'border-white/15 hover:scale-105'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1 pt-3 border-t border-white/8">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Размеры костей (мм)
              </div>
              {([
                ['femurLength', `Бедренная FBL · ${m.FBL.toFixed(0)}`],
                ['humerusLength', `Плечевая HML · ${m.HML.toFixed(0)}`],
                ['shoulderBreadthControl', 'Ширина плеч: уже / шире'],
                ['hipBreadthControl', 'Ширина бёдер при том же обхвате'],
                ['pelvicBreadth', `Таз BIB · ${m.BIB.toFixed(0)}`],
                ['acetabularVersion', `Впадина: антеверсия APP · ${bodyRig.pelvisAnatomy.acetabulum.app.anteversionDeg.toFixed(1)}°`],
                ['acetabularInclination', `Впадина: наклон APP · ${bodyRig.pelvisAnatomy.acetabulum.app.inclinationDeg.toFixed(1)}°`],
                ['spineReference','Позвоночник: между средними групп'],
                ['ribAge', `Рёбра: возраст · ${bodyRig.ribDemographics.ageYears.toFixed(0)} лет`],
                ['costalArchAttachment', 'Нижние рёберные хрящи: свободные / соединённые'],
                ['ribWeight', `Рёбра: масса · ${bodyRig.ribDemographics.weightKg.toFixed(1)} кг`],
              ] as const).map(([key,label])=>(
                <StudioSlider key={key} label={label} value={params[key]} min={-1} max={1} step={0.02}
                  defaultValue={0} onChange={(value)=>onPatch({[key]:value})}/>
              ))}
              <div className="text-[10px] text-slate-400">
                *Наклон оси модели, не Q-угол. Режим скелета показывает кости и оставшиеся оси. Рост для модели рёбер: {Math.round(bodyRig.ribDemographics.heightM*100)} см {bodyRig.ribDemographics.heightM!==bodyRig.ribDemographics.unclampedHeightM?'(граница данных)':''}.
              </div>
            </div>

            {/* Soft-Tissue Controls Driving the Skin Over Skeleton */}
            <div className="space-y-1 pt-3 border-t border-white/8">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Ткани поверх скелета
              </div>
              <StudioSlider
                label="Мышечная масса"
                value={params.muscleMass}
                min={-1}
                max={1}
                step={0.02}
                defaultValue={0}
                onChange={(v) => onPatch({ muscleMass: v })}
              />
              {params.sexProfile==='male'&&<>
                <StudioSlider label="Развитость мышц (natural M, MRI)" value={params.muscleDevelopment}
                  min={0} max={1} step={0.02} defaultValue={0} onChange={(v)=>onPatch({muscleDevelopment:v})}/>
                <div className="text-[10px] text-slate-400">Развитие измеренных групп мышц при текущем скелете; кожа пересчитывается по тканям. При фиксированных массе, жире и обхватах возможен физический конфликт.</div>
              </>}
              {([['glutealDevelopment','Ягодичные мышцы'],['shoulderDevelopment','Плечевой пояс'],['armDevelopment','Руки'],['chestDevelopment','Грудные мышцы'],['backDevelopment','Спина'],['abdominalDevelopment','Брюшные мышцы'],['thighDevelopment','Бёдра'],['calfDevelopment','Голени'],['glutealAdiposity','Жир ягодиц / тазобедренной области']] as const).map(([key,label])=>
                <StudioSlider key={key} label={label} value={params[key]} min={-1} max={1} step={0.02} defaultValue={0} onChange={(v)=>onPatch({[key]:v})}/>)}
              <div className="text-[10px] text-slate-400">Независимые региональные координаты. Женские ягодицы: измеренные MRI-границы; другие группы без спортивной когорты — измеренный нормальный остаток. Объём ограничен анатомической упаковкой, а жир и скелет остаются самостоятельными.</div>
              <StudioSlider
                label="Подкожный жир"
                value={params.adiposity}
                min={-1}
                max={1}
                step={0.02}
                defaultValue={0}
                onChange={(v) => onPatch({ adiposity: v })}
              />
              <StudioSlider
                label="Возраст"
                value={params.age}
                min={-1}
                max={1}
                step={0.02}
                defaultValue={0}
                onChange={(v) => onPatch({ age: v })}
              />
            </div>
            <div className="space-y-1 pt-3 border-t border-white/8">
              <div className="flex justify-between items-center text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Геометрия груди · мм / мл
                <button className="text-[10px] normal-case text-amber-300" onClick={()=>onPatch({breastVolumeMl:0,breastProjectionMm:0,areolaDiameterMm:0,nippleDiameterMm:0,nippleProjectionMm:0})}>Авто</button>
              </div>
              {female&&mammary&&<StudioSlider label={`Объём одной груди · ${mammary.volumeMl.toFixed(0)} мл`} value={mammary.volumeMl} min={148} max={500} step={1} defaultValue={325.36} onChange={v=>onPatch({breastVolumeMl:v})}/>}
              {female&&mammary&&<StudioSlider label={`Проекция груди · ${mammary.projectionMm.toFixed(1)} мм`} value={mammary.projectionMm} min={20} max={60} step={.5} defaultValue={35} onChange={v=>onPatch({breastProjectionMm:v})}/>}
              <StudioSlider label={`Ареола · ${areola.toFixed(1)} мм`} value={areola} min={Math.max(10,nipple+1)} max={60} step={.5} defaultValue={female?40:24.7} onChange={v=>onPatch({areolaDiameterMm:v})}/>
              <StudioSlider label={`Сосок: диаметр · ${nipple.toFixed(1)} мм`} value={nipple} min={2} max={Math.min(20,areola-1)} step={.5} defaultValue={female?13:5} onChange={v=>onPatch({nippleDiameterMm:v})}/>
              <StudioSlider label={`Сосок: высота · ${projection.toFixed(1)} мм`} value={projection} min={.1} max={20} step={.1} defaultValue={female?9:1.8} onChange={v=>onPatch({nippleProjectionMm:v})}/>
              <div className="text-[10px] text-slate-400">Непосредственные размеры локальной анатомии, не текстура. Авто — измеренный взрослый референс. Границы управления не клинические нормы.</div>
            </div>
          </>
        )}

        {tab === 'skull' && (
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Геометрия черепа
            </div>
            <div className="text-[10px] text-slate-400 mb-1">
              Целевые обмеры костей, мм: ширина {cranial.XCB.toFixed(1)} · высота BBH {cranial.BBH.toFixed(1)} · длина {cranial.GOL.toFixed(1)}
            </div>
            {SKULL_CONTROLS.map(({ key, label }) => (
              <StudioSlider
                key={key}
                label={label}
                value={params[key]}
                min={-1}
                max={1}
                step={0.02}
                defaultValue={DEFAULT_ANATOMY_PARAMS[key]}
                onChange={(v) => onPatch({ [key]: v })}
              />
            ))}
          </div>
        )}

        {tab === 'face' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Кости и мягкие ткани лица
              </div>
              {FACE_CONTROLS.map(({ key, label }) => (
                <StudioSlider
                  key={key}
                  label={label}
                  value={params[key]}
                  min={-1}
                  max={1}
                  step={0.02}
                  defaultValue={DEFAULT_ANATOMY_PARAMS[key]}
                  onChange={(v) => onPatch({ [key]: v })}
                />
              ))}
            </div>

            <div className="pt-3 border-t border-white/8 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Мимика (веки и ВНЧС)
              </div>
              <StudioSlider
                label="Закрытие век"
                value={params.blink}
                min={0}
                max={1}
                step={0.02}
                defaultValue={0}
                onChange={(v) => onPatch({ blink: v })}
              />
              <StudioSlider
                label="Открытие челюсти"
                value={params.jawOpen}
                min={0}
                max={1}
                step={0.02}
                defaultValue={0}
                onChange={(v) => onPatch({ jawOpen: v })}
              />
            </div>
          </div>
        )}

        {tab === 'scene' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-200">Анимация</div>
              <div className="grid grid-cols-2 gap-1.5">
                {HUMAN_ANIMS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onAnimChange(a.id)}
                    className={`px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      animId === a.id
                        ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                        : 'bg-white/6 text-slate-200 hover:bg-white/12'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
              <StudioSlider
                label="Скорость анимации"
                value={speed}
                min={0.1}
                max={2.2}
                step={0.05}
                defaultValue={1.0}
                format={(v) => `${v.toFixed(2)}×`}
                onChange={onSpeedChange}
              />
              <button
                type="button"
                onClick={() => onAutoRotateChange(!autoRotate)}
                className={`w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  autoRotate
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-white/6 text-slate-200 hover:bg-white/12 border border-transparent'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{autoRotate ? 'Автовращение: вкл.' : 'Автовращение: выкл.'}</span>
              </button>
            </div>

            <div className="pt-3 border-t border-white/8 space-y-2">
              <div className="text-xs font-semibold text-slate-200">Освещение</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'forge', label: 'Тёмная кузня' },
                    { id: 'studio', label: 'Студия' },
                    { id: 'sunset', label: 'Закат' },
                    { id: 'moon', label: 'Лунный свет' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onMoodChange(m.id)}
                    className={`px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      mood === m.id
                        ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                        : 'bg-white/6 text-slate-200 hover:bg-white/12'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {qa && (
              <div className="pt-3 border-t border-white/8 text-[11px] font-mono-num text-slate-400">
                Голова: {qa.vertices.toLocaleString('ru-RU')} верш. · {qa.triangles.toLocaleString('ru-RU')} трис. · зазор глаза{' '}
                {qa.minGlobeClearanceMm.toFixed(2)} мм
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Export */}
      <div className="px-4 py-3 border-t border-white/8 space-y-2 bg-[#0e1219]">
        <button
          type="button"
          onClick={onExportGLB}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0c0e12] font-semibold py-2 px-3 text-xs transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Скачать голову (GLB)</span>
        </button>
        <button
          type="button"
          onClick={onOpenInMeshEditor}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-white/6 hover:bg-white/12 py-1.5 px-2.5 text-xs text-slate-200 transition-colors cursor-pointer"
        >
          <ArrowUpRight className="w-3.5 h-3.5" />
          <span>Открыть в редакторе GLB</span>
        </button>
      </div>
    </div>
  );
}
